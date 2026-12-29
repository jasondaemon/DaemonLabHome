"""UniFi Network local flow reader. Never persist flow records or log response bodies."""

import math
import os
import hashlib
import http.client
import json
import ssl
import time
from pathlib import Path
from http.cookies import SimpleCookie

PIN = os.environ.get("GATEWAY_CERT_SHA256", "")


class Gateway:
    def __init__(self):
        self.headers = {"Content-Type": "application/json", "Accept": "application/json"}

    def post(self, path, body):
        if not PIN:
            raise ValueError("Set GATEWAY_CERT_SHA256 before connecting")
        # The UDM uses a self-signed certificate. Pin it before sending any bytes.
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        context.check_hostname = False
        context.verify_mode = ssl.CERT_NONE
        conn = http.client.HTTPSConnection("192.0.2.1", timeout=20, context=context)
        try:
            conn.connect()
            if hashlib.sha256(conn.sock.getpeercert(binary_form=True)).hexdigest() != PIN:
                raise ValueError("Unexpected gateway certificate")
            conn.request(
                "GET" if body is None else "POST",
                path,
                None if body is None else json.dumps(body),
                self.headers,
            )
            res = conn.getresponse()
            if res.status != 200:
                if res.status in (401, 403):
                    self.headers.pop("Cookie", None)
                raise ValueError("Gateway HTTP " + str(res.status))
            if res.getheader("X-CSRF-Token"):
                self.headers["X-CSRF-Token"] = res.getheader("X-CSRF-Token")
            for k, v in res.getheaders():
                if k.lower() == "set-cookie":
                    jar = SimpleCookie(v.split(";", 1)[0])
                    if "TOKEN" in jar:
                        self.headers["Cookie"] = "TOKEN=" + jar["TOKEN"].value
            return json.loads(res.read(4000000))
        finally:
            conn.close()

    def login(self):
        if "Cookie" not in self.headers:
            self.post(
                "/api/auth/login",
                {k: Path("/login", k).read_text() for k in ("username", "password")},
            )

    def activity(self, hours):
        self.login()
        path = "/proxy/network/v2/api/site/default/aggregated-dashboard?historySeconds=" + str(
            hours * 3600
        )
        return self.post(path, None)

    def flows(self, kind, end, page=0, size=100):
        self.login()
        return self.post(
            "/proxy/network/v2/api/site/default/traffic-flows",
            dict(
                action=["blocked"],
                policy_type=[kind],
                timestampFrom=end - 86400000,
                timestampTo=end,
                pageNumber=page,
                pageSize=size,
            ),
        )


WINDOW_MS = 6 * 3600 * 1000


def project_block(row):
    src = row.get("source") or {}
    dest = row.get("destination") or {}

    def label(v):
        return v.strip()[:255] if isinstance(v, str) else ""

    def names(values):
        return ", ".join(dict.fromkeys(label(v) for v in values if label(v)))[:512]

    return dict(
        time=row["time"],
        dns=str(dest.get("port")) == "53",
        device=label(src.get("client_name")),
        ip=label(src.get("ip")),
        domain=names(dest.get("domains") or []),
        address=label(dest.get("ip")),
        policy=names(p.get("name") for p in row["policies"] if p["type"] == "CONTENT_FILTERING"),
        ad=any(p["type"] == "AD_BLOCKING" for p in row["policies"]),
    )


def recent(summary, blocks, now_ms):
    if not -60 <= now_ms / 1000 - summary["at"] <= 1200:
        return None
    return dict(
        at=summary["at"],
        partial=summary["partial"],
        rows=[b for b in blocks if now_ms - WINDOW_MS <= b["time"] <= now_ms],
    )


def summarize(controller, end, blocks=None):
    """Counts are flow records, not packets. Policies can overlap on a single flow."""
    start = end - 86400000
    series = [0] * 24
    seen = set()
    domains = set()
    clients = set()
    total = 0
    overlaps = 0
    latest = 0
    for page in range(20):
        response = controller.flows("CONTENT_FILTERING", end, page)
        if response["page_number"] != page:
            raise ValueError("Unexpected page")
        total = response["total_element_count"]
        for row in response["data"]:
            policies = {p["type"] for p in row["policies"]}
            if row["action"] != "blocked" or "CONTENT_FILTERING" not in policies:
                raise ValueError("Unexpected flow classification")
            stamp = row["time"]
            if row["id"] in seen or not start <= stamp <= end:
                continue
            seen.add(row["id"])
            if blocks is not None and stamp >= end - WINDOW_MS:
                blocks.append(project_block(row))
            series[min(23, (stamp - start) // 3600000)] += 1
            latest = max(stamp, latest)
            overlaps += int("AD_BLOCKING" in policies)
            src = row.get("source") or {}
            client = src.get("mac") or src.get("id") or src.get("ip")
            if client:
                clients.add(client)
            domains.update((row.get("destination") or {}).get("domains") or [])
        if not response["has_next"]:
            break
    return dict(
        at=end // 1000,
        reported=total,
        flows=len(seen),
        domains=len(domains),
        clients=len(clients),
        adOverlap=overlaps,
        last=latest // 1000,
        partial=bool(response["has_next"] or response["or_more"] or total != len(seen)),
        hourly=series,
    )


def project_wan(history, hours, now):
    step = 3600 if hours == 168 else 300
    end = now // step * step

    def metric(row, key, scale=1):
        n = row.get(key)
        if type(n) in (int, float) and math.isfinite(n) and n >= 0:
            if key == "avg_packet_loss_pct" and n > 100:
                return None
            return round(n / scale, 5)

    points = {}
    for row in history:
        t = int(row["timestamp"]) // 1000
        if end - hours * 3600 < t <= end:
            # UniFi's *_rate_bps integrates to summary.*_bytes, despite the field name.
            points[t] = [
                t,
                metric(row, "avg_rx_rate_bps", 1e6 / 8),
                metric(row, "avg_tx_rate_bps", 1e6 / 8),
                metric(row, "avg_latency_ms"),
                metric(row, "avg_packet_loss_pct"),
            ]
    if not points or max(points) < end - step or len(points) > hours * 3600 // step:
        raise ValueError("Unexpected WAN history")
    return dict(at=now, step=step, rows=[points[t] for t in sorted(points)])


def radio_health(dashboard):
    def number(obj, key, low=0, high=100):
        n = obj.get(key)
        if type(n) in (int, float) and low <= n <= high:
            return round(n, 2)

    result = {}
    for band in ("all", "ng", "na", "6e"):
        attempts = next(
            (
                r.get("attempts") or {}
                for r in (dashboard.get("wifi_connectivity") or {}).get("radio_connectivity") or []
                if r.get("radio_filter") == band
            ),
            {},
        )
        stages = [
            number(attempts, k + "_ratio") for k in ("association", "authentication", "dhcp", "dns")
        ]
        buckets = []
        for group in (dashboard.get("wifi_tx_retries") or {}).get("categories") or []:
            threshold = number(group, "category_id")
            if threshold is None:
                continue
            count = sum(
                number(r, "ap_count", 0, 10000) or 0
                for r in group.get("wifi_tx_retry_stats") or []
                if band == "all" or r.get("radio") == band
            )
            buckets.append([threshold, count])
        aps = []
        for ap in (dashboard.get("ap_radio_density") or {}).get("density_details") or []:
            for radio in ap.get("radio_groups") or []:
                if radio.get("radio_filter") == band:
                    aps.append(
                        dict(
                            name=str((ap.get("device_meta") or {}).get("name") or "AP")[:80],
                            signal=number(radio, "signal_avg", -120, -1),
                            weak=number(radio, "weakest_clients_signal_avg", -120, -1),
                            retry=number(radio, "tx_retries_percentage"),
                            share=number(radio, "total_traffic_percentage"),
                        )
                    )
        result[band] = dict(
            stages=stages,
            buckets=sorted(buckets),
            aps=aps,
            success=number(attempts, "success_ratio"),
            attempts=number(attempts, "total_attempts", 0, 1e9),
            failed=number(attempts, "failed_client_connections", 0, 1e9),
        )
    return result


def project_wifi(dashboard, now):
    """Only numeric, band-level history is sent to Home."""
    hours, step = 24, 300
    end = now // step * step
    wifi = dashboard["wifi_activity"]
    radio = dashboard.get("radio_activity") or {}
    bands = {}
    for band in ("all", "ng", "na", "6e"):
        activity = wifi if band == "all" else wifi.get("by_radio_band", {}).get(band, {})
        airtime = (
            radio.get("total_activity")
            if band == "all"
            else radio.get("activity_by_radio", {}).get(band)
        )
        points = {}
        for source, offset, fields in (
            (activity, 1, ("tx_byte-r", "rx_byte-r", "tx_retry_percentage", "num_sta")),
            (airtime, 5, ("avg_total_cu_pct", "avg_self_cu_pct", "avg_interf_cu_pct")),
        ):
            for row in (source or {}).get("history") or []:
                t = int(row["timestamp"]) // 1000
                if not end - hours * 3600 < t <= end:
                    continue
                point = points.setdefault(t, [t] + [None] * 7)
                for i, key in enumerate(fields, offset):
                    val = row.get(key)
                    if type(val) not in (int, float) or not math.isfinite(val) or val < 0:
                        continue
                    if i in (3, 5, 6, 7) and val > 100:
                        continue
                    point[i] = round(val / 125000 if i <= 2 else val, 4)
        if points and max(points) >= end - step and len(points) <= hours * 3600 // step:
            bands[band] = [points[t] for t in sorted(points)]
    if "all" not in bands:
        raise ValueError("Missing Wi-Fi history")
    return dict(at=now, step=step, bands=bands, health=radio_health(dashboard))


def serve():
    from http.server import BaseHTTPRequestHandler, HTTPServer
    from threading import Thread

    controller = Gateway()
    snapshot = None
    wan = {}
    wifi = None

    def poll():
        nonlocal snapshot, wifi
        while True:
            if snapshot is None or time.time() - snapshot[0]["at"] >= 600:
                try:
                    blocks = []
                    summary = summarize(controller, int(time.time()) * 1000, blocks)
                    blocks.sort(key=lambda b: b["time"], reverse=True)
                    snapshot = summary, blocks
                except Exception as error:
                    print("Flow summary unavailable", type(error).__name__, flush=True)
            for hours, ttl in ((24, 300), (168, 1800)):
                if time.time() - wan.get(hours, {}).get("at", 0) < ttl:
                    continue
                try:
                    dashboard = controller.activity(hours)
                    now = int(time.time())
                    if hours == 24:
                        try:
                            wifi = project_wifi(dashboard, now)
                        except Exception as error:
                            print("Wireless history unavailable", type(error).__name__, flush=True)
                    history = dashboard["wan_activity"]["total_activity"]["history"]
                    wan[hours] = project_wan(history, hours, now)
                    if hours == 24:
                        wan[6] = project_wan(history, 6, now)
                    del dashboard, history
                except Exception as error:
                    print("WAN history unavailable", type(error).__name__, flush=True)
            time.sleep(300)

    class Reader(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            if self.path == "/healthz":
                payload = b"{}"
            elif self.path in ("/wan6", "/wan24", "/wan168"):
                data = wan.get(int(self.path[4:]))
                payload = json.dumps(data).encode() if data else None
            elif self.path == "/wifi24":
                data = wifi
                payload = json.dumps(data).encode() if data else None
            elif self.path == "/summary":
                payload = json.dumps(snapshot[0]).encode() if snapshot else None
            elif self.path == "/recent":
                data = recent(*snapshot, int(time.time() * 1000)) if snapshot else None
                payload = json.dumps(data).encode() if data else None
            else:
                self.send_error(404)
                return
            self.send_response(200 if payload else 503)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(payload or b"{}")

    Thread(target=poll, daemon=True).start()
    HTTPServer(("0.0.0.0", 8088), Reader).serve_forever()


if __name__ == "__main__":
    serve()

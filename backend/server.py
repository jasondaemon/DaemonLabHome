"""Fixed read-only sources. No Kubernetes token, arbitrary queries or client-supplied URLs."""

from concurrent.futures import ThreadPoolExecutor
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from urllib.parse import urlsplit, urlencode
from urllib.request import urlopen
import json
import time
import xml.etree.ElementTree as ET

NODES = (11, 12, 13, 14)
PROM = "http://prometheus.metrics.svc.cluster.local:9090/api/v1/query?"
PLEX = "http://plex.plex.svc.cluster.local:32400"
UPTIME = "https://stats.uptimerobot.com/api/getMonitorList/example-status"
ROOT = Path(__file__).resolve().parent
# Kubernetes projects the backend and web files into the same directory.
WEB = ROOT if (ROOT / "index.html").is_file() else ROOT.parent / "web"
sys.path.insert(0, str(ROOT))
import weather
import telemetry
import development
import office
import bookmarks
import advisories
import dispositions
import access
import media as feeds


def read(url):
    with urlopen(url, timeout=5) as response:
        return response.read(8_000_000)


def prom(query):
    response = json.loads(read(PROM + urlencode({"query": query})))
    if response.get("status") != "success":
        raise RuntimeError("Prometheus unavailable")
    return [(x["metric"], float(x["value"][1])) for x in response["data"]["result"]]


def assignments():
    try:
        report = json.loads(Path("/reports/assignments.json").read_text())
        return report["started"], report["hosts"]
    except (OSError, ValueError, KeyError, TypeError):
        return None, {}


def task_category(namespace, name):
    """Classify by purpose, independent of execution history and suspension."""
    parts = set(name.split("-"))
    if (
        namespace == "example-renewer"
        or "tls" in parts
        or name.endswith(("-cert-renew", "-ca-sync"))
    ):
        return "TLS"
    if parts & {"backup", "backups", "offsite", "recovery"}:
        return "Backups"
    if parts & {"build", "publish", "qa"}:
        return "Builds & releases"
    if "podcast" in parts:
        return "Podcasts"
    if name.endswith("-route-access") or name == "habblaud-identities":
        return "Access"
    if name in ("breach-collector", "image-audit") or "geoip" in parts:
        return "Security"
    if "illustration" in parts or (
        namespace == "publishing" and name != "publishing-metrics-refresh"
    ):
        return "Editorial"
    if parts & {"inventory", "refresh"}:
        return "Maintenance"
    return "Other"


def tasks():
    # Fetch a single instant vector so all related job state has the same evaluation time.
    query = " or ".join(
        [
            '{__name__=~"kube_cronjob_(info|status_active|status_last_schedule_time|status_last_successful_time|spec_suspend|next_schedule_time)"}',
            'kube_job_owner{owner_kind="CronJob"}',
            "kube_job_status_start_time",
            'kube_job_failed{condition="true"} == 1',
            'kube_job_complete{condition="true"} == 1',
            'kube_pod_owner{owner_kind="Job"} * on(namespace,pod,uid) group_left(node) kube_pod_info',
        ]
    )
    schedules, jobs, nodes = {}, {}, {}
    for m, v in prom(query):
        metric = m.get("__name__", "")
        ns = m["namespace"]
        if "cronjob" in m:
            key = (ns, m["cronjob"])
            t = schedules.setdefault(key, dict(namespace=ns, name=key[1], history=[]))
            if metric == "kube_cronjob_info":
                t.update(schedule=m["schedule"], zone=m.get("timezone") or "UTC")
            else:
                field = metric.removeprefix("kube_cronjob_")
                t[field] = int(v)
        elif "job_name" in m:
            j = jobs.setdefault((ns, m["job_name"]), dict(name=m["job_name"]))
            if metric == "kube_job_owner":
                j["owner"] = m["owner_name"]
            elif metric == "kube_job_status_start_time":
                j["start"] = int(v)
            elif metric in ("kube_job_complete", "kube_job_failed"):
                j["result"] = "Succeeded" if metric == "kube_job_complete" else "Failed"
        elif m.get("owner_name") and m.get("node"):
            nodes.setdefault((ns, m["owner_name"]), set()).add(m["node"])
    for key, j in jobs.items():
        t = schedules.get((key[0], j.get("owner")))
        if t and "start" in j:
            j["hosts"] = sorted(nodes.get(key, []))
            t["history"].append(j)
    if not schedules:
        raise RuntimeError("Empty schedule data")
    checked, pins = assignments()
    for (namespace, name), t in schedules.items():
        key = namespace + "/" + name
        t["category"] = task_category(namespace, name)
        t["assignmentChecked"] = checked
        if key in pins:
            t["assigned"] = pins[key]
        t["history"].sort(key=lambda j: j["start"], reverse=True)
        last = next(iter(t["history"]), {})
        planned = t.get("status_last_schedule_time", 0)
        if planned > last.get("start", 0) + 5:
            last = {}
        t["last"] = last.get("start") or planned
        t["hosts"] = last.get("hosts", [])
        t["result"] = (
            "Running"
            if t.get("status_active")
            else last.get("result") or ("Never run" if not t["last"] else "Unknown")
        )
        if t.get("spec_suspend"):
            t.pop("next_schedule_time", None)
        t["agent"] = (
            "Script"
            if (t["namespace"], t["name"])
            in [("codex-infrastructure", "image-inventory"), ("flame", "image-audit")]
            else ""
        )
    return sorted(schedules.values(), key=lambda t: t["name"])


def host(n):
    addr = f"http://192.0.2.{n}:19999"
    result = dict(name=f"node{n}", url=addr)
    try:

        def chart(name):
            data = json.loads(
                read(
                    addr + "/api/v1/data?chart=system." + name + "&after=-60&points=12&format=json"
                )
            )
            return [dict(zip(data["labels"], row)) for row in data["data"]]

        cpu = chart("cpu")
        ram = chart("ram")[0]
        result.update(
            cpu=[round(sum(v or 0 for k, v in r.items() if k != "time"), 1) for r in reversed(cpu)],
            used=round(ram["used"] / 1024, 1),
            total=round(sum(ram[k] for k in ("used", "cached", "buffers", "free")) / 1024, 1),
            sampled=cpu[0]["time"],
        )
    except Exception:
        result["error"] = "Netdata unavailable"
    return result


def cluster():
    with ThreadPoolExecutor(4) as pool:
        hosts = list(pool.map(host, NODES))
    try:
        ready = {
            m["node"]: bool(v)
            for m, v in prom('kube_node_status_condition{condition="Ready",status="true"}')
        }
        for h in hosts:
            h["ready"] = ready.get(h["name"])
    except Exception:
        pass
    return hosts


def monitors():
    report = json.loads(read(UPTIME))
    if report.get("status") != "ok" or not report["data"]:
        raise ValueError("Status unavailable")
    return [
        dict(
            name=m["name"],
            state=m["statusClass"],
            ratio=(m.get("30dRatio") or {}).get("ratio"),
            days=[d.get("ratio") for d in m["dailyRatios"][-30:]],
        )
        for m in report["data"]
    ]


def media():
    info = ET.fromstring(read(PLEX + "/identity"))
    out = dict(version=info.get("version"))
    try:
        out.update(feeds.activity())
    except Exception as e:
        print("playback", type(e).__name__, flush=True)
    return out


def library():
    query = '{__name__=~"sonarr_series_total|sonarr_episode_(downloaded|missing)_total|radarr_movie_(downloaded_)?total"}'
    return {m["__name__"]: int(v) for m, v in prom(query)}


def capacity():
    # Root only. NAS capacity comes directly from DSM, never from NFS clients.
    query = (
        '{job="node-exporter",mountpoint="/",__name__=~"node_filesystem_(size|free|avail)_bytes"}'
        ' or {job="synology_snmp",instance="192.0.2.20:161",__name__=~"raid(Total|Free)Size"}'
    )
    readings = {}
    for labels, value in prom(query):
        key = labels.get("raidName") or labels["instance"].split(":")[0]
        readings.setdefault(key, {})[labels["__name__"]] = value

    def disk(name, key, nas=False):
        metrics = readings.get(key, {})
        total = metrics.get("raidTotalSize" if nas else "node_filesystem_size_bytes")
        free = metrics.get("raidFreeSize" if nas else "node_filesystem_free_bytes")
        available = free if nas else metrics.get("node_filesystem_avail_bytes")
        if None in (total, free, available) or not (
            0 <= available <= free <= total < float("inf") and total > 0
        ):
            return dict(name=name)
        return dict(name=name, total=int(total), used=int(total - free), available=int(available))

    return dict(
        nodes=[disk(f"node{n}", f"192.0.2.{n}") for n in NODES],
        nas=[disk(name, name, True) for name in ("Volume 1", "Volume 2")],
    )


def volumes():
    return sorted(
        [
            dict(namespace=m["namespace"], name=m["persistentvolumeclaim"], percent=round(v, 1))
            for m, v in prom(
                "max by(namespace,persistentvolumeclaim) (100 * kubelet_volume_stats_used_bytes / kubelet_volume_stats_capacity_bytes)"
            )
            if 0 <= v < 10000
        ],
        key=lambda x: -x["percent"],
    )


def directory():
    data = bookmarks.read()
    home = "https://home.example.org/#"
    retired = {
        "https://dev.example.org/" + path
        for path in ("habblaud", "office", "roll-call", "versions", "scheduled-tasks.html")
    }
    data["dev"] = [
        dict(name=name, url=home + route, description=desc)
        for name, route, desc in (
            ("Office", "office", "Project rooms and agent activity"),
            ("Scheduled tasks", "tasks", "Cluster schedules and run history"),
            ("Platform versions", "updates?panel=versions", "Cluster and workload inventory"),
        )
    ] + [x for x in data["dev"] if x["url"].rstrip("/") not in retired]
    for x in data["links"]:
        if x["url"].rstrip("/") == "https://nac.example.org":
            x["url"] = home + "network?panel=nac"
    return data


def updates():
    inventory = json.loads(Path("/reports/latest.json").read_text())
    try:
        report = json.loads(Path("/audit/audit.json").read_text())
    except (OSError, ValueError):
        report = {}
    return advisories.join(inventory, report, dispositions.read())


sources = {
    "timeline": (office.timeline, 60),
    "visitors": (office.visitors, 10),
    "office": (office.snapshot, 10),
    "recent": (feeds.recent, 300),
    "history": (feeds.history, 120),
    "library": (library, 300),
    "viewing": (lambda: feeds.collect(feeds.stats, (7, 30)), 300),
    "calendar": (lambda: feeds.collect(feeds.calendar), 900),
    "downloads": (lambda: feeds.collect(feeds.queue), 60),
    "failedDownloads": (lambda: feeds.collect(feeds.failures), 180),
    "imports": (lambda: feeds.collect(feeds.imports), 180),
    "health": (lambda: feeds.collect(feeds.health, tuple(feeds.PORTS)), 300),
    "tasks": (tasks, 60),
    "hosts": (cluster, 25),
    "media": (media, 20),
    "uptime": (monitors, 180),
    "directory": (directory, 10),
    "capacity": (capacity, 300),
    "storage": (volumes, 300),
    "updates": (updates, 90),
}
sources.update(telemetry.sources())
sources.update(
    weather=(weather.observation, 300),
    forecast=(weather.forecast, 1200),
    hourly=(lambda: weather.forecast(True), 900),
)
locks = {k: Lock() for k in sources}
cache = {}


def cached(key):
    func, ttl = sources[key]
    with locks[key]:
        now = int(time.time())
        previous = cache.get(key, {})
        if previous.get("until", 0) > now:
            return previous
        try:
            result = dict(data=func(), at=now, until=now + ttl)
        except Exception as e:
            print(key, type(e).__name__, flush=True)
            result = {**previous, "error": "Source unavailable", "until": now + 30}
        cache[key] = result
        return result


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        if (
            self.path not in ("/api/bookmarks", "/api/finding-decisions", "/api/nac", "/api/logout")
            or self.headers.get("Origin") != "https://home.example.org"
            or self.headers.get_content_type() != "application/json"
            or self.headers.get("X-Home-Edit") != "1"
        ):
            self.send_error(403)
            return
        if self.path == "/api/logout":
            return access.logout(self)
        if self.path != "/api/bookmarks" and not access.authorized(self):
            return access.send(
                self, 403, {"error": "Sign in to Home Lab with Authentik to make this change."}
            )
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 8192:
                raise ValueError("Invalid request size.")
            self.connection.settimeout(6)
            payload = json.loads(self.rfile.read(length))
            if not isinstance(payload, dict):
                raise ValueError("Invalid request.")
            if self.path == "/api/nac":
                return access.send(self, 200, access.registry(payload))
            if self.path == "/api/bookmarks":
                with locks["directory"]:
                    bookmarks.save(payload)
                    saved = directory()
                    cache.pop("directory", None)
            else:
                with locks["updates"]:
                    dispositions.save(payload, updates())
                    cache.pop("updates", None)
                    saved = updates()
            body = json.dumps(
                dict(data=saved, at=int(time.time()), until=int(time.time()) + 10)
            ).encode()
            status = 200
        except ValueError as exc:
            body = json.dumps(dict(error=str(exc))).encode()
            status = 400
        except OSError:
            body = b'{"error":"Shared storage unavailable. Try again."}'
            status = 503
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        try:
            self.serve_get()
        except (BrokenPipeError, ConnectionResetError):
            pass  # Browser navigation cancelled the request.

    def serve_get(self):
        path = urlsplit(self.path).path
        if path in ("/auth/login", "/auth/callback", "/api/session"):
            return access.handle(self, path)
        if path == "/api/nac":
            try:
                return access.send(
                    self, 200, dict(data=access.registry(), until=int(time.time()) + 30)
                )
            except (OSError, ValueError):
                return access.send(self, 503, {"error": "Registry unavailable"})
        if path in ("/radar.gif", "/radar-loop.gif"):
            try:
                body = weather.radar(path == "/radar-loop.gif")
            except (OSError, ValueError):
                return self.send_error(503)
            self.send_response(200)
            self.send_header("Content-Type", "image/gif")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "private, max-age=120")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)
            return
        mime = {
            "/world.svg": "image/svg+xml",
            "/suncalc.js": "text/javascript",
            "/weather.js": "text/javascript",
            "/telemetry.js": "text/javascript",
            "/telemetry.css": "text/css",
            "/monitor.js": "text/javascript",
            "/visitors.js": "text/javascript",
            "/executive.js": "text/javascript",
            "/hab-art.js": "text/javascript",
            "/classic.js": "text/javascript",
            "/Habblaud-LICENSE": "text/plain",
            "/floor.js": "text/javascript",
            "/office.js": "text/javascript",
            "/lab.js": "text/javascript",
            "/office.css": "text/css",
            "/media.js": "text/javascript",
            "/editor.js": "text/javascript",
            "/": "text/html",
            "/app.js": "text/javascript",
            "/style.css": "text/css",
        }
        if path.startswith("/poster/"):
            try:
                content, body = feeds.poster(path[8:])
            except Exception:
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", content)
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Cache-Control", "private, max-age=3600")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path == "/icons.json":
            body = bookmarks.CATALOG.read_bytes()
            content = "application/json"
        elif path in mime:
            body = (WEB / ("index.html" if path == "/" else path[1:])).read_bytes()
            content = mime[path]
        elif path == "/healthz":
            body = b"ok"
            content = "text/plain"
        elif path == "/api/development":
            try:
                snapshot = json.loads(development.FILE.read_text())
                result = dict(
                    data=development.project(snapshot, access.authorized(self)),
                    until=int(time.time()) + 60,
                )
            except (OSError, ValueError, KeyError, TypeError):
                result = dict(error="Source unavailable", until=int(time.time()) + 30)
            body = json.dumps(result).encode()
            content = "application/json"
        elif path == "/api/contentDetails":
            # Keep device and destination details out of the shared stale-on-error cache.
            try:
                result = dict(data=telemetry.content_details(), until=int(time.time()) + 90)
            except Exception:
                result = dict(error="Source unavailable", until=int(time.time()) + 30)
            body = json.dumps(result).encode()
            content = "application/json"
        elif path == "/api/updateSummary":
            # Reuse the inventory cache without sending package details to every overview.
            snapshot = cached("updates")
            rows = (snapshot.get("data") or {}).get("rows", [])
            brief = [
                dict(state=r["state"], priority=r["priority"], basis=r["basis"], kev=r["kev"])
                for r in rows
            ]
            body = json.dumps(dict(snapshot, data=dict(rows=brief))).encode()
            content = "application/json"
        elif path.startswith("/api/") and path[5:] in sources:
            body = json.dumps(cached(path[5:]), allow_nan=False).encode()
            content = "application/json"
        else:
            self.send_error(404)
            return
        self.send_response(200)
        if path == "/icons.json":
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Type", content + "; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
        )
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


class PortalServer(ThreadingHTTPServer):
    # Browser fan-out for artwork, gauges and feeds can exceed the default backlog of five.
    request_queue_size = 64


if __name__ == "__main__":
    PortalServer(("", 8080), Handler).serve_forever()

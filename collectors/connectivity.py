"""Fixed targets only. No requests from the UI can initiate probes."""

from collections import deque
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread
import json
import os
import socket
import struct
import time

TARGETS = ("1.1.1.1", "8.8.8.8", "9.9.9.9")
history = deque(maxlen=7 * 2880)


def ping(ip):
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_ICMP) as sock:
        sock.settimeout(1.5)
        sock.connect((ip, 0))
        payload = os.urandom(12)
        start = time.monotonic()
        sock.send(struct.pack("!BBHHH", 8, 0, 0, 0, 1) + payload)
        reply = sock.recv(128)
        if reply[0] == 0 and reply[8:] == payload:
            return round(1000 * (time.monotonic() - start), 1)


def probe(ip):
    try:
        return ping(ip)
    except PermissionError:
        return "unsupported"
    except OSError:
        return None


def dns():
    try:
        return bool(socket.getaddrinfo("example.com", 443, socket.AF_INET))
    except OSError:
        return False


def sample():
    with ThreadPoolExecutor(4) as pool:
        while True:
            start = time.monotonic()
            stamp = int(time.time())
            lookup = pool.submit(dns)
            results = list(pool.map(probe, TARGETS))
            history.append((stamp, results, lookup.result()))
            time.sleep(max(1, 30 - (time.monotonic() - start)))


def report(records):
    incidents = []
    prev = None
    for stamp, values, resolved in records:
        gap = prev is not None and stamp - prev > 50
        if gap and incidents and not incidents[-1]["end"]:
            incidents[-1].update(end=prev + 30, uncertain=True)
        prev = stamp
        issue = (
            "Probe unavailable"
            if "unsupported" in values
            else "All targets unreachable"
            if all(n is None for n in values)
            else "DNS check failed"
            if not resolved
            else ""
        )
        if incidents and not incidents[-1]["end"] and incidents[-1]["issue"] != issue:
            incidents[-1]["end"] = stamp
        if issue and (not incidents or incidents[-1]["end"]):
            incidents.append(dict(start=stamp, end=None, issue=issue))
    stats = []
    for i, ip in enumerate(TARGETS):
        ok = [r[i] for _, r, _ in records if isinstance(r[i], (float, int))]
        lost = sum(r[i] is None for _, r, _ in records)
        diffs = [abs(a - b) for a, b in zip(ok, ok[1:])]
        stats.append(
            dict(
                ip=ip,
                loss=100 * lost / (lost + len(ok)) if lost + len(ok) else None,
                latency=sum(ok) / len(ok) if ok else None,
                jitter=sum(diffs) / len(diffs) if diffs else None,
            )
        )
    return dict(
        first=records[0][0],
        at=prev,
        targets=stats,
        incidents=incidents[-50:][::-1],
        replies=sum(isinstance(x, (float, int)) for x in records[-1][1]),
        dns=records[-1][2],
        count=len(records),
        events=len(incidents),
    )


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        hours = {"/6": 6, "/24": 24, "/168": 168}.get(self.path)
        if not hours:
            return self.send_error(404)
        records = [x for x in history.copy() if x[0] >= time.time() - hours * 3600]
        if not records or time.time() - records[-1][0] > 90:
            return self.send_error(503)
        payload = json.dumps(report(records)).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)


if __name__ == "__main__":
    Thread(target=sample, daemon=True).start()
    HTTPServer(("0.0.0.0", 8092), Handler).serve_forever()

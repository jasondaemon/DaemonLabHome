"""Match only the reader's recent blocks. No arbitrary DNS log query endpoint."""

import ipaddress
import json
import os
import sqlite3
from contextlib import closing
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.request import urlopen


def matches(db, rows, resolver):
    for b in rows:
        if b["ip"] != resolver or not b.get("dns") or not b["domain"] or "," in b["domain"]:
            continue
        at = b["time"] / 1000
        clients = db.execute(
            """
            SELECT DISTINCT client FROM queries
            WHERE timestamp BETWEEN ? AND ? AND forward = ?
              AND lower(rtrim(domain,'.')) = ? LIMIT 2
        """,
            (at - 1, at + 1, b["address"] + "#53", b["domain"].lower().rstrip(".")),
        ).fetchall()
        if clients:
            client = str(ipaddress.ip_address(clients[0][0])) if len(clients) == 1 else "ambiguous"
            yield [b["time"], b["domain"], b["address"], client]


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path != "/matches":
            self.send_error(404)
            return
        try:
            with urlopen("http://flows.metrics.svc:8088/recent", timeout=2) as r:
                data = json.loads(r.read(8_000_000))
            with closing(
                sqlite3.connect("file:/state/pihole-FTL.db?mode=ro", uri=True, timeout=0.5)
            ) as db:
                payload = json.dumps(
                    list(matches(db, data["rows"], os.environ["RESOLVER"]))
                ).encode()
        except Exception as error:
            print(type(error).__name__, flush=True)
            self.send_error(503)
            return
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)


if __name__ == "__main__":
    HTTPServer(("0.0.0.0", 8091), Handler).serve_forever()

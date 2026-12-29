"""Read-only sample server. Never dispatch requests to the integration handlers."""

from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
import sys
import time
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import server

snapshot = json.loads((ROOT / "sample.json").read_text())


def refresh_times(value, offset):
    """Keep the captured time intervals as the sample moves to the current day."""
    if isinstance(value, dict):
        return {k: refresh_times(v, offset) for k, v in value.items()}
    if isinstance(value, list):
        return [refresh_times(v, offset) for v in value]
    if isinstance(value, int) and abs(value - snapshot["at"]) < 8 * 86400:
        return value + offset
    if isinstance(value, str) and value.startswith("2026-10"):
        current = datetime.fromtimestamp(snapshot["at"] + offset, timezone.utc)
        if "T" in value:
            return current.isoformat()
        if len(value) == 7:
            return current.strftime("%Y-%m")
        return (
            date.fromisoformat(value) + timedelta(days=(current.date() - date(2026, 10, 16)).days)
        ).isoformat()
    return value


class Demo(server.Handler):
    def do_POST(self):
        self.send_error(405, "Read-only demo")

    def serve_get(self):
        path = urlsplit(self.path).path
        if path in ("/", "/healthz", "/Habblaud-LICENSE") or path.endswith((".js", ".css", ".svg")):
            # The portal's static allowlist is shared by the demo and live server.
            if path.count("/") == 1:
                return super().serve_get()
        if path == "/api/session":
            payload = {"admin": False}
        elif path.startswith("/api/"):
            at = int(time.time())
            key = path[5:]
            sample = snapshot["sample"]
            if key in sample:
                payload = dict(
                    at=at, until=at + 60, data=refresh_times(sample[key], at - snapshot["at"])
                )
            else:
                payload = dict(error="No example for this view", until=at + 60)
        else:
            return self.send_error(404)
        body = json.dumps(payload).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    host = "0.0.0.0" if "--container" in sys.argv else "127.0.0.1"
    server.PortalServer((host, 8080), Demo).serve_forever()

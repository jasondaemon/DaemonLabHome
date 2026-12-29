"""Fixed Washington, DC NWS station, forecast grid and KLWX radar."""

from datetime import datetime
import json
from threading import Lock
import time
from urllib.request import Request, urlopen

GRID = "https://api.weather.gov/gridpoints/LWX/96,70/forecast"
STATION = "https://api.weather.gov/stations/KDCA/observations/latest"
HEADERS = {"User-Agent": "DaemonLab/1.0 (https://home.example.org)"}
_lock = Lock()
_images = {}


def properties(url):
    with urlopen(Request(url, headers=HEADERS), timeout=7) as response:
        return json.loads(response.read(1_000_000))["properties"]


def observation():
    p = properties(STATION)
    temp = p["temperature"]
    if temp["unitCode"] != "wmoUnit:degC" or not -90 <= temp["value"] <= 65:
        raise ValueError("Invalid station temperature")
    return dict(
        at=int(datetime.fromisoformat(p["timestamp"]).timestamp()),
        temp=round(temp["value"] * 1.8 + 32),
        description=p.get("textDescription") or "",
    )


def forecast(hourly=False):
    rows = properties(GRID + ("/hourly" if hourly else ""))["periods"]
    return [
        dict(
            label=r["name"],
            start=r["startTime"],
            end=r["endTime"],
            temp=r["temperature"],
            rain=(r.get("probabilityOfPrecipitation") or {}).get("value"),
            brief=r["shortForecast"],
            detail=r["detailedForecast"],
            wind=r["windDirection"] + " " + r["windSpeed"],
        )
        for r in rows[: 36 if hourly else 14]
        if r["temperatureUnit"] == "F"
    ]


def radar(loop):
    with _lock:
        now = time.monotonic()
        if _images.get(loop, (0,))[0] <= now:
            suffix = "loop" if loop else "0"
            url = f"https://radar.weather.gov/ridge/standard/KLWX_{suffix}.gif"
            with urlopen(Request(url, headers=HEADERS), timeout=10) as r:
                body = r.read(6_000_001)
            if not body.startswith((b"GIF89a", b"GIF87a")) or len(body) > 6_000_000:
                raise ValueError("Invalid radar image")
            _images[loop] = (now + 240, body)
        return _images[loop][1]

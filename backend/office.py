"""Read-only latest turn per desk. Never forward arbitrary upstream fields."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
import json
from pathlib import Path
import time
from urllib.request import urlopen

ROSTER = json.loads(Path(__file__).with_name("roster.json").read_text())


def stamp(value):
    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if dt.tzinfo is None or not 0 < dt.timestamp() <= time.time() + 60:
        raise ValueError()
    return int(dt.timestamp())


PHASES = (
    "thinking",
    "analyzing",
    "coding",
    "testing",
    "building",
    "searching",
    "reading",
    "planning",
    "writing",
    "coordinating",
)


def work_phase(record, start):
    try:
        phase = record.get("phase")
        if phase in PHASES:
            at = stamp(record["phase_at"])
            if start <= at and 0 <= time.time() - at < 45:
                return phase
    except (ValueError, TypeError, AttributeError, KeyError, OverflowError):
        pass
    return "thinking" if 0 <= time.time() - start < 12 else "working"


def desk(key):
    row = ROSTER[key]
    identity = dict(id=key, name=row["name"], room=row["alias"], role=row["role"])
    try:
        with urlopen(row["url"], timeout=3.5) as response:
            record = json.loads(response.read(4096))
        stamp(record["timestamp"])
        if "start" not in record:
            return dict(identity, state="idle")
        start = stamp(record["start"])
        client = record.get("client")
        result = dict(
            identity, start=start, client=client if client in ("paperclip", "desktop") else None
        )
        if "end" in record:
            end = stamp(record["end"])
            if end < start:
                raise ValueError()
            return dict(result, end=end, state="stopped" if record.get("stopped") else "complete")
        if time.time() - start >= 7200:
            return dict(result, state="unconfirmed")
        return dict(result, state="working", phase=work_phase(record, start))
    except (OSError, ValueError, TypeError, AttributeError, KeyError, OverflowError):
        return dict(identity, state="unavailable")


def snapshot():
    with ThreadPoolExecutor(max_workers=12) as pool:
        return list(pool.map(desk, ROSTER))


def quota(record):
    if not isinstance(record, dict) or type(record.get("at")) not in (int, float):
        return []
    at = record["at"]
    if not 0 < at <= time.time() + 60 or not isinstance(record.get("windows"), list):
        return []
    return [
        dict(at=int(at), minutes=w["minutes"], reset=w["reset"], used=w["used"])
        for w in record["windows"][:2]
        if isinstance(w, dict)
        and type(w.get("minutes")) is int
        and 0 < w["minutes"] <= 44640
        and type(w.get("reset")) is int
        and time.time() < w["reset"] <= at + w["minutes"] * 60 + 120
        and type(w.get("used")) in (int, float)
        and 0 <= w["used"] <= 100
    ]


def budget(path):
    try:
        report = json.loads(path.read_text())
        row = report["budget"]
        if (
            -60 <= time.time() - report["at"] <= 60
            and row["period"] == time.strftime("%Y-%m", time.gmtime())
            and all(
                type(row[k]) in (float, int) and 0 <= row[k] < 1e9
                for k in ("cap", "charged", "reserved")
            )
            and row["cap"] > 0
        ):
            return {k: row[k] for k in ("period", "cap", "charged", "reserved")}
    except (OSError, KeyError, ValueError, TypeError):
        pass
    return None


def helpers(key):
    import re

    try:
        with urlopen(ROSTER[key]["url"].removesuffix("status") + "visitors", timeout=3) as response:
            report = json.loads(response.read(8192))
            records = report["rows"]
        rows = []
        for item in records[:16]:
            if not re.fullmatch("[0-9a-f]{12}", item["key"]) or item["role"] not in (
                "helper",
                "worker",
                "explorer",
            ):
                continue
            start = stamp(item["start"])
            end = stamp(item["end"]) if "end" in item else None
            if (end or start) < time.time() - 604800 or (end and end < start):
                continue
            state = (
                ("stopped" if item.get("stopped") else "complete")
                if end
                else ("working" if time.time() - start < 7200 else "unconfirmed")
            )
            rows.append(
                dict(
                    key=item["key"],
                    owner=key,
                    role=item["role"],
                    start=start,
                    end=end,
                    state=state,
                    phase=work_phase(item, start) if state == "working" else None,
                )
            )
        return rows, quota(report.get("limits"))
    except (OSError, ValueError, TypeError, AttributeError, KeyError, OverflowError):
        return None


def calls(path):
    import re

    try:
        report = json.loads(path.read_text())
        if not -60 <= time.time() - report["at"] <= 60:
            return None
        rows = []
        for r in report["rows"][:100]:
            if (
                r["state"] not in ("charged", "reserved", "rejected")
                or not re.fullmatch("[0-9a-f]{16}", r["key"])
                or not re.fullmatch("[a-zA-Z0-9_.:-]{1,64}", r["role"])
                or not re.fullmatch("[a-zA-Z0-9_.:-]{1,48}", r["model"])
                or type(r["start"]) is not int
            ):
                continue
            rows.append(
                dict(
                    key=r["key"],
                    role=r["role"],
                    model=r["model"],
                    state=r["state"],
                    start=r["start"],
                    usd=r["usd"] if type(r.get("usd")) in (float, int) else None,
                )
            )
        return rows
    except (OSError, ValueError, TypeError, AttributeError, KeyError):
        return None


def visitors():
    directory = Path("/visits")
    keys = [
        k
        for k in ROSTER
        if k != "kiosk" and ROSTER[k]["url"].endswith(".example-office.svc:8787/status")
    ]
    with ThreadPoolExecutor(max_workers=12) as pool:
        results = pool.map(helpers, keys)
        try:
            (directory / "request").touch()
            deadline = time.monotonic() + 1.8
            while time.monotonic() < deadline:
                try:
                    if all(
                        time.time() - (directory / file).stat().st_mtime < 8
                        for file in ("calls", "activity")
                    ):
                        break
                except FileNotFoundError:
                    pass
                time.sleep(0.1)
        except OSError:
            pass
        api = calls(directory / "calls")
        desks = dict(zip(keys, results))
    # Shared account. Never sum identical rate-limit snapshots across agents.
    windows = {}
    for _, limits in filter(None, desks.values()):
        for w in limits:
            if w["at"] > windows.get(w["minutes"], {}).get("at", 0):
                windows[w["minutes"]] = w
    return dict(
        activity=activity(directory / "activity"),
        budget=budget(directory / "calls"),
        limits=[windows[k] for k in sorted(windows)],
        helpers=sorted(
            [r for group, _ in filter(None, desks.values()) for r in group],
            key=lambda r: r["end"] or r["start"],
            reverse=True,
        ),
        missing=[k for k, v in desks.items() if v is None],
        calls=api,
    )


def clean_run(r, desktop=False):
    import re

    state = r.get("status", "running")
    if state not in ("running", "succeeded", "failed", "cancelled", "complete", "stopped"):
        return
    start = r.get("start")
    finish = r.get("finish")
    if type(start) is not int or not time.time() - 604800 <= start <= time.time() + 60:
        return
    if finish is not None and (type(finish) is not int or not start <= finish <= time.time() + 60):
        return
    if state == "running" and not finish and time.time() - start > 7200:
        state = "unconfirmed"
    counts = [r.get(k) for k in (["tokens"] if desktop else ["input", "output", "cached"])]
    valid = [n for n in counts if type(n) is int and 0 <= n < 10**12]
    issue = r.get("issue")
    return dict(
        start=start,
        finish=finish,
        state=state,
        source="Desktop" if desktop else "Paperclip",
        tokens=sum(valid) if valid else None,
        issue=issue
        if isinstance(issue, str) and re.fullmatch(r"DEMO-[0-9]{1,10}", issue)
        else None,
    )


def task_links(items, runs):
    import re

    links = {}
    for item in items or []:
        kind = item.get("kind")
        if kind not in ("blocked", "review", "approvals"):
            continue
        issue = item.get("issue")
        if isinstance(issue, str) and re.fullmatch(r"DEMO-[0-9]{1,10}", issue):
            links.setdefault(kind, []).append(issue)
        elif item.get("chat") is True:
            links.setdefault(kind, []).append("chat")
    if runs and runs[0]["state"] == "failed" and runs[0]["issue"]:
        links["error"] = [runs[0]["issue"]]
    return links


def activity(path):
    try:
        report = json.loads(path.read_text())
        if not -60 <= time.time() - report["at"] <= 60:
            return
        ids = {v["name"]: k for k, v in ROSTER.items()}
        result = {}
        for a in report["rows"]:
            if a["name"] not in ids:
                continue
            runs = list(filter(None, map(clean_run, (a["runs"] or [])[:300])))
            flags = {
                k: a[k]
                for k in ("blocked", "review", "approvals")
                if type(a.get(k)) is int and a[k] > 0
            }
            if a.get("error") is True or (runs and runs[0]["state"] == "failed"):
                flags["error"] = 1
            result[ids[a["name"]]] = dict(
                flags=flags, runs=runs, tasks=task_links(a.get("tasks"), runs)
            )
        return result
    except (OSError, KeyError, TypeError, ValueError, AttributeError):
        return None


def timeline():
    def fetch(key):
        try:
            url = ROSTER[key]["url"].removesuffix("status") + "history"
            with urlopen(url, timeout=5) as response:
                rows = json.loads(response.read(65536))["rows"]
            return list(filter(None, (clean_run(r, True) for r in rows[:300])))
        except (OSError, KeyError, TypeError, ValueError, AttributeError):
            return None

    keys = [k for k in ROSTER if k != "kiosk"]
    with ThreadPoolExecutor(max_workers=11) as pool:
        return dict(zip(keys, pool.map(fetch, keys)))

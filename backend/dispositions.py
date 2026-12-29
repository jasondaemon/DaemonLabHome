"""Keep shared finding decisions and review history on the portal's state volume."""

import contextlib
import fcntl
import json
import os
from pathlib import Path
import tempfile
import time

ROOT = Path("/state")
STATUSES = ("Not applicable", "False positive", "Open")
KEYS = ("workload", "digest", "id", "package", "version")


def key(record):
    return tuple(record[field] for field in KEYS)


def read():
    try:
        return json.loads((ROOT / "finding-decisions.json").read_text())
    except FileNotFoundError:
        return []


def save(payload, inventory):
    if not isinstance(payload, dict) or any(not isinstance(payload.get(k), str) for k in KEYS):
        raise ValueError("Choose a finding and workload.")
    status = payload.get("status")
    reason = payload.get("reason")
    if status not in STATUSES or not isinstance(reason, str) or not 0 < len(reason.strip()) <= 600:
        raise ValueError("Choose a disposition and enter a reason of up to 600 characters.")
    target = key(payload)
    if not any(
        key(dict(issue, digest=scan["digest"], workload=payload["workload"])) == target
        for row in inventory["rows"]
        for scan in row["scans"]
        if payload["workload"] in scan["workloads"]
        for issue in scan["issues"]
    ):
        raise ValueError(
            "This finding and workload are no longer in the current scan. Refresh and try again."
        )
    with (ROOT / "finding-decisions.lock").open("a") as guard:
        fcntl.flock(guard, fcntl.LOCK_EX)
        history = read()
        previous = next((r for r in reversed(history) if key(r) == target), None)
        if payload.get("revision") != (previous["revision"] if previous else 0):
            raise ValueError("This decision changed. Refresh and try again.")
        revision = len(history) + 1
        history.append(
            dict(
                zip(KEYS, target),
                status=status,
                reason=reason.strip(),
                at=int(time.time()),
                revision=revision,
            )
        )
        with tempfile.NamedTemporaryFile("w", dir=ROOT, delete=False) as tmp:
            try:
                with tmp:
                    json.dump(history, tmp)
                    tmp.flush()
                    os.fsync(tmp.fileno())
                os.replace(tmp.name, ROOT / "finding-decisions.json")
            finally:
                with contextlib.suppress(FileNotFoundError):
                    os.unlink(tmp.name)

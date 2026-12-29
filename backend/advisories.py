"""Join inventory rows only to observed digests or explicit immutable pins."""

from datetime import datetime
import re
import time
from dispositions import key as decision_key

PRIORITY = ["Urgent", "Critical", "High", "Medium", "Low", "Unknown", "No findings"]


def change(row):
    if row["state"] == "major-review":
        return "Major"
    if row["state"] == "different-digest":
        return "Digest"
    if row["state"] == "match":
        return "Current"
    if row["state"] == "newer-tag":
        old = row["image"].split("@")[0].rsplit(":", 1)[-1]
        pair = [re.match(r"^v?(\d+)\.(\d+)\.(\d+)(.*)$", s) for s in (old, row.get("target") or "")]
        if all(pair) and pair[0][4] == pair[1][4]:
            if pair[0][1] != pair[1][1]:
                return "Major"
            return "Minor" if pair[0][2] != pair[1][2] else "Patch"
    return "Review"


def severity(counts, kev, eol, incomplete):
    if kev:
        return "Critical"
    if counts.get("CRITICAL") or counts.get("HIGH") or eol:
        return "High"
    if incomplete or counts.get("UNKNOWN"):
        return "Unknown"
    if counts.get("MEDIUM"):
        return "Medium"
    if counts.get("LOW"):
        return "Low"
    return "No findings"


def triage(scan, workloads, unresolved_workloads, decisions):
    counts = scan["counts"].copy()
    open_kev = set()
    displayed_kev = set()
    reviewed = 0
    fixable = scan["fixable"]
    issues = []
    for issue in scan["issues"]:
        matching = {}
        for workload in workloads:
            saved = decisions.get(
                decision_key(dict(issue, workload=workload, digest=scan["digest"]))
            )
            if saved:
                matching[workload] = saved
        closed = (
            bool(workloads)
            and not unresolved_workloads
            and all(
                matching.get(workload, {}).get("status", "Open") != "Open" for workload in workloads
            )
        )
        issues.append(dict(issue, decisions=matching, reviewed=closed))
        if issue["kev"]:
            displayed_kev.add(issue["id"])
            if not closed:
                open_kev.add(issue["id"])
        if closed:
            reviewed += 1
            counts[issue["severity"]] -= 1
            fixable -= bool(issue["fix"])
    # The scanner sorts KEVs first, so a non-KEV row proves all KEV packages are shown.
    complete_kev = len(issues) == sum(scan["counts"].values()) or any(not i["kev"] for i in issues)
    kev = scan["kev"] - len(displayed_kev - open_kev) if complete_kev else scan["kev"]
    return dict(
        scan,
        counts=counts,
        fixable=fixable,
        kev=kev,
        issues=issues,
        workloads=workloads,
        reviewed=reviewed,
    )


def assess(row, report, now, decisions=None, *, fresh_inventory=True):
    observed = row.get("observed") or []
    pin = row["image"].partition("@")[2]
    digests = observed or ([pin] if pin else [])
    notes = []
    scans = []
    scopes = row.get("scopes", {})
    known_workloads = {workload for digest, works in scopes.items() if digest for workload in works}
    unresolved_workloads = set(scopes.get("", [])) - known_workloads
    if not digests:
        notes.append("No observed digest or immutable pin")
    for key in digests:
        result = report.get("results", {}).get(key)
        if not result:
            notes.append("Awaiting scan")
            continue
        if result.get("error"):
            notes.append(result["error"])
            continue
        if (
            now - result["at"] > 36 * 3600
            or now - datetime.fromisoformat(result["db"]).timestamp() > 72 * 3600
        ):
            notes.append("Stale scan")
            continue
        if not result.get("catalog"):
            notes.append("KEV feed unavailable")
        scans.append(
            triage(
                dict(result, digest=key), scopes.get(key, []), unresolved_workloads, decisions or {}
            )
        )
    counts = {
        k: sum(s["counts"].get(k, 0) for s in scans)
        for k in ("CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN")
    }
    kev = sum(s["kev"] for s in scans)
    priority = severity(counts, kev, any(s.get("eol") for s in scans), notes)
    # A mutable tag may serve different builds on the LAN and the public edge.
    # Apply the uplift to each public build once, then take the highest priority.
    base = priority
    external = {d: row["external"][d] for d in observed if row.get("external", {}).get(d)}
    internal = (
        fresh_inventory
        and not external
        and bool(known_workloads)
        and not unresolved_workloads
        and all(scopes.get(d) for d in digests)
        and known_workloads.issubset(row.get("internalWorkloads", []))
    )
    for scan in scans:
        scan["routes"] = external.get(scan["digest"], [])
        if not scan["routes"]:
            continue
        level = severity(scan["counts"], scan["kev"], scan.get("eol"), not scan.get("catalog"))
        if level in ("Unknown", "No findings"):
            continue
        promoted = PRIORITY[PRIORITY.index(level) - 1]
        priority = min(priority, promoted, key=PRIORITY.index)
    if internal and not notes and priority in ("Critical", "High", "Medium"):
        priority = PRIORITY[PRIORITY.index(priority) + 1]
    return dict(
        priority=priority,
        base=base,
        publicServices=sorted({name for routes in external.values() for name in routes}),
        exposure="External" if external else "Internal" if internal else "Unclassified",
        rank=PRIORITY.index(priority),
        change=change(row),
        basis="Running" if observed else "Pinned" if pin else "Unknown",
        scans=scans,
        notes=sorted(set(notes)),
        kev=kev,
        counts=counts,
        total=sum(counts.values()),
        fixable=sum(s["fixable"] for s in scans),
        reviewed=sum(s["reviewed"] for s in scans),
    )


def join(inventory, report, history=()):
    now = time.time()
    try:
        fresh_inventory = (
            0 <= now - datetime.fromisoformat(inventory["started"]).timestamp() <= 36 * 3600
        )
    except (KeyError, TypeError, ValueError):
        fresh_inventory = False
    inventory["audit"] = {k: v for k, v in report.items() if k != "results"}
    decisions = {decision_key(item): item for item in history}
    inventory["history"] = list(reversed(history))
    for row in inventory["rows"]:
        row.update(assess(row, report, now, decisions, fresh_inventory=fresh_inventory))
    inventory["rows"].sort(
        key=lambda r: (r["rank"], -r["kev"], -r["counts"]["CRITICAL"], -r["counts"]["HIGH"])
    )
    return inventory

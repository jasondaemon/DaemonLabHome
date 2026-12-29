"""Bounded, GET-only source control snapshot. No credentials in the portal."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import time
from urllib.request import build_opener, HTTPRedirectHandler, Request

BASE = {"forgejo": "https://git.example.org/api/v1", "github": "https://api.github.com"}
FILE = Path("/state/development/activity.json")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def read(provider, path):
    headers = {"User-Agent": "DaemonLab-Home/1"}
    if provider == "forgejo":
        headers["Authorization"] = "token " + Path("/keys/forgejo").read_text().strip()
    req = Request(BASE[provider] + path, headers=headers)
    with build_opener(NoRedirect).open(req, timeout=10) as r:
        return json.loads(r.read(8000000))


def stamp(value):
    if isinstance(value, int):
        return value
    return int(datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp())


def title(s):
    return (" ".join(str(s or "").splitlines()[:1]))[:135]


def repository(provider, repo, now):
    gh = provider == "github"
    name = repo["name"]
    path = "/repos/example-owner/" + name
    result = dict(
        name=name,
        private=bool(repo.get("private", True) or repo.get("internal")),
        branch=repo.get("default_branch", ""),
        missing=[],
        commits=[],
        pulls=[],
        run=None,
    )

    def get(key, suffix):
        try:
            return read(provider, path + suffix)
        except Exception as exc:
            print(provider, key, getattr(exc, "code", type(exc).__name__), flush=True)
            result["missing"].append(key)
            return None

    if not repo.get("empty"):
        # Both platforms list newest default-branch commits first. Cap busy repos.
        for page in range(1, 2 if gh else 5):
            size = 100 if gh else 50
            rows = get(
                "commits",
                f"/commits?limit={size}&per_page={size}&page={page}&stat=false&files=false&verification=false",
            )
            if not rows:
                break
            for row in rows:
                c = row["commit"]
                at = stamp(c["committer"]["date"])
                if page == 1 and "last" not in result:
                    result["last"] = at
                if now - 604800 <= at <= now:
                    result["commits"].append([at, row["sha"], title(c["message"])])
            if len(rows) < size or at < now - 604800:
                break
        else:
            result["capped"] = True
    if repo.get("has_pull_requests", True):
        pulls = get(
            "pulls", "/pulls?state=open&sort=updated&direction=desc&limit=50&per_page=50&page=1"
        )
        for p in pulls or []:
            result["pulls"].append(
                [stamp(p["updated_at"]), int(p["number"]), title(p["title"]), bool(p.get("draft"))]
            )
        result["open"] = (
            repo.get("open_pr_counter", len(result["pulls"])) if pulls is not None else None
        )
        result["more"] = gh and len(result["pulls"]) == 50
    else:
        result["open"] = 0
    if repo.get("has_actions", True):
        runs = get("actions", "/actions/runs?page=1&limit=1&per_page=1")
        if runs and runs.get("workflow_runs"):
            r = runs["workflow_runs"][0]
            result["run"] = [
                stamp(r["created_at"] if gh else r["created"]),
                int(r["id"] if gh else r["index_in_repo"]),
                r.get("conclusion") or r["status"],
                title(r.get("name") or r.get("workflow_id")),
            ]
    return result


def collect(provider, now):
    repos = read(provider, "/users/example-owner/repos?limit=50&per_page=100&page=1")
    eligible = [
        r
        for r in repos
        if not r.get("archived")
        and not r.get("empty")
        and r["owner"]["login"].lower() == "example-owner"
        and re.fullmatch("[A-Za-z0-9_.-]+", r["name"])
    ]
    eligible.sort(key=lambda r: r.get("pushed_at") or r.get("updated_at") or "", reverse=True)
    cap = 8 if provider == "github" else 50
    result = dict(
        at=now,
        rows=[],
        skipped=max(len(eligible) - cap, 0),
        limited=len(repos) >= (100 if provider == "github" else 50),
    )
    with ThreadPoolExecutor(2) as pool:
        jobs = [pool.submit(repository, provider, r, now) for r in eligible[:cap]]
        for job in jobs:
            try:
                result["rows"].append(job.result())
            except Exception as exc:
                print(provider, "repo", type(exc).__name__, flush=True)
                result["skipped"] += 1
    if not result["rows"]:
        raise ValueError("Empty provider")
    return result


def project(snapshot, admin):
    out = {}
    for key, d in snapshot.items():
        visible = [r for r in d["rows"] if admin or not r["private"]]
        out[key] = dict(d, rows=visible, hidden=len(d["rows"]) - len(visible))
    return out


def main():
    now = int(time.time())
    snapshot = json.loads(FILE.read_text()) if FILE.exists() else {}
    for provider in BASE:
        try:
            d = collect(provider, now)
            print(
                provider,
                len(d["rows"]),
                "repositories",
                sum(len(r["commits"]) for r in d["rows"]),
                "commits",
                sum(len(r["missing"]) for r in d["rows"]),
                "missing",
                d["skipped"],
                "skipped",
                flush=True,
            )
            snapshot[provider] = d
        except Exception as exc:
            print(provider, "unavailable", getattr(exc, "code", type(exc).__name__), flush=True)
            snapshot.setdefault(provider, dict(rows=[], at=0, skipped=0))["error"] = True
    tmp = FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(snapshot, separators=(",", ":")))
    os.replace(tmp, FILE)
    if any(s.get("error") for s in snapshot.values()):
        raise SystemExit(1)


if __name__ == "__main__":
    main()

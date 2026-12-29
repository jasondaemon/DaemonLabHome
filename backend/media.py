"""Read-only, fixed media requests. Keep credentials, account and client details server-side."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import build_opener, HTTPRedirectHandler, Request
import hashlib
import json
import re
import threading

PORTS = {"sonarr": 8989, "radarr": 7878, "prowlarr": 9696}
KEYS = Path("/media-keys")
ART = {}
art_lock = threading.Lock()


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def fetch(app, path, **params):
    key = (KEYS / app).read_text().strip()
    if app == "tautulli":
        req = Request(
            "http://tautulli:8181/tautulli/api/v2?"
            + urlencode(dict(cmd=path, apikey=key, **params))
        )
    else:
        url = f"http://{app}.{app}.svc.cluster.local:{PORTS[app]}/{path}"
        req = Request(url + ("?" + urlencode(params) if params else ""), headers={"X-Api-Key": key})
    with build_opener(NoRedirect).open(req, timeout=6) as r:
        kind = r.headers.get_content_type()
        limit = 600_000 if kind.startswith("image/") else 9_000_000
        payload = r.read(limit + 1)
        if len(payload) > limit:
            raise ValueError("Response too large")
        return kind, payload


def api(app, path, **params):
    content = json.loads(fetch(app, path, **params)[1])
    if app == "tautulli":
        if content["response"]["result"] != "success":
            raise ValueError("Tautulli unavailable")
        return content["response"]["data"]
    return content


def artwork(app, ref):
    if app == "tautulli":
        if not re.fullmatch(r"/library/metadata/[0-9]+/thumb(?:/[0-9]+)?", str(ref)):
            return None
    elif not isinstance(ref, int) or ref < 1:
        return None
    token = hashlib.sha256(f"{app}/{ref}".encode()).hexdigest()[:24]
    with art_lock:
        ART[token] = (app, ref)
        if len(ART) > 2048:
            ART.pop(next(iter(ART)))
    return "/poster/" + token


@lru_cache(maxsize=40)
def poster(token):
    app, ref = ART[token]
    if app == "tautulli":
        kind, body = fetch(app, "pms_image_proxy", img=ref, width=240, height=360)
    else:
        kind, body = fetch(app, f"MediaCover/{ref}/poster-250.jpg")
    if kind not in ("image/jpeg", "image/png", "image/webp"):
        raise ValueError("No poster")
    return kind, body


def number(value):
    try:
        return int(float(value or 0))
    except (ValueError, TypeError, OverflowError):
        return 0


def plex_item(item):
    return dict(
        title=item.get("grandparent_title") or item.get("parent_title") or item.get("title"),
        detail=item.get("title")
        if item.get("parent_title") or item.get("grandparent_title")
        else item.get("year"),
        art=artwork(
            "tautulli",
            item.get("grandparent_thumb") or item.get("parent_thumb") or item.get("thumb"),
        ),
    )


def activity():
    result = api("tautulli", "get_activity")
    sessions = []
    for s in result["sessions"]:
        sessions.append(
            dict(
                **plex_item(s),
                viewer=viewer(s.get("friendly_name") or s.get("user")),
                player=s.get("product") or s.get("platform"),
                location=s.get("location"),
                state=s.get("state"),
                decision=s.get("transcode_decision"),
                quality=s.get("stream_video_full_resolution") or s.get("video_resolution"),
                bandwidth=number(s.get("bandwidth")),
                progress=number(s.get("progress_percent")),
            )
        )
    return dict(
        streams=number(result["stream_count"]),
        transcodes=number(result["stream_count_transcode"]),
        bandwidth=number(result["total_bandwidth"]),
        sessions=sessions,
    )


def recent():
    items = api("tautulli", "get_recently_added", count=18)["recently_added"]
    return [
        plex_item(i) for i in items if i.get("media_type") in ("movie", "show", "season", "episode")
    ][:12]


def item(app, row):
    if app == "sonarr":
        show = row.get("series") or {}
        episode = row.get("episode") or row
        num = "S%02dE%02d" % (
            number(episode.get("seasonNumber")),
            number(episode.get("episodeNumber")),
        )
        return dict(
            title=show.get("title") or "TV episode",
            detail=num + " · " + (episode.get("title") or "")
            if episode.get("episodeNumber")
            else "Episode",
            art=artwork(app, row.get("seriesId")),
            kind="TV",
        )
    movie = row.get("movie") or row
    return dict(
        title=movie.get("title") or "Movie",
        detail=movie.get("year"),
        kind="Movie",
        art=artwork(app, row.get("movieId") or movie.get("id")),
    )


def calendar(app):
    start = datetime.now(timezone.utc).date() - timedelta(days=1)
    end = start + timedelta(days=34)
    rows = api(
        app, "api/v3/calendar", start=start, end=end, includeSeries="true", unmonitored="false"
    )
    events = []
    for row in rows:
        base = dict(**item(app, row), downloaded=bool(row.get("hasFile")))
        if app == "sonarr":
            if row.get("airDateUtc"):
                events.append(dict(**base, when=row["airDateUtc"], release="Airs"))
        else:
            dates = {}
            for key, label in [
                ("inCinemas", "Cinema"),
                ("digitalRelease", "Digital"),
                ("physicalRelease", "Disc"),
            ]:
                day = (row.get(key) or "")[:10]
                if str(start) <= day < str(end):
                    dates.setdefault(day, []).append(label)
            for day, labels in dates.items():
                events.append(dict(**base, when=day, release=" + ".join(labels)))
    return events


def queue(app):
    page = api(
        app,
        "api/v3/queue",
        pageSize=100,
        includeSeries="true",
        includeEpisode="true",
        includeMovie="true",
    )
    records = []
    for r in page["records"]:
        size = number(r.get("size"))
        progress = (
            round(100 * (1 - number(r["sizeleft"]) / size), 1)
            if size and r.get("sizeleft") is not None
            else None
        )
        records.append(
            dict(
                **item(app, r),
                progress=progress,
                status="Import blocked"
                if r.get("trackedDownloadState") == "importBlocked"
                else r.get("status"),
                warning=r.get("trackedDownloadStatus") in ("warning", "error"),
                eta=r.get("estimatedCompletionTime"),
            )
        )
    return dict(total=page["totalRecords"], records=records)


def imports(app, event=3):
    rows = api(
        app,
        "api/v3/history",
        pageSize=6,
        eventType=event,
        sortKey="date",
        sortDirection="descending",
        includeSeries="true",
        includeEpisode="true",
        includeMovie="true",
    )["records"]
    expected = "downloadFolderImported" if event == 3 else "downloadFailed"
    return [dict(**item(app, r), when=r["date"]) for r in rows if r["eventType"] == expected]


def failures(app):
    cutoff = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
    return [row for row in imports(app, 4) if row["when"] >= cutoff]


def health(app):
    version = "v1" if app == "prowlarr" else "v3"
    return [
        dict(level=i.get("type"), source=i.get("source")) for i in api(app, f"api/{version}/health")
    ]


def collect(fn, apps=("sonarr", "radarr")):
    def get(app):
        try:
            return fn(app)
        except Exception as e:
            print(app, fn.__name__, type(e).__name__, flush=True)
            return None

    with ThreadPoolExecutor(len(apps)) as pool:
        result = dict(zip(apps, pool.map(get, apps)))
    if all(x is None for x in result.values()):
        raise RuntimeError("No media sources")
    return result


def viewer(name):
    return (name or "Unknown").split("@")[0][:60]


def plex_xml(path):
    from xml.etree import ElementTree as ET

    req = Request(
        "http://plex.plex.svc.cluster.local:32400/" + path,
        headers={"X-Plex-Token": (KEYS / "plex").read_text().strip()},
    )
    with build_opener(NoRedirect).open(req, timeout=6) as r:
        return ET.fromstring(r.read(4_000_000))


def history():
    names = {a.get("id"): viewer(a.get("name")) for a in plex_xml("accounts")}
    page = plex_xml(
        "status/sessions/history/all?sort=viewedAt:desc&X-Plex-Container-Start=0&X-Plex-Container-Size=1000"
    )
    rows = []
    for r in page:
        if r.get("type") not in ("episode", "movie"):
            continue
        show = r.get("grandparentTitle")
        rows.append(
            dict(
                viewer=names.get(r.get("accountID"), "Unknown"),
                at=number(r.get("viewedAt")),
                title=show or r.get("title"),
                detail=r.get("title") if show else r.get("year"),
                kind="TV" if show else "Movie",
                art=artwork("tautulli", r.get("grandparentThumb") or r.get("thumb")),
            )
        )
    return rows


def stats(days):
    stats = api(
        "tautulli", "get_home_stats", time_range=days, stats_type="duration", stats_count=30
    )
    groups = {s["stat_id"]: s["rows"] for s in stats}
    return dict(
        users=[
            dict(
                name=viewer(r.get("friendly_name") or r.get("user")),
                seconds=number(r.get("total_duration")),
            )
            for r in groups.get("top_users", [])
        ],
        peak=max((number(r.get("count")) for r in groups.get("most_concurrent", [])), default=0),
    )

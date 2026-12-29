"""Shared, small bookmark directory. Only HTTP(S) targets and packaged icons."""

from pathlib import Path
from urllib.parse import urlsplit
import contextlib
import fcntl
import gzip
import json
import os
import tempfile
import uuid

ROOT = Path("/state")
SEED = Path("/directory/links.json")
CATALOG = Path("/icons/icons.json.gz")


def read():
    seed = json.loads(SEED.read_text())
    file = ROOT / "bookmarks.json"
    if file.exists():
        seed["links"] = json.loads(file.read_text())
    else:
        for i, item in enumerate(seed["links"]):
            item.update(id="flame-" + str(i), rev=1)
    return seed


def field(payload, name, limit):
    value = payload.get(name)
    if (
        not isinstance(value, str)
        or not 0 < len(value.strip()) <= limit
        or any(ord(c) < 32 for c in value)
    ):
        raise ValueError("Check the " + name + " field.")
    return value.strip()


def validate_url(url):
    if "://" not in url:
        url = "https://" + url
    parsed = urlsplit(url)
    if (
        parsed.scheme not in ("https", "http")
        or not parsed.hostname
        or parsed.username is not None
        or parsed.password is not None
        or "\\" in url
        or any(c.isspace() for c in url)
        or parsed.port == 0
    ):
        raise ValueError("Enter an HTTP or HTTPS URL without credentials.")
    return url


def save(payload):
    if not isinstance(payload, dict):
        raise ValueError("Expected a bookmark.")
    with (ROOT / "directory.lock").open("a") as guard:
        fcntl.flock(guard, fcntl.LOCK_EX)
        directory = read()
        rows = directory["links"]
        item_id = payload.get("id")
        old = next((r for r in rows if r["id"] == item_id), None)
        if item_id is not None and (not old or payload.get("rev") != old["rev"]):
            raise ValueError("This bookmark changed. Refresh before editing it again.")
        if payload.get("delete") is True:
            if not old:
                raise ValueError("Bookmark not found.")
            rows.remove(old)
        else:
            name = field(payload, "name", 90)
            category = field(payload, "category", 70)
            url = validate_url(field(payload, "url", 2048))
            icon = field(payload, "icon", 100)
            if any(r is not old and r["name"].casefold() == name.casefold() for r in rows):
                raise ValueError("This bookmark name is already in use.")
            item = dict(
                name=name,
                category=category,
                url=url,
                icon=icon,
                id=item_id or uuid.uuid4().hex,
                rev=old["rev"] + 1 if old else 1,
            )
            if old and icon == old.get("icon") and old.get("png"):
                item["png"] = old["png"]
            else:
                paths = json.loads(gzip.decompress(CATALOG.read_bytes()))
                if icon not in paths:
                    raise ValueError("Choose an icon from the library.")
                item["path"] = paths[icon]
            if old:
                rows[rows.index(old)] = item
            else:
                rows.append(item)
        if len(rows) > 1500:
            raise ValueError("Directory limit reached.")
        with tempfile.NamedTemporaryFile("w", dir=ROOT, delete=False) as tmp:
            json.dump(rows, tmp)
            tmp.flush()
            os.fsync(tmp.fileno())
        try:
            os.replace(tmp.name, ROOT / "bookmarks.json")
        finally:
            with contextlib.suppress(FileNotFoundError):
                os.unlink(tmp.name)
        return directory

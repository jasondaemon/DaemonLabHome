"""Optional Authentik sign-in. Only the configured owner may mutate security state."""

from base64 import urlsafe_b64encode
from hashlib import sha256
from http.cookies import SimpleCookie, CookieError
import json
from pathlib import Path
import secrets
import threading
import time
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError

HOME = "https://home.example.org"
AUTH = "https://auth.example.org/application/o/"
CALLBACK = HOME + "/auth/callback"
KEYS = Path("/auth-keys")
COOKIE = "__Host-home"
PENDING = "__Host-home-login"
lock = threading.Lock()
states = {}
sessions = {}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def request(url, body=None, token=None):
    headers = {"Accept": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if body:
        headers["Content-Type"] = "application/x-www-form-urlencoded"
    req = Request(url, urlencode(body).encode() if body else None, headers)
    with build_opener(NoRedirect).open(req, timeout=8) as r:
        return json.loads(r.read(64000))


def cookie(handler, key):
    jar = SimpleCookie()
    try:
        jar.load(handler.headers.get("Cookie", ""))
    except CookieError:
        return ""
    return jar[key].value if key in jar else ""


def authorized(handler):
    with lock:
        return sessions.get(cookie(handler, COOKIE), 0) > time.time()


def send(handler, status, body=None, location=None, cookies=()):
    data = json.dumps(body).encode() if body is not None else b""
    handler.send_response(status)
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Referrer-Policy", "no-referrer")
    handler.send_header("Content-Type", "application/json")
    if location:
        handler.send_header("Location", location)
    for name, value, ttl in cookies:
        handler.send_header(
            "Set-Cookie", f"{name}={value}; Path=/; Max-Age={ttl}; Secure; HttpOnly; SameSite=Lax"
        )
    handler.send_header("Content-Length", str(len(data)))
    handler.end_headers()
    handler.wfile.write(data)


def logout(handler):
    with lock:
        sessions.pop(cookie(handler, COOKIE), None)
    send(handler, 200, {"admin": False}, cookies=[(COOKIE, "", 0)])


def handle(handler, path):
    if path == "/api/session":
        return send(handler, 200, {"admin": authorized(handler)})
    args = parse_qs(urlsplit(handler.path).query)
    if path == "/auth/login":
        state, nonce, verifier = (secrets.token_urlsafe(40) for _ in range(3))
        challenge = urlsafe_b64encode(sha256(verifier.encode()).digest()).decode().rstrip("=")
        dest = args.get("next", [""])[0]
        if dest not in (
            "dev",
            "updates",
            "network?panel=nac",
            "network?panel=wireless",
            "network",
            "overview",
        ):
            dest = "overview"
        with lock:
            for key in list(states):
                if states[key][0] < time.time():
                    states.pop(key)
            if len(states) >= 256:
                return send(handler, 429)
            states[state] = (time.time() + 600, nonce, verifier, dest)
        url = (
            AUTH
            + "authorize/?"
            + urlencode(
                dict(
                    client_id="example-home",
                    response_type="code",
                    redirect_uri=CALLBACK,
                    scope="openid profile",
                    state=state,
                    code_challenge=challenge,
                    code_challenge_method="S256",
                )
            )
        )
        return send(handler, 303, location=url, cookies=[(PENDING, nonce, 600)])
    with lock:
        attempt = states.pop(args.get("state", [""])[0], None)
    try:
        if (
            not attempt
            or attempt[0] < time.time()
            or not secrets.compare_digest(cookie(handler, PENDING), attempt[1])
        ):
            raise ValueError()
        response = request(
            AUTH + "token/",
            dict(
                grant_type="authorization_code",
                code=args["code"][0],
                client_id="example-home",
                client_secret=(KEYS / "client").read_text().strip(),
                redirect_uri=CALLBACK,
                code_verifier=attempt[2],
            ),
        )
        identity = request(AUTH + "userinfo/", token=response["access_token"])
        if identity["sub"] != (KEYS / "owner").read_text().strip():
            raise ValueError()
    except (KeyError, ValueError, OSError, TypeError):
        return send(
            handler, 403, {"error": "Home Lab owner login failed. Return to Home and retry."}
        )
    session = secrets.token_urlsafe(42)
    with lock:
        for key in list(sessions):
            if sessions[key] < time.time() or key == cookie(handler, COOKIE):
                sessions.pop(key)
        sessions[session] = time.time() + 28800
    send(
        handler,
        303,
        location=HOME + "/#" + attempt[3],
        cookies=[(PENDING, "", 0), (COOKIE, session, 28800)],
    )


def registry(payload=None):
    url = "http://device-registry.metrics.svc:8080/internal/registry"
    body = None
    if payload is not None:
        body = json.dumps(
            {k: payload.get(k) for k in ("mac", "action", "name", "previous")}
        ).encode()
    req = Request(
        url,
        body,
        {
            "Authorization": "Bearer " + (KEYS / "nac").read_text().strip(),
            "Content-Type": "application/json",
        },
    )
    try:
        with build_opener(NoRedirect).open(req, timeout=10) as r:
            return json.loads(r.read(4000000)) if body is None else {"ok": True}
    except HTTPError as e:
        if e.code == 409:
            raise ValueError("Device changed. Refresh and try again.") from None
        raise

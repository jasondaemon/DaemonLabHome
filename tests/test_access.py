import io, unittest
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlsplit
import access


class AccessTest(unittest.TestCase):
    def login(self, sub):
        h = Mock(headers={}, path="/auth/login?next=network%3Fpanel%3Dnac", wfile=io.BytesIO())
        access.handle(h, "/auth/login")
        headers = dict(c.args for c in h.send_header.call_args_list)
        state = parse_qs(urlsplit(headers["Location"]).query)["state"][0]
        h.headers["Cookie"] = headers["Set-Cookie"].split(";")[0]
        h.path = "/auth/callback?code=test&state=" + state
        with (
            patch.object(access.Path, "read_text", return_value="owner"),
            patch.object(access, "request", side_effect=[{"access_token": "test"}, {"sub": sub}]),
        ):
            access.handle(h, "/auth/callback")
        return h

    def test_owner_logout_replay(self):
        h = self.login("owner")
        headers = dict(c.args for c in h.send_header.call_args_list)
        self.assertEqual(headers["Location"], access.HOME + "/#network?panel=nac")
        h.headers["Cookie"] = headers["Set-Cookie"].split(";")[0]
        self.assertTrue(access.authorized(h))
        access.logout(h)
        self.assertFalse(access.authorized(h))
        access.handle(h, "/auth/callback")
        h.send_response.assert_called_with(403)

    def test_wrong_user(self):
        h = self.login("other")
        h.send_response.assert_called_with(403)
        self.assertFalse(access.authorized(h))

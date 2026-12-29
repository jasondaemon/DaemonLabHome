import io
import json
from unittest import TestCase
from unittest.mock import Mock, patch

import demo


class PreviewTests(TestCase):
    def request(self, path):
        handler = Mock(path=path, wfile=io.BytesIO())
        demo.Demo.serve_get(handler)
        return handler

    def test_fixture_never_falls_back_to_live_api(self):
        with patch.object(demo.server.Handler, "serve_get") as live:
            for path in [
                "/api/nac",
                "/api/unknown",
                "/auth/login",
                "/radar.gif",
                "/poster/asset.js",
                "/api/office",
                "/api/session",
            ]:
                self.request(path)
            live.assert_not_called()

    def test_all_writes_are_disabled(self):
        request = Mock(path="/api/bookmarks")
        demo.Demo.do_POST(request)
        self.assertEqual(request.send_error.call_args.args[0], 405)

    def test_office_uses_example_roster(self):
        response = self.request("/api/office")
        rows = json.loads(response.wfile.getvalue())["data"]
        self.assertEqual({r["id"] for r in rows}, set(demo.server.office.ROSTER))
        self.assertTrue(all("url" not in r for r in rows))

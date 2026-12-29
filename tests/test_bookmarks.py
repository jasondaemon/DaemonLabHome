import gzip
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import bookmarks as b


class Bookmarks(unittest.TestCase):
    def test_edits(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            (root / "links").write_text('{"links":[],"dev":[]}')
            (root / "icons").write_bytes(gzip.compress(b'{"server":"M0","dns":"M1"}'))
            with patch.multiple(b, ROOT=root, SEED=root / "links", CATALOG=root / "icons"):
                form = dict(name="Test", category="Lab", url="example.org", icon="server")
                saved = b.save(form)["links"][0]
                self.assertEqual(saved["url"], "https://example.org")
                self.assertEqual(b.read()["links"][0], saved)
                with self.assertRaises(ValueError):
                    b.save(form)
                updated = b.save(dict(saved, icon="dns"))["links"][0]
                self.assertEqual(updated["path"], "M1")
                with self.assertRaises(ValueError):
                    b.save(saved)
                self.assertEqual(b.save(dict(updated, delete=True))["links"], [])

    def test_unsafe_links(self):
        for url in [
            "javascript://test",
            "file:///tmp/test",
            "https://user:pass@host",
            "https://a b",
            "data://test",
        ]:
            with self.assertRaises(ValueError):
                b.validate_url(url)

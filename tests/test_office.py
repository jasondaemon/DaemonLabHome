import io
import json
import unittest
from unittest.mock import patch

import office
import sync_office


class TestOffice(unittest.TestCase):
    def test_roster_and_policy_match_registry(self):
        for name, content in sync_office.generate().items():
            self.assertEqual((sync_office.ROOT / name).read_text(), content)

    def test_status_only(self):
        for client in ("desktop", "paperclip"):
            turn = dict(
                timestamp="2026-01-01T00:00:00Z",
                start="2026-01-01T00:01:00Z",
                session="PRIVATE",
                client=client,
                usage="PRIVATE",
                result="PRIVATE",
            )

            def get():
                with patch.object(
                    office, "urlopen", return_value=io.BytesIO(json.dumps(turn).encode())
                ):
                    value = office.desk("infra")
                self.assertNotIn("PRIVATE", json.dumps(value))
                return value

            with patch.object(office.time, "time", return_value=1767225700):
                self.assertEqual(get()["state"], "working")
                self.assertEqual(get()["client"], client)
            with patch.object(office.time, "time", return_value=1767235700):
                self.assertEqual(get()["state"], "unconfirmed")
                turn["end"] = "2026-01-01T00:02:00Z"
                self.assertEqual(get()["state"], "complete")
                turn.update(stopped=True, client="PRIVATE")
                self.assertEqual(get()["state"], "stopped")
                turn["end"] = "bad"
                self.assertEqual(get()["state"], "unavailable")

    def test_failure_is_local(self):
        def read(url, **kwargs):
            if url == office.ROSTER["infra"]["url"]:
                raise TimeoutError()
            return io.BytesIO(b'{"timestamp":"2025-01-01T00:00:00Z"}')

        with patch.object(office, "urlopen", side_effect=read):
            rows = office.snapshot()
        self.assertEqual([r["id"] for r in rows if r["state"] != "idle"], ["infra"])


class TestPhase(unittest.TestCase):
    def test_fresh_and_private(self):
        with patch.object(office.time, "time", return_value=1767225700):
            when = "2026-01-01T00:01:30Z"
            self.assertEqual(
                office.work_phase(dict(phase="coding", phase_at=when), 1767225600), "coding"
            )
            self.assertEqual(
                office.work_phase(dict(phase="private", phase_at=when), 1767225600), "working"
            )
            self.assertEqual(
                office.work_phase(
                    dict(phase="coding", phase_at="2026-01-01T00:00:01Z"), 1767225600
                ),
                "working",
            )

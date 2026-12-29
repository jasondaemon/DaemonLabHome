import json
from pathlib import Path
import tempfile
import time
import unittest

import office


class Visits(unittest.TestCase):
    def test_projection_and_age(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "calls"
            row = dict(
                key="a" * 16,
                role="article_illustration",
                model="gpt-image",
                state="reserved",
                start=int(time.time()),
                prompt="private",
            )

            def feed(age):
                path.write_text(
                    json.dumps(
                        dict(at=time.time() - age, rows=[row, dict(row, role="private text")])
                    )
                )
                return office.calls(path)

            self.assertIsNone(feed(90))
            rows = feed(0)
            self.assertEqual(len(rows), 1)
            self.assertNotIn("prompt", rows[0])
            self.assertIsNone(rows[0]["usd"])

    def test_limits_and_budget(self):
        now = int(time.time())
        valid = dict(used=7, minutes=10080, reset=now + 300, private="omit")
        rows = office.quota(dict(at=now, windows=[valid, dict(valid, reset=now - 1)]))
        self.assertEqual(rows, [dict(used=7, minutes=10080, reset=now + 300, at=now)])
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "calls"
            current = time.strftime("%Y-%m", time.gmtime())
            for period in (current, "2000-01"):
                b = dict(period=period, charged=22.2, reserved=0.01, cap=100)
                path.write_text(json.dumps(dict(at=now, budget=b)))
                self.assertEqual(office.budget(path), b if period == current else None)

    def test_run_projection(self):
        t = int(time.time())
        row = office.clean_run(
            dict(
                start=t,
                finish=t,
                status="succeeded",
                input=12,
                output=3,
                cached=7,
                issue="DEMO-12",
                error="private",
                title="private",
            )
        )
        self.assertEqual(row["tokens"], 22)
        self.assertNotIn("private", str(row))
        self.assertEqual(office.clean_run(dict(start=t, tokens=0), True)["tokens"], 0)
        self.assertIsNone(office.clean_run(dict(start=t - 700000)))
        self.assertIsNone(office.clean_run(dict(start=t, issue="private"))["issue"])

    def test_task_links(self):
        links = office.task_links(
            [
                dict(kind="blocked", issue="DEMO-29"),
                dict(kind="review", chat=True),
                dict(kind="review", issue="DAEA-1"),
                dict(kind="blocked", issue="DEMO-1?bad"),
                dict(kind="approvals", issue="DEMO-30"),
            ],
            [dict(state="failed", issue="DEMO-4")],
        )
        self.assertEqual(
            links,
            dict(blocked=["DEMO-29"], review=["chat"], approvals=["DEMO-30"], error=["DEMO-4"]),
        )

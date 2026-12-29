from unittest import TestCase
from unittest.mock import patch
import json
import development as dev


class DevelopmentTests(TestCase):
    def test_private_rows_never_in_public_snapshot(self):
        data = {
            "forgejo": dict(
                rows=[
                    dict(name="private-project", private=True),
                    dict(name="public", private=False),
                ]
            )
        }
        self.assertNotIn("private-project", json.dumps(dev.project(data, False)))
        self.assertEqual(len(dev.project(data, True)["forgejo"]["rows"]), 2)

    def test_source_failure_is_explicit(self):
        with patch.object(dev, "read", side_effect=OSError):
            row = dev.repository("github", dict(name="example"), 10)
        self.assertEqual(row["missing"], ["commits", "pulls", "actions"])
        self.assertIsNone(row["open"])
        self.assertTrue(row["private"])

    def test_forgejo_index_and_cutoff(self):
        with patch.object(
            dev,
            "read",
            side_effect=[
                [
                    dict(sha="abc", commit=dict(committer=dict(date=100), message="title\nbody")),
                    dict(sha="old", commit=dict(committer=dict(date=1), message="old")),
                ],
                [],
                dict(workflow_runs=[dict(id=900, index_in_repo=12, created=120, status="success")]),
            ],
        ):
            row = dev.repository("forgejo", dict(name="sample"), 604850)
        self.assertEqual(row["commits"], [[100, "abc", "title"]])
        self.assertEqual(row["run"][1], 12)

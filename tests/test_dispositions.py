import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import dispositions


class DispositionTest(unittest.TestCase):
    def test_history_and_stale_writes(self):
        issue = dict(id="CVE-2026-1", package="vite", version="6.4.3")
        scan = dict(digest="sha256:one", workloads=["flame/Deployment/home/portal"], issues=[issue])
        inventory = dict(rows=[dict(scans=[scan])])
        request = dict(
            issue,
            digest=scan["digest"],
            workload=scan["workloads"][0],
            revision=0,
            status="Not applicable",
            reason="Prebuilt UI",
        )
        with tempfile.TemporaryDirectory() as root, patch.object(dispositions, "ROOT", Path(root)):
            dispositions.save(request, inventory)
            with self.assertRaisesRegex(ValueError, "decision changed"):
                dispositions.save(request, inventory)
            with self.assertRaisesRegex(ValueError, "no longer in the current scan"):
                dispositions.save(dict(request, workload="other"), inventory)
            dispositions.save(
                dict(request, revision=1, status="Open", reason="Review again"), inventory
            )
            history = dispositions.read()
            self.assertEqual([item["status"] for item in history], ["Not applicable", "Open"])
            self.assertEqual([item["revision"] for item in history], [1, 2])

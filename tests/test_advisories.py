import unittest
from advisories import assess, change
from dispositions import key


class AdvisoryTest(unittest.TestCase):
    def setUp(self):
        self.row = dict(image="docker.io/app/test:1.2.3@abc", state="newer-tag", target="1.2.4")
        self.scan = dict(
            counts={"LOW": 2},
            issues=[],
            kev=0,
            db="2026-01-01T00:00:00Z",
            at=1767225600,
            catalog="2026.01.01",
            fixable=1,
        )

    def report(self):
        return assess(self.row, {"results": {"abc": self.scan}}, 1767225610)

    def test_baseline(self):
        self.assertEqual(self.report()["priority"], "Low")
        self.assertEqual(self.report()["basis"], "Pinned")
        self.row["observed"] = ["new"]
        self.assertEqual(self.report()["priority"], "Unknown")

    def test_stale_results(self):
        self.scan["at"] -= 3600 * 37
        self.assertEqual(self.report()["priority"], "Unknown")

    def test_multiple_digests(self):
        self.row["observed"] = ["abc", "def"]
        self.scan["kev"] = 1
        self.assertEqual(self.report()["priority"], "Critical")
        self.assertEqual(self.report()["notes"], ["Awaiting scan"])

    def test_incomplete(self):
        self.scan["catalog"] = None
        self.assertEqual(self.report()["priority"], "Unknown")
        self.scan["counts"]["HIGH"] = 1
        self.assertEqual(self.report()["priority"], "High")

    def test_change(self):
        self.assertEqual(change(self.row), "Patch")
        self.row["target"] = "1.3.0"
        self.assertEqual(change(self.row), "Minor")
        self.row["state"] = "major-review"
        self.assertEqual(change(self.row), "Major")

    def test_external_priority(self):
        self.row.update(observed=["abc"], external={"abc": ["public/web", "public/edge"]})
        for counts, kev, base, priority in [
            ({}, 0, "No findings", "No findings"),
            ({"LOW": 1}, 0, "Low", "Medium"),
            ({"MEDIUM": 1}, 0, "Medium", "High"),
            ({"HIGH": 1}, 0, "High", "Critical"),
            ({"HIGH": 1}, 1, "Critical", "Urgent"),
        ]:
            self.scan.update(counts=counts, kev=kev)
            row = self.report()
            self.assertEqual((row["base"], row["priority"]), (base, priority))
        self.scan["at"] = 0
        self.assertEqual(self.report()["priority"], "Unknown")

    def test_internal_kev_on_shared_tag(self):
        self.row.update(observed=["abc", "def"], external={"abc": ["public/web"]})
        scans = {"abc": dict(self.scan, counts={"HIGH": 1}), "def": dict(self.scan, kev=1)}
        row = assess(self.row, {"results": scans}, 1767225610)
        self.assertEqual(row["priority"], "Critical")
        self.assertEqual(row["scans"][1]["routes"], [])

    def test_verified_internal_priority_preserves_kev_and_severity(self):
        work = "private/Deployment/demo/app"
        self.row.update(observed=["abc"], scopes={"abc": [work]}, internalWorkloads=[work])
        self.scan.update(counts={"CRITICAL": 1}, kev=1)
        row = self.report()
        self.assertEqual(
            (row["base"], row["priority"], row["exposure"]), ("Critical", "High", "Internal")
        )
        self.assertEqual((row["kev"], row["counts"]["CRITICAL"]), (1, 1))
        self.scan.update(counts={"LOW": 1}, kev=0)
        self.assertEqual(self.report()["priority"], "Low")

    def test_internal_reduction_requires_complete_private_inventory(self):
        work = "private/Deployment/demo/app"
        self.row.update(observed=["abc"], scopes={"abc": [work]}, internalWorkloads=[work])
        self.scan.update(counts={"CRITICAL": 1}, kev=1)
        report = {"results": {"abc": self.scan}}
        self.assertEqual(
            assess(self.row, report, 1767225610, fresh_inventory=False)["priority"], "Critical"
        )
        self.row["scopes"]["abc"].append("unknown/Deployment/demo/app")
        self.assertEqual(self.report()["priority"], "Critical")
        self.row["scopes"]["abc"] = [work]
        self.row["scopes"][""] = ["pending/Deployment/demo/app"]
        self.assertEqual(self.report()["priority"], "Critical")
        self.row["external"] = {"abc": ["public/web"]}
        self.assertEqual(self.report()["priority"], "Urgent")

    def test_decisions_require_all_workloads_on_same_digest(self):
        issue = dict(
            id="CVE-2026-1",
            package="vite",
            version="6.4.3",
            severity="CRITICAL",
            kev=True,
            fix="6.4.6",
        )
        self.scan.update(counts={"CRITICAL": 1}, issues=[issue], kev=1)
        self.row.update(
            observed=["abc"], scopes={"abc": ["ns/Deployment/a/web", "ns/Deployment/b/web"]}
        )
        first = dict(issue, digest="abc", workload="ns/Deployment/a/web", status="False positive")
        second = dict(first, workload="ns/Deployment/b/web", status="Not applicable")
        decisions = {key(first): first}
        report = {"results": {"abc": self.scan, "def": self.scan}}
        self.assertEqual(assess(self.row, report, 1767225610, decisions)["kev"], 1)
        decisions[key(second)] = second
        current = assess(self.row, report, 1767225610, decisions)
        self.assertEqual(
            (current["kev"], current["total"], current["fixable"], current["reviewed"]),
            (0, 0, 0, 1),
        )
        self.assertEqual(len(current["scans"][0]["issues"]), 1)
        second["status"] = "Open"
        self.assertEqual(assess(self.row, report, 1767225610, decisions)["kev"], 1)
        second["status"] = "Not applicable"
        self.row.update(observed=["def"], scopes={"def": self.row["scopes"]["abc"]})
        self.assertEqual(assess(self.row, report, 1767225610, decisions)["kev"], 1)

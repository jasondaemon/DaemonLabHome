import unittest
from connectivity import report


class ConnectivityTests(unittest.TestCase):
    def test_single_target_loss_and_dns(self):
        d = report(
            [(10, [10, 12, None], True), (40, [12, 12, 12], False), (70, [14, 12, None], True)]
        )
        self.assertEqual(d["events"], 1)
        self.assertEqual(d["incidents"][0], dict(start=40, end=70, issue="DNS check failed"))
        self.assertEqual(d["targets"][0]["jitter"], 2)
        self.assertAlmostEqual(d["targets"][2]["loss"], 200 / 3)

    def test_gap_ends_incident(self):
        d = report([(10, [None] * 3, False), (40, [None] * 3, True), (130, [1] * 3, True)])
        self.assertEqual(d["events"], 1)
        self.assertTrue(d["incidents"][0]["uncertain"])
        self.assertEqual(d["incidents"][0]["end"], 70)

    def test_unsupported_not_loss(self):
        d = report([(1, ["unsupported"] * 3, True)])
        self.assertIsNone(d["targets"][1]["loss"])
        self.assertEqual(d["incidents"][0]["issue"], "Probe unavailable")

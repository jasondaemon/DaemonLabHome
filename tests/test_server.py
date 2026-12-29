import unittest
from unittest.mock import Mock, patch
import server


class HomeTests(unittest.TestCase):
    def test_static_routes_serve_the_web_directory(self):
        for asset in server.WEB.iterdir():
            if not asset.is_file() or asset.name.startswith("."):
                continue
            with self.subTest(asset=asset.name):
                request = Mock()
                request.path = "/" if asset.name == "index.html" else "/" + asset.name
                server.Handler.serve_get(request)
                request.send_response.assert_called_once_with(200)
                request.wfile.write.assert_called_once_with(asset.read_bytes())

    def test_jobs_by_namespace_and_host(self):
        metrics = []
        for ns in ["first", "second"]:

            def add(name, value, **labels):
                metrics.append((dict(__name__=name, namespace=ns, **labels), value))

            add("kube_cronjob_info", 1, cronjob="backup", schedule="0 1 * * *")
            add("kube_cronjob_next_schedule_time", 300, cronjob="backup")
            add("kube_cronjob_spec_suspend", int(ns == "second"), cronjob="backup")
            add("kube_job_owner", 1, job_name="run", owner_name="backup")
            add("kube_job_status_start_time", 200, job_name="run")
            add("kube_job_failed" if ns == "first" else "kube_job_complete", 1, job_name="run")
            add("", 1, owner_name="run", node=ns + "-host")
        with patch.object(server, "prom", return_value=metrics):
            first, second = server.tasks()
            self.assertEqual(first["result"], "Failed")
            self.assertEqual(first["hosts"], ["first-host"])
            self.assertEqual(second["result"], "Succeeded")
            self.assertNotIn("next_schedule_time", second)

    def test_failed_unplaced_job_retains_pin(self):
        metrics = [
            (
                dict(
                    __name__="kube_cronjob_info",
                    namespace=ns,
                    cronjob="backup",
                    schedule="0 3 * * *",
                ),
                1,
            )
            for ns in ["a", "b"]
        ]
        for metric, value in [
            ("kube_job_owner", 1),
            ("kube_job_status_start_time", 100),
            ("kube_job_failed", 1),
        ]:
            metrics.append(
                (dict(__name__=metric, namespace="a", job_name="job", owner_name="backup"), value)
            )
        with (
            patch.object(server, "prom", return_value=metrics),
            patch.object(server, "assignments", return_value=("now", {"a/backup": "node11"})),
        ):
            a, b = server.tasks()
        self.assertEqual((a["result"], a["assigned"], a["hosts"]), ("Failed", "node11", []))
        self.assertNotIn("assigned", b)

    def test_plex_denied_does_not_mean_zero_streams(self):
        with (
            patch.object(server, "read", return_value=b'<MediaContainer version="1.2" />'),
            patch.object(server.feeds, "activity", side_effect=PermissionError()),
            patch("builtins.print"),
        ):
            self.assertEqual(server.media(), {"version": "1.2"})

    def test_failed_refresh_keeps_timestamp(self):
        with (
            patch.dict(server.cache, {"tasks": dict(data=[1], at=10, until=12)}),
            patch.object(server, "prom", side_effect=TimeoutError()),
            patch("builtins.print"),
        ):
            result = server.cached("tasks")
            self.assertEqual(result["at"], 10)
            self.assertEqual(result["data"], [1])
            self.assertTrue(result["error"])

    def test_node_reserve_and_synology_volumes(self):
        metrics = [
            (dict(instance="192.0.2.11:9100", __name__="node_filesystem_" + key + "_bytes"), value)
            for key, value in [("size", 100), ("free", 30), ("avail", 25)]
        ]
        metrics.extend(
            (dict(raidName="Volume 1", __name__=key), value)
            for key, value in [("raidTotalSize", 500), ("raidFreeSize", 100)]
        )
        with patch.object(server, "prom", return_value=metrics) as query:
            result = server.capacity()
        self.assertIn('mountpoint="/"', query.call_args.args[0])
        self.assertEqual(result["nodes"][0], dict(name="node11", total=100, used=70, available=25))
        self.assertEqual(
            result["nas"],
            [dict(name="Volume 1", total=500, used=400, available=100), dict(name="Volume 2")],
        )

    def test_categories(self):
        for name in ("example-renewer", "example-db-ca-sync", "mailflow-tls"):
            self.assertEqual(server.task_category("example-renewer", name), "TLS")
        self.assertEqual(server.task_category("new", "app-tls-renew"), "TLS")
        self.assertEqual(server.task_category("media", "config-backup"), "Backups")
        self.assertEqual(server.task_category("new", "unrecognized"), "Other")

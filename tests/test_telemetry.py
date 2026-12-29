import io
import json
from unittest import TestCase
from unittest.mock import patch
import telemetry as t


class TelemetryTests(TestCase):
    def test_public_projection(self):
        labels = dict(country="CA", scenario="http-probing", ip="example", path="private")
        self.assertEqual(t.project(labels, "country scenario"), ["CA", "http-probing"])
        self.assertEqual(
            t.project(dict(country="private", scenario="one/two"), "country scenario"),
            ["Unknown", "Unclassified"],
        )
        self.assertEqual(t.project(dict(diskID="0x4469736B203130"), "diskID"), ["Disk 10"])
        self.assertEqual(t.project(dict(source="/var/log/edge/web-access.log"), "source"), ["web"])

    def test_allowlist(self):
        keys = t.sources()
        self.assertIn("nas168", keys)
        self.assertIn("edge24", keys)
        self.assertNotIn("edge168", keys)
        self.assertNotIn("wan999", keys)

    def test_gaps(self):
        response = dict(
            status="success",
            data=dict(
                result=[
                    dict(metric=dict(ip="sensitive"), values=[[10, "0"], [15, "NaN"], [20, "2"]])
                ]
            ),
        )
        with patch.object(t, "urlopen", return_value=io.BytesIO(json.dumps(response).encode())):
            self.assertEqual(t.fetch(t.PROM, ("x", ""), dict(step=5)), [[[[10, 0], [20, 2]]]])

    def test_partial(self):
        def fake(base, spec, span):
            if spec == t.CURRENT["wan"]["clients"]:
                raise TimeoutError()
            return [[0]]

        with patch.object(t, "fetch", side_effect=fake):
            result = t.collect("wan", 6)
        self.assertEqual(result["missing"], ["clients"])
        self.assertNotIn("clients", result)
        self.assertEqual(result["receiveerrors"], [[0]])


class FlowTests(TestCase):
    def test_content_is_aggregate_only(self):
        from unifi_flows import summarize
        from unittest.mock import Mock

        g = Mock()
        end = 1700000000000
        row = dict(
            id="secret-id",
            time=end - 5000,
            action="blocked",
            policies=[dict(type="CONTENT_FILTERING"), dict(type="AD_BLOCKING")],
            source={"mac": "private-client"},
            destination={"domains": ["private.example"]},
        )
        g.flows.side_effect = [
            dict(data=[row], has_next=True, total_element_count=2, page_number=0, or_more=False),
            dict(
                data=[row, dict(row, id="other")],
                has_next=False,
                total_element_count=2,
                page_number=1,
                or_more=False,
            ),
        ]
        result = summarize(g, end)
        self.assertNotIn("private", json.dumps(result))
        self.assertNotIn("secret-id", json.dumps(result))
        self.assertEqual(
            (result["flows"], result["domains"], result["adOverlap"], result["hourly"][-1]),
            (2, 1, 2, 2),
        )
        self.assertFalse(result["partial"])

    def test_wrong_policy_refused(self):
        from unifi_flows import summarize
        from unittest.mock import Mock

        g = Mock()
        g.flows.return_value = dict(
            data=[dict(action="allowed", policies=[])], page_number=0, total_element_count=1
        )
        with self.assertRaises(ValueError):
            summarize(g, 1700000000000)

    def test_no_free_text_in_syslog_labels(self):
        self.assertEqual(
            t.project(
                dict(rule="household", forward="private", signature="user.example"),
                "rule forward signature",
            ),
            ["", "", ""],
        )
        self.assertTrue(all('source="syslog_raw"' in expr for expr, _ in t.GATEWAY.values()))

    def test_recent_projection_cutoff_and_deduplication(self):
        from unifi_flows import summarize, recent, WINDOW_MS
        from unittest.mock import Mock

        end = 1700000000000
        row = dict(
            id="hidden",
            time=end - WINDOW_MS,
            action="blocked",
            policies=[dict(type="CONTENT_FILTERING", name="Home"), dict(type="AD_BLOCKING")],
            source=dict(mac="hidden", client_name="Phone", ip="192.0.2.1"),
            destination=dict(domains=["test.example"], ip="192.0.2.2"),
        )
        g = Mock()
        g.flows.return_value = dict(
            data=[row, row, dict(row, id="older", time=row["time"] - 1)],
            page_number=0,
            total_element_count=2,
            has_next=False,
            or_more=False,
        )
        blocks = []
        summary = summarize(g, end, blocks)
        self.assertEqual(summary["flows"], 2)
        self.assertEqual(
            blocks,
            [
                dict(
                    time=row["time"],
                    dns=False,
                    device="Phone",
                    ip="192.0.2.1",
                    domain="test.example",
                    address="192.0.2.2",
                    policy="Home",
                    ad=True,
                )
            ],
        )
        self.assertEqual(recent(summary, blocks, end)["rows"], blocks)
        self.assertEqual(recent(summary, blocks, end + 1)["rows"], [])
        self.assertIsNone(recent(summary, blocks, end + 1201000))
        with (
            patch.object(
                t,
                "urlopen",
                return_value=io.BytesIO(json.dumps(recent(summary, blocks, end)).encode()),
            ),
            patch.object(t.time, "time", return_value=end / 1000),
        ):
            self.assertEqual(
                t.content_details()["rows"], [{k: v for k, v in blocks[0].items() if k != "dns"}]
            )

    def test_dns_forwarded_only_and_unique(self):
        import sqlite3
        from dns_matches import matches

        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.execute("create table queries(timestamp real,domain text,client text,forward text)")
        b = dict(time=100000, ip="dns", dns=True, domain="Test.example", address="192.0.2.2")

        def add(at=100, forward="192.0.2.2#53", client="192.0.2.1"):
            db.execute("insert into queries values(?,'test.example.',?,?)", (at, client, forward))

        add(at=98)
        add(forward=None)
        add(forward="192.0.2.3#53")
        self.assertFalse(list(matches(db, [b], "dns")))
        add()
        add(at=100.15)
        self.assertFalse(list(matches(db, [b], "other")))
        self.assertFalse(
            list(matches(db, [dict(b, dns=False), dict(b, domain="elsewhere")], "dns"))
        )
        self.assertEqual(list(matches(db, [b], "dns"))[0][-1], "192.0.2.1")
        add(client="192.0.2.5")
        self.assertEqual(list(matches(db, [b], "dns"))[0][-1], "ambiguous")

    def test_dns_match_failure_preserves_forwarder(self):
        b = dict(time=100000, ip="192.0.2.14", dns=True, domain="test.example", address="192.0.2.2")
        with patch.object(t, "dns_matches", side_effect=TimeoutError):
            t.attribute([b])
        self.assertEqual(b["match"], "Unavailable")
        self.assertEqual(b["ip"], "192.0.2.14")
        self.assertNotIn("clientIp", b)

    def test_gateway_rolls_hourly_signatures_into_totals(self):
        def fake(base, spec, span):
            if spec == t.GATEWAY["threats"]:
                return [["medium", "US", "ET TEST", "22", [[1, 3], [3601, 4]]]]
            return []

        with patch.object(t, "fetch", side_effect=fake):
            g = t.gateway()
        self.assertEqual(g["threats"], [["medium", "US", "ET TEST", "22", 7]])
        self.assertEqual(g["threatHours"][0][-1], [[1, 3], [3601, 4]])

    def test_wan_window_units_and_missing_samples(self):
        from unifi_flows import project_wan

        end = 360000
        sample = dict(
            timestamp=end * 1000,
            avg_rx_rate_bps=12340000,
            avg_tx_rate_bps=500000,
            avg_packet_loss_pct=3.4,
            avg_latency_ms=2,
            private="omit",
        )
        data = project_wan(
            [
                sample,
                dict(sample, timestamp=(end - 21600) * 1000),
                sample,
                dict(sample, timestamp=(end - 300) * 1000, avg_packet_loss_pct=-1),
            ],
            6,
            end + 10,
        )
        self.assertEqual(len(data["rows"]), 2)
        self.assertEqual(data["rows"][-1], [end, 98.72, 4, 2, 3.4])
        self.assertIsNone(data["rows"][0][-1])
        self.assertNotIn("omit", json.dumps(data))
        with self.assertRaises(ValueError):
            project_wan([sample], 24, end + 3600)

    def test_native_wan_rejects_stale_and_extra_fields(self):
        payload = dict(at=100000, step=300, rows=[[99900, 10, 2, 3, 0]])

        def read(now):
            with (
                patch.object(t, "urlopen", return_value=io.BytesIO(json.dumps(payload).encode())),
                patch.object(t.time, "time", return_value=now),
            ):
                return t.native_wan(24)

        self.assertEqual(read(100030), payload)
        with self.assertRaises(ValueError):
            read(101000)
        payload["rows"][0].append("unexpected")
        with self.assertRaises(ValueError):
            read(100030)


class WifiTests(TestCase):
    def test_wifi_projection(self):
        from unifi_flows import project_wifi

        now = 2880000
        row = dict(timestamp=now * 1000, num_sta=0, tx_retry_percentage=5, private="secret")
        row["tx_byte-r"] = 125000
        wifi = dict(history=[row, dict(row, timestamp=(now - 86400) * 1000)])
        air = dict(history=[dict(timestamp=now * 1000, avg_total_cu_pct=32, avg_self_cu_pct=134)])
        result = project_wifi(
            dict(wifi_activity=wifi, radio_activity=dict(total_activity=air)), now
        )
        self.assertEqual(result["bands"], {"all": [[now, 1, None, 5, 0, 32, None, None]]})
        self.assertNotIn("wifi999", t.sources())
        with self.assertRaises(ValueError):
            project_wifi(dict(wifi_activity=wifi), now + 3600)

    def test_radio_health(self):
        from unifi_flows import radio_health

        d = radio_health(
            dict(
                wifi_connectivity=dict(
                    radio_connectivity=[
                        dict(
                            radio_filter="na",
                            attempts=dict(success_ratio=100, failed_client_connections=0),
                        )
                    ]
                ),
                wifi_tx_retries=dict(
                    categories=[
                        dict(category_id=5, wifi_tx_retry_stats=[dict(radio="na", ap_count=2)])
                    ]
                ),
                ap_radio_density=dict(
                    density_details=[
                        dict(
                            device_meta=dict(name="Upstairs", mac="private"),
                            radio_groups=[dict(radio_filter="na", weakest_clients_signal_avg=-81)],
                        )
                    ]
                ),
            )
        )
        self.assertEqual(d["na"]["failed"], 0)
        self.assertEqual(d["na"]["aps"][0]["weak"], -81)
        self.assertEqual(d["ng"]["aps"], [])
        self.assertEqual(d["all"]["buckets"], [[5, 2]])
        self.assertNotIn("private", str(d))


class NasTelemetryTests(TestCase):
    def test_physical_port_and_host_scope(self):
        queries = []

        def fake(base, spec, span):
            queries.append(spec[0])
            return []

        with patch.object(t, "fetch", side_effect=fake):
            result = t.collect("nas", 24)
        self.assertFalse(result["missing"])
        self.assertEqual(result["retrans"], [])
        port = [q for q in queries if "ifHC" in q or "Discards" in q or "Errors" in q]
        self.assertEqual(len(port), 6)
        self.assertTrue(all('ifName="eth4"' in q for q in port))
        self.assertTrue(all("[15m]" in q for q in port if "ifHC" in q))
        self.assertTrue(
            any("tcpRetransSegs" in q and "ifName" not in q and "[24h]" in q for q in queries)
        )


class SecurityMapTests(TestCase):
    def test_location_precision_and_missing(self):
        result = t.locations(
            [
                ("", "", "", "AU", "", 5),
                ("nan", "0", "", "", "", 4),
                ("51.123", "-2", "City", "GB", "example.org", 2),
            ]
        )
        self.assertEqual(result["total"], 11)
        self.assertEqual(len(result["points"]), 2)
        self.assertTrue(result["points"][0][-1])
        self.assertEqual(result["points"][1], [51.12, -2, "City", "GB", "example.org", 2, False])

    def test_only_interrupted_requests(self):
        with patch.object(
            t, "geo_events", return_value=[("", "", "", "", "example.org", 3)]
        ) as query:
            self.assertEqual(t.waf_day()["sites"], [("example.org", 3)])
            self.assertIn(r'"is_interrupted":\s*true', query.call_args.args[0])


class ActivityTests(TestCase):
    def test_projection(self):
        event = dict(
            service="builder",
            event="build_failed",
            level="ERROR",
            output="Public report does not serve the activated revision: private",
            cmd="private",
            source_name="private",
            job_type="https://private",
            count=2,
        )
        self.assertEqual(
            t.activity_event("1000000", json.dumps(event)),
            [1, "ERROR", "builder", "build_failed", ["Public report revision mismatch", "2 count"]],
        )
        self.assertIsNone(t.activity_event("0", "not JSON"))
        self.assertIsNone(
            t.activity_event("0", json.dumps(dict(event, event="build_direct_output")))
        )

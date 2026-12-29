import unittest
from unittest.mock import patch
from xml.etree import ElementTree as ET
import media


class MediaTests(unittest.TestCase):
    def test_activity_is_allowlisted(self):
        session = dict(
            friendly_name="Morgan",
            title="Show",
            grandparent_title="Series",
            progress_percent="53",
            ip_address="private",
            user_id="private",
            player="private",
            session_key="private",
            product="Roku",
            location="lan",
            transcode_decision="direct play",
            bandwidth="2400",
        )
        with patch.object(
            media,
            "api",
            return_value=dict(
                sessions=[session], stream_count=1, stream_count_transcode=0, total_bandwidth=2400
            ),
        ):
            activity = media.activity()
        self.assertNotIn("private", str(activity))
        self.assertEqual(activity["sessions"][0]["viewer"], "Morgan")
        self.assertEqual(activity["sessions"][0]["progress"], 53)

    def test_history_names(self):
        with patch.object(
            media,
            "plex_xml",
            side_effect=[
                ET.fromstring(
                    '<MediaContainer><Account id="7" name="Mia@example.net"/></MediaContainer>'
                ),
                ET.fromstring(
                    '<MediaContainer><Video type="movie" title="Title" accountID="7" viewedAt="75" deviceID="private"/></MediaContainer>'
                ),
            ],
        ):
            row = media.history()[0]
        self.assertEqual(row["viewer"], "Mia")
        self.assertNotIn("private", str(row))

    def test_no_arbitrary_posters(self):
        self.assertIsNone(media.artwork("tautulli", "http://example.com/"))
        self.assertIsNone(media.artwork("radarr", "../downloads"))
        with self.assertRaises(KeyError):
            media.poster("unknown")

    def test_import_blocked(self):
        row = dict(
            size=10,
            sizeleft=0,
            status="completed",
            trackedDownloadState="importBlocked",
            trackedDownloadStatus="warning",
            outputPath="private",
        )
        with patch.object(media, "api", return_value=dict(totalRecords=1, records=[row])):
            result = media.queue("sonarr")["records"][0]
        self.assertEqual(result["status"], "Import blocked")
        self.assertNotIn("private", str(result))

    def test_combined_release(self):
        date = media.datetime.now(media.timezone.utc).date().isoformat()
        with patch.object(
            media,
            "api",
            return_value=[dict(id=1, title="Movie", physicalRelease=date, digitalRelease=date)],
        ):
            rows = media.calendar("radarr")
        self.assertEqual([r["release"] for r in rows], ["Digital + Disc"])

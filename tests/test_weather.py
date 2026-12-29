import unittest
from unittest.mock import patch
import weather


class WeatherTests(unittest.TestCase):
    def test_freezing(self):
        obs = dict(
            temperature=dict(value=0, unitCode="wmoUnit:degC"),
            timestamp="2026-12-28T15:00:00-05:00",
        )
        with patch.object(weather, "properties", return_value=obs):
            self.assertEqual(weather.observation()["temp"], 32)

    def test_bad_unit(self):
        with patch.object(
            weather, "properties", return_value=dict(temperature=dict(value=5, unitCode="degF"))
        ):
            with self.assertRaises(ValueError):
                weather.observation()

    def test_invalid_radar(self):
        with patch.object(weather, "urlopen") as read:
            read.return_value.__enter__.return_value.read.return_value = b"<html>error</html>"
            with self.assertRaises(ValueError):
                weather.radar(False)

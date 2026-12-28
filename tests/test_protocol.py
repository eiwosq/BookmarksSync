from __future__ import annotations

import unittest

from bookmarkssync.protocol import AuthorizationError, ProtocolError, validate_request, validate_snapshot
from helpers import sample_snapshot


class ProtocolTests(unittest.TestCase):
    def test_valid_snapshot_is_normalized(self):
        snapshot = validate_snapshot(sample_snapshot())
        self.assertEqual(snapshot["source"], "chrome")
        self.assertEqual(len(snapshot["windows"][0]["tabs"]), 2)

    def test_source_can_write(self):
        request = {"protocolVersion": 1, "type": "snapshot.write", "snapshot": sample_snapshot()}
        operation, snapshot = validate_request(request, "source")
        self.assertEqual(operation, "snapshot.write")
        self.assertIsNotNone(snapshot)

    def test_destination_cannot_write(self):
        request = {"protocolVersion": 1, "type": "snapshot.write", "snapshot": sample_snapshot()}
        with self.assertRaises(AuthorizationError):
            validate_request(request, "destination")

    def test_source_cannot_read(self):
        with self.assertRaises(AuthorizationError):
            validate_request({"protocolVersion": 1, "type": "snapshot.read"}, "source")

    def test_rejects_empty_snapshot_to_protect_last_good_state(self):
        snapshot = sample_snapshot()
        snapshot["windows"] = []
        with self.assertRaisesRegex(ProtocolError, "at least one window"):
            validate_snapshot(snapshot)

    def test_rejects_snapshot_without_replicable_tabs(self):
        snapshot = sample_snapshot()
        snapshot["windows"][0]["tabs"] = []
        with self.assertRaisesRegex(ProtocolError, "at least one replicable tab"):
            validate_snapshot(snapshot)

    def test_rejects_internal_browser_urls(self):
        snapshot = sample_snapshot()
        snapshot["windows"][0]["tabs"][0]["url"] = "chrome://settings"
        with self.assertRaises(ProtocolError):
            validate_snapshot(snapshot)

    def test_rejects_duplicate_tab_ids(self):
        snapshot = sample_snapshot()
        second = snapshot["windows"][0]["tabs"][1]
        second["id"] = snapshot["windows"][0]["tabs"][0]["id"]
        with self.assertRaises(ProtocolError):
            validate_snapshot(snapshot)

    def test_accepts_index_gaps_after_internal_urls_are_filtered(self):
        snapshot = sample_snapshot()
        snapshot["windows"][0]["tabs"][1]["index"] = 4
        normalized = validate_snapshot(snapshot)
        self.assertEqual(normalized["windows"][0]["tabs"][1]["index"], 4)

    def test_rejects_window_reference_mismatch(self):
        snapshot = sample_snapshot()
        snapshot["windows"][0]["tabs"][0]["windowId"] = 999
        with self.assertRaises(ProtocolError):
            validate_snapshot(snapshot)

    def test_rejects_multiple_active_tabs_in_window(self):
        snapshot = sample_snapshot()
        snapshot["windows"][0]["tabs"][1]["active"] = True
        with self.assertRaises(ProtocolError):
            validate_snapshot(snapshot)

    def test_rejects_non_finite_last_accessed(self):
        snapshot = sample_snapshot()
        snapshot["windows"][0]["tabs"][0]["lastAccessed"] = float("inf")
        with self.assertRaises(ProtocolError):
            validate_snapshot(snapshot)

    def test_rejects_credentials_in_url(self):
        snapshot = sample_snapshot()
        snapshot["windows"][0]["tabs"][0]["url"] = "https://user:password@example.com"
        with self.assertRaises(ProtocolError):
            validate_snapshot(snapshot)


if __name__ == "__main__":
    unittest.main()

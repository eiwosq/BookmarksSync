from __future__ import annotations

import unittest

from bookmarkssync.protocol import AuthorizationError, ProtocolError, validate_request, validate_snapshot
from helpers import sample_snapshot


class ProtocolTests(unittest.TestCase):
    def test_valid_snapshot_preserves_nested_folder_structure_and_order(self):
        snapshot = validate_snapshot(sample_snapshot())
        self.assertEqual(snapshot["protocolVersion"], 2)
        self.assertEqual(snapshot["bookmarks"][0]["title"], "Development")
        self.assertEqual(snapshot["bookmarks"][0]["children"][1]["title"], "References")
        self.assertEqual(snapshot["bookmarks"][1]["url"], "mailto:user@example.com")

    def test_source_can_write_bookmark_snapshot(self):
        request = {"protocolVersion": 2, "type": "snapshot.write", "snapshot": sample_snapshot()}
        operation, snapshot = validate_request(request, "source")
        self.assertEqual(operation, "snapshot.write")
        self.assertIsNotNone(snapshot)

    def test_destination_cannot_write(self):
        request = {"protocolVersion": 2, "type": "snapshot.write", "snapshot": sample_snapshot()}
        with self.assertRaises(AuthorizationError):
            validate_request(request, "destination")

    def test_source_cannot_read(self):
        with self.assertRaises(AuthorizationError):
            validate_request({"protocolVersion": 2, "type": "snapshot.read"}, "source")

    def test_empty_bookmarks_bar_is_a_valid_explicit_snapshot(self):
        snapshot = sample_snapshot()
        snapshot["bookmarks"] = []
        self.assertEqual(validate_snapshot(snapshot)["bookmarks"], [])

    def test_rejects_javascript_bookmarklets(self):
        snapshot = sample_snapshot()
        snapshot["bookmarks"][1]["url"] = "javascript:alert(1)"
        with self.assertRaisesRegex(ProtocolError, "blocked URL scheme"):
            validate_snapshot(snapshot)

    def test_rejects_embedded_credentials(self):
        snapshot = sample_snapshot()
        snapshot["bookmarks"][1]["url"] = "https://user:password@example.com/"
        with self.assertRaisesRegex(ProtocolError, "credentials"):
            validate_snapshot(snapshot)

    def test_rejects_malformed_folder(self):
        snapshot = sample_snapshot()
        snapshot["bookmarks"][0]["children"] = None
        with self.assertRaisesRegex(ProtocolError, "folder.children"):
            validate_snapshot(snapshot)

    def test_rejects_unsupported_protocol(self):
        snapshot = sample_snapshot()
        snapshot["protocolVersion"] = 1
        with self.assertRaisesRegex(ProtocolError, "protocolVersion"):
            validate_snapshot(snapshot)


if __name__ == "__main__":
    unittest.main()

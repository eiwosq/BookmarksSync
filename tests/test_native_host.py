from __future__ import annotations

import io
import json
import struct
import tempfile
import unittest
from pathlib import Path

from bookmarkssync.native_host import parse_host_arguments, serve
from bookmarkssync.storage import SnapshotStore
from helpers import sample_snapshot


def frame(value):
    payload = json.dumps(value).encode("utf-8")
    return struct.pack("=I", len(payload)) + payload


def decode_frames(data):
    stream = io.BytesIO(data)
    result = []
    while True:
        header = stream.read(4)
        if not header:
            return result
        length = struct.unpack("=I", header)[0]
        result.append(json.loads(stream.read(length)))


class NativeHostTests(unittest.TestCase):
    def test_chrome_arguments_include_origin_and_parent_window(self):
        args = parse_host_arguments([
            "--role", "source", "--browser", "chrome",
            "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/",
            "--parent-window=0",
        ])
        self.assertEqual(args.role, "source")
        self.assertEqual(args.browser, "chrome")

    def test_chromium_destination_arguments_include_origin(self):
        args = parse_host_arguments([
            "--role", "destination", "--browser", "chromium",
            "chrome-extension://bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb/",
        ])
        self.assertEqual(args.browser, "chromium")

    def test_firefox_arguments_include_manifest_and_addon_id(self):
        args = parse_host_arguments([
            "--role", "destination", "--browser", "firefox",
            "/home/test/native-host.json", "bookmarkssync@example.invalid",
        ])
        self.assertEqual(args.browser, "firefox")

    def test_role_browser_mismatch_is_rejected(self):
        with self.assertRaises(SystemExit):
            parse_host_arguments(["--role", "source", "--browser", "firefox"])

    def test_manual_host_arguments_are_supported(self):
        args = parse_host_arguments(["--role", "destination", "--browser", "firefox"])
        self.assertEqual(args.role, "destination")

    def test_source_writes_snapshot_and_destination_reads_it(self):
        with tempfile.TemporaryDirectory() as directory:
            store = SnapshotStore(Path(directory))
            expected_snapshot = sample_snapshot()
            write_request = {"protocolVersion": 1, "type": "snapshot.write", "snapshot": expected_snapshot}
            source_output = io.BytesIO()
            self.assertEqual(serve("source", io.BytesIO(frame(write_request)), source_output, store), 0)
            self.assertTrue(decode_frames(source_output.getvalue())[0]["ok"])

            read_request = {"protocolVersion": 1, "type": "snapshot.read"}
            destination_output = io.BytesIO()
            self.assertEqual(serve("destination", io.BytesIO(frame(read_request)), destination_output, store), 0)
            response = decode_frames(destination_output.getvalue())[0]
            self.assertTrue(response["ok"])
            self.assertEqual(response["snapshot"], expected_snapshot)

    def test_destination_write_is_denied(self):
        with tempfile.TemporaryDirectory() as directory:
            request = {"protocolVersion": 1, "type": "snapshot.write", "snapshot": sample_snapshot()}
            output = io.BytesIO()
            self.assertEqual(serve("destination", io.BytesIO(frame(request)), output, SnapshotStore(Path(directory))), 0)
            response = decode_frames(output.getvalue())[0]
            self.assertFalse(response["ok"])
            self.assertIn("read-only", response["error"])

    def test_duplicate_json_keys_are_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            raw = b'{"protocolVersion":1,"protocolVersion":1,"type":"snapshot.read"}'
            from bookmarkssync.native_host import handle_request
            response = handle_request(raw, "source", SnapshotStore(Path(directory)))
            self.assertFalse(response["ok"])
            self.assertIn("Duplicate JSON property", response["error"])

    def test_oversized_frame_is_rejected(self):
        from bookmarkssync.protocol import MAX_MESSAGE_BYTES
        incoming = io.BytesIO(struct.pack("=I", MAX_MESSAGE_BYTES + 1))
        output = io.BytesIO()
        with tempfile.TemporaryDirectory() as directory:
            result = serve("source", incoming, output, SnapshotStore(Path(directory)))
        self.assertEqual(result, 1)
        self.assertEqual(output.getvalue(), b"")

    def test_multiple_requests_in_one_connection(self):
        with tempfile.TemporaryDirectory() as directory:
            store = SnapshotStore(Path(directory))
            write_request = {"protocolVersion": 1, "type": "snapshot.write", "snapshot": sample_snapshot()}
            read_request = {"protocolVersion": 1, "type": "snapshot.read"}
            incoming = io.BytesIO(frame(write_request) + frame(read_request))
            output = io.BytesIO()
            self.assertEqual(serve("source", incoming, output, store), 0)
            responses = decode_frames(output.getvalue())
            self.assertEqual(len(responses), 2)
            self.assertTrue(responses[0]["ok"])
            self.assertFalse(responses[1]["ok"])  # source role must not read


if __name__ == "__main__":
    unittest.main()

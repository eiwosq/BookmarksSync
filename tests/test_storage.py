from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from bookmarkssync.storage import SnapshotStore, StorageError
from helpers import sample_snapshot


class StorageTests(unittest.TestCase):
    def test_write_and_read_snapshot(self):
        with tempfile.TemporaryDirectory() as directory:
            store = SnapshotStore(Path(directory))
            expected = sample_snapshot()
            store.write(expected)
            self.assertTrue(store.exists())
            self.assertEqual(store.read(), expected)

    def test_missing_snapshot_is_reported(self):
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaisesRegex(StorageError, "No Chrome snapshot"):
                SnapshotStore(Path(directory)).read()

    def test_corrupted_snapshot_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            store = SnapshotStore(Path(directory))
            store.data_dir.mkdir(parents=True, exist_ok=True)
            store.snapshot_path.write_text("{not-json", encoding="utf-8")
            with self.assertRaisesRegex(StorageError, "Could not read a valid snapshot"):
                store.read()

    def test_clear_removes_snapshot(self):
        with tempfile.TemporaryDirectory() as directory:
            store = SnapshotStore(Path(directory))
            store.write(sample_snapshot())
            store.clear()
            self.assertFalse(store.exists())

    def test_write_replaces_complete_previous_snapshot(self):
        with tempfile.TemporaryDirectory() as directory:
            store = SnapshotStore(Path(directory))
            first = sample_snapshot()
            second = sample_snapshot()
            second["windows"][0]["tabs"].pop()
            store.write(first)
            store.write(second)
            self.assertEqual(store.read(), second)
            data = json.loads(store.snapshot_path.read_text(encoding="utf-8"))
            self.assertEqual(len(data["windows"][0]["tabs"]), 1)


if __name__ == "__main__":
    unittest.main()

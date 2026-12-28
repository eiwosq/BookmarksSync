"""Local management commands for the saved Chrome tab snapshot."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from . import __version__
from .protocol import ProtocolError, validate_snapshot
from .storage import SnapshotStore, StorageError


def _summary(snapshot: dict[str, Any]) -> dict[str, Any]:
    windows = snapshot["windows"]
    return {
        "generatedAt": snapshot["generatedAt"],
        "windows": len(windows),
        "tabs": sum(len(window["tabs"]) for window in windows),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="bookmarkssync", description="Inspect or manage the local Chrome tab snapshot")
    parser.add_argument("--version", action="version", version=f"BookmarksSync {__version__}")
    subparsers = parser.add_subparsers(dest="command", required=True)
    subparsers.add_parser("status", help="Show whether a snapshot exists and its size")
    subparsers.add_parser("show", help="Print the complete saved snapshot (contains URLs and titles)")
    subparsers.add_parser("clear", help="Delete the saved snapshot")
    validate_parser = subparsers.add_parser("validate", help="Validate a snapshot JSON file")
    validate_parser.add_argument("path", type=Path)
    args = parser.parse_args(argv)
    store = SnapshotStore()

    try:
        if args.command == "status":
            if not store.exists():
                print(json.dumps({"exists": False, "path": str(store.snapshot_path)}, indent=2))
                return 1
            summary = _summary(store.read())
            print(json.dumps({"exists": True, "path": str(store.snapshot_path), **summary}, indent=2))
            return 0

        if args.command == "show":
            print(json.dumps(store.read(), ensure_ascii=False, indent=2))
            return 0

        if args.command == "clear":
            store.clear()
            print(f"Removed snapshot: {store.snapshot_path}")
            return 0

        raw = json.loads(args.path.read_text(encoding="utf-8"))
        snapshot = validate_snapshot(raw)
        print(json.dumps({"valid": True, **_summary(snapshot)}, indent=2))
        return 0
    except (OSError, UnicodeError, json.JSONDecodeError, ProtocolError, StorageError) as exc:
        print(f"bookmarksSync: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())

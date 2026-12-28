"""Chrome/Firefox Native Messaging host entry point."""

from __future__ import annotations

import argparse
import json
import logging
import os
import re
import struct
import sys
from typing import Any, BinaryIO
from urllib.parse import urlsplit

from . import __version__
from .protocol import MAX_MESSAGE_BYTES, PROTOCOL_VERSION, ProtocolError, Role, validate_request
from .storage import SnapshotStore, StorageError

logger = logging.getLogger("bookmarkssync.native_host")


def _read_exact(stream: BinaryIO, length: int) -> bytes:
    chunks: list[bytes] = []
    remaining = length
    while remaining:
        chunk = stream.read(remaining)
        if not chunk:
            raise EOFError("Unexpected end of Native Messaging input")
        chunks.append(chunk)
        remaining -= len(chunk)
    return b"".join(chunks)


def read_message(stream: BinaryIO) -> bytes | None:
    first_byte = stream.read(1)
    if first_byte == b"":
        return None
    try:
        header = first_byte + _read_exact(stream, 3)
    except EOFError as exc:
        raise EOFError("Incomplete Native Messaging message header") from exc
    length = struct.unpack("=I", header)[0]
    if length == 0:
        raise ProtocolError("Empty Native Messaging messages are not allowed")
    if length > MAX_MESSAGE_BYTES:
        raise ProtocolError(f"Message exceeds {MAX_MESSAGE_BYTES} byte limit")
    return _read_exact(stream, length)


def write_message(stream: BinaryIO, message: dict[str, Any]) -> None:
    payload = json.dumps(message, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
    if len(payload) > MAX_MESSAGE_BYTES:
        raise ProtocolError("Response exceeds Native Messaging message size limit")
    stream.write(struct.pack("=I", len(payload)))
    stream.write(payload)
    stream.flush()


def _reject_duplicate_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise ProtocolError(f"Duplicate JSON property: {key}")
        result[key] = value
    return result


def handle_request(raw: bytes, role: Role, store: SnapshotStore) -> dict[str, Any]:
    try:
        request = json.loads(raw.decode("utf-8"), object_pairs_hook=_reject_duplicate_keys)
        request_type, snapshot = validate_request(request, role)

        if request_type == "snapshot.write":
            assert snapshot is not None
            store.write(snapshot)
            return {
                "protocolVersion": PROTOCOL_VERSION,
                "ok": True,
                "generatedAt": snapshot["generatedAt"],
            }

        return {
            "protocolVersion": PROTOCOL_VERSION,
            "ok": True,
            "snapshot": store.read(),
        }
    except (UnicodeDecodeError, json.JSONDecodeError, ProtocolError, StorageError, ValueError) as exc:
        logger.warning("Rejected Native Messaging request: %s", exc)
        return {
            "protocolVersion": PROTOCOL_VERSION,
            "ok": False,
            "error": str(exc),
        }


def serve(role: Role, stdin: BinaryIO, stdout: BinaryIO, store: SnapshotStore) -> int:
    """Serve messages until the browser closes the native host pipe."""
    while True:
        try:
            raw = read_message(stdin)
        except EOFError:
            logger.error("Native Messaging input ended in the middle of a message")
            return 1
        except ProtocolError as exc:
            logger.error("Invalid Native Messaging frame: %s", exc)
            return 1

        if raw is None:
            return 0
        response = handle_request(raw, role, store)
        try:
            write_message(stdout, response)
        except (OSError, ProtocolError) as exc:
            logger.error("Could not write Native Messaging response: %s", exc)
            return 1


def parse_host_arguments(argv: list[str] | None = None) -> argparse.Namespace:
    """Parse app arguments while handling browser-specific Native Messaging arguments."""
    parser = argparse.ArgumentParser(description="BookmarksSync Native Messaging host")
    parser.add_argument("--role", choices=("source", "destination"), required=True)
    parser.add_argument("--browser", choices=("chrome", "firefox", "chromium"), required=True)
    parser.add_argument("--version", action="version", version=f"BookmarksSync {__version__}")
    args, browser_arguments = parser.parse_known_args(argv)

    if args.role == "source" and args.browser != "chrome":
        parser.error("The source role may only be registered for Chrome.")
    if args.role == "destination" and args.browser == "chrome":
        parser.error("Chrome is the source browser, not a destination.")

    # Browser invocation arguments are appended after launcher-defined arguments.
    # Empty extras are allowed for direct local diagnostics; normal browser launches
    # include the extension origin (Chromium) or host manifest + add-on ID (Firefox).
    if not browser_arguments:
        return args

    if args.browser in {"chrome", "chromium"}:
        origins = [item for item in browser_arguments if item.startswith("chrome-extension://")]
        parent_windows = [item for item in browser_arguments if item.startswith("--parent-window=")]
        unexpected = [
            item for item in browser_arguments
            if item not in origins and item not in parent_windows
        ]
        if len(origins) != 1 or unexpected:
            parser.error("Unexpected Chromium Native Messaging invocation arguments.")
        origin = urlsplit(origins[0])
        if (origin.scheme != "chrome-extension"
                or not re.fullmatch(r"[a-p]{32}", origin.netloc)
                or origin.path not in ("", "/")
                or origin.query or origin.fragment):
            parser.error("The Chromium caller origin is malformed.")
        if any(not re.fullmatch(r"--parent-window=\d+", item) for item in parent_windows):
            parser.error("The Chromium parent-window argument is malformed.")
        if len(parent_windows) > 1:
            parser.error("The Chromium parent-window argument was repeated.")
    else:
        if len(browser_arguments) != 2:
            parser.error("Firefox must provide its host manifest path and add-on ID.")
        manifest_path, addon_id = browser_arguments
        if not manifest_path.lower().endswith(".json"):
            parser.error("Firefox did not provide a Native Messaging manifest path.")
        if not re.fullmatch(r"[A-Za-z0-9._@+-]{1,256}", addon_id):
            parser.error("Firefox provided a malformed add-on ID.")

    return args


def main(argv: list[str] | None = None) -> int:
    args = parse_host_arguments(argv)
    logging.basicConfig(stream=sys.stderr, level=logging.WARNING, format="%(levelname)s: %(message)s")
    if os.name == "nt":
        # Native Messaging uses binary length-prefixed frames, never text-mode CRLF translation.
        import msvcrt

        msvcrt.setmode(sys.stdin.fileno(), os.O_BINARY)
        msvcrt.setmode(sys.stdout.fileno(), os.O_BINARY)
    return serve(args.role, sys.stdin.buffer, sys.stdout.buffer, SnapshotStore())


if __name__ == "__main__":
    raise SystemExit(main())

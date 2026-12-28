"""Validation and authorization for the bookmark Native Messaging protocol."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from urllib.parse import urlsplit

PROTOCOL_VERSION = 2
MAX_MESSAGE_BYTES = 900 * 1024
MAX_BOOKMARKS = 20_000
MAX_BOOKMARK_DEPTH = 64
MAX_URL_LENGTH = 8_192
MAX_TITLE_LENGTH = 4_096
Role = Literal["source", "destination"]
_ALLOWED_SCHEMES = {"http", "https", "ftp", "file", "mailto", "tel"}


class ProtocolError(ValueError):
    """A request or bookmark snapshot does not satisfy the protocol contract."""


class AuthorizationError(ProtocolError):
    """A caller attempted an operation that its registered host role forbids."""


def _require_object(value: Any, name: str) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise ProtocolError(f"{name} must be a JSON object")
    return value


def _require_string(
    value: Any,
    name: str,
    *,
    maximum: int,
    allow_empty: bool = False,
    allow_control: bool = False,
) -> str:
    if not isinstance(value, str):
        raise ProtocolError(f"{name} must be a string")
    if (not allow_empty and not value) or len(value) > maximum:
        raise ProtocolError(f"{name} has an invalid length")
    if not allow_control and any(ord(char) < 32 for char in value):
        raise ProtocolError(f"{name} must not contain control characters")
    if any(0xD800 <= ord(char) <= 0xDFFF for char in value):
        raise ProtocolError(f"{name} must contain valid Unicode scalar values")
    return value


def _validate_url(value: Any) -> str:
    url = _require_string(value, "bookmark.url", maximum=MAX_URL_LENGTH)
    try:
        parsed = urlsplit(url)
    except ValueError as exc:
        raise ProtocolError("bookmark.url is malformed") from exc

    if parsed.scheme.lower() not in _ALLOWED_SCHEMES:
        raise ProtocolError("bookmark.url uses a blocked URL scheme")
    if parsed.username is not None or parsed.password is not None:
        raise ProtocolError("bookmark.url must not contain embedded credentials")
    if parsed.scheme.lower() in {"http", "https", "ftp"} and not parsed.hostname:
        raise ProtocolError("web bookmark URLs must contain a hostname")
    return url


def validate_snapshot(value: Any) -> dict[str, Any]:
    """Validate and normalize a complete Chrome Bookmarks Bar snapshot."""
    snapshot = _require_object(value, "snapshot")
    if snapshot.get("protocolVersion") != PROTOCOL_VERSION:
        raise ProtocolError("Unsupported snapshot protocolVersion")
    if snapshot.get("source") != "chrome":
        raise ProtocolError("snapshot.source must be 'chrome'")

    generated_at = _require_string(
        snapshot.get("generatedAt"), "snapshot.generatedAt", maximum=64
    )
    try:
        parsed_date = datetime.fromisoformat(generated_at.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ProtocolError("snapshot.generatedAt must be an ISO 8601 timestamp") from exc
    if parsed_date.tzinfo is None:
        raise ProtocolError("snapshot.generatedAt must include a timezone")

    raw_bookmarks = snapshot.get("bookmarks")
    if not isinstance(raw_bookmarks, list):
        raise ProtocolError("snapshot.bookmarks must be an array")

    total = 0

    def visit(raw: Any, depth: int) -> dict[str, Any]:
        nonlocal total
        entry = _require_object(raw, "bookmark")
        if depth > MAX_BOOKMARK_DEPTH:
            raise ProtocolError("bookmark folders are nested too deeply")
        total += 1
        if total > MAX_BOOKMARKS:
            raise ProtocolError(f"snapshot may contain at most {MAX_BOOKMARKS} entries")

        title = _require_string(
            entry.get("title"),
            "bookmark.title",
            maximum=MAX_TITLE_LENGTH,
            allow_empty=True,
            allow_control=True,
        )
        entry_type = entry.get("type")
        if entry_type == "bookmark":
            return {
                "type": "bookmark",
                "title": title,
                "url": _validate_url(entry.get("url")),
            }
        if entry_type == "folder":
            children = entry.get("children")
            if not isinstance(children, list):
                raise ProtocolError("folder.children must be an array")
            return {
                "type": "folder",
                "title": title,
                "children": [visit(child, depth + 1) for child in children],
            }
        raise ProtocolError("bookmark.type must be 'bookmark' or 'folder'")

    return {
        "protocolVersion": PROTOCOL_VERSION,
        "source": "chrome",
        "generatedAt": generated_at,
        "bookmarks": [visit(entry, 0) for entry in raw_bookmarks],
    }


def validate_request(value: Any, role: Role) -> tuple[str, dict[str, Any] | None]:
    """Validate request shape and enforce least-privilege host roles."""
    request = _require_object(value, "request")
    if request.get("protocolVersion") != PROTOCOL_VERSION:
        raise ProtocolError("Unsupported request protocolVersion")

    request_type = request.get("type")
    if request_type == "snapshot.write":
        if role != "source":
            raise AuthorizationError("This Native Messaging host is read-only")
        if "snapshot" not in request:
            raise ProtocolError("snapshot.write requires a snapshot")
        return request_type, validate_snapshot(request["snapshot"])

    if request_type == "snapshot.read":
        if role != "destination":
            raise AuthorizationError("The source Native Messaging host is write-only")
        if "snapshot" in request:
            raise ProtocolError("snapshot.read must not include a snapshot")
        return request_type, None

    raise ProtocolError("Unsupported request type")

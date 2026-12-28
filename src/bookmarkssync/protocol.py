"""Validation and authorization for the Native Messaging protocol."""

from __future__ import annotations

from datetime import datetime
import math
from typing import Any, Literal
from urllib.parse import urlsplit

PROTOCOL_VERSION = 1
MAX_MESSAGE_BYTES = 900 * 1024
MAX_WINDOWS = 128
MAX_TABS = 10_000
MAX_URL_LENGTH = 8_192
MAX_TITLE_LENGTH = 4_096
Role = Literal["source", "destination"]


class ProtocolError(ValueError):
    """A request or snapshot does not satisfy the protocol contract."""


class AuthorizationError(ProtocolError):
    """A caller attempted an operation that its registered host role forbids."""


def _require_object(value: Any, name: str) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise ProtocolError(f"{name} must be a JSON object")
    return value


def _require_int(value: Any, name: str, *, minimum: int = 0) -> int:
    # bool is a subclass of int in Python, but is not a valid numeric ID/index.
    if isinstance(value, bool) or not isinstance(value, int) or value < minimum:
        raise ProtocolError(f"{name} must be an integer >= {minimum}")
    return value


def _require_bool(value: Any, name: str) -> bool:
    if not isinstance(value, bool):
        raise ProtocolError(f"{name} must be a boolean")
    return value


def _require_string(
    value: Any, name: str, *, maximum: int, allow_empty: bool = False, allow_control: bool = False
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
    url = _require_string(value, "tab.url", maximum=MAX_URL_LENGTH)
    try:
        parsed = urlsplit(url)
    except ValueError as exc:
        raise ProtocolError("tab.url is malformed") from exc

    if parsed.scheme not in {"http", "https", "file"}:
        raise ProtocolError("tab.url must use http, https, or file scheme")
    if parsed.scheme in {"http", "https"} and not parsed.hostname:
        raise ProtocolError("tab.url must contain a hostname")
    if parsed.username is not None or parsed.password is not None:
        raise ProtocolError("tab.url must not contain embedded credentials")
    return url


def validate_snapshot(value: Any) -> dict[str, Any]:
    """Validate and normalize a complete Chrome tab snapshot."""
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

    raw_windows = snapshot.get("windows")
    if not isinstance(raw_windows, list) or len(raw_windows) > MAX_WINDOWS:
        raise ProtocolError(f"snapshot.windows must be an array of at most {MAX_WINDOWS} items")
    if not raw_windows:
        raise ProtocolError("snapshot must contain at least one window")

    windows: list[dict[str, Any]] = []
    seen_window_ids: set[int] = set()
    seen_tab_ids: set[str] = set()
    total_tabs = 0

    for expected_window_index, raw_window in enumerate(raw_windows):
        window = _require_object(raw_window, "window")
        window_id = _require_int(window.get("sourceWindowId"), "window.sourceWindowId")
        if window_id in seen_window_ids:
            raise ProtocolError("window.sourceWindowId values must be unique")
        seen_window_ids.add(window_id)

        window_index = _require_int(window.get("index"), "window.index")
        if window_index != expected_window_index:
            raise ProtocolError("window.index values must be contiguous and ordered")
        focused = _require_bool(window.get("focused"), "window.focused")
        raw_tabs = window.get("tabs")
        if not isinstance(raw_tabs, list):
            raise ProtocolError("window.tabs must be an array")

        tabs: list[dict[str, Any]] = []
        active_count = 0
        for raw_tab in raw_tabs:
            tab = _require_object(raw_tab, "tab")
            tab_id = _require_string(tab.get("id"), "tab.id", maximum=128)
            if tab_id in seen_tab_ids:
                raise ProtocolError("tab.id values must be unique")
            seen_tab_ids.add(tab_id)

            tab_index = _require_int(tab.get("index"), "tab.index")
            if tabs and tab_index <= tabs[-1]["index"]:
                raise ProtocolError("tab.index values must be strictly increasing")
            tab_window_id = _require_int(tab.get("windowId"), "tab.windowId")
            tab_window_index = _require_int(tab.get("windowIndex"), "tab.windowIndex")
            if tab_window_id != window_id or tab_window_index != window_index:
                raise ProtocolError("tab window references do not match their containing window")

            title = _require_string(
                tab.get("title"), "tab.title", maximum=MAX_TITLE_LENGTH,
                allow_empty=True, allow_control=True
            )
            url = _validate_url(tab.get("url"))
            pinned = _require_bool(tab.get("pinned"), "tab.pinned")
            active = _require_bool(tab.get("active"), "tab.active")
            active_count += int(active)

            normalized_tab: dict[str, Any] = {
                "id": tab_id,
                "url": url,
                "title": title,
                "index": tab_index,
                "windowId": tab_window_id,
                "windowIndex": tab_window_index,
                "pinned": pinned,
                "active": active,
            }
            last_accessed = tab.get("lastAccessed")
            if last_accessed is not None:
                if (isinstance(last_accessed, bool) or not isinstance(last_accessed, (int, float))
                        or not math.isfinite(last_accessed)):
                    raise ProtocolError("tab.lastAccessed must be a finite number")
                normalized_tab["lastAccessed"] = last_accessed
            tabs.append(normalized_tab)
            total_tabs += 1
            if total_tabs > MAX_TABS:
                raise ProtocolError(f"snapshot may contain at most {MAX_TABS} tabs")

        if active_count > 1:
            raise ProtocolError("a window may contain at most one active tab")
        windows.append({
            "sourceWindowId": window_id,
            "index": window_index,
            "focused": focused,
            "tabs": tabs,
        })

    if total_tabs == 0:
        raise ProtocolError("snapshot must contain at least one replicable tab")
    if sum(1 for window in windows if window["focused"]) > 1:
        raise ProtocolError("at most one window may be focused")

    return {
        "protocolVersion": PROTOCOL_VERSION,
        "source": "chrome",
        "generatedAt": generated_at,
        "windows": windows,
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

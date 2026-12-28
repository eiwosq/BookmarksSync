"""Atomic, per-user snapshot storage with cross-process locking."""

from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path
from typing import Any

from .protocol import MAX_MESSAGE_BYTES, ProtocolError, validate_snapshot


class StorageError(RuntimeError):
    """Snapshot storage could not be read or written safely."""


def default_data_dir() -> Path:
    override = os.environ.get("BOOKMARKSSYNC_DATA_DIR")
    if override:
        return Path(override).expanduser().resolve()

    if os.name == "nt":
        base = os.environ.get("LOCALAPPDATA")
        if not base:
            base = str(Path.home() / "AppData" / "Local")
        return Path(base) / "BookmarksSync" / "data"

    state_home = os.environ.get("XDG_STATE_HOME")
    base_path = Path(state_home).expanduser() if state_home else Path.home() / ".local" / "state"
    return base_path / "bookmarkssync"


class _FileLock:
    def __init__(self, path: Path) -> None:
        self.path = path
        self.handle = None

    def __enter__(self) -> "_FileLock":
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.handle = self.path.open("a+b")
        try:
            if os.name == "nt":
                import msvcrt

                self.handle.seek(0)
                if self.handle.read(1) == b"":
                    self.handle.seek(0)
                    self.handle.write(b"0")
                    self.handle.flush()
                self.handle.seek(0)
                msvcrt.locking(self.handle.fileno(), msvcrt.LK_LOCK, 1)
            else:
                import fcntl

                fcntl.flock(self.handle.fileno(), fcntl.LOCK_EX)
            return self
        except Exception:
            self.handle.close()
            self.handle = None
            raise

    def __exit__(self, exc_type: Any, exc: Any, traceback: Any) -> None:
        if self.handle is None:
            return
        try:
            if os.name == "nt":
                import msvcrt

                self.handle.seek(0)
                msvcrt.locking(self.handle.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                import fcntl

                fcntl.flock(self.handle.fileno(), fcntl.LOCK_UN)
        finally:
            self.handle.close()


class SnapshotStore:
    """Stores one authoritative snapshot, replacing it atomically on writes."""

    def __init__(self, data_dir: Path | None = None) -> None:
        self.data_dir = (data_dir or default_data_dir()).expanduser().resolve()
        self.snapshot_path = self.data_dir / "snapshot.json"
        self.lock_path = self.data_dir / ".snapshot.lock"

    def write(self, snapshot: dict[str, Any]) -> None:
        normalized = validate_snapshot(snapshot)
        try:
            self.data_dir.mkdir(parents=True, exist_ok=True)
            if os.name != "nt":
                self.data_dir.chmod(0o700)
            serialized = json.dumps(
                normalized, ensure_ascii=False, indent=2, allow_nan=False
            ) + "\n"
            if len(serialized.encode("utf-8")) > MAX_MESSAGE_BYTES:
                raise StorageError(f"Snapshot exceeds {MAX_MESSAGE_BYTES} byte limit")
            with _FileLock(self.lock_path):
                fd, temporary_name = tempfile.mkstemp(
                    prefix=".snapshot-", suffix=".tmp", dir=self.data_dir
                )
                temporary = Path(temporary_name)
                try:
                    with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
                        handle.write(serialized)
                        handle.flush()
                        os.fsync(handle.fileno())
                    if os.name != "nt":
                        temporary.chmod(0o600)
                    os.replace(temporary, self.snapshot_path)
                    if os.name != "nt":
                        directory_fd = os.open(self.data_dir, os.O_RDONLY)
                        try:
                            os.fsync(directory_fd)
                        finally:
                            os.close(directory_fd)
                finally:
                    try:
                        temporary.unlink(missing_ok=True)
                    except OSError:
                        pass
        except (OSError, TypeError, ValueError) as exc:
            raise StorageError(f"Could not write snapshot: {exc}") from exc

    def read(self) -> dict[str, Any]:
        try:
            with _FileLock(self.lock_path):
                if self.snapshot_path.stat().st_size > MAX_MESSAGE_BYTES:
                    raise StorageError(f"Snapshot exceeds {MAX_MESSAGE_BYTES} byte limit")
                raw = self.snapshot_path.read_text(encoding="utf-8")
            value = json.loads(raw)
            return validate_snapshot(value)
        except FileNotFoundError as exc:
            raise StorageError("No Chrome snapshot has been published yet") from exc
        except (OSError, json.JSONDecodeError, ProtocolError) as exc:
            raise StorageError(f"Could not read a valid snapshot: {exc}") from exc

    def clear(self) -> None:
        """Remove the current snapshot without removing the data directory."""
        try:
            with _FileLock(self.lock_path):
                self.snapshot_path.unlink(missing_ok=True)
        except OSError as exc:
            raise StorageError(f"Could not remove snapshot: {exc}") from exc

    def exists(self) -> bool:
        return self.snapshot_path.is_file()

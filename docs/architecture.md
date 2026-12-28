# Architecture

## Product behavior

Google Chrome is the only source of truth. Its extension publishes a snapshot of the built-in Bookmarks Bar to the local Native Messaging host. The snapshot is a recursive ordered tree of bookmark and folder entries.

Firefox and one selected Chromium-based browser (Edge, Brave, or Chromium) are read-only consumers. Their extensions read the latest snapshot on demand or, if the user explicitly enables it, when the destination browser starts. The destination extension replaces only the children of that browser's built-in Bookmarks Bar.

BookmarksSync does not synchronize open tabs, windows, browsing history, cookies, passwords, or browser sessions. It does not modify Other Bookmarks, mobile bookmarks, or other bookmark roots.

## Components

- **Chrome source extension:** reads the Bookmarks Bar using the bookmarks API and sends snapshot.write to the source host.
- **Destination extensions:** read snapshot.read from a read-only host and reconcile the destination Bookmarks Bar.
- **Native Messaging host:** validates requests, enforces source/destination permissions, and reads/writes the bookmark snapshot.
- **Snapshot store:** atomically stores one JSON snapshot in the per-user application data directory.
- **Platform installers:** install the host and register Native Messaging manifests using Windows registry entries or per-user Linux manifest directories.

## Least-privilege host registrations

| Host name | Role | Allowed operation | Intended browser |
|---|---|---|---|
| io.github.eiwosq.bookmarkssync.source | source | snapshot.write only | Chrome |
| io.github.eiwosq.bookmarkssync.destination.firefox | destination | snapshot.read only | Firefox |
| io.github.eiwosq.bookmarkssync.destination.chromium | destination | snapshot.read only | Edge / another selected Chromium browser |

The browser enforces which extension IDs may launch each host through the Native Messaging manifest. A platform launcher fixes the role and browser kind before starting Python; the host separately enforces which operation is allowed for that role.

## Snapshot storage

Default locations:

- Windows: %LOCALAPPDATA%\BookmarksSync\data\snapshot.json
- Linux: $XDG_STATE_HOME/bookmarkssync/snapshot.json, or ~/.local/state/bookmarkssync/snapshot.json when XDG_STATE_HOME is unset.

BOOKMARKSSYNC_DATA_DIR overrides the directory. Writes use a temporary file in the same directory, flush the file, and atomically replace snapshot.json. A process lock serializes access across concurrently launched host instances.

The snapshot stores bookmark titles, URLs, the ordered nested folder structure, source browser identity, and timestamp. It does not store page contents, cookies, passwords, or browsing history.

## Snapshot schema

Protocol version 2 contains:

- protocolVersion: 2.
- source: chrome.
- generatedAt: timezone-aware ISO 8601 timestamp.
- bookmarks: ordered array of bookmark or folder entries.

Bookmark entries contain type, title, and URL. Folder entries contain type, title, and an ordered children array. Browser-specific bookmark IDs are omitted because IDs are local to each profile and are not portable.

The tree is bounded to 20,000 entries, 64 levels of nesting, and 900 KiB. Only http, https, ftp, file, mailto, and tel URLs are accepted. URLs containing credentials and active/script/browser-internal schemes are rejected.

## Source collection

The Chrome source extension locates the built-in Bookmarks Bar by its folder type, with a fallback for the standard Chromium bookmark root layout. It reads only that folder and its descendants. Other bookmark roots are not traversed into the snapshot.

Bookmark API create, remove, change, move, reorder, and import-ended events schedule a debounced complete snapshot publication. A manual popup action can publish immediately.

## Destination reconciliation

The destination extension validates the entire snapshot before mutation. It reads and records the current Bookmarks Bar tree in extension-local storage, then removes the existing children and recreates the ordered source tree. Only the destination Bookmarks Bar's children are modified; its built-in root node is preserved.

If an API operation fails, the extension removes the partially written tree and recreates the saved destination tree. The backup is retained if rollback itself fails. A backup left by an interrupted process is restored before a later synchronization. This is a best-effort transactional strategy over browser bookmark APIs, which do not provide a multi-operation transaction.

Manual synchronization always requires confirmation. Automatic synchronization at destination browser startup is disabled by default and must be explicitly enabled in the extension popup. Source updates are published automatically, but a running destination browser receives changes only when the user synchronizes or at its next startup with automatic synchronization enabled.

## Platform strategy

The Python host and protocol are platform-independent. Windows and Linux have separate installers because Native Messaging registration differs. The TypeScript extension code is shared; browser-specific manifests and output directories are generated by the extension build.

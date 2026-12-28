# Architecture

## Product behavior

Google Chrome is the only source of truth. Its extension publishes a complete tab snapshot to the local native host whenever the Chrome tab/window state changes. The host stores the latest snapshot on the current machine.

Firefox and the selected Chromium destination browser are read-only consumers. Their extensions request the latest snapshot when their browser starts and reconcile their complete tab/window set with it. Destination browsers never publish state and changes in a destination browser never flow back to Chrome.

If Chrome changes while a destination browser is already running, that destination is not updated in the background. It receives the new snapshot on its next startup (or a future explicit manual refresh feature).

## Components

- Chrome source extension: collects windows and tabs and sends snapshot.write to the source host.
- Destination extension: sends snapshot.read to its destination host during startup.
- Native Messaging host: validates requests, enforces role permissions, and reads/writes the snapshot.
- Snapshot store: atomically stores one JSON snapshot in the per-user application data directory.
- Platform installers: copy the host files and register Native Messaging manifests using Windows registry entries or per-user Linux manifest directories.

Browser extensions are intentionally not implemented as part of the native-host/platform work. The extension folder currently contains an early scaffold only.

## Least-privilege host registrations

Three host names are used so a destination extension cannot claim to be the source in its JSON request:

| Host name | Role | Allowed operation | Intended browser |
|---|---|---|---|
| io.github.eiwosq.bookmarkssync.source | source | snapshot.write only | Chrome |
| io.github.eiwosq.bookmarkssync.destination.firefox | destination | snapshot.read only | Firefox |
| io.github.eiwosq.bookmarkssync.destination.chromium | destination | snapshot.read only | Edge / other configured Chromium browser |

The browser enforces which extension IDs may launch each host through the Native Messaging manifest. A small platform launcher fixes the role and browser kind before starting Python; the host separately enforces which operation is allowed for that role. Both controls are intentional.

## Snapshot storage

Default locations:

- Windows: %LOCALAPPDATA%\BookmarksSync\data\snapshot.json
- Linux: $XDG_STATE_HOME/bookmarkssync/snapshot.json, or ~/.local/state/bookmarkssync/snapshot.json when XDG_STATE_HOME is unset.

BOOKMARKSSYNC_DATA_DIR overrides the directory. Writes use a temporary file in the same directory, flush the file, and atomically replace snapshot.json. A process lock serializes access across concurrently launched host instances.

The snapshot stores URLs and page titles from Chrome. It does not store cookies, passwords, browser history, page contents, or authentication state. Empty snapshots are rejected to prevent transient startup failures or a source session containing only internal browser pages from causing a destination to close all of its tabs.

## Destination reconciliation contract

The destination extension implementation must:

1. Read and fully validate a snapshot before closing or changing any existing tabs.
2. Recreate the source window structure and tab order.
3. Recreate supported HTTP, HTTPS, and file URLs; browser-internal pages are not part of the snapshot.
4. Restore pinned state and active tabs where the destination browser API permits it.
5. Treat replacement as idempotent and handle startup-session restoration races.
6. Never send a write request to any destination host.

The native host does not manipulate browser windows itself; that work belongs to each browser extension API.

## Platform strategy

The Python host and protocol are platform-independent. Windows and Linux have separate installers because Native Messaging registration differs. Windows is the initial implementation target, but both installers are included and share the same host implementation.

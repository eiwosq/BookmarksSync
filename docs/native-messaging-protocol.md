# Native Messaging protocol

Protocol version: 1. Encoding: UTF-8 JSON. Framing: four-byte native-endian unsigned length, followed by exactly that many payload bytes, as required by the browser Native Messaging API.

Maximum inbound and outbound message size: 900 KiB. The host stays below the 1 MiB response limit enforced by Chromium-based browsers and Firefox.

## Native host names and permissions

| Host name | Role | Allowed request |
|---|---|---|
| io.github.eiwosq.bookmarkssync.source | source | snapshot.write |
| io.github.eiwosq.bookmarkssync.destination.firefox | destination | snapshot.read |
| io.github.eiwosq.bookmarkssync.destination.chromium | destination | snapshot.read |

The native host role and browser kind are fixed in a small platform launcher referenced by the Native Messaging manifest. Native Messaging manifests do not provide a custom argument field, so the launcher adds these fixed arguments before forwarding browser-supplied invocation metadata. The role is not supplied by the extension. This prevents a destination extension from escalating its privileges by changing a JSON field. Browsers append invocation metadata: Chromium supplies the caller origin (and on Windows a parent-window handle); Firefox supplies the host manifest path and add-on ID. The host parses these arguments separately from its own manifest-defined options.

## Write request

Allowed only through the source host:

~~~json
{
  "protocolVersion": 1,
  "type": "snapshot.write",
  "snapshot": {
    "protocolVersion": 1,
    "source": "chrome",
    "generatedAt": "2026-12-28T12:00:00.000Z",
    "windows": []
  }
}
~~~

A successful response contains ok: true and the stored snapshot timestamp. The host does not echo the complete snapshot to the writer.

## Read request

Allowed only through a destination host:

~~~json
{
  "protocolVersion": 1,
  "type": "snapshot.read"
}
~~~

A successful response contains the complete latest snapshot. If Chrome has not published a snapshot yet, the response has ok: false and an explanatory error.

## Snapshot schema

The snapshot must contain at least one window and at least one replicable tab. Empty snapshots are rejected so a transient source-extension startup failure or a snapshot containing only browser-internal pages cannot erase a destination browser's existing tabs.

The snapshot contains:

- protocolVersion: integer, currently 1.
- source: exactly chrome.
- generatedAt: timezone-aware ISO 8601 timestamp.
- windows: ordered array of source windows.

Each window contains sourceWindowId, contiguous zero-based index, focused, and ordered tabs.

Each tab contains id, url, title, non-negative source index, windowId, windowIndex, pinned, active, and optional numeric lastAccessed. Tab indexes must be strictly increasing inside a window; gaps are allowed because unsupported browser-internal tabs may be filtered out by the source extension.

Only http, https, and file URLs are accepted. Browser-internal pages, script URLs, embedded URL credentials, control characters, duplicate IDs, inconsistent window references, and malformed timestamps are rejected.

## Errors

Every complete, parseable request receives a response with:

~~~json
{
  "protocolVersion": 1,
  "ok": false,
  "error": "Human-readable reason"
}
~~~

Malformed or oversized frames terminate the host process because the message stream can no longer be trusted. Diagnostics go to standard error; standard output is reserved for Native Messaging frames only.

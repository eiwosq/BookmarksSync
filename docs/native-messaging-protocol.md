# Native Messaging protocol

Protocol version: 2. Encoding: UTF-8 JSON. Framing: four-byte native-endian unsigned length, followed by exactly that many payload bytes, as required by the browser Native Messaging API.

Maximum inbound and outbound message size: 900 KiB.

## Native host names and permissions

| Host name | Role | Allowed request |
|---|---|---|
| io.github.eiwosq.bookmarkssync.source | source | snapshot.write |
| io.github.eiwosq.bookmarkssync.destination.firefox | destination | snapshot.read |
| io.github.eiwosq.bookmarkssync.destination.chromium | destination | snapshot.read |

The host role and browser kind are fixed in a platform launcher referenced by the Native Messaging manifest. The launcher supplies fixed arguments before forwarding browser-supplied invocation metadata. The role is not supplied by the extension.

## Write request

Allowed only through the source host:

```json
{
  "protocolVersion": 2,
  "type": "snapshot.write",
  "snapshot": {
    "protocolVersion": 2,
    "source": "chrome",
    "generatedAt": "2026-12-28T12:00:00.000Z",
    "bookmarks": [
      {
        "type": "folder",
        "title": "Development",
        "children": [
          {
            "type": "bookmark",
            "title": "Documentation",
            "url": "https://example.com/docs"
          }
        ]
      },
      {
        "type": "bookmark",
        "title": "Mail",
        "url": "mailto:user@example.com"
      }
    ]
  }
}
```

Folder children and top-level entries are ordered arrays. The host validates the complete tree before atomically replacing the stored snapshot. An empty bookmarks array is valid because it represents an intentionally empty source Bookmarks Bar; a missing or malformed snapshot is rejected.

A successful response contains ok: true and the stored snapshot timestamp. The host does not echo the complete snapshot to the writer.

## Read request

Allowed only through a destination host:

```json
{
  "protocolVersion": 2,
  "type": "snapshot.read"
}
```

A successful response contains the complete latest bookmark snapshot. If Chrome has not published a snapshot yet, the response has ok: false and an explanatory error.

## Snapshot schema

The snapshot contains protocolVersion 2, source chrome, a timezone-aware ISO 8601 generatedAt timestamp, and an ordered bookmarks array.

A bookmark entry contains type=bookmark, title, and URL. A folder entry contains type=folder, title, and an ordered children array. Browser-specific bookmark IDs are omitted because IDs are local to each browser profile and are not portable.

The tree may contain up to 20,000 entries and 64 nested folder levels. Titles are limited to 4,096 characters and URLs to 8,192 characters. The complete JSON snapshot is limited to 900 KiB.

Accepted URL schemes are http, https, ftp, file, mailto, and tel. URL credentials and script, data, extension, and browser-internal schemes are rejected.

## Errors

Every complete, parseable request receives a response with protocolVersion 2, ok false, and a human-readable error. Malformed or oversized frames terminate the host process because the message stream can no longer be trusted. Diagnostics go to standard error; standard output is reserved for Native Messaging frames only.

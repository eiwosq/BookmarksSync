# Native Messaging protocol

Protocol version: 1.

Messages are newline-independent JSON payloads framed using the Native Messaging protocol: a 4-byte native-endian unsigned length followed by UTF-8 JSON.

## Requests

### Write source snapshot

```json
{
  "protocolVersion": 1,
  "type": "snapshot.write",
  "snapshot": {}
}
```

Only the Chrome source extension may write snapshots.

### Read source snapshot

```json
{
  "protocolVersion": 1,
  "type": "snapshot.read"
}
```

Destination extensions may read the latest snapshot.

## Responses

Successful response:

```json
{
  "protocolVersion": 1,
  "ok": true,
  "snapshot": {}
}
```

Error response:

```json
{
  "protocolVersion": 1,
  "ok": false,
  "error": "Description"
}
```

The host must enforce message size limits and validate every field before persisting or returning data.

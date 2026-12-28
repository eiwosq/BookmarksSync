# Native Messaging host

The native host is the local bridge between browser extensions and the shared tab snapshot.

## Responsibilities

- Read and write the latest snapshot.
- Validate protocol versions and payload shape.
- Restrict callers to the supported extension origins.
- Store state in a per-user application data directory.
- Never expose a network listener.

## Planned implementation

The first implementation targets Windows. The host will use Python's standard library and the Native Messaging stdin/stdout framing protocol.

Linux support will use the same host protocol and application logic, with a separate installer and Native Messaging manifest location.

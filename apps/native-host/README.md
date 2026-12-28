# Native Messaging host

The cross-platform Native Messaging host is implemented in src/bookmarkssync/ and installed by platforms/windows/install.ps1 or platforms/linux/install.sh.

## Responsibilities

- Read and write the latest Chrome tab snapshot.
- Validate protocol versions, fields, URLs, and payload sizes.
- Enforce source-write and destination-read permissions.
- Store state in a per-user application-state directory using atomic replacement and a process lock.
- Communicate only through the browser-provided Native Messaging stdin/stdout pipes.

## Native host names

- io.github.eiwosq.bookmarkssync.source — source role; write only.
- io.github.eiwosq.bookmarkssync.destination.firefox — destination role; read only.
- io.github.eiwosq.bookmarkssync.destination.chromium — destination role; read only.

Extension IDs are allow-listed by each browser-specific Native Messaging manifest. Each Native Messaging manifest points to a small platform launcher. That launcher supplies a fixed role and browser kind to Python before forwarding browser-supplied invocation metadata. The role cannot be selected by a request message.

The host has no TCP listener and no cloud dependencies. Standard output is reserved for binary Native Messaging frames; diagnostics are written to standard error.

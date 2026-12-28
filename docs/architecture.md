# Architecture

## Source of truth

Google Chrome is the only source of truth in the initial product scope.

## Snapshot model

The Chrome extension publishes a complete snapshot. It contains windows and ordered tabs, including URL, title, pinned state, and active state.

## Destination behavior

A destination browser reads the latest snapshot on startup. Its existing tabs are to be replaced completely by the snapshot. Changes in Chrome do not mutate an already-running destination browser.

## Local transport

Extensions communicate with a local Native Messaging host. No remote service, cloud storage, or network listener is required.

## Platform strategy

The protocol and host logic are shared. Platform-specific installation and registration are isolated under `platforms/windows/` and `platforms/linux/`. Windows is implemented first.

## Important implementation constraints

- Do not overwrite the source snapshot from a destination browser.
- Validate all messages at the native host boundary.
- Do not treat browser-internal URLs as ordinary navigable tabs.
- Avoid destroying a destination session until a valid snapshot has been read and validated.
- Make destination replacement idempotent.
- Account for browser session restoration racing with extension startup.

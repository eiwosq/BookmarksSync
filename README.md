# BookmarksSync

A local, one-way browser tab replication tool.

Google Chrome is the authoritative source. Supported destination browsers read the latest Chrome tab snapshot when they start and replace their existing tabs with that snapshot.

## Planned browser support

- Google Chrome — source browser.
- Mozilla Firefox — destination browser.
- Chromium-based destination browser — shared Chromium extension build, subject to compatibility testing.

## Platforms

- Windows — first implementation target.
- Linux — planned platform, with a platform-specific Native Messaging host installer.

The application is designed to work without a remote server or cloud service.

## Architecture

```text
Chrome extension (source)
        |
        | Native Messaging
        v
Local Native Messaging host
        |
        +---- local snapshot storage
        |
        +---- Native Messaging host for destination browser
                       ^
                       |
             Destination extension
             (runs on browser startup)
```

The native host is the local bridge between browser extensions and the snapshot file. Browser-specific extension code remains separate from the platform-specific host installation.

## Repository layout

- `apps/extension/` — shared TypeScript WebExtensions code and browser-specific manifests.
- `apps/native-host/` — local Native Messaging host.
- `platforms/windows/` — Windows host registration and installation scripts.
- `platforms/linux/` — planned Linux host registration and installation scripts.
- `docs/` — architecture, protocol, and development documentation.

## Current status

This repository contains the initial project scaffold. Tab collection, snapshot persistence, destination reconciliation, and installers are not implemented yet.

## Development

Development instructions will be added with the first working vertical slice.

## Security

The native host must only accept messages from explicitly supported extension origins. It must validate all incoming messages and never execute data received from browser extensions.

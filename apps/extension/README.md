# Browser extensions

The extension workspace builds three installable unpacked extensions from the shared TypeScript implementation:

- chrome-source — Google Chrome is the only authoritative source.
- firefox-destination — Firefox reads the Chrome snapshot and replaces its normal windows at startup.
- chromium-destination — Edge or another Chromium-based browser reads the Chrome snapshot and replaces its normal windows at startup.

## Build

From the repository root:

~~~bash
npm install
npm run build
~~~

Output directories:

- apps/extension/dist/chrome-source
- apps/extension/dist/firefox-destination
- apps/extension/dist/chromium-destination

Load the relevant output folder as an unpacked extension in the browser's extension management page. Each browser installation has its own extension ID; pass that ID to the Native Messaging installer for that browser.

## Behavior

### Chrome source

The extension captures normal, non-private Chrome windows and replicable HTTP, HTTPS, and file tabs. It publishes a complete snapshot to the local source Native Messaging host after startup, extension installation/reload, and tab/window changes. Unsupported browser-internal pages and private windows are not captured.

### Destination browsers

At browser startup the extension waits briefly for session restoration to settle, reads the latest snapshot through its read-only Native Messaging host, creates all replacement windows and tabs, then removes the old normal windows. Incognito/private windows are not touched.

The extension does not continuously update a destination browser while it is open. It reads again at the next browser startup. The toolbar popup has a manual synchronization button for testing or explicit refresh.

### Safety

- A missing, invalid, empty, or oversized snapshot is rejected before any destination tab is changed.
- Destination tabs are staged in new windows. If staging fails, the staged windows are removed and the original session is retained.
- Only normal non-private windows are replaced.
- The source host accepts writes only; the destination hosts accept reads only.
- The host and extension both enforce a 900 KiB snapshot limit.

The replacement operation is intentionally destructive for normal destination windows: it closes their existing tabs after staging the Chrome layout. Back up any destination-only tabs before first enabling the extension.

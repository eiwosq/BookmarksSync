# BookmarksSync

A local, one-way bookmark synchronization tool. Google Chrome is the source of truth. BookmarksSync copies the contents of Chrome's built-in Bookmarks Bar to the built-in Bookmarks Bar of Edge, Firefox, or one selected Chromium-based browser.

No cloud service, account, network listener, or remote server is used.

## What is synchronized

- All bookmarks directly inside Chrome's Bookmarks Bar.
- All nested folders and their contents.
- Folder names, bookmark titles, URLs, and item order.

The destination's built-in Bookmarks Bar is replaced with the Chrome copy. This is intentionally one-way: destination-only items inside that bar are removed after a backup is created.

The following are not modified:
- Other Bookmarks / Other Favorites.
- Mobile bookmarks and managed bookmark roots.
- Open tabs, windows, browsing history, cookies, passwords, and browser sessions.

The browser's setting that shows or hides the Bookmarks Bar is independent of its contents. Use Ctrl+Shift+B in Chrome or Edge to show or hide the bar.

## Synchronization behavior

**Chrome source:** publishes a complete Bookmarks Bar snapshot when the extension starts and after bookmark creation, deletion, rename, move, reorder, or import events. Updates are debounced.

**Destination:** reads the latest snapshot when the user selects Synchronize bookmarks now. Automatic synchronization at browser startup is available as an explicit opt-in in the destination extension popup. It is disabled by default.

A destination browser that remains open does not automatically receive each Chrome change. Use the popup's manual synchronization button or restart the destination browser when startup sync is enabled.

The destination extension asks for confirmation before a manual replacement. Enabling automatic startup sync also requires confirmation. The existing destination Bookmarks Bar is stored in extension-local storage before any bookmark is removed. If writing fails, the extension attempts to restore the previous tree. If a browser or extension process is interrupted during the operation, a pending backup is recovered before another synchronization is attempted.

An actually empty Chrome Bookmarks Bar is a valid source state and can clear the destination bar after explicit user confirmation. A missing or invalid snapshot is rejected before destination bookmarks are changed.

## Build the browser extensions

Requirements: Node.js 20+ and npm.

~~~bash
npm install
npm run test:extensions
~~~

Generated unpacked extension directories:

- apps/extension/dist/chrome-source
- apps/extension/dist/firefox-destination
- apps/extension/dist/chromium-destination

Load the matching directory as an unpacked extension:

- Chrome: open chrome://extensions, enable Developer mode, select **Load unpacked**, and choose chrome-source.
- Edge: open edge://extensions, enable Developer mode, select **Load unpacked**, and choose chromium-destination.
- Firefox development: open about:debugging#/runtime/this-firefox, select **Load Temporary Add-on**, and choose firefox-destination/manifest.json.
- Firefox permanent installation: submit the built package to AMO using **On your own** distribution, download the signed XPI, then install it through about:addons. The package keeps compatibility with Firefox 128 and newer.

The Firefox build uses the neutral add-on name `BookmarksSync — Bookmark Destination` to comply with Mozilla trademark rules. Its manifest declares `required: ["none"]`: the Firefox add-on sends only a fixed `snapshot.read` request to the local Native Messaging host. It does not send Firefox bookmark contents or other personal data to the host or to a remote service. The host returns the Chrome snapshot locally.

Copy each extension ID from its browser's extension management page. Firefox's ID is bookmarkssync@eiwosq.github.io.

## Install the Native Messaging host

After loading the extensions, register their IDs with the Native Messaging host installer.

Windows PowerShell, Chrome to Edge:

~~~powershell
.\platforms\windows\install.ps1 -ChromeSourceExtensionId '<Chrome extension ID>' -FirefoxDestinationExtensionId '' -ChromiumBrowser 'Edge' -ChromiumDestinationExtensionId '<Edge extension ID>'
~~~

Linux, Chrome to Edge:

~~~bash
./platforms/linux/install.sh \
  --chrome-source-id '<Chrome extension ID>' \
  --firefox-destination-id '' \
  --chromium-browser edge \
  --chromium-destination-id '<Edge extension ID>'
~~~

Brave or Chromium can be selected instead of Edge. One Chromium destination browser is registered per installer invocation. Firefox can be registered instead of, or in addition to, the selected Chromium destination.

Restart the browsers after registering or changing Native Messaging hosts. Keep the unpacked extension directories at the same paths; rerun the installer if an extension ID changes.

## Upgrade from the previous tab-sync build

Version 0.2 synchronized open tabs and could replace ordinary destination windows. Do not keep that old destination extension enabled.

1. Remove the old BookmarksSync extension from Chrome and Edge.
2. Pull the updated repository and run npm install.
3. Run npm run test:extensions.
4. Load the new chrome-source and chromium-destination directories.
5. Copy the new extension IDs and rerun the Windows or Linux installer.
6. Open the Chrome extension popup and publish the Bookmarks Bar.
7. Open the Edge extension popup and run Synchronize bookmarks now.

The new Native Messaging protocol uses version 2; old tab snapshots are not interpreted as bookmark data.

## Data and privacy

The latest source snapshot is stored locally:

- Windows: %LOCALAPPDATA%\BookmarksSync\data\snapshot.json
- Linux: $XDG_STATE_HOME/bookmarkssync/snapshot.json, defaulting to ~/.local/state/bookmarkssync/snapshot.json.

BOOKMARKSSYNC_DATA_DIR overrides the data directory. The file contains bookmark titles, URLs, and nested folder structure. URLs can include private information such as tokens in query strings; do not share the snapshot file.

## Repository layout

- apps/extension/ — shared WebExtensions TypeScript source, browser manifests, build script, and generated extension directories.
- src/bookmarkssync/ — cross-platform Native Messaging host.
- platforms/windows/ and platforms/linux/ — per-user installers and uninstallers.
- tests/ — Python, Node.js, and platform installer tests.
- docs/ — architecture, protocol, security, installation, and development documentation.

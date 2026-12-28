# BookmarksSync

A local, one-way browser tab replication tool. Google Chrome is the single source of truth. Firefox and one selected Chromium-based browser read the latest Chrome snapshot when they start and replace their normal browser windows with it.

No remote server, cloud account, or network listener is used.

## Project status

- **Native host:** Python implementation with protocol validation, role-separated permissions, atomic local storage, and cross-platform installers.
- **Browser extensions:** implemented for Chrome source, Firefox destination, and one Chromium destination.
- **Build and tests:** TypeScript type-checking, three extension builds, browser-state unit tests, Linux installer integration tests, and Windows installer integration tests are wired into GitHub Actions.

## Build the browser extensions

Requirements: Node.js 20+ and npm.

~~~bash
npm install
npm run test:extensions
~~~

The ready-to-load extension directories are generated here:

- apps/extension/dist/chrome-source
- apps/extension/dist/firefox-destination
- apps/extension/dist/chromium-destination

Load the matching directory as an unpacked extension:

- Chrome: open chrome://extensions, enable Developer mode, choose **Load unpacked**, and select chrome-source.
- Firefox: open about:debugging#/runtime/this-firefox, choose **Load Temporary Add-on**, and select the generated Firefox manifest.json. For a permanent installation, the add-on must be packaged and signed for distribution.
- Edge: open edge://extensions, enable Developer mode, choose **Load unpacked**, and select chromium-destination.

Copy each installed extension ID from its browser's extension management page. Firefox's ID is fixed as bookmarkssync@eiwosq.github.io.

## Install the Native Messaging host

Install the host after the extensions are loaded, using the IDs shown by the browsers.

Windows PowerShell:

~~~powershell
.\platforms\windows\install.ps1 -ChromeSourceExtensionId '<Chrome extension ID>' -FirefoxDestinationExtensionId 'bookmarkssync@eiwosq.github.io' -ChromiumBrowser 'Edge' -ChromiumDestinationExtensionId '<Edge extension ID>'
~~~

Linux:

~~~bash
./platforms/linux/install.sh \
  --chrome-source-id '<Chrome extension ID>' \
  --firefox-destination-id 'bookmarkssync@eiwosq.github.io' \
  --chromium-browser edge \
  --chromium-destination-id '<Edge extension ID>'
~~~

The Linux installer also accepts brave or chromium as the selected Chromium destination. The Windows installer accepts Edge, Brave, or Chromium.

Restart the browsers after registering the Native Messaging hosts. Keep the extension output folders in place; rerun the host installer if an extension ID changes.

## Behavior and safety

**Chrome source:** publishes a complete snapshot when the extension starts, when it is installed/updated, and after tab/window changes. It includes normal, non-private windows and HTTP, HTTPS, and file tabs. Browser-internal pages and private windows are not captured.

**Firefox and Chromium destinations:** read the latest snapshot at browser startup. They wait briefly for session restoration to settle, create all replacement windows and tabs, then close the old normal windows. Incognito/private windows are not touched. If the host is unavailable or the snapshot is invalid, the existing session is left unchanged.

A destination browser does not follow Chrome changes while it remains open. It reads again at its next startup. The toolbar popup also has a **Synchronize tabs now** button for explicit refresh.

The first synchronization can be started by restarting the destination browser or using the toolbar button. Installing the extension alone does not immediately destroy the browser's current tabs.

**Important:** synchronization is intentionally one-way and destructive for normal windows in the destination browser. Destination-only normal tabs are closed after the Chrome layout has been staged successfully. Back up destination-only tabs before first enabling synchronization.

## Data and privacy

The latest snapshot is stored locally:

- Windows: %LOCALAPPDATA%\BookmarksSync\data\snapshot.json
- Linux: $XDG_STATE_HOME/bookmarkssync/snapshot.json, defaulting to ~/.local/state/bookmarkssync/snapshot.json.

BOOKMARKSSYNC_DATA_DIR overrides the data directory. The snapshot contains open-tab URLs and titles. It is not transmitted over the network. See docs/security.md, docs/architecture.md, and docs/browser-extensions.md.

## Repository layout

- apps/extension/ — shared WebExtensions TypeScript source, browser manifests, build script, and generated extension directories.
- src/bookmarkssync/ — cross-platform Native Messaging host.
- platforms/windows/ and platforms/linux/ — per-user installers and uninstallers.
- tests/ — Python and Node.js tests.
- docs/ — architecture, protocol, security, installation, and development documentation.

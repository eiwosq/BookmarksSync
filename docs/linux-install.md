# Linux installation

## Requirements

- Linux with Chrome and a selected Chromium destination, or Firefox.
- Python 3.11 or newer.
- Node.js 20+ and npm to build the extensions.

## Build

From the repository root:

```bash
npm install
npm run test:extensions
```

Load apps/extension/dist/chrome-source in Chrome and apps/extension/dist/chromium-destination in Edge/Brave/Chromium using each browser's extension management page with Developer mode enabled. Copy the displayed extension IDs.

## Install Native Messaging Host

For Chrome to Edge:

```bash
./platforms/linux/install.sh \
  --chrome-source-id '<Chrome extension ID>' \
  --firefox-destination-id '' \
  --chromium-browser edge \
  --chromium-destination-id '<Edge extension ID>'
```

The installer stages the Python host under XDG_DATA_HOME/bookmarkssync (or ~/.local/share/bookmarkssync), creates role-specific launchers, and registers per-user Native Messaging manifests. It does not require root privileges.

The Chromium browser option accepts edge, brave, or chromium. To use Firefox, load the Firefox destination package and provide its add-on ID using --firefox-destination-id. One Chromium destination is registered per installer invocation.

Restart the affected browsers after installing or changing Native Messaging registrations.

## First synchronization

1. Keep the desired source bookmarks in Chrome's built-in Bookmarks Bar.
2. Open the BookmarksSync popup in Chrome and select **Publish Chrome bookmarks now**. Changes are published automatically too.
3. Open the BookmarksSync popup in the destination browser.
4. Select **Synchronize bookmarks now** and confirm the replacement.
5. Verify the destination Bookmarks Bar.

Only the contents of the built-in Bookmarks Bar are replaced. Other bookmark roots and open tabs remain unchanged. The destination backup is stored before mutation; the extension attempts rollback if a bookmark API operation fails.

Automatic synchronization at destination startup is optional, off by default, and requires explicit confirmation in the popup. Changes published by Chrome while the destination remains open are applied on manual synchronization or its next startup.

The bar's visibility is a separate browser preference. Use Ctrl+Shift+B to show or hide it.

## Upgrade from BookmarksSync 0.2

Remove the old tab-synchronization extension from Chrome and the destination browser. Rebuild and load the new bookmark-only packages, copy their extension IDs again, and rerun the installer. Protocol version 2 does not interpret the old tab snapshot as bookmark data.

## Uninstall

```bash
./platforms/linux/uninstall.sh
```

The default uninstall preserves the bookmark snapshot. To remove it too:

```bash
./platforms/linux/uninstall.sh --remove-data
```

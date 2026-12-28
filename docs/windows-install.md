# Windows installation

## Requirements

- Windows 10 or newer.
- Python 3.11 or newer.
- Node.js 20+ and npm to build the extensions.
- Google Chrome and Microsoft Edge (or another supported Chromium destination).

## Build

From the repository root:

```powershell
npm install
npm run test:extensions
```

Generated directories:
- apps/extension/dist/chrome-source
- apps/extension/dist/chromium-destination

## Load the extensions

**Chrome**
1. Open chrome://extensions.
2. Enable Developer mode.
3. Select Load unpacked.
4. Choose apps/extension/dist/chrome-source.
5. Copy the extension ID.

**Edge**
1. Open edge://extensions.
2. Enable Developer mode.
3. Select Load unpacked.
4. Choose apps/extension/dist/chromium-destination.
5. Copy the extension ID.

## Install Native Messaging Host

Run from PowerShell in the repository root:

```powershell
.\platforms\windows\install.ps1 `
  -ChromeSourceExtensionId '<Chrome extension ID>' `
  -FirefoxDestinationExtensionId '' `
  -ChromiumBrowser 'Edge' `
  -ChromiumDestinationExtensionId '<Edge extension ID>'
```

The installer copies the Python host to %LOCALAPPDATA%\Programs\BookmarksSync, creates role-specific launchers, writes Native Messaging manifests, and registers them under the current user's Chrome and Edge registry keys. Administrator privileges are not required.

Restart Chrome and Edge after installation.

## First synchronization

1. Keep the desired source bookmarks in Chrome's built-in Bookmarks Bar.
2. Open the BookmarksSync popup in Chrome and select **Publish Chrome bookmarks now**. Publication also happens automatically after bookmark changes.
3. Open the BookmarksSync popup in Edge.
4. Select **Synchronize bookmarks now** and confirm the replacement.
5. Verify the Edge Bookmarks Bar.

Only the contents of the built-in Bookmarks Bar are replaced. Other Favorites / Other Bookmarks and all open tabs remain unchanged. The destination extension stores a backup before mutation and attempts rollback if writing fails.

Automatic synchronization at Edge startup is optional, off by default, and requires explicit confirmation in the popup. Changes published while Edge is already open are applied on manual synchronization or the next startup.

The bar's visibility is a separate browser preference. Use Ctrl+Shift+B to show or hide it.

## Upgrade from BookmarksSync 0.2

The previous 0.2 extension synchronized open tabs and could replace normal destination windows. Remove the old BookmarksSync extension from Chrome and Edge before loading this build. Then rebuild and load the bookmark-only packages, copy their IDs again, and rerun the installer.

The new Native Messaging protocol is version 2. The old tab snapshot is not interpreted as bookmark data. Loading the new Chrome source extension publishes a fresh bookmark snapshot.

## Uninstall

```powershell
.\platforms\windows\uninstall.ps1
```

The default uninstall preserves the saved snapshot. To remove it too:

```powershell
.\platforms\windows\uninstall.ps1 -RemoveData
```

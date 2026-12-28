# Browser extensions

## Targets

The extension workspace builds three packages from the shared TypeScript codebase.

| Build output | Browser | Role | Native host |
|---|---|---|---|
| apps/extension/dist/chrome-source | Google Chrome | Authoritative source | io.github.eiwosq.bookmarkssync.source |
| apps/extension/dist/firefox-destination | Firefox | Read-only destination | io.github.eiwosq.bookmarkssync.destination.firefox |
| apps/extension/dist/chromium-destination | Edge / selected Chromium | Read-only destination | io.github.eiwosq.bookmarkssync.destination.chromium |

Chrome and Chromium use Manifest V3 service workers. Firefox uses Manifest V3 background scripts/event pages because Firefox does not implement extension background service workers. The Chrome and Chromium manifests require Chromium 134 or newer for reliable built-in bookmark-folder type identification.

## Build

Requirements: Node.js 20+.

From the repository root:

~~~bash
npm install
npm run test:extensions
~~~

The combined command runs TypeScript type-checking, generates the three unpacked extension directories, and executes the Node.js bookmark collector/reconciliation tests.

## Install for development

### Google Chrome

1. Open chrome://extensions.
2. Enable Developer mode.
3. Select Load unpacked.
4. Choose apps/extension/dist/chrome-source.
5. Copy the extension ID shown on the extension card.

### Microsoft Edge

1. Open edge://extensions.
2. Enable Developer mode.
3. Select Load unpacked.
4. Choose apps/extension/dist/chromium-destination.
5. Copy the extension ID.

### Firefox

1. Open about:debugging#/runtime/this-firefox.
2. Select Load Temporary Add-on.
3. Choose apps/extension/dist/firefox-destination/manifest.json.
4. The extension ID is bookmarkssync@eiwosq.github.io.

Temporary Firefox add-ons are removed when Firefox closes. Permanent distribution requires packaging and signing.

## Native Messaging registration

After loading the extensions, register their IDs with the platform installer. See windows-install.md or linux-install.md. Restart the affected browsers after installing or changing host registrations. Extension IDs can change if an unpacked extension is removed or loaded from a different path; rerun the installer when that happens.

## Source behavior

The Chrome extension reads the built-in Bookmarks Bar root and serializes its descendants into an ordered recursive tree. It preserves bookmark titles, URLs, folder names, nested folder structure, and order. It does not copy the Other Bookmarks, mobile, or managed roots.

Changes to bookmark nodes and folder children are debounced before publishing the complete tree to the local host. The popup can publish immediately.

## Destination behavior

The destination extension reads the snapshot on manual request or at startup when the user has enabled that setting. It does not replace anything when the user merely installs or reloads the extension.

Before replacing the destination Bookmarks Bar, it stores a recursive backup in extension-local storage. It removes only the target bar's child nodes, recreates the source tree in order, and verifies the result. If a write fails, it attempts to restore the backup. If the browser process is interrupted, a pending backup is recovered before the next sync.

The manual action displays a confirmation dialog. Startup synchronization is off by default and is enabled explicitly in the popup. The destination browser is not continuously updated while it remains open.

## Known limitations

- Only the built-in Bookmarks Bar is synchronized. Other bookmark roots are left untouched.
- The destination Bookmarks Bar is a mirror of Chrome; destination-only items in that bar are replaced.
- The visibility setting for the browser's bookmarks bar is not synchronized.
- A managed/read-only item in the destination bar prevents destructive replacement.
- An empty Chrome Bookmarks Bar is allowed and can clear the destination bar after confirmation.
- The protocol allows at most 20,000 nodes, 64 levels of nesting, and 900 KiB.
- JavaScript, data, browser-internal, extension, and credential-bearing URLs are rejected.
- File URLs are copied, but the referenced file must exist and be accessible on the destination browser profile.
- Firefox temporary add-on installation is for development only.

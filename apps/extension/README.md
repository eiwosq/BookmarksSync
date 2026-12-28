# Browser extensions

The extension workspace builds three packages from one shared TypeScript implementation:

- chrome-source — publishes the Chrome Bookmarks Bar.
- firefox-destination — applies the snapshot to the Firefox Bookmarks Bar.
- chromium-destination — applies the snapshot to the Edge, Brave, or Chromium Bookmarks Bar.

## Build

From the repository root:

~~~bash
npm install
npm run test:extensions
~~~

Output directories:

- apps/extension/dist/chrome-source
- apps/extension/dist/firefox-destination
- apps/extension/dist/chromium-destination

Load the matching output folder as an unpacked extension. Each browser installation has its own extension ID; pass that ID to the Native Messaging installer.

## Source behavior

The Chrome extension reads the built-in Bookmarks Bar folder using the bookmarks API. It copies direct bookmarks and nested folders, preserving titles, URLs, and sibling order. Bookmark create, remove, change, move, reorder, and import events schedule a debounced publication.

Only the Bookmarks Bar tree is included. Other Bookmarks, mobile bookmarks, and managed roots are not copied. JavaScript and browser-internal URL schemes are rejected by the snapshot validator instead of being propagated.

## Destination behavior

The destination popup provides a manual synchronization action. The user must confirm before the target Bookmarks Bar is replaced. Automatic synchronization at browser startup is available as a separate opt-in and is off by default.

Before changing the target tree, the extension stores a recursive backup in extension-local storage. It removes and recreates only the children of the built-in Bookmarks Bar. Other bookmark roots, open tabs, windows, and browser history are not queried or changed. If any operation fails, the extension attempts to rebuild the previous tree. A backup left by an interrupted process is restored before the next synchronization.

The destination is not updated continuously while it remains open. Use the popup button for immediate synchronization, or enable startup synchronization.

## Permanent Firefox installation

The Firefox package uses the fixed add-on ID `bookmarkssync@eiwosq.github.io` and supports Firefox 128 or newer. For permanent installation, submit the built Firefox package to AMO with **On your own** distribution, download the signed XPI, and install it through `about:addons`. Temporary loading through `about:debugging` is intended only for development.

The add-on display name is `BookmarksSync — Bookmark Destination` to comply with Mozilla trademark rules. The manifest declares `required: ["none"]`: the Firefox add-on sends only a fixed `snapshot.read` request to the local Native Messaging host. It does not send Firefox bookmark contents or other personal data to the host or to a remote service. The host returns the Chrome snapshot locally.

## Safety and limitations

- The source Chrome profile is authoritative; destination-only items inside the Bookmarks Bar are replaced.
- The contents of Other Bookmarks are untouched.
- An empty source Bookmarks Bar is supported, but manual synchronization requires explicit confirmation.
- A managed/read-only destination item prevents replacement.
- The snapshot size is limited to 900 KiB and bookmark nesting to 64 levels.
- JavaScript, data, browser-internal, extension, and credential-bearing URLs are rejected.
- The browser's visibility setting for the Bookmarks Bar is not synchronized. Toggle it separately with Ctrl+Shift+B.
- Firefox's temporary add-on installation is for development; permanent distribution requires signing.

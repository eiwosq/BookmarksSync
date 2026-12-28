# Browser extensions

## Targets

The extension workspace builds three separate packages from one shared TypeScript codebase:

| Build output | Browser | Role | Native host |
|---|---|---|---|
| apps/extension/dist/chrome-source | Google Chrome | Authoritative source | io.github.eiwosq.bookmarkssync.source |
| apps/extension/dist/firefox-destination | Firefox | Read-only destination | io.github.eiwosq.bookmarkssync.destination.firefox |
| apps/extension/dist/chromium-destination | Edge / selected Chromium | Read-only destination | io.github.eiwosq.bookmarkssync.destination.chromium |

Chrome and Chromium use Manifest V3 service workers. Firefox uses Manifest V3 background scripts/event pages because Firefox does not implement extension background service workers. See MDN's browser support notes for the background manifest key.

## Build

Requirements: Node.js 20+.

From the repository root:

~~~bash
npm install
npm run typecheck
npm run build
node --test tests/extensions.test.mjs
~~~

Or run all extension checks together:

~~~bash
npm run test:extensions
~~~

The build script compiles TypeScript and generates three self-contained, unpacked extension directories under apps/extension/dist. The generated output is ignored by Git.

## Install for development

### Google Chrome

1. Build the project.
2. Open chrome://extensions.
3. Enable Developer mode.
4. Select Load unpacked and choose apps/extension/dist/chrome-source.
5. Copy the extension ID shown on the extension card.

### Firefox

1. Build the project.
2. Open about:debugging#/runtime/this-firefox.
3. Select Load Temporary Add-on.
4. Choose apps/extension/dist/firefox-destination/manifest.json.
5. The extension ID is bookmarkssync@eiwosq.github.io, as declared in browser_specific_settings.

Temporary add-ons are removed when Firefox closes. For a permanent end-user installation, package and sign the extension through the applicable Firefox distribution process.

### Edge or another Chromium browser

1. Build the project.
2. Open the browser's extension management page.
3. Enable Developer mode and select Load unpacked.
4. Choose apps/extension/dist/chromium-destination.
5. Copy the extension ID shown by the browser.

The Chromium destination package is browser-neutral. The Native Messaging installer must register it in the selected browser's host registry/configuration directory, using the extension ID from that browser.

## Install the Native Messaging host

After each unpacked extension is loaded, register its ID with the host installer. See windows-install.md and linux-install.md.

Restart affected browsers after installing or changing Native Messaging host registrations. Extension IDs may change when unpacked extensions are moved or loaded from a different directory; rerun the host installer if an ID changes.

## Source behavior

The Chrome extension collects all normal, non-private windows. It filters out unsupported internal schemes, URLs containing credentials, tabs without a valid browser tab ID, and windows with no replicable tabs. It preserves source window order, tab order, pinned state, active tab, focused window, page title, and last-accessed timestamp when available.

It publishes after extension install/update, browser startup, initial background-context evaluation, and relevant tab/window events. Updates are debounced to collapse bursts of related events. If collection fails or the resulting snapshot is empty, the last valid local snapshot is retained.

## Destination behavior

A destination extension runs one synchronization when its browser profile starts. It waits for a bounded quiet period to reduce races with browser session restoration, then reads the complete latest snapshot from its role-restricted Native Messaging host.

Before changing any current tabs, the extension validates the entire snapshot. It then:

1. Records the current normal, non-private window IDs.
2. Creates new windows and recreates all source tabs, preserving order and pinned state.
3. Activates the source active tab in each window and focuses the source focused window.
4. Removes the old normal windows only after all new windows and tabs have been created.

If staging fails, the extension closes the newly staged windows and leaves the original windows in place. Incognito/private windows are not queried for removal and are never closed.

Browser APIs do not expose a universal session-restoration-complete event. The startup handler therefore uses a bounded 1.5-second initial grace period and then waits for a stable window/tab signature, up to a 12-second maximum. A manual popup-triggered synchronization skips this wait.

The toolbar popup offers an explicit source publish / destination synchronize button. It is useful for initial testing and manual refresh; it does not change the one-way design.

## Known limitations

- Only one Chromium destination browser is registered by an installer invocation. The same build can be installed in a different Chromium browser by using that browser's installation path and extension ID.
- Browser-internal pages such as chrome://, edge://, about:, and extension pages are excluded.
- Incognito/private windows are intentionally excluded.
- Window size, position, tab groups, container identities, session cookies, and per-tab form state are not copied.
- File URLs are included in snapshots, but browser settings may restrict extension navigation or access to local files.
- Firefox's temporary add-on installation is for development. Permanent distribution still needs packaging/signing.
- A snapshot containing no replicable tabs is rejected, so an empty Chrome layout does not erase destination tabs.
- A destination-only normal window created concurrently while synchronization is staging may not be part of the initial removal set; avoid interacting with the destination during startup synchronization.

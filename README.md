# BookmarksSync

A local, one-way browser tab replication tool.

Google Chrome is the authoritative source. A destination browser (initially Firefox and one Chromium-based browser such as Microsoft Edge) reads the latest Chrome tab snapshot when it starts and replaces its existing tabs with that snapshot. A running destination browser is not updated when Chrome changes; it picks up the latest snapshot on its next launch.

The project is designed to work without a remote server, cloud account, or network listener.

## Project status

**Native host and platform layer:** implemented in Python, with Windows and Linux installers, role-restricted Native Messaging hosts, atomic local snapshot storage, protocol validation, unit tests, and CI.

**Browser extensions:** not implemented yet. The existing apps/extension directory is an early scaffold and is not a working extension release. Extension IDs must be supplied to the installers once the browser extensions are implemented and packaged.

## Architecture

~~~text
Google Chrome extension (source)
          |
          | Native Messaging: snapshot.write
          v
  Source Native Messaging host
          |
          v
     Local snapshot.json
          ^
          |
 Destination Native Messaging host
          ^
          |
Firefox / Chromium extension (destination)
   Native Messaging: snapshot.read
~~~

The source and destination hosts have separate names and permissions. The source host can write snapshots but cannot read them. Destination hosts can read snapshots but cannot write them.

## Repository layout

- apps/extension/ — future shared WebExtensions code and browser-specific manifests.
- src/bookmarkssync/ — cross-platform Native Messaging host implementation.
- native_host.py — installed host launcher.
- platforms/windows/ — PowerShell installer and uninstaller.
- platforms/linux/ — shell installer and uninstaller.
- docs/ — architecture, protocol, security, installation, and development documentation.
- tests/ — protocol, storage, and Native Messaging tests.

## Requirements

- Python 3.11 or newer.
- Windows 10+ or a Linux desktop environment.
- No third-party Python runtime packages.

## Tests

~~~bash
python -m compileall -q src tests native_host.py
PYTHONPATH=src python -m unittest discover -s tests -v
bash -n platforms/linux/install.sh platforms/linux/uninstall.sh
bash tests/test_linux_installer.sh
~~~

The Windows CI job additionally runs tests/test_windows_installer.ps1 in an isolated temporary Local AppData directory and cleans up its test registry entries.

## Installation

Windows:

~~~powershell
.\platforms\windows\install.ps1 -ChromeSourceExtensionId '<Chrome extension ID>' -FirefoxDestinationExtensionId 'bookmarkssync@eiwosq.github.io' -ChromiumBrowser 'Edge' -ChromiumDestinationExtensionId '<Chromium extension ID>'
~~~

Linux:

~~~bash
./platforms/linux/install.sh \
  --chrome-source-id '<Chrome extension ID>' \
  --firefox-destination-id 'bookmarkssync@eiwosq.github.io' \
  --chromium-browser edge \
  --chromium-destination-id '<Chromium extension ID>'
~~~

The installers can stage the Native Messaging host before extension IDs are available. Chrome and Chromium registrations are skipped when their extension IDs are omitted. Firefox defaults to the reserved scaffold ID; pass an empty ID to skip its registration until the extension is ready. See docs/windows-install.md and docs/linux-install.md.

## Data and privacy

The latest snapshot is stored locally:

- Windows: %LOCALAPPDATA%\BookmarksSync\data\snapshot.json
- Linux: $XDG_STATE_HOME/bookmarkssync/snapshot.json, defaulting to ~/.local/state/bookmarkssync/snapshot.json.

BOOKMARKSSYNC_DATA_DIR overrides the data directory. The snapshot contains open-tab URLs and titles, so it may contain sensitive information. It is not committed to the repository or transmitted over the network. See docs/security.md. A local management CLI provides status, show, validate, and clear commands when the Python package is installed.

## Scope

The native host does not create or close browser tabs itself. The browser extensions will perform destination reconciliation using each browser's tab/window APIs. The planned behavior is a full replacement of destination windows/tabs with the saved Chrome snapshot at destination startup.

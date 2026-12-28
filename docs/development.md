# Development

## Requirements

- Python 3.11 or newer.
- Node.js 20 or newer and npm.
- No third-party Python runtime dependencies.

## All extension checks

From the repository root:

```bash
npm install
npm run test:extensions
```

This command runs TypeScript type-checking, builds the Chrome/Firefox/Chromium extensions, and runs Node.js tests for Bookmarks Bar collection, nested folders, destination reconciliation, and rollback.

## Python tests

From the repository root:

```bash
python -m compileall -q src tests native_host.py
```

On Linux:

```bash
PYTHONPATH=src python -m unittest discover -s tests -v
bash -n platforms/linux/install.sh platforms/linux/uninstall.sh
bash tests/test_linux_installer.sh
```

On PowerShell:

```powershell
$env:PYTHONPATH = 'src'
python -m unittest discover -s tests -v
```

## Run the Native Messaging host manually

The host expects browser Native Messaging framed binary input, not line-oriented JSON:

```bash
python native_host.py --role source --browser chrome
python native_host.py --role destination --browser chromium
```

Use the unit tests to exercise the wire protocol without a browser.

## Data directory override

Set BOOKMARKSSYNC_DATA_DIR to isolate tests or use an alternate local storage directory. Default locations are documented in architecture.md.

## Installer tests and CI

The Windows and Linux installers are tested in isolated temporary user directories. GitHub Actions runs Python unit and installer tests on Windows and Ubuntu, plus a Node.js job that type-checks, builds all three extensions, and runs the extension tests.

## Product scope

The only synchronized data is the recursive contents of Chrome's built-in Bookmarks Bar. The destination replaces only the contents of its own built-in Bookmarks Bar. No tab/window API is used by the extensions.

# Development

## Native host requirements

- Python 3.11 or newer.
- No third-party Python runtime dependencies.

## Python tests

From the repository root:

~~~bash
python -m compileall -q src tests native_host.py
PYTHONPATH=src python -m unittest discover -s tests -v
bash -n platforms/linux/install.sh platforms/linux/uninstall.sh
bash tests/test_linux_installer.sh
~~~

On PowerShell:

~~~powershell
python -m compileall -q src tests native_host.py
$env:PYTHONPATH = 'src'
python -m unittest discover -s tests -v
~~~

## Browser extension requirements

- Node.js 20 or newer.
- npm.

Install development dependencies and run the extension checks:

~~~bash
npm install
npm run test:extensions
~~~

The extension test command runs TypeScript type-checking, creates Chrome/Firefox/Chromium unpacked extension directories, and runs Node.js tests against the source collector and destination reconciliation logic.

## Run the Native Messaging host manually

The host expects browser Native Messaging framed binary input, not line-oriented JSON:

~~~bash
python native_host.py --role source --browser chrome
python native_host.py --role destination --browser firefox
~~~

Use the unit tests to exercise the wire protocol without a browser.

## Data directory override

Set BOOKMARKSSYNC_DATA_DIR to isolate tests or use an alternate local storage directory. The default locations are documented in architecture.md.

## Packaging and installers

The Windows and Linux installers are separate because Native Messaging registration differs. The Python host implementation and browser extension protocol are shared.

Extension IDs are browser-specific. Load each unpacked extension first, copy the resulting ID, and then run the native host installer with those IDs. Rerun the host installer if an unpacked extension is moved and its ID changes.

## CI

GitHub Actions runs Python unit and platform installer tests on Windows and Ubuntu with Python 3.11, 3.12, and 3.13. A separate Node.js job type-checks and builds all three browser extensions and runs the extension unit tests.

## Local management CLI

After installing the Python package with python -m pip install ., use:

~~~bash
bookmarkssync status
bookmarkssync show       # prints URLs and titles; treat output as sensitive
bookmarkssync validate path/to/snapshot.json
bookmarkssync clear      # removes the current snapshot
~~~

The native-host installers stage the runtime package directly and do not install the CLI entry point globally. The CLI can be installed separately from a repository checkout.

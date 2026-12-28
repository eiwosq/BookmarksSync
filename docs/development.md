# Development

## Requirements

- Python 3.11 or newer.
- No third-party runtime dependencies.

## Run tests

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

## Run the host manually

The host uses the browser Native Messaging wire protocol, so it expects framed binary input rather than line-oriented JSON:

~~~bash
python native_host.py --role source --browser chrome
python native_host.py --role destination --browser firefox
~~~

Use the unit tests to exercise the wire protocol without a browser.

## Data directory override

Set BOOKMARKSSYNC_DATA_DIR to isolate tests or use an alternate local storage directory. The default locations are documented in architecture.md.

## Packaging and installers

The Windows and Linux installers are separate because their Native Messaging registration mechanisms differ. The Python package, validation, storage, framing, and request handling are shared.

The installers intentionally allow extension IDs to be omitted during development. In that case, they stage the local host but skip the corresponding browser registration. Once each extension has a stable ID, rerun the installer with those IDs.

## CI

GitHub Actions runs the Python unit tests on Windows and Ubuntu with Python 3.11, 3.12, and 3.13. It also runs a Linux install/uninstall integration test and a Windows registry/launcher integration test.

## Local management CLI

After installing the package with python -m pip install ., use:

~~~bash
bookmarkssync status
bookmarkssync show       # prints URLs and titles; treat output as sensitive
bookmarkssync validate path/to/snapshot.json
bookmarkssync clear      # removes the current snapshot
~~~

The native-host installers currently stage the runtime package directly and do not install Python command-line entry points globally. The CLI can be installed separately from a repository checkout.

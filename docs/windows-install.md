# Windows installation

## Requirements

- Windows 10 or newer.
- Python 3.11 or newer.
- The browser extensions and their final extension IDs (when ready).

## Install

Run PowerShell from the repository root or specify the script path:

~~~powershell
.\platforms\windows\install.ps1 -ChromeSourceExtensionId '<32-character Chrome extension ID>' -FirefoxDestinationExtensionId 'bookmarkssync@eiwosq.github.io' -ChromiumBrowser 'Edge' -ChromiumDestinationExtensionId '<32-character Chromium extension ID>'
~~~

The Firefox extension ID defaults to the value already reserved in the scaffold. Supply the actual ID if it changes. The Chrome and selected Chromium browser IDs must be 32 lowercase letters from a through p. ChromiumBrowser accepts Edge, Brave, or Chromium and defaults to Edge.

The installer copies the host package to %LOCALAPPDATA%\Programs\BookmarksSync, creates one small .bat launcher per host role, writes valid Native Messaging manifests without a UTF-8 BOM, and registers them under the current user's browser registry keys. The launchers provide fixed role arguments and forward the arguments supplied by Chrome or Firefox. It does not require administrator privileges.

If the Chrome or Chromium extension IDs are not known yet, omit them. Host files are staged, but those registrations are skipped with a warning. Firefox uses the reserved scaffold ID by default; pass an empty FirefoxDestinationExtensionId to skip that registration until the Firefox extension is ready. Re-run the installer after the extensions are installed.

## Verify

~~~powershell
python "$env:LOCALAPPDATA\Programs\BookmarksSync\native_host.py" --version
~~~

The browser-to-host end-to-end check requires the extensions, which are not implemented yet. The host protocol and storage are covered by the repository unit tests described in development.md. GitHub Actions also runs the Windows installer integration test on a Windows runner.

## Uninstall

~~~powershell
.\platforms\windows\uninstall.ps1
~~~

The uninstall script removes BookmarksSync Native Messaging registrations and installed program files, but preserves the saved snapshot. To remove the saved snapshot as well:

~~~powershell
.\platforms\windows\uninstall.ps1 -RemoveData
~~~

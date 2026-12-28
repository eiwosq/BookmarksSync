# Linux installation

## Requirements

- A supported Linux desktop session.
- Python 3.11 or newer.
- The browser extensions and their final extension IDs (when ready).

## Install

~~~bash
./platforms/linux/install.sh \
  --chrome-source-id '<32-character Chrome extension ID>' \
  --firefox-destination-id 'bookmarkssync@eiwosq.github.io' \
  --chromium-browser edge \
  --chromium-destination-id '<32-character Chromium extension ID>'
~~~

The script installs the host package under $XDG_DATA_HOME/bookmarkssync (or ~/.local/share/bookmarkssync), creates executable role-specific launchers, and registers per-user Native Messaging manifests in Chrome, Firefox, and the selected Chromium browser configuration directory. chromium-browser accepts edge, brave, or chromium and defaults to edge. It does not require root privileges.

Chrome and Chromium extension IDs may be omitted while the browser extensions are still under development; their registrations are skipped. Firefox uses the reserved scaffold ID by default. Pass --firefox-destination-id "" to skip that registration until the Firefox extension is ready. Re-run the installer after the IDs are known.

## Uninstall

~~~bash
./platforms/linux/uninstall.sh
~~~

The default uninstall preserves the latest snapshot. To remove it too:

~~~bash
./platforms/linux/uninstall.sh --remove-data
~~~

#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
TEMP_ROOT="$(mktemp -d)"
trap 'rm -rf -- "$TEMP_ROOT"' EXIT
HOME_DIR="$TEMP_ROOT/home"
mkdir -p "$HOME_DIR"
export HOME="$HOME_DIR"
export XDG_DATA_HOME="$TEMP_ROOT/data"
export XDG_CONFIG_HOME="$TEMP_ROOT/config"
export XDG_STATE_HOME="$TEMP_ROOT/state"

"$ROOT/platforms/linux/install.sh" \
  --chrome-source-id aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa \
  --firefox-destination-id bookmarkssync@test.invalid \
  --chromium-browser brave \
  --chromium-destination-id bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb

python - "$TEMP_ROOT" <<'PY'
import json
import pathlib
import subprocess
import sys

base = pathlib.Path(sys.argv[1])
expected = {
    base / "config/google-chrome/NativeMessagingHosts/io.github.eiwosq.bookmarkssync.source.json": ("source", "allowed_origins"),
    base / "home/.mozilla/native-messaging-hosts/io.github.eiwosq.bookmarkssync.destination.firefox.json": ("destination", "allowed_extensions"),
    base / "config/BraveSoftware/Brave-Browser/NativeMessagingHosts/io.github.eiwosq.bookmarkssync.destination.chromium.json": ("destination", "allowed_origins"),
}
for manifest_path, (role, permission_key) in expected.items():
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    assert manifest["type"] == "stdio"
    assert "args" not in manifest  # Native Messaging manifests do not support a custom args field.
    assert manifest[permission_key]
    launcher = pathlib.Path(manifest["path"])
    assert launcher.is_file() and launcher.stat().st_mode & 0o111
    launcher_text = launcher.read_text(encoding="utf-8")
    assert f"--role {role}" in launcher_text
    expected_browser = "firefox" if permission_key == "allowed_extensions" else (
        "chrome" if role == "source" else "chromium"
    )
    assert f"--browser {expected_browser}" in launcher_text
    check = subprocess.run([str(launcher), "--version"], check=True, capture_output=True, text=True)
    assert "BookmarksSync 0.2.0" in check.stdout

host = base / "data/bookmarkssync/native_host.py"
assert host.is_file()
PY

# The default uninstall must preserve the user's snapshot data.
mkdir -p "$XDG_STATE_HOME/bookmarkssync"
printf 'keep-me\n' > "$XDG_STATE_HOME/bookmarkssync/snapshot.json"
"$ROOT/platforms/linux/uninstall.sh"
test -f "$XDG_STATE_HOME/bookmarkssync/snapshot.json"
"$ROOT/platforms/linux/uninstall.sh" --remove-data
test ! -e "$XDG_STATE_HOME/bookmarkssync"

#!/usr/bin/env bash
set -euo pipefail

CHROME_SOURCE_ID=""
FIREFOX_DESTINATION_ID="bookmarkssync@eiwosq.github.io"
CHROMIUM_BROWSER="edge"
CHROMIUM_DESTINATION_ID=""
PYTHON_BIN="${PYTHON:-}"

usage() {
  cat <<'USAGE'
Usage: install.sh [options]

Options:
  --chrome-source-id ID       Chrome source extension ID (32 chars a-p)
  --firefox-destination-id ID Firefox destination extension ID
  --chromium-browser NAME    Destination browser: edge, brave, or chromium (default: edge)
  --chromium-destination-id ID Destination Chromium extension ID (32 chars a-p)
  --python PATH               Python 3.11+ executable
  -h, --help                  Show this help

The host files are installed even when extension IDs are omitted. In that case,
Native Messaging registrations for those browsers are skipped until the IDs are known.
USAGE
}

while (($#)); do
  case "$1" in
    --chrome-source-id) CHROME_SOURCE_ID="${2:?Missing value}"; shift 2 ;;
    --firefox-destination-id) FIREFOX_DESTINATION_ID="${2:?Missing value}"; shift 2 ;;
    --chromium-browser) CHROMIUM_BROWSER="${2:?Missing value}"; shift 2 ;;
    --chromium-destination-id) CHROMIUM_DESTINATION_ID="${2:?Missing value}"; shift 2 ;;
    --python) PYTHON_BIN="${2:?Missing value}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

validate_chromium_id() {
  local id="$1" label="$2"
  if [[ -n "$id" && ! "$id" =~ ^[a-p]{32}$ ]]; then
    echo "$label must be a 32-character Chromium extension ID (letters a-p)." >&2
    exit 2
  fi
}
validate_chromium_id "$CHROME_SOURCE_ID" 'Chrome source extension ID'
validate_chromium_id "$CHROMIUM_DESTINATION_ID" 'Chromium destination extension ID'
if [[ -n "$FIREFOX_DESTINATION_ID" && ! "$FIREFOX_DESTINATION_ID" =~ ^[A-Za-z0-9._@+-]{1,256}$ ]]; then
  echo 'Firefox extension ID contains unsupported characters.' >&2
  exit 2
fi
if [[ ! "$CHROMIUM_BROWSER" =~ ^(edge|brave|chromium)$ ]]; then
  echo 'Chromium browser must be edge, brave, or chromium.' >&2
  exit 2
fi

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "$SCRIPT_DIR/../.." && pwd)"
if [[ -z "$PYTHON_BIN" ]]; then PYTHON_BIN="$(command -v python3 || true)"; fi
if [[ -z "$PYTHON_BIN" || ! -x "$PYTHON_BIN" ]]; then
  echo 'Python 3.11 or newer is required. Pass --python PATH.' >&2
  exit 1
fi
"$PYTHON_BIN" -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 11) else 1)' || {
  echo 'Python 3.11 or newer is required.' >&2; exit 1;
}

DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
CONFIG_HOME="${XDG_CONFIG_HOME:-$HOME/.config}"
APP_DIR="$DATA_HOME/bookmarkssync"
HOST_SCRIPT="$APP_DIR/native_host.py"
BIN_DIR="$APP_DIR/bin"
mkdir -p "$APP_DIR/src/bookmarkssync" "$BIN_DIR"
install -m 0644 "$REPO_ROOT"/src/bookmarkssync/*.py "$APP_DIR/src/bookmarkssync/"
install -m 0755 "$REPO_ROOT/native_host.py" "$HOST_SCRIPT"
chmod 0700 "$APP_DIR"

write_launcher() {
  local launcher_name="$1" role="$2" browser="$3"
  local launcher_path="$BIN_DIR/$launcher_name"
  "$PYTHON_BIN" - "$launcher_path" "$PYTHON_BIN" "$HOST_SCRIPT" "$role" "$browser" <<'PY'
from pathlib import Path
import shlex
import sys

output, python_path, host_script, role, browser = sys.argv[1:]
command = " ".join(map(shlex.quote, [
    python_path, host_script, "--role", role, "--browser", browser
]))
Path(output).write_text("#!/bin/sh\nexec " + command + ' "$@"\n', encoding="utf-8")
PY
  chmod 0755 "$launcher_path"
  printf '%s' "$launcher_path"
}

write_manifest() {
  local name="$1" permission_type="$2" extension_id="$3" output="$4" launcher_path="$5"
  "$PYTHON_BIN" - "$name" "$permission_type" "$extension_id" "$output" "$launcher_path" <<'PY'
import json, sys
name, permission_type, extension_id, output, launcher_path = sys.argv[1:]
manifest = {
    "name": name,
    "description": "BookmarksSync local bookmark snapshot bridge",
    "path": launcher_path,
    "type": "stdio",
}
if permission_type == "chromium":
    manifest["allowed_origins"] = [f"chrome-extension://{extension_id}/"]
else:
    manifest["allowed_extensions"] = [extension_id]
with open(output, "w", encoding="utf-8") as handle:
    json.dump(manifest, handle, ensure_ascii=False, indent=2)
    handle.write("\n")
PY
  chmod 0644 "$output"
}

register_chromium() {
  local config_dir="$1" name="$2" role="$3" extension_id="$4"
  local target="$config_dir/NativeMessagingHosts/$name.json"
  local launcher_name="chromium-destination" browser="chromium"
  if [[ "$role" == "source" ]]; then
    launcher_name="chrome-source"
    browser="chrome"
  fi
  mkdir -p "$(dirname -- "$target")"
  local launcher_path
  launcher_path="$(write_launcher "$launcher_name" "$role" "$browser")"
  write_manifest "$name" chromium "$extension_id" "$target" "$launcher_path"
  echo "Registered $name in $config_dir"
}
register_firefox() {
  local name="$1" extension_id="$2"
  local target="$HOME/.mozilla/native-messaging-hosts/$name.json"
  mkdir -p "$(dirname -- "$target")"
  local launcher_path
  launcher_path="$(write_launcher firefox-destination destination firefox)"
  write_manifest "$name" firefox "$extension_id" "$target" "$launcher_path"
  echo "Registered $name for Firefox"
}

if [[ -n "$CHROME_SOURCE_ID" ]]; then
  register_chromium "$CONFIG_HOME/google-chrome" 'io.github.eiwosq.bookmarkssync.source' source "$CHROME_SOURCE_ID"
else
  echo 'Skipped Chrome registration: pass --chrome-source-id after installing the source extension.'
fi
if [[ -n "$CHROMIUM_DESTINATION_ID" ]]; then
  case "$CHROMIUM_BROWSER" in
    edge) chromium_config="$CONFIG_HOME/microsoft-edge" ;;
    brave) chromium_config="$CONFIG_HOME/BraveSoftware/Brave-Browser" ;;
    chromium) chromium_config="$CONFIG_HOME/chromium" ;;
  esac
  register_chromium "$chromium_config" 'io.github.eiwosq.bookmarkssync.destination.chromium' destination "$CHROMIUM_DESTINATION_ID"
else
  echo 'Skipped Chromium destination registration: pass --chromium-destination-id after installing the extension.'
fi
if [[ -n "$FIREFOX_DESTINATION_ID" ]]; then
  register_firefox 'io.github.eiwosq.bookmarkssync.destination.firefox' "$FIREFOX_DESTINATION_ID"
fi

echo "BookmarksSync Native Messaging host installed in: $APP_DIR"
echo "Bookmark snapshot data will be stored under: ${XDG_STATE_HOME:-$HOME/.local/state}/bookmarkssync"
echo 'Restart affected browsers after installing or changing Native Messaging registrations.'

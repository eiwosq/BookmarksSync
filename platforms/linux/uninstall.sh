#!/usr/bin/env bash
set -euo pipefail

REMOVE_DATA=0
for arg in "$@"; do
  case "$arg" in
    --remove-data) REMOVE_DATA=1 ;;
    -h|--help)
      echo 'Usage: uninstall.sh [--remove-data]'
      echo 'By default, saved tab data is preserved.'
      exit 0
      ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done

DATA_HOME="\${XDG_DATA_HOME:-$HOME/.local/share}"
STATE_HOME="\${XDG_STATE_HOME:-$HOME/.local/state}"
CONFIG_HOME="\${XDG_CONFIG_HOME:-$HOME/.config}"
APP_DIR="$DATA_HOME/bookmarkssync"
NAMES=(
  io.github.eiwosq.bookmarkssync.source
  io.github.eiwosq.bookmarkssync.destination.chromium
  io.github.eiwosq.bookmarkssync.destination.firefox
)
DIRS=(
  "$CONFIG_HOME/google-chrome/NativeMessagingHosts"
  "$CONFIG_HOME/microsoft-edge/NativeMessagingHosts"
  "$HOME/.mozilla/native-messaging-hosts"
  "$CONFIG_HOME/chromium/NativeMessagingHosts"
  "$CONFIG_HOME/BraveSoftware/Brave-Browser/NativeMessagingHosts"
)
for directory in "\${DIRS[@]}"; do
  for name in "\${NAMES[@]}"; do
    rm -f -- "$directory/$name.json"
  done
done
rm -rf -- "$APP_DIR"
if (( REMOVE_DATA )); then
  rm -rf -- "$STATE_HOME/bookmarkssync"
else
  echo "Saved tab data was preserved at: $STATE_HOME/bookmarkssync (use --remove-data to delete it)."
fi
echo 'BookmarksSync Native Messaging host has been uninstalled.'

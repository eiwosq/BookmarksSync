# Linux

Linux support uses the same Python Native Messaging host as Windows, with a platform-specific per-user installer and uninstaller.

- install.sh stages the Python host and executable role-specific shell launchers.
- Native Messaging manifests are registered in the current user's Chrome, Firefox, and selected Chromium configuration directories.
- No root privileges are required.
- uninstall.sh preserves the saved snapshot unless --remove-data is specified.

See docs/linux-install.md for setup and verification instructions.

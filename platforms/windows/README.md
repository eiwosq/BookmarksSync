# Windows

Windows is the first implementation target and has a complete per-user PowerShell installer and uninstaller.

- install.ps1 stages the Python host and three role-specific .bat launchers.
- Native Messaging manifests are registered under the current user's Chrome, Firefox, and selected Chromium registry keys.
- No administrator privileges are required.
- uninstall.ps1 removes only BookmarksSync registrations/program files and preserves the saved snapshot unless -RemoveData is specified.

See docs/windows-install.md for setup and verification instructions.

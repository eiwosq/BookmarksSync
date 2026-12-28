# Windows

Windows is the first implementation target.

Planned installer responsibilities:

- Create an application data directory under the current user's local application data.
- Install or provision the native host runtime.
- Generate the Native Messaging manifest with the absolute host executable path.
- Register the manifest for supported Chrome, Chromium, and Firefox installations.
- Provide an uninstall script that removes only BookmarksSync-owned files and registry entries.

No installer is implemented yet.

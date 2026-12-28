# Security and privacy

BookmarksSync is local-first and does not contact a remote server. The native host communicates only over the browser-provided Native Messaging standard input/output pipes.

## Data handled

The snapshot contains bookmark titles, URLs, and nested folder structure from Chrome's built-in Bookmarks Bar. URLs can contain sensitive information in query parameters or path segments. Snapshot files are user data and must not be committed to the repository or shared unintentionally.

Cookies, passwords, browsing history, page contents, session storage, open tabs, and window data are not collected.

## Trust boundaries

- Only explicitly listed extension IDs may launch a Native Messaging host.
- Chrome's source host accepts writes only.
- Destination hosts accept reads only.
- Host role and browser kind are fixed in each platform launcher, not selected by a request field.
- Browser-supplied Native Messaging invocation arguments are parsed and validated separately from application arguments.
- Incoming messages and bookmark trees are size- and schema-limited.
- Accepted URL schemes are http, https, ftp, file, mailto, and tel.
- JavaScript, data, extension, browser-internal, and credential-bearing URLs are rejected.
- Logs are written to standard error; protocol data is written only to standard output.

## Destination mutation safeguards

The destination extension modifies only the children of the built-in Bookmarks Bar. Other Bookmarks, mobile bookmarks, and managed roots are not targeted.

Before mutation, it saves the target bar tree in extension-local storage. It attempts rollback if a bookmark operation fails and retains a recovery backup if rollback fails. Manual synchronization requires confirmation. Automatic startup synchronization is opt-in and disabled by default.

The browser bookmark API does not provide a transaction spanning multiple create/remove operations. A sudden process or system failure during a replacement can still require recovery; the extension restores a persisted pending backup when it next runs.

## Local storage

The source snapshot is stored in the current user's application-state directory. On Linux, the application directory is restricted to the current user (mode 0700) and the snapshot file to the current user (mode 0600). Windows uses the current user's Local AppData directory and inherited user ACLs.

## Operational notes

Do not register untrusted extension IDs. Do not expose the native host through a local TCP/HTTP server. Do not add remote telemetry or cloud upload without an explicit product decision and user consent.

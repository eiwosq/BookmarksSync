# Security and privacy

BookmarksSync is local-first and does not contact a remote server. The native host communicates only over the browser-provided Native Messaging standard input/output pipes.

## Data handled

The snapshot contains open-tab URLs, titles, window order, tab order, pinned state, active state, and timestamps. URLs may contain sensitive information in query parameters or path segments. Snapshot files are therefore user data and must not be committed to the repository or shared unintentionally.

Cookies, passwords, browser history, page contents, and session storage are not collected.

## Trust boundaries

- Only explicitly listed extension IDs may launch a Native Messaging host.
- Chrome's source host accepts writes only.
- Destination hosts accept reads only.
- Host role and browser kind are fixed in each platform launcher referenced by the Native Messaging manifest, not selected by a request field.
- Browser-supplied Native Messaging invocation arguments are parsed and validated separately from application arguments.
- Incoming messages are size-limited and schema-validated.
- Only http, https, and file URLs are accepted.
- Logs are written to standard error; protocol data is written only to standard output.

## Local storage

The snapshot is stored in the current user's application-state directory. On Linux, the application directory is restricted to the current user (mode 0700) and the snapshot file to the current user (mode 0600). Windows uses the current user's Local AppData directory and its inherited user ACLs.

## Operational notes

Do not register untrusted extension IDs. Do not expose the native host through a local TCP/HTTP server. Do not add remote telemetry or cloud upload without an explicit product decision and user consent.

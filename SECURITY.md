# Security Policy

## Reporting a Vulnerability

If you discover a security issue (such as path traversal in `NotesStore`, SSRF in reference HTML fetching, or unsafe CSP rules), please report it privately via GitHub Security Advisories (`https://github.com/joeseesun/qiaomu-ui-learn-agy/security/advisories/new`) or contact `@vista8` rather than posting exploit details publicly before a fix is available.

## Security Boundaries

- Study notes (`NotesStore`) are strictly confined to `${PLUGIN_DATA}/notes` without following symlinks.
- Reference HTML downloads (`fetchReference`) only allow explicit Kombai inspiration HTML paths with a 15-second timeout and 2 MB cap.
- The MCP App iframe runs under an isolated origin with explicit `_meta.ui.csp` allowlists.

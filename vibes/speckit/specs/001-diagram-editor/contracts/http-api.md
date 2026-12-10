# Contract: HTTP API

Server listens on `127.0.0.1:<PORT>` only. Stateless apart from the files in the diagrams folder.
`<name>` must match `^[A-Za-z0-9][A-Za-z0-9 _.-]*$` (no slashes); else `400`. Errors are `{ "error": "<message>" }`.

| Method + path | Body | Success | Failures |
|---|---|---|---|
| `GET /` | | `web/index.html` | |
| `GET /web/<path>` | | static file; `.ts` is served type-stripped as `text/javascript` | `404` |
| `GET /api/info` | | `{ "app": "diagrammer", "folder": "<abs path>", "open": "<name>" \| null }` (`open` = the file the tool was started on) | |
| `GET /api/diagrams` | | `[{ "name": "<name>", "mtime": <ms> }]`, newest first | |
| `GET /api/diagrams/<name>` | | the file's text, unparsed (the page validates it) | `404` |
| `PUT /api/diagrams/<name>` | save-file JSON text | `{ "ok": true }`; writes `<folder>/<name>.json` via temp file + rename | `400` body is not JSON |
| `POST /api/export/<name>.svg\|png` | SVG text or PNG bytes | `{ "path": "<abs path>" }`; writes `<folder>/exports/<name>.<ext>` | `400` |
| `POST /api/open` | `{ "path": "<path>" }` (relative = from the diagrams folder) | `{ "ok": true }` only after the opener exited 0 | `404` file missing; `502` opener failed or timed out (5 s) |

The page asks before replacing an existing name (it has the list); the server does not.

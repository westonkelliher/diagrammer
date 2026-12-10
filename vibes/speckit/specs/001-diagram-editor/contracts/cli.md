# Contract: command line

## `start.sh <folder | file.json>`

| Argument | Result |
|---|---|
| none | colorized usage: `usage: start.sh <folder | file.json>   ("-" = default: ./diagrams/)`, exit 1 |
| `-` | folder = `./diagrams` inside this project (created if missing) |
| a folder | that folder's diagrams are offered |
| `x.json` | folder = its directory; the page opens `x` (`/?open=x`) |

Steps, in order:

1. Kill the earlier instance: the pid in `.run/<port>.pid`, only if its command line is this project's `server.ts`. If the port is still in use, print who holds it and exit 1. Nothing else is ever killed.
2. Start `node server.ts` in the background, write the pid file.
3. Poll `GET /api/info` until `app` is `diagrammer` (give up after 10 s).
4. Unless `NO_BROWSER=1`: `google-chrome --app=http://localhost:<port>[/?open=<name>]`.

| Env | Default | Meaning |
|---|---|---|
| `PORT` | `3140` | server port |
| `NO_BROWSER` | unset | `1` = do not open a window |
| `DIAGRAMMER_OPENER` | `./opener.sh` | executable that opens a file in the editor |

## Opener

Called as `<opener> <absolute file path>`. It must exit 0 only when the file is open in the editor, non-zero otherwise.
`opener.sh` runs `gnome-terminal -- bash -c "tmux new-session 'emacs -nw <file>'"` and exits 0 once that emacs process exists (waits up to 3 s).

## `test.sh`

1. `tsc --noEmit`.
2. `node --test tests/unit/`.
3. Start the server on `PORT=3141` with a fresh folder under `.tmp/`, `DIAGRAMMER_OPENER=tests/e2e/stub-opener.sh`, `NO_BROWSER=1`, `TMPDIR=.tmp/`.
4. `node --test tests/e2e/` (headless Chrome, `channel: "chrome"`); screenshots go to `.tmp/shots/`.
5. Stop the server it started (that pid only). Exit non-zero on any failure.

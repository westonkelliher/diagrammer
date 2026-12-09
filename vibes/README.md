---
created: 2026-12-09
last_edited: 2026-12-09
author: claude
note: not reviewed by weston. diagrammer v2, the simple core: built and tested, waiting for his approval before the next increments
---
# diagrammer v2

The diagramming tool again, in the grim style: `backend/` is a command engine of 10 modules that holds the document, the selection, undo / redo, the tool and the file; `app/` is a plain node server that calls it in-process (`server.ts`) and a plain TypeScript page (`app/web/`) that holds only the gesture in progress and sends one event when it ends. v1 is `prototype/` (port 3121; the repo's `start.sh` still points at it).

- run: `vibes/app/start.sh` (port 3122, a Chrome app window; `--stop` stops it; `NO_BROWSER=1`, `PORT`, `DIAGRAMS_DIR`). Unsaved work lives in the server: save before a restart
- in the core: the five tools, select / move / resize / delete, text editing, colors in hand, snapshots, undo / redo (`C-z`, `C-S-z`), new / open / save; `?` lists the keys. v1's edit pane, labels, copy / paste, palette and snapshot editing come with +1
- test: `vibes/app/test.sh` (types, server routes, start.sh, the page in headless chrome); the backend: `cd vibes/backend && ceb --lint . && ceb --test .`
- a session's calls: `app/logs/<time>.ces`, replayed with `cd vibes/backend && ceb --test . --script <log>`
- design: `DESIGN_CALLS.md` (one line per decision), `design/index.html` (the picture), `backend/specs/` (the core), `backend/full/specs/` (everything)

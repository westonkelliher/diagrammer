---
created: 2026-12-09
last_edited: 2026-12-09
author: claude
note: not reviewed by weston. diagrammer v2: the core (approved) and +2, box-to-box lines (built and tested, waiting for his approval)
---
# diagrammer v2

The diagramming tool again, in the grim style: `backend/` is a command engine of 11 modules that holds the document, the selection, undo / redo, the tool and the file; `app/` is a plain node server that calls it in-process (`server.ts`) and a plain TypeScript page (`app/web/`) that holds only the gesture in progress and sends one event when it ends. v1 is `prototype/` (port 3121; the repo's `start.sh` still points at it).

- run: `vibes/app/start.sh` (port 3122, a Chrome app window; `--stop` stops it; `NO_BROWSER=1`, `PORT`, `DIAGRAMS_DIR`). Unsaved work lives in the server: save before a restart
- in the core: the five tools, select / move / resize / delete, text editing, colors in hand, snapshots, undo / redo (`C-z`, `C-S-z`), new / open / save; `?` lists the keys. v1's edit pane, labels, copy / paste, palette and snapshot editing were +1, which is dropped
- +2, box-to-box lines (module `Links`): an arrow's end let go on a box (or within 12px of it) is on that box and follows it when the box is moved or resized, one undo for both; the file's lines carry `from_box` / `to_box`. On the page: the box an end would land on is outlined, the handle of an end that is on a box is filled
- test: `vibes/app/test.sh` (types, server routes, start.sh, the page in headless chrome); the backend: `cd vibes/backend && ceb --lint . && ceb --test .`
- a session's calls: `app/logs/<time>.ces`, replayed with `cd vibes/backend && ceb --test . --script <log>`
- design: `DESIGN_CALLS.md` (one line per decision), `design/index.html` (the picture), `backend/specs/` (what is built: core + 2), `backend/full/specs/` (everything)

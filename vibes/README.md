---
created: 2026-12-09
last_edited: 2026-12-09
author: claude
note: not reviewed by weston. diagrammer v2: the core (approved), +2 box-to-box lines, +3 pictures, files and the new arrow head, and the follow-up of five asks (all three built and tested, waiting for his approval)
---
# diagrammer v2

The diagramming tool again, in the grim style: `backend/` is a command engine of 11 modules that holds the document, the selection, undo / redo, the tool and the file; `app/` is a plain node server that calls it in-process (`server.ts`) and a plain TypeScript page (`app/web/`) that holds only the gesture in progress and sends one event when it ends. v1 is `prototype/` (port 3121; the repo's `start.sh` still points at it).

- run: `vibes/app/start.sh` (port 3122, a Chrome app window; `--stop` stops it; `NO_BROWSER=1`, `PORT`, `DIAGRAMS_DIR`). Unsaved work lives in the server: save before a restart
- in the core: the five tools, select / move / resize / delete, text editing, colors in hand, snapshots, undo / redo (`C-z`, `C-S-z`), new / open / save; `?` lists the keys. v1's edit pane, labels, copy / paste, palette and snapshot editing were +1, which is dropped
- +2, box-to-box lines (module `Links`): an arrow's end let go within 24px of a box's border, inside or outside, is on the box whose border is nearest (an end deep inside a frame is free; it was: anywhere in the box, or 12px round it) and follows it when the box is moved or resized, one undo for both; the file's lines carry `from_box` / `to_box`. On the page: the box an end would land on is outlined, the handle of an end that is on a box is filled
- +3: `PNG` / `SVG` beside Save (`C-e`, `C-S-e`) write the snapshot shown, the whole 1600 x 900 page on the theme's paper, to `<diagrams>/exports/<diagram>.<snapshot>.<format>` (the svg carries DM Sans; the png is that svg rastered by headless chrome). One line selected: `TAB` or a double click sets its label, `f` the file it points at (the label is underlined then), `o` or a shift click on the label opens the file in emacs in a new terminal. Shift held with one line selected: only its two ends have handles, and dragging one turns and scales the whole line about the other (the status bar says so). The arrow head is an open chevron with an edge under it; a new diagram has ten colors (keys `1`..`9`, `0`); a file keeps its own. env: `DIAGRAMMER_CHROME` (the chrome that rasters; `google-chrome`), `DIAGRAMMER_OPENER` (a program run with the file's path in place of the terminal)
- the follow-up: one line selected: its boxes are outlined and tagged `from` / `to`, and `S` (Shift+S) makes it straight. The status bar's key hint is first, beside the context chip: `g` move, `x` delete, then a text's or a line's own keys. The palette is edited: the `+` tile or `C` (Shift+C) adds a color, a double click on a swatch or `M-c` opens its dialog (hex text, the browser's color well, an alpha slider, Remove); one undo step each, in the file; keys reach the first ten swatches, the rail shows a scrollbar when there are more than fit
- test: `vibes/app/test.sh` (types, server routes, start.sh, the page in headless chrome; chrome for a png and the terminal are stubs, `app/e2e/stubs/`); the backend: `cd vibes/backend && ceb --lint . && ceb --test .`
- a session's calls: `app/logs/<time>.ces`, replayed with `cd vibes/backend && ceb --test . --script <log>`
- design: `DESIGN_CALLS.md` (one line per decision), `design/index.html` (the picture), `backend/specs/` (what is built: core + 2 + 3), `backend/full/specs/` (everything)

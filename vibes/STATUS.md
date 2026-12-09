---
created: 2026-12-09
last_edited: 2026-12-09
author: claude
note: not reviewed by weston. handoff for a fresh coordinator session
---
# diagrammer v2 status
- **v1**: `vibes/prototype/`, port 3121. Root `./start.sh` still points at it until cutover. Never stop 3121.
- **v2 core: approved by weston 09-Dec.** Backend CE `vibes/backend/` (`ceb --lint .` and `ceb --test .` from `backend/`). App `vibes/app/` (port 3122; `app/start.sh`, `app/test.sh`).
- **Reduce modules (core 17 → 10): done, awaiting weston's approval.** Specs, tests, `design/`, `modules/` and `app/` agree: lint silent, `ceb --test .` 44/44, `app/test.sh` all passed (e2e 152/152); 3122 runs the new build. A refactor: `Gui` events and the vsj are unchanged. Notes: `TODO_reduce_modules.md`.
- **Design**: `design/index.html`, `DESIGN_CALLS.md` (weston's decisions at the top). `backend/full/specs/` is the source of truth; the core specs are cut from it by `backend/tools/cut_core.py`; tests come from `backend/tools/gen_tests.py`.
- **Next, in order**, stopping for weston's approval after each:
  1. `TODO_reduce_modules.md` (core 17 → 10): done, awaiting approval
  2. +1 v1 parity (edit pane, labels, kickback, nudge, copy/paste, palette editing, snapshot rename/delete, recovery file)
  3. +2 box-to-box lines (arrows follow their boxes)
  4. +3 image export, lines pointing at files
  5. +4 `Llm` surface on `ce`; then cutover of the root `start.sh`
- **Process**: coordinator session (`-cr`). A fresh designer changes specs and writes tests; a separate fresh implementor writes modules and app code. Read `~/dev/grim` README.md, GUIDE.md (rule #1 softened 09-Dec: do not over-split), MODULES.md first.
- **State split** (weston): backend holds all discrete state incl. undo and selection; the page's one guiState holds only gestures in progress.
- **Cautions**: tests must never write to `<repo>/diagrams` (`egstagram.json` is real v1 data; saving converts it one way). Committed and pushed through 9c92c02; `diagrams/`, root `README.md` and `initial_brainstorm.txt` are weston's to commit.

---
created: 2026-12-09
last_edited: 2026-12-09
author: claude
note: not reviewed by weston. handoff for a fresh coordinator session
---
# diagrammer v2 status
- **v1**: `vibes/prototype/`, port 3121. Root `./start.sh` still points at it until cutover. Never stop 3121.
- **v2 core: approved by weston 09-Dec.** Backend CE `vibes/backend/` (`ceb --lint .` and `ceb --test .` from `backend/`). App `vibes/app/` (port 3122; `app/start.sh`, `app/test.sh`).
- **Reduce modules (core 17 → 10): approved by weston 09-Dec**, committed (`9ffdf99`). Notes: `TODO_reduce_modules.md`.
- **+1 (v1 parity) is dropped** (weston 09-Dec: "we don't need v1 parity"). It stays in `backend/full/specs`, marked `+inc1`, and is never cut in. With it went the recovery file, and the only way to set a line's label or file (`set_label`, `set_prop`), which +3 and +4 used.
- **+2 box-to-box lines: implemented 09-Dec, awaiting weston's approval.** 11 modules (new: `Links`, stateless, under `Doc`). Lint silent, `ceb --test .` 54/54, `npm run check` clean in `backend/` and `app/`, `app/test.sh` passes (routes 55, start.sh 19, e2e 177: 25 new for links), the old `app/logs/*.ces` replay. 3122 runs this build. Notes: `TODO_plus2_links.md`.
- **Design**: `design/index.html`, `DESIGN_CALLS.md` (weston's decisions at the top). `backend/full/specs/` is the source of truth; `backend/specs/` (what is built) is cut from it: `python3 tools/cut_core.py full/specs specs --with 2`; tests come from `backend/tools/gen_tests.py`, checked by `tools/check_tests.mts`.
- **Next, in order**, stopping for weston's approval after each:
  1. +2 box-to-box lines (arrows follow their boxes): built, to be approved (`TODO_plus2_links.md`, its "for weston")
  2. +3 image export, lines pointing at files (needs its own way to set a line's label and file)
  3. +4 `Llm` surface on `ce` (its `set` and `load_element` were over +1's protos); then cutover of the root `start.sh`
- **Process**: coordinator session (`-cr`). A fresh designer changes specs and writes tests; a separate fresh implementor writes modules and app code. Read `~/dev/grim` README.md, GUIDE.md (rule #1 softened 09-Dec: do not over-split), MODULES.md first.
- **State split** (weston): backend holds all discrete state incl. undo and selection; the page's one guiState holds only gestures in progress.
- **Cautions**: tests must never write to `<repo>/diagrams` (`egstagram.json` is real v1 data; saving converts it one way). Committed and pushed: +2 (specs, tests, design, modules, page) in the commit after 7695e3d; `diagrams/`, root `README.md` and `initial_brainstorm.txt` are weston's to commit.

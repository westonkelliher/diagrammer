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
- **+3 export, lines pointing at files, and weston's asks of 09-Dec (chevron arrow head, edge under the head, Shift whole-line drag with its hint, ten starting colors, coordinates to 0.1): implemented 09-Dec, awaiting weston's approval.** Still 11 modules. Lint silent, `ceb --test .` 67/67, `npm run check` clean in `backend/` and `app/`, `app/test.sh` passes (routes 75, start.sh 19, e2e 242: 65 new), the seven old `app/logs/*.ces` replay. Checked by eye on a scratch instance (heads at widths 2 / 6 / 12, a real png and svg). **3122 still runs the +2 build**: it held unsaved work (`quicktest`), so it was not restarted; `app/web/dist/app.js` is left as the +2 bundle to match it until `app/start.sh` is run. Notes: `TODO_plus3_export.md`.
  - differs from the handoff: the png's chrome window is 256px higher than the page and the screenshot is cut to 1600 x 900 in `external.ts` (headless chrome draws in less than its window: at `--window-size=1600,900` the bottom 87 rows came out blank). Five new events, not six. The line's keys (`TAB`, `f`, `o`) are a key context of their own, `line`, under `canvas`.
- **Design**: `design/index.html`, `DESIGN_CALLS.md` (weston's decisions at the top). `backend/full/specs/` is the source of truth; `backend/specs/` (what is built) is cut from it: `python3 tools/cut_core.py full/specs specs --with 2,3`; tests come from `backend/tools/gen_tests.py`, checked by `tools/check_tests.mts`.
- **Next, in order**, stopping for weston's approval after each:
  1. +2 box-to-box lines (arrows follow their boxes): built, to be approved (`TODO_plus2_links.md`, its "for weston")
  2. +3: built, to be approved (`TODO_plus3_export.md`, its "for weston")
  3. +4 `Llm` surface on `ce` (`set` is over +3's `set_prop`; `load_element` needs `Doc.put_copies`, marked +4; external.ts is not connected in a ce instance); then cutover of the root `start.sh`
- **Process**: coordinator session (`-cr`). A fresh designer changes specs and writes tests; a separate fresh implementor writes modules and app code. Read `~/dev/grim` README.md, GUIDE.md (rule #1 softened 09-Dec: do not over-split), MODULES.md first.
- **State split** (weston): backend holds all discrete state incl. undo and selection; the page's one guiState holds only gestures in progress.
- **Cautions**: tests must never write to `<repo>/diagrams` (`egstagram.json` is real v1 data; saving converts it one way), and never start the real opener (a terminal with emacs): `DIAGRAMMER_OPENER` / `DIAGRAMMER_CHROME` name the stubs. An export of the real app writes `<repo>/diagrams/exports/`. Committed and pushed through afcf46c (+2: specs, tests, design, modules, page); +3's specs, tests and docs are not committed; `diagrams/`, root `README.md` and `initial_brainstorm.txt` are weston's to commit.

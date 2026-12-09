---
created: 2026-12-09
last_edited: 2026-12-09
author: claude
note: not reviewed by weston. the designer's handoff for increment +2 (box-to-box lines); +1 was dropped by weston the same day
note: 09-Dec the implementor's list is done (ticked below, with what was found)
---
# TODO: +2 lines know their boxes
A line carries `from_box` / `to_box`; an end on a box follows it. Rules: `backend/specs/links.ts`; one line each: `DESIGN_CALLS.md` (lines); picture: `design/index.html`.

## done on the spec side (designer, 09-Dec)
- [x] `backend/specs/` = core + 2, cut by `python3 tools/cut_core.py full/specs specs --with 2` (it refuses `--with 1`). +1 stays in `full/specs`, marked dropped; its "since +inc1" sentences moved out of the descriptions onto marked lines.
- [x] New: module `Links` (stateless: `box_at`, `linked`, `followed`), `Doc.link_free_ends`, `Line.from_box` / `to_box`. Changed in words only: `Doc` `add_box` `add_line` `move` `resize_box` `set_line_point` `remove` `new_snapshot` `set_state`, `Diagram.load_diagram`, `Format`. **No new Gui event, no change of the vsj's shape.**
- [x] File format: still version 2, two more keys on a line. Old files (v1, core) open unchanged: `fixtures/two_snapshots.json` is kept byte for byte as the core wrote it.
- [x] Tests: 44 → 54 scripts, 2060 → 2349 calls, 668 → 845 asserts; `check_tests.mts` 0 problems. 33 old scripts are untouched; 11 changed only where the spec did (a line argument is a whole line; 4 expectations where a line was on a box: `doc_elements`, `diagram_steps`, `diagram_load`, `diagram_load_v1`).
- [x] Checked against a throwaway model of the spec (not in the repo, not for the implementor): 54/54, and the tests fail 30 of 30 wrong variants of it.

## for the implementor (done 09-Dec: no spec, test or fixture changed, none looked wrong)
- [x] `modules/_links.ts`: the three ylds of `specs/links.ts`; no state, no module imports.
- [x] `checks.ts`, `_shapes.ts`: a whole line has `from_box`, `to_box` (an id or null), after `label_off`; `set_state` refuses one that names no box of its own snapshot.
- [x] `_doc.ts`: child `Links`; the +2 `.details` of each verb in `specs/doc.ts`; `link_free_ends` (a mut).
- [x] `_format.ts`: missing → null; v1's dropped; what names no box of the line's snapshot → null. It no longer drops the two keys.
- [x] `_diagram.ts`: `load_diagram` calls `Doc.link_free_ends` after `set_state`, before the history starts.
- [x] Page (`app/web`): bundle `Links` (`src/backend.ts`, `build.sh`'s comment). While a box is dragged, grabbed or resized, the lines on it are drawn following (`Links.followed`, as `Doc.move` / `resize_box` compose it). While an end is being placed (line tool, p0 / p3 handle) the box `Links.box_at` gives is outlined. The handle of an end that is on a box is filled. Colors from `theme.css`.
- [x] e2e cases for the three; `README.md` (10 → 11 modules); `STATUS.md`.
- Page calls that are the implementor's: a line being drawn outlines the box under each of its ends (start and mouse); the outline and the filled handle are one new theme color (`--link`, green; `--linkFill`); the box under the mouse is not outlined before the press.
- Seen in use: a resize leaves long fractions on the ends that followed in proportion (163.33333333333331), as the spec's formula gives them; a text inside a box does not move with the box (texts are not on boxes); `diagrams/quicktest.json` has an arrow ending 15px outside a box, so it stays free (the reach is 12px).
- Done when: `ceb --lint .` silent (2 findings now), `ceb --test .` 54/54 (38 now: the 10 new scripts and `diagram_load`, `diagram_load_v1`, `diagram_steps`, `doc_elements`, `doc_state`, `format_encode` fail), `npm run check`, `app/test.sh`, every `app/logs/*.ces` still replays, a headless screenshot of a dragged box. Copies of `diagrams/*.json` open with their arrows on their boxes (never write to `<repo>/diagrams`).

## for weston
- Which box an end is on: the topmost (v1's rule, kept) or the smallest under it? Topmost puts every arrow inside a frame drawn after its boxes on the frame.
- A box dropped over a free end takes it (so the file never says "free" under a box). Wanted?
- +1 took the recovery file with it, and the only way to give a line a label or a file: +3 ("lines pointing at files") and +4 (`Llm.set`, `load_element`) need their own.

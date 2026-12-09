---
created: 2026-12-09
last_edited: 2026-12-09
author: claude
note: not reviewed by weston. the designer's handoff for increment +3 (image export, lines pointing at files) and what weston asked for the same day (arrow head, Shift whole-line drag, more colors) plus two fixes carried over from +2
---
# TODO: +3 export, lines that point at files, and five asks
Rules: `backend/specs/` (cut `--with 2,3`); one line each: `DESIGN_CALLS.md` (+3); picture: `design/index.html`.

## done on the spec side (designer, 09-Dec)
- [x] `backend/specs/` = core + 2 + 3: `python3 tools/cut_core.py full/specs specs --with 2,3`. No new module.
- [x] **From the dropped +1, only** `Doc.set_prop` / `prop_fits` (+ `PropName`, `PropValue`), `Diagram.set_prop`, exposed `prop_fits`. No edit pane, no `Field`, no `Gui.set_prop`, no label dragging. `Doc.put_copies` is re-marked +4 (`Llm.load_element`). What each +4 verb sits on: the note at the top of `full/specs/llm.ts`.
- [x] New protos: `Shapes.swung`; `Render.document_svg`; `Doc.set_prop`, `prop_fits`, `swing_line`; `Diagram.set_prop`, `swing_line`, `export_svg`; Gui events `swing_line`, `export`, `set_label`, `set_file`, `open_pointed_file`, ylds `export_path`, `pointed_file`, receivers `exported`, `pointed_file_opened`. Sends: `export_picture`, `open_file`.
- [x] Changed: `Line.file`; `LineGeom` (`head` is a chevron; new `shaft`, `dash`, `dash_offset`, `kickback_head`, `edge`, `label_text`; the kickback sits `width` further back); `Shapes.bbox` of a line takes its head in; `straight`, `moved`, `with_point`, `Links.followed` round to 0.1; `Doc`'s starting palette is ten colors; vsj `_events`.
- [x] File format: still version 2; `file` after `to_box`. The old fixtures are byte for byte what they were (`empty_v2.json` keeps black and white: a file keeps its palette).
- [x] Tests: 54 → 67 scripts (13 new, `links_rounding` never shipped), 2349 → 2836 calls, 845 → 1164 asserts; `check_tests.mts` 0 problems. 29 old scripts untouched. 22 changed only by `"file": null` on whole lines and the ten colors of a new diagram; `shapes_line_geom` rewritten, `render` and `shapes_touches` extended; `gui_draw`: `pick_color` index 2 is a color now (10 is refused).
- [x] Checked against a throwaway model of the spec (not in the repo, not for the implementor): 67/67, lint silent, and the tests fail 30 of 30 wrong variants of it.

## for the implementor
Backend (`ceb --gen .` for Diagram's forwarders):
- [x] `checks.ts`: a whole line has `file` (null, or a string that is not blank), last. A second palette constant: the ten of `specs/doc.ts` for a new Doc; `Format` keeps black and white for a file without a palette.
- [x] `_shapes.ts`: `line_geom` as `LineGeom` says (formulas are in the comments); `bbox`; `swung`; rounding in `straight`, `moved`, `with_point` (`Math.round(v * 10) / 10`).
- [x] `_links.ts`: `followed` rounds the end, then shifts and rounds its control point.
- [x] `_render.ts`: draw a line only from `line_geom` (description of `specs/render.ts`): edges first, stroke with `dash` / `dash_offset`, head and kickback head as open round-joined paths; no triangle is left. Label from `label_text`, underlined with a file; with targets the class `file` and a `<title>`. `document_svg` exactly as given. Hit target on the head too.
- [x] `_doc.ts`: `set_prop`, `prop_fits`, `swing_line`; `add_line` gives `file: null`. `_format.ts`: the `file` key. `_diagram.ts`: `set_prop` ("set <prop>"), `swing_line` ("swing line"), `export_svg`. `_vsj.ts`: events. `_gui.ts`: the nine protos.
- [x] `external.ts`: `export_picture({ path, svg, format, w, h })`: put `@font-face` rules (DM Sans 400 and 700 from `vibes/fonts/dm-sans/`, base64) at the start of the svg's one `<style>`; svg: write it; png: headless chrome on it (`--headless=new --screenshot --window-size=<w>,<h> --force-device-scale-factor=1 --hide-scrollbars`, `spawnSync`, binary from an env var, default `google-chrome`); answer `exported` inside the send. **Built differently:** `--window-size=<w>,<h + 256>`, and the screenshot is cut to its top `<w>` x `<h>` (a small png reader in `external.ts`): headless chrome 145 draws in 87 rows less than its window, so a window of the page's own height left a blank band at the bottom. Env vars: `DIAGRAMMER_CHROME`, `DIAGRAMMER_OPENER`. `open_file({ file, base })`: `~` and relative paths resolved, "no such file: <path>" when missing, else the opener (env var; default `gnome-terminal -- bash -c "tmux new-session 'emacs -nw <file>'"`, detached), answer `pointed_file_opened`.
- [x] `server.ts`: routes for the five events (`swing_line`, `export`, `set_label`, `set_file`, `open_pointed_file`; there is no sixth), the two receivers connected.

Page (`app/web`; colors only from `theme.css`, which another agent is editing: add, do not rewrite):
- [x] Header: PNG and SVG buttons beside Save, with key badges. Commands `export-png` (C-e), `export-svg` (C-S-e), `edit-label` (TAB on a line; TAB on a text stays edit-text), `edit-file` (`f`), `open-file` (`o`). `export` sends `paper`: the computed `--page`, which must be a Hex.
- [x] Dialog kinds `label` and `file`: one field, filled with what the line has, RET sends `set_label` / `set_file`. A double click on a line or its label opens the label dialog.
- [x] A shift click on a label with the class `file` sends `open_pointed_file` (before the shift-click toggle); a plain click selects as before. Pointer cursor over it.
- [x] Shift whole-line: guiState gets `shift: boolean` (keydown / keyup / window blur). One line selected and shift down: no `c1` / `c2` handles or guide lines. A drag of `p0` / `p3` with shift down previews `Shapes.swung(line as it was, end, round1 point)` then `Links.linked(afresh [end])`, outlines the landing box, and ends in `swing_line`; without shift at release it is `set_line_point` as now. Read shift on every move, as `square` is.
- [x] Hint: `#status-hint`, when exactly one line is selected, tool move, no grab / typing / dialog: `<span class="badge">Shift</span> whole line · TAB label · f file` (+ `· o open` with a file). Shift down: the badge gets `on` (a lit style from theme vars) and the text is "whole line: drag an end". Nothing for any other selection. The page shows no other hold-key hints today (keys are badges on buttons, the grab's keys are in this same hint, the rest is the `?` pane).
- [x] Palette: ten swatches are five rows of two in the rail (`.palette` grid): check it fits at the smallest window height, scroll the rail if not. Keys 1..9, 0 are bound already.
- [x] `app.css`: nothing uses `.halo-fill`; the head's edge is a `.halo` path.

Tests and checks:
- [x] e2e (scratch `DIAGRAMS_DIR`, stubbed opener and chrome where needed; nothing may open a terminal or write to `<repo>/diagrams`): export png and svg (file exists under `exports/`, png is 1600 x 900, svg has `@font-face` and `<text>`, toast); label and file dialogs; underline, `file` class, shift-click and `o` reach the stub; missing file toast; DOM: a line's head is a path of three points with a `.halo` path under it and no `<polygon>`; a dashed line's `stroke-dashoffset`; shift hides the two handles and restores them; shift-drag keeps the far end, changes both control points, one undo; shift-drop on a box fills the handle; shift-click still toggles selection, shift marquee adds, shift box is square; the hint appears only for one selected line and lights with shift; ten swatches, key 0 picks the tenth; a file saved with two colors opens with two.
- [x] **Verify by headless screenshot at 3 widths (2, 6, 12), straight and curved, on and off a box border**, plain and dashed, with a kickback (via a v1 file or `set_prop`): the tip touches the border, no stub of the shaft pokes out of the head, the edge reads over a crossed line. Also one exported png.
- [x] `README.md`, `STATUS.md`.
- Done when: `ceb --lint .` silent (18 findings now), `ceb --test .` 67/67 (33 now; failing: the 13 new scripts and `diagram_links`, `diagram_links_load`, `diagram_load`, `diagram_load_v1`, `diagram_start`, `diagram_steps`, `doc_elements`, `doc_links_attach`, `doc_links_follow`, `doc_links_snapshots`, `doc_palette`, `doc_state`, `format_encode`, `format_links`, `gui_draw`, `gui_files`, `gui_links`, `gui_start`, `render`, `shapes_line_geom`, `shapes_touches`), `npm run check`, `app/test.sh`, every `app/logs/*.ces` still replays.
- Not covered by a `.ces` (a script cannot read markup): that Render draws what `line_geom` gives. The e2e DOM cases and the screenshots are the check.
- Built 09-Dec: lint silent, 67/67, `npm run check` twice, `app/test.sh` (routes 75, start.sh 19, e2e 242), the seven old logs replay. Screenshots looked at, not kept in the repo. Also: the line's keys are a key context `line` under `canvas` (the status chip says `line`; `?` shows its column); the hint puts every key in a cap, not only Shift; a press that became a drag is no longer the first of a double click; stubs for the tests in `app/e2e/stubs/`.

## for weston
- **Label and file are set by keys and a one-field dialog** (TAB / double click, `f`), no buttons. Or: a small strip of buttons when a line is selected; or file only, the label always the file's name.
- **Export is the whole page**, the same frame for every snapshot. Or: cropped to what is drawn, plus a margin.
- **Export paper is what the canvas shows** (the theme's, now off-white). Or: always pure white; or transparent.
- **The Shift hint is in the status bar**, where the grab's keys are. Or: a chip floating by the selected line. Other hold-keys (shift = square box, shift-click = add) have no hint: the same treatment?
- **Old files keep their palette**; only a new diagram has the ten. Or: offer the new colors to an old file (a step, makes it dirty).
- Ten colors, not "roughly double" of two: one per color key. The picks: `#6b7280 #d93a2b #c8640a #18914a #2f7cf6 #7c4ddb #fde9a8 #cfe0fc`.
- A +3 file opened by the +2 build loses `file` when that build saves it.

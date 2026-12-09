---
created: 2026-12-09
last_edited: 2026-12-09
author: claude
note: not reviewed by weston. 09-Dec implemented (the implementor's ticks under the handoff). the designer's audit and handoff for +5: weston 09-Dec "fix v2 so that it meets the initial_brainstorm.txt requirements" ("following initial_brainstorm.txt is a requirement"), and his verbatim asks of the v1 sessions as requirements too (coordinator). Brainstorm read from the working tree (two lines weston removed are not requirements)
---
# TODO: +5 the brainstorm's requirements
Rules: `backend/specs/` (cut `--with 2,3,4,5`); one line each: `DESIGN_CALLS.md` (+5); picture: `design/index.html`.
v1 = `vibes/prototype` (3121). "conflict": a later call of weston's differs; his later call stands.

## audit: initial_brainstorm.txt
- layout: snapshots top, tools left, colors above tools, canvas most of the view: **met** (v1 same)
- layout: white canvas: **conflict**: weston 09-Dec "darken the canvas a tad": `--page` #f2f2f2 in dark theme, white in light (v1 same)
- layout: edit pane on the right when an element is selected: **missing** (v1 had it: `#editpane`) → +5
- tools: box, text, line, brush, move: **met**
- tools: choosing a tool deselects: **met** (`Gui.take_tool`)
- tools: after a box or line it stays selected, tool → move: **met**
- edit pane: only the properties all selected share, color always: **missing** (v1: `mutualProps`) → +5 `Shapes.fields`
- colors: a palette: **met**
- colors: starts black and white: **conflict**: weston 09-Dec "add some more colors to the default set" (ten)
- colors: a button to add a color: **met** (+ tile, `S-c`)
- colors: 4 sliders hue, luminosity, chroma, alpha: **missing** (v2 has hex + color well + alpha; v1 had the four) → +5
- line: click-drag a straight line: **met**
- line: handles to bend the bezier: **met** (c1, c2)
- line: white edge along lines, boxes, text: **met**
- line: edge "not at the endpoints": **conflict**: weston 09-Dec ("the white part of lines doesnt go far enough"): it runs under the head; the start still has none (8px)
- line: one direction, toggle to kickback: **missing** toggle (drawn if set; no way in the window; v1: `k` and the pane) → +5
- line: kickback drawn as a small reverse arrow near the end: **met**
- line: start to end, head at the end: **met**
- line: a label beside it, boxed in the line's color, thin connector near the end: **met**
- line: reposition the label without moving the line: **missing** (`label_off` stored, no gesture; v1 dragged it) → +5
- line: free form, attach to nothing: **conflict**: +2 box-to-box lines, weston's ("1 yes", likes it)
- elements, not pixels: **met**
- z order text > labels > lines > brush > boxes, latest on top: **met** (`Render`)
- elements selectable, deletable: **met**; editable: **missing** for properties after drawing (color, width, fill, radius, dashed, size, bold, kickback) → +5 edit pane
- defaults: width 6, text bold 38, label 21: **met**
- snapshots: a row of pictures at the top, scrolls sideways, oldest left: **met**
- snapshots: new (click or key) copies the *selected* one: **met** (`S-n`)
- snapshots: edit any without affecting others: **met**
- snapshots: named snapshot_<index>: **met** (by counter; equal to the index while none is deleted)
- snapshots: rename: **missing** (v1: F2, double click) → +5
- state: save and load, all snapshots in one file: **met**
- controls: Blender move and select (g, x/y, a, M-a, C-i, b, x, shift-click, RET/ESC, right-click): **met**
- building: a chrome app window: **met** (`--app`); molten-key: **met** (real); start.sh symlink: **met**; trio: **met**

## audit: weston's v1-session asks (later wins)
- width 8 → "change default width to 6px": **met** (6)
- text size 32 → "make text and label a bit bigger": **met** (38 / 21, the brainstorm's)
- line / box selected after drawing; a tool deselects; text bold; alpha on colors: **met**
- a second bezier segment → "back to just one segment": **met** (one cubic)
- marquee takes a box only across its edges: **met** (`Shapes.touches`)
- round the start of lines: **met** (a dot at p0)
- v2 planning: undo/redo, image export, lines point at files, box-to-box under the hood, vsj/driver, web server in-process, Llm on ce, backend holds undo and selection, drags are page state, fixture `load_diagram`: **met**
- `load_element(path, hash)` ("you can also do the same pattern at smaller granularity"): **not built** (dropped in +4, unused); to weston
- module reduction, Render in the backend: **met**

## optional ("not in v1 (maybe in v2)") — not designed, to weston
- missing: **pan / zoom, infinite canvas**; **layers**; **snapping**; **rotate and scale** (only Shift-swing of one line exists)
- met: undo/redo, image export, grim CE, vsj/driver, lines point at files (shift-click opens), from_box / to_box. v3: frontend agent channel

## done on the spec side (designer, 09-Dec)
- [x] Specs (`full/specs`, `+inc5`): `Shapes.fields`, `from_oklch`, `to_oklch` (types `Field`, `Oklch`); `Doc` / `Diagram.move_label`, `rename_snapshot` (from +1); `Gui.set_prop`, `toggle_kickback`, `move_label`, `rename_snapshot`; vsj `_events`; page in `gui.ts` (set_prop, move_label, rename_snapshot) and `vsj.ts` (PaletteBar, SnapStrip). No new module, no new vsj member, no change to any event's answer.
- [x] `cut_core.py`: `--with 2,3,4,5`; new mark `// -incN` (kept only without N); `--with 2,3,4` still gives the old cut.
- [x] Tests: 82 → 89 scripts, 3419 → 3672 calls; `check_tests.mts` 0 problems. New: `shapes_fields`, `shapes_oklch`, `doc_label_rename`, `diagram_label_rename`, `gui_edit_pane`, `gui_label_rename`, `vsj_plus5`. Changed: `vsj_plus3` (the three events are allowed now). 89/89 on a throwaway model (scratch, not kept).
- [x] e2e: a +5 block at the end (edit pane, k, rename); changed: the label-drag check (was "moves nothing"), the color dialog's checks (four sliders, no well). Against today's page: 306 old checks pass, the new ones fail.

## handoff for the implementor (done 09-Dec)
Backend (lint: 11 findings now; `ceb --test .` 81/89):
- [x] `_shapes.ts`: `fields` (share the table with `_doc.ts` PROPS, e.g. in `checks.ts`), `from_oklch`, `to_oklch` (numbers in the spec; v1 `prototype/web/js/color.js`).
- [x] `_doc.ts`, `_diagram.ts`: `move_label`, `rename_snapshot` (`record_if_changed`). `_gui.ts`: the four events (label / file normalised as `set_label` / `set_file`; color → in hand; bad value → notif `cannot set <prop> to <json>`; blank name → `a snapshot needs a name`). `_vsj.ts`: `_events`. `server.ts`: four routes.

Page (`app/web`; colors only from `theme.css`; DOM names are what e2e reads):
- [x] `index.html`: `<aside id="editpane" class="editpane">` in `.work` after `#stage`, 240px, always there.
- [x] `draw.ts`: when something is selected, `.panel.pane` with `.pane-title` ("box" / "<n> elements") and one `.field[data-prop]` per `Shapes.fields`; head: `.label` + key cap `.badge` (kickback `k`; one line: label `TAB`, file `f`). Controls: color `button[data-value=<hex>]` (`.cur`); number `input` (type text, inputmode decimal) + `button[data-step="-1"|"1"]`, mixed: empty, placeholder `mixed`; enum `button[data-value]` (`.on`); bool `button.toggle` (`.on`, `.mixed`); string / path `input`.
- [x] guiState `pane: { prop, text } | null`; context `pane` (parent moltenkey: RET commit, ESC put back and leave); a canvas press commits it (as the text editor).
- [x] `commands.ts`: canvas `k` → `toggle-kickback`, `<f2>` → `rename-snapshot`, with descriptions.
- [x] Label drag: press on `.el.lbl` selects (as now), a drag > 3px is kind `label` (shown with the new `label_off`), let go → `move_label` (offset = label box middle − `label_anchor`, 0.1). Drop the `on_label` early return.
- [x] Rename: dialog kind `snapshot` (holds the snapshot id), `.snap-name` double click or F2, filled and selected; RET → `rename_snapshot`.
- [x] Color dialog: drop `#color-well`; four `.color-slider` rows, each `.label` (hue / luminosity / chroma / alpha), `input[type=range]` `#color-hue` (0-360, 1), `#color-luminosity` (0-100, 0.5), `#color-chroma` (0-100, 0.5; 100 = 0.37), `#color-alpha` (kept) and a value; guiState `dialog.oklch`; slider → text `from_oklch`; Hex typed → sliders `to_oklch`; clipped → `#dialog-hint` says "chroma lowered to fit sRGB"; tracks as gradients of `from_oklch`.
- [x] `e2e/shots.mjs`: the pane (box, line, mixed), the slider dialog; look at them in dark and light.
- Done when: lint silent, `ceb --test .` 89/89, `npm run check` (backend, app), `app/test.sh` passes, the `app/logs/*.ces` replay. Never restart 3122 without asking: scratch ports and dirs.
- As built: lint silent; 89/89; `npm run check` clean (backend, app); `app/test.sh`: routes 84, start.sh 19, e2e 342; ten logs replay; shots looked at in dark and light. Differs: PROPS (with kind and options) is in `checks.ts`, read by `Doc.set_prop` and `Shapes.fields`; the e2e label-drag check now measures the label's box (`g.el.lbl rect`), since the group's connector stays at the anchor; a single click on a thumbnail's name selects 300ms later unless it becomes a double click. `app/web/dist` rebuilt; 3122 not restarted.

## for weston
- **Edit pane is drawn by the page** from `Shapes.fields` (+1 had it in the vsj): same behaviour, far less churn. Column always there; panel only with a selection.
- **Text content is not a pane field** (TAB / double click on the canvas edits it).
- **Color well dropped** for the four sliders; hex field kept.
- **`k` toggles kickback**; the status-bar hint is unchanged (the pane shows `k`).
- **To decide**: pan/zoom, layers, snapping, rotate/scale (optional, none built); `load_element`.

---
created: 2026-12-09
last_edited: 2026-12-09
author: claude
note: not reviewed by weston. the designer's handoff for the follow-up to +3: five asks of weston's on 09-Dec, as the coordinator passed them on (attach by nearest border, from / to shown, `g` = move visible, Shift+S straightens, palette editing back)
---
# TODO: follow-up to +3: nearest border, from / to, key hint, Shift+S, palette
Rules: `backend/specs/` (cut `--with 2,3`; what was pulled from +1 is re-marked +3); one line each: `DESIGN_CALLS.md` (lines, follow-up); picture: `design/index.html`.

## done on the spec side (designer, 09-Dec)
- [x] **Attach** (`specs/links.ts`): `box_at` = the box whose border is nearest, within 24px. Border: the outline of the rect (radius and stroke not counted). Distance: outside, straight (`sqrt(dx² + dy²)`); inside or on it, the smallest distance to a side. 24 is in reach. Equally near: the last of the list (topmost). Nothing else of `Links` or `Doc` changed but wording ("in reach of" for "lies on / under").
- [x] `followed` is unchanged; its guarantee is reworded: an end on the border stays on it, an end outside keeps its distance; an end inside keeps its proportion, so a box that grows can leave it deeper than 24px, and it stays on its box (pinned in `links_followed`, `doc_links_follow`).
- [x] **Straighten**: `Doc.straighten_line(id)`, `Diagram.straighten_line(id)` ("straighten line"; no step when it came out as it was), `Gui.straighten_line(id)`, `canvas._events`. No `Shapes` proto: it is `Shapes.straight(p0, p3)`.
- [x] **Palette**, from +1: `Doc.add_color`, `change_color`, `remove_color`, `can_remove_color`; `Diagram` the three steps ("add color", "change color", "remove color"; a change to the same color is no step) and `@expose Doc.can_remove_color`; `Gui` the three events; `palette._events`. Nothing else of +1.
- [x] Page remarks: `specs/vsj.ts` (`@component` Vsj, PaletteBar, Canvas), `specs/gui.ts` (`move_selection`: the key hint; `straighten_line`; the three color events).
- [x] Tests: 67 → 73 scripts, 2836 → 3117 calls, 1164 → 1332 asserts; `check_tests.mts` 0 problems. New: `doc_straighten`, `diagram_straighten`, `gui_straighten`, `doc_palette_edit`, `diagram_palette_edit`, `gui_palette_edit`. Changed where the rule shows: `links_box_at` (rewritten), `links_linked`, `links_followed`, `doc_links_attach`, `doc_links_follow`, `doc_swing`, `gui_links`, `diagram_links_load`, `diagram_load_v1`, `vsj_plus3`. 57 untouched.
- [x] Fixtures: the old ones byte for byte. New `kept_links.json`: links a look-up would not give (ends in the middle of boxes); it must open as saved. `v1_minimal` now loads with both ends on its box; `v1_egstagram` loads to the same links as before.
- [x] Checked against a throwaway model (not in the repo): 73/73, lint silent, and the tests fail 14 of 14 wrong variants (reach 12 / 25 / exclusive, square corners, first on a tie, inside counts as 0, topmost in reach, ...).

## for the implementor
Backend (`ceb --gen .` for Diagram's forwarders; lint has 14 findings now):
- [x] `_links.ts`: `REACH = 24`; `box_at` by border distance, `d <= REACH && d <= best` so the last of equals wins. `linked`, `followed` untouched.
- [x] `_doc.ts`: `straighten_line` (c1, c2 from `Shapes.straight`; no `Links` call); `add_color`, `change_color`, `remove_color`, `can_remove_color`. `_diagram.ts`: the four steps with `record_if_changed`. `_vsj.ts`: `_events`. `_gui.ts`: four events; the color in hand as `specs/gui.ts` says (add: the new one; change: follows its swatch; remove: the first; the only color: notif "the palette needs at least one color", danger).
- [x] `server.ts`: routes `straighten_line`, `add_color`, `change_color`, `remove_color`.

Page (`app/web`; colors only from `theme.css`):
- [x] The page bundles `Links`: the landing outline and the filled handle follow the new rule with no page change. Check a drag: an end over the middle of a big box shows no outline.
- [x] **From / to**: with exactly one line selected (whenever its handles are drawn), a `.link-target` outline round `from_box` and `to_box`, each with a small tag "from" / "to" above its top left corner (class `link-tag`, `--link`); one box for both: one outline, "from · to". During a drag of an end, that end's outline and tag are on the landing box.
- [x] **Key hint**: `#status-hint` (keep the id) moves to right after `#status-context`; status bar 32px, hint 13px in `--text`. Content as `Gui.move_selection`'s details: any selection "g move · x delete"; one text + "TAB edit text"; one line + "TAB edit label · f set file · o open file · S-s straighten · Shift swing: drag an end"; Shift held: lit badge, "Shift swing: drag an end · S-s straighten". Grab / typing / box-select hints in the same place. Narrow window: what is right of the hint is cut first.
- [x] **Shift+S**: command `straighten-line`, `["S-s", "straighten-line"]` in the `line` context, description "straighten the line". No collision: `C-s` / `C-S-s` are other chords. Shift alone must still light the badge and hide the control handles.
- [x] **Palette**: commands `add-color` (`S-c`) and `edit-color` (`M-c`, the swatch in hand) in `canvas`, v1's keys, both free. A "+" tile after the last swatch (corner badge of `add-color`); double click a swatch, or `M-c`, opens the dialog kind `color` (guiState: mode add / edit, index, the text so far). Dialog: preview on the checker, one text field (Hex, capitals lowered), `<input type="color">` for the six digits, an alpha slider 0 to 100 (100: no alpha byte), Add / Set (RET), Cancel (ESC), and for a swatch Remove (not for the only color). Not a Hex (`is_hex`): cannot be sent, the dialog says so. Swatch title "<hex> · double-click to edit". Key badges only on the first ten.
- [x] **Rail**: `.sidebar` drops `scrollbar-width: none`: a thin scrollbar (theme colors) when it overflows, swatches not cut by it.
- [x] No OKLCH: `from_oklch` / `to_oklch` stay +1. The only color math in the page is the alpha byte; `.ces` cannot reach the dialog, so it is e2e's.

Tests and checks:
- [x] e2e to change: the hint cases (lines 720 to 728, 823: new texts and place); any line end dropped in the middle of a box that expects a link.
- [x] e2e to add: an end dropped 20px outside a box is on it, 30px outside is free; dropped in the middle of a 400 x 300 box: free, no outline during the drag; a small box inside a frame takes the end near its border; from / to outlines and tags for one selected line (two boxes, one box, a free end, none for two lines selected); hint for a box ("g move · x delete"), a text, a line, nothing selected, and that it is left of `#status-tool`; `S-s` straightens (one undo, a second press sends nothing new to undo), `C-s` still saves, `C-S-s` still save-as; palette: "+" adds and takes in hand, double click edits, Remove removes, the only color has no Remove, a bad hex cannot be sent, alpha slider gives 8 digits, undo restores, save / reopen keeps it, an 11th swatch has no badge and is clickable, the rail scrolls with a visible bar at a 500px high window.
- [x] Headless screenshots, looked at: a selected line between two boxes (from / to tags, dark and light theme); the status bar with a line selected, at 1600 and at 1000px wide; the color dialog in add and edit mode; the rail with 14 swatches at 500px high.
- [x] `README.md`, `STATUS.md`.
- Done when: `ceb --lint .` silent (14 findings now), `ceb --test .` 73/73 (59 now; failing: the 6 new scripts and `links_box_at`, `links_linked`, `doc_links_attach`, `doc_links_follow`, `doc_swing`, `diagram_links_load`, `diagram_load_v1`, `vsj_plus3`), `npm run check` in `backend/` and `app/`, `app/test.sh`, every `app/logs/*.ces` still replays without an err (ends dropped deep inside a box may come out free).
- Never restart 3122 without asking: it holds unsaved work. Tests on scratch ports and scratch `DIAGRAMS_DIR`.
- Built 09-Dec: lint silent, 73/73, `npm run check` twice, `app/test.sh` (routes 84, start.sh 19, e2e 308), the eight old logs replay with no err. All of it in a scratch mirror of `vibes/` (3122 was in use and serves `app/web/` from disk); screenshots looked at, not kept in the repo.
- Differs from the above:
  - the hint reads `S straighten`, and the "+" tile's cap is `C`: molten-key writes Shift+letter as the capital, and the hint shows keys as the page's badges do (specs/gui.ts). `S-s` / `S-c` are how they are bound.
  - from / to are small filled tags (a rect in `--link`, the word in a new `--linkText`), not bare words in `--link`: at 15px on the paper a bare word was easy to miss. The class is still `link-tag` (a `<g>`).
  - the rail keeps 10px free for its scrollbar at all times (`scrollbar-gutter: stable`, taken back from the gap to the stage), so nothing shifts when the bar appears.
  - an invalid hex greys the Add / Set button and the hint line turns to "not a color yet: ..."; RET sends nothing.
  - `M-c` with a color in hand that no swatch has (after an undo): a toast, no dialog.
  - no existing e2e case dropped an end in the middle of a box; the changed ones are the outline counts (a selected line now keeps its boxes outlined) and the hint texts.
- **3122 not restarted** (dirty: an untitled diagram); `app/web/dist/app.js` is still the +3 bundle. `NO_BROWSER=1 vibes/app/start.sh` after its work is saved.

## for weston
- **Reach is 24px** (was 12; your 15px arrow now attaches). Or: 16 (tighter), 32 (grabs more). A free end within 24px of a box that is moved or drawn there is taken, as before with 12.
- **Old files keep their links**: an arrow saved into the middle of a box stays on it until you drag that end. Or: look every end up again on load (arrows into box middles come loose).
- **Free ends 12 to 24px from a box attach when an old file is opened** (free ends were always looked up on load; the reach grew).
- **Resize unchanged**: an end inside a box that grows can sit deeper than 24px and stays attached. Or: keep its distance from the nearest side.
- **From / to are tags on outlines**, for one selected line. Or: two outline styles and no text; or for every selected line.
- **The hint is first in the status bar, bigger.** Or: its own row above the status bar; or a chip by the selection.
- **Palette dialog: hex text + the browser's color well + alpha slider.** Or: v1's four OKLCH sliders (more page code, color math only e2e can test).
- **A changed or removed swatch does not recolor what is drawn** (as v1). There is still no way to recolor an existing element: that was +1's edit pane.
- **No upper size for the palette**; keys reach the first ten. Or: cap it at ten.
- **Duplicates allowed** in the palette (as v1). Or: refuse a color it already has.
- **Undo does not undo the color in hand**, so after undoing "add color" you can hold a color with no swatch.

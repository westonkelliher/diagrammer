---
created: 2026-12-09
last_edited: 2026-12-10
author: claude
note: not reviewed by weston. diagrammer v2: the design calls that are claude's, one line each. Picture: design/index.html
note: 09-Dec +1 dropped (weston); the lines section rewritten for +2 (TODO_plus2_links.md)
note: 09-Dec +3 designed (TODO_plus3_export.md): the +3 section, drawing, export
note: 09-Dec follow-up designed (TODO_followup_attach_hotkeys.md): the attach rule in the lines section, and the follow-up section
note: 09-Dec +4 designed (TODO_plus4_llm.md): the +4 section; export, fixture pattern and process changed where Llm is named
note: 09-Dec +5 designed (TODO_plus5_brainstorm.md): the +5 section; lines in +3 and the follow-up that +5 overrules are marked
note: 09-Dec weston's "split up hotkeys into more sections. make sure we can delete a snapshot": two lines of the +5 section (delete a snapshot, keybind list)
note: 09-Dec arrow seat (weston: the white round an arrow's end, his mark; the kickback's half head): the section at the end; lines it overrules are marked
note: 10-Dec +6 (a snapshot points at a file), +7 (S-d duplicates) and the emacs window's place (weston's asks): the three sections at the end
---
# v2 design calls

## decided by weston (09-Dec: "1 yes. 2 yes. 3 yes. 4 no. 5 yes.")
- 1 arrows follow their boxes. 2 plain TS page, no fsj, no frontend CE. 3 guiState is any gesture in progress.
- 4 selection is NOT kept out of undo: it is recorded with each step. 5 explicit Save plus a recovery file.
- Render stays in the backend so Llm can export; the page has its own bundled copy (build time, no call).
- 09-Dec: the reduction to 10 modules is approved. **+1 (v1 parity) is dropped**: "we don't need v1 parity". What below says "+1" is not planned.
- 09-Dec, +4: the Llm surface is **file-only**: its own ce instance, loads a file, edits, saves; never while a window has that file open. A live channel to the page is v3.
- 09-Dec, +5: "following initial_brainstorm.txt is a requirement"; so are his asks of the v1 sessions. A later call of his wins over the brainstorm (box-to-box lines, ten colors, the off-white paper, the edge under the head).
- 09-Dec, the follow-up: an end is on a box by its **border**, not by being in it, with a limit; nothing else about attaching changes. A selected line shows its from and to boxes. `g` = move must be visible. Shift+S straightens a line. Palette editing comes back.

## modules (backend/specs = the core, backend/full/specs = everything, `+incN` marks what comes later)
- Two sibling surfaces, Gui (the page) and Llm (ce), over one Diagram; neither is named Driver.
- Diagram = Doc + Selection + History: each verb changes them and records one step, so no surface can skip undo.
- So Selection is Diagram's child, not Gui's (a module calls only its children); Gui reads it through `Diagram.selected`.
- Core is 10 modules (09-Dec, was 17: `TODO_reduce_modules.md`): draw, select, move, resize, delete, tools, colors, snapshots, undo/redo, new/open/save. Then +1 v1 parity (dropped), +2 Links, +3 export and file pointers, +4 Llm: 12 modules.
- A module only where it is worth testing on its own: Doc holds elements, snapshots, palette (+1 properties); Gui the tool, color in hand (+1 clipboard); Shapes the element shapes and text widths. Color and Fixture are pure helper files, tested through their users.

## undo / redo (History)
- A row of whole Steps, 200 deep. A Step = the document (elements, snapshot row, palette, snapshot shown) + the selection.
- Selecting is a step of its own, as in Blender; a select that changes nothing is none.
- Showing another snapshot is a step too (the selection belongs to the snapshot shown); +1 merges a run of them into one. Stands for now; to be put to weston.
- One Gui event calls at most one Diagram step. What a step does to the selection is Diagram's: an added box, line or text is selected, a brush stroke is not, removed elements leave it.
- Never undone: tool, color in hand, clipboard, file path, load, save.
- Selecting and showing do not make the file dirty: the document has a revision; dirty = it is not the saved one.

## lines (+2; weston's: arrows follow their boxes, lines carry from_box / to_box; the rest is claude's)
- from_box / to_box live on the line and in the file. Looking an end up (`Links.box_at`, changed 09-Dec, weston's): the box whose **border is nearest**, within 24px, the same from inside and outside. Claude's: the border is the rect's outline (corner radius and stroke not counted); outside, the straight distance (so the reach is round at a corner); 24 itself is in reach; equally near: the topmost. It was v1's rule: the topmost box whose rect, grown 12px, holds it.
- So an end deep inside a box is free, and a frame round finished boxes takes none of their arrows. A link already stored is not looked up again: a file saved before opens as saved, with its ends in the middle of boxes still on them.
- The link is kept, not worked out again each time: an end is looked up when the user puts it somewhere (line drawn, end let go, line moved without that box). So a box put over an end that is on another box does not take it.
- A free end is never in reach of a box: a box drawn, moved or resized to within 24px of it takes it; the box deleted, the end is on the box it is still in reach of, or free.
- Following: a move shifts the end and its control point; a resize keeps its place along the edge (in proportion within the box, the same distance outside it). Unchanged 09-Dec: a box that grows can leave an end inside it deeper than the reach; it stays on its box. (Overruled by the arrow seat: an end within the reach inside a side keeps its depth from it.)
- A line moved together with its box stays on it; moved without it, that end is looked up where it lands.
- The lines that followed are part of the box's step: one undo, one revision; the label counts what was named ("move 1 element").
- A snapshot's lines name that snapshot's boxes; a copied snapshot keeps them.
- No new Gui event and no change of the vsj's shape. The page bundles Links: a dragged box takes its arrows along, the box an end would land on is outlined, the handle of an end on a box is filled.
- The file stays version 2, with two more keys on a line. A v1 file and a file the core saved have every end looked up on load; a file saved since loads as saved; a from_box / to_box that names no box of its snapshot is read as free. A load is never dirty.

## +3 (09-Dec; weston's: chevron head like the line tool's icon, Shift moves the whole line with a visible hint, more default colors; the rest is claude's)
- From the dropped +1 only `set_prop` / `prop_fits` (Doc, Diagram) came in: no edit pane, no Field, no label dragging (overruled by +5: all three are back). Gui has `set_label` and `set_file` over it; +4's `set` sits on the same. `Doc.put_copies` went back to the dropped +1 with +4.
- A line's `file`: a key after `to_box`, the file stays version 2; missing or bad reads as null. A path is kept as typed (absolute, `~`, or from the diagram's directory); nothing checks it until it is opened. An older build drops the key when it saves.
- Shown: the label underlined; with no label the label is the file's name. Shift-click the label or `o` opens it (external.ts: gnome-terminal + tmux + emacs -nw). Set with keys and a one-field dialog: TAB or double click for the label, `f` for the file. No buttons (to weston).
- Export: the snapshot shown, the whole 1600 x 900 page (the same frame for every snapshot; cropping to the content is to weston), on the paper the canvas shows (the page sends its theme's `--page`; always-white is to weston). `diagrams/exports/<diagram>.<snapshot>.<format>`, overwritten; a toast says where.
- The arrow head is an open chevron: barbs 45 degrees off the line, reach 6 + width x 1.75, stroke the line's width, round. Its vertex is width / 2 before p3, so the round tip is the line's end. The kickback's head the same, and it starts `width` further back to clear the barb. (Arrow seat: the kickback's head is half a chevron, the barb away from the line.)
- All of a line's drawing is `Shapes.line_geom`'s (head, how far the stroke runs, dashes, edge), so a test reads numbers and Render works nothing out. A line's bbox takes its head in.
- The edge in the paper's color runs to the head's vertex and under the whole head (arrow seat: one filled shape, `head_edge`). A dashed line's pattern is shifted so a whole dash ends at the vertex.
- Shift, one line selected: only the end handles; a drag of one is `Shapes.swung` (turn and scale about the other end; control points rounded; label_off kept) and ends in `Gui.swing_line`, one step "swing line". Let go nearer than 1px to the other end: nothing changes. Shift is read as the drag goes, like the square box. The hint is in the status bar, where the grab's keys are.
- A new diagram starts with ten colors (black, white, gray, red, orange, green, blue, purple, light yellow, light blue): one per color key. A file keeps its palette; a file without one still reads as black and white.
- Coordinates the backend works out are rounded to 0.1 (`straight`, `moved`, `with_point`, `swung`, `followed`); what it is given it keeps.

## follow-up (09-Dec; weston's: the five asks; the rest is claude's)
- From / to: with one line selected, the box of each end is outlined as a landing box is, with a small "from" / "to" tag (one outline tagged "from · to" when both are on one box). The page's alone, from the vsj's from_box / to_box.
- The key hint is one place: first in the status bar, beside the context chip, 13px in a 32px bar (it was last, 11px in 26px). Every key a badge and a plain verb: `g` move, `x` delete for any selection; then a text's or a line's own. No floating chip.
- Shift+S: `straighten_line` in Doc, Diagram ("straighten line"; no step when straight already) and Gui. Control points are `Shapes.straight`'s; nothing is looked up. No existing event could carry it in one step. `S-s` was free (`C-s`, `C-S-s` are save, save as).
- Palette editing, from the dropped +1: only `add_color`, `change_color`, `remove_color`, `can_remove_color`. One undo step each, dirty. Never empty, no upper size, a color may be there twice (v1's).
- Elements keep their own copy of their color (as built): a changed or removed swatch changes what is drawn next, not what is there.
- Color in hand: a new color is in hand; a changed swatch that was in hand stays in hand; a removed one hands over to the first. It is never undone: an undo can leave a color in hand that no swatch has.
- Keys 1 to 9, 0 take the first ten swatches; later ones by click. A key with no swatch does nothing.
- The color dialog: text field (alpha as the last two digits), the browser's color well, an alpha slider, Remove. No OKLCH sliders (v1's): no color math in the page. (Overruled by +5: the brainstorm's four sliders; the well goes.) `S-c` add, `M-c` edit the one in hand (v1's keys), double click a swatch.
- The rail shows a thin scrollbar when it overflows (it scrolled with none).

## +4 Llm (09-Dec; weston's: file-only, its own ce instance, never beside a window on the same file, no live channel; the rest is claude's)
- **No sender in Llm.** Nothing connects external.ts in a ce instance, and a ce replay (`--rollback`) makes every logged mut again, sends included. So Llm only yields what is to be written (`file_text`, `export_svg`); `backend/dg` writes it, outside the instance, with external.ts as it is; a save is answered through ce (`Llm.saved`), so it is in the log, as grim's stocker does. A replay writes nothing.
- `dg`: `load`, `describe`, `save`, `export`. Everything else is plain `ce <instance> Llm.<verb>`. Usage: `LLM_USAGE.md`.
- `dg load` copies the file to `~/.local/state/diagrammer/loaded/<sha256>.json` and loads the copy (`load_diagram(fixture, hash, path)`): the log replays after a save. Copies are never cleaned.
- Window safety: `Llm` keeps the hash its file should have (loaded, or last saved); `dg save` writes nothing when the file holds something else, and says what to do (`--force` overwrites). One way only: a window does not notice an LLM's save. To weston.
- `saved(path, hash)` is refused unless hash is that of `file_text()` now: a call that wrote nothing is no save.
- `describe` is lines of text (snapshots, page and palette, boxes, arrows, loose texts, brush strokes), strings as JSON writes them. Whole elements: `elements`.
- A text is a box's when the middle of its block is in the box's rect; of several, the smallest; equal, the last added. By place only: the model has no link, and a text does not move with its box (a move names both ids).
- A box is in the smallest box of greater area that holds its whole rect.
- `add_box(text, at, size)`: no size: 200 x 100, or the text's block + 48 up to a whole 20. The text is centred, and added before the box, so `last_added` is the box. `add_text(text, at, in_box)`.
- No place given: `place_for`: the first place, row by row from (40, 40) in steps of 20, where the rect grown by 80 overlaps no element's bbox. None: an err that says "give at".
- `connect(from, to, label)`: box to box by id. `Links.route`: on the line through the two middles, each end 4px outside its box. `Doc.connect` sets from_box / to_box itself: nothing is looked up. No room (8px or less between them on that line): refused, "move one first".
- Other arrows: `set_line_point` (exposed), under the built rule: an end within 24px of a border is on that box. No free arrow can be made from nothing. To weston.
- `set` is `Diagram.set_prop`, exposed as it is; no proto of its own. Also exposed: `move`, `resize_box`, `set_text`, `remove`, `new_snapshot`, `select_snapshot`, `last_added`, `elements`, `can_connect`, `prop_fits`.
- Llm has one child, Diagram: `Shapes.bbox` and `text_block` are passed up through Doc and Diagram (`@expose`), not reached past them.
- Drawn in the palette's first color. A picture is on the window's paper (`--page` of `app/web/theme.css`; `dg export --paper` for another).
- Errors of Llm's own verbs name the next step ("call Llm.new_diagram, or run dg load", "Llm.describe lists the boxes"); the tests match on those words.
- Dropped: `load_element` (and with it `Doc.put_copies`), `save` / `save_as` / `export` / `exported` / `last_error` as protos.

## +5 the brainstorm (09-Dec; weston's: the brainstorm and his v1 asks are requirements; the rest is claude's. Audit: TODO_plus5_brainstorm.md)
- Edit pane: the page's, drawn from the vsj's canvas with `Shapes.fields` (stateless, bundled): no `edit_pane` in the vsj, so no event's answer and no old test changes. +1 had `Doc.fields` + `Vsj.show_edit_pane`.
- The pane is a 240px column right of the canvas, always there (the canvas never jumps); its panel shows only while something is selected.
- Fields: the properties every selected element has, table order color, width, fill, radius, dashed, size, bold, label, kickback, file. A text's text is not one (TAB / double click on the canvas).
- A control committed (click, RET, leaving the field, a canvas press) is one step through `Gui.set_prop`; typing is guiState in key context `pane`. Label and file are taken as `set_label` / `set_file` take them. A color set there is also in hand.
- `k` (v1's) toggles kickback on the selected lines (off only when all have it); the pane's toggle shows its cap. No change to the status bar hint.
- A label drag moves only the label (`move_label`, offset from its anchor, 0.1). Shift-click and double click on a label as before.
- Rename: double click a thumbnail's name or `F2` (v1's), a one-field dialog; trimmed; blank is refused with a toast; any snapshot, it is not shown by it. Names may repeat.
- Color dialog: hex field + four sliders (hue 0-360, luminosity 0-100, chroma 0-100 = c 0-0.37, alpha 0-100), the well dropped. Math in `Shapes.from_oklch` / `to_oklch` (v1's numbers), rounded 5 / 3 decimals so a color survives open and close.
- `cut_core.py` takes `// -incN`: a line kept only without N (a remark N makes wrong).
- Delete a snapshot (weston, 09-Dec; +1's `delete_snapshot`, `can_delete_snapshot` marked +5): one step, dirty; the shown one's neighbour is shown (the next, else the one before); the last is refused (Gui: a toast, v1's words). No question first (v1 asked): undo. An × on the thumbnail shown with its cap; `S-<delete>` (v1's key). Llm exposes both.
- Keybind list: titled sections (file, tools, select, edit, colors, snapshots, line, view / help: `commands.ts` keybind_sections), page-side display groups. Not molten-key contexts: a context is a mode (what a key does), and a chain of them would change dispatch and the context chip. A key no section names shows under its context's name.
- Not designed (optional, to weston): pan / zoom, layers, snapping, rotate / scale of a selection; `load_element` (his "you can also"), dropped in +4.

## drawing (coordinator's rulings, 09-Dec)
- Render and a line's geometry began as a port of v1 (prototype render.js, model.js); tests pin structure, not exact strings. Since +3 the head, dashes and edge of a line are specified (above) and pinned in Shapes.
- DM Sans (400, 700) is vendored under vibes/; Shapes' width table is generated from the font files by the implementor.
- The backend takes boxes of no size and lines of no length; the page does not send a press without a drag.

## export
- SVG and PNG. Render.document_svg is pure and given character by character; external.ts puts the font into its `<style>`, writes it, and rasters the PNG with headless chrome (no new dependency). Gui sends `export_picture`; for an LLM `dg export` calls the same function of external.ts (+4).

## page
- One guiState object, one draw(vsj, guiState), real molten-key. No SSE: the diff rides the POST's response.

## files
- No database. Diagrams are JSON in `<repo>/diagrams`; file version 2, snake_case, snapshots have ids; v1 files are upgraded on open, saved as v2 (one way). The selection is not in the file.
- Writing and listing: sender / receiver on the surface + external.ts. v1's autosave becomes `.recovery.json` (+1).
- external.ts: fs_write gets { path, content }, answered by saved(path, error); fs_list gets { dir }, answered by diagrams_listed(files, error), newest first; error null = worked. Save as onto an existing name overwrites.
- Reading v1: a two-curve line is merged by v1's own upgradeLine; a missing field takes the v2 default.

## fixture pattern (weston: `load_diagram(diagram_fixture, hash)`, `load_element(path, hash)`; the rest is claude's inference)
- A pure helper, `modules/fixture.ts`, reads the file and checks its sha256; Diagram treats the JSON as its argument.
- No file, another hash, or not JSON is an err (the wrong fixture, a caller's bug). "Not a diagram" is a notif.
- Web: the page sends a name; server.ts makes the path and the hash. ce: `dg load` makes them (+4).
- Tests: `backend/fixtures/` beside `test_scripts/`, relative paths, so tests run from backend/ (ceb does not chdir). No "~"; the web server passes absolute paths.
- A session log replays only beside the same file content. A ce instance loaded straight from its file is dead at the first `--rollback` after a save (tried), so `dg load` loads a copy that is never written again (+4).

## process
- `vibes/app/server.ts` (node http, port 3122) imports the modules and calls Gui in-process, logging each call to a replayable .ces.
- Llm runs as its own ce instance from `ceb --build --expose Llm`; never while the window is in use. It never selects or undoes (`ce --rollback`). Its disk work is `backend/dg` (+4).
- Root start.sh still points at the prototype; re-point it when the core is approved.

## arrow seat (09-Dec; weston's: "i want arrow endpoint to look more like this in terms of the white around it", his mark of the white, the kickback's half head; the rule's numbers are the coordinator's; the rest is claude's)
- A head the user puts on a box (drawn, dragged, swung, moved without its box, `connect`) is seated: p3 on the box's outline where the line comes in, then box.width / 2 + line.width / 2 into it; c2 shifts with p3, so the head's direction and the curve's shape are kept. p0 is never moved. `Links.seated`, called by `linked` for an afresh p3.
- "Where the line comes in": the straight line through p3 along the line's direction at p3 (the head's direction; c2, not p0, for a curve). Of where it enters and leaves the rect, the one nearer p3: entering, push on along it; leaving (an arrow from inside), push back. So a slanted line comes in at a slant.
- Running nearly along a side (no crossing, or one more than 48px, twice the reach, away): the nearest point of the outline, then square into that side. A box of no size: its point.
- Only a head the user put there: a free head that a box is drawn or moved up to, or one looked up on load, comes to be on the box where it is. Files open as saved.
- A drawn line (`add_line`, `connect`) is made straight again to the seated p3; other moves only shift c2.
- Following a resize: an end inside the rect within the reach (24) of its nearest side keeps its depth from that side, and its place in proportion along it; deeper ends still keep their place in proportion.
- The numbers mean the head's vertex is at the inner edge of the box's stroke and the round tip line.width / 2 past it (6 into a 6-wide border at width 6, the coordinator's target picture).
- The head's edge (`head_edge`): one closed path, filled and stroked line width + 6 (the halo stays 3 a side, 0.5x the stroke; it matched his picture by eye): barb, vertex, barb, then a quadratic from each barb's end into a point on the axis 0.75 reach above them, control the axis point level with the barbs' ends. Narrow along the line, a concave flare out to the barbs, the inside of the chevron filled.
- The kickback's head is two points, the vertex and the barb away from the line; its edge stays the plain wide stroke (a fillet on half a head looked wrong).

## +6 a snapshot points at a file (10-Dec; weston's: "associate a file to a snapshot as well (similar to the files on lines rn)"; the rest is claude's)
- The file is the snapshot's own, as its name is: `Row.files` (only snapshots that point at one), in every undo Step. A new snapshot copies the elements, not the file. To weston: copy it too?
- In the diagram's file: a `file` key after a snapshot's `name`, only when it has one, so every diagram without snapshot files is written byte for byte as before. Still version 2; bad or blank reads as none.
- Set: `S-f` for the snapshot shown, or the small button on its thumbnail (`+ file`, then a pencil): a one-field dialog, blank clears. One undo step, "set snapshot file".
- Shown: the file's name under the thumbnail's name, underlined. A plain click on it opens it (a line's label needs Shift: a plain click there selects the line); `S-o` opens the shown one's.
- Opening is the line's path: the same `open_file` message and answer; a relative path is from the diagram's directory.
- Llm: `set_snapshot_file` is exposed; `describe`'s first line says ` file "<path>"` after a snapshot's name.

## +7 S-d duplicates (10-Dec; weston's: "make shift-d duplicate like the prototype"; the rest is claude's)
- `S-d` grabs ghost copies of the selection; confirm (click, RET, SPC) is one step, "duplicate <n> elements", and the copies are selected. ESC leaves nothing (v1 added the copies first, so a cancel left them on their originals).
- `Doc.duplicate(ids, dx, dy)`, not +1's `put_copies`: there is no clipboard, so it names what is in the snapshot. Copy / paste stay dropped.
- A copied line is on the copies of its boxes when they were copied too; any other end is looked up where it lands, as for a line moved without its box.

## the emacs window (10-Dec; weston's: "approximately centerd and taking up ~2/7ths width screen and 4/5ths height of screen")
- `external.ts` places the terminal it opened: what is seen of it (its invisible shadow margin taken off) is 2/5 of the primary monitor wide, 0.94 high, 20px from its right edge, centered top to bottom in the work area (the screen without the top bar); (it was 2/7 x 4/5, centered, then 1/3 x 9/10; the last ask: "increase width more and increase height just s little more", numbers claude's; weston, 10-Dec: "increase emacs window width and height a bit", then "9/10s height ... on the right side 20 px from right edge"; 1/3 is claude's); the terminal rounds down to whole character cells (measured at 2/7 x 4/5: 28.3% x 78.8%). Found by diffing gnome-terminal's windows before and after; best effort (xdotool, X11), a failure is only logged. Not when `DIAGRAMMER_OPENER` is set.

## the launcher restarts (10-Dec; weston's: "running diagrammer on X should kill any server already running for diagrammer on X regardless of when it started", "if i cared about unsaved work i wouldnt be running diagrammer")
- `diagrammer X` always stops X's server and starts a fresh one on the same port: the window is on the build that is here. Unsaved work in the old one is gone, by his call. Other folders' servers are not touched.

## +8 TODO.txt (10-Dec; weston's: "snapping on start point for lines", "scaling (also blender-like)", "edge grabbers instead of just corner grabbers", "reloading the page should reload the diagram data from disk"; the rest is claude's)
- A line's start put on a box snaps onto its outline (`Links.seated_tail`, depth 0: the round start lies on the box's stroke), where the line leaves the box; deep inside, or running along a side, the nearest side. Not when it would land within 1px of the head (a box of no size).
- `s` scales the selection about the middle of its bounds by the mouse's distance ratio (Blender); `x` / `y` hold it to an axis; click / RET confirms (`scale_selection`, one step "scale <n> elements"), ESC cancels. Text size scales only when the scale is the same both ways; stroke widths never. A scaled line stays on boxes scaled with it, snapped again.
- Edge handles are bars just outside each side (7px gap): on the border they took the press that moves a box (boxes are hit only on their stroke).
- Reload: the server keeps the hash of each file it loaded or saved; a page load finds the open file changed on disk and loads it again (history reset), or, with unsaved work, the page asks (the discard dialog). A load of a file changed under the server does not replay from the session log (fixture pattern).

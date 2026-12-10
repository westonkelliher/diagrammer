# Feature Specification: Diagrammer

**Feature Branch**: `001-diagram-editor` (spec directory name only; no git branch was created, git is the human's)

**Created**: 2026-12-10

**Status**: Draft

**Amended**: 2026-12-10 with the product owner's decisions from earlier builds; where they differ from the description below, they win.

**Input**: User description: "Build Diagrammer: a tool similar to Gimp or paint.net, but specifically for drawing system architecture diagrams. More free-form and minimal than other diagramming tools: you just put boxes, text and arrows wherever."

<details><summary>Full description (verbatim, except the clarification-marker tag is spelled out so tools do not count it)</summary>

Build Diagrammer: a tool similar to Gimp or paint.net, but specifically for drawing system architecture diagrams. More free-form and minimal than other diagramming tools: you just put boxes, text and arrows wherever. Do not leave clarification markers; I am not available to answer, so pick reasonable defaults and record them under Assumptions.

Layout: snapshots strip at the top; colors on the left with tools below them; most of the view is a white canvas (fixed-size page, no pan/zoom); an edit pane on the right when elements are selected.

Tools: box draw, text, line draw, paint brush, move/select. Choosing a tool deselects everything. After drawing a box or line it stays selected and the tool switches to move.

Elements (we work in elements, not pixels): boxes, lines, text, brush strokes. All are selectable (click, shift-click, marquee), movable, editable, deletable; boxes resizable. Z order top to bottom: text, line labels, lines, brush strokes, boxes; within a type the latest added is on top. Defaults: draw width 6px, text bold size 38, line label size 21. Every element has a thin white edge so it looks like it passes *over* what is beneath it (for lines: along the length, not at the endpoints).

Lines: click-drag makes a straight line from start to end with an arrow head at the end; handles adjust it into a bezier curve. A line can be toggled to "kickback": a small arrow near the end, parallel to the line, pointing the opposite way. A line can have a label: text in a box the same color as the line, with a thin connector from the label to a point near the line's end; the label can be dragged anywhere without moving the line. A line end dropped on or near a box's border attaches to that box and follows it when the box is moved or resized; an end dropped elsewhere is free. The saved file records which boxes a line goes from and to, so the file is easy for an LLM to read.

Edit pane: shows only the properties shared by all selected elements (color is always there; width, text, font size, kickback, label etc. when applicable).

Colors: a palette that starts with black and white (plus a few sensible defaults); a button adds a color through four sliders (hue, luminosity, chroma, alpha); existing colors can be edited or removed. Clicking a swatch sets the current color and recolors the selection.

Snapshots: a row of thumbnail images at the top, oldest left, newest right, horizontally scrollable on overflow. "New snapshot" (button or hotkey) copies the currently *selected* snapshot (not just the newest) into a new one. Any snapshot can be selected and edited without affecting the others. Named snapshot_<index> by default; can be renamed and deleted (not the last one).

State: save and load diagrams to/from disk; one diagram file holds all its snapshots and its palette. Undo / redo for every change. Export the shown snapshot as SVG and PNG.

Controls: follow Blender conventions for select and move (g to grab/move, x to delete, etc.); every action has a hotkey and a visible control; `?` shows the key list.

Out of scope: pan/zoom or infinite canvas, layers, snapping, rotate/scale, collaboration, accounts, opening files from line labels.

</details>

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sketch a diagram (Priority: P1)

A user opens Diagrammer, sees a blank page, and puts boxes, arrows and text wherever they
like, then selects, moves, resizes, duplicates and deletes them, by mouse or by key.

**Why this priority**: This is the product. Every other story adds to a page that can be drawn on.

**Independent Test**: Draw two boxes, a line between them and a text; move a box, resize it,
duplicate it, delete the text. Do it once with visible controls only and once with hotkeys only.

**Acceptance Scenarios**:

1. **Given** the box tool, **When** the user drags on the page, **Then** a box of that extent appears in the current color at width 6, it is selected, and the active tool is move.
2. **Given** the line tool, **When** the user drags from A to B, **Then** a straight line appears with a rounded start at A and an open-chevron arrow head at B, it is selected, and the active tool is move.
3. **Given** the text tool, **When** the user clicks the page, types "API" and confirms, **Then** bold size-38 text "API" sits at that point.
4. **Given** three elements and the move tool, **When** the user clicks one, shift-clicks a second, then drags a marquee over the third, **Then** the selection is one, then two, then only the third.
5. **Given** a text inside a box, **When** the user drags a marquee around the text without crossing the box's border, **Then** only the text is selected; a marquee that crosses the border selects the box too.
6. **Given** a selection, **When** the user presses `g`, moves the pointer and clicks, **Then** the selection has moved by that offset; pressing Esc instead puts it back.
7. **Given** a selected box, **When** the user drags an edge handle or a corner handle, **Then** the box resizes along one axis or along both, and its opposite side stays put.
8. **Given** a selection, **When** the user presses Shift+D, moves the pointer and clicks, **Then** copies of the selected elements sit at that offset and are the selection.
9. **Given** a selection, **When** the user presses `x`, **Then** the selected elements are gone.
10. **Given** a box, a line and a text that overlap, **When** the page is shown, **Then** text is over the line, the line is over the box, and each has a thin white edge where it crosses what is beneath.
11. **Given** a selection, **When** the user chooses any tool, **Then** nothing is selected.
12. **Given** a selection, **When** the user looks at the status bar, **Then** it names the keys that apply now (e.g. `g` move, `x` delete); pressing `?` shows every hotkey under titled sections.

---

### User Story 2 - Keep work and take it back (Priority: P2)

A user starts the tool on a folder or a file, saves a diagram to disk, opens it later exactly as
it was, and can undo or redo any change.

**Why this priority**: A drawing that cannot be kept or corrected is a toy.

**Independent Test**: Draw, save, change, undo back to the saved state, redo, reopen the file
and compare with what was saved.

**Acceptance Scenarios**:

1. **Given** a diagram with elements, **When** the user saves it under a name and opens that name again, **Then** every element, the palette and every snapshot are the same as when saved.
2. **Given** ten changes of different kinds, **When** the user undoes ten times, **Then** the diagram equals its state before the first change; redoing ten times restores the last.
3. **Given** unsaved changes, **When** the user opens another diagram, starts a new one or closes the tool, **Then** they are asked first and can cancel.
4. **Given** a file that is not a valid diagram, **When** the user opens it, **Then** a message says so and the diagram on screen is untouched.
5. **Given** a folder of diagrams or one diagram file, **When** the user starts the tool on it, **Then** it opens in its own app window, offering that folder's diagrams or showing that diagram.

---

### User Story 3 - Arrows that mean something (Priority: P3)

A user connects boxes with arrows that stay attached, curves them, marks a return path with a
kickback, labels them, points them at files, and gets a file that says which box each arrow joins.

**Why this priority**: Connections are what make it an architecture diagram and not a sketch.

**Independent Test**: Join two boxes with a line, move and resize the boxes, curve and straighten
the line, toggle kickback, add and drag a label, point the line at a file and open it, save, and
read the from/to boxes in the file.

**Acceptance Scenarios**:

1. **Given** two boxes, **When** the user drags a line from within 24 units of one box's border to within 24 units of the other's, **Then** during the drag the box the end would attach to is outlined, and on release both ends sit on those borders, attached, the head's white edge cutting into the border it sits on.
2. **Given** an attached line, **When** either box is moved or resized, **Then** that end stays on the same spot of the box's border.
3. **Given** a line end dropped more than 24 units from every box border, inside a box or not, **When** boxes move, **Then** that end does not move.
4. **Given** a selected line, **When** the user drags a curve handle, **Then** the line bends into a curve and its ends do not move; Shift+S makes it straight again.
5. **Given** one selected line, **When** it is shown, **Then** an attached end's handle looks different from a free one, and its boxes are outlined and tagged "from" and "to".
6. **Given** one selected line and Shift held, **When** the user drags an end handle, **Then** only the two end handles show, a hint says what Shift does, and the whole line rotates and scales about its other end.
7. **Given** a selected line, **When** the user toggles kickback, **Then** a small arrow appears near the line's end, parallel to it, pointing back toward the start, its head a half chevron with the barb on the side away from the line; toggling again removes it.
8. **Given** a line with a label, **When** the user drags the label, **Then** only the label moves and a thin connector still joins it to a point near the line's end.
9. **Given** a line that points at a file, **When** the user shift-clicks its underlined label or presses the open hotkey, **Then** that file is open in the user's editor in a new window.
10. **Given** a saved diagram, **When** the file is read as text, **Then** each line names the box it comes from and the box it goes to, or says that end is free.

---

### User Story 4 - Color, brush and the edit pane (Priority: P4)

A user picks and mixes colors, paints freehand strokes, and changes the properties of whatever
is selected from one pane.

**Why this priority**: Makes diagrams expressive; the drawing itself works without it.

**Independent Test**: Add a color with the sliders, paint a stroke with it, select a box and a
text together, recolor both with a swatch, then change the box's width in the edit pane.

**Acceptance Scenarios**:

1. **Given** a new diagram, **When** the palette is shown, **Then** it holds about ten colors, black and white first, and black is the current color.
2. **Given** the palette, **When** the user adds a color with the hue, luminosity, chroma and alpha sliders, **Then** a preview follows the sliders and the new swatch joins the palette.
3. **Given** a selection, **When** the user clicks a swatch or presses the number key of one of the first ten, **Then** it becomes the current color and every selected element takes it.
4. **Given** the brush tool, **When** the user drags three times, **Then** three strokes exist in the current color and the brush tool is still active.
5. **Given** a box and a line selected, **When** the edit pane is shown, **Then** it offers color and width only; with a text added to the selection it offers color only.
6. **Given** a selection, **When** the user changes a property in the edit pane, **Then** every selected element changes.

---

### User Story 5 - Snapshots (Priority: P5)

A user keeps several versions of a diagram side by side as thumbnails, forks any of them, and
edits each alone.

**Why this priority**: Showing how a system changes step by step is the tool's distinguishing use, but each snapshot is already a full diagram.

**Independent Test**: Make three snapshots, select the first, make a new one, check it copies
the first, edit it, check the other three did not change; rename one, delete one.

**Acceptance Scenarios**:

1. **Given** snapshots 1, 2, 3 with snapshot 1 selected, **When** the user makes a new snapshot, **Then** a copy of snapshot 1 is added at the right end, named `snapshot_4`, and is selected.
2. **Given** several snapshots, **When** the user edits the selected one, **Then** its thumbnail updates and no other snapshot changes.
3. **Given** more thumbnails than fit, **When** the strip overflows, **Then** it scrolls sideways and the selected thumbnail is in view.
4. **Given** a snapshot, **When** the user renames it, **Then** the new name shows under its thumbnail and in the saved file.
5. **Given** one snapshot only, **When** the user tries to delete it, **Then** nothing is deleted and the control shows it cannot be.
6. **Given** a snapshot with an associated file, **When** the user clicks the file's name at its thumbnail or presses the hotkey, **Then** that file is open in the user's editor in a new window.

---

### User Story 6 - Export a picture (Priority: P6)

A user exports the snapshot on screen as an SVG or a PNG to put in a document.

**Why this priority**: The last step of the workflow; a screenshot is a workable stand-in until then.

**Independent Test**: Export one snapshot both ways, open both files, compare with the page.

**Acceptance Scenarios**:

1. **Given** a shown snapshot with a selection, **When** the user exports SVG or PNG, **Then** the file shows the whole page with the same elements, colors and stacking, and no selection marks or handles.
2. **Given** several snapshots, **When** the user exports, **Then** only the shown snapshot is in the file and the file name carries the diagram and snapshot names.

---

### Edge Cases

- A box or line drag shorter than 4 units creates nothing; a text confirmed empty creates nothing.
- Deleting a box frees the ends attached to it; the lines stay where they are.
- A line moved by itself keeps its attachments: its attached ends stay on their boxes and the rest of it moves.
- A duplicated line's end is attached to the copy of its box when that box was duplicated with it, else to the same box as the original.
- A marquee wholly inside a box, touching nothing else, selects nothing.
- A file that is missing, or an editor that does not start, gives a message; the tool never says a file opened when it did not.
- A box cannot be resized below 8 × 8; no move or resize can put an element wholly off the page.
- Single-key hotkeys do nothing while the user is typing in a text or a field.
- Removing a palette color that elements use leaves those elements unchanged; the last palette color cannot be removed.
- Undoing a change made in another snapshot shows that snapshot.
- Saving under a name that exists asks before replacing; a rename to an empty or already-used snapshot name is refused.
- Text, a label or an element that hangs past the page edge is clipped on screen, in thumbnails and in exports.

## Requirements *(mandatory)*

### Functional Requirements

**Layout and tools**

- **FR-001**: The view MUST show a snapshot strip across the top, a palette at the left with the tools below it, a fixed-size page taking most of the view, an edit pane at the right that has content only while elements are selected, and a status bar.
- **FR-002**: The page MUST always be shown whole, with no pan and no zoom, and MUST NOT shift when the edit pane fills or empties.
- **FR-003**: There MUST be five tools (box, text, line, brush, move/select); exactly one is active and visibly marked; move is active at start.
- **FR-004**: Choosing a tool, by control or hotkey, MUST clear the selection.
- **FR-005**: A newly drawn box, line or text MUST stay selected and the tool MUST become move; the brush tool MUST stay active after a stroke.
- **FR-006**: New elements MUST use the current color and these defaults: draw width 6, text bold at size 38, line label size 21.

**Elements**

- **FR-007**: A snapshot's content MUST be a list of elements of four kinds (box, line, text, brush stroke); there is no pixel editing.
- **FR-008**: Users MUST be able to select by click (replace), shift-click (toggle) and marquee (dragging from empty page; shift adds), and to select all and deselect all. A marquee MUST select every element it touches, except that a box is selected only when the marquee overlaps its border, so what is inside a box can be selected without the box.
- **FR-009**: Users MUST be able to move the selection (by drag, or `g` then confirm/cancel), duplicate it (Shift+D), delete it, edit a text in place, and resize a single selected box by edge handles (one axis) and corner handles (both axes, independently).
- **FR-010**: Stacking from top to bottom MUST be: text, line labels, lines, brush strokes, boxes; within a kind the latest added is on top. Clicks pick the topmost element under the pointer.
- **FR-011**: Every element MUST be drawn with a thin white edge so it reads as passing over what is beneath. For a line the edge MUST run along the shaft and around the head as one solid shape, and not across the start; a head attached to a box MUST sit on the box's border so the white visibly cuts into it.

**Lines**

- **FR-012**: A line MUST be one curve segment, created straight, with a rounded start and at its end an open-chevron arrow head (two barbs, not a filled triangle). Selected alone it MUST show two end handles and two curve handles; Shift+S MUST straighten the selected line.
- **FR-013**: A dropped line end MUST attach to the box whose border is nearest, if that border is within about 24 units, from inside or outside, and MUST be placed on it; otherwise the end is free, whether or not it lies inside a box. Attachment MUST change only when the user drags that end (on creation or later); nothing re-points a line automatically.
- **FR-014**: An attached end MUST keep its place on the box's border when the box is moved or resized, with its curve handle moving along.
- **FR-015**: While an end is dragged, the box it would attach to MUST be outlined; an attached end's handle MUST look different from a free one; with one line selected, its boxes MUST be outlined and tagged "from" and "to".
- **FR-016**: With one line selected and Shift held, only the two end handles MUST show, and dragging one MUST rotate and scale the whole line about its other end; a visible hint MUST tell the user so whenever one line is selected.
- **FR-017**: A line MUST have a kickback toggle that adds a small arrow near its end, parallel to the line and pointing back toward the start, whose head is half a chevron: one barb, on the side away from the line.
- **FR-018**: A line MUST be able to carry one label: text in a box of the line's color, joined by a thin connector to a point near the line's end. The label MUST be draggable without moving the line, MUST travel with the line when the line moves, and MUST disappear when its text is emptied.
- **FR-019**: A line MUST be able to point at a file on disk. Its label is then underlined, and shift-clicking the label or a hotkey MUST open that file in the user's editor in a new window. The tool MUST report success only when the editor has really opened the file, and MUST say so when it has not.

**Edit pane**

- **FR-020**: The edit pane MUST show exactly the properties every selected element has: color for all; width for boxes, lines and strokes; text and font size for text; kickback, label text, label size and file for lines.
- **FR-021**: A change in the edit pane MUST apply to every selected element; a property whose values differ across the selection MUST be shown as mixed.

**Colors**

- **FR-022**: A new diagram's palette MUST hold about ten colors, black and white first; users MUST be able to add a color by four sliders (hue, luminosity, chroma, alpha) with a live preview, and to edit or remove any color but the last.
- **FR-023**: Clicking a swatch, or pressing the number key of one of the first ten, MUST set the current color and recolor the selection.

**Snapshots**

- **FR-024**: The strip MUST show one live thumbnail per snapshot, oldest left and newest right, with its name, the selected one marked, scrolling sideways on overflow.
- **FR-025**: "New snapshot" MUST copy the selected snapshot into a new one at the right end and select it; the default name is `snapshot_<index>`.
- **FR-026**: Selecting a snapshot MUST show it on the page; edits MUST change that snapshot only.
- **FR-027**: Users MUST be able to rename any snapshot and delete any snapshot except the only one left.
- **FR-028**: A snapshot MUST be able to have an associated file, named at its thumbnail and opened the same way as a line's (FR-019).

**State**

- **FR-029**: Users MUST be able to start a new diagram, save the diagram under a name and open a saved one; one file holds all snapshots and the palette.
- **FR-030**: The tool MUST be startable on a folder of diagrams or directly on one diagram file.
- **FR-031**: The file MUST be plain text a person or an LLM can read and edit, and MUST record for each line the box it comes from and the box it goes to (or that the end is free), and the file a line or snapshot points at.
- **FR-032**: A file saved by any earlier version MUST open in every later version.
- **FR-033**: Every change to the diagram (elements, palette, snapshots) MUST be one undo step and MUST be redoable; a whole drag or slider move is one step; selection and tool changes are not steps.
- **FR-034**: The tool MUST show when there are unsaved changes and MUST ask before dropping them.
- **FR-035**: Users MUST be able to export the shown snapshot as SVG and as PNG: the whole page as shown, no interface marks.

**Controls and look**

- **FR-036**: Select and move MUST follow Blender conventions: left click selects, shift extends, `a` selects all, `g` grabs (click or Enter confirms, Esc or right click cancels), `x` deletes.
- **FR-037**: Every action MUST have both a hotkey and a visible control, and each control MUST show its hotkey.
- **FR-038**: `?` MUST show the complete key list, split into titled sections: file, tools, select, edit, colors, snapshots, line, view/help.
- **FR-039**: The status bar MUST show key hints for the current context (e.g. with a selection, that `g` moves and `x` deletes).
- **FR-040**: The tool MUST run in its own app window, not as a tab of a general-purpose browser, so that none of its hotkeys is taken by anything else.
- **FR-041**: The interface around the page MUST NOT be much darker than the page: a lighter-than-usual dark theme, and the page a touch off-white.

### Key Entities

- **Diagram**: the thing saved as one file; has a name, a palette and an ordered list of snapshots (at least one).
- **Snapshot**: one complete version of the drawing; has a unique name, an ordered list of elements and optionally a file.
- **Element**: a box, line, text or brush stroke; has a kind, a color, a position and a place in the adding order.
- **Box**: a rectangle outline with a width; lines can attach to it; has an identity that lines refer to.
- **Line**: one curve segment (start, end and two curve points); width; kickback on/off; optional label (text, size, position); optional file; for each end, the box it is attached to or none.
- **Text**: a string at a point, with a font size.
- **Brush stroke**: a freehand path with a width.
- **Palette color**: hue, luminosity, chroma and alpha.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first-time user draws three boxes, joins them with two arrows and names each box in under 2 minutes without reading anything but the screen.
- **SC-002**: A diagram saved and reopened looks identical, in every snapshot, to what was saved.
- **SC-003**: After any move or resize of a box, 100% of the line ends attached to it are still on its border, and no end has changed the box it is attached to.
- **SC-004**: Given only the saved file, a reader (person or LLM) lists every box-to-box connection of a 10-box diagram correctly without using coordinates.
- **SC-005**: 100% of actions can be done with a visible control alone and with the keyboard alone, all their keys appear under `?`, and none of those keys is taken by anything outside the tool.
- **SC-006**: Any run of 50 mixed changes can be undone to the starting state and redone to the final state with no difference.
- **SC-007**: With 200 elements in a snapshot and 30 snapshots, drawing, dragging and switching snapshots respond within 100 ms.
- **SC-008**: An exported SVG and PNG show the same elements, positions, colors and stacking as the page.
- **SC-009**: 100% of file opens end with the file on screen in the editor or with a failure message; none reports an open that did not happen.

## Assumptions

**Page and drawing**

- The page is 1600 × 900 units; it is scaled as a whole to fit the window (this is not user zoom). All sizes here are page units. PNG export is 1600 × 900 pixels.
- The page is the same touch-off-white on screen, in thumbnails and in exports; the elements' edges are pure white.
- A box is an outline with an empty interior and no text of its own; names are text elements put on top. It is picked by its border (dragging from inside a box starts a marquee). Fill is not in this version.
- The white edge is 2 units wide. Text is one fixed sans-serif face, always bold.
- The text tool places text on click; Enter confirms, Shift+Enter starts a new line, Esc confirms too. Double-click or Enter on a selected text edits it.
- New elements always start from the defaults (width 6, size 38); there is no "current width".
- The kickback arrow is added beside the line; the main arrow head stays.
- A label's box is filled with the line's color and its text is black or white, whichever reads better. A label belongs to its line: clicking it selects the line, deleting the line deletes it.
- Duplicate works like a grab: the copies follow the pointer, confirming drops and selects them, cancelling leaves nothing. Copy and paste are not in this version.

**Files a line or snapshot points at**

- The file is given as a path (a relative one is from the diagram's folder). A line with a file and no label text shows the file's name as its label.
- The user's editor is emacs, opened in a new terminal window, as the product owner named it.

**Colors**

- Elements carry their own color. Editing or removing a palette color changes the palette only, never existing elements, so snapshots stay independent. Recoloring is done by selecting and picking a swatch.
- Default palette: black, white, gray, red, orange, green, blue, purple, light yellow, light blue. The palette belongs to the diagram, not to a snapshot.

**Snapshots and state**

- `snapshot_<index>` counts from 1 and never reuses a number in a diagram. Names are unique and not empty. Deleting a snapshot selects its right neighbor, else its left.
- Switching snapshots clears the selection. There is one undo history for the whole diagram; it is not saved in the file and is cleared on open.
- Saving is explicit (no autosave). Diagrams live by name in the folder the tool was started on (for a file, that file's folder); where exported files land is decided at planning.
- `x` deletes without asking, since undo covers it.

**Controls**

- "Action" means a command. Pointer gestures (drawing, dragging handles, sliders) need no key twin, apart from move (`g`).
- Starting key map, to be completed at planning so it covers every action: tools `b` box, `t` text, `l` line, `p` brush, `v` move; `a` / `alt+a` select all / none; `g` grab; `shift+d` duplicate; `x` or Delete delete; `k` kickback; `shift+s` straighten; Enter edit text or label; `f` / `o` set / open a line's file, `shift+f` / `shift+o` the snapshot's; `n` new snapshot; `[` `]` previous / next snapshot; F2 rename snapshot; `1`-`9`, `0` pick swatch 1-10; `ctrl+z` / `ctrl+shift+z` undo / redo; `ctrl+s` save; `ctrl+o` open; `?` key list.

**Environment**

- One user, one local machine, mouse and keyboard, a desktop-size window. No accounts, no network.
- One interface theme (the lighter dark of FR-041); a light variant is not required. Diagram colors come only from the palette.
- Out of scope: pan/zoom or infinite canvas, layers, snapping, collaboration, accounts, copy/paste, and rotate/scale other than a line's Shift-drag (FR-016).

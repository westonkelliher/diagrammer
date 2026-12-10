// created: 2026-12-09, last_edited: 2026-12-10, author: claude
// note: not reviewed by weston. The driver pattern of stocker (~/dev/grim/vibes/stocker/about_driver_event_handlers.txt, specs/driver.ts), under the name of its surface:
// > 30-Nov-2026 [proc2 RULINGS.md] and dont name any module "Driver". you can have Gui and Llm be the two surfaces on the backend CE
// > 09-Dec-2026 keep most state as backend state including eg undo and redo and probably even like whats selected and whatnot.
// > 09-Dec-2026 not *all* state in the backend. for example sliders and sizing while dragging should be frontend. like pretty much anything where state changes for every pixel the mouse is registered as moving (like click drag) can be frontend state
// > 09-Dec-2026 [asked whether selecting stays out of undo] 4 no.
// claude: so the selection is Diagram's (recorded with every undo step), and an event here is what a gesture ends in, never a step of it: the page drags a box in its own guiState and sends one move_selection when the button is let go
// note: 09-Dec fewer modules (vibes/TODO_reduce_modules.md): the tool and color in hand were the module Tools, the clipboard (+inc1) the module Clipboard; they are Gui's own state now. No event and nothing of the vsj changed
// note: 09-Dec weston dropped increment 1 (v1 parity: "we don't need v1 parity"). What full/specs marks +inc1 is not planned and is never cut into specs/ (tools/cut_core.py)

/**** Gui ****/
/* .description: the page's verbs: one mut per event the page can fire (.endpoint; the web server has a route for each and fires the rest itself), and the reads the server makes right after. It is one of the two surfaces of the diagrammer (Llm is the other); both are over Diagram. It holds what a person's session has beyond the diagram: the tool in hand and the color new elements are drawn in (the move tool and black at first), and the Vsj; the selection is Diagram's. An event names what a finished gesture did (a drag let go, a key pressed, text committed), and it calls at most one step of Diagram, so one event that changes the diagram or the selection is one undo step. The tool and the color in hand are never undone. Every event ends the same way, called "it answers" below, after its own calls (a notif included) and in this order: Vsj.show_file (Diagram.file_path, is_dirty), Vsj.show_history (Diagram.can_undo, can_redo, undo_label, redo_label), Vsj.show_snapshots (Diagram.snapshots, current_snapshot, and Diagram.snapshot_svg of each), Vsj.show_palette (Diagram.palette, state.color), Vsj.show_tool (state.tool), Vsj.show_canvas (Diagram.page, elements, selected); then pending_diff becomes Vsj.get_diff() and Vsj.settle_diff() is called. The .uses of an event lists these too. What a person can run into (a file that is no diagram, nothing to undo, a name that cannot be a file) is told with Vsj.notify and changes nothing else; an err is always a bug in the page or here. A notif's kind: "danger" when something could not be done for a reason outside the person's control or a wrong input (cannot open, not a file name, an error from outside), "done" for "saved <path>", "info" for the rest ("nothing to undo", "nothing to redo", "no file yet: save as"). The outside world (writing a file, listing the directory) is reached through external.ts by sender and receiver (fs_write: sent { path, content }, answered by saved(path, error); fs_list: sent { dir }, answered by diagrams_listed(files, error); error is null when it worked); reading a diagram is the fixture pattern: the web server puts the path and the hash of the file's content in the event. Its own state: the stashed diff, the diagrams' directory, the tool and the color in hand. */
// +inc1: it also holds the clipboard, never undone: what was copied and the snapshot it was copied in (a paste into that same snapshot lands 20px down and right, into another one in place)
// +inc3: six more events and two more answers of the outside world. swing_line is the end of a drag of a line's end with Shift held: the whole line stretches and swings about its other end (Shapes.swung), one undo step. straighten_line makes a line the straight line between its two ends (Shift+S; 09-Dec, vibes/TODO_followup_attach_hotkeys.md), one undo step. export writes the snapshot shown as a picture (svg or png: external.ts writes the file and rasters the png, sender and receiver "export_picture": external.ts has a function of that name, and export is no name for one). set_label and set_file give a line a label and a file to point at: one undo step each, over Diagram.set_prop, the one thing pulled in from the dropped +inc1 (without its edit pane, the page asks in a dialog of one field). open_pointed_file opens the file a line points at in emacs (sender and receiver "open_file"). What a sender sends can be read without sending it (export_path, pointed_file), so a test pins it. Nothing new in the vsj's shape: a line of canvas.elements carries file, and file._events and canvas._events name the new events
// +inc3: three more events, 09-Dec (vibes/TODO_followup_attach_hotkeys.md), pulled in from the dropped +inc1: add_color, change_color, remove_color change the palette, one undo step each. What the user is choosing while the color dialog is open (the hex typed so far, a slider in motion) is the page's guiState; only the color that was confirmed comes here. Nothing new in the vsj's shape: palette._events names the three
// +inc5: one more event, delete_snapshot (09-Dec weston: "make sure we can delete a snapshot"; +inc1's, as v1 had it): one undo step; the last snapshot stays. snapshots._events names it
// +inc7: one more event, duplicate_selection (weston, 10-Dec: "also make shift-d duplicate like the prototype"): v1's S-d, from the dropped +inc1. The page grabs ghost copies of the selection; a grab confirmed is one undo step (Diagram.duplicate), a grab cancelled sends nothing. canvas._events names it
// +inc6: two more events (weston, 09-Dec: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)"). set_snapshot_file makes a snapshot point at a file: one undo step, over Diagram.set_snapshot_file (the page asks in a dialog of one field, S-f for the snapshot shown). open_snapshot_file opens it in emacs: one more sender of "open_file", answered by pointed_file_opened as a line's file is; what it sends can be read without sending it (snapshot_file). In the vsj: a thumbnail carries file (specs/vsj.ts, SnapThumb), and snapshots._events names the two
// +inc5: four more events, for weston's brainstorm (09-Dec: "following initial_brainstorm.txt is a requirement"; vibes/TODO_plus5_brainstorm.md), from the dropped +inc1. set_prop is the edit pane's: the pane on the right of the canvas has only the properties that every selected element has (Shapes.fields of them; the page's, drawn from the vsj's canvas: nothing of it is in the vsj), and a control committed is one undo step. toggle_kickback (k) turns a line's kickback arrow on or off. move_label is the end of a drag of a line's label: it moves, the line does not. rename_snapshot names a snapshot. Nothing new in the vsj's shape: canvas._events and snapshots._events name the four. The color dialog gets the brainstorm's four sliders (specs/vsj.ts, PaletteBar): its math is Shapes' (from_oklch, to_oklch), the page's copy; the events are add_color and change_color as before
// +inc2: no new event and nothing new in the vsj's shape. Lines know their boxes (specs/links.ts) inside the events there are: add_line and set_line_point put an end on the box it is let go on; move_selection, resize_box, add_box and delete_selection change the lines on those boxes in the same step, so the event's diff holds the box and the lines that followed it, and one undo takes both back. A line of canvas.elements carries from_box and to_box. What the page does while the gesture is still in progress (the arrows of a box being dragged, the box an end would land on) is its own, drawn with its copy of Links
import { type Vsj, type JsonPatch, type DiagramFileInfo, type Tool } from "./vsj.js";
import { type Point } from "./bezier.js";
import { type Hex, type ElementId, type LinePoint, type Stroke } from "./shapes.js";
import { type SnapshotId } from "./doc.js";
import { type SelectMode } from "./selection.js";
import { type Path, type Sha256 } from "./diagram.js";
import { type Element } from "./shapes.js";   // +inc1
import { type PropName, type PropValue } from "./doc.js";   // +inc5

/*** state ***/
// the diff produced by the most recent event (state.working vs state.base before it settled)
var pending_diff: JsonPatch = [];
// where diagrams are listed and saved: given by startup
var dir: Path = "";
// in hand: never undone
var tool: Tool = "move";
var color: Hex = "#000000";   // the color new elements are drawn in: one of the palette's when it was taken. An undo or redo that changes the palette leaves it as it is (it is never undone): it can then be a color no swatch has, until another is taken
var clipboard: Element[] = [];   // +inc1: what was copied; [] when nothing was
var clipboard_from: SnapshotId | null = null;   // +inc1: the snapshot it was copied in

/*** child_modules ***/
/* @child Vsj vsj.ts */
/* @child Diagram diagram.ts */

/*** protos ***/
interface _interface {

    /** standard **/
    // every surface in the driver pattern has these

    get_pending_diff(): JsonPatch;
    /* .returns: state.pending_diff */

    get_full_vsj(): Vsj;
    /* .returns: Vsj.get_full_vsj() */
    /* .uses: Vsj.get_full_vsj */

    page_load();
    /* .endpoint */
    /* .effect: brings the Vsj up to the modules (the six Vsj.show_* of "it answers", in that order) and settles without stashing a diff (the page gets get_full_vsj) */
    /* .uses: Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.settle_diff */
    /* .details: a reload of the page loses nothing: the diagram, its history and the selection are here */

    startup(dir: Path);
    /* .effect: state.dir becomes <dir>; a new diagram is started (Diagram.new_diagram) */
    /* .details: the boot event: the web server fires it once when it starts listening */
    /* .uses: Diagram.new_diagram */

    /** tool and color: never undone **/

    take_tool(tool: Tool);
    /* .endpoint */
    /* .effect: state.tool becomes <tool> and nothing is selected (deselecting is one undo step when something was; the tool does not come back with it); it answers */
    /* .uses: Vsj.is_event_allowed Diagram.select Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; <tool> is not a Tool */

    pick_color(index: number);
    /* .endpoint */
    /* .effect: state.color becomes the palette's color at <index>; it answers */
    // +inc1: when elements are selected they get that color too (one step, as set_prop)
    /* .uses: Vsj.is_event_allowed Diagram.palette Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; no color at <index> */

    /** selecting: one undo step when the selection changes, none when it does not **/

    select(ids: ElementId[], mode: SelectMode);
    /* .endpoint */
    /* .effect: changes the selection by <mode> (Diagram.select); it answers */
    /* .details: a click on an element is set [id]; a shift click toggle [id]; a click on the empty page set [] */
    /* .uses: Vsj.is_event_allowed Diagram.select Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; one of <ids> is not in the current snapshot */

    select_touching(x: number, y: number, w: number, h: number, mode: SelectMode);
    /* .endpoint */
    /* .effect: changes the selection by <mode> with the elements a marquee of that rect selects (Diagram.ids_touching); it answers */
    /* .details: the end of a marquee drag; the marquee itself is the page's */
    /* .uses: Vsj.is_event_allowed Diagram.ids_touching Diagram.select Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; <mode> is toggle */

    select_all();
    /* .endpoint */
    /* .effect: every element of the current snapshot is selected; it answers */
    /* .uses: Vsj.is_event_allowed Diagram.elements Diagram.select Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    /** drawing and changing: each is one undo step **/

    add_box(x: number, y: number, w: number, h: number);
    /* .endpoint */
    /* .effect: adds a box in state.color; it alone is selected and state.tool becomes "move"; it answers */
    /* .details: the end of a drag with the box tool; a press without a drag sends nothing (the backend would take a box of no size). weston's brainstorm: "after drawing a box or line it stays selected (tool switches to move)" */
    /* .uses: Vsj.is_event_allowed Diagram.add_box Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; what Diagram.add_box refuses */

    add_line(p0: Point, p3: Point);
    /* .endpoint */
    /* .effect: adds a straight line from <p0> to <p3> in state.color; it alone is selected and state.tool becomes "move"; it answers */
    /* .details: the end of a drag with the line tool; a press without a drag sends nothing (the backend would take a line of no length) */
    /* .uses: Vsj.is_event_allowed Diagram.add_line Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    add_brush(points: Stroke);
    /* .endpoint */
    /* .effect: adds a brush stroke in state.color; state.tool stays as it is (the brush) and nothing is selected; it answers */
    /* .details: the end of a stroke: the page collects the points */
    /* .uses: Vsj.is_event_allowed Diagram.add_brush Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; <points> is empty */

    add_text(x: number, y: number, text: string);
    /* .endpoint */
    /* .effect: adds a text with its top left at <x>, <y> in state.color, and it alone is selected; an empty or all-whitespace <text> adds nothing. It answers */
    /* .details: what was typed at a click with the text tool, sent when the typing ends: a text element exists only once it has text */
    /* .uses: Vsj.is_event_allowed Diagram.add_text Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    move_selection(dx: number, dy: number);
    /* .endpoint */
    /* .effect: shifts the selected elements by <dx>, <dy>; with nothing selected, or both 0, nothing changes. It answers */
    /* .details: the end of a drag of the selection, or of a grab (g) confirmed; a grab cancelled sends nothing */
    /* .details: the key hint (09-Dec weston: "it is not currently clear that g is to move"; the keys are shown "so I don't forget"). The status bar has one place for the keys of what is going on, and it is the first thing in it: right after the key context chip, on the left, in the text color at 13px, in a bar 32px high (it was the last thing on the right, 11px in a bar of 26px: easy to miss). Each key is a key badge (the key as the page's badges show it, so a rebound key shows) followed by a plain verb, with " · " between. With the move tool, something selected and nothing else going on (no grab, no typing, no dialog, no box-select armed): "g move · x delete". Exactly one text selected: then "TAB edit text". Exactly one line selected (the key context line): then "TAB edit label · f set file · o open file (only when it points at one) · S-s straighten · Shift swing: drag an end". With Shift held on that line the Shift badge is lit (the class "on") and the hint is "Shift swing: drag an end · S-s straighten". Nothing selected: no hint. A grab, typing and an armed box-select show their own keys in this same place, as they did. When the bar is too narrow the hint is the last to give way: what is right of it (tool, count, last key) is cut first */
    /* .details: the hint names the duplicate too: with the move tool, something selected and nothing else going on it begins "g move · S-d duplicate · x delete" (each key as the page's badges show it) */   // +inc7
    /* .uses: Vsj.is_event_allowed Diagram.selected Diagram.move Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    resize_box(id: ElementId, x: number, y: number, w: number, h: number);
    /* .endpoint */
    /* .effect: the box <id> gets that rect; it answers */
    /* .details: the end of a drag of one of its corner handles */
    /* .uses: Vsj.is_event_allowed Diagram.resize_box Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; what Diagram.resize_box refuses */

    set_line_point(id: ElementId, point: LinePoint, x: number, y: number);
    /* .endpoint */
    /* .effect: <point> of the line <id> is put at <x>, <y> (an end takes its control point along); it answers */
    /* .details: the end of a drag of one of its four handles */
    /* .uses: Vsj.is_event_allowed Diagram.set_line_point Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; what Diagram.set_line_point refuses */

    set_text(id: ElementId, text: string);
    /* .endpoint */
    /* .effect: the text <id> gets <text>; an empty one removes it, and it is no longer selected. It answers */
    /* .uses: Vsj.is_event_allowed Diagram.set_text Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; what Diagram.set_text refuses */

    delete_selection();
    /* .endpoint */
    /* .effect: removes the selected elements and nothing is selected; with nothing selected nothing changes. It answers */
    /* .uses: Vsj.is_event_allowed Diagram.selected Diagram.remove Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    /** snapshots **/

    new_snapshot();
    /* .endpoint */
    /* .effect: a copy of the current snapshot becomes a new one, last in the row and current (one undo step); nothing is selected; it answers */
    /* .uses: Vsj.is_event_allowed Diagram.new_snapshot Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    select_snapshot(id: SnapshotId);
    /* .endpoint */
    /* .effect: <id> is the one shown and edited and nothing is selected (Diagram.select_snapshot: one undo step, none when <id> is already shown); it answers */
    /* .uses: Vsj.is_event_allowed Diagram.select_snapshot Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; no snapshot <id> */

    /** history **/

    undo();
    /* .endpoint */
    /* .effect: takes back the last step (Diagram.undo): the document, the snapshot shown and the selection are as before it. With nothing to undo: only a notif ("nothing to undo"). It answers */
    /* .uses: Vsj.is_event_allowed Diagram.can_undo Diagram.undo Vsj.notify Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    redo();
    /* .endpoint */
    /* .effect: makes the last undone step again (Diagram.redo): the document, the snapshot shown and the selection are as after it. With nothing to redo: only a notif ("nothing to redo"). It answers */
    /* .uses: Vsj.is_event_allowed Diagram.can_redo Diagram.redo Vsj.notify Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    /** files **/

    new_diagram();
    /* .endpoint */
    /* .effect: starts a new diagram (Diagram.new_diagram); nothing is selected, the move tool and the palette's first color are in hand; it answers */
    /* .details: the page asks before it sends this over unsaved work (file.dirty) */
    /* .uses: Vsj.is_event_allowed Diagram.new_diagram Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    load_diagram(diagram_fixture: Path, hash: Sha256);
    /* .endpoint */
    /* .effect: opens the diagram in the file <diagram_fixture> (Diagram.load_diagram); nothing is selected, the move tool is in hand, and the color in hand is kept when the palette has it, else the palette's first. A file that is not a diagram (Diagram.fixture_problem) changes nothing but the notif ("cannot open <name>: <why>", <name> the last part of <diagram_fixture> without ".json", <why> what fixture_problem gave). It answers */
    /* .details: the page sends only the name it picked from diagrams.files; the web server makes <diagram_fixture> (state.dir and the name) and <hash> (the sha256 of what the file holds at that moment), so the session log has a short line that replays against that same file */
    /* .uses: Vsj.is_event_allowed Diagram.fixture_problem Diagram.load_diagram Vsj.notify Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; what Diagram.fixture_problem refuses (the wrong fixture: no such file, the hash of another content, not JSON) */

    list_diagrams();
    /* .endpoint */
    /* .sends fs_list */
    /* .effect: sends { dir: state.dir } to external.ts, which answers diagrams_listed with the "*.json" files of that directory, newest first. Changes no state */
    /* .errors: if the vsj does not allow the event */

    diagrams_listed(files: DiagramFileInfo[], error: string | null);
    /* .receives fs_list */
    /* .effect: with <error> null (it worked) the vsj's diagrams become state.dir and <files> as given (external.ts gives them newest first); otherwise only a notif of <error>. It answers */
    /* .uses: Vsj.show_diagrams Vsj.notify Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */

    save();
    /* .endpoint */
    /* .sends fs_write */
    /* .effect: sends { path: the diagram's path, content: Diagram.file_text() } to external.ts, which writes the file and answers saved. A diagram with no path (never saved): nothing is sent, only a notif ("no file yet: save as"), and it answers */
    /* .uses: Vsj.is_event_allowed Diagram.file_path Diagram.file_text Vsj.notify Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    save_as(name: string);
    /* .endpoint */
    /* .sends fs_write */
    /* .effect: sends { path: "<state.dir>/<name>.json", content: Diagram.file_text() } to external.ts, which writes the file and answers saved. A file of that name that is already there is overwritten, as v1 did. A <name> that is not 1 to 100 of letters, digits, space, . _ - or starts with a dot: nothing is sent, only a notif ("not a file name: <name>"), and it answers */
    /* .uses: Vsj.is_event_allowed Diagram.file_text Vsj.notify Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    saved(path: Path, error: string | null);
    /* .receives fs_write */
    /* .effect: with <error> null (it worked) the diagram's path is <path> and it is not dirty (Diagram.mark_saved), with a notif "saved <path>"; otherwise only a notif of <error>. It answers */
    /* .details: the present counts as saved: nothing can come between a save and its answer (external.ts writes at once and calls back inside the send) */
    /* .uses: Diagram.mark_saved Vsj.notify Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */

    /** +inc1 (dropped): what else v1 could do (set_label and the palette's three events were here: they are +inc3's now; set_prop, move_label and toggle_kickback: +inc5's; duplicate_selection: +inc7's) **/

    step_width(by: number);
    /* .endpoint */
    /* .effect: every selected element's width goes up by <by> (1 to 24), a text's size by twice that (8 to 120) (one step); with nothing selected nothing changes. It answers */
    /* .errors: if the vsj does not allow the event */

    nudge(dx: number, dy: number);
    /* .endpoint */
    /* .effect: shifts the selected elements (Diagram.nudge: a run of nudges is one step); with nothing selected nothing changes. It answers */
    /* .errors: if the vsj does not allow the event */

    copy_selection();
    /* .endpoint */
    /* .effect: state.clipboard becomes copies of the selected elements (Diagram.elements_by_id) and state.clipboard_from the current snapshot, with a notif "copied <n>"; with nothing selected nothing changes, and the clipboard keeps what it held. It answers */
    /* .errors: if the vsj does not allow the event */

    paste();
    /* .endpoint */
    /* .effect: adds copies of state.clipboard (Diagram.put_copies), shifted by 20, 20 when the current snapshot is state.clipboard_from and by 0, 0 into another, and selects them (one step); an empty clipboard changes nothing. It answers */
    /* .errors: if the vsj does not allow the event */

    select_inverse();
    /* .endpoint */
    /* .effect: the selection becomes the elements that were not selected (one step, as select); it answers */
    /* .errors: if the vsj does not allow the event */

    /** +inc3: a whole line dragged by one end; a line made straight; export; a line's label and the file it points at; the palette changed **/

    swing_line(id: ElementId, end: "p0" | "p3", x: number, y: number);
    /* .endpoint */
    /* .effect: <end> of the line <id> is put at <x>, <y> and the whole line stretches and swings with it about its other end, which stays (Diagram.swing_line: one undo step, "swing line"). The end is on the box it is let go on, as with set_line_point. It answers */
    /* .details: 09-Dec weston. The end of a drag of an end's handle with Shift held. The page: while exactly one line is selected and Shift is down, the two control point handles and their guide lines are not drawn (only the ends can be taken); a drag of an end's handle then shows Shapes.swung of the line as it was when the drag began, with the box the end would land on outlined and its handle filled as for any end, and lets go into this event with the place rounded to one decimal. Shift is read as the drag goes, as it is for a square box: let go of before the mouse button, the drag is a plain drag of that end again and ends in set_line_point. Shift down and the drag are the page's guiState; nothing of them comes here but this event. What else Shift does is as it was (a click on an element adds it to the selection or takes it out, a marquee adds, a box is drawn square, a click on a label that points at a file opens it): none of those is a drag of a handle */
    /* .details: so that it is not forgotten, the key hint in the status bar names it while exactly one line is selected: a key badge "Shift" and "swing: drag an end", lit while Shift is down (move_selection has the whole hint: where it is and what else it names) */
    /* .uses: Vsj.is_event_allowed Diagram.swing_line Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; what Diagram.swing_line refuses */

    straighten_line(id: ElementId);
    /* .endpoint */
    /* .effect: the line <id> becomes the straight line between its two ends (Diagram.straighten_line: one undo step, "straighten line"; none when it is straight already). Its ends stay where they are, on their boxes or free, and its label and file are as they were. It answers */
    /* .details: 09-Dec weston. S-s (Shift+S) with exactly one line selected, the key context line; the command straighten-line. No event there was can carry it: set_line_point moves one point, so two of them would be two undo steps. S-s is free: C-s and C-S-s (save, save as) are other chords, S-n is the new snapshot, and nothing else has Shift and s. The key hint names it (move_selection) */
    /* .uses: Vsj.is_event_allowed Diagram.straighten_line Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; what Diagram.straighten_line refuses */

    export(format: "svg" | "png", paper: Hex);
    /* .endpoint */
    /* .sends export_picture */
    /* .effect: sends { path: export_path(<format>), svg: Diagram.export_svg of the snapshot shown on <paper>, format: <format>, w, h: Diagram.page } to external.ts, which writes the picture and answers exported. A picture of that name that is already there is overwritten. Changes no state */
    /* .details: what is exported is the whole page of the snapshot shown, as the canvas shows it without what the application lays over it (Diagram.export_svg). <paper> is the paper the page shows, from its theme file (--page; the edges of lines, boxes and text are in it too), so the one place that says what color the paper is stays the theme file, and a white element shows in the picture as it does on screen. svg: external.ts writes <svg> with the data of the font put into its <style> (DM Sans, regular and bold), so the file draws the same anywhere. png: it rasters that same svg with headless chrome, <w> x <h> pixels, and writes that. The page has a button for each beside Save, and C-e (png), C-S-e (svg) */
    /* .uses: Vsj.is_event_allowed Diagram.file_path Diagram.snapshots Diagram.current_snapshot Diagram.export_svg Diagram.page */
    /* .errors: if the vsj does not allow the event; <format> is neither "svg" nor "png"; <paper> is not a Hex */

    export_path(format: "svg" | "png"): Path;
    /* .returns: where export(<format>) writes: "<state.dir>/exports/<diagram>.<snapshot>.<format>". <diagram> is the name of the diagram's file without ".json", "untitled" for a diagram never saved; <snapshot> is the name of the snapshot shown, with every character a file name cannot have (save_as: what is not a letter, a digit, a space, "." "_" or "-") written as "_" ("/tmp/d/exports/egstagram.snapshot_0.png"; the snapshot "auth flow/v2" of pointed.json: "/tmp/d/exports/pointed.auth flow_v2.png") */
    /* .details: one file per snapshot and format, in a directory of its own beside the diagrams (the open dialog lists only the "*.json" of state.dir itself): exporting again after a change replaces the picture, so what refers to it stays right */
    /* .uses: Diagram.file_path Diagram.snapshots Diagram.current_snapshot */
    /* .errors: <format> is neither "svg" nor "png" */

    exported(path: Path, error: string | null);
    /* .receives export_picture */
    /* .effect: with <error> null (it worked) a notif "exported <path>" (done); otherwise a notif of <error> (danger). Nothing else changes: an export is no step and does not make the diagram dirty or clean. It answers */
    /* .uses: Vsj.notify Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */

    set_label(id: ElementId, text: string);
    /* .endpoint */
    /* .effect: the label of the line <id> becomes <text> with every line break in it a space and no space at either end (Diagram.set_prop: one undo step, "set label"; none when that is the label it has). "" takes the label away. It answers */
    /* .details: the page asks for the text in a dialog of one field, the label it has filled in: TAB with one line selected, or a double click on a line or its label. Where the label sits is not set here: beside the line (label_off null) unless the file gave it a place */
    /* .uses: Vsj.is_event_allowed Diagram.has_element Diagram.type_of Diagram.set_prop Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; <id> is not a line of the current snapshot */

    set_file(id: ElementId, path: string);
    /* .endpoint */
    /* .effect: the line <id> points at the file <path>, taken without the space at either end (Diagram.set_prop: one undo step, "set file"; none when it points there already). A blank <path>: it points at no file. It answers */
    /* .details: the page asks for the path in a dialog of one field, the path it has filled in: f with one line selected. The path is kept as it was typed: absolute, from "~", or from the directory of the diagram's file. Nothing looks whether there is such a file until it is opened (open_pointed_file). A line that points at a file shows it: its label is underlined, and with no label of its own the label is the file's name (Shapes.line_geom, label_text) */
    /* .uses: Vsj.is_event_allowed Diagram.has_element Diagram.type_of Diagram.set_prop Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; <id> is not a line of the current snapshot */

    open_pointed_file(id: ElementId);
    /* .endpoint */
    /* .sends open_file */
    /* .effect: sends pointed_file(<id>) to external.ts, which opens that file in emacs (a new terminal window) and answers pointed_file_opened. A line that points at no file: nothing is sent, only a notif ("this line points at no file", info), and it answers. Changes no state */
    /* .details: a shift click on the line's label, or o with the line selected. external.ts makes the path it opens: "~" at the start of <file> is the home directory; a <file> that is not absolute is taken from <base>. A file that is not there is not opened: it answers with the error "no such file: <the path it made>" */
    /* .uses: Vsj.is_event_allowed Diagram.has_element Diagram.type_of Diagram.elements Diagram.file_path Vsj.notify Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; <id> is not a line of the current snapshot */

    pointed_file(id: ElementId): { file: string, base: Path } | null;
    /* .returns: what open_pointed_file(<id>) sends: the line's file as it is stored, and the directory a path that is not absolute is taken from: that of the diagram's file (its path up to the last "/"; "." when it has none), state.dir for a diagram never saved. null when the line points at no file */
    /* .uses: Diagram.has_element Diagram.type_of Diagram.elements Diagram.file_path */
    /* .errors: <id> is not a line of the current snapshot */

    pointed_file_opened(path: Path, error: string | null);
    /* .receives open_file */
    /* .effect: with <error> null a notif "opened <path>" (info); otherwise a notif of <error> (danger). It answers */
    /* .uses: Vsj.notify Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */

    add_color(hex: Hex);
    /* .endpoint */
    /* .effect: <hex> goes last in the palette (Diagram.add_color: one undo step, "add color") and is the color in hand. It answers */
    /* .details: 09-Dec weston: "i cant edit the palette anymore?". The color dialog confirmed for a new color: a "+" tile after the last swatch, or S-c (v1's key). The dialog starts from the color in hand. No upper size: the keys 1 to 9 and 0 take the first ten swatches, one beyond them is taken by a click, and the rail scrolls */
    /* .uses: Vsj.is_event_allowed Diagram.add_color Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; <hex> is not a Hex */

    change_color(index: number, hex: Hex);
    /* .endpoint */
    /* .effect: the palette's color at <index> becomes <hex> (Diagram.change_color: one undo step, "change color"; none when it is that color already). When the color that was there was the one in hand, <hex> is in hand. It answers */
    /* .details: the color dialog confirmed for a swatch: a double click on the swatch, or M-c for the swatch of the color in hand (v1's key). What is drawn keeps its color: an element has its own copy of the color it was drawn in, so a changed swatch changes what is drawn next, not what is there */
    /* .uses: Vsj.is_event_allowed Diagram.palette Diagram.change_color Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; no color at <index>; <hex> is not a Hex */

    remove_color(index: number);
    /* .endpoint */
    /* .effect: takes the color at <index> out of the palette (Diagram.remove_color: one undo step, "remove color"). When it was the color in hand, the palette's first color is. The palette's only color is not removed: only a notif ("the palette needs at least one color", danger). It answers */
    /* .details: the Remove button of the color dialog of a swatch. What was drawn in that color keeps it. The swatches after it move up, and so do their keys */
    /* .uses: Vsj.is_event_allowed Diagram.palette Diagram.can_remove_color Vsj.notify Diagram.remove_color Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; no color at <index> */

    /** +inc5: the edit pane, the kickback toggle, a label moved, a snapshot renamed (weston's brainstorm, 09-Dec); a snapshot deleted (weston, 09-Dec) **/

    set_prop(prop: PropName, value: PropValue);
    /* .endpoint */
    /* .effect: sets <prop> on the selected elements to <value> (Diagram.set_prop of the selection: one undo step, "set <prop>"; none when every one of them had it already). A label is taken as set_label takes it (every line break a space, no space at either end), a file as set_file takes it (no space at either end; blank: null, no file). A color is also the color in hand, whether or not anything changed. A value that cannot be one (Diagram.prop_fits false, after the above): nothing changes but the notif "cannot set <prop> to <the value as JSON writes it>" (danger). It answers */
    /* .details: the edit pane (weston's brainstorm: "edit pane on the right, when an element is selected"; "has only properties mutual between all selected elements, so for example color is always there"). The page's own, drawn from the vsj's canvas: a column on the right of the canvas, 240px wide, there whatever is selected so the canvas does not change size as the selection does; the panel in it is shown only while something is selected (nothing selected: the column is empty). Its title is the type of the one element selected ("line") or "<n> elements", then one control per Field of Shapes.fields(the selected elements), in that order, each under the name of its property. color: the palette's swatches, the one equal to value marked (a value no swatch has is written beside them, mono; mixed: none marked, the word "mixed"); a click sends set_prop("color", that swatch's color). number (width, radius, size): a field with the number and a - and a + beside it; RET or leaving the field sends what is typed when it is a finite number (otherwise the field goes back to value), - and + send value - 1 and value + 1 within min..max (off when mixed or at the end); mixed: the field is empty, "mixed" its placeholder. enum (fill): one button per option, the value's lit; a click sends it. bool (dashed, bold, kickback): a toggle, on, off, or mixed (a dash); a click sends the other value, true when mixed. string (label): a one-line field; RET or leaving it sends what is typed; placeholder "no label" (mixed: "mixed"). path (file): the same in mono, placeholder "no file". A control whose property has a key shows its key cap beside the name: kickback k (toggle-kickback), and with one line selected label TAB (edit-label) and file f (edit-file). Typing in a field of the pane is guiState (the property and the text so far) in a key context of its own, "pane" (RET commits, ESC puts the field back and leaves it), so a letter typed there is no tool's key. Nothing is sent while a field is typed in or a number is being stepped through: only what is committed. The pane's colors are the theme file's; a swatch's color is document data, as in the palette */
    /* .uses: Vsj.is_event_allowed Diagram.selected Diagram.prop_fits Vsj.notify Diagram.set_prop Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; nothing is selected; what Diagram.prop_fits refuses (<prop> is not a PropName); what Diagram.set_prop refuses (none of the selected elements has <prop>: the pane shows only what all of them have) */

    toggle_kickback();
    /* .endpoint */
    /* .effect: every selected line gets kickback, or, when every one of them has it already, none of them has it (Diagram.set_prop of the selected lines: one undo step, "set kickback"). What else is selected is not touched. With no line selected nothing changes. It answers */
    /* .details: weston's brainstorm: "lines are one direction but you can toggle it to be kickback". The key k (v1's) in the canvas context, so with one line or with several; the kickback toggle of the edit pane shows its key cap. The pane's toggle sends set_prop("kickback", ...), this is the key's */
    /* .uses: Vsj.is_event_allowed Diagram.selected Diagram.type_of Diagram.elements Diagram.set_prop Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    move_label(id: ElementId, x: number, y: number);
    /* .endpoint */
    /* .effect: the label of the line <id> is put with its middle <x>, <y> from its anchor (Diagram.move_label: one undo step, "move label"; none when it is there already). The line does not move. It answers */
    /* .details: weston's brainstorm: "can reposition the label anywhere without moving the line". The page: a press on a line's label (the group "el lbl") selects its line, as before; a drag from there (more than 3px) moves the label alone, drawn as it goes (guiState: the drag, kind "label"), and letting go sends this with the offset where it was let go: the middle of the label's box minus Shapes.line_geom's label_anchor, each rounded to one decimal. Let go without a drag, nothing more is sent. A shift press on the label of a line that points at a file still opens it, and a double press still opens the label dialog: neither is a drag */
    /* .uses: Vsj.is_event_allowed Diagram.move_label Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; what Diagram.move_label refuses */

    rename_snapshot(id: SnapshotId, name: string);
    /* .endpoint */
    /* .effect: the snapshot <id> is named <name>, with every line break in it a space and no space at either end (Diagram.rename_snapshot: one undo step, "rename snapshot"; none when that is its name). A name that is then empty: nothing changes but the notif "a snapshot needs a name" (danger). It answers */
    /* .details: weston's brainstorm: "snapshots are named snapshot_<index> by default, but can rename". The page: a double click on a thumbnail's name, or F2 (v1's key, in the canvas context) for the snapshot shown, opens a dialog of one field (kind "snapshot"), "snapshot name", filled with the name it has and selected; RET or Rename sends this, ESC sends nothing. Any snapshot can be renamed, not only the one shown, and renaming does not show it */
    /* .uses: Vsj.is_event_allowed Diagram.has_snapshot Vsj.notify Diagram.rename_snapshot Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; no snapshot <id> */

    delete_snapshot(id: SnapshotId);
    /* .endpoint */
    /* .effect: the snapshot <id> is taken out of the row (Diagram.delete_snapshot: one undo step, "delete snapshot"; the diagram is dirty). When it was the one shown, its neighbour is shown (the one after it, or the one before it when it was the last) and nothing is selected. The last snapshot is not deleted (Diagram.can_delete_snapshot false): nothing changes but the notif "the last snapshot cannot be deleted" (danger, v1's words). It answers */
    /* .details: 09-Dec weston: "make sure we can delete a snapshot". The page: an × on the thumbnail of the snapshot shown, while there is more than one, with the key cap of delete-snapshot beside it; or S-<delete> (v1's key, the canvas context: the snapshots section of the keybind list). Either sends this for the snapshot shown. No question first, as v1 asked: undo brings it back */
    /* .uses: Vsj.is_event_allowed Diagram.has_snapshot Diagram.can_delete_snapshot Vsj.notify Diagram.delete_snapshot Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; no snapshot <id> */

    /** +inc6: a snapshot points at a file (weston, 09-Dec: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)") **/

    set_snapshot_file(id: SnapshotId, path: string);
    /* .endpoint */
    /* .effect: the snapshot <id> points at the file <path>, taken without the space at either end (Diagram.set_snapshot_file: one undo step, "set snapshot file"; none when it points there already). A blank <path>: it points at no file. It answers */
    /* .details: as set_file is for a line. The page asks for the path in a dialog of one field, the path it has filled in: S-f for the snapshot shown (specs/vsj.ts, SnapStrip). The path is kept as it was typed: absolute, from "~", or from the directory of the diagram's file. Nothing looks whether there is such a file until it is opened (open_snapshot_file). Any snapshot can be given a file, not only the one shown, and giving it one does not show it. A snapshot that points at a file shows it: the file's name under its thumbnail's name */
    /* .uses: Vsj.is_event_allowed Diagram.has_snapshot Diagram.set_snapshot_file Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; no snapshot <id> */

    open_snapshot_file(id: SnapshotId);
    /* .endpoint */
    /* .sends open_file */
    /* .effect: sends snapshot_file(<id>) to external.ts, which opens that file in emacs (a new terminal window) and answers pointed_file_opened, as it does for a line's file (open_pointed_file: the same message, the same answer). A snapshot that points at no file: nothing is sent, only a notif ("this snapshot points at no file", info), and it answers. Changes no state */
    /* .details: a click on the file's name under a thumbnail, or S-o for the snapshot shown. external.ts makes the path it opens, as for a line: "~" at the start of <file> is the home directory; a <file> that is not absolute is taken from <base>. A file that is not there is not opened: it answers with the error "no such file: <the path it made>" */
    /* .uses: Vsj.is_event_allowed Diagram.has_snapshot Diagram.snapshots Diagram.file_path Vsj.notify Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; no snapshot <id> */

    snapshot_file(id: SnapshotId): { file: string, base: Path } | null;
    /* .returns: what open_snapshot_file(<id>) sends: the snapshot's file as it is stored, and the directory a path that is not absolute is taken from, the one pointed_file gives: that of the diagram's file (its path up to the last "/"; "." when it has none), state.dir for a diagram never saved. null when the snapshot points at no file */
    /* .uses: Diagram.has_snapshot Diagram.snapshots Diagram.file_path */
    /* .errors: no snapshot <id> */

    /** +inc7: the selection duplicated (weston, 10-Dec: "also make shift-d duplicate like the prototype") **/

    duplicate_selection(dx: number, dy: number);
    /* .endpoint */
    /* .effect: adds copies of the selected elements shifted by <dx>, <dy>, and the copies alone are selected (Diagram.duplicate of the selection: one undo step, "duplicate 1 element" or "duplicate <n> elements"). With nothing selected nothing changes. The tool in hand stays. It answers */
    /* .details: S-d (v1's key, the canvas context; v1: "duplicate and grab"). The page grabs ghost copies of the selection: they are drawn following the mouse, as a grab (g) moves the selection itself, x and y holding them to an axis, while the originals stay where they are. Confirming the grab (a click, RET, SPC) sends this with how far the copies were taken; cancelling it (ESC, the right button) sends nothing, so a duplicate that is cancelled leaves no copies and no step (v1 added the copies first and grabbed them after). Confirmed where it began, <dx> and <dy> are 0: the copies lie on their originals, selected */
    /* .uses: Vsj.is_event_allowed Diagram.selected Diagram.duplicate Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; what Diagram.duplicate refuses of <dx>, <dy> (not a finite number) */


    /** +inc8: the selection scaled (10-Dec weston: "scaling (also blender-like)") **/

    scale_selection(x: number, y: number, sx: number, sy: number);
    /* .endpoint */
    /* .effect: scales the selected elements about <x>, <y> by <sx> across and <sy> down (Diagram.scale: one undo step, "scale 1 element" or "scale <n> elements"); with nothing selected, or both 1, nothing changes. It answers */
    /* .details: s (Blender's key, the canvas context; the command scale): the page scales the selection about the middle of its bounds (the union of Shapes.bbox of each) by how much nearer to or further from that middle the mouse is than when s was pressed, x and y holding it to an axis (the other factor 1). It is drawn as it goes, with the lines on scaled boxes following. A click, RET or SPC confirms and sends this; ESC or the right button cancels and sends nothing. The key hint names it: "g move · s scale · S-d duplicate · x delete" */
    /* .uses: Vsj.is_event_allowed Diagram.selected Diagram.scale Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Vsj.show_tool Diagram.page Diagram.elements Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; <sx> or <sy> is not a number above 0 */

}

// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. The driver pattern of stocker (~/dev/grim/vibes/stocker/about_driver_event_handlers.txt, specs/driver.ts), under the name of its surface:
// > 30-Nov-2026 [proc2 RULINGS.md] and dont name any module "Driver". you can have Gui and Llm be the two surfaces on the backend CE
// > 09-Dec-2026 keep most state as backend state including eg undo and redo and probably even like whats selected and whatnot.
// > 09-Dec-2026 not *all* state in the backend. for example sliders and sizing while dragging should be frontend. like pretty much anything where state changes for every pixel the mouse is registered as moving (like click drag) can be frontend state
// > 09-Dec-2026 [asked whether selecting stays out of undo] 4 no.
// claude: so the selection is Diagram's (recorded with every undo step), and an event here is what a gesture ends in, never a step of it: the page drags a box in its own guiState and sends one move_selection when the button is let go

/**** Gui ****/
/* .description: the page's verbs: one mut per event the page can fire (.endpoint; the web server has a route for each and fires the rest itself), and the reads the server makes right after. It is one of the two surfaces of the diagrammer (Llm is the other); both are over Diagram. It holds what a person's session has beyond the diagram: the tool and color in hand (Tools) and the Vsj; the selection is Diagram's. An event names what a finished gesture did (a drag let go, a key pressed, text committed), and it calls at most one step of Diagram, so one event that changes the diagram or the selection is one undo step. The tool and the color in hand are never undone. Every event ends the same way, called "it answers" below, after its own calls (a notif included) and in this order: Vsj.show_file (Diagram.file_path, is_dirty), Vsj.show_history (Diagram.can_undo, can_redo, undo_label, redo_label), Vsj.show_snapshots (Diagram.snapshots, current_snapshot, and Diagram.snapshot_svg of each), Vsj.show_palette (Diagram.palette, Tools.color), Vsj.show_tool (Tools.tool), Vsj.show_canvas (Diagram.page, elements, selected); then pending_diff becomes Vsj.get_diff() and Vsj.settle_diff() is called. The .uses of an event lists these too. What a person can run into (a file that is no diagram, nothing to undo, a name that cannot be a file) is told with Vsj.notify and changes nothing else; an err is always a bug in the page or here. A notif's kind: "danger" when something could not be done for a reason outside the person's control or a wrong input (cannot open, not a file name, an error from outside), "done" for "saved <path>", "info" for the rest ("nothing to undo", "nothing to redo", "no file yet: save as"). The outside world (writing a file, listing the directory) is reached through external.ts by sender and receiver (fs_write: sent { path, content }, answered by saved(path, error); fs_list: sent { dir }, answered by diagrams_listed(files, error); error is null when it worked); reading a diagram is the fixture pattern: the web server puts the path and the hash of the file's content in the event. Its own state: the stashed diff and the diagrams' directory. */
import { type Vsj, type JsonPatch, type DiagramFileInfo } from "./vsj.js";
import { type Point } from "./bezier.js";
import { type Hex } from "./color.js";
import { type ElementId, type SnapshotId, type LinePoint, type Stroke } from "./elements.js";
import { type SelectMode } from "./selection.js";
import { type Tool } from "./tools.js";
import { type Path, type Sha256 } from "./fixture.js";
import { type PropName, type PropValue } from "./props.js";   // +inc1

/*** state ***/
// the diff produced by the most recent event (state.working vs state.base before it settled)
var pending_diff: JsonPatch = [];
// where diagrams are listed and saved: given by startup
var dir: Path = "";

/*** child_modules ***/
/* @child Vsj vsj.ts */
/* @child Diagram diagram.ts */
/* @child Tools tools.ts */
/* @child Clipboard clipboard.ts */   // +inc1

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
    /* .uses: Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.settle_diff */
    /* .details: a reload of the page loses nothing: the diagram, its history and the selection are here */

    startup(dir: Path);
    /* .effect: state.dir becomes <dir>; a new diagram is started (Diagram.new_diagram) */
    /* .details: the boot event: the web server fires it once when it starts listening */
    /* .uses: Diagram.new_diagram */

    /** tool and color: never undone **/

    take_tool(tool: Tool);
    /* .endpoint */
    /* .effect: <tool> is in hand and nothing is selected (deselecting is one undo step when something was; the tool does not come back with it); it answers */
    /* .uses: Vsj.is_event_allowed Tools.take Diagram.select Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; <tool> is not a Tool */

    pick_color(index: number);
    /* .endpoint */
    /* .effect: the palette's color at <index> is in hand; it answers. Since +inc1, when elements are selected they get that color too (one step, as set_prop) */
    /* .uses: Vsj.is_event_allowed Diagram.palette Tools.use_color Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; no color at <index> */

    /** selecting: one undo step when the selection changes, none when it does not **/

    select(ids: ElementId[], mode: SelectMode);
    /* .endpoint */
    /* .effect: changes the selection by <mode> (Diagram.select); it answers */
    /* .details: a click on an element is set [id]; a shift click toggle [id]; a click on the empty page set [] */
    /* .uses: Vsj.is_event_allowed Diagram.select Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; one of <ids> is not in the current snapshot */

    select_touching(x: number, y: number, w: number, h: number, mode: SelectMode);
    /* .endpoint */
    /* .effect: changes the selection by <mode> with the elements a marquee of that rect selects (Diagram.ids_touching); it answers */
    /* .details: the end of a marquee drag; the marquee itself is the page's */
    /* .uses: Vsj.is_event_allowed Diagram.ids_touching Diagram.select Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; <mode> is toggle */

    select_all();
    /* .endpoint */
    /* .effect: every element of the current snapshot is selected; it answers */
    /* .uses: Vsj.is_event_allowed Diagram.elements Diagram.select Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    /** drawing and changing: each is one undo step **/

    add_box(x: number, y: number, w: number, h: number);
    /* .endpoint */
    /* .effect: adds a box in the color in hand; it alone is selected and the move tool is in hand; it answers */
    /* .details: the end of a drag with the box tool; a press without a drag sends nothing (the backend would take a box of no size). weston's brainstorm: "after drawing a box or line it stays selected (tool switches to move)" */
    /* .uses: Vsj.is_event_allowed Tools.color Diagram.add_box Tools.take Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; what Diagram.add_box refuses */

    add_line(p0: Point, p3: Point);
    /* .endpoint */
    /* .effect: adds a straight line from <p0> to <p3> in the color in hand; it alone is selected and the move tool is in hand; it answers */
    /* .details: the end of a drag with the line tool; a press without a drag sends nothing (the backend would take a line of no length) */
    /* .uses: Vsj.is_event_allowed Tools.color Diagram.add_line Tools.take Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    add_brush(points: Stroke);
    /* .endpoint */
    /* .effect: adds a brush stroke in the color in hand; the brush stays in hand and nothing is selected; it answers */
    /* .details: the end of a stroke: the page collects the points */
    /* .uses: Vsj.is_event_allowed Tools.color Diagram.add_brush Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; <points> is empty */

    add_text(x: number, y: number, text: string);
    /* .endpoint */
    /* .effect: adds a text with its top left at <x>, <y> in the color in hand, and it alone is selected; an empty or all-whitespace <text> adds nothing. It answers */
    /* .details: what was typed at a click with the text tool, sent when the typing ends: a text element exists only once it has text */
    /* .uses: Vsj.is_event_allowed Tools.color Diagram.add_text Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    move_selection(dx: number, dy: number);
    /* .endpoint */
    /* .effect: shifts the selected elements by <dx>, <dy>; with nothing selected, or both 0, nothing changes. It answers */
    /* .details: the end of a drag of the selection, or of a grab (g) confirmed; a grab cancelled sends nothing */
    /* .uses: Vsj.is_event_allowed Diagram.selected Diagram.move Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    resize_box(id: ElementId, x: number, y: number, w: number, h: number);
    /* .endpoint */
    /* .effect: the box <id> gets that rect; it answers */
    /* .details: the end of a drag of one of its corner handles */
    /* .uses: Vsj.is_event_allowed Diagram.resize_box Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; what Diagram.resize_box refuses */

    set_line_point(id: ElementId, point: LinePoint, x: number, y: number);
    /* .endpoint */
    /* .effect: <point> of the line <id> is put at <x>, <y> (an end takes its control point along); it answers */
    /* .details: the end of a drag of one of its four handles */
    /* .uses: Vsj.is_event_allowed Diagram.set_line_point Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; what Diagram.set_line_point refuses */

    set_text(id: ElementId, text: string);
    /* .endpoint */
    /* .effect: the text <id> gets <text>; an empty one removes it, and it is no longer selected. It answers */
    /* .uses: Vsj.is_event_allowed Diagram.set_text Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; what Diagram.set_text refuses */

    delete_selection();
    /* .endpoint */
    /* .effect: removes the selected elements and nothing is selected; with nothing selected nothing changes. It answers */
    /* .uses: Vsj.is_event_allowed Diagram.selected Diagram.remove Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    /** snapshots **/

    new_snapshot();
    /* .endpoint */
    /* .effect: a copy of the current snapshot becomes a new one, last in the row and current (one undo step); nothing is selected; it answers */
    /* .uses: Vsj.is_event_allowed Diagram.new_snapshot Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    select_snapshot(id: SnapshotId);
    /* .endpoint */
    /* .effect: <id> is the one shown and edited and nothing is selected (Diagram.select_snapshot: one undo step, none when <id> is already shown); it answers */
    /* .uses: Vsj.is_event_allowed Diagram.select_snapshot Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; no snapshot <id> */

    /** history **/

    undo();
    /* .endpoint */
    /* .effect: takes back the last step (Diagram.undo): the document, the snapshot shown and the selection are as before it. With nothing to undo: only a notif ("nothing to undo"). It answers */
    /* .uses: Vsj.is_event_allowed Diagram.can_undo Diagram.undo Vsj.notify Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    redo();
    /* .endpoint */
    /* .effect: makes the last undone step again (Diagram.redo): the document, the snapshot shown and the selection are as after it. With nothing to redo: only a notif ("nothing to redo"). It answers */
    /* .uses: Vsj.is_event_allowed Diagram.can_redo Diagram.redo Vsj.notify Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    /** files **/

    new_diagram();
    /* .endpoint */
    /* .effect: starts a new diagram (Diagram.new_diagram); nothing is selected, the move tool and the palette's first color are in hand; it answers */
    /* .details: the page asks before it sends this over unsaved work (file.dirty) */
    /* .uses: Vsj.is_event_allowed Diagram.new_diagram Tools.take Tools.use_color Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    load_diagram(diagram_fixture: Path, hash: Sha256);
    /* .endpoint */
    /* .effect: opens the diagram in the file <diagram_fixture> (Diagram.load_diagram); nothing is selected, the move tool is in hand, and the color in hand is kept when the palette has it, else the palette's first. A file that is not a diagram (Diagram.fixture_problem) changes nothing but the notif ("cannot open <name>: <why>", <name> the last part of <diagram_fixture> without ".json", <why> what fixture_problem gave). It answers */
    /* .details: the page sends only the name it picked from diagrams.files; the web server makes <diagram_fixture> (state.dir and the name) and <hash> (the sha256 of what the file holds at that moment), so the session log has a short line that replays against that same file */
    /* .uses: Vsj.is_event_allowed Diagram.fixture_problem Diagram.load_diagram Tools.take Tools.use_color Vsj.notify Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event; what Fixture.read refuses (no such file, the hash of another content, not JSON) */

    list_diagrams();
    /* .endpoint */
    /* .sends fs_list */
    /* .effect: sends { dir: state.dir } to external.ts, which answers diagrams_listed with the "*.json" files of that directory, newest first. Changes no state */
    /* .errors: if the vsj does not allow the event */

    diagrams_listed(files: DiagramFileInfo[], error: string | null);
    /* .receives fs_list */
    /* .effect: with <error> null (it worked) the vsj's diagrams become state.dir and <files> as given (external.ts gives them newest first); otherwise only a notif of <error>. It answers */
    /* .uses: Vsj.show_diagrams Vsj.notify Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */

    save();
    /* .endpoint */
    /* .sends fs_write */
    /* .effect: sends { path: the diagram's path, content: Diagram.file_text() } to external.ts, which writes the file and answers saved. A diagram with no path (never saved): nothing is sent, only a notif ("no file yet: save as"), and it answers */
    /* .uses: Vsj.is_event_allowed Diagram.file_path Diagram.file_text Vsj.notify Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    save_as(name: string);
    /* .endpoint */
    /* .sends fs_write */
    /* .effect: sends { path: "<state.dir>/<name>.json", content: Diagram.file_text() } to external.ts, which writes the file and answers saved. A file of that name that is already there is overwritten, as v1 did. A <name> that is not 1 to 100 of letters, digits, space, . _ - or starts with a dot: nothing is sent, only a notif ("not a file name: <name>"), and it answers */
    /* .uses: Vsj.is_event_allowed Diagram.file_text Vsj.notify Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */
    /* .errors: if the vsj does not allow the event */

    saved(path: Path, error: string | null);
    /* .receives fs_write */
    /* .effect: with <error> null (it worked) the diagram's path is <path> and it is not dirty (Diagram.mark_saved), with a notif "saved <path>"; otherwise only a notif of <error>. It answers */
    /* .details: the present counts as saved: nothing can come between a save and its answer (external.ts writes at once and calls back inside the send) */
    /* .uses: Diagram.mark_saved Vsj.notify Diagram.file_path Diagram.is_dirty Vsj.show_file Diagram.can_undo Diagram.can_redo Diagram.undo_label Diagram.redo_label Vsj.show_history Diagram.snapshots Diagram.current_snapshot Diagram.snapshot_svg Vsj.show_snapshots Diagram.palette Tools.color Vsj.show_palette Tools.tool Vsj.show_tool Diagram.page Diagram.elements Diagram.selected Vsj.show_canvas Vsj.get_diff Vsj.settle_diff */

    /** +inc1: what else v1 could do **/

    set_prop(prop: PropName, value: PropValue);
    /* .endpoint */
    /* .effect: sets <prop> on the selected elements that have it (one step); a color also becomes the color in hand. A value that cannot be one (Props.fitted would refuse it): only a notif. It answers */
    /* .details: one control of the edit pane committed: a slider let go, a field left, a toggle clicked */
    /* .errors: if the vsj does not allow the event; nothing selected has <prop> */

    set_label(id: ElementId, text: string);
    /* .endpoint */
    /* .effect: the label of the line <id> becomes <text>, line breaks as spaces (one step); it answers */
    /* .errors: if the vsj does not allow the event; <id> is not a line of the current snapshot */

    move_label(id: ElementId, x: number, y: number);
    /* .endpoint */
    /* .effect: the label of the line <id> is offset <x>, <y> from its anchor (one step); it answers */
    /* .errors: if the vsj does not allow the event; <id> is not a line of the current snapshot */

    toggle_kickback();
    /* .endpoint */
    /* .effect: every selected line gets kickback, or none of them when all had it (one step); with no line selected nothing changes. It answers */
    /* .errors: if the vsj does not allow the event */

    step_width(by: number);
    /* .endpoint */
    /* .effect: every selected element's width goes up by <by> (1 to 24), a text's size by twice that (8 to 120) (one step); with nothing selected nothing changes. It answers */
    /* .errors: if the vsj does not allow the event */

    nudge(dx: number, dy: number);
    /* .endpoint */
    /* .effect: shifts the selected elements (Diagram.nudge: a run of nudges is one step); with nothing selected nothing changes. It answers */
    /* .errors: if the vsj does not allow the event */

    duplicate_selection(dx: number, dy: number);
    /* .endpoint */
    /* .effect: adds copies of the selected elements shifted by <dx>, <dy> and selects them (one step); with nothing selected nothing changes. It answers */
    /* .details: S-d grabs ghost copies in the page; confirming the grab sends this, cancelling sends nothing */
    /* .errors: if the vsj does not allow the event */

    copy_selection();
    /* .endpoint */
    /* .effect: the clipboard holds the selected elements, with a notif "copied <n>"; with nothing selected nothing changes. It answers */
    /* .errors: if the vsj does not allow the event */

    paste();
    /* .endpoint */
    /* .effect: adds the clipboard's elements (shifted by Clipboard.offset_into) and selects them (one step); an empty clipboard changes nothing. It answers */
    /* .errors: if the vsj does not allow the event */

    select_inverse();
    /* .endpoint */
    /* .effect: the selection becomes the elements that were not selected (one step, as select); it answers */
    /* .errors: if the vsj does not allow the event */

    add_color(hex: Hex);
    /* .endpoint */
    /* .effect: <hex> goes last in the palette and is in hand (one step); it answers */
    /* .details: the color editor confirmed; its sliders are the page's */
    /* .errors: if the vsj does not allow the event; <hex> is not a Hex */

    change_color(index: number, hex: Hex);
    /* .endpoint */
    /* .effect: the palette's color at <index> becomes <hex> (one step); when it was in hand, <hex> is. It answers */
    /* .errors: if the vsj does not allow the event; no color at <index>; <hex> is not a Hex */

    remove_color(index: number);
    /* .endpoint */
    /* .effect: takes the color at <index> out of the palette (one step); when it was in hand, the first is. The only color: only a notif. It answers */
    /* .errors: if the vsj does not allow the event; no color at <index> */

    rename_snapshot(id: SnapshotId, name: string);
    /* .endpoint */
    /* .effect: the snapshot <id> is named <name> (one step); an empty <name> or the name it has changes nothing. It answers */
    /* .errors: if the vsj does not allow the event; no snapshot <id> */

    delete_snapshot(id: SnapshotId);
    /* .endpoint */
    /* .effect: removes the snapshot <id> (one step); nothing is selected. The only snapshot: only a notif. It answers */
    /* .errors: if the vsj does not allow the event; no snapshot <id> */

    keep_recovery();
    /* .sends fs_recovery */
    /* .effect: asks external.ts to write Diagram.recovery_text() to "<state.dir>/.recovery.json"; the answer comes to recovery_kept. Changes no state */
    /* .details: fired by the web server after an event that changed the diagram: what v1's autosave to localStorage was. Unsaved work survives a restart of the server */

    recovery_kept(error: string | null);
    /* .receives fs_recovery */
    /* .effect: an <error> becomes a notif; it answers */

    load_recovery(recovery_fixture: Path, hash: Sha256);
    /* .effect: the diagram, its path and whether it is dirty become those of the recovery file (Diagram.load_recovery) */
    /* .details: fired by the web server right after startup, when the file is there: the fixture pattern again */
    /* .errors: what Diagram.load_recovery refuses */

    /** +inc3: export, files a line points at **/

    export(format: "svg" | "png");
    /* .endpoint */
    /* .sends export */
    /* .effect: asks external.ts to write the current snapshot as "<state.dir>/exports/<diagram name>.<snapshot name>.<format>" from Diagram.export_svg (a png is rastered from that svg by headless chrome); the answer comes to exported. Changes no state */
    /* .errors: if the vsj does not allow the event */

    exported(path: Path, error: string | null);
    /* .receives export */
    /* .effect: a notif: "exported <path>", or <error>. It answers */

    open_pointed_file(id: ElementId);
    /* .endpoint */
    /* .sends emacs */
    /* .effect: asks external.ts to open the file the line <id> points at in emacs (a new terminal window); the answer comes to pointed_file_opened. A line that points at no file: only a notif, and it answers. Changes no state */
    /* .details: a shift click on the line's label, or `o` with the line selected. A path that is not absolute is taken from the directory of the diagram's file; "~" is the home directory */
    /* .errors: if the vsj does not allow the event; <id> is not a line of the current snapshot */

    pointed_file_opened(path: Path, error: string | null);
    /* .receives emacs */
    /* .effect: an <error> ("no such file: <path>") becomes a notif; it answers */

}

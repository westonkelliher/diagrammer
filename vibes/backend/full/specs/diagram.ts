// created: 2026-12-09, last_edited: 2026-12-10, author: claude
// note: not reviewed by weston. Both surfaces (Gui, Llm) are over this one module, so a step, a load and a save mean the same to a person and to an LLM
// note: load_diagram is weston's fixture pattern:
// > 09-Dec-2026 you load data from a json file as if it were an argument object and the proto has the name of the file and a hash of the contents
// > 09-Dec-2026 it will look like load_diagram(diagram_fixture: filepath, hash: the_hash). and tests which want to start with complex state use that. you can also do the same pattern at smaller granularity eg load_element(path,hash)
// > 04-Dec-2026 [proc2 RULINGS.md] […] this means a replay fails if you are trying to replay the wrong file, and therefore we are still guaranteed to replay deterministically if we have the fixture […]
// claude: his words do not say who reads the file and checks the hash, or what a mismatch gives. claude's calls: the hash is sha256, and a mismatch is a BugNotif (vibes/DESIGN_CALLS.md)
// note: 09-Dec fewer modules (vibes/TODO_reduce_modules.md): reading a fixture was the module Fixture (one yld); it is now a pure helper file, modules/fixture.ts, described under "the fixture helper" below
// note: 09-Dec weston dropped increment 1 (v1 parity: "we don't need v1 parity"). What full/specs marks +inc1 is not planned and is never cut into specs/ (tools/cut_core.py)

/**** Diagram ****/
/* .description: the diagram being worked on: its document (Doc), what is selected in it (Selection), its history, and the file it came from. Every verb that changes the document, the selection or which snapshot is shown is one step: it makes the change and records a Step (the whole document, the selection, the document's revision) in History with a label, so undo takes back exactly one verb and puts the selection back with it, as Blender does. A verb that leaves all three as they were records nothing. A new or loaded diagram starts a new history with nothing selected: there is no undo into another file. Never undone: loading and saving. The selection is not in the file, and neither selecting nor showing another snapshot makes the diagram dirty: every step that changes the document gets a new revision, undo and redo bring back the revision of the state they bring back, and the diagram is dirty when the present revision is not the one loaded or last saved (so undoing back to the saved state makes it clean again). It reads the disk only through the fixture helper (below), the one place of the backend that does, the wrapper of node's fs and crypto; writing is the outside world and is its callers' (the surfaces send, external.ts writes). Its own state: the file's path and the revisions. */
// +inc2: lines know their boxes (specs/links.ts), and Doc keeps them right inside its verbs: a line that follows a box, or an end that a box takes or lets go, changes in the same step as the verb that did it. So one undo puts the box and its lines back together, links included (a Step is the whole document). A label counts what the verb named, not the lines that followed: a box moved with three arrows on it is "move 1 element". Nothing of this is a step of its own, and no step is recorded for a link alone
import { type Point, type Rect } from "./bezier.js";
import { type Hex, type Element, type ElementId, type LinePoint, type Stroke } from "./shapes.js";
import { type SnapshotId, type SnapshotInfo, type DocState } from "./doc.js";
import { type SelectMode } from "./selection.js";
import { type PropName, type PropValue } from "./doc.js";   // +inc3

/*** datashapes ***/
// the fixture helper: a pure helper file, modules/fixture.ts, not a module. read(path, hash) gives the JSON value in the file at <path>, as though its
// content had been passed as an argument: the line in a log or a test stays short, and <hash> pins what the file must hold, so the same call always gives
// the same value or no value at all. It errs, with <path> as it was given: no file ("fixture <path>: no such file"); the sha256 of its bytes is not <hash>
// ("fixture <path>: hash is <the first 12 characters of the file's>, expected <the first 12 of <hash>>"); its content is not JSON ("fixture <path>: not JSON").
// Who calls with the hash of another content has the wrong fixture: a bug in the caller, or a replay next to a file that has changed since
type Path = string;     // absolute, or relative to the working directory of the process (ceb does not change it: tests are run from the CE's root and name "fixtures/two_snapshots.json"). "~" is not expanded. The web server always passes absolute paths
type Sha256 = string;   // the sha256 of the file's bytes, 64 hex characters: what `sha256sum <file>` prints
type Step = { doc: DocState, selection: ElementId[], rev: number };   // what History holds for each step: the state after it

/*** state ***/
var path: Path | null = null;   // the file the diagram was loaded from or last saved to; null: never saved
var rev: number = 0;            // the revision of the present document; 0: no diagram yet
var next_rev: number = 1;       // never reused
var saved_rev: number = 0;      // the revision the file holds

/*** child_modules ***/
/* @child Doc doc.ts */
/* @child Selection selection.ts */
/* @child History history.ts */
/* @child Format format.ts */
/* @child Render render.ts */
/* @expose Doc.elements Doc.has_element Doc.type_of Doc.ids_touching Doc.last_added */
/* @expose Doc.snapshots Doc.current_snapshot Doc.has_snapshot Doc.palette Doc.page */
/* @expose Selection.selected */
/* @expose History.can_undo History.can_redo History.undo_label History.redo_label */
/* @expose Doc.can_delete_snapshot */   // +inc5
/* @expose Doc.prop_fits Doc.can_remove_color */   // +inc3
/* @expose Doc.can_connect Doc.bbox Doc.text_block */   // +inc4

/*** protos ***/
interface _interface {

    /** the file **/

    new_diagram();
    /* .effect: the document becomes a new diagram (Doc.reset) with nothing selected; a new history starts from it; path becomes null; it is not dirty */

    load_diagram(diagram_fixture: Path, hash: Sha256);
    /* .effect: the document becomes the diagram in the file <diagram_fixture>, read as though its JSON had been passed in (the fixture helper, Format.decode), with nothing selected; a new history starts from it; path becomes <diagram_fixture>; it is not dirty */
    /* .details: a test that wants to start from a complex diagram starts with this line and a file of fixtures/ */
    /* .details: after Doc.set_state the free ends of every snapshot's lines are looked up (Doc.link_free_ends), before the history starts: a version 1 file and a file the core wrote get their from_box and to_box here, a file written since loads as it was saved. Either way it is not dirty: the file gets the two keys when it is next saved */   // +inc2
    /* .errors: what the fixture helper refuses (no such file, the hash of another content, not JSON), in its words; fixture_problem(<diagram_fixture>, <hash>) is not null */

    fixture_problem(diagram_fixture: Path, hash: Sha256): string | null;
    /* .returns: Format.problem of the file's value: null when load_diagram would load it, else why it is not a diagram, for the user */
    /* .errors: what the fixture helper refuses, in its words */

    mark_saved(path: Path);
    /* .effect: path becomes <path> and saved_rev becomes rev: it is not dirty */
    /* .details: called when the outside world answers that file_text() is in the file */

    file_text(): string;
    /* .returns: the text to write to the diagram's file (Format.encode of Doc.get_state()) */

    file_path(): Path | null;
    /* .returns: state.path */

    is_dirty(): boolean;
    /* .returns: whether rev is not saved_rev */

    is_started(): boolean;
    /* .returns: whether new_diagram or load_diagram has been called: every step, undo and redo err before that ("no diagram yet") */

    /** steps that change the document: each changes the current snapshot through Doc, gets a new revision, and is recorded with the selection it leaves **/
    // the selection stays as it was unless the verb says otherwise. A label counts what it names: "1 element", "3 elements"

    add_box(rect: Rect, color: Hex);
    /* .effect: Doc.add_box; the new box alone is selected; recorded as "add box" */
    /* .errors: what Doc.add_box refuses */

    add_text(at: Point, text: string, color: Hex);
    /* .effect: Doc.add_text; the new text alone is selected; recorded as "add text" */
    /* .errors: what Doc.add_text refuses */

    add_line(p0: Point, p3: Point, color: Hex);
    /* .effect: Doc.add_line; the new line alone is selected; recorded as "add line" */

    add_brush(points: Stroke, color: Hex);
    /* .effect: Doc.add_brush; nothing is selected; recorded as "brush stroke" */
    /* .details: a stroke is not selected, so the next stroke can follow it (v1) */
    /* .errors: what Doc.add_brush refuses */

    move(ids: ElementId[], dx: number, dy: number);
    /* .effect: Doc.move; recorded as "move 1 element" or "move <n> elements" */
    /* .errors: what Doc.move refuses */

    resize_box(id: ElementId, rect: Rect);
    /* .effect: Doc.resize_box; recorded as "resize box" */
    /* .errors: what Doc.resize_box refuses */

    set_line_point(id: ElementId, point: LinePoint, to: Point);
    /* .effect: Doc.set_line_point; recorded as "bend line" */
    /* .errors: what Doc.set_line_point refuses */

    set_text(id: ElementId, text: string);
    /* .effect: Doc.set_text; a text that this removed (Doc.set_text with an empty <text>) is no longer selected; recorded as "edit text" */
    /* .errors: what Doc.set_text refuses */

    remove(ids: ElementId[]);
    /* .effect: Doc.remove; <ids> are no longer selected; recorded as "delete 1 element" or "delete <n> elements" */
    /* .errors: what Doc.remove refuses */

    new_snapshot();
    /* .effect: Doc.new_snapshot; nothing is selected; recorded as "new snapshot" */

    /** steps that leave the document as it is: recorded with the revision they found, so they do not make it dirty **/

    select(ids: ElementId[], mode: SelectMode);
    /* .effect: changes the selection by <mode> (Selection.set, add, subtract, toggle). When the selected ids are then another set than they were, recorded as "select"; the same set, in whatever order, is no change: nothing is recorded */
    /* .details: Blender's way: selecting is a step of its own, so undo after "select A, move it" first puts A back, still selected, then deselects it. A click that changes nothing is no step */
    /* .errors: one of <ids> is not in the current snapshot; <mode> is not a SelectMode */

    select_snapshot(id: SnapshotId);
    /* .effect: <id> becomes the snapshot shown and edited (Doc.select_snapshot) and nothing is selected; recorded as "show snapshot". When <id> is already shown nothing changes and nothing is recorded */
    /* .details: a step because the selection belongs to the snapshot shown: with it every Step is a document, the snapshot shown and a selection in it, and undo only ever puts a whole Step back */
    // +inc1: a show right after a show is one step (History.record_over), so flipping through the row is one undo
    /* .errors: no snapshot <id> */

    /** history **/

    undo();
    /* .effect: the document, the snapshot shown, the selection and rev become those of the Step before the last one (History.back, Doc.set_state, Selection.set) */
    /* .details: the id counters are part of the document and come back with it: an element added after an undo can get the id the undone one had (the undone one cannot be redone any more) */
    /* .errors: can_undo() is false */

    redo();
    /* .effect: the document, the snapshot shown, the selection and rev become those of the Step that was undone (History.forward, Doc.set_state, Selection.set) */
    /* .errors: can_redo() is false */

    /** drawing **/

    snapshot_svg(id: SnapshotId): string;
    /* .returns: the picture of the snapshot <id>, for its thumbnail: Render.page_svg of its elements, no click targets, paper from css */
    /* .errors: no snapshot <id> */

    /** +inc1 (dropped): copies, recovery (the palette's steps were here: they are +inc3's now; a label moved, a snapshot renamed and a snapshot deleted: +inc5's) **/

    put_copies(elements: Element[], dx: number, dy: number);
    /* .effect: Doc.put_copies; the copies alone are selected; recorded as "paste 1 element" or "paste <n> elements" */
    /* .errors: what Doc.put_copies refuses */

    load_element(element_fixture: Path, hash: Sha256);
    /* .effect: adds the element in the file <element_fixture> to the current snapshot with a new id, read as though its JSON had been passed in (the fixture helper, Doc.put_copies); it alone is selected; recorded as "load element" */
    /* .details: the fixture pattern at a smaller grain (weston's example, above). It was +inc4's; +4 as designed leaves it out (vibes/TODO_plus4_llm.md: an LLM draws with verbs), and it needs Doc.put_copies, which is +inc1's */
    /* .errors: what the fixture helper refuses; the file's value is not a whole element */

    nudge(ids: ElementId[], dx: number, dy: number);
    /* .effect: Doc.move. When the step before was a nudge of the same <ids>, the two are one step (the entry is recorded over); otherwise recorded as "nudge" */
    /* .details: holding an arrow key is one undo, not thirty. Needs a History.record_over (replace the present entry), to be added with it */
    /* .errors: what Doc.move refuses */

    elements_by_id(ids: ElementId[]): Element[];
    /* .returns: copies of the elements <ids> of the current snapshot, in the order added: what a copy puts on the clipboard */
    /* .errors: one of <ids> is not in the current snapshot */

    recovery_text(): string;
    /* .returns: the text of the recovery file: JSON of { path, dirty, diagram: the value file_text() holds } */

    load_recovery(recovery_fixture: Path, hash: Sha256);
    /* .effect: as load_diagram of the diagram inside the recovery file, but path and dirty become the file's: unsaved work is back as it was, without its history */
    /* .errors: what the fixture helper refuses; the file is not a recovery file holding a diagram */

    /** +inc3: properties, a whole line dragged by one end, a line made straight, the palette changed, export **/

    set_prop(ids: ElementId[], prop: PropName, value: PropValue);
    /* .effect: Doc.set_prop; recorded as "set <prop>" ("set label", "set file"). The selection stays as it was. When every one of the elements already had that value nothing changed, and nothing is recorded */
    /* .details: was +inc1's, behind its edit pane. The one step that changes a property: Gui.set_label and set_file are over it, and Llm exposes it (+inc4) */
    /* .errors: what Doc.set_prop refuses */

    swing_line(id: ElementId, end: "p0" | "p3", to: Point);
    /* .effect: Doc.swing_line; recorded as "swing line": one step, whatever of the line changed. The selection stays as it was. A line that came out as it was (Shapes.swung: <to> on its other end) is no step */
    /* .errors: what Doc.swing_line refuses */

    straighten_line(id: ElementId);
    /* .effect: Doc.straighten_line; recorded as "straighten line": one step. The selection stays as it was. A line that was straight already (it came out as it was) is no step: nothing is recorded, and the diagram is no dirtier */
    /* .errors: what Doc.straighten_line refuses */

    add_color(hex: Hex);
    /* .effect: Doc.add_color; recorded as "add color". The selection stays as it was */
    /* .details: the palette is part of the document (it is in the file, and in every Step): a change of it is one step, takes a new revision (the diagram is dirty) and is undone like any other. It was +inc1's; pulled in 09-Dec with change_color and remove_color */
    /* .errors: what Doc.add_color refuses */

    change_color(index: number, hex: Hex);
    /* .effect: Doc.change_color; recorded as "change color". The selection stays as it was. A color changed to what it was is no step: nothing is recorded */
    /* .errors: what Doc.change_color refuses */

    remove_color(index: number);
    /* .effect: Doc.remove_color; recorded as "remove color". The selection stays as it was */
    /* .errors: what Doc.remove_color refuses */

    export_svg(snapshot: SnapshotId, paper: Hex): string;
    /* .returns: the picture of the snapshot <snapshot> as a whole SVG document, for a file: Render.document_svg of its elements, the size of the page (Doc.page), on <paper> */
    /* .details: the whole page, whatever is drawn on it and wherever, so every snapshot of a diagram is exported in the same frame. Nothing of the application is in it: no selection, no handles. <paper> is the caller's: the document holds no paper color (the page's is in its theme file, and the vsj carries none), so the page sends the one it shows, and the picture is what is on screen. A yld: exporting is no step and changes nothing */
    /* .errors: no snapshot <snapshot>; <paper> is not a Hex */

    /** +inc4: for an LLM **/

    connect(from: ElementId, to: ElementId, color: Hex);
    /* .effect: Doc.connect; the new line alone is selected, as after add_line; recorded as "connect" */
    /* .errors: what Doc.connect refuses */

    /** +inc5: a line's label put anywhere; a snapshot renamed (weston's brainstorm); a snapshot deleted (weston, 09-Dec). All three were +inc1's **/

    move_label(id: ElementId, off: Point);
    /* .effect: Doc.move_label; recorded as "move label". The selection stays as it was. A label put where it was (label_off already <off>) is no step: nothing is recorded */
    /* .errors: what Doc.move_label refuses */

    rename_snapshot(id: SnapshotId, name: string);
    /* .effect: Doc.rename_snapshot; recorded as "rename snapshot". The selection and the snapshot shown stay as they were (<id> need not be the one shown). A snapshot given the name it has is no step: nothing is recorded */
    /* .details: a name is part of the document (it is in the file, and the export's file name has it): a rename takes a new revision, so the diagram is dirty, and is undone like any other step */
    /* .errors: what Doc.rename_snapshot refuses */

    delete_snapshot(id: SnapshotId);
    /* .effect: Doc.delete_snapshot; recorded as "delete snapshot". When it was the one shown, its neighbour is shown (the one after it, or the one before it when it was the last) and nothing is selected; another one deleted: the snapshot shown and the selection stay */
    /* .details: one step, as any change of the document: it takes a new revision, so the diagram is dirty, and one undo brings the snapshot back with its name, its elements, its place in the row, and the snapshot shown and the selection as they were */
    /* .errors: what Doc.delete_snapshot refuses (can_delete_snapshot() is false: the last snapshot; no snapshot <id>) */

    /** +inc6: a snapshot points at a file (weston, 09-Dec: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)") **/

    set_snapshot_file(id: SnapshotId, file: string | null);
    /* .effect: Doc.set_snapshot_file; recorded as "set snapshot file". The selection and the snapshot shown stay as they were (<id> need not be the one shown). A snapshot that points there already (or at none, for null) is no step: nothing is recorded */
    /* .details: the file a snapshot points at is part of the document (it is in the diagram's file, and in every Step): setting it takes a new revision, so the diagram is dirty, and is undone like any other step. Undoing the delete of a snapshot brings its file back with it; a new snapshot points at none (Doc.new_snapshot) */
    /* .errors: what Doc.set_snapshot_file refuses */

    /** +inc7: elements duplicated (weston, 10-Dec: "also make shift-d duplicate like the prototype"; v1's S-d) **/

    duplicate(ids: ElementId[], dx: number, dy: number);
    /* .effect: Doc.duplicate; the copies alone are selected (Doc.last_added); recorded as "duplicate 1 element" or "duplicate <n> elements", <n> the number of copies */
    /* .details: one step, as any change of the document: one undo takes every copy away and puts the selection back on the originals */
    /* .errors: what Doc.duplicate refuses */


    /** +inc8: elements scaled (10-Dec weston: "scaling (also blender-like)") **/

    scale(ids: ElementId[], center: Point, sx: number, sy: number);
    /* .effect: Doc.scale; recorded as "scale 1 element" or "scale <n> elements". The selection stays as it was */
    /* .errors: what Doc.scale refuses */

}

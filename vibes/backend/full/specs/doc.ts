// created: 2026-12-09, last_edited: 2026-12-10, author: claude
// note: not reviewed by weston. The verbs are what v1's main.js did to its doc object; the file's shape is specs/format.ts; the properties table is v1's model.js (PROPS, mutualProps) and main.js (applyProp)
// note: 09-Dec fewer modules (vibes/TODO_reduce_modules.md): Elements, Snapshots and Palette (and Props, +inc1) were modules under Doc, which mostly forwarded to them; their state and rules are Doc's own now. The element shapes are in specs/shapes.ts
// note: 09-Dec weston dropped increment 1 (v1 parity: "we don't need v1 parity"). What full/specs marks +inc1 is not planned and is never cut into specs/ (tools/cut_core.py)

/**** Doc ****/
/* .description: the document: one diagram: its page, its palette, its row of snapshots and the elements of each, and the rules that span them. Every verb works on the current snapshot (the one shown and edited) unless it names another. It knows no history, no file, no selection and no tool: Diagram, over it, makes each verb an undoable step. A new Doc is a new diagram: one empty snapshot "snapshot_0", the starting palette of ten colors (state.palette), a 1600 x 900 page. Snapshots: a row, oldest on the left; each has an id (v1 knew a snapshot by its place in the row; with an id a delete does not renumber the others) and a name, and there is always at least one. Elements: boxes, texts, lines and brush strokes; every snapshot has its own list, in the order added (which is their order within a layer: latest on top). The ids come from one counter for the whole diagram, so an id is never used twice in a snapshot, and a snapshot copied from another keeps the ids of its elements. What a move, a resize or a marquee does to an element is Shapes'. Palette: its colors in order, never empty; an element keeps its own copy of the color it was drawn in, so changing or removing a palette color changes no element. Its state is in memory. */
// +inc1: it also has the table of which properties an element type has and what may be set on them, behind the edit pane, which shows only the properties that every selected element has: color (all four types), width 1-24 (box, line, brush), fill none/tint/solid and radius 0-60 (box), dashed (box, line), text, size 8-120 and bold (text), label and kickback (line), file (line)
// +inc3: properties. set_prop is the one way to change a property of an element once it is drawn (what Gui.set_label and set_file use; an LLM, +inc4, uses all of it: Llm exposes Diagram.set_prop). The table, which types have a property and what fits it (prop_fits): color (box, text, line, brush): a Hex. width (box, line, brush): a number, kept within 1 to 24. fill (box): "none", "tint" or "solid". radius (box): a number, within 0 to 60. dashed (box, line): a boolean. size (text): a number, within 8 to 120. bold (text): a boolean. label (line): a string, "" for none. kickback (line): a boolean. file (line): null, or a string that is not blank (empty or only whitespace). A text's text is not in the table: set_text has it. This is +inc1's table without its edit pane (fields, Field): pulled in 09-Dec, when +inc1 was dropped, because a line's label and file had no other way in
// +inc3: the palette is changed with add_color, change_color and remove_color (09-Dec weston, vibes/TODO_followup_attach_hotkeys.md: "i cant edit the palette anymore?"; v1 could, and it went with the dropped +inc1). Pulled in from +inc1 as set_prop was: these three and can_remove_color, nothing else of it
// +inc7: the elements named are duplicated (duplicate; weston, 10-Dec: "also make shift-d duplicate like the prototype"): v1's S-d, which went with the dropped +inc1. +inc1 had put_copies for it and for paste (whole elements, from a clipboard); a duplicate names what is in the snapshot, so it takes ids, and put_copies stays dropped
// +inc6: a snapshot points at a file, as a line does (weston, 09-Dec: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)"). The row holds it (state.files, Row.files), set_snapshot_file sets it, snapshots() tells it. A path as the user gave it, never blank, as a line's file is (specs/shapes.ts, Line.file); nothing here looks whether there is such a file. It is the snapshot's own, as its name is: a new snapshot copies the elements of the current one and points at no file
// +inc5: delete_snapshot and can_delete_snapshot come back from the dropped +inc1 too (09-Dec weston: "make sure we can delete a snapshot")
// +inc5: two verbs of the dropped +inc1 come back for weston's brainstorm (09-Dec: "following initial_brainstorm.txt is a requirement"; vibes/TODO_plus5_brainstorm.md): a line's label is put anywhere without the line moving (move_label: label_off), and a snapshot is renamed (rename_snapshot). The edit pane that +inc1 drew from Doc.fields is drawn by the page from Shapes.fields; a property is changed with set_prop, as since +inc3
// +inc2: lines know their boxes. A line carries the box each of its ends is on (from_box, to_box: specs/shapes.ts), and Doc keeps the two right with Links (specs/links.ts, which has the rules) inside the verb that changes a box or a line, so no caller can leave them stale. Its verbs keep three things true of the snapshot they work on: an end that is on a box names a box of the line's own snapshot; a free end is in reach of no box (Links.box_at: within 24px of no box's border; it would have been taken); an end on a box has followed every move and resize of that box. "The lines are linked again" below: every line of the current snapshot becomes Links.linked(line, [], the boxes of the snapshot), which looks up the free ends and those whose box is gone
import { type Point, type Rect } from "./bezier.js";
import { type Hex, type Element, type ElementId, type LinePoint, type Stroke, type Size } from "./shapes.js";

/*** datashapes ***/
type SnapshotId = number;
type SnapshotInfo = { id: SnapshotId, name: string };   // -inc6
type SnapshotInfo = { id: SnapshotId, name: string, file: string | null };   // file: the file the snapshot points at; null: none   // +inc6
type Row = { order: SnapshotId[], names: Record<SnapshotId, string>, current: SnapshotId, counter: number };   // the row of snapshots: state.order, names, current, counter   // -inc6
type Row = { order: SnapshotId[], names: Record<SnapshotId, string>, current: SnapshotId, counter: number, files: Record<SnapshotId, string> };   // the row of snapshots: state.order, names, current, counter, files   // +inc6
type All = { by_snapshot: Record<SnapshotId, Element[]>, next_id: ElementId };   // the elements of every snapshot: state.by_snapshot, next_id
type DocState = { page: Size, palette: Hex[], snapshots: Row, elements: All };   // everything a diagram is: what undo restores and what a file holds
type PropName = "color" | "width" | "fill" | "radius" | "dashed" | "size" | "bold" | "label" | "kickback" | "file";   // +inc3
type PropValue = string | number | boolean | null;   // +inc3
// +inc1: Field, the edit pane's control, was here; it is Shapes' since +inc5 (specs/shapes.ts, fields)

/*** state ***/
var page: Size = { w: 1600, h: 900 };
var palette: Hex[] = ["#000000", "#ffffff", "#6b7280", "#d93a2b", "#c8640a", "#18914a", "#2f7cf6", "#7c4ddb", "#fde9a8", "#cfe0fc"];
// the starting palette: black, white, gray, red, orange, green, blue, purple, then two light ones for filling (yellow, blue). Diagram content, not a color of the application: it is not in the theme file.
// 09-Dec weston: "add some more colors to the default set" (it was black and white, and at the time nothing in the window edited a palette: +inc1 was dropped. Since the same day the palette is edited again: add_color, change_color, remove_color). Black and white stay first, so the color in hand at first and the keys 1 and 2 are as they were; ten, because the page has ten color keys (1 to 9, 0).
// A diagram has its palette in its file: one saved with black and white opens with black and white, and no load changes a palette
// the row of snapshots
var order: SnapshotId[] = [0];
var names: Record<SnapshotId, string> = { 0: "snapshot_0" };
var current: SnapshotId = 0;
var counter: number = 1;   // the id of the next snapshot, and the number in its name
var files: Record<SnapshotId, string> = {};   // the file each snapshot points at, by its id: a path as the user gave it, never blank. A snapshot that points at none has no entry   // +inc6
// the elements
var by_snapshot: Record<SnapshotId, Element[]> = { 0: [] };
var next_id: ElementId = 1;
var last_added: ElementId[] = [];   // the ids the last add made: add_*
// what a new element starts with (weston's brainstorm: draw width 6px, text bold at size 38)
var draw_width: number = 6;
var text_size: number = 38;
var box_radius: number = 6;

/*** child_modules ***/
/* @child Shapes shapes.ts */
/* @child Links links.ts */   // +inc2
/* @expose Shapes.bbox Shapes.text_block */   // +inc4

/*** protos ***/
interface _interface {

    /** elements of the current snapshot **/
    // an element that is changed keeps its id and its place in the order; a refused verb uses up no id

    add_box(rect: Rect, color: Hex);
    /* .effect: adds a box of <rect> in <color>, with the next id: width draw_width, radius box_radius, no fill, not dashed. last_added becomes its id */
    /* .details: a box of no size (w or h 0) is taken, and so is a line whose ends are one point: the page does not send a press without a drag */
    /* .details: then the lines are linked again: a free end in reach of the new box is on it. An end that is on another box stays there, though the new box's border is nearer to it */   // +inc2
    /* .errors: <rect> has a negative w or h */

    add_text(at: Point, text: string, color: Hex);
    /* .effect: adds a text with its top left at <at>, with the next id: size text_size, bold. last_added becomes its id */
    /* .errors: <text> is empty or only whitespace */

    add_line(p0: Point, p3: Point, color: Hex);
    /* .effect: adds a straight line from <p0> to <p3> (Shapes.straight), with the next id: width draw_width, no kickback, not dashed, no label. last_added becomes its id */
    /* .details: both its ends are looked up (Links.linked): each is on the box whose border is nearest to it, within reach, or free. Both may be on one box */   // +inc2
    /* .details: a p3 that is on a box is seated on its border (Links.linked, seated), and the line is then Shapes.straight(<p0>, that p3): a line just drawn is straight */   // +inc2
    /* .details: it points at no file (file null) */   // +inc3

    add_brush(points: Stroke, color: Hex);
    /* .effect: adds a brush stroke of Shapes.simplified(<points>), with the next id: width draw_width. last_added becomes its id */
    /* .errors: <points> is empty */

    move(ids: ElementId[], dx: number, dy: number);
    /* .effect: shifts the elements <ids> by <dx>, <dy> (Shapes.moved) */
    /* .details: a line that is not one of <ids> follows the boxes that are (Links.followed): an end on a moved box shifts with it, its other end stays. A line that is one of <ids> shifts as a whole: an end on a box that is also one of <ids> stays on it, and its other ends are looked up afresh where they land (Links.linked with those ends: a p3 that lands on a box is seated on it). Then the lines are linked again: a free end that is now in reach of a moved box is on it, where it is */   // +inc2
    /* .errors: one of <ids> is not in the current snapshot; <ids> is empty */

    resize_box(id: ElementId, rect: Rect);
    /* .effect: the box <id> gets <rect> */
    /* .details: the ends on it follow (Links.followed: an end on its edge stays on that edge, at the same place along it, and a head seated in it as deep); then the lines are linked again */   // +inc2
    /* .errors: <id> is not a box of the current snapshot; <rect> has a negative w or h */

    set_line_point(id: ElementId, point: LinePoint, to: Point);
    /* .effect: the line <id> becomes Shapes.with_point(line, <point>, <to>) */
    /* .details: p0 or p3: that end is looked up afresh where it is put (Links.linked with it): it leaves its box, stays on it, or lands on another; the other end is not touched. A p3 on a box is seated on its border (Links.seated): it is not left where it was put. c1 or c2: no end moves and nothing is looked up */   // +inc2
    /* .errors: <id> is not a line of the current snapshot */

    set_text(id: ElementId, text: string);
    /* .effect: the text <id> gets <text>; an empty or all-whitespace <text> removes it */
    /* .errors: <id> is not a text of the current snapshot */

    remove(ids: ElementId[]);
    /* .effect: takes the elements <ids> out of the current snapshot, and of no other; their ids are never used again */
    /* .details: then the lines are linked again: a line that was on a removed box stays where it is, and that end is on the box it is still in reach of (the nearest border), or free */   // +inc2
    /* .errors: one of <ids> is not in the current snapshot; <ids> is empty */

    /** snapshots **/

    new_snapshot();
    /* .effect: a new snapshot with id counter and name "snapshot_<counter>" goes last in the row, holding a copy of every element of the current one (ids and order kept), and becomes current; counter goes up by 1 */
    /* .details: a copy: a change in one snapshot is not a change in the other */
    /* .details: the new snapshot points at no file, whatever the current one points at: the file is a snapshot's own, as its name is */   // +inc6
    /* .details: a copied line is on the copies of its boxes: the ids are kept, and from_box and to_box name boxes of the line's own snapshot. A box moved in one snapshot takes only that snapshot's lines along */   // +inc2

    select_snapshot(id: SnapshotId);
    /* .effect: <id> becomes current */
    /* .errors: no snapshot <id> */

    /** the whole document **/

    reset();
    /* .effect: the document becomes a new diagram, the starting state: one empty snapshot "snapshot_0", the starting palette, ids from 1, last_added [] */
    /* .details: its snapshot points at no file (files {}) */   // +inc6

    set_state(state: DocState);
    /* .effect: the document becomes <state>, taken as it is (the row in any order, its ids need not be 0..n); last_added becomes []. What is added next takes its counters (snapshots.counter, elements.next_id) */
    /* .errors: nothing changes when anything is refused. <state.palette> is empty, or one of its colors is not a Hex. <state.snapshots>: order is empty or has an id twice; names does not have exactly the ids of order; current is not in order; an id is not below counter. <state.elements>: its snapshots are not exactly those of the row; an id is used twice in one snapshot (the same id in two snapshots is how a copied snapshot is), or is not below next_id; an element is not a whole element of its type (specs/shapes.ts) */
    /* .details: a line's file is part of being a whole line: null, or a string that is not blank */   // +inc3
    /* .errors: <state.snapshots.files> is not an object (a row without files is not a whole row); it has an id that is not in order; one of its files is not a string, or is blank (empty or only whitespace). {} is no snapshot pointing at a file */   // +inc6
    /* .errors: a line's from_box or to_box is not null and not the id of a box of the line's own snapshot. A free end in reach of a box is not refused and not looked up: the state is taken as it is (what History hands back is right already; a file's is put right by link_free_ends) */   // +inc2

    get_state(): DocState;
    /* .returns: a copy of the whole document */

    /** +inc1 (dropped): copies (the palette's verbs were here: they are +inc3's now; moving a label, renaming a snapshot, the edit pane's fields and deleting a snapshot: +inc5's) **/

    put_copies(elements: Element[], dx: number, dy: number);
    /* .effect: adds copies of <elements>, shifted by <dx>, <dy>, to the current snapshot in the order given, each with the next id (its own id is ignored). last_added becomes their ids, in that order. A copied line's ends are looked up among the boxes there, the copied ones included */
    /* .details: paste and duplicate. 09-Dec it was kept for a while as +inc4's, for Diagram.load_element; +4 as designed has no use for either (vibes/TODO_plus4_llm.md), so it is with the dropped +inc1 again */
    /* .errors: <elements> is empty; one of them is not a whole element of its type */

    /** +inc2: lines know their boxes **/

    link_free_ends();
    /* .effect: in every snapshot, every line becomes Links.linked(line, [], the boxes of that snapshot): a free end in reach of a box is on it. An end that is on a box stays on it */
    /* .details: for a document that has just come from a file (Diagram.load_diagram, after set_state): a version 1 file and a file the core wrote have every end free (specs/format.ts), so every end is looked up; a file written since has nothing to look up, and loads as it was saved. The verbs above keep the lines right themselves, in the current snapshot */

    /** +inc3: properties (the table is in the description); a whole line dragged by one end; a line made straight; the palette changed **/

    set_prop(ids: ElementId[], prop: PropName, value: PropValue);
    /* .effect: sets <prop> on those of the elements <ids> whose type has it, to <value> as it is stored: a number is kept within the property's range (width 30 is stored as 24), anything else is stored as given. The others of <ids> are left as they are */
    /* .details: nothing else of an element changes: a line given a label keeps its label_off, a line given a file keeps its label */
    /* .errors: <ids> is empty; one of <ids> is not in the current snapshot; none of them has <prop>; prop_fits(<prop>, <value>) is false */

    prop_fits(prop: PropName, value: PropValue): boolean;
    /* .returns: whether <value> is of the kind of <prop>, by the table: a Hex; a finite number (of any size: set_prop keeps it in range); one of the three fills; a boolean; a string; for file, null or a string that is not blank. What a caller asks before set_prop, to tell the user and not err */
    /* .errors: <prop> is not a PropName */

    swing_line(id: ElementId, end: "p0" | "p3", to: Point);
    /* .effect: the line <id> becomes Shapes.swung(line, <end>, <to>): <end> is at <to>, the other end where it was, the curve between them turned and scaled as a whole. <end> is looked up afresh where it is put, as set_line_point does (Links.linked with it): it leaves its box, stays on it, or lands on another; a p3 on a box is seated on it. The other end is not touched: it stays on its box, or free */
    /* .errors: <id> is not a line of the current snapshot; <end> is neither "p0" nor "p3" */

    straighten_line(id: ElementId);
    /* .effect: the line <id> becomes the straight line between its two ends: c1 and c2 become those of Shapes.straight(p0, p3), a third and two thirds of the way, rounded to one decimal, as a line just drawn has them (add_line). Nothing else of the line changes: p0 and p3 are as they were, and so are from_box, to_box (no end moves, nothing is looked up), label, label_off, file, color, width, kickback, dashed */
    /* .details: 09-Dec weston (vibes/TODO_followup_attach_hotkeys.md): Shift+S on a selected line. A line that is straight already (its c1 and c2 are those) is left as it is */
    /* .errors: <id> is not a line of the current snapshot */

    add_color(hex: Hex);
    /* .effect: <hex> goes last in the palette */
    /* .details: the palette has no upper size, and may hold a color twice (v1's palette was the same) */
    /* .errors: <hex> is not a Hex */

    change_color(index: number, hex: Hex);
    /* .effect: the palette's color at <index> (0 is the first) becomes <hex>; the others, and the order, are as they were */
    /* .details: no element changes: each keeps its own copy of the color it was drawn in (the description), so what is on the page looks as it did */
    /* .errors: no color at <index>; <hex> is not a Hex */

    remove_color(index: number);
    /* .effect: takes the color at <index> out of the palette; those after it move up one place. No element changes */
    /* .errors: can_remove_color() is false; no color at <index> */

    can_remove_color(): boolean;
    /* .returns: whether the palette has more than one color: it is never empty */

    /** +inc4: for an LLM, which names two boxes and no coordinates **/

    connect(from: ElementId, to: ElementId, color: Hex);
    /* .effect: adds a line from the box <from> to the box <to> in <color>, with the next id: its ends are Links.route's (each 4px outside its box, on the line through the two middles), then p3 is seated on <to> (Links.seated: the head's vertex at the inner edge of <to>'s stroke, on that same line), and it is straight (Shapes.straight of p0 and the seated p3) and otherwise as add_line makes a line (width draw_width, no kickback, not dashed, no label, no file). from_box is <from> and to_box is <to> from the start. last_added becomes its id */
    /* .details: neither end is looked up: the caller named the boxes, and an end on a box stays on it though another box's border is nearer (specs/links.ts). From then on it is a line like any other: it follows its boxes, and an end put elsewhere is looked up */
    /* .errors: can_connect(<from>, <to>) is false; <color> is not a Hex */

    can_connect(from: ElementId, to: ElementId): boolean;
    /* .returns: whether connect(<from>, <to>) would add a line: both are boxes of the current snapshot, they are two boxes and not one, and Links.route does not refuse them (there is room for an arrow between them) */

    /** +inc5: a line's label put anywhere; a snapshot renamed or deleted (all were +inc1's; weston's brainstorm: "can reposition the label anywhere without moving the line", "snapshots are named snapshot_<index> by default but can rename") **/

    move_label(id: ElementId, off: Point);
    /* .effect: the label_off of the line <id> becomes <off>, as given: the middle of its label is <off> from its anchor (Shapes.line_geom, label_anchor and label_box). Nothing else of the line changes: it does not move, and its from_box, to_box are as they were */
    /* .details: a line that shows no label (no label, no file) takes it all the same: the label is there when it gets one. From then on the label keeps that offset as the line is moved, bent or swung (Shapes.moved, swung) */
    /* .errors: <id> is not a line of the current snapshot; <off> is not { x, y } of two finite numbers */

    rename_snapshot(id: SnapshotId, name: string);
    /* .effect: the name of the snapshot <id> becomes <name>, as given; its elements, its place in the row and which snapshot is current are as they were */
    /* .details: names need not differ: two snapshots may have one name. A new snapshot is still named "snapshot_<counter>" (new_snapshot) whatever the others are called */
    /* .errors: no snapshot <id>; <name> is empty or only whitespace */

    delete_snapshot(id: SnapshotId);
    /* .effect: takes <id> out of the row and forgets its name and its elements. When it was current, the one that takes its place in the row (the one after it) becomes current, or, when it was the last, the one before it. Another snapshot deleted: current stays. counter does not go back: its id is never used again, and neither are the ids of its elements (next_id stays) */
    /* .details: 09-Dec weston: "make sure we can delete a snapshot". It was +inc1's, as v1's key S-<delete> was (v1 asked first; here it is one undo step, Diagram.delete_snapshot). The row is never empty */
    /* .details: the file it pointed at is forgotten with it (its entry of files) */   // +inc6
    /* .errors: can_delete_snapshot() is false; no snapshot <id> */

    can_delete_snapshot(): boolean;
    /* .returns: whether there is more than one snapshot: the last one is not deleted */

    /** +inc6: a snapshot points at a file (weston, 09-Dec: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)") **/

    set_snapshot_file(id: SnapshotId, file: string | null);
    /* .effect: the snapshot <id> points at the file <file>, kept as given; null: it points at none (its entry of files is gone). Its name, its elements, its place in the row and which snapshot is current are as they were */
    /* .details: any snapshot, not only the current one. A path as the user gave it: absolute, from "~", or from the directory of the diagram's file. Nothing looks whether there is such a file (it is looked for when it is opened: specs/gui.ts, open_snapshot_file). Two snapshots may point at one file */
    /* .errors: no snapshot <id>; <file> is neither null nor a string; <file> is blank (empty or only whitespace) */

    /** +inc7: elements duplicated (weston, 10-Dec: "also make shift-d duplicate like the prototype"; v1's S-d) **/

    duplicate(ids: ElementId[], dx: number, dy: number);
    /* .effect: adds a copy of each of the elements <ids> to the current snapshot, shifted by <dx>, <dy> (Shapes.moved), each with the next id. The copies go after everything that is there (on top), in the order their originals were added, not the order of <ids>; an id named twice is copied once. A copy is its original in everything but its id and its place: color, width, text, label, label_off, file and the rest. last_added becomes the copies' ids, in that order */
    /* .details: a copied line: an end that was on a box that is also one of <ids> is on the copy of that box (from_box, to_box name the copy), and the line is shifted as a whole, as a line moved with its boxes is (move). Any other end, free or on a box that is not copied, is looked up afresh where it lands (Links.linked with those ends, among the boxes of the snapshot, the copies included: on the box whose border is nearest, within reach, or free; a p3 that lands on a box is seated on it). Then the lines are linked again: a free end of another line that is now in reach of a copied box is on it, where it is */
    /* .errors: <ids> is empty; one of <ids> is not in the current snapshot; <dx> or <dy> is not a finite number. Nothing is added and no id is used up when it is refused */

    /** reading **/

    elements(): Element[];
    /* .returns: copies of the elements of the current snapshot, in the order added */

    elements_of(snapshot: SnapshotId): Element[];
    /* .returns: copies of the elements of <snapshot>, in the order added */
    /* .errors: no snapshot <snapshot> */

    has_element(id: ElementId): boolean;
    /* .returns: whether the current snapshot holds an element <id> */

    type_of(id: ElementId): string;
    /* .returns: the type of the element <id> of the current snapshot: "box", "text", "line" or "brush" */
    /* .errors: has_element(<id>) is false */

    ids_touching(rect: Rect): ElementId[];
    /* .returns: the ids of the elements of the current snapshot that a marquee <rect> selects (Shapes.touches), in the order added */

    last_added(): ElementId[];
    /* .returns: state.last_added */

    snapshots(): SnapshotInfo[];
    /* .returns: id and name of every snapshot, in row order */   // -inc6
    /* .returns: id, name and file of every snapshot, in row order; file is null for a snapshot that points at none */   // +inc6

    current_snapshot(): SnapshotId;
    /* .returns: state.current */

    has_snapshot(id: SnapshotId): boolean;
    /* .returns: whether there is a snapshot <id> */

    palette(): Hex[];
    /* .returns: the palette, in order */

    page(): Size;
    /* .returns: state.page */


    /** +inc8: elements scaled (10-Dec weston: "scaling (also blender-like)") **/

    scale(ids: ElementId[], center: Point, sx: number, sy: number);
    /* .effect: scales the elements <ids> about <center> by <sx>, <sy> (Shapes.scaled) */
    /* .details: lines follow as in move: a line not of <ids> follows the boxes that are (Links.followed); an end of a line of <ids> that is on a box of <ids> stays on it and snaps to its border again (Links.seated for p3, then seated_tail for p0, unless that brings p0 nearer than 1px to p3); its other ends are looked up afresh where they land (Links.linked with those ends). Then the lines are linked again */
    /* .errors: <ids> is empty; one of <ids> is not in the current snapshot; <center> is not { x, y }; <sx> or <sy> is not a number above 0 */

}

// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. The verbs are what v1's main.js did to its doc object; the file's shape is specs/format.ts; the properties table is v1's model.js (PROPS, mutualProps) and main.js (applyProp)
// note: 09-Dec fewer modules (vibes/TODO_reduce_modules.md): Elements, Snapshots and Palette (and Props, +inc1) were modules under Doc, which mostly forwarded to them; their state and rules are Doc's own now. The element shapes are in specs/shapes.ts
// note: the core cut of full/specs/doc.ts: the protos of later increments (+inc1..4 there) are left out, and a sentence here that says "since +incN" is not for now

/**** Doc ****/
/* .description: the document: one diagram: its page, its palette, its row of snapshots and the elements of each, and the rules that span them. Every verb works on the current snapshot (the one shown and edited) unless it names another. It knows no history, no file, no selection and no tool: Diagram, over it, makes each verb an undoable step. A new Doc is a new diagram: one empty snapshot "snapshot_0", a palette of black and white, a 1600 x 900 page. Snapshots: a row, oldest on the left; each has an id (v1 knew a snapshot by its place in the row; with an id a delete does not renumber the others) and a name, and there is always at least one. Elements: boxes, texts, lines and brush strokes; every snapshot has its own list, in the order added (which is their order within a layer: latest on top). The ids come from one counter for the whole diagram, so an id is never used twice in a snapshot, and a snapshot copied from another keeps the ids of its elements. What a move, a resize or a marquee does to an element is Shapes'. Palette: its colors in order, never empty; an element keeps its own copy of the color it was drawn in, so changing or removing a palette color changes no element. Since +inc1 it also has the table of which properties an element type has and what may be set on them, behind the edit pane, which shows only the properties that every selected element has: color (all four types), width 1-24 (box, line, brush), fill none/tint/solid and radius 0-60 (box), dashed (box, line), text, size 8-120 and bold (text), label and kickback (line), file (line, since +inc3). Its state is in memory. */
import { type Point, type Rect } from "./bezier.js";
import { type Hex, type Element, type ElementId, type LinePoint, type Stroke, type Size } from "./shapes.js";

/*** datashapes ***/
type SnapshotId = number;
type SnapshotInfo = { id: SnapshotId, name: string };
type Row = { order: SnapshotId[], names: Record<SnapshotId, string>, current: SnapshotId, counter: number };   // the row of snapshots: state.order, names, current, counter
type All = { by_snapshot: Record<SnapshotId, Element[]>, next_id: ElementId };   // the elements of every snapshot: state.by_snapshot, next_id
type DocState = { page: Size, palette: Hex[], snapshots: Row, elements: All };   // everything a diagram is: what undo restores and what a file holds

/*** state ***/
var page: Size = { w: 1600, h: 900 };
var palette: Hex[] = ["#000000", "#ffffff"];   // diagram content, not a color of the application: it is not in the theme file
// the row of snapshots
var order: SnapshotId[] = [0];
var names: Record<SnapshotId, string> = { 0: "snapshot_0" };
var current: SnapshotId = 0;
var counter: number = 1;   // the id of the next snapshot, and the number in its name
// the elements
var by_snapshot: Record<SnapshotId, Element[]> = { 0: [] };
var next_id: ElementId = 1;
var last_added: ElementId[] = [];   // the ids the last add made: add_* (since +inc1 put_copies, since +inc4 connect)
// what a new element starts with (weston's brainstorm: draw width 6px, text bold at size 38)
var draw_width: number = 6;
var text_size: number = 38;
var box_radius: number = 6;

/*** child_modules ***/
/* @child Shapes shapes.ts */

/*** protos ***/
interface _interface {

    /** elements of the current snapshot **/
    // an element that is changed keeps its id and its place in the order; a refused verb uses up no id

    add_box(rect: Rect, color: Hex);
    /* .effect: adds a box of <rect> in <color>, with the next id: width draw_width, radius box_radius, no fill, not dashed. last_added becomes its id */
    /* .details: a box of no size (w or h 0) is taken, and so is a line whose ends are one point: the page does not send a press without a drag */
    /* .errors: <rect> has a negative w or h */

    add_text(at: Point, text: string, color: Hex);
    /* .effect: adds a text with its top left at <at>, with the next id: size text_size, bold. last_added becomes its id */
    /* .errors: <text> is empty or only whitespace */

    add_line(p0: Point, p3: Point, color: Hex);
    /* .effect: adds a straight line from <p0> to <p3> (Shapes.straight), with the next id: width draw_width, no kickback, not dashed, no label. last_added becomes its id */

    add_brush(points: Stroke, color: Hex);
    /* .effect: adds a brush stroke of Shapes.simplified(<points>), with the next id: width draw_width. last_added becomes its id */
    /* .errors: <points> is empty */

    move(ids: ElementId[], dx: number, dy: number);
    /* .effect: shifts the elements <ids> by <dx>, <dy> (Shapes.moved) */
    /* .errors: one of <ids> is not in the current snapshot; <ids> is empty */

    resize_box(id: ElementId, rect: Rect);
    /* .effect: the box <id> gets <rect> */
    /* .errors: <id> is not a box of the current snapshot; <rect> has a negative w or h */

    set_line_point(id: ElementId, point: LinePoint, to: Point);
    /* .effect: the line <id> becomes Shapes.with_point(line, <point>, <to>) */
    /* .errors: <id> is not a line of the current snapshot */

    set_text(id: ElementId, text: string);
    /* .effect: the text <id> gets <text>; an empty or all-whitespace <text> removes it */
    /* .errors: <id> is not a text of the current snapshot */

    remove(ids: ElementId[]);
    /* .effect: takes the elements <ids> out of the current snapshot, and of no other; their ids are never used again */
    /* .errors: one of <ids> is not in the current snapshot; <ids> is empty */

    /** snapshots **/

    new_snapshot();
    /* .effect: a new snapshot with id counter and name "snapshot_<counter>" goes last in the row, holding a copy of every element of the current one (ids and order kept), and becomes current; counter goes up by 1 */
    /* .details: a copy: a change in one snapshot is not a change in the other */

    select_snapshot(id: SnapshotId);
    /* .effect: <id> becomes current */
    /* .errors: no snapshot <id> */

    /** the whole document **/

    reset();
    /* .effect: the document becomes a new diagram, the starting state: one empty snapshot "snapshot_0", black and white, ids from 1, last_added [] */

    set_state(state: DocState);
    /* .effect: the document becomes <state>, taken as it is (the row in any order, its ids need not be 0..n); last_added becomes []. What is added next takes its counters (snapshots.counter, elements.next_id) */
    /* .errors: nothing changes when anything is refused. <state.palette> is empty, or one of its colors is not a Hex. <state.snapshots>: order is empty or has an id twice; names does not have exactly the ids of order; current is not in order; an id is not below counter. <state.elements>: its snapshots are not exactly those of the row; an id is used twice in one snapshot (the same id in two snapshots is how a copied snapshot is), or is not below next_id; an element is not a whole element of its type (specs/shapes.ts) */

    get_state(): DocState;
    /* .returns: a copy of the whole document */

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
    /* .returns: id and name of every snapshot, in row order */

    current_snapshot(): SnapshotId;
    /* .returns: state.current */

    has_snapshot(id: SnapshotId): boolean;
    /* .returns: whether there is a snapshot <id> */

    palette(): Hex[];
    /* .returns: the palette, in order */

    page(): Size;
    /* .returns: state.page */

}

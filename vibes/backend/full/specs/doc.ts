// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. The verbs are what v1's main.js did to its doc object; the file's shape is specs/format.ts

/**** Doc ****/
/* .description: the document: one diagram with its snapshots, their elements and its palette, and the rules that span them. Every verb works on the current snapshot unless it names another. It knows no history, no file, no selection and no tool: Diagram, over it, makes each verb an undoable step. A new Doc is a new diagram: one empty snapshot, a palette of black and white, a 1600 x 900 page. Its own state is the page size; the rest is its children's. */
import { type Point, type Rect } from "./bezier.js";
import { type Hex } from "./color.js";
import { type Element, type ElementId, type SnapshotId, type LinePoint, type Stroke, type All } from "./elements.js";
import { type SnapshotInfo, type Row } from "./snapshots.js";
import { type PropName, type PropValue, type Field } from "./props.js";   // +inc1

/*** datashapes ***/
type Size = { w: number, h: number };
type DocState = { page: Size, palette: Hex[], snapshots: Row, elements: All };   // everything a diagram is: what undo restores and what a file holds

/*** state ***/
var page: Size = { w: 1600, h: 900 };

/*** child_modules ***/
/* @child Elements elements.ts */
/* @child Snapshots snapshots.ts */
/* @child Palette palette.ts */
/* @child Shapes shapes.ts */
/* @child Props props.ts */   // +inc1
/* @child Links links.ts */   // +inc2

/*** protos ***/
interface _interface {

    /** elements of the current snapshot **/

    add_box(rect: Rect, color: Hex);
    /* .effect: adds a box (Elements.add_box) */
    /* .errors: what Elements.add_box refuses */

    add_text(at: Point, text: string, color: Hex);
    /* .effect: adds a text (Elements.add_text) */
    /* .errors: what Elements.add_text refuses */

    add_line(p0: Point, p3: Point, color: Hex);
    /* .effect: adds a straight line from <p0> to <p3> (Shapes.straight, Elements.add_line) */

    add_brush(points: Stroke, color: Hex);
    /* .effect: adds a brush stroke of Shapes.simplified(<points>) */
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
    /* .effect: takes the elements <ids> out of the current snapshot */
    /* .errors: one of <ids> is not in the current snapshot; <ids> is empty */

    /** snapshots **/

    new_snapshot();
    /* .effect: a new snapshot, last in the row, holding a copy of the current one's elements, becomes current (Snapshots.add, Elements.copy_snapshot) */

    select_snapshot(id: SnapshotId);
    /* .effect: <id> becomes current */
    /* .errors: no snapshot <id> */

    /** the whole document **/

    reset();
    /* .effect: the document becomes a new diagram: one empty snapshot "snapshot_0", black and white, ids from 1 */

    set_state(state: DocState);
    /* .effect: the document becomes <state> */
    /* .errors: what Snapshots.set_all, Elements.set_all and Palette.set_all refuse; the snapshots of <state.elements> are not exactly those of <state.snapshots> */

    get_state(): DocState;
    /* .returns: a copy of the whole document */

    /** +inc1: properties, labels, copies, palette, snapshot rename and delete **/

    set_prop(ids: ElementId[], prop: PropName, value: PropValue);
    /* .effect: sets <prop> to <value> on those of <ids> whose type has it (Props.with_prop) */
    /* .errors: one of <ids> is not in the current snapshot; none of them has <prop>; what Props.fitted refuses */

    move_label(id: ElementId, off: Point);
    /* .effect: the label_off of the line <id> becomes <off> */
    /* .errors: <id> is not a line of the current snapshot */

    put_copies(elements: Element[], dx: number, dy: number);
    /* .effect: adds copies of <elements>, shifted by <dx>, <dy>, to the current snapshot with new ids (Elements.put). Since +inc2 a copied line's ends are looked up among the boxes there, the copied ones included */
    /* .errors: <elements> is empty; what Elements.put refuses */

    rename_snapshot(id: SnapshotId, name: string);
    /* .effect: Snapshots.rename */
    /* .errors: what Snapshots.rename refuses */

    delete_snapshot(id: SnapshotId);
    /* .effect: Snapshots.remove, Elements.drop_snapshot */
    /* .errors: can_delete_snapshot() is false; no snapshot <id> */

    add_color(hex: Hex);
    /* .effect: Palette.add */
    /* .errors: what Palette.add refuses */

    change_color(index: number, hex: Hex);
    /* .effect: Palette.change */
    /* .errors: what Palette.change refuses */

    remove_color(index: number);
    /* .effect: Palette.remove */
    /* .errors: can_remove_color() is false; no color at <index> */

    fields(ids: ElementId[]): Field[];
    /* .returns: Props.fields of the elements <ids> of the current snapshot */
    /* .errors: one of <ids> is not in the current snapshot */

    can_delete_snapshot(): boolean;
    /* .returns: whether there is more than one snapshot */

    can_remove_color(): boolean;
    /* .returns: whether the palette has more than one color */

    /** +inc2: lines know their boxes **/

    relink_all();
    /* .effect: in every snapshot, every line's from_box and to_box are looked up again (Links.linked) */
    /* .details: for a file that was loaded: a v1 file has them stale or not at all. From +inc2 on the verbs above keep them right themselves: add_line, set_line_point, move (of a line) and put_copies look the line's ends up (Links.linked); add_box, resize_box and move (of a box without the line) run Links.after_boxes_changed; remove runs Links.after_boxes_removed */

    /** +inc4: for an LLM **/

    connect(from: ElementId, to: ElementId, color: Hex);
    /* .effect: adds a straight line from the box <from> to the box <to> (Links.route), on them from the start */
    /* .errors: <from> or <to> is not a box of the current snapshot; what Links.route refuses */

    can_connect(from: ElementId, to: ElementId): boolean;
    /* .returns: whether connect(<from>, <to>) would succeed */

    /** reading **/

    elements(): Element[];
    /* .returns: the elements of the current snapshot, in the order added */

    elements_of(snapshot: SnapshotId): Element[];
    /* .returns: the elements of <snapshot>, in the order added */
    /* .errors: no snapshot <snapshot> */

    has_element(id: ElementId): boolean;
    /* .returns: whether the current snapshot holds an element <id> */

    type_of(id: ElementId): string;
    /* .returns: the type of the element <id> of the current snapshot: "box", "text", "line" or "brush" */
    /* .errors: has_element(<id>) is false */

    ids_touching(rect: Rect): ElementId[];
    /* .returns: the ids of the elements of the current snapshot that a marquee <rect> selects (Shapes.touches), in the order added */

    last_added(): ElementId[];
    /* .returns: the ids the last add_*, put_copies or connect made (Elements.last_added) */

    snapshots(): SnapshotInfo[];
    /* .returns: Snapshots.list() */

    current_snapshot(): SnapshotId;
    /* .returns: Snapshots.current() */

    has_snapshot(id: SnapshotId): boolean;
    /* .returns: Snapshots.has(<id>) */

    palette(): Hex[];
    /* .returns: Palette.colors() */

    page(): Size;
    /* .returns: state.page */

}

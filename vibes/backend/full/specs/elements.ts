// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. The element shapes are v1's (model.js makeBox, makeText, makeLine, makeBrush), with labelOff written label_off

/**** Elements ****/
/* .description: the elements of every snapshot: boxes, texts, lines and brush strokes, each list in the order its elements were added (which is their order within a layer: latest on top). It makes the ids: one counter for the whole diagram, so an id is never used twice, and a snapshot copied from another keeps the ids of its elements. It checks shapes, not meaning: what a move or a resize does is Doc's and Shapes'. Its state is in memory. */
import { type Point, type Rect } from "./bezier.js";
import { type Hex } from "./color.js";

/*** datashapes ***/
type ElementId = number;
type SnapshotId = number;
type Stroke = [number, number][];   // a brush stroke's points, x then y
type LinePoint = "p0" | "c1" | "c2" | "p3";   // a line runs from p0 (where the drag began) to p3 (the arrow head); c1 and c2 bend it
type Box = { id: ElementId, type: "box", x: number, y: number, w: number, h: number, color: Hex, width: number, fill: "none" | "tint" | "solid", radius: number, dashed: boolean };
type Text = { id: ElementId, type: "text", x: number, y: number, text: string, color: Hex, size: number, bold: boolean };
type Line = {
    id: ElementId, type: "line", p0: Point, c1: Point, c2: Point, p3: Point, color: Hex, width: number,
    kickback: boolean, dashed: boolean,
    label: string,              // "" is no label
    label_off: Point | null,    // the label's position from its anchor on the line; null: beside the line
    from_box: ElementId | null, // the box p0 is on  // +inc2
    to_box: ElementId | null,   // the box p3 is on  // +inc2
    file: string | null,        // the file on disk the line points at  // +inc3
};
type Brush = { id: ElementId, type: "brush", points: Stroke, color: Hex, width: number };
type Element = Box | Text | Line | Brush;
type All = { by_snapshot: Record<SnapshotId, Element[]>, next_id: ElementId };

/*** state ***/
var by_snapshot: Record<SnapshotId, Element[]> = { 0: [] };   // the snapshot a new diagram starts with (Snapshots) has no elements
var next_id: ElementId = 1;
var last_added: ElementId[] = [];   // the ids the last add_* or put made
// what a new element starts with (weston's brainstorm: draw width 6px, text bold at size 38)
var draw_width: number = 6;
var text_size: number = 38;
var box_radius: number = 6;

/*** protos ***/
interface _interface {

    add_box(snapshot: SnapshotId, rect: Rect, color: Hex);
    /* .effect: adds a box of <rect> in <color> to <snapshot>, with the next id: width draw_width, radius box_radius, no fill, not dashed. last_added becomes its id */
    /* .details: a box of no size (w or h 0) is taken, and so is a line whose ends are one point: the page does not send a press without a drag */
    /* .errors: no snapshot <snapshot>; <rect> has a negative w or h */

    add_text(snapshot: SnapshotId, at: Point, text: string, color: Hex);
    /* .effect: adds a text with its top left at <at>: size text_size, bold. last_added becomes its id */
    /* .errors: no snapshot <snapshot>; <text> is empty or only whitespace */

    add_line(snapshot: SnapshotId, p0: Point, c1: Point, c2: Point, p3: Point, color: Hex);
    /* .effect: adds a line: width draw_width, no kickback, not dashed, no label. last_added becomes its id */
    /* .errors: no snapshot <snapshot> */

    add_brush(snapshot: SnapshotId, points: Stroke, color: Hex);
    /* .effect: adds a brush stroke of <points>: width draw_width. last_added becomes its id */
    /* .errors: no snapshot <snapshot>; <points> is empty */

    replace(snapshot: SnapshotId, elements: Element[]);
    /* .effect: each of <elements> takes the place of the element of <snapshot> with its id, which keeps its place in the order */
    /* .errors: no snapshot <snapshot>; one of <elements> has an id that is not in <snapshot>, another type than the element it replaces, or is not a whole element of its type */

    remove(snapshot: SnapshotId, ids: ElementId[]);
    /* .effect: takes the elements <ids> out of <snapshot> */
    /* .errors: no snapshot <snapshot>; one of <ids> is not in it */

    copy_snapshot(from: SnapshotId, to: SnapshotId);
    /* .effect: <to> becomes a snapshot holding a copy of every element of <from>, ids and order kept */
    /* .errors: no snapshot <from>; <to> exists */

    set_all(all: All);
    /* .effect: the elements of every snapshot and next_id become <all>; last_added becomes [] */
    /* .errors: an id is used twice in one snapshot, or is not below next_id; an element is not a whole element of its type */

    /** +inc1: copies, deleting a snapshot **/

    put(snapshot: SnapshotId, elements: Element[]);
    /* .effect: adds copies of <elements> to <snapshot> in the order given, each with the next id (its own id is ignored). last_added becomes their ids, in that order */
    /* .errors: no snapshot <snapshot>; one of <elements> is not a whole element of its type */

    drop_snapshot(snapshot: SnapshotId);
    /* .effect: forgets <snapshot> and its elements */
    /* .errors: no snapshot <snapshot> */

    /** reading **/

    of(snapshot: SnapshotId): Element[];
    /* .returns: copies of the elements of <snapshot>, in the order added */
    /* .errors: no snapshot <snapshot> */

    has(snapshot: SnapshotId, id: ElementId): boolean;
    /* .returns: whether <snapshot> exists and holds an element <id> */

    get(snapshot: SnapshotId, id: ElementId): Element;
    /* .returns: a copy of the element <id> of <snapshot> */
    /* .errors: has(<snapshot>, <id>) is false */

    last_added(): ElementId[];
    /* .returns: state.last_added */

    get_all(): All;
    /* .returns: a copy of the elements of every snapshot, and next_id */

}

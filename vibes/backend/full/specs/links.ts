// +inc2
// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. Which box an end is on is v1's rule (annotateLines, vibes/prototype/web/js/main.js), which ran only when a file was saved; here Doc keeps it on every change
// > 09-Dec-2026 [the 5 questions: 1, arrows follow their boxes] 1 yes.
// > [initial_brainstorm.txt] lines carry from_box, to_box under the hood / so it's easier for an LLM to read
// note: 09-Dec (vibes/TODO_plus3_export.md) an end that follows is rounded to one decimal: a resize left 163.33333333333331 in the saved file. The same rule as Shapes has for what it works out (specs/shapes.ts: coordinates are kept to one decimal)
// claude: his words settle that an end follows its box and that the line carries the ids. The rest is claude's (vibes/DESIGN_CALLS.md, lines): an end stays on its box when another box is put over it; a box that comes to lie under a free end takes it; where an end goes when its box is resized

/**** Links ****/
/* .description: which box each end of a line is on, and where an end goes when its box moves or is resized. No state, ylds only: the answers are kept on the lines themselves (from_box for p0, to_box for p3; null: the end is free), so the saved file says "this arrow goes from box 16 to box 12" to an LLM that reads it. Doc, which holds the lines, asks here on every change; the page bundles this module too, so a box being dragged takes its arrows along by the same rule before the backend has heard of it. Looking an end up (box_at): it is on the topmost box (the latest added) whose rect, grown by 12px on every side, holds the end's point; on none, it is free. An end is looked up when the user puts it somewhere (the line is drawn, the end is dragged, the line is moved without that box) and for as long as it is free: so a free end never lies on a box, and a box that is drawn, moved or resized over a free end takes it. An end that is on a box stays on that box, also when another box is put over it, until the user puts the end elsewhere or the box is gone, and it follows the box (followed). A line and its boxes are of one snapshot: from_box and to_box name boxes of the snapshot the line is in. */
import { type Point, type Rect } from "./bezier.js";
import { type Line, type Box, type ElementId } from "./shapes.js";

/*** datashapes ***/
type LineEnd = "p0" | "p3";   // p0 is the end from_box is about, p3 the end to_box is about
type BoxChange = { id: ElementId, before: Rect, after: Rect };   // one box moved or resized

/*** protos ***/
interface _interface {

    box_at(point: Point, boxes: Box[]): ElementId | null;
    /* .returns: the id of the last of <boxes> (they come in the order added, the topmost last) whose rect, grown by 12px on every side, holds <point>; a point on the edge of the grown rect is held. null when none does */

    linked(line: Line, afresh: LineEnd[], boxes: Box[]): Line;
    /* .returns: <line> with from_box and to_box as they are among <boxes>, which are all the boxes of its snapshot. An end is looked up (from_box = box_at(p0), to_box = box_at(p3)) when it is one of <afresh>, when it is free, or when its box is not one of <boxes>; any other end stays on its box. Nothing else of the line changes */
    /* .details: <afresh>: the ends the user has just put somewhere. [] for a line the user did not touch: only its free ends, and those whose box is gone, are looked up */

    followed(lines: Line[], changes: BoxChange[]): Line[];
    /* .returns: <lines>, in their order, with each end that is on the box of one of <changes> put where it follows that box to, and its control point shifted by as much (p0 takes c1 along, p3 takes c2, as Shapes.with_point does). No from_box or to_box changes, and a line with no end on a changed box is as it was. Where an end follows to, x and y each on their own, here for x: when the box is as wide as it was, the end shifts as the box's left edge did (so a box that moved takes its ends by the same move); otherwise an end left of the box keeps its distance from the left edge, an end right of it keeps its distance from the right edge, and an end between the two keeps its place in proportion, after.x + (x - before.x) x after.w / before.w, or goes to the left edge when the box had no width. Then every coordinate of an end on a changed box is rounded to one decimal (Math.round(v x 10) / 10, as Shapes.simplified rounds a stroke), and its control point is shifted by what the end moved after the rounding, and rounded the same way */
    /* .details: so an end on the box's edge stays on the edge, an end 12px outside stays 12px outside, and no end that was held by the grown rect leaves it (each to within the rounding, 0.05px) */
    /* .details: the rounding keeps long fractions out of the file: a third of a box's width is 163.3, not 163.33333333333331. An end on a changed box is rounded also where it did not move (a v1 file has long fractions everywhere); a line with no end on a changed box is not touched */

    /** +inc4: for an LLM, which names boxes and no coordinates **/

    route(from: Box, to: Box): Point[];
    /* .returns: p0 and p3 of a straight line from <from> to <to>: on the line between their centers, each 4px outside its box's edge. For a caller that names two boxes and no coordinates (an LLM) */
    /* .errors: <from> and <to> are one box; the boxes overlap so that no such line exists */

}

// +inc2
// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. The rule of which box an end is on is v1's annotateLines (main.js), which ran only when a file was saved; here Doc runs it on every change
// note: whether an end follows its box (after_boxes_changed) is an open question for weston: vibes/DESIGN_CALLS.md

/**** Links ****/
/* .description: which box each end of a line is on, and what happens to a line when its boxes change. No state, ylds only: the answers are kept on the lines themselves (from_box, to_box), so the saved file says "this arrow goes from box 16 to box 12" to an LLM that reads it. An end is on the topmost box (the latest added) whose rect, grown by 12px on every side, holds the end's point; on none, it is null. An end that is on a box stays on it for as long as the user does not move that end away and the box exists: it follows the box. */
import { type Point, type Rect } from "./bezier.js";
import { type Line, type Box, type ElementId } from "./elements.js";

/*** datashapes ***/
type BoxChange = { before: Box, after: Box };   // one box moved or resized

/*** protos ***/
interface _interface {

    box_at(point: Point, boxes: Box[]): ElementId | null;
    /* .returns: the id of the last of <boxes> (they come in the order added) whose rect, grown by 12px on every side, holds <point>; null when none does */

    linked(line: Line, boxes: Box[]): Line;
    /* .returns: <line> with from_box = box_at(p0) and to_box = box_at(p3) */
    /* .details: for a line the user just drew, moved, or dragged an end of, and for every line of a file that is loaded */

    after_boxes_changed(lines: Line[], changes: BoxChange[], boxes: Box[]): Line[];
    /* .returns: those of <lines> that are different after <changes>, as they are now. An end on a changed box follows it: after a move it shifts as the box did; after a resize it keeps its place in proportion to the box's rect; its control point shifts with it. An end on no box is looked up again among <boxes> (box_at), so a box drawn or moved under a free end takes it. <boxes>: every box as it is after the changes */

    after_boxes_removed(lines: Line[], removed: ElementId[]): Line[];
    /* .returns: those of <lines> with an end on one of <removed>, with that end on no box; the line stays where it is */

    /** +inc4: for an LLM, which names boxes and no coordinates **/

    route(from: Box, to: Box): Point[];
    /* .returns: p0 and p3 of a straight line from <from> to <to>: on the line between their centers, each 4px outside its box's edge. For a caller that names two boxes and no coordinates (an LLM) */
    /* .errors: <from> and <to> are one box; the boxes overlap so that no such line exists */

}

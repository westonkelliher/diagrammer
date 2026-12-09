// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. Which box an end is on is v1's rule (annotateLines, vibes/prototype/web/js/main.js), which ran only when a file was saved; here Doc keeps it on every change
// > 09-Dec-2026 [the 5 questions: 1, arrows follow their boxes] 1 yes.
// > [initial_brainstorm.txt] lines carry from_box, to_box under the hood / so it's easier for an LLM to read
// note: 09-Dec (vibes/TODO_plus3_export.md) an end that follows is rounded to one decimal: a resize left 163.33333333333331 in the saved file. The same rule as Shapes has for what it works out (specs/shapes.ts: coordinates are kept to one decimal)
// note: 09-Dec (vibes/TODO_followup_attach_hotkeys.md) which box an end is on is no longer "the topmost box whose rect, grown by 12px, holds it" (v1's rule) but the box whose border is nearest, within 24px. Only box_at changed; when an end is looked up, and that an end on a box stays on it, is as it was. weston, as the coordinator passed it on:
// > 09-Dec-2026 being *in* a box should be completely irrelevant. Arrows generally touch the edge or are very near the edge of the box they point to.
// > 09-Dec-2026 limit is good
// > 09-Dec-2026 the current reparenting behavior works quite well; the only change needed is the edge vs inside change.
// claude: the reach (24px: it was 12, and an arrow that ended 15px from a box stayed free), the distance (straight, so the reach is round at a corner) and the tie (the topmost) are claude's
// note: 09-Dec +4 (vibes/TODO_plus4_llm.md) route is spelled out: the first draft said "on the line between their centers, each 4px outside its box's edge" and no more
// claude: his words settle that an end follows its box and that the line carries the ids. The rest is claude's (vibes/DESIGN_CALLS.md, lines): an end stays on its box when another box is put over it; a box that comes to lie under a free end takes it; where an end goes when its box is resized
// note: cut from full/specs/links.ts by tools/cut_core.py: the core and +inc2 and +inc3 and +inc4 and +inc5. What is of another increment (marked +incN there) is left out

/**** Links ****/
/* .description: which box each end of a line is on, and where an end goes when its box moves or is resized. No state, ylds only: the answers are kept on the lines themselves (from_box for p0, to_box for p3; null: the end is free), so the saved file says "this arrow goes from box 16 to box 12" to an LLM that reads it. Doc, which holds the lines, asks here on every change; the page bundles this module too, so a box being dragged takes its arrows along by the same rule before the backend has heard of it. Looking an end up (box_at): it is on the box whose border is nearest to the end's point, when that border is no further than 24px away (the reach), measured the same from inside the box and from outside it; in reach of no border, it is free. Whether the point is inside a box counts for nothing: an end deep inside a big frame is far from the frame's border and is not on the frame, and a small box inside the frame has an end that is nearer to its own border. "In reach of a box" below and in specs/doc.ts: box_at gives that box. An end is looked up when the user puts it somewhere (the line is drawn, the end is dragged, the line is moved without that box) and for as long as it is free: so a free end is never in reach of a box, and a box that is drawn, moved or resized to where a free end is in its reach takes it. An end that is on a box stays on that box, also when another box's border comes nearer to it, until the user puts the end elsewhere or the box is gone, and it follows the box (followed). A line and its boxes are of one snapshot: from_box and to_box name boxes of the snapshot the line is in. */
import { type Point, type Rect } from "./bezier.js";
import { type Line, type Box, type ElementId } from "./shapes.js";

/*** datashapes ***/
type LineEnd = "p0" | "p3";   // p0 is the end from_box is about, p3 the end to_box is about
type BoxChange = { id: ElementId, before: Rect, after: Rect };   // one box moved or resized

/*** protos ***/
interface _interface {

    box_at(point: Point, boxes: Box[]): ElementId | null;
    /* .returns: the id of the box of <boxes> whose border is nearest to <point>, when that is no further than 24px; of boxes whose borders are equally near, the last of <boxes> (they come in the order added, the topmost last). null when no border is within 24px */
    /* .details: the border is the outline of the box's rect (x, y, w, h): its rounded corners and the width of its stroke are not counted. The distance from <point> to it: for a point outside the rect, the straight distance to the rect, sqrt(dx x dx + dy x dy), where dx is how far the point is left of the rect's left side or right of its right side (0 between them) and dy the same for top and bottom; for a point inside the rect or on its outline, the smallest of its distances to the four sides. So 10px inside and 10px outside are both 10, a point on the outline is 0, and the middle of a 200 x 100 box is 50 from its border: out of reach. A distance of exactly 24 is in reach. A box of no size is a point, and its border that point */

    linked(line: Line, afresh: LineEnd[], boxes: Box[]): Line;
    /* .returns: <line> with from_box and to_box as they are among <boxes>, which are all the boxes of its snapshot. An end is looked up (from_box = box_at(p0), to_box = box_at(p3)) when it is one of <afresh>, when it is free, or when its box is not one of <boxes>; any other end stays on its box. Nothing else of the line changes */
    /* .details: <afresh>: the ends the user has just put somewhere. [] for a line the user did not touch: only its free ends, and those whose box is gone, are looked up */

    followed(lines: Line[], changes: BoxChange[]): Line[];
    /* .returns: <lines>, in their order, with each end that is on the box of one of <changes> put where it follows that box to, and its control point shifted by as much (p0 takes c1 along, p3 takes c2, as Shapes.with_point does). No from_box or to_box changes, and a line with no end on a changed box is as it was. Where an end follows to, x and y each on their own, here for x: when the box is as wide as it was, the end shifts as the box's left edge did (so a box that moved takes its ends by the same move); otherwise an end left of the box keeps its distance from the left edge, an end right of it keeps its distance from the right edge, and an end between the two keeps its place in proportion, after.x + (x - before.x) x after.w / before.w, or goes to the left edge when the box had no width. Then every coordinate of an end on a changed box is rounded to one decimal (Math.round(v x 10) / 10, as Shapes.simplified rounds a stroke), and its control point is shifted by what the end moved after the rounding, and rounded the same way */
    /* .details: so an end on the box's border stays on the border, and an end outside the box stays as far from its border as it was (each to within the rounding, 0.05px): neither leaves the reach. An end inside the box keeps its place in proportion: a box that grows can leave it further inside than the reach (an end 20 inside a side is 40 inside when the box is twice the size). It is on its box all the same: an end on a box is not looked up again (linked) */
    /* .details: the rounding keeps long fractions out of the file: a third of a box's width is 163.3, not 163.33333333333331. An end on a changed box is rounded also where it did not move (a v1 file has long fractions everywhere); a line with no end on a changed box is not touched */

    /** for an LLM, which names boxes and no coordinates **/

    route(from: Box, to: Box): Point[];
    /* .returns: p0 and p3, in that order, of a straight arrow from <from> to <to>: both on the line through the middles of the two rects, p0 4px outside <from>'s outline and p3 4px outside <to>'s, each coordinate rounded to one decimal. For a caller that names two boxes and no coordinates (Doc.connect, for an LLM) */
    /* .details: with c the middle of <from>'s rect, e the middle of <to>'s, L the distance between them and d = (e - c) / L: a rect is left, going from its middle along d, after t = the smaller of (w / 2) / |d.x| and (h / 2) / |d.y| (the one whose d is 0 is left out; a box of no size: 0). p0 = c + d x (t of <from> + 4), p3 = e - d x (t of <to> + 4). So each end is 4px or less from its own box's border, well within the reach, and the arrow's round tip just clears a box's stroke */
    /* .errors: <from> or <to> is not a whole box; there is no room for the arrow: L is not more than t of <from> + t of <to> + 8 (the boxes overlap, touch, or are less than 8px apart along that line; two boxes with one middle; one box given twice) */

}

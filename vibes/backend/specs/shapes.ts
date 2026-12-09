// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. A port of v1: the numbers of a line's geometry that this spec does not give (the arrow head's points, the kickback arrow, which side a label without an offset is on) are v1's (vibes/prototype/web/js/render.js lineGeom, model.js labelAnchor, labelPos)
// note: from v1's model.js and render.js (bbox, translate, labelAnchor, labelPos, lineGeom, simplify) and main.js (marqueeHits, the handle rules)
// note: the core cut of full/specs/shapes.ts: the protos of later increments (+inc1..4 there) are left out, and a sentence here that says "since +incN" is not for now

/**** Shapes ****/
/* .description: where an element is and what moving it gives: bounding boxes, the geometry of a line (its path, arrow head, kickback arrow, label), and the rules of a move, a resize and a marquee. No state, ylds only: every proto takes elements and gives back numbers or new elements. Doc changes elements with it, Render draws with it, and the page bundles it to draw a drag in progress. */
import { type Point, type Rect, type Curve } from "./bezier.js";
import { type Element, type Line, type Box, type LinePoint, type Stroke } from "./elements.js";

/*** datashapes ***/
type LineGeom = {
    d: string,            // svg path data of the curve
    length: number,
    head: Point[],        // the arrow head at p3: three points
    head_len: number,     // 9 + width x 2.5
    kickback: Point[],    // the small arrow going the other way, beside the line near p3: tail, tip; [] when the line has none or is too short (length under head_len + 30)
    label_anchor: Point,  // where the label's connector meets the line: 40px before p3 along the line, never before the middle
    label_box: Rect,      // the label's box, centered on its position: the anchor plus label_off, or 34px to the side of the line when label_off is null. w is the label's width at size 21 plus 16, h is 31
};

/*** child_modules ***/
/* @child Bezier bezier.ts */
/* @child TextMetrics text_metrics.ts */

/*** protos ***/
interface _interface {

    bbox(element: Element): Rect;
    /* .returns: the rect around <element>: a box's own rect; a text's block from its top left; a brush's points; a line's curve (its label is not counted) */

    line_geom(line: Line): LineGeom;
    /* .returns: everything needed to draw <line> */

    straight(p0: Point, p3: Point): Curve;
    /* .returns: the straight curve from <p0> to <p3>: c1 and c2 a third and two thirds of the way */

    moved(element: Element, dx: number, dy: number): Element;
    /* .returns: <element> shifted by <dx>, <dy>: every point of it. A line's label keeps its offset from the line */

    with_point(line: Line, point: LinePoint, to: Point): Line;
    /* .returns: <line> with <point> at <to>. An end takes its control point along by the same shift: p0 carries c1, p3 carries c2. A control point moves alone */

    rect_of(a: Point, b: Point): Rect;
    /* .returns: the rect with <a> and <b> as opposite corners; w and h are never negative */

    simplified(points: Stroke): Stroke;
    /* .returns: a brush stroke without the points closer than 1.5px to the one kept before them; the first and the last are kept; coordinates rounded to one decimal */

    touches(element: Element, rect: Rect): boolean;
    /* .returns: whether a marquee <rect> selects <element>: their bboxes overlap. A box counts only when <rect> touches its edge, not when <rect> lies wholly inside it, so what is in a box can be selected without the box */

}

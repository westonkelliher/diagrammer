// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. A port of v1: the numbers of a line's geometry that this spec does not give (the arrow head's points, the kickback arrow, which side a label without an offset is on) are v1's (vibes/prototype/web/js/render.js lineGeom, model.js labelAnchor, labelPos)
// note: from v1's model.js and render.js (makeBox, makeText, makeLine, makeBrush, bbox, translate, labelAnchor, labelPos, lineGeom, simplify) and main.js (marqueeHits, the handle rules); the text widths replace v1's canvas measureText, which only a browser has
// note: 09-Dec fewer modules (vibes/TODO_reduce_modules.md): the element shapes were Elements', the text widths were the module TextMetrics, Hex was Color's. Color is now a pure helper file, modules/color.ts, described at Hex below
// note: 09-Dec weston dropped increment 1 (v1 parity: "we don't need v1 parity"). What full/specs marks +inc1 is not planned and is never cut into specs/ (tools/cut_core.py)

/**** Shapes ****/
/* .description: what an element is, where it is and what moving it gives: the shapes of the four element types (the datashapes below; label_off is v1's labelOff), bounding boxes, how wide text is, the geometry of a line (its path, arrow head, kickback arrow, label), and the rules of a move, a resize and a marquee. No state, ylds only: every proto takes elements and gives back numbers or new elements. Doc holds elements and changes them with it, Render draws with it, and the page bundles it to draw a drag in progress. Text is measured from a table of advance widths that is part of the module, not by a browser, so the backend, an LLM's export and the page all get the same box around the same text. The font is DM Sans in two weights, regular (400) and bold (700); its files are vendored under vibes/ (the page and the export load the same files), and the implementor generates the table from them: this spec names the font, the weights and the fallback rule (a character the table lacks counts as "n"), not the numbers. Kerning is left out: a width can be a few pixels off what the browser paints, which only shows in the box around a label. */
import { type Point, type Rect, type Curve } from "./bezier.js";

/*** datashapes ***/
// a color: "#rrggbb", or "#rrggbbaa" with alpha: "#" and 6 or 8 of 0-9 a-f, lowercase ("#AABBCC" is not one).
// Its rules are a pure helper file, modules/color.ts, not a module (no state, no protos; the page bundles it too):
//   is_hex(text): whether <text> is a Hex
//   split_alpha(hex): { hex, alpha }: <hex> without its alpha byte, and the alpha, 0 to 1 (byte / 255; 1 when it has none)
//   from_oklch({ l, c, h, a }): { hex, clipped }: the Hex of an OKLCH color (l 0-1, c 0-0.37, h 0-360, a 0-1), its chroma lowered until it fits sRGB (clipped: it was), an alpha byte only when a is below 1   // +inc1
//   to_oklch(hex): { l, c, h, a }: h is 0 for a gray. Both are the color editor's sliders: only the page calls them (a slider being scrubbed is frontend state)   // +inc1
type Hex = string;
type ElementId = number;
type Stroke = [number, number][];   // a brush stroke's points, x then y
type LinePoint = "p0" | "c1" | "c2" | "p3";   // a line runs from p0 (where the drag began) to p3 (the arrow head); c1 and c2 bend it
type Box = { id: ElementId, type: "box", x: number, y: number, w: number, h: number, color: Hex, width: number, fill: "none" | "tint" | "solid", radius: number, dashed: boolean };
type Text = { id: ElementId, type: "text", x: number, y: number, text: string, color: Hex, size: number, bold: boolean };
type Line = {
    id: ElementId, type: "line", p0: Point, c1: Point, c2: Point, p3: Point, color: Hex, width: number,
    kickback: boolean, dashed: boolean,
    label: string,              // "" is no label
    label_off: Point | null,    // the label's position from its anchor on the line; null: beside the line
    from_box: ElementId | null, // the id of the box p0 is on, a box of the line's own snapshot; null: that end is free (specs/links.ts)  // +inc2
    to_box: ElementId | null,   // the same for p3  // +inc2
    file: string | null,        // the file on disk the line points at  // +inc3
};
type Brush = { id: ElementId, type: "brush", points: Stroke, color: Hex, width: number };
type Element = Box | Text | Line | Brush;   // a whole element of its type has every field of it, each of its kind (a color is a Hex; w, h, width, radius and size are not negative; a brush has at least one point)
type Size = { w: number, h: number };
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

/*** protos ***/
interface _interface {

    bbox(element: Element): Rect;
    /* .returns: the rect around <element>: a box's own rect; a text's block (text_block) from its top left; a brush's points; a line's curve (its label is not counted) */

    line_geom(line: Line): LineGeom;
    /* .returns: everything needed to draw <line> */

    straight(p0: Point, p3: Point): Curve;
    /* .returns: the straight curve from <p0> to <p3>: c1 and c2 a third and two thirds of the way */

    moved(element: Element, dx: number, dy: number): Element;
    /* .returns: <element> shifted by <dx>, <dy>: every point of it. A line's label keeps its offset from the line */
    /* .details: Shapes knows no boxes under a line's ends: moved and with_point give the line back with the from_box and to_box it came with. Doc keeps them right, with Links */   // +inc2

    with_point(line: Line, point: LinePoint, to: Point): Line;
    /* .returns: <line> with <point> at <to>. An end takes its control point along by the same shift: p0 carries c1, p3 carries c2. A control point moves alone */

    rect_of(a: Point, b: Point): Rect;
    /* .returns: the rect with <a> and <b> as opposite corners; w and h are never negative */

    simplified(points: Stroke): Stroke;
    /* .returns: a brush stroke without the points closer than 1.5px to the one kept before them; the first and the last are kept; coordinates rounded to one decimal */

    touches(element: Element, rect: Rect): boolean;
    /* .returns: whether a marquee <rect> selects <element>: their bboxes overlap. A box counts only when <rect> touches its edge, not when <rect> lies wholly inside it, so what is in a box can be selected without the box */

    /** text widths (were TextMetrics) **/

    text_width(text: string, size: number, bold: boolean): number;
    /* .returns: the width in pixels of <text> on one line at font size <size>: the sum of its characters' advances, bold or regular. A character the table lacks counts as "n" */
    /* .errors: <text> has a line break */

    text_block(text: string, size: number, bold: boolean): Size;
    /* .returns: the box of <text> broken at its line breaks: w is the widest line (an empty line counts as one space), h is lines x <size> x 1.25 */

}

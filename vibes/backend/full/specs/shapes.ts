// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. A port of v1: the numbers of a line's geometry that this spec does not give (the arrow head's points, the kickback arrow, which side a label without an offset is on) are v1's (vibes/prototype/web/js/render.js lineGeom, model.js labelAnchor, labelPos)
// note: from v1's model.js and render.js (makeBox, makeText, makeLine, makeBrush, bbox, translate, labelAnchor, labelPos, lineGeom, simplify) and main.js (marqueeHits, the handle rules); the text widths replace v1's canvas measureText, which only a browser has
// note: 09-Dec fewer modules (vibes/TODO_reduce_modules.md): the element shapes were Elements', the text widths were the module TextMetrics, Hex was Color's. Color is now a pure helper file, modules/color.ts, described at Hex below
// note: 09-Dec weston dropped increment 1 (v1 parity: "we don't need v1 parity"). What full/specs marks +inc1 is not planned and is never cut into specs/ (tools/cut_core.py)
// note: 09-Dec (vibes/TODO_plus3_export.md) coordinates are kept to one decimal. A drawn line's control points were thirds as they came (weston's diagrams/quicktest.json: "c1": {"x": 762.8333333333334, "y": 528.7666666666667}), a moved element had what adding two decimals leaves (100.30000000000001), an end that followed a resize had 163.33333333333331
// note: 09-Dec (vibes/TODO_plus3_export.md) weston: "instead of the triangle arrow head I prefer something a little more like what the arrow tool icon shows". The icon (app/web/src/draw.ts, TOOL_ICONS "line": M4 20L19 5M11 5h8v8, stroke 2, round caps and joins) is a shaft that runs to the tip and two barbs back from it, each 45 degrees off the shaft and 4 strokes long, not filled. LineGeom's head is that now, for the line's head and the kickback arrow's, wherever a line is drawn (canvas, thumbnails, exported pictures). Only how a line is drawn: no file and no element changed
// note: 09-Dec (vibes/TODO_plus3_export.md) the edge of a line runs to its head and under all of it, as v1 has it since its commit 7739625. Before, the edge stopped head_len + 6 before p3 and the head had none. Where the stroke and the edge run is LineGeom's (shaft, dash, edge), so Render computes none of it and a test can read it

/**** Shapes ****/
/* .description: what an element is, where it is and what moving it gives: the shapes of the four element types (the datashapes below; label_off is v1's labelOff), bounding boxes, how wide text is, the geometry of a line (its path, arrow head, kickback arrow, label), and the rules of a move, a resize and a marquee. No state, ylds only: every proto takes elements and gives back numbers or new elements. Doc holds elements and changes them with it, Render draws with it, and the page bundles it to draw a drag in progress. Text is measured from a table of advance widths that is part of the module, not by a browser, so the backend, an LLM's export and the page all get the same box around the same text. The font is DM Sans in two weights, regular (400) and bold (700); its files are vendored under vibes/ (the page and the export load the same files), and the implementor generates the table from them: this spec names the font, the weights and the fallback rule (a character the table lacks counts as "n"), not the numbers. Kerning is left out: a width can be a few pixels off what the browser paints, which only shows in the box around a label. Coordinates are kept to one decimal: where a proto works out a coordinate of an element or a curve it gives back (straight, moved, with_point; Links.followed too), it rounds it, Math.round(v x 10) / 10, so no long fraction gets into the document or its file; what it was given it gives back as given. The page rounds what it sends the same way. */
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
    file: string | null,        // the file on disk the line points at: a path as the user gave it (absolute, from "~", or from the directory of the diagram's file), never blank (empty or only whitespace); null: none (specs/gui.ts, set_file and open_pointed_file)  // +inc3
};
type Brush = { id: ElementId, type: "brush", points: Stroke, color: Hex, width: number };
type Element = Box | Text | Line | Brush;   // a whole element of its type has every field of it, each of its kind (a color is a Hex; w, h, width, radius and size are not negative; a brush has at least one point)
type Size = { w: number, h: number };
type LineGeom = {
    d: string,            // svg path data of the curve
    length: number,
    head: Point[],        // the arrow head at p3, an open chevron like the line tool's icon: three points, one barb's end, the vertex, the other barb's end, drawn as two strokes of the line's width with round ends and a round corner. The vertex V is width / 2 back from p3 along the line's direction there, so the round tip of the stroke is at p3: the tip of the head is the line's end. Each barb reaches r = 6 + width x 1.75 back from the vertex and r out to its side (45 degrees off the line, as the icon's barbs are). With d the line's direction at p3 (a unit vector) and n = (-d.y, d.x): V = p3 - d x width / 2, and the three are V - (d + n) x r, V, V - (d - n) x r
    head_len: number,     // 9 + width x 2.5: the size of the head, about the length of a barb (14 at width 2, 24 at 6, 39 at 12); what the kickback arrow keeps clear of
    shaft: number,        // how far along the curve, from p0, the line's stroke is drawn: to the head's vertex, length - width / 2, never under 0
    dash: number[],       // the stroke's stroke-dasharray. Not dashed: [shaft, length + 10]. Dashed: [width x 4, width x 3]
    dash_offset: number,  // its stroke-dashoffset. Not dashed: 0. Dashed: (width x 4 - shaft) modulo (width x 7), from 0 to under width x 7: a dash ends at the vertex, a whole one when the line is long enough, and the gap after it covers what is left, so no stub of a dash sticks out of the head. What does not fit a whole dash is at the start
    kickback: Point[],    // the small arrow going the other way, beside the line near p3: tail, tip; [] when the line has none or is too short (length under head_len + 30 + width). It lies 7 + width x 1.5 to the side (d.y, -d.x), from length - head_len - 2 - width along the line (clear of the head's barb on that side) back by the smallest of 34, length x 0.4 and that distance
    kickback_head: Point[],   // the kickback arrow's head, a chevron of three points as head is: its tip is kickback[1], its direction from kickback[0] to kickback[1], its stroke k = max(1.5, width x 0.75) wide, its vertex k / 2 back from the tip, its reach 3 + k x 1.5; [] when kickback is []. The kickback's own stroke runs from its tail to that vertex
    edge: { from: number, to: number } | null,   // the stretch of the curve that has an edge in the paper's color, as lengths along it from p0: from 8 to shaft, where the head's edge takes over (the head's edge is under the whole head: its own three points, stroked wider); null when shaft is not above 8
    label_text: string,   // what the label shows: the line's label; when that is "" and the line points at a file, the last part of the file's path (what follows its last "/"; the whole path when nothing does); "" when neither: no label is drawn  // +inc3
    label_anchor: Point,  // where the label's connector meets the line: 40px before p3 along the line, never before the middle
    label_box: Rect,      // the label's box, centered on its position: the anchor plus label_off, or 34px to the side of the line when label_off is null. w is the label's width at size 21 plus 16, h is 31
                          // +inc3: the label's width is that of label_text: a line with a file and no label has a box as wide as the file's name
};

/*** child_modules ***/
/* @child Bezier bezier.ts */

/*** protos ***/
interface _interface {

    bbox(element: Element): Rect;
    /* .returns: the rect around <element>: a box's own rect; a text's block (text_block) from its top left; a brush's points; a line's curve and, when the line is longer than 1px (when its head is drawn), the three points of its head, line_geom's (its label is not counted). So what a marquee takes and the box round a selected line agree with the arrow that is drawn */

    line_geom(line: Line): LineGeom;
    /* .returns: everything needed to draw <line> */

    straight(p0: Point, p3: Point): Curve;
    /* .returns: the straight curve from <p0> to <p3>: c1 and c2 a third and two thirds of the way, each coordinate rounded to one decimal; p0 and p3 as given */

    moved(element: Element, dx: number, dy: number): Element;
    /* .returns: <element> shifted by <dx>, <dy>: every point of it, each coordinate rounded to one decimal. A line's label keeps its offset from the line */
    /* .details: Shapes knows no boxes under a line's ends: moved and with_point give the line back with the from_box and to_box it came with. Doc keeps them right, with Links */   // +inc2

    with_point(line: Line, point: LinePoint, to: Point): Line;
    /* .returns: <line> with <point> at <to>, as given. An end takes its control point along by the same shift, rounded to one decimal: p0 carries c1, p3 carries c2. A control point moves alone */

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

    /** +inc3: a whole line dragged by one end (09-Dec weston: with Shift held a line's end stretches and swings the whole line) **/

    swung(line: Line, end: "p0" | "p3", to: Point): Line;
    /* .returns: <line> with <end> at <to>, as given, the other end where it was, and the curve between them the shape it was: c1 and c2 are turned and scaled about the other end, by the one turn and scale that take <end> from where it was to <to>, each coordinate rounded to one decimal. With F the other end, v = <end> - F, u = <to> - F, a = (u.x v.x + u.y v.y) / |v|^2 and b = (u.y v.x - u.x v.y) / |v|^2, a point P goes to F + (a p.x - b p.y, b p.x + a p.y), p = P - F. Nothing else of the line changes: its label keeps its offset from the line (label_off as it was, as in moved), and from_box, to_box are the ones it came with */
    /* .details: two cases have no such turn and scale. <to> nearer than 1px to the other end: the line as it was, nothing changed (let go there it would be a point, and its shape gone for good). Otherwise a line whose two ends are at one place: with_point(<line>, <end>, <to>). The page bundles this: what it shows while the end is dragged and what Doc.swing_line stores are the same numbers */
    /* .errors: <line> is not a whole line; <end> is neither "p0" nor "p3"; <to> is not { x, y } */

}

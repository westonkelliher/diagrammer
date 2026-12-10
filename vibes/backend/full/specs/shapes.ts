// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. A port of v1: the numbers of a line's geometry that this spec does not give (the arrow head's points, the kickback arrow, which side a label without an offset is on) are v1's (vibes/prototype/web/js/render.js lineGeom, model.js labelAnchor, labelPos)
// note: from v1's model.js and render.js (makeBox, makeText, makeLine, makeBrush, bbox, translate, labelAnchor, labelPos, lineGeom, simplify) and main.js (marqueeHits, the handle rules); the text widths replace v1's canvas measureText, which only a browser has
// note: 09-Dec fewer modules (vibes/TODO_reduce_modules.md): the element shapes were Elements', the text widths were the module TextMetrics, Hex was Color's. Color is now a pure helper file, modules/color.ts, described at Hex below
// note: 09-Dec weston dropped increment 1 (v1 parity: "we don't need v1 parity"). What full/specs marks +inc1 is not planned and is never cut into specs/ (tools/cut_core.py)
// note: 09-Dec (vibes/TODO_plus3_export.md) coordinates are kept to one decimal. A drawn line's control points were thirds as they came (weston's diagrams/quicktest.json: "c1": {"x": 762.8333333333334, "y": 528.7666666666667}), a moved element had what adding two decimals leaves (100.30000000000001), an end that followed a resize had 163.33333333333331
// note: 09-Dec (vibes/TODO_plus3_export.md) weston: "instead of the triangle arrow head I prefer something a little more like what the arrow tool icon shows". The icon (app/web/src/draw.ts, TOOL_ICONS "line": M4 20L19 5M11 5h8v8, stroke 2, round caps and joins) is a shaft that runs to the tip and two barbs back from it, each 45 degrees off the shaft and 4 strokes long, not filled. LineGeom's head is that now, for the line's head and the kickback arrow's, wherever a line is drawn (canvas, thumbnails, exported pictures). Only how a line is drawn: no file and no element changed
// note: 09-Dec (vibes/DESIGN_CALLS.md, arrow seat) weston: "i want arrow endpoint to look more like this in terms of the white around it", and his mark of the edge he wants: not the barbs stroked wider but one solid shape, narrow along the line above the head, flaring out in a concave curve to the barbs' ends, along their outer sides to the tip, the inside of the chevron filled (head_edge). And for the kickback arrow: "let's make it only have one side of the chevron (the side that is outside the main line). the line segment nearest the main line that makes up half the chevron should go" (kickback_head: two points). The construction (two quadratics with the axis point level with the barbs' ends as control) is the coordinator's; where the flare starts (r x 0.75 above the barbs' ends) was tuned by eye against his mark
// note: 09-Dec (vibes/TODO_plus3_export.md) the edge of a line runs to its head and under all of it, as v1 has it since its commit 7739625. Before, the edge stopped head_len + 6 before p3 and the head had none. Where the stroke and the edge run is LineGeom's (shaft, dash, edge), so Render computes none of it and a test can read it
// note: 09-Dec +5 (vibes/TODO_plus5_brainstorm.md): weston: "following initial_brainstorm.txt is a requirement". Two things of the brainstorm are worked out here, both stateless, so the page bundles them with the rest of Shapes and a test reaches them as protos: which properties every one of the selected elements has (fields: "edit pane ... has only properties mutual between all selected elements"), and a color from and to the four sliders ("add a color brings up 4 sliders for hue, luminosity, chroma, and alpha": from_oklch, to_oklch, v1's color.js). The edit pane drawn from fields was +inc1's Doc.fields and the vsj's edit_pane: here the page draws it from the vsj's canvas, so no event's answer changes

/**** Shapes ****/
/* .description: what an element is, where it is and what moving it gives: the shapes of the four element types (the datashapes below; label_off is v1's labelOff), bounding boxes, how wide text is, the geometry of a line (its path, arrow head, kickback arrow, label), and the rules of a move, a resize and a marquee. No state, ylds only: every proto takes elements and gives back numbers or new elements. Doc holds elements and changes them with it, Render draws with it, and the page bundles it to draw a drag in progress. Text is measured from a table of advance widths that is part of the module, not by a browser, so the backend, an LLM's export and the page all get the same box around the same text. The font is DM Sans in two weights, regular (400) and bold (700); its files are vendored under vibes/ (the page and the export load the same files), and the implementor generates the table from them: this spec names the font, the weights and the fallback rule (a character the table lacks counts as "n"), not the numbers. Kerning is left out: a width can be a few pixels off what the browser paints, which only shows in the box around a label. Coordinates are kept to one decimal: where a proto works out a coordinate of an element or a curve it gives back (straight, moved, with_point; Links.followed too), it rounds it, Math.round(v x 10) / 10, so no long fraction gets into the document or its file; what it was given it gives back as given. The page rounds what it sends the same way. */
import { type Point, type Rect, type Curve } from "./bezier.js";
import { type PropName, type PropValue } from "./doc.js";   // +inc5

/*** datashapes ***/
// a color: "#rrggbb", or "#rrggbbaa" with alpha: "#" and 6 or 8 of 0-9 a-f, lowercase ("#AABBCC" is not one).
// Its rules are a pure helper file, modules/color.ts, not a module (no state, no protos; the page bundles it too):
//   is_hex(text): whether <text> is a Hex
//   split_alpha(hex): { hex, alpha }: <hex> without its alpha byte, and the alpha, 0 to 1 (byte / 255; 1 when it has none)
//   from_oklch({ l, c, h, a }): { hex, clipped }: the Hex of an OKLCH color (l 0-1, c 0-0.37, h 0-360, a 0-1), its chroma lowered until it fits sRGB (clipped: it was), an alpha byte only when a is below 1   // +inc1
//   to_oklch(hex): { l, c, h, a }: h is 0 for a gray. Both are the color editor's sliders: only the page calls them (a slider being scrubbed is frontend state)   // +inc1
//   the OKLCH math of the color dialog's four sliders is not the helper's: it is Shapes' own protos, from_oklch and to_oklch (below), so it is tested on its own   // +inc5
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
type Oklch = { l: number, c: number, h: number, a: number };   // a color as the color dialog's four sliders give it: luminosity l 0 to 1, chroma c from 0 (0.37 is the slider's end), hue h in degrees 0 to 360, alpha a 0 to 1  // +inc5
type Field = {   // one control of the edit pane: a property that every selected element has (fields)  // +inc5
    prop: PropName,   // +inc5
    kind: "color" | "number" | "enum" | "bool" | "string" | "path",   // which control the page draws: color, width / radius / size, fill, dashed / bold / kickback, label, file  // +inc5
    min: number | null, max: number | null,   // of a number: width 1 and 24, radius 0 and 60, size 8 and 120; null for the others  // +inc5
    options: string[],                        // of an enum (fill): ["none", "tint", "solid"]; [] for the others  // +inc5
    value: PropValue,                         // what every one of the elements has; null when mixed (and for a file that none of them points at)  // +inc5
    mixed: boolean,                           // the elements do not all have the same value  // +inc5
};   // +inc5
type LineGeom = {
    d: string,            // svg path data of the curve
    length: number,
    head: Point[],        // the arrow head at p3, an open chevron like the line tool's icon: three points, one barb's end, the vertex, the other barb's end, drawn as two strokes of the line's width with round ends and a round corner. The vertex V is width / 2 back from p3 along the line's direction there, so the round tip of the stroke is at p3: the tip of the head is the line's end. Each barb reaches r = 6 + width x 1.75 back from the vertex and r out to its side (45 degrees off the line, as the icon's barbs are). With d the line's direction at p3 (a unit vector) and n = (-d.y, d.x): V = p3 - d x width / 2, and the three are V - (d + n) x r, V, V - (d - n) x r
    head_len: number,     // 9 + width x 2.5: the size of the head, about the length of a barb (14 at width 2, 24 at 6, 39 at 12); what the kickback arrow keeps clear of
    shaft: number,        // how far along the curve, from p0, the line's stroke is drawn: to the head's vertex, length - width / 2, never under 0
    dash: number[],       // the stroke's stroke-dasharray. Not dashed: [shaft, length + 10]. Dashed: [width x 4, width x 3]
    dash_offset: number,  // its stroke-dashoffset. Not dashed: 0. Dashed: (width x 4 - shaft) modulo (width x 7), from 0 to under width x 7: a dash ends at the vertex, a whole one when the line is long enough, and the gap after it covers what is left, so no stub of a dash sticks out of the head. What does not fit a whole dash is at the start
    kickback: Point[],    // the small arrow going the other way, beside the line near p3: tail, tip; [] when the line has none or is too short (length under head_len + 30 + width). It lies 7 + width x 1.5 to the side (d.y, -d.x), from length - head_len - 2 - width along the line (clear of the head's barb on that side) back by the smallest of 34, length x 0.4 and that distance
    kickback_head: Point[],   // the kickback arrow's head, half a chevron: two points, its vertex and the end of its one barb, the barb on the side away from the line. Worked out as head is: its tip is kickback[1], its direction from kickback[0] to kickback[1], its stroke k = max(1.5, width x 0.75) wide, its vertex k / 2 back from the tip, its reach 3 + k x 1.5; of the chevron's three points (barb, vertex, barb) the vertex and the barb further from the line. [] when kickback is []. The kickback's own stroke runs from its tail to that vertex
    edge: { from: number, to: number } | null,   // the stretch of the curve that has an edge in the paper's color, as lengths along it from p0: from 8 to shaft, where the head's edge takes over (head_edge, under the whole head); null when shaft is not above 8
    head_edge: string,    // svg path data of the edge in the paper's color under the head: one closed shape, which Render fills and strokes 6px wider than the line with round joins. With E1, V, E2 the three points of head, r the barbs' reach and d the direction at p3: B = V - d x r, the point of the head's axis level with the barbs' ends, and S = B - d x r x 0.75, further back along it. The path: M E1 L V L E2 Q B S Q B E1 Z (each number to two decimals). So the edge runs along both sides of the line above the head, flares out to the barbs' ends in a concave curve (each quadratic leaves its barb's end towards B and comes into S along the line), follows the barbs' outer sides to the round tip, and fills the inside of the chevron: whatever the head lies on is cut across its whole width. The kickback's half head has the plain edge: its two points stroked wider (Render)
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

    scaled(element: Element, center: Point, sx: number, sy: number): Element;   // +inc8
    /* .returns: <element> scaled about <center> by <sx> across and <sy> down (10-Dec weston: "scaling (also blender-like)"): every point P of it goes to center + ((P.x - center.x) x sx, (P.y - center.y) x sy), each coordinate rounded to one decimal. A box: its top left goes so, w x sx and h x sy (rounded). A text: its top left goes so; its size x sx when sx = sy (rounded, never under 1), otherwise as it was. A line: its four points; label_off, from_box, to_box as they were. A brush: each point. No stroke's width is scaled */   // +inc8
    /* .errors: <element> is not a whole element; <center> is not { x, y }; <sx> or <sy> is not a number above 0 */   // +inc8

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

    /** +inc5: the edit pane's fields; a color as the color dialog's four sliders give it (weston's brainstorm, 09-Dec: "following initial_brainstorm.txt is a requirement") **/

    fields(elements: Element[]): Field[];
    /* .returns: one Field for each property that every one of <elements> has, in the order of this table, and [] for no elements. The table (the properties of specs/doc.ts, set_prop; the ranges are the ones set_prop keeps a number within): color (box, text, line, brush) kind "color"; width (box, line, brush) "number", 1 to 24; fill (box) "enum", none / tint / solid; radius (box) "number", 0 to 60; dashed (box, line) "bool"; size (text) "number", 8 to 120; bold (text) "bool"; label (line) "string"; kickback (line) "bool"; file (line) "path". value is the value the elements have when every one has the same (a color compared as its text, "#000000" and "#000000ff" are two values), with mixed false; otherwise value null and mixed true */
    /* .details: so one box gives color, width, fill, radius, dashed; one text color, size, bold; one line color, width, dashed, label, kickback, file; one brush stroke color, width. A box and a line: color, width, dashed. A box and a brush stroke, or a line and a brush stroke: color, width. A text with anything else: color alone, and all four types: color alone (the brainstorm: "color is always there since all elements have color property"). The text of a text is not a property here: it is edited on the canvas (Gui.set_text) */
    /* .details: the page bundles this: the edit pane on the right of the canvas is drawn from fields of the selected elements of the vsj's canvas (specs/gui.ts, set_prop) */
    /* .errors: one of <elements> is not a whole element of its type */

    from_oklch(color: Oklch): { hex: Hex, clipped: boolean };
    /* .returns: the Hex of the OKLCH color <color> (v1's color.js, oklchToHex). OKLab from it: a = c x cos(h), b = c x sin(h) (h in radians: h x pi / 180). Then l_ = (l + 0.3963377774 a + 0.2158037573 b)^3, m_ = (l - 0.1055613458 a - 0.0638541728 b)^3, s_ = (l - 0.0894841775 a - 1.291485548 b)^3, and the linear sRGB r = 4.0767416621 l_ - 3.3077115913 m_ + 0.2309699292 s_, g = -1.2684380046 l_ + 2.6097574011 m_ - 0.3413193965 s_, b = -0.0041960863 l_ - 0.7034186147 m_ + 1.707614701 s_. In gamut: every one of r, g, b from -0.0001 to 1.0001. Not in gamut: clipped is true, and the chroma is lowered by 24 halvings between 0 and c (the middle is kept as the new low when it is in gamut, else as the new high) and the color is that of the low end. Each of r, g, b is then clamped to 0..1, made gamma sRGB (12.92 v up to 0.0031308, else 1.055 v^(1/2.4) - 0.055), clamped to 0..1 again, times 255, rounded (Math.round) and written as two lowercase hex digits. An alpha byte, Math.round(a x 255), is written only when a is below 1 */
    /* .details: the color dialog's sliders (specs/vsj.ts, PaletteBar): a slider moved gives the dialog's text this. clipped: the dialog says the chroma was lowered to fit */
    /* .errors: one of l, c, h, a is not a finite number; l is not 0 to 1; c is below 0; a is not 0 to 1 */

    to_oklch(hex: Hex): Oklch;
    /* .returns: <hex> as the four sliders show it (v1's color.js, hexToOklch): r, g, b its three bytes / 255, each made linear (v / 12.92 up to 0.04045, else ((v + 0.055) / 1.055)^2.4); l_ = cbrt(0.4122214708 r + 0.5363325363 g + 0.0514459929 b), m_ = cbrt(0.2119034982 r + 0.6806995451 g + 0.1073969566 b), s_ = cbrt(0.0883024619 r + 0.2817188376 g + 0.6299787005 b); l = 0.2104542553 l_ + 0.793617785 m_ - 0.0040720468 s_, A = 1.9779984951 l_ - 2.428592205 m_ + 0.4505937099 s_, B = 0.0259040371 l_ + 0.7827717662 m_ - 0.808675766 s_; c = sqrt(A^2 + B^2); h = atan2(B, A) in degrees, plus 360 when below 0, and 0 for a gray (c below 0.0001); a = the alpha byte / 255, 1 without one. l, c and a are rounded to 5 decimals, h to 3 (Math.round(v x 10^n) / 10^n) */
    /* .details: rounded so that a test and the page see the same numbers; it is enough that from_oklch(to_oklch(<hex>)).hex is <hex> again (no color drifts as the dialog opens and closes) */
    /* .errors: <hex> is not a Hex */

}

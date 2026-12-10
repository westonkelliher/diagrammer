// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// Shapes Implementation //// (spec: specs/shapes.ts)
// What an element is, where it is and what moving it gives: the shapes of the four element types,
// bounding boxes, how wide text is, a line's geometry, and the rules of a move, a resize and a
// marquee. No state, ylds only: every proto takes elements and gives back numbers or new elements.
// A port of v1's model.js and render.js (bbox, translate, labelAnchor, labelPos, lineGeom, simplify)
// and main.js (marqueeHits, the handle rules). Text is measured in DM Sans, regular (400) and bold
// (700), from a table of advance widths (dm_sans_widths.ts, generated from the vendored font files
// by vibes/fonts/gen_widths.mjs), not by a browser. No kerning.
// Since +3 all of a line's drawing is line_geom's: its head (an open chevron, as the line tool's
// icon has), how far its stroke runs, its dashes and where its edge in the paper's color runs, so
// Render works none of it out. Coordinates a proto works out (straight, moved, with_point, swung)
// are rounded to one decimal; what it is given it gives back as given.
import { type YldResult, ok, err, isErr, val, isObj, isStr, isBool, isNum, isPoint, isRect, copy } from "./_util.ts"
import { element_problem, isStroke, PROPS, PROP_ORDER } from "./checks.ts"
import { is_hex, split_alpha } from "./color.ts"
import { UNITS_PER_EM, REGULAR, BOLD } from "./dm_sans_widths.ts"
import { _module as Bezier } from "./_bezier.ts"
import type { Point, Rect, Curve } from "./_bezier.ts"
import type { PropName, PropValue } from "./_doc.ts"

// -- datashapes -- //
export type Hex = string;   // a color: "#rrggbb", or "#rrggbbaa" with alpha, lowercase. Its rules are the pure helper color.ts
export type ElementId = number;
export type Stroke = [number, number][];   // a brush stroke's points, x then y
export type LinePoint = "p0" | "c1" | "c2" | "p3";   // a line runs from p0 (where the drag began) to p3 (the arrow head); c1 and c2 bend it
export type Box = { id: ElementId, type: "box", x: number, y: number, w: number, h: number, color: Hex, width: number, fill: "none" | "tint" | "solid", radius: number, dashed: boolean };
export type Text = { id: ElementId, type: "text", x: number, y: number, text: string, color: Hex, size: number, bold: boolean };
export type Line = {
    id: ElementId, type: "line", p0: Point, c1: Point, c2: Point, p3: Point, color: Hex, width: number,
    kickback: boolean, dashed: boolean,
    label: string,              // "" is no label
    label_off: Point | null,    // the label's position from its anchor on the line; null: beside the line
    from_box: ElementId | null, // the id of the box p0 is on, a box of the line's own snapshot; null: that end is free (specs/links.ts)
    to_box: ElementId | null,   // the same for p3
    file: string | null,        // the file on disk the line points at: a path as the user gave it, never blank; null: none
};
export type Brush = { id: ElementId, type: "brush", points: Stroke, color: Hex, width: number };
export type Element = Box | Text | Line | Brush;   // a whole element of its type has every field of it, each of its kind (checks.ts: element_problem)
export type Size = { w: number, h: number };
export type Oklch = { l: number, c: number, h: number, a: number };   // a color as the color dialog's four sliders give it: luminosity l 0 to 1, chroma c from 0 (0.37 is the slider's end), hue h in degrees 0 to 360, alpha a 0 to 1
export type Field = {   // one control of the edit pane: a property that every selected element has (fields)
    prop: PropName,
    kind: "color" | "number" | "enum" | "bool" | "string" | "path",
    min: number | null, max: number | null,
    options: string[],
    value: PropValue,      // what every one of the elements has; null when mixed
    mixed: boolean,
};
export type LineGeom = {
    d: string,            // svg path data of the curve
    length: number,
    head: Point[],        // the arrow head at p3, an open chevron: one barb's end, the vertex, the other barb's end. The vertex is width / 2 back from p3 (the round tip of the stroke is at p3); each barb reaches 6 + width x 1.75 back and as far out to its side
    head_len: number,     // 9 + width x 2.5: the size of the head; what the kickback arrow keeps clear of
    shaft: number,        // how far along the curve, from p0, the line's stroke is drawn: to the head's vertex, length - width / 2, never under 0
    dash: number[],       // the stroke's stroke-dasharray. Not dashed: [shaft, length + 10]. Dashed: [width x 4, width x 3]
    dash_offset: number,  // its stroke-dashoffset. Not dashed: 0. Dashed: (width x 4 - shaft) modulo (width x 7): a dash ends at the vertex
    kickback: Point[],    // the small arrow going the other way, beside the line near p3: tail, tip; [] when the line has none or is too short (length under head_len + 30 + width)
    kickback_head: Point[],   // the kickback arrow's head, half a chevron: its vertex and its one barb's end, the barb away from the line; its tip is kickback[1], its stroke max(1.5, width x 0.75); [] when kickback is []
    edge: { from: number, to: number } | null,   // the stretch of the curve that has an edge in the paper's color, as lengths along it from p0: from 8 to shaft; null when shaft is not above 8
    head_edge: string,    // svg path data of the closed shape under the head in the paper's color (filled and stroked wider by Render): the chevron, then concave curves from the barbs' ends to the line above the head
    label_text: string,   // what the label shows: the line's label; when that is "" and the line points at a file, the last part of the file's path; "" when neither
    label_anchor: Point,  // where the label's connector meets the line: 40px before p3 along the line, never before the middle
    label_box: Rect,      // the label's box, centered on its position: the anchor plus label_off, or 34px to the side of the line when label_off is null. w is the width of label_text at size 21 plus 16, h is 31
};

// -- helpers (pure) -- //
const LABEL_SIZE = 21          // the font size of a line's label
const LABEL_PAD_W = 16         // added to the label's width
const LABEL_H = 31             // LABEL_SIZE + 10
const LABEL_BACK = 40          // the anchor is this far before p3 along the line
const LABEL_ASIDE = 34         // a label with no label_off is this far to the side of the line
const SIMPLIFY_TOLERANCE = 1.5
const EDGE_FROM = 8            // a line's edge in the paper's color begins this far after p0: the start still touches what it is on
const SWING_MIN = 1            // swung: an end put nearer than this to the other end changes nothing

// a coordinate as the document keeps it: one decimal
const r1 = (v: number): number => Math.round(v * 10) / 10

// an open chevron (a line's arrow head, a kickback arrow's): one barb's end, the vertex, the other
// barb's end. Its round tip is at <tip>, it points along the unit direction <dir>, its stroke is
// <stroke> wide (so the vertex is stroke / 2 back from the tip) and each barb reaches <reach> back
// from the vertex and <reach> out to its side: 45 degrees off the line, as the line tool's icon has
function chevron(tip: Point, dir: Point, stroke: number, reach: number): Point[] {
    const n = { x: -dir.y, y: dir.x }
    const v = { x: tip.x - dir.x * stroke / 2, y: tip.y - dir.y * stroke / 2 }
    return [
        { x: v.x - (dir.x + n.x) * reach, y: v.y - (dir.y + n.y) * reach },
        v,
        { x: v.x - (dir.x - n.x) * reach, y: v.y - (dir.y - n.y) * reach },
    ]
}

// the closed shape of a head's edge (specs/shapes.ts, LineGeom.head_edge): <head> is the chevron (barb's end,
// vertex, barb's end), <dir> its direction, <reach> its barbs'. B is the head's axis level with the barbs' ends,
// S further back along it: each barb's end curves into S with B as control, so the flare is concave
const FLARE = 0.75   // how far above the barbs' ends the edge begins to flare, in reaches
function head_edge_of(head: Point[], dir: Point, reach: number): string {
    const v = head[1]
    const b = { x: v.x - dir.x * reach, y: v.y - dir.y * reach }
    const s = { x: b.x - dir.x * reach * FLARE, y: b.y - dir.y * reach * FLARE }
    return `M${pt(head[0])}L${pt(v)}L${pt(head[2])}Q${pt(b)} ${pt(s)}Q${pt(b)} ${pt(head[0])}Z`
}

// what a line's label shows: its label; with none, the name of the file it points at (what
// follows the last "/" of the path; the whole path when nothing does); "" when neither
function label_text_of(line: Line): string {
    if (line.label !== "") return line.label
    if (line.file === null) return ""
    const name = line.file.slice(line.file.lastIndexOf("/") + 1)
    if (name === "") return line.file
    return name
}

// a number as svg path data has it: two decimals
const f = (n: number): number => Math.round(n * 100) / 100
const pt = (p: Point): string => `${f(p.x)} ${f(p.y)}`

function is_line(x: unknown): x is Line {
    return isObj(x) && x.type === "line" && element_problem(x) === null
}

function curve_of(line: Line): Curve {
    return { p0: line.p0, c1: line.c1, c2: line.c2, p3: line.p3 }
}

// the point of <curve> at the arc length <s>
function point_at_length(curve: Curve, s: number): YldResult<Point> {
    const t = Bezier.t_at_length({ curve, s })
    if (isErr(t)) return t
    return Bezier.point_at({ curve, t: val(t) })
}

// the two points of a line's kickback arrow, tail then tip; [] when it has none or is too short
function kickback_of(line: Line, curve: Curve, length: number, head_len: number): YldResult<Point[]> {
    if (!line.kickback) return ok([])
    if (length < head_len + 30 + line.width) return ok([])
    const off = 7 + line.width * 1.5
    // from clear of the head's barb on that side, back by the smallest of 34, 0.4 of the line and what there is
    const s1 = length - head_len - 2 - line.width
    const k_len = Math.min(34, length * 0.4, s1)
    const s2 = s1 - k_len
    const t1 = Bezier.t_at_length({ curve, s: s1 })
    if (isErr(t1)) return t1
    const t2 = Bezier.t_at_length({ curve, s: s2 })
    if (isErr(t2)) return t2
    const dir = Bezier.tangent_at({ curve, t: (val(t1) + val(t2)) / 2 })
    if (isErr(dir)) return dir
    const a = Bezier.point_at({ curve, t: val(t1) })
    if (isErr(a)) return a
    const b = Bezier.point_at({ curve, t: val(t2) })
    if (isErr(b)) return b
    // to the side of the line
    const side = { x: val(dir).y, y: -val(dir).x }
    const tail = { x: val(a).x + side.x * off, y: val(a).y + side.y * off }
    const tip = { x: val(b).x + side.x * off, y: val(b).y + side.y * off }
    return ok([tail, tip])
}

// -- text widths -- //
const FALLBACK = 0x6e   // "n": what a character the table lacks counts as
const LINE_HEIGHT = 1.25

// the width in pixels of one line of text: the sum of its characters' advances
function line_width(text: string, size: number, bold: boolean): number {
    let table = REGULAR
    if (bold) table = BOLD
    let units = 0
    for (const ch of text) {
        const code = ch.codePointAt(0) as number
        let advance = table[code]
        if (advance === undefined) advance = table[FALLBACK]
        units += advance
    }
    return units * size / UNITS_PER_EM
}

// the box of a text broken at its line breaks: as wide as its widest line (an empty line counts as one space)
function block_of(text: string, size: number, bold: boolean): Size {
    const lines = text.split("\n")
    let widest = 0
    for (const line of lines) {
        let w = 0
        if (line === "") {
            w = line_width(" ", size, bold)
        } else {
            w = line_width(line, size, bold)
        }
        if (w > widest) widest = w
    }
    return { w: widest, h: lines.length * size * LINE_HEIGHT }
}

// the width of a line's label at LABEL_SIZE; a label with line breaks is as wide as its widest line
function label_width(label: string): number {
    if (label.includes("\n")) return block_of(label, LABEL_SIZE, false).w
    return line_width(label, LABEL_SIZE, false)
}

// -- the color dialog's OKLCH math (v1's color.js) -- //
// pure: the linear sRGB of the OKLCH color <l>, <c>, <h> (h in degrees)
function oklch_linear(l: number, c: number, h: number): number[] {
    const hr = h * Math.PI / 180
    const a = c * Math.cos(hr)
    const b = c * Math.sin(hr)
    const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
    return [
        4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
        -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
        -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
    ]
}

// pure: whether every one of <rgb> is from -0.0001 to 1.0001
function in_gamut(rgb: number[]): boolean {
    return rgb.every(v => v >= -1e-4 && v <= 1 + 1e-4)
}

// pure: <v> within 0..1
function unit(v: number): number {
    return Math.min(1, Math.max(0, v))
}

// pure: a 0..255 byte as two lowercase hex digits
function byte_hex(v: number): string {
    return Math.round(v).toString(16).padStart(2, "0")
}

// pure: <v> rounded to <n> decimals
function round_to(v: number, n: number): number {
    const f = 10 ** n
    return Math.round(v * f) / f
}

// -- interface -- //
interface _interface {
    bbox(args: { element: Element }): YldResult<Rect>;
    line_geom(args: { line: Line }): YldResult<LineGeom>;
    straight(args: { p0: Point, p3: Point }): YldResult<Curve>;
    moved(args: { element: Element, dx: number, dy: number }): YldResult<Element>;
    scaled(args: { element: Element, center: Point, sx: number, sy: number }): YldResult<Element>;
    with_point(args: { line: Line, point: LinePoint, to: Point }): YldResult<Line>;
    rect_of(args: { a: Point, b: Point }): YldResult<Rect>;
    simplified(args: { points: Stroke }): YldResult<Stroke>;
    touches(args: { element: Element, rect: Rect }): YldResult<boolean>;
    text_width(args: { text: string, size: number, bold: boolean }): YldResult<number>;
    text_block(args: { text: string, size: number, bold: boolean }): YldResult<Size>;
    swung(args: { line: Line, end: "p0" | "p3", to: Point }): YldResult<Line>;
    fields(args: { elements: Element[] }): YldResult<Field[]>;
    from_oklch(args: { color: Oklch }): YldResult<{ hex: Hex, clipped: boolean }>;
    to_oklch(args: { hex: Hex }): YldResult<Oklch>;
}

export const _muts: string[] = [];

export const _module: _interface = {

    bbox(args: { element: Element }): YldResult<Rect> {
        if (!isObj(args)) return err("bbox: args must be { element }")
        const problem = element_problem(args.element)
        if (problem !== null) return err(`bbox: ${problem}`)
        const el = args.element
        if (el.type === "box") {
            return ok({ x: el.x, y: el.y, w: el.w, h: el.h })
        } else if (el.type === "text") {
            const block = block_of(el.text, el.size, el.bold)
            return ok({ x: el.x, y: el.y, w: block.w, h: block.h })
        } else if (el.type === "brush") {
            let min_x = Infinity
            let min_y = Infinity
            let max_x = -Infinity
            let max_y = -Infinity
            for (const p of el.points) {
                if (p[0] < min_x) min_x = p[0]
                if (p[1] < min_y) min_y = p[1]
                if (p[0] > max_x) max_x = p[0]
                if (p[1] > max_y) max_y = p[1]
            }
            return ok({ x: min_x, y: min_y, w: max_x - min_x, h: max_y - min_y })
        } else {
            const bounds = Bezier.bounds({ curve: curve_of(el) })
            if (isErr(bounds)) return bounds
            const geom = _module.line_geom({ line: el })
            if (isErr(geom)) return geom
            // a line of 1px or less has no head drawn
            if (!(val(geom).length > 1)) return bounds
            const b = val(bounds)
            let min_x = b.x
            let min_y = b.y
            let max_x = b.x + b.w
            let max_y = b.y + b.h
            for (const p of val(geom).head) {
                if (p.x < min_x) min_x = p.x
                if (p.y < min_y) min_y = p.y
                if (p.x > max_x) max_x = p.x
                if (p.y > max_y) max_y = p.y
            }
            return ok({ x: min_x, y: min_y, w: max_x - min_x, h: max_y - min_y })
        }
    },
    /* .returns: the rect around <element>: a box's own rect; a text's block (text_block) from its top left; a brush's points; a line's curve and, when the line is longer than 1px (when its head is drawn), the three points of its head, line_geom's (its label is not counted). So what a marquee takes and the box round a selected line agree with the arrow that is drawn */

    line_geom(args: { line: Line }): YldResult<LineGeom> {
        if (!isObj(args) || !is_line(args.line)) return err("line_geom: line must be a whole line")
        const line = args.line
        const curve = curve_of(line)
        const d = `M${pt(line.p0)}C${pt(line.c1)} ${pt(line.c2)} ${pt(line.p3)}`
        const length_r = Bezier.length({ curve })
        if (isErr(length_r)) return length_r
        const length = val(length_r)
        const head_len = 9 + line.width * 2.5

        // the arrow head: an open chevron whose round tip is p3, along the line's direction there
        const end_dir = Bezier.tangent_at({ curve, t: 1 })
        if (isErr(end_dir)) return end_dir
        const reach = 6 + line.width * 1.75
        const head = chevron(line.p3, val(end_dir), line.width, reach)
        const head_edge = head_edge_of(head, val(end_dir), reach)

        // the stroke runs to the head's vertex; dashed, a dash ends there
        const shaft = Math.max(0, length - line.width / 2)
        let dash = [shaft, length + 10]
        let dash_offset = 0
        if (line.dashed) {
            const on = line.width * 4
            const period = line.width * 7
            dash = [on, line.width * 3]
            if (period > 0) dash_offset = (((on - shaft) % period) + period) % period
        }
        let edge: { from: number, to: number } | null = null
        if (shaft > EDGE_FROM) edge = { from: EDGE_FROM, to: shaft }

        const kickback = kickback_of(line, curve, length, head_len)
        if (isErr(kickback)) return kickback
        let kickback_head: Point[] = []
        if (val(kickback).length === 2) {
            const tail = val(kickback)[0]
            const tip = val(kickback)[1]
            let n = Math.hypot(tip.x - tail.x, tip.y - tail.y)
            if (n === 0) n = 1
            const k = Math.max(1.5, line.width * 0.75)
            // half a chevron: the vertex and the barb away from the line. The kickback runs against the
            // line and lies on the side (d.y, -d.x) of it, which is the side of the chevron's last barb
            const whole = chevron(tip, { x: (tip.x - tail.x) / n, y: (tip.y - tail.y) / n }, k, 3 + k * 1.5)
            kickback_head = [whole[1], whole[2]]
        }

        const anchor = point_at_length(curve, Math.max(length * 0.5, length - LABEL_BACK))
        if (isErr(anchor)) return anchor
        const label_anchor = val(anchor)
        let center: Point
        if (line.label_off !== null) {
            center = { x: label_anchor.x + line.label_off.x, y: label_anchor.y + line.label_off.y }
        } else {
            const near_end = Bezier.tangent_at({ curve, t: 0.9 })
            if (isErr(near_end)) return near_end
            center = { x: label_anchor.x - val(near_end).y * LABEL_ASIDE, y: label_anchor.y + val(near_end).x * LABEL_ASIDE }
        }
        const label_text = label_text_of(line)
        const w = label_width(label_text) + LABEL_PAD_W
        const label_box = { x: center.x - w / 2, y: center.y - LABEL_H / 2, w, h: LABEL_H }

        return ok({
            d, length, head, head_len, shaft, dash, dash_offset, kickback: val(kickback), kickback_head, edge, head_edge,
            label_text, label_anchor, label_box,
        })
    },
    /* .returns: everything needed to draw <line> */

    straight(args: { p0: Point, p3: Point }): YldResult<Curve> {
        if (!isObj(args) || !isPoint(args.p0) || !isPoint(args.p3)) return err("straight: p0 and p3 must each be { x, y }")
        const p0 = args.p0
        const p3 = args.p3
        return ok({
            p0: { x: p0.x, y: p0.y },
            c1: { x: r1(p0.x + (p3.x - p0.x) / 3), y: r1(p0.y + (p3.y - p0.y) / 3) },
            c2: { x: r1(p0.x + (p3.x - p0.x) * 2 / 3), y: r1(p0.y + (p3.y - p0.y) * 2 / 3) },
            p3: { x: p3.x, y: p3.y },
        })
    },
    /* .returns: the straight curve from <p0> to <p3>: c1 and c2 a third and two thirds of the way, each coordinate rounded to one decimal; p0 and p3 as given */

    moved(args: { element: Element, dx: number, dy: number }): YldResult<Element> {
        if (!isObj(args)) return err("moved: args must be { element, dx, dy }")
        const problem = element_problem(args.element)
        if (problem !== null) return err(`moved: ${problem}`)
        if (!isNum(args.dx) || !isNum(args.dy)) return err("moved: dx and dy must be numbers")
        const dx = args.dx
        const dy = args.dy
        const el = copy(args.element)
        if (el.type === "box") {
            el.x = r1(el.x + dx)
            el.y = r1(el.y + dy)
        } else if (el.type === "text") {
            el.x = r1(el.x + dx)
            el.y = r1(el.y + dy)
        } else if (el.type === "line") {
            // label_off is from the line's own anchor, so the label comes along
            el.p0 = { x: r1(el.p0.x + dx), y: r1(el.p0.y + dy) }
            el.c1 = { x: r1(el.c1.x + dx), y: r1(el.c1.y + dy) }
            el.c2 = { x: r1(el.c2.x + dx), y: r1(el.c2.y + dy) }
            el.p3 = { x: r1(el.p3.x + dx), y: r1(el.p3.y + dy) }
        } else {
            el.points = el.points.map(p => [r1(p[0] + dx), r1(p[1] + dy)])
        }
        return ok(el)
    },
    /* .returns: <element> shifted by <dx>, <dy>: every point of it, each coordinate rounded to one decimal. A line's label keeps its offset from the line */
    /* .details: Shapes knows no boxes under a line's ends: moved and with_point give the line back with the from_box and to_box it came with. Doc keeps them right, with Links */

    scaled(args: { element: Element, center: Point, sx: number, sy: number }): YldResult<Element> {
        if (!isObj(args)) return err("scaled: args must be { element, center, sx, sy }")
        const problem = element_problem(args.element)
        if (problem !== null) return err(`scaled: ${problem}`)
        if (!isPoint(args.center)) return err("scaled: center must be { x, y }")
        if (!isNum(args.sx) || !isNum(args.sy) || !(args.sx > 0) || !(args.sy > 0)) return err("scaled: sx and sy must be numbers above 0")
        const c = args.center
        const sx = args.sx
        const sy = args.sy
        const sp = (p: Point): Point => ({ x: r1(c.x + (p.x - c.x) * sx), y: r1(c.y + (p.y - c.y) * sy) })
        const el = copy(args.element)
        if (el.type === "box") {
            const at = sp({ x: el.x, y: el.y })
            el.x = at.x
            el.y = at.y
            el.w = r1(el.w * sx)
            el.h = r1(el.h * sy)
        } else if (el.type === "text") {
            const at = sp({ x: el.x, y: el.y })
            el.x = at.x
            el.y = at.y
            if (sx === sy) el.size = Math.max(1, r1(el.size * sx))
        } else if (el.type === "line") {
            el.p0 = sp(el.p0)
            el.c1 = sp(el.c1)
            el.c2 = sp(el.c2)
            el.p3 = sp(el.p3)
        } else {
            el.points = el.points.map(p => { const q = sp({ x: p[0], y: p[1] }); return [q.x, q.y] })
        }
        return ok(el)
    },
    /* .returns: <element> scaled about <center> by <sx> across and <sy> down (10-Dec weston: "scaling (also blender-like)"): every point P of it goes to center + ((P.x - center.x) x sx, (P.y - center.y) x sy), each coordinate rounded to one decimal. A box: its top left goes so, w x sx and h x sy. A text: its top left goes so; its size x sx when sx = sy (rounded, never under 1), otherwise as it was. A line: its four points; its label keeps its offset. A brush: each point. No stroke's width is scaled */

    with_point(args: { line: Line, point: LinePoint, to: Point }): YldResult<Line> {
        if (!isObj(args) || !is_line(args.line)) return err("with_point: line must be a whole line")
        if (!isPoint(args.to)) return err("with_point: to must be { x, y }")
        const line = copy(args.line)
        const to = { x: args.to.x, y: args.to.y }
        if (args.point === "p0") {
            const dx = to.x - line.p0.x
            const dy = to.y - line.p0.y
            line.p0 = to
            line.c1 = { x: r1(line.c1.x + dx), y: r1(line.c1.y + dy) }
        } else if (args.point === "p3") {
            const dx = to.x - line.p3.x
            const dy = to.y - line.p3.y
            line.p3 = to
            line.c2 = { x: r1(line.c2.x + dx), y: r1(line.c2.y + dy) }
        } else if (args.point === "c1") {
            line.c1 = to
        } else if (args.point === "c2") {
            line.c2 = to
        } else {
            return err(`with_point: point must be p0, c1, c2 or p3: ${JSON.stringify(args.point)}`)
        }
        return ok(line)
    },
    /* .returns: <line> with <point> at <to>, as given. An end takes its control point along by the same shift, rounded to one decimal: p0 carries c1, p3 carries c2. A control point moves alone */

    rect_of(args: { a: Point, b: Point }): YldResult<Rect> {
        if (!isObj(args) || !isPoint(args.a) || !isPoint(args.b)) return err("rect_of: a and b must each be { x, y }")
        const a = args.a
        const b = args.b
        return ok({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) })
    },
    /* .returns: the rect with <a> and <b> as opposite corners; w and h are never negative */

    simplified(args: { points: Stroke }): YldResult<Stroke> {
        if (!isObj(args) || !isStroke(args.points)) return err("simplified: points must be a list of [x, y]")
        const points = args.points
        if (points.length === 0) return ok([])
        // the places of the points kept: the first, each one at least the tolerance from the one kept before it, the last
        const kept: number[] = [0]
        for (let i = 1; i < points.length; i++) {
            const q = points[kept[kept.length - 1]]
            const p = points[i]
            if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= SIMPLIFY_TOLERANCE) kept.push(i)
        }
        const last = points.length - 1
        if (kept[kept.length - 1] !== last) kept.push(last)
        const out: Stroke = []
        for (const i of kept) {
            out.push([Math.round(points[i][0] * 10) / 10, Math.round(points[i][1] * 10) / 10])
        }
        return ok(out)
    },
    /* .returns: a brush stroke without the points closer than 1.5px to the one kept before them; the first and the last are kept; coordinates rounded to one decimal */

    touches(args: { element: Element, rect: Rect }): YldResult<boolean> {
        if (!isObj(args)) return err("touches: args must be { element, rect }")
        if (!isRect(args.rect)) return err("touches: rect must be { x, y, w, h }")
        const box = _module.bbox({ element: args.element })
        if (isErr(box)) return box
        const b = val(box)
        const r = args.rect
        const overlap = b.x <= r.x + r.w && b.x + b.w >= r.x && b.y <= r.y + r.h && b.y + b.h >= r.y
        if (!overlap) return ok(false)
        if (args.element.type !== "box") return ok(true)
        // a box: not when the marquee lies wholly inside its edge
        const k = args.element.width / 2
        const inside = r.x > b.x + k && r.y > b.y + k && r.x + r.w < b.x + b.w - k && r.y + r.h < b.y + b.h - k
        return ok(!inside)
    },
    /* .returns: whether a marquee <rect> selects <element>: their bboxes overlap. A box counts only when <rect> touches its edge, not when <rect> lies wholly inside it, so what is in a box can be selected without the box */

    /** text widths (were TextMetrics) **/

    text_width(args: { text: string, size: number, bold: boolean }): YldResult<number> {
        if (!isObj(args) || !isStr(args.text)) return err("text_width: text must be a string")
        if (!isNum(args.size)) return err("text_width: size must be a number")
        if (!isBool(args.bold)) return err("text_width: bold must be a boolean")
        if (args.text.includes("\n")) return err("text_width: text has a line break (text_block measures several lines)")
        return ok(line_width(args.text, args.size, args.bold))
    },
    /* .returns: the width in pixels of <text> on one line at font size <size>: the sum of its characters' advances, bold or regular. A character the table lacks counts as "n" */
    /* .errors: <text> has a line break */

    text_block(args: { text: string, size: number, bold: boolean }): YldResult<Size> {
        if (!isObj(args) || !isStr(args.text)) return err("text_block: text must be a string")
        if (!isNum(args.size)) return err("text_block: size must be a number")
        if (!isBool(args.bold)) return err("text_block: bold must be a boolean")
        return ok(block_of(args.text, args.size, args.bold))
    },
    /* .returns: the box of <text> broken at its line breaks: w is the widest line (an empty line counts as one space), h is lines x <size> x 1.25 */

    /** a whole line dragged by one end (09-Dec weston: with Shift held a line's end stretches and swings the whole line) **/

    swung(args: { line: Line, end: "p0" | "p3", to: Point }): YldResult<Line> {
        if (!isObj(args) || !is_line(args.line)) return err("swung: line must be a whole line")
        if (args.end !== "p0" && args.end !== "p3") return err(`swung: end must be p0 or p3: ${JSON.stringify(args.end)}`)
        if (!isPoint(args.to)) return err("swung: to must be { x, y }")
        const line = copy(args.line)
        const to = { x: args.to.x, y: args.to.y }
        // F: the end that stays; v: from it to the dragged end as it was; u: to where it is put
        let stays = line.p0
        let was = line.p3
        if (args.end === "p0") {
            stays = line.p3
            was = line.p0
        }
        const u = { x: to.x - stays.x, y: to.y - stays.y }
        // let go on the other end it would be a point, and its shape gone for good: nothing changes
        if (Math.hypot(u.x, u.y) < SWING_MIN) return ok(line)
        const v = { x: was.x - stays.x, y: was.y - stays.y }
        const vv = v.x * v.x + v.y * v.y
        // both ends at one place: no turn and scale takes one of them anywhere
        if (vv === 0) return _module.with_point({ line, point: args.end, to })
        const a = (u.x * v.x + u.y * v.y) / vv
        const b = (u.y * v.x - u.x * v.y) / vv
        const turned = (p: Point): Point => {
            const x = p.x - stays.x
            const y = p.y - stays.y
            return { x: r1(stays.x + a * x - b * y), y: r1(stays.y + b * x + a * y) }
        }
        line.c1 = turned(line.c1)
        line.c2 = turned(line.c2)
        if (args.end === "p0") {
            line.p0 = to
        } else {
            line.p3 = to
        }
        return ok(line)
    },
    /* .returns: <line> with <end> at <to>, as given, the other end where it was, and the curve between them the shape it was: c1 and c2 are turned and scaled about the other end, by the one turn and scale that take <end> from where it was to <to>, each coordinate rounded to one decimal. With F the other end, v = <end> - F, u = <to> - F, a = (u.x v.x + u.y v.y) / |v|^2 and b = (u.y v.x - u.x v.y) / |v|^2, a point P goes to F + (a p.x - b p.y, b p.x + a p.y), p = P - F. Nothing else of the line changes: its label keeps its offset from the line (label_off as it was, as in moved), and from_box, to_box are the ones it came with */
    /* .details: two cases have no such turn and scale. <to> nearer than 1px to the other end: the line as it was, nothing changed (let go there it would be a point, and its shape gone for good). Otherwise a line whose two ends are at one place: with_point(<line>, <end>, <to>). The page bundles this: what it shows while the end is dragged and what Doc.swing_line stores are the same numbers */
    /* .errors: <line> is not a whole line; <end> is neither "p0" nor "p3"; <to> is not { x, y } */

    /** the edit pane's fields; a color as the color dialog's four sliders give it (weston's brainstorm, +5) **/

    fields(args: { elements: Element[] }): YldResult<Field[]> {
        if (!isObj(args) || !Array.isArray(args.elements)) return err("fields: elements must be a list of elements")
        for (const el of args.elements) {
            const problem = element_problem(el)
            if (problem !== null) return err(`fields: ${problem}`)
        }
        const out: Field[] = []
        if (args.elements.length === 0) return ok(out)
        for (const prop of PROP_ORDER) {
            const row = PROPS[prop]
            if (!args.elements.every(el => row.types.includes(el.type))) continue
            const values = args.elements.map(el => (el as Record<string, unknown>)[prop] as PropValue)
            const mixed = values.some(v => v !== values[0])
            let min: number | null = null
            let max: number | null = null
            if (row.range !== null) {
                min = row.range[0]
                max = row.range[1]
            }
            let value: PropValue = null
            if (!mixed) value = values[0]
            out.push({ prop, kind: row.kind, min, max, options: [...row.options], value, mixed })
        }
        return ok(out)
    },
    /* .returns: one Field for each property that every one of <elements> has, in the order of the table, and [] for no elements. value is the value the elements have when every one has the same, with mixed false; otherwise value null and mixed true */
    /* .errors: one of <elements> is not a whole element of its type */

    from_oklch(args: { color: Oklch }): YldResult<{ hex: Hex, clipped: boolean }> {
        if (!isObj(args) || !isObj(args.color)) return err("from_oklch: color must be { l, c, h, a }")
        const { l, c, h, a } = args.color
        if (!isNum(l) || !isNum(c) || !isNum(h) || !isNum(a)) return err("from_oklch: l, c, h and a must be finite numbers")
        if (l < 0 || l > 1) return err(`from_oklch: l is not 0 to 1: ${l}`)
        if (c < 0) return err(`from_oklch: c is below 0: ${c}`)
        if (a < 0 || a > 1) return err(`from_oklch: a is not 0 to 1: ${a}`)
        let rgb = oklch_linear(l, c, h)
        let clipped = false
        if (!in_gamut(rgb)) {
            clipped = true
            let lo = 0
            let hi = c
            for (let i = 0; i < 24; i++) {
                const mid = (lo + hi) / 2
                if (in_gamut(oklch_linear(l, mid, h))) {
                    lo = mid
                } else {
                    hi = mid
                }
            }
            rgb = oklch_linear(l, lo, h)
        }
        const gamma = (v: number): number => {
            if (v <= 0.0031308) return 12.92 * v
            return 1.055 * v ** (1 / 2.4) - 0.055
        }
        let hex = "#" + rgb.map(v => byte_hex(unit(gamma(unit(v))) * 255)).join("")
        if (a < 1) hex += byte_hex(a * 255)
        return ok({ hex, clipped })
    },
    /* .returns: the Hex of the OKLCH color <color> (v1's color.js, oklchToHex); clipped: the chroma was lowered to fit sRGB */
    /* .errors: one of l, c, h, a is not a finite number; l is not 0 to 1; c is below 0; a is not 0 to 1 */

    to_oklch(args: { hex: Hex }): YldResult<Oklch> {
        if (!isObj(args) || !is_hex(args.hex)) return err(`to_oklch: not a Hex: ${JSON.stringify(args?.hex)}`)
        const { hex, alpha } = split_alpha(args.hex)
        const n = parseInt(hex.slice(1, 7), 16)
        const linear = (v: number): number => {
            if (v <= 0.04045) return v / 12.92
            return ((v + 0.055) / 1.055) ** 2.4
        }
        const r = linear(((n >> 16) & 255) / 255)
        const g = linear(((n >> 8) & 255) / 255)
        const b = linear((n & 255) / 255)
        const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
        const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
        const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
        const l = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_
        const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_
        const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_
        const c = Math.sqrt(A * A + B * B)
        let h = Math.atan2(B, A) * 180 / Math.PI
        if (h < 0) h += 360
        if (c < 1e-4) h = 0
        return ok({ l: round_to(l, 5), c: round_to(c, 5), h: round_to(h, 3), a: round_to(alpha, 5) })
    },
    /* .returns: <hex> as the four sliders show it (v1's color.js, hexToOklch); l, c and a rounded to 5 decimals, h to 3 */
    /* .errors: <hex> is not a Hex */

}

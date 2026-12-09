// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// Shapes Implementation //// (spec: specs/shapes.ts)
// What an element is, where it is and what moving it gives: the shapes of the four element types,
// bounding boxes, how wide text is, a line's geometry, and the rules of a move, a resize and a
// marquee. No state, ylds only: every proto takes elements and gives back numbers or new elements.
// A port of v1's model.js and render.js (bbox, translate, labelAnchor, labelPos, lineGeom, simplify)
// and main.js (marqueeHits, the handle rules). Text is measured in DM Sans, regular (400) and bold
// (700), from a table of advance widths (dm_sans_widths.ts, generated from the vendored font files
// by vibes/fonts/gen_widths.mjs), not by a browser. No kerning.
import { type YldResult, ok, err, isErr, val, isObj, isStr, isBool, isNum, isPoint, isRect, copy } from "./_util.ts"
import { element_problem, isStroke } from "./checks.ts"
import { UNITS_PER_EM, REGULAR, BOLD } from "./dm_sans_widths.ts"
import { _module as Bezier } from "./_bezier.ts"
import type { Point, Rect, Curve } from "./_bezier.ts"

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
};
export type Brush = { id: ElementId, type: "brush", points: Stroke, color: Hex, width: number };
export type Element = Box | Text | Line | Brush;   // a whole element of its type has every field of it, each of its kind (checks.ts: element_problem)
export type Size = { w: number, h: number };
export type LineGeom = {
    d: string,            // svg path data of the curve
    length: number,
    head: Point[],        // the arrow head at p3: three points
    head_len: number,     // 9 + width x 2.5
    kickback: Point[],    // the small arrow going the other way, beside the line near p3: tail, tip; [] when the line has none or is too short (length under head_len + 30)
    label_anchor: Point,  // where the label's connector meets the line: 40px before p3 along the line, never before the middle
    label_box: Rect,      // the label's box, centered on its position: the anchor plus label_off, or 34px to the side of the line when label_off is null. w is the label's width at size 21 plus 16, h is 31
};

// -- helpers (pure) -- //
const LABEL_SIZE = 21          // the font size of a line's label
const LABEL_PAD_W = 16         // added to the label's width
const LABEL_H = 31             // LABEL_SIZE + 10
const LABEL_BACK = 40          // the anchor is this far before p3 along the line
const LABEL_ASIDE = 34         // a label with no label_off is this far to the side of the line
const SIMPLIFY_TOLERANCE = 1.5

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
    if (length < head_len + 30) return ok([])
    const off = 7 + line.width * 1.5
    const k_len = Math.min(34, length * 0.4)
    const s1 = length - head_len - 2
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

// -- interface -- //
interface _interface {
    bbox(args: { element: Element }): YldResult<Rect>;
    line_geom(args: { line: Line }): YldResult<LineGeom>;
    straight(args: { p0: Point, p3: Point }): YldResult<Curve>;
    moved(args: { element: Element, dx: number, dy: number }): YldResult<Element>;
    with_point(args: { line: Line, point: LinePoint, to: Point }): YldResult<Line>;
    rect_of(args: { a: Point, b: Point }): YldResult<Rect>;
    simplified(args: { points: Stroke }): YldResult<Stroke>;
    touches(args: { element: Element, rect: Rect }): YldResult<boolean>;
    text_width(args: { text: string, size: number, bold: boolean }): YldResult<number>;
    text_block(args: { text: string, size: number, bold: boolean }): YldResult<Size>;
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
            return Bezier.bounds({ curve: curve_of(el) })
        }
    },
    /* .returns: the rect around <element>: a box's own rect; a text's block (text_block) from its top left; a brush's points; a line's curve (its label is not counted) */

    line_geom(args: { line: Line }): YldResult<LineGeom> {
        if (!isObj(args) || !is_line(args.line)) return err("line_geom: line must be a whole line")
        const line = args.line
        const curve = curve_of(line)
        const d = `M${pt(line.p0)}C${pt(line.c1)} ${pt(line.c2)} ${pt(line.p3)}`
        const length_r = Bezier.length({ curve })
        if (isErr(length_r)) return length_r
        const length = val(length_r)
        const head_len = 9 + line.width * 2.5

        // the arrow head: its tip at p3, its base head_len back along the line's direction there
        const end_dir = Bezier.tangent_at({ curve, t: 1 })
        if (isErr(end_dir)) return end_dir
        const dir = val(end_dir)
        const head_wid = head_len * 0.8
        const base = { x: line.p3.x - dir.x * head_len, y: line.p3.y - dir.y * head_len }
        const across = { x: -dir.y, y: dir.x }
        const head = [
            { x: line.p3.x, y: line.p3.y },
            { x: base.x + across.x * head_wid / 2, y: base.y + across.y * head_wid / 2 },
            { x: base.x - across.x * head_wid / 2, y: base.y - across.y * head_wid / 2 },
        ]

        const kickback = kickback_of(line, curve, length, head_len)
        if (isErr(kickback)) return kickback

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
        const w = label_width(line.label) + LABEL_PAD_W
        const label_box = { x: center.x - w / 2, y: center.y - LABEL_H / 2, w, h: LABEL_H }

        return ok({ d, length, head, head_len, kickback: val(kickback), label_anchor, label_box })
    },
    /* .returns: everything needed to draw <line> */

    straight(args: { p0: Point, p3: Point }): YldResult<Curve> {
        if (!isObj(args) || !isPoint(args.p0) || !isPoint(args.p3)) return err("straight: p0 and p3 must each be { x, y }")
        const p0 = args.p0
        const p3 = args.p3
        return ok({
            p0: { x: p0.x, y: p0.y },
            c1: { x: p0.x + (p3.x - p0.x) / 3, y: p0.y + (p3.y - p0.y) / 3 },
            c2: { x: p0.x + (p3.x - p0.x) * 2 / 3, y: p0.y + (p3.y - p0.y) * 2 / 3 },
            p3: { x: p3.x, y: p3.y },
        })
    },
    /* .returns: the straight curve from <p0> to <p3>: c1 and c2 a third and two thirds of the way */

    moved(args: { element: Element, dx: number, dy: number }): YldResult<Element> {
        if (!isObj(args)) return err("moved: args must be { element, dx, dy }")
        const problem = element_problem(args.element)
        if (problem !== null) return err(`moved: ${problem}`)
        if (!isNum(args.dx) || !isNum(args.dy)) return err("moved: dx and dy must be numbers")
        const dx = args.dx
        const dy = args.dy
        const el = copy(args.element)
        if (el.type === "box") {
            el.x += dx
            el.y += dy
        } else if (el.type === "text") {
            el.x += dx
            el.y += dy
        } else if (el.type === "line") {
            // label_off is from the line's own anchor, so the label comes along
            el.p0 = { x: el.p0.x + dx, y: el.p0.y + dy }
            el.c1 = { x: el.c1.x + dx, y: el.c1.y + dy }
            el.c2 = { x: el.c2.x + dx, y: el.c2.y + dy }
            el.p3 = { x: el.p3.x + dx, y: el.p3.y + dy }
        } else {
            el.points = el.points.map(p => [p[0] + dx, p[1] + dy])
        }
        return ok(el)
    },
    /* .returns: <element> shifted by <dx>, <dy>: every point of it. A line's label keeps its offset from the line */
    /* .details: Shapes knows no boxes under a line's ends: moved and with_point give the line back with the from_box and to_box it came with. Doc keeps them right, with Links */

    with_point(args: { line: Line, point: LinePoint, to: Point }): YldResult<Line> {
        if (!isObj(args) || !is_line(args.line)) return err("with_point: line must be a whole line")
        if (!isPoint(args.to)) return err("with_point: to must be { x, y }")
        const line = copy(args.line)
        const to = { x: args.to.x, y: args.to.y }
        if (args.point === "p0") {
            const dx = to.x - line.p0.x
            const dy = to.y - line.p0.y
            line.p0 = to
            line.c1 = { x: line.c1.x + dx, y: line.c1.y + dy }
        } else if (args.point === "p3") {
            const dx = to.x - line.p3.x
            const dy = to.y - line.p3.y
            line.p3 = to
            line.c2 = { x: line.c2.x + dx, y: line.c2.y + dy }
        } else if (args.point === "c1") {
            line.c1 = to
        } else if (args.point === "c2") {
            line.c2 = to
        } else {
            return err(`with_point: point must be p0, c1, c2 or p3: ${JSON.stringify(args.point)}`)
        }
        return ok(line)
    },
    /* .returns: <line> with <point> at <to>. An end takes its control point along by the same shift: p0 carries c1, p3 carries c2. A control point moves alone */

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

}

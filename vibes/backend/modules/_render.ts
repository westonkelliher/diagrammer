// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// Render Implementation //// (spec: specs/render.ts)
// Elements to SVG markup. No state, no DOM, ylds only. A port of v1's render.js: the halo widths,
// the tint opacity and the label are as it draws them. A line is drawn from Shapes.line_geom and
// nothing of it is worked out here: its stroke, its dashes, its head (an open chevron), its
// kickback arrow and where its edges run are all given. No color of the application is written
// here: an element's color and the paper are arguments, and with no paper given the paper and the
// edges are left to the page's css.
import { type YldResult, ok, err, isErr, val, isObj, isBool, isNum, isCount } from "./_util.ts"
import { element_problem, element_name } from "./checks.ts"
import { is_hex, split_alpha } from "./color.ts"
import { _module as Shapes } from "./_shapes.ts"
import type { Point } from "./_bezier.ts"
import type { Hex, Element, ElementId, Box, Text, Line, Brush } from "./_shapes.ts"

// -- helpers (pure) -- //
const HALO = 3            // the edge in the paper's color on each side of a stroke
const HIT_EXTRA = 12      // how much wider than its stroke an element's click target is
const LABEL_SIZE = 21
const TINT_OPACITY = 0.14

// what the markup takes its paper color from: the page's css (paper null) or a Hex written in
type Paper = Hex | null

const f = (n: number): number => Math.round(n * 100) / 100
const pt = (p: Point): string => `${f(p.x)} ${f(p.y)}`

function esc(text: string): string {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

// the attributes of a stroke's edge in the paper's color
function halo_attrs(paper: Paper): string {
    if (paper === null) return `class="halo"`
    return `fill="none" stroke="${paper}"`
}

// the attributes of a filled edge in the paper's color: the closed shape under an arrow's head
function halo_fill_attrs(paper: Paper): string {
    if (paper === null) return `class="halo halo-fill"`
    return `fill="${paper}" stroke="${paper}"`
}

// the attributes of a text, whose edge is its own stroke painted under its fill
function text_attrs(paper: Paper): string {
    if (paper === null) return `class="dg-text halo-text"`
    return `class="dg-text" stroke="${paper}" paint-order="stroke" stroke-linejoin="round"`
}

function label_bg_attrs(paper: Paper): string {
    if (paper === null) return `class="label-bg"`
    return `fill="${paper}"`
}

function paper_rect(paper: Paper): string {
    if (paper === null) return `<rect class="page" x="0" y="0" width="100%" height="100%"/>`
    return `<rect x="0" y="0" width="100%" height="100%" fill="${paper}"/>`
}

// an open path through <points>: a chevron's three, or the two ends of a stroke
function open_path(points: Point[]): string {
    return "M" + points.map(pt).join("L")
}

// the attributes of a stroke with round ends and a round corner
const ROUND = `stroke-linecap="round" stroke-linejoin="round"`

function draw_box(el: Box, color: Hex, targets: boolean, paper: Paper): string {
    const at = `x="${f(el.x)}" y="${f(el.y)}" width="${f(el.w)}" height="${f(el.h)}" rx="${f(el.radius)}"`
    let fill = `fill="none"`
    if (el.fill === "solid") {
        fill = `fill="${color}"`
    } else if (el.fill === "tint") {
        fill = `fill="${color}" fill-opacity="${TINT_OPACITY}"`
    }
    let dash = ""
    if (el.dashed) dash = ` stroke-dasharray="${f(el.width * 4)} ${f(el.width * 3)}"`
    let out = `<rect ${halo_attrs(paper)} ${at} stroke-width="${f(el.width + HALO * 2)}"/>`
    out += `<rect ${at} ${fill} stroke="${color}" stroke-width="${f(el.width)}"${dash}/>`
    // a filled box is clicked on its fill; an empty one only on its edge
    if (targets && el.fill === "none") {
        out += `<rect class="hit" ${at} fill="none" stroke="transparent" stroke-width="${f(el.width + HIT_EXTRA)}"/>`
    }
    return out
}

function draw_text(el: Text, color: Hex, targets: boolean, paper: Paper): YldResult<string> {
    if (el.text === "") return ok("")
    let out = ""
    if (targets) {
        const box = Shapes.bbox({ element: el })
        if (isErr(box)) return box
        const b = val(box)
        out += `<rect class="hit-fill" x="${f(b.x)}" y="${f(b.y)}" width="${f(b.w)}" height="${f(b.h)}" fill="transparent"/>`
    }
    const lines = el.text.split("\n")
    let spans = ""
    for (let i = 0; i < lines.length; i++) {
        let line = esc(lines[i])
        if (line === "") line = " "
        spans += `<tspan x="${f(el.x)}" y="${f(el.y + el.size * (0.95 + 1.25 * i))}">${line}</tspan>`
    }
    let weight = 400
    if (el.bold) weight = 700
    out += `<text ${text_attrs(paper)} font-size="${f(el.size)}" font-weight="${weight}" fill="${color}" stroke-width="${HALO * 2}">${spans}</text>`
    return ok(out)
}

// the path of a brush stroke: through the middles of its points, so it runs smooth
function brush_path(points: [number, number][]): string {
    if (points.length === 1) return `M${f(points[0][0])} ${f(points[0][1])}l0.01 0`
    let d = `M${f(points[0][0])} ${f(points[0][1])}`
    for (let i = 1; i < points.length - 1; i++) {
        const p = points[i]
        const next = points[i + 1]
        d += `Q${f(p[0])} ${f(p[1])} ${f((p[0] + next[0]) / 2)} ${f((p[1] + next[1]) / 2)}`
    }
    const last = points[points.length - 1]
    return d + `L${f(last[0])} ${f(last[1])}`
}

function draw_brush(el: Brush, color: Hex, targets: boolean): string {
    const d = brush_path(el.points)
    let out = `<path d="${d}" fill="none" stroke="${color}" stroke-width="${f(el.width)}" stroke-linecap="round" stroke-linejoin="round"/>`
    if (targets) {
        out += `<path class="hit" d="${d}" fill="none" stroke="transparent" stroke-width="${f(el.width + HIT_EXTRA)}"/>`
    }
    return out
}

function draw_line(el: Line, color: Hex, targets: boolean, paper: Paper): YldResult<string> {
    const geom_r = Shapes.line_geom({ line: el })
    if (isErr(geom_r)) return geom_r
    const geom = val(geom_r)
    const w = el.width
    const d = geom.d
    // the head is drawn only when the line is longer than 1px
    const has_head = geom.length > 1
    const head = open_path(geom.head)
    const has_kick = geom.kickback.length === 2 && geom.kickback_head.length === 2
    const kick_w = Math.max(1.5, w * 0.75)
    let kick = ""
    let kick_head = ""
    if (has_kick) {
        // the kickback's own stroke runs from its tail to its head's vertex
        kick = open_path([geom.kickback[0], geom.kickback_head[0]])
        kick_head = open_path(geom.kickback_head)
    }

    // every edge in the paper's color comes first: along the curve from edge.from to edge.to, under
    // the whole head (one filled shape: the inside of the chevron too), along the kickback arrow and under its half head
    let out = ""
    if (geom.edge !== null) {
        out += `<path ${halo_attrs(paper)} d="${d}" stroke-width="${f(w + HALO * 2)}" stroke-dasharray="0 ${f(geom.edge.from)} ${f(geom.edge.to - geom.edge.from)} ${f(geom.length + 10)}"/>`
    }
    if (has_head) out += `<path ${halo_fill_attrs(paper)} d="${geom.head_edge}" stroke-width="${f(w + HALO * 2)}" ${ROUND}/>`
    if (has_kick) {
        out += `<path ${halo_attrs(paper)} d="${kick}" stroke-width="${f(kick_w + HALO * 2)}" ${ROUND}/>`
        out += `<path ${halo_attrs(paper)} d="${kick_head}" stroke-width="${f(kick_w + HALO * 2)}" ${ROUND}/>`
    }

    // the stroke: it ends at the head's vertex
    out += `<path d="${d}" fill="none" stroke="${color}" stroke-width="${f(w)}" stroke-dasharray="${geom.dash.map(f).join(" ")}" stroke-dashoffset="${f(geom.dash_offset)}"/>`
    // a round start (a linecap would round every dash too)
    out += `<circle cx="${f(el.p0.x)}" cy="${f(el.p0.y)}" r="${f(w / 2)}" fill="${color}"/>`
    if (has_head) out += `<path d="${head}" fill="none" stroke="${color}" stroke-width="${f(w)}" ${ROUND}/>`
    if (has_kick) {
        out += `<path d="${kick}" fill="none" stroke="${color}" stroke-width="${f(kick_w)}" ${ROUND}/>`
        out += `<path d="${kick_head}" fill="none" stroke="${color}" stroke-width="${f(kick_w)}" ${ROUND}/>`
    }
    if (targets) {
        out += `<path class="hit" d="${d}" fill="none" stroke="transparent" stroke-width="${f(w + HIT_EXTRA)}"/>`
        if (has_head) out += `<path class="hit" d="${head}" fill="none" stroke="transparent" stroke-width="${f(w + HIT_EXTRA)}" ${ROUND}/>`
    }
    return ok(out)
}

// a line's label: a connector from the line to a box with what the label shows in it (line_geom's
// label_text, which is not ""). A line that points at a file has it underlined: it is a link; with
// <targets> a <title> holds the file's path
function draw_label(el: Line, color: Hex, targets: boolean, paper: Paper): YldResult<string> {
    const geom_r = Shapes.line_geom({ line: el })
    if (isErr(geom_r)) return geom_r
    const a = val(geom_r).label_anchor
    const b = val(geom_r).label_box
    const cx = b.x + b.w / 2
    const cy = b.y + b.h / 2
    let out = ""
    if (targets && el.file !== null) out += `<title>${esc(el.file)}</title>`
    out += `<line x1="${f(a.x)}" y1="${f(a.y)}" x2="${f(cx)}" y2="${f(cy)}" stroke="${color}" stroke-width="1"/>`
    out += `<circle cx="${f(a.x)}" cy="${f(a.y)}" r="2" fill="${color}"/>`
    out += `<rect ${label_bg_attrs(paper)} x="${f(b.x)}" y="${f(b.y)}" width="${f(b.w)}" height="${f(b.h)}" rx="4" stroke="${color}" stroke-width="1.5"/>`
    let underline = ""
    if (el.file !== null) underline = ` text-decoration="underline"`
    out += `<text class="dg-text" x="${f(cx)}" y="${f(cy)}" font-size="${LABEL_SIZE}" fill="${color}" text-anchor="middle" dominant-baseline="central"${underline}>${esc(val(geom_r).label_text)}</text>`
    return ok(out)
}

// one element (or, with <label>, a line's label) in its <g>: with <targets> the group names its
// element; a color's alpha is the opacity of the whole group, so overlapping parts do not darken
function group(el: Element, label: boolean, targets: boolean, paper: Paper): YldResult<string> {
    // el.color is a Hex: page_svg refuses an element that is not whole before anything is drawn
    const split = split_alpha(el.color)
    const color = split.hex
    const alpha = split.alpha

    let inner: YldResult<string>
    if (label) {
        inner = draw_label(el as Line, color, targets, paper)
    } else if (el.type === "box") {
        inner = ok(draw_box(el, color, targets, paper))
    } else if (el.type === "brush") {
        inner = ok(draw_brush(el, color, targets))
    } else if (el.type === "line") {
        inner = draw_line(el, color, targets, paper)
    } else {
        inner = draw_text(el, color, targets, paper)
    }
    if (isErr(inner)) return inner

    let attrs = ""
    if (targets && label) {
        // the label of a line that points at a file is a link: the page shows a hand over it
        let cls = "el lbl"
        if (el.type === "line" && el.file !== null) cls = "el lbl file"
        attrs += ` class="${cls}" data-id="${el.id}" data-part="label"`
    } else if (targets) {
        attrs += ` class="el" data-id="${el.id}"`
    }
    if (alpha < 1) attrs += ` opacity="${Math.round(alpha * 1000) / 1000}"`
    return ok(`<g${attrs}>${val(inner)}</g>`)
}

// -- interface -- //
interface _interface {
    page_svg(args: { elements: Element[], targets: boolean, paper: Hex | null, hide: ElementId | null, hide_label: ElementId | null }): YldResult<string>;
    document_svg(args: { elements: Element[], w: number, h: number, paper: Hex }): YldResult<string>;
}

export const _muts: string[] = [];

export const _module: _interface = {

    page_svg(args: { elements: Element[], targets: boolean, paper: Hex | null, hide: ElementId | null, hide_label: ElementId | null }): YldResult<string> {
        if (!isObj(args) || !Array.isArray(args.elements)) return err("page_svg: elements must be a list of elements")
        for (let i = 0; i < args.elements.length; i++) {
            const problem = element_problem(args.elements[i])
            if (problem !== null) return err(`page_svg: ${element_name(args.elements[i], i)}: ${problem}`)
        }
        if (!isBool(args.targets)) return err("page_svg: targets must be a boolean")
        // a null argument left out is null
        let paper: Paper = null
        if (args.paper !== null && args.paper !== undefined) {
            if (!is_hex(args.paper)) return err("page_svg: paper must be a Hex or null")
            paper = args.paper
        }
        let hide: ElementId | null = null
        if (args.hide !== null && args.hide !== undefined) {
            if (!isCount(args.hide)) return err("page_svg: hide must be an element id or null")
            hide = args.hide
        }
        let hide_label: ElementId | null = null
        if (args.hide_label !== null && args.hide_label !== undefined) {
            if (!isCount(args.hide_label)) return err("page_svg: hide_label must be an element id or null")
            hide_label = args.hide_label
        }
        const targets = args.targets
        const shown = args.elements.filter(el => el.id !== hide)

        // the layers, bottom to top: boxes, brush strokes, lines, line labels, text; each in the order given
        let out = paper_rect(paper)
        for (const el of shown) {
            if (el.type !== "box") continue
            const g = group(el, false, targets, paper)
            if (isErr(g)) return g
            out += val(g)
        }
        for (const el of shown) {
            if (el.type !== "brush") continue
            const g = group(el, false, targets, paper)
            if (isErr(g)) return g
            out += val(g)
        }
        for (const el of shown) {
            if (el.type !== "line") continue
            const g = group(el, false, targets, paper)
            if (isErr(g)) return g
            out += val(g)
        }
        for (const el of shown) {
            if (el.type !== "line") continue
            if (el.id === hide_label) continue
            // a label is drawn when there is something for it to show: the line's label, or its file's name
            const geom = Shapes.line_geom({ line: el })
            if (isErr(geom)) return geom
            if (val(geom).label_text === "") continue
            const g = group(el, true, targets, paper)
            if (isErr(g)) return g
            out += val(g)
        }
        for (const el of shown) {
            if (el.type !== "text") continue
            const g = group(el, false, targets, paper)
            if (isErr(g)) return g
            out += val(g)
        }
        return ok(out)
    },
    /* .returns: the inside of an <svg> whose viewBox is the page: the paper, then <elements> in their layers. <targets> true: each element is a <g class="el" data-id> with a wide invisible stroke to click on, and a label a <g class="el lbl" data-part="label">; false: no ids and nothing to click (a thumbnail, an export). <paper> null: the paper and the edges take their color from the page's css (class "page", "halo"); a Hex: it is written in. <hide> is left out, and so is the label of <hide_label>: the page draws its text editor there */
    /* .details: the paper is the first thing in it, exactly `<rect x="0" y="0" width="100%" height="100%" fill="<paper>"/>` for a Hex, and `<rect class="page" x="0" y="0" width="100%" height="100%"/>` for null */
    /* .details: a line's label is drawn when Shapes.line_geom's label_text is not "": that text, in label_box. A line that points at a file has it underlined (text-decoration="underline": it is a link), in a thumbnail and an export too; with <targets> its label's group has the class "file" as well ("el lbl file") and a <title> holding the file's path, so the page can show a hand over it and what a shift click opens */
    /* .errors: one of <elements> is not a whole element of its type (specs/shapes.ts): a color that is not a Hex is refused, not painted */

    /** export **/

    document_svg(args: { elements: Element[], w: number, h: number, paper: Hex }): YldResult<string> {
        if (!isObj(args)) return err("document_svg: args must be { elements, w, h, paper }")
        if (!isNum(args.w) || !isNum(args.h) || args.w <= 0 || args.h <= 0) return err("document_svg: w and h must be numbers above 0")
        if (!is_hex(args.paper)) return err("document_svg: paper must be a Hex")
        const inside = _module.page_svg({ elements: args.elements, targets: false, paper: args.paper, hide: null, hide_label: null })
        if (isErr(inside)) return inside
        const w = JSON.stringify(args.w)
        const h = JSON.stringify(args.h)
        return ok(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><style>.dg-text{font-family:"DM Sans",sans-serif;white-space:pre}</style>${val(inside)}</svg>`)
    },
    /* .returns: a whole SVG document of a <w> x <h> page, exactly: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 <w> <h>" width="<w>" height="<h>"><style>.dg-text{font-family:"DM Sans",sans-serif;white-space:pre}</style>`, then page_svg(<elements>, false, <paper>, null, null), then `</svg>`. <w> and <h> are written as JSON writes a number */
    /* .details: every text of the markup has the class "dg-text". The document names the font and does not hold it: who writes the file puts the font's data (@font-face rules) at the start of the one <style> (external.ts, export), so the file draws the same on a machine without DM Sans. Left as it is, it still draws, in the viewer's own sans-serif */
    /* .errors: what page_svg refuses; <w> or <h> is not a number above 0; <paper> is not a Hex */

}

// created: 2026-12-09, last_edited: 2026-12-10, author: claude
//// Links Implementation //// (spec: specs/links.ts)
// Which box each end of a line is on, and where an end goes when its box moves or is resized.
// No state, ylds only, and no module under it: the answers are kept on the lines themselves
// (from_box for p0, to_box for p3; null: the end is free). Doc asks here on every change; the page
// bundles this file too, so a box being dragged takes its arrows along by the same rule.
import { type YldResult, ok, err, isObj, isCount, isPoint, isRect, copy } from "./_util.ts"
import { element_problem, arrow_ends } from "./checks.ts"
import type { Point, Rect } from "./_bezier.ts"
import type { Line, Box, ElementId } from "./_shapes.ts"

// -- datashapes -- //
export type LineEnd = "p0" | "p3";   // p0 is the end from_box is about, p3 the end to_box is about
export type BoxChange = { id: ElementId, before: Rect, after: Rect };   // one box moved or resized

// -- helpers (pure) -- //
const REACH = 24   // an end is on a box when the box's border is no further from it than this, inside or outside
const SEAT_LIMIT = REACH * 2   // a head is slid along its line to the border only when the border is no further than this along it

function is_line(x: unknown): x is Line {
    return isObj(x) && x.type === "line" && element_problem(x) === null
}

function is_box(x: unknown): x is Box {
    return isObj(x) && x.type === "box" && element_problem(x) === null
}

function is_boxes(x: unknown): x is Box[] {
    if (!Array.isArray(x)) return false
    for (const box of x) {
        if (!isObj(box) || box.type !== "box" || element_problem(box) !== null) return false
    }
    return true
}

function is_ends(x: unknown): x is LineEnd[] {
    if (!Array.isArray(x)) return false
    for (const end of x) {
        if (end !== "p0" && end !== "p3") return false
    }
    return true
}

function is_changes(x: unknown): x is BoxChange[] {
    if (!Array.isArray(x)) return false
    for (const change of x) {
        if (!isObj(change) || !isCount(change.id) || !isRect(change.before) || !isRect(change.after)) return false
    }
    return true
}

// how far <point> is from the border of <box>: the outline of its rect (its rounded corners and the
// width of its stroke are not counted). Outside the rect: the straight distance to it. Inside it or on
// its outline: the smallest of the distances to its four sides
function border_distance(point: Point, box: Box): number {
    const left = point.x - box.x
    const right = box.x + box.w - point.x
    const top = point.y - box.y
    const bottom = box.y + box.h - point.y
    if (left >= 0 && right >= 0 && top >= 0 && bottom >= 0) return Math.min(left, right, top, bottom)
    const dx = Math.max(-left, 0, -right)
    const dy = Math.max(-top, 0, -bottom)
    return Math.sqrt(dx * dx + dy * dy)
}

// the id of the box of <boxes> whose border is nearest to <point>, within REACH (REACH itself is in
// reach); of equally near ones the last (the topmost). null when no border is within REACH
function nearest_at(point: Point, boxes: Box[]): ElementId | null {
    let found: ElementId | null = null
    let best = REACH
    for (const box of boxes) {
        const d = border_distance(point, box)
        if (d <= best) {
            best = d
            found = box.id
        }
    }
    return found
}

type Side = "left" | "right" | "top" | "bottom"

// the side of <rect> that <p> is in the border of: inside the rect (or on its outline) and no further than
// REACH from its nearest side (of equal ones the first of left, right, top, bottom); null otherwise
function border_side(p: Point, rect: Rect): Side | null {
    const dists: [Side, number][] = [
        ["left", p.x - rect.x], ["right", rect.x + rect.w - p.x], ["top", p.y - rect.y], ["bottom", rect.y + rect.h - p.y],
    ]
    for (const [, d] of dists) {
        if (d < 0) return null
    }
    let best = dists[0]
    for (const one of dists) {
        if (one[1] < best[1]) best = one
    }
    if (best[1] > REACH) return null
    return best[0]
}

// where one coordinate <v> of an end goes when its box's side goes from (<start>, <size>) to
// (<new_start>, <new_size>): x with the box's x and w, y with its y and h. <kept>: the end is in the
// border of the side at the start ("start") or the end ("end") of this axis, and keeps its depth from it
function follow(v: number, start: number, size: number, new_start: number, new_size: number, kept: "start" | "end" | null): number {
    if (new_size === size) return v + (new_start - start)
    if (kept === "start") return new_start + (v - start)
    if (kept === "end") return new_start + new_size - (start + size - v)
    if (v < start) return new_start + (v - start)
    if (v > start + size) return new_start + new_size + (v - (start + size))
    if (size === 0) return new_start
    return new_start + (v - start) * new_size / size
}

// where the end at <p> goes when its box changes as <change> says
function follow_point(p: Point, change: BoxChange): Point {
    const side = border_side(p, change.before)
    const kept_x = side === "left" ? "start" : side === "right" ? "end" : null
    const kept_y = side === "top" ? "start" : side === "bottom" ? "end" : null
    return {
        x: follow(p.x, change.before.x, change.before.w, change.after.x, change.after.w, kept_x),
        y: follow(p.y, change.before.y, change.before.h, change.after.y, change.after.h, kept_y),
    }
}

// the unit direction of <line> at p3, as Bezier.tangent_at(curve, 1) gives it: p3 - c2; when that is
// nothing, p3 - p0; when that is nothing too, (1, 0)
function end_direction(line: Line): Point {
    let dx = line.p3.x - line.c2.x
    let dy = line.p3.y - line.c2.y
    let n = Math.hypot(dx, dy)
    if (n < 1e-6) {
        dx = line.p3.x - line.p0.x
        dy = line.p3.y - line.p0.y
        n = Math.hypot(dx, dy)
    }
    if (n < 1e-6) return { x: 1, y: 0 }
    return { x: dx / n, y: dy / n }
}

// where the straight line <p> + <d> x s enters (s_in) and leaves (s_out) <rect>; null when it misses it
// or only touches it
function crossings(p: Point, d: Point, rect: Rect): [number, number] | null {
    let lo = -Infinity
    let hi = Infinity
    const axes: [number, number, number, number][] = [[p.x, d.x, rect.x, rect.w], [p.y, d.y, rect.y, rect.h]]
    for (const [o, dir, start, size] of axes) {
        if (Math.abs(dir) < 1e-9) {
            if (o < start || o > start + size) return null
            continue
        }
        const a = (start - o) / dir
        const b = (start + size - o) / dir
        lo = Math.max(lo, Math.min(a, b))
        hi = Math.min(hi, Math.max(a, b))
    }
    if (!(lo < hi)) return null
    return [lo, hi]
}

// where an arrow's head at <p3>, coming in along <d>, sits on <box> at <depth> into it (specs/links.ts, seated)
function seat_point(p3: Point, d: Point, box: Box, depth: number): Point {
    const rect: Rect = { x: box.x, y: box.y, w: box.w, h: box.h }
    if (rect.w === 0 && rect.h === 0) return { x: rect.x, y: rect.y }
    const cross = crossings(p3, d, rect)
    if (cross !== null) {
        const [s_in, s_out] = cross
        const entering = Math.abs(s_in) <= Math.abs(s_out)
        const s = entering ? s_in : s_out
        if (Math.abs(s) <= SEAT_LIMIT) {
            const at = s + (entering ? depth : -depth)
            return { x: p3.x + d.x * at, y: p3.y + d.y * at }
        }
    }
    // the line runs nearly along a side: the nearest point of the outline, then square into the rect
    const beyond_x = Math.max(rect.x - p3.x, 0, p3.x - (rect.x + rect.w))
    const beyond_y = Math.max(rect.y - p3.y, 0, p3.y - (rect.y + rect.h))
    let side: Side
    if (beyond_x > 0 || beyond_y > 0) {
        if (beyond_x >= beyond_y) side = p3.x < rect.x ? "left" : "right"
        else side = p3.y < rect.y ? "top" : "bottom"
    } else {
        const dists: [Side, number][] = [
            ["left", p3.x - rect.x], ["right", rect.x + rect.w - p3.x], ["top", p3.y - rect.y], ["bottom", rect.y + rect.h - p3.y],
        ]
        let best = dists[0]
        for (const one of dists) {
            if (one[1] < best[1]) best = one
        }
        side = best[0]
    }
    const cx = Math.min(Math.max(p3.x, rect.x), rect.x + rect.w)
    const cy = Math.min(Math.max(p3.y, rect.y), rect.y + rect.h)
    if (side === "left") return { x: rect.x + depth, y: cy }
    if (side === "right") return { x: rect.x + rect.w - depth, y: cy }
    if (side === "top") return { x: cx, y: rect.y + depth }
    return { x: cx, y: rect.y + rect.h - depth }
}

// <line> with its head seated on <box> (specs/links.ts, seated): p3 moved, c2 along with it, each rounded
function seat(line: Line, box: Box): Line {
    const out = copy(line)
    const to = rounded(seat_point(line.p3, end_direction(line), box, box.width / 2 + line.width / 2))
    out.c2 = rounded({ x: line.c2.x + (to.x - line.p3.x), y: line.c2.y + (to.y - line.p3.y) })
    out.p3 = to
    return out
}

// the unit direction of <line> at p0, pointing away from the line (out of its tail): p0 - c1; when that is
// nothing, p0 - p3; when that is nothing too, (-1, 0)
function start_direction(line: Line): Point {
    let dx = line.p0.x - line.c1.x
    let dy = line.p0.y - line.c1.y
    let n = Math.hypot(dx, dy)
    if (n < 1e-6) {
        dx = line.p0.x - line.p3.x
        dy = line.p0.y - line.p3.y
        n = Math.hypot(dx, dy)
    }
    if (n < 1e-6) return { x: -1, y: 0 }
    return { x: dx / n, y: dy / n }
}

// where the tail at <p0>, its line leaving along -<d>, sits on <box>: on the outline of its rect (specs/links.ts,
// seated_tail). Inside the rect: where the line leaves it; otherwise as a head would sit, at no depth
function tail_point(p0: Point, d: Point, box: Box): Point {
    const rect: Rect = { x: box.x, y: box.y, w: box.w, h: box.h }
    const inside = p0.x >= rect.x && p0.x <= rect.x + rect.w && p0.y >= rect.y && p0.y <= rect.y + rect.h
    if (inside) {
        const cross = crossings(p0, d, rect)
        if (cross !== null && Math.abs(cross[0]) <= SEAT_LIMIT) return { x: p0.x + d.x * cross[0], y: p0.y + d.y * cross[0] }
    }
    return seat_point(p0, d, box, 0)
}

// <line> with its tail on the outline of <box> (specs/links.ts, seated_tail): p0 moved, c1 along with it, each rounded
function seat_tail(line: Line, box: Box): Line {
    const out = copy(line)
    const to = rounded(tail_point(line.p0, start_direction(line), box))
    out.c1 = rounded({ x: line.c1.x + (to.x - line.p0.x), y: line.c1.y + (to.y - line.p0.y) })
    out.p0 = to
    return out
}

// <p> with each coordinate rounded to one decimal, as the document keeps them (specs/shapes.ts)
function rounded(p: Point): Point {
    return { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }
}

// the first of <changes> that is about the box <id>; null when none is, or <id> is null
function change_of(id: ElementId | null, changes: BoxChange[]): BoxChange | null {
    if (id === null) return null
    for (const change of changes) {
        if (change.id === id) return change
    }
    return null
}

// -- interface -- //
interface _interface {
    box_at(args: { point: Point, boxes: Box[] }): YldResult<ElementId | null>;
    linked(args: { line: Line, afresh: LineEnd[], boxes: Box[] }): YldResult<Line>;
    followed(args: { lines: Line[], changes: BoxChange[] }): YldResult<Line[]>;
    seated(args: { line: Line, box: Box }): YldResult<Line>;
    seated_tail(args: { line: Line, box: Box }): YldResult<Line>;
    route(args: { from: Box, to: Box }): YldResult<Point[]>;
}

export const _muts: string[] = [];

export const _module: _interface = {

    box_at(args: { point: Point, boxes: Box[] }): YldResult<ElementId | null> {
        if (!isObj(args) || !isPoint(args.point)) return err("box_at: point must be { x, y }")
        if (!is_boxes(args.boxes)) return err("box_at: boxes must be a list of whole boxes")
        return ok(nearest_at(args.point, args.boxes))
    },
    /* .returns: p0 and p3, in that order, of a straight arrow from <from> to <to>: both on the line through the middles of the two rects, p0 4px outside <from>'s outline and p3 4px outside <to>'s, each coordinate rounded to one decimal. For a caller that names two boxes and no coordinates (Doc.connect, for an LLM, which then seats the head: seated) */
    /* .details: with c the middle of <from>'s rect, e the middle of <to>'s, L the distance between them and d = (e - c) / L: a rect is left, going from its middle along d, after t = the smaller of (w / 2) / |d.x| and (h / 2) / |d.y| (the one whose d is 0 is left out; a box of no size: 0). p0 = c + d x (t of <from> + 4), p3 = e - d x (t of <to> + 4). So each end is 4px or less from its own box's border, well within the reach, and the arrow's round tip just clears a box's stroke */
    /* .errors: <from> or <to> is not a whole box; there is no room for the arrow: L is not more than t of <from> + t of <to> + 8 (the boxes overlap, touch, or are less than 8px apart along that line; two boxes with one middle; one box given twice) */

    linked(args: { line: Line, afresh: LineEnd[], boxes: Box[] }): YldResult<Line> {
        if (!isObj(args) || !is_line(args.line)) return err("linked: line must be a whole line")
        if (!is_ends(args.afresh)) return err("linked: afresh must be a list of p0 and p3")
        if (!is_boxes(args.boxes)) return err("linked: boxes must be a list of whole boxes")
        const boxes = args.boxes
        const there = (id: ElementId | null): boolean => boxes.some(box => box.id === id)
        const line = copy(args.line)
        if (args.afresh.includes("p0") || !there(line.from_box)) line.from_box = nearest_at(line.p0, boxes)
        if (args.afresh.includes("p3") || !there(line.to_box)) line.to_box = nearest_at(line.p3, boxes)
        // an end the user put on a box snaps to its border: the head seated in it, the tail onto its outline
        let out = line
        if (args.afresh.includes("p3") && out.to_box !== null) {
            const box = boxes.find(one => one.id === out.to_box)
            if (box !== undefined) out = seat(out, box)
        }
        if (args.afresh.includes("p0") && out.from_box !== null) {
            const box = boxes.find(one => one.id === out.from_box)
            if (box !== undefined) {
                // a tail that would land on the head (a box of no size) is left where it was put
                const tailed = seat_tail(out, box)
                if (Math.hypot(tailed.p0.x - tailed.p3.x, tailed.p0.y - tailed.p3.y) >= 1) out = tailed
            }
        }
        return ok(out)
    },
    /* .returns: <line> with from_box and to_box as they are among <boxes>, which are all the boxes of its snapshot. An end is looked up (from_box = box_at(p0), to_box = box_at(p3)) when it is one of <afresh>, when it is free, or when its box is not one of <boxes>; any other end stays on its box. Nothing else of the line changes */
    /* .details: <afresh>: the ends the user has just put somewhere. [] for a line the user did not touch: only its free ends, and those whose box is gone, are looked up */
    /* .details: an end of <afresh> that is on a box snaps to its border (10-Dec weston: "snapping on start point for lines"): a p0 is put on the outline of the box's rect (seated_tail), a p3 is seated in it (seated) */

    followed(args: { lines: Line[], changes: BoxChange[] }): YldResult<Line[]> {
        if (!isObj(args) || !Array.isArray(args.lines)) return err("followed: lines must be a list of whole lines")
        for (const line of args.lines) {
            if (!is_line(line)) return err("followed: lines must be a list of whole lines")
        }
        if (!is_changes(args.changes)) return err("followed: changes must be a list of { id, before, after }")
        const out: Line[] = []
        for (const given of args.lines) {
            const line = copy(given)
            const from = change_of(line.from_box, args.changes)
            if (from !== null) {
                const to = rounded(follow_point(line.p0, from))
                line.c1 = rounded({ x: line.c1.x + (to.x - line.p0.x), y: line.c1.y + (to.y - line.p0.y) })
                line.p0 = to
            }
            const onto = change_of(line.to_box, args.changes)
            if (onto !== null) {
                const to = rounded(follow_point(line.p3, onto))
                line.c2 = rounded({ x: line.c2.x + (to.x - line.p3.x), y: line.c2.y + (to.y - line.p3.y) })
                line.p3 = to
            }
            out.push(line)
        }
        return ok(out)
    },
    /* .returns: <lines>, in their order, with each end that is on the box of one of <changes> put where it follows that box to, and its control point shifted by as much (p0 takes c1 along, p3 takes c2, as Shapes.with_point does). No from_box or to_box changes, and a line with no end on a changed box is as it was. Where an end follows to, x and y each on their own, here for x: when the box is as wide as it was, the end shifts as the box's left edge did (so a box that moved takes its ends by the same move); otherwise an end left of the box keeps its distance from the left edge, an end right of it keeps its distance from the right edge, and an end between the two keeps its place in proportion, after.x + (x - before.x) x after.w / before.w, or goes to the left edge when the box had no width. Then every coordinate of an end on a changed box is rounded to one decimal (Math.round(v x 10) / 10, as Shapes.simplified rounds a stroke), and its control point is shifted by what the end moved after the rounding, and rounded the same way */
    /* .details: so an end on the box's border stays on the border, and an end outside the box stays as far from its border as it was (each to within the rounding, 0.05px): neither leaves the reach. An end inside the box keeps its place in proportion: a box that grows can leave it further inside than the reach (an end 20 inside a side is 40 inside when the box is twice the size). It is on its box all the same: an end on a box is not looked up again (linked) */
    /* .details: the rounding keeps long fractions out of the file: a third of a box's width is 163.3, not 163.33333333333331. An end on a changed box is rounded also where it did not move (a v1 file has long fractions everywhere); a line with no end on a changed box is not touched */

    seated(args: { line: Line, box: Box }): YldResult<Line> {
        if (!isObj(args) || !is_line(args.line)) return err("seated: line must be a whole line")
        if (!is_box(args.box)) return err("seated: box must be a whole box")
        return ok(seat(args.line, args.box))
    },
    /* .returns: <line> with its head seated on <box>: p3 put on the outline of <box>'s rect where the line comes in, then pushed into the rect by box.width / 2 + line.width / 2 (its stroke's half and the line's). Shapes.line_geom puts the head's vertex line.width / 2 back from p3: so the vertex is at the inner edge of the box's stroke, the head's round tip line.width / 2 past it, and the head's edge (head_edge) cuts the border on both sides of the barbs. c2 shifts by as much as p3 (p3 takes c2 along, as Shapes.with_point does): the direction at p3 is kept, and the rest of the curve keeps its shape, as an end that follows its box does (followed). p0, c1 and everything else of the line are as they were; from_box and to_box too (linked sets them). p3 is rounded to one decimal, and c2 is shifted by what p3 moved after the rounding, and rounded the same way */
    /* .details: where the line comes in: d is the line's direction at p3, as Bezier.tangent_at(curve, 1) gives it and the head is drawn along (p3 - c2 made a unit; when c2 is p3, p3 - p0; when that is nothing too, (1, 0)). The straight line through p3 along d, the points p3 + d x s, enters the rect at s = s_in and leaves it at s = s_out. Of the two, the one nearer p3 (the smaller |s|; equal: s_in) is where the line comes in: p3 goes there and then the depth further along d when it was s_in, back along -d when it was s_out (an arrow from inside its box towards its border is stopped inside it the same way). So for a straight line or a curve, p3 slides along the line's own direction at its end: a slanted line comes in at a slant */
    /* .details: when that line misses the rect, only touches it (s_in = s_out), or crosses its outline more than 48px (twice the reach) from p3, the line runs nearly along a side, and following it would carry the head far from where it was put: p3 goes instead to the point of the outline nearest to it, and from there the depth into the rect, square to that side. The side: for a point outside the rect, the one it is beyond (left or right when it is at least as far beyond those as beyond the top or bottom); for a point inside or on the outline, its nearest side (of equal ones the first of left, right, top, bottom). c2 still shifts by as much as p3: the direction at p3 is kept here too */
    /* .details: a box too small for the depth (narrower than twice it) has the head pushed past its middle; it is drawn so, nothing refuses it. A box of no size is a point: p3 goes to it, and no further */

    seated_tail(args: { line: Line, box: Box }): YldResult<Line> {
        if (!isObj(args) || !is_line(args.line)) return err("seated_tail: line must be a whole line")
        if (!is_box(args.box)) return err("seated_tail: box must be a whole box")
        return ok(seat_tail(args.line, args.box))
    },
    /* .returns: <line> with its tail on <box>: p0 put on the outline of <box>'s rect where the line leaves it, at no depth; c1 shifted by as much; each rounded to one decimal (specs/links.ts) */

    /** for an LLM, which names boxes and no coordinates **/

    route(args: { from: Box, to: Box }): YldResult<Point[]> {
        if (!isObj(args) || !is_box(args.from)) return err("route: from must be a whole box")
        if (!is_box(args.to)) return err("route: to must be a whole box")
        // the geometry is checks.ts's (arrow_ends): Doc.can_connect asks it the same question
        const ends = arrow_ends(args.from, args.to)
        if (ends === null) return err(`route: no room for an arrow between boxes ${args.from.id} and ${args.to.id} (they overlap, touch, or are less than 8px apart)`)
        return ok(ends)
    },
    /* .returns: p0 and p3, in that order, of a straight arrow from <from> to <to>: both on the line through the middles of the two rects, p0 4px outside <from>'s outline and p3 4px outside <to>'s, each coordinate rounded to one decimal. For a caller that names two boxes and no coordinates (Doc.connect, for an LLM) */
    /* .details: with c the middle of <from>'s rect, e the middle of <to>'s, L the distance between them and d = (e - c) / L: a rect is left, going from its middle along d, after t = the smaller of (w / 2) / |d.x| and (h / 2) / |d.y| (the one whose d is 0 is left out; a box of no size: 0). p0 = c + d x (t of <from> + 4), p3 = e - d x (t of <to> + 4). So each end is 4px or less from its own box's border, well within the reach, and the arrow's round tip just clears a box's stroke */
    /* .errors: <from> or <to> is not a whole box; there is no room for the arrow: L is not more than t of <from> + t of <to> + 8 (the boxes overlap, touch, or are less than 8px apart along that line; two boxes with one middle; one box given twice) */

}

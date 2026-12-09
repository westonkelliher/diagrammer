// created: 2026-12-09, last_edited: 2026-12-09, author: claude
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

// where one coordinate <v> of an end goes when its box's side goes from (<start>, <size>) to
// (<new_start>, <new_size>): x with the box's x and w, y with its y and h
function follow(v: number, start: number, size: number, new_start: number, new_size: number): number {
    if (new_size === size) return v + (new_start - start)
    if (v < start) return new_start + (v - start)
    if (v > start + size) return new_start + new_size + (v - (start + size))
    if (size === 0) return new_start
    return new_start + (v - start) * new_size / size
}

// where the end at <p> goes when its box changes as <change> says
function follow_point(p: Point, change: BoxChange): Point {
    return {
        x: follow(p.x, change.before.x, change.before.w, change.after.x, change.after.w),
        y: follow(p.y, change.before.y, change.before.h, change.after.y, change.after.h),
    }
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
    route(args: { from: Box, to: Box }): YldResult<Point[]>;
}

export const _muts: string[] = [];

export const _module: _interface = {

    box_at(args: { point: Point, boxes: Box[] }): YldResult<ElementId | null> {
        if (!isObj(args) || !isPoint(args.point)) return err("box_at: point must be { x, y }")
        if (!is_boxes(args.boxes)) return err("box_at: boxes must be a list of whole boxes")
        return ok(nearest_at(args.point, args.boxes))
    },
    /* .returns: the id of the box of <boxes> whose border is nearest to <point>, when that is no further than 24px; of boxes whose borders are equally near, the last of <boxes> (they come in the order added, the topmost last). null when no border is within 24px */
    /* .details: the border is the outline of the box's rect (x, y, w, h): its rounded corners and the width of its stroke are not counted. The distance from <point> to it: for a point outside the rect, the straight distance to the rect, sqrt(dx x dx + dy x dy), where dx is how far the point is left of the rect's left side or right of its right side (0 between them) and dy the same for top and bottom; for a point inside the rect or on its outline, the smallest of its distances to the four sides. So 10px inside and 10px outside are both 10, a point on the outline is 0, and the middle of a 200 x 100 box is 50 from its border: out of reach. A distance of exactly 24 is in reach. A box of no size is a point, and its border that point */

    linked(args: { line: Line, afresh: LineEnd[], boxes: Box[] }): YldResult<Line> {
        if (!isObj(args) || !is_line(args.line)) return err("linked: line must be a whole line")
        if (!is_ends(args.afresh)) return err("linked: afresh must be a list of p0 and p3")
        if (!is_boxes(args.boxes)) return err("linked: boxes must be a list of whole boxes")
        const boxes = args.boxes
        const there = (id: ElementId | null): boolean => boxes.some(box => box.id === id)
        const line = copy(args.line)
        if (args.afresh.includes("p0") || !there(line.from_box)) line.from_box = nearest_at(line.p0, boxes)
        if (args.afresh.includes("p3") || !there(line.to_box)) line.to_box = nearest_at(line.p3, boxes)
        return ok(line)
    },
    /* .returns: <line> with from_box and to_box as they are among <boxes>, which are all the boxes of its snapshot. An end is looked up (from_box = box_at(p0), to_box = box_at(p3)) when it is one of <afresh>, when it is free, or when its box is not one of <boxes>; any other end stays on its box. Nothing else of the line changes */
    /* .details: <afresh>: the ends the user has just put somewhere. [] for a line the user did not touch: only its free ends, and those whose box is gone, are looked up */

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

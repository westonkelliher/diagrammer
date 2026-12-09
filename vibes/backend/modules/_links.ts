// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// Links Implementation //// (spec: specs/links.ts)
// Which box each end of a line is on, and where an end goes when its box moves or is resized.
// No state, ylds only, and no module under it: the answers are kept on the lines themselves
// (from_box for p0, to_box for p3; null: the end is free). Doc asks here on every change; the page
// bundles this file too, so a box being dragged takes its arrows along by the same rule.
import { type YldResult, ok, err, isObj, isCount, isPoint, isRect, copy } from "./_util.ts"
import { element_problem } from "./checks.ts"
import type { Point, Rect } from "./_bezier.ts"
import type { Line, Box, ElementId } from "./_shapes.ts"

// -- datashapes -- //
export type LineEnd = "p0" | "p3";   // p0 is the end from_box is about, p3 the end to_box is about
export type BoxChange = { id: ElementId, before: Rect, after: Rect };   // one box moved or resized

// -- helpers (pure) -- //
const REACH = 12   // a box holds an end up to this far outside its rect

function is_line(x: unknown): x is Line {
    return isObj(x) && x.type === "line" && element_problem(x) === null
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

// the id of the last of <boxes> whose rect, grown by REACH on every side, holds <point>; null when none does
function topmost_at(point: Point, boxes: Box[]): ElementId | null {
    let found: ElementId | null = null
    for (const box of boxes) {
        const in_x = point.x >= box.x - REACH && point.x <= box.x + box.w + REACH
        const in_y = point.y >= box.y - REACH && point.y <= box.y + box.h + REACH
        if (in_x && in_y) found = box.id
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
}

export const _muts: string[] = [];

export const _module: _interface = {

    box_at(args: { point: Point, boxes: Box[] }): YldResult<ElementId | null> {
        if (!isObj(args) || !isPoint(args.point)) return err("box_at: point must be { x, y }")
        if (!is_boxes(args.boxes)) return err("box_at: boxes must be a list of whole boxes")
        return ok(topmost_at(args.point, args.boxes))
    },
    /* .returns: the id of the last of <boxes> (they come in the order added, the topmost last) whose rect, grown by 12px on every side, holds <point>; a point on the edge of the grown rect is held. null when none does */

    linked(args: { line: Line, afresh: LineEnd[], boxes: Box[] }): YldResult<Line> {
        if (!isObj(args) || !is_line(args.line)) return err("linked: line must be a whole line")
        if (!is_ends(args.afresh)) return err("linked: afresh must be a list of p0 and p3")
        if (!is_boxes(args.boxes)) return err("linked: boxes must be a list of whole boxes")
        const boxes = args.boxes
        const there = (id: ElementId | null): boolean => boxes.some(box => box.id === id)
        const line = copy(args.line)
        if (args.afresh.includes("p0") || !there(line.from_box)) line.from_box = topmost_at(line.p0, boxes)
        if (args.afresh.includes("p3") || !there(line.to_box)) line.to_box = topmost_at(line.p3, boxes)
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
    /* .details: so an end on the box's edge stays on the edge, an end 12px outside stays 12px outside, and no end that was held by the grown rect leaves it (each to within the rounding, 0.05px) */
    /* .details: the rounding keeps long fractions out of the file: a third of a box's width is 163.3, not 163.33333333333331. An end on a changed box is rounded also where it did not move (a v1 file has long fractions everywhere); a line with no end on a changed box is not touched */

}

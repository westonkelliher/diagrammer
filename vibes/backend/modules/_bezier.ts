// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// Bezier Implementation //// (spec: specs/bezier.ts)
// The math of one cubic bezier curve. No state, ylds only. A port of v1's model.js (bez, bezTangent,
// arcTable, tAtLength).
import { type YldResult, ok, err, isObj, isNum, isPoint } from "./_util.ts"

// -- datashapes -- //
export type Point = { x: number, y: number };
export type Rect = { x: number, y: number, w: number, h: number };
export type Curve = { p0: Point, c1: Point, c2: Point, p3: Point };

// -- helpers (pure) -- //
const CHORDS = 128

function is_curve(x: unknown): x is Curve {
    return isObj(x) && isPoint(x.p0) && isPoint(x.c1) && isPoint(x.c2) && isPoint(x.p3)
}

function point_on(curve: Curve, t: number): Point {
    const a = curve.p0
    const b = curve.c1
    const c = curve.c2
    const d = curve.p3
    const s = t
    const u = 1 - t
    return {
        x: u * u * u * a.x + 3 * u * u * s * b.x + 3 * u * s * s * c.x + s * s * s * d.x,
        y: u * u * u * a.y + 3 * u * u * s * b.y + 3 * u * s * s * c.y + s * s * s * d.y,
    }
}

// the arc length run at each of the 129 ends of the 128 chords: table[0] is 0, table[128] the whole length
function arc_table(curve: Curve): number[] {
    const table = [0]
    let prev = curve.p0
    for (let i = 1; i <= CHORDS; i++) {
        const p = point_on(curve, i / CHORDS)
        table.push(table[i - 1] + Math.hypot(p.x - prev.x, p.y - prev.y))
        prev = p
    }
    return table
}

// -- interface -- //
interface _interface {
    point_at(args: { curve: Curve, t: number }): YldResult<Point>;
    tangent_at(args: { curve: Curve, t: number }): YldResult<Point>;
    length(args: { curve: Curve }): YldResult<number>;
    t_at_length(args: { curve: Curve, s: number }): YldResult<number>;
    bounds(args: { curve: Curve }): YldResult<Rect>;
}

export const _muts: string[] = [];

export const _module: _interface = {

    point_at(args: { curve: Curve, t: number }): YldResult<Point> {
        if (!isObj(args) || !is_curve(args.curve)) return err("point_at: curve must be a Curve (p0, c1, c2, p3)")
        if (!isNum(args.t)) return err("point_at: t must be a number")
        return ok(point_on(args.curve, args.t))
    },
    /* .returns: the point of <curve> at <t> (0 is p0, 1 is p3) */

    tangent_at(args: { curve: Curve, t: number }): YldResult<Point> {
        if (!isObj(args) || !is_curve(args.curve)) return err("tangent_at: curve must be a Curve (p0, c1, c2, p3)")
        if (!isNum(args.t)) return err("tangent_at: t must be a number")
        const a = args.curve.p0
        const b = args.curve.c1
        const c = args.curve.c2
        const d = args.curve.p3
        const s = args.t
        const u = 1 - args.t
        let dx = 3 * u * u * (b.x - a.x) + 6 * u * s * (c.x - b.x) + 3 * s * s * (d.x - c.x)
        let dy = 3 * u * u * (b.y - a.y) + 6 * u * s * (c.y - b.y) + 3 * s * s * (d.y - c.y)
        let n = Math.hypot(dx, dy)
        if (n < 1e-6) {
            // the derivative vanishes here: the direction from p0 to p3
            dx = d.x - a.x
            dy = d.y - a.y
            n = Math.hypot(dx, dy)
        }
        if (n < 1e-6) return ok({ x: 1, y: 0 })
        return ok({ x: dx / n, y: dy / n })
    },
    /* .returns: the unit direction of <curve> at <t>; where the derivative vanishes, the direction from p0 to p3; where that vanishes too, {x: 1, y: 0} */

    length(args: { curve: Curve }): YldResult<number> {
        if (!isObj(args) || !is_curve(args.curve)) return err("length: curve must be a Curve (p0, c1, c2, p3)")
        const table = arc_table(args.curve)
        return ok(table[CHORDS])
    },
    /* .returns: the arc length of <curve>, measured over 128 chords */

    t_at_length(args: { curve: Curve, s: number }): YldResult<number> {
        if (!isObj(args) || !is_curve(args.curve)) return err("t_at_length: curve must be a Curve (p0, c1, c2, p3)")
        if (!isNum(args.s)) return err("t_at_length: s must be a number")
        const table = arc_table(args.curve)
        const s = args.s
        if (s <= 0) return ok(0)
        if (s >= table[CHORDS]) return ok(1)
        // the first chord that ends at or beyond s, and how far along it s is
        let i = 1
        while (table[i] < s) i++
        let chord = table[i] - table[i - 1]
        if (chord === 0) chord = 1
        const f = (s - table[i - 1]) / chord
        return ok((i - 1 + f) / CHORDS)
    },
    /* .returns: the t at which <curve> has run the arc length <s>, on the same 128 chords; 0 for <s> at or below 0, 1 for <s> at or beyond length(curve) */

    bounds(args: { curve: Curve }): YldResult<Rect> {
        if (!isObj(args) || !is_curve(args.curve)) return err("bounds: curve must be a Curve (p0, c1, c2, p3)")
        let min_x = Infinity
        let min_y = Infinity
        let max_x = -Infinity
        let max_y = -Infinity
        for (let i = 0; i <= 64; i++) {
            const p = point_on(args.curve, i / 64)
            if (p.x < min_x) min_x = p.x
            if (p.y < min_y) min_y = p.y
            if (p.x > max_x) max_x = p.x
            if (p.y > max_y) max_y = p.y
        }
        return ok({ x: min_x, y: min_y, w: max_x - min_x, h: max_y - min_y })
    },
    /* .returns: the smallest rect holding the 65 points of <curve> at t = 0, 1/64, ..., 1 */

}

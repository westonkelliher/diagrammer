// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. From v1's model.js (bez, bezTangent, arcTable, tAtLength)
// note: cut from full/specs/bezier.ts by tools/cut_core.py: the core and +inc2 and +inc3 and +inc4 and +inc5 and +inc6 and +inc7 and +inc8. What is of another increment (marked +incN there) is left out

/**** Bezier ****/
/* .description: the math of one cubic bezier curve (p0 c1 c2 p3), which is what a line is. No state, ylds only. The page bundles this module too, so a line being dragged is drawn by the same math as a line at rest. */

/*** datashapes ***/
type Point = { x: number, y: number };
type Rect = { x: number, y: number, w: number, h: number };
type Curve = { p0: Point, c1: Point, c2: Point, p3: Point };

/*** protos ***/
interface _interface {

    point_at(curve: Curve, t: number): Point;
    /* .returns: the point of <curve> at <t> (0 is p0, 1 is p3) */

    tangent_at(curve: Curve, t: number): Point;
    /* .returns: the unit direction of <curve> at <t>; where the derivative vanishes, the direction from p0 to p3; where that vanishes too, {x: 1, y: 0} */

    length(curve: Curve): number;
    /* .returns: the arc length of <curve>, measured over 128 chords */

    t_at_length(curve: Curve, s: number): number;
    /* .returns: the t at which <curve> has run the arc length <s>, on the same 128 chords; 0 for <s> at or below 0, 1 for <s> at or beyond length(curve) */

    bounds(curve: Curve): Rect;
    /* .returns: the smallest rect holding the 65 points of <curve> at t = 0, 1/64, ..., 1 */

}

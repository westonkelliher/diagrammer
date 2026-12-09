// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. The page's copy of the backend's stateless draw modules: esbuild puts them into
// the page's script when it is built (web/build.sh), so the canvas and a gesture in progress are drawn by the code
// the backend draws thumbnails with (and later exports with), and drawing never calls the backend.
// Render and Shapes bring Bezier (Shapes' child), the text width table and the color helper with them.
// Links (which box a line's end is on, where an end follows its box to) is here so that a box being dragged takes
// its arrows along, and the box an end would land on is known, by the rule Doc will apply when the gesture ends.
import { _module as Render } from "../../../backend/modules/_render.ts"
import { _module as Shapes } from "../../../backend/modules/_shapes.ts"
import { _module as Links } from "../../../backend/modules/_links.ts"
// what a new element starts with: the same constants Doc adds with
import { DRAW_WIDTH, TEXT_SIZE, BOX_RADIUS } from "../../../backend/modules/checks.ts"
// what a color is, for the color dialog: the check Doc.add_color and change_color make
import { is_hex } from "../../../backend/modules/color.ts"

export { Render, Shapes, Links, DRAW_WIDTH, TEXT_SIZE, BOX_RADIUS, is_hex }

export type { Vsj, JsonPatch, JsonPatchOp, DiagramFileInfo, Tool } from "../../../backend/modules/_vsj.ts"
export type { Element as DgElement, ElementId, Box, Line, Text, Brush, Stroke, LinePoint, Field, Oklch } from "../../../backend/modules/_shapes.ts"
export type { LineEnd, BoxChange } from "../../../backend/modules/_links.ts"
export type { SnapshotId, PropName, PropValue } from "../../../backend/modules/_doc.ts"
export type { Point, Rect } from "../../../backend/modules/_bezier.ts"
export type { SelectMode } from "../../../backend/modules/_selection.ts"

// the value of a stateless proto's answer. An err here is a bug of the page: it gave the proto something it refuses
export function val_of<T>(r: { ok: T } | { err: string }): T {
    if ("err" in r) throw new Error(`draw module: ${r.err}`)
    return r.ok
}

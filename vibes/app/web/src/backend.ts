// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. The page's copy of the backend's stateless draw modules: esbuild puts them into
// the page's script when it is built (web/build.sh), so the canvas and a gesture in progress are drawn by the code
// the backend draws thumbnails with (and later exports with), and drawing never calls the backend.
// Render and Shapes bring Bezier, TextMetrics and Color with them (their children).
import { _module as Render } from "../../../backend/modules/_render.ts"
import { _module as Shapes } from "../../../backend/modules/_shapes.ts"
import { _module as TextMetrics } from "../../../backend/modules/_text_metrics.ts"
// what a new element starts with: the same constants Elements adds with
import { DRAW_WIDTH, TEXT_SIZE, BOX_RADIUS } from "../../../backend/modules/checks.ts"

export { Render, Shapes, TextMetrics, DRAW_WIDTH, TEXT_SIZE, BOX_RADIUS }

export type { Vsj, JsonPatch, JsonPatchOp, DiagramFileInfo } from "../../../backend/modules/_vsj.ts"
export type { Element as DgElement, ElementId, Box, Line, Text, Brush, Stroke, LinePoint, SnapshotId } from "../../../backend/modules/_elements.ts"
export type { Point, Rect } from "../../../backend/modules/_bezier.ts"
export type { SelectMode } from "../../../backend/modules/_selection.ts"
export type { Tool } from "../../../backend/modules/_tools.ts"

// the value of a stateless proto's answer. An err here is a bug of the page: it gave the proto something it refuses
export function val_of<T>(r: { ok: T } | { err: string }): T {
    if ("err" in r) throw new Error(`draw module: ${r.err}`)
    return r.ok
}

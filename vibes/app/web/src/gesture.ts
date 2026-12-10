// created: 2026-12-09, last_edited: 2026-12-10, author: claude
// note: not reviewed by weston. What a gesture in progress comes to: pure functions of the vsj and the guiState.
// draw.ts lays their result over the vsj's elements, and main.ts sends the same numbers when the gesture ends,
// so what is let go of is what was on screen. The rules are v1's (prototype main.js: pointermove, applyGrab).
// Lines know their boxes (backend specs/links.ts): the lines on a box that is dragged, grabbed or resized are
// shown following it, composed with Links as Doc.move and Doc.resize_box compose it, and an end that is being
// placed is shown on the box it would land on. Which end is on which box stays the backend's: nothing is kept here.
// With Shift held a line's end takes the whole line with it: shown with Shapes.swung, the math Doc.swing_line stores.
// +5: a line's label dragged alone (move_label); the color dialog's four OKLCH sliders (Shapes.from_oklch, to_oklch).
// +7 (weston: "also make shift-d duplicate like the prototype"): a grab of copies (S-d) shows ghost copies of the
// selection where Doc.duplicate will put them, the originals where they are (ghost_copies).
import { Shapes, Links, DRAW_WIDTH, BOX_RADIUS, is_hex, val_of } from "./backend.ts"
import type { Vsj, DgElement, ElementId, Box, Line, LinePoint, LineEnd, BoxChange, Point, Rect, Oklch } from "./backend.ts"
import type { Drag, Grab, GuiState } from "./gui_state.ts"

// the id of an element that is being drawn and is not the backend's yet: ids start at 1 (specs/doc.ts next_id)
export const NEW_ID = 0

// page coordinates are kept to a tenth of a pixel, as a brush stroke's points are (Shapes.simplified)
export function round1(n: number): number {
    return Math.round(n * 10) / 10
}

export function is_far(a: Point, b: Point): boolean {
    return Math.hypot(b.x - a.x, b.y - a.y) > 3
}

export function drag_delta(drag: Drag): { dx: number, dy: number } {
    return { dx: round1(drag.now.x - drag.start.x), dy: round1(drag.now.y - drag.start.y) }
}

// how far a grab has taken the selection: x or y alone when it is held to that axis
export function grab_delta(gui: GuiState): { dx: number, dy: number } {
    if (gui.grab === null) return { dx: 0, dy: 0 }
    let dx = round1(gui.mouse.x - gui.grab.start.x)
    let dy = round1(gui.mouse.y - gui.grab.start.y)
    if (gui.grab.axis === "x") dy = 0
    if (gui.grab.axis === "y") dx = 0
    return { dx, dy }
}

// the rect of a box being drawn; a square with shift held
export function drawn_rect(drag: Drag): Rect {
    let w = drag.now.x - drag.start.x
    let h = drag.now.y - drag.start.y
    if (drag.square) {
        const side = Math.max(Math.abs(w), Math.abs(h))
        w = Math.sign(w || 1) * side
        h = Math.sign(h || 1) * side
    }
    const r = val_of(Shapes.rect_of({ a: drag.start, b: { x: drag.start.x + w, y: drag.start.y + h } }))
    return { x: round1(r.x), y: round1(r.y), w: round1(r.w), h: round1(r.h) }
}

// the rect of a marquee
export function marquee_rect(drag: Drag): Rect {
    return val_of(Shapes.rect_of({ a: drag.start, b: drag.now }))
}

// the middle of the bounds of the selected elements (the union of Shapes.bbox of each): what a scale (s) is about (+8)
export function selection_center(vsj: Vsj): Point {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const id of vsj.canvas.selected) {
        const el = vsj.canvas.elements[id]
        if (el === undefined) continue
        const b = val_of(Shapes.bbox({ element: el }))
        x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h)
    }
    if (x0 === Infinity) return { x: 0, y: 0 }
    return { x: round1((x0 + x1) / 2), y: round1((y0 + y1) / 2) }
}

// how much a scale (s) has scaled the selection, across and down: how much further from the center the mouse is than
// where the scale began (Blender's way), to three decimals and never under 0.01; 1 across the axis it is held off
export function scale_factors(gui: GuiState): { sx: number, sy: number } {
    if (gui.grab === null || !gui.grab.scale) return { sx: 1, sy: 1 }
    const c = gui.grab.center
    const d0 = Math.max(Math.hypot(gui.grab.start.x - c.x, gui.grab.start.y - c.y), 1)
    const d = Math.hypot(gui.mouse.x - c.x, gui.mouse.y - c.y)
    const f = Math.max(Math.round(d / d0 * 1000) / 1000, 0.01)
    if (gui.grab.axis === "x") return { sx: f, sy: 1 }
    if (gui.grab.axis === "y") return { sx: 1, sy: f }
    return { sx: f, sy: f }
}

// the rect a box gets from a drag of its corner <handle>: that corner goes with the mouse, the opposite one stays
export function resized_rect(box: Box, handle: string, dx: number, dy: number): Rect {
    let left = box.x
    let top = box.y
    let right = box.x + box.w
    let bottom = box.y + box.h
    if (handle.includes("w")) left += dx
    if (handle.includes("e")) right += dx
    if (handle.includes("n")) top += dy
    if (handle.includes("s")) bottom += dy
    return { x: round1(Math.min(left, right)), y: round1(Math.min(top, bottom)), w: round1(Math.abs(right - left)), h: round1(Math.abs(bottom - top)) }
}

// where a line's <point> is put by a drag of its handle
export function dragged_point(line: Line, point: LinePoint, dx: number, dy: number): Point {
    return { x: round1(line[point].x + dx), y: round1(line[point].y + dy) }
}

export function is_line_point(handle: string): handle is LinePoint {
    return handle === "p0" || handle === "c1" || handle === "c2" || handle === "p3"
}

export function is_line_end(handle: string): handle is LineEnd {
    return handle === "p0" || handle === "p3"
}

// the one selected element when it is a line and the move tool is in hand: the line whose handles are shown and
// whose keys (label, file, open) are live; null otherwise
export function selected_line(vsj: Vsj): Line | null {
    if (vsj.canvas.selected.length !== 1 || vsj.tools.tool !== "move") return null
    const el = vsj.canvas.elements[vsj.canvas.selected[0]]
    if (el === undefined || el.type !== "line") return null
    return el
}

// the boxes the ends of <line> are on, each once, with what its outline is tagged: "from" (p0 is on it), "to"
// (p3), or "from · to" when both ends are on the one box. A free end gives none
export function link_tags(line: Line): { id: ElementId, tag: string }[] {
    if (line.from_box !== null && line.from_box === line.to_box) return [{ id: line.from_box, tag: "from · to" }]
    const out: { id: ElementId, tag: string }[] = []
    if (line.from_box !== null) out.push({ id: line.from_box, tag: "from" })
    if (line.to_box !== null) out.push({ id: line.to_box, tag: "to" })
    return out
}

// the boxes of the vsj's canvas, in order (the topmost last): what Links looks an end up among
function boxes_of(vsj: Vsj): Box[] {
    const boxes: Box[] = []
    for (const id of vsj.canvas.order) {
        const el = vsj.canvas.elements[id]
        if (el !== undefined && el.type === "box") boxes.push(el)
    }
    return boxes
}

// the boxes that the ends being placed would land on (Links.box_at), each once: both ends of a line being drawn,
// the end whose handle is being dragged. [] when no end is being placed, or it is over no box
export function landing_boxes(vsj: Vsj, gui: GuiState): ElementId[] {
    const drag = gui.drag
    if (drag === null || !drag.moved) return []
    const points: Point[] = []
    if (drag.kind === "line") {
        points.push(drag.start, drag.now)
    } else if (drag.kind === "handle" && drag.id !== null && is_line_end(drag.handle)) {
        const el = vsj.canvas.elements[drag.id]
        if (el !== undefined && el.type === "line") {
            const d = drag_delta(drag)
            points.push(dragged_point(el, drag.handle, d.dx, d.dy))
        }
    }
    const boxes = boxes_of(vsj)
    const out: ElementId[] = []
    for (const point of points) {
        const id = val_of(Links.box_at({ point, boxes }))
        if (id !== null && !out.includes(id)) out.push(id)
    }
    return out
}

// where a drag of the label of <line> puts it: the middle of its box moved by the drag, from the line's anchor
// (Shapes.line_geom), each to one decimal: the label_off that move_label is sent (+5)
export function dragged_label_off(line: Line, drag: Drag): Point {
    const geom = val_of(Shapes.line_geom({ line }))
    const d = drag_delta(drag)
    const b = geom.label_box
    return {
        x: round1(b.x + b.w / 2 + d.dx - geom.label_anchor.x),
        y: round1(b.y + b.h / 2 + d.dy - geom.label_anchor.y),
    }
}

// the element that a drag with the box, line or brush tool is drawing; null when there is none to show yet
function drawn_element(vsj: Vsj, drag: Drag): DgElement | null {
    const color = vsj.palette.current
    if (drag.kind === "box" && drag.moved) {
        const r = drawn_rect(drag)
        return { id: NEW_ID, type: "box", x: r.x, y: r.y, w: r.w, h: r.h, color, width: DRAW_WIDTH, fill: "none", radius: BOX_RADIUS, dashed: false }
    } else if (drag.kind === "line" && drag.moved) {
        const curve = val_of(Shapes.straight({ p0: drag.start, p3: drag.now }))
        const line: Line = {
            id: NEW_ID, type: "line", p0: curve.p0, c1: curve.c1, c2: curve.c2, p3: curve.p3, color, width: DRAW_WIDTH,
            kickback: false, dashed: false, label: "", label_off: null, from_box: null, to_box: null, file: null,
        }
        return val_of(Links.linked({ line, afresh: ["p0", "p3"], boxes: boxes_of(vsj) }))
    } else if (drag.kind === "brush" && drag.points.length > 0) {
        return { id: NEW_ID, type: "brush", points: drag.points, color, width: DRAW_WIDTH }
    } else {
        return null
    }
}

// the first id the ghost copies of a grab of copies are drawn with: above every id of the canvas, so none is taken
// (the copies get theirs from the backend when the grab is confirmed)
export function first_ghost_id(vsj: Vsj): ElementId {
    let top = 0
    for (const id of vsj.canvas.order) top = Math.max(top, id)
    return top + 1
}

// the copies a grab of copies (S-d) shows: the selected elements in the canvas's order, shifted by <dx>, <dy>, as
// Doc.duplicate makes them: a copied line on the copies of its boxes that are copied too, its other ends looked up
// where they land among the boxes there and the copied ones (Links.linked)
export function ghost_copies(vsj: Vsj, dx: number, dy: number): DgElement[] {
    const selected = vsj.canvas.selected
    const copy_id: Record<ElementId, ElementId> = {}
    let next = first_ghost_id(vsj)
    const originals: DgElement[] = []
    for (const id of vsj.canvas.order) {
        const el = vsj.canvas.elements[id]
        if (el === undefined || !selected.includes(id)) continue
        originals.push(el)
        copy_id[id] = next
        next += 1
    }
    const copies: DgElement[] = []
    const afresh: Record<ElementId, LineEnd[]> = {}
    for (const el of originals) {
        const now: DgElement = { ...val_of(Shapes.moved({ element: el, dx, dy })), id: copy_id[el.id] }
        if (now.type === "line") {
            const ends: LineEnd[] = []
            if (now.from_box !== null && selected.includes(now.from_box)) now.from_box = copy_id[now.from_box]
            else ends.push("p0")
            if (now.to_box !== null && selected.includes(now.to_box)) now.to_box = copy_id[now.to_box]
            else ends.push("p3")
            afresh[now.id] = ends
        }
        copies.push(now)
    }
    const boxes = boxes_of(vsj)
    for (const el of copies) {
        if (el.type === "box") boxes.push(el)
    }
    return copies.map(el => {
        if (el.type !== "line" || afresh[el.id].length === 0) return el
        return val_of(Links.linked({ line: el, afresh: afresh[el.id], boxes }))
    })
}

// the elements of the canvas, in order, with the gesture in progress laid over them: the moved ones moved, the
// resized one resized, the lines on a moved or resized box following it, the one being drawn last. This is what
// the canvas shows; the vsj itself is never changed
export function shown_elements(vsj: Vsj, gui: GuiState): DgElement[] {
    const drag = gui.drag
    let moving: ElementId[] = []
    let dx = 0
    let dy = 0
    let ghosts: DgElement[] = []
    let scaling: ElementId[] = []
    let factors = { sx: 1, sy: 1 }
    if (gui.grab !== null && gui.grab.scale) {
        // a scale (+8): the selection scaled about its middle, as Doc.scale scales it
        scaling = vsj.canvas.selected
        factors = scale_factors(gui)
    } else if (gui.grab !== null && gui.grab.copies) {
        // a grab of copies: the originals stay, their copies follow the mouse (+7)
        const d = grab_delta(gui)
        ghosts = ghost_copies(vsj, d.dx, d.dy)
    } else if (gui.grab !== null) {
        moving = vsj.canvas.selected
        const d = grab_delta(gui)
        dx = d.dx
        dy = d.dy
    } else if (drag !== null && drag.kind === "move" && drag.moved) {
        moving = drag.ids
        const d = drag_delta(drag)
        dx = d.dx
        dy = d.dy
    }

    const out: DgElement[] = []
    const changes: BoxChange[] = []   // the boxes the gesture moves or resizes
    for (const id of vsj.canvas.order) {
        const was = vsj.canvas.elements[id]
        if (was === undefined) continue
        let el = was
        if (moving.includes(id)) {
            el = val_of(Shapes.moved({ element: el, dx, dy }))
        } else if (scaling.includes(id)) {
            el = val_of(Shapes.scaled({ element: el, center: (gui.grab as Grab).center, sx: factors.sx, sy: factors.sy }))
        } else if (drag !== null && drag.kind === "label" && drag.moved && drag.id === id && el.type === "line") {
            // the label alone moves; the line stays
            el = { ...el, label_off: dragged_label_off(el, drag) }
        } else if (drag !== null && drag.kind === "handle" && drag.id === id) {
            const d = drag_delta(drag)
            if (el.type === "box") {
                const r = resized_rect(el, drag.handle, d.dx, d.dy)
                el = { ...el, x: r.x, y: r.y, w: r.w, h: r.h }
            } else if (el.type === "line" && is_line_point(drag.handle)) {
                const to = dragged_point(el, drag.handle, d.dx, d.dy)
                if (is_line_end(drag.handle) && drag.swing) {
                    // shift is down: the whole line stretches and swings about its other end (Doc.swing_line)
                    el = val_of(Shapes.swung({ line: el, end: drag.handle, to }))
                } else {
                    el = val_of(Shapes.with_point({ line: el, point: drag.handle, to }))
                }
                // an end that is being placed is on the box it would be let go on (Doc.set_line_point, swing_line)
                if (is_line_end(drag.handle)) el = val_of(Links.linked({ line: el, afresh: [drag.handle], boxes: boxes_of(vsj) }))
            }
        }
        if (was.type === "box" && el.type === "box" && el !== was) {
            changes.push({ id, before: { x: was.x, y: was.y, w: was.w, h: was.h }, after: { x: el.x, y: el.y, w: el.w, h: el.h } })
        }
        out.push(el)
    }
    if (changes.length > 0) {
        // the lines that are not moved themselves follow the boxes that are (Doc.move, Doc.resize_box)
        const lines: Line[] = []
        for (const el of out) {
            if (el.type === "line" && !moving.includes(el.id) && !scaling.includes(el.id)) lines.push(el)
        }
        const followed = val_of(Links.followed({ lines, changes }))
        for (const line of followed) {
            out[out.findIndex(el => el.id === line.id)] = line
        }
    }
    // a scaled line stays on the boxes scaled with it, snapped to their borders again (Doc.scale)
    for (const id of scaling) {
        const at = out.findIndex(el => el.id === id)
        let line = out[at]
        if (line === undefined || line.type !== "line") continue
        const from = line.from_box !== null && scaling.includes(line.from_box) ? out.find(el => el.id === (line as Line).from_box) : undefined
        const to = line.to_box !== null && scaling.includes(line.to_box) ? out.find(el => el.id === (line as Line).to_box) : undefined
        if (to !== undefined && to.type === "box") line = val_of(Links.seated({ line, box: to }))
        if (from !== undefined && from.type === "box" && line.type === "line") {
            const t = val_of(Links.seated_tail({ line, box: from }))
            if (Math.hypot(t.p0.x - t.p3.x, t.p0.y - t.p3.y) >= 1) line = t
        }
        out[at] = line
    }
    // the copies go after everything that is there, as Doc.duplicate puts them
    for (const ghost of ghosts) out.push(ghost)
    if (drag !== null) {
        const drawn = drawn_element(vsj, drag)
        if (drawn !== null) out.push(drawn)
    }
    return out
}

// -- the color dialog: what is typed and the four sliders (hue, luminosity, chroma, alpha) show one color -- //
// the Hex that <text> is, capitals lowered and the space at either end dropped; null when it is none (it cannot be sent)
export function typed_hex(text: string): string | null {
    const hex = text.trim().toLowerCase()
    if (!is_hex(hex)) return null
    return hex
}

// the chroma at the chroma slider's end (100): v1's MAX_C
export const MAX_CHROMA = 0.37

export type Slider = "hue" | "luminosity" | "chroma" | "alpha"
export const SLIDERS: Slider[] = ["hue", "luminosity", "chroma", "alpha"]

// a slider's range and step (specs/vsj.ts, PaletteBar)
export const SLIDER_RANGE: Record<Slider, { max: number, step: number }> = {
    hue: { max: 360, step: 1 }, luminosity: { max: 100, step: 0.5 }, chroma: { max: 100, step: 0.5 }, alpha: { max: 100, step: 1 },
}

// where the slider <which> is for <color>
export function slider_value(color: Oklch, which: Slider): number {
    if (which === "hue") return color.h
    else if (which === "luminosity") return color.l * 100
    else if (which === "chroma") return color.c / MAX_CHROMA * 100
    else return color.a * 100
}

// <color> with the slider <which> at <value>
export function with_slider(color: Oklch, which: Slider, value: number): Oklch {
    if (which === "hue") return { ...color, h: value }
    else if (which === "luminosity") return { ...color, l: value / 100 }
    else if (which === "chroma") return { ...color, c: value / 100 * MAX_CHROMA }
    else return { ...color, a: value / 100 }
}

// the Hex of <color> (Shapes.from_oklch), and whether its chroma was lowered to fit sRGB
export function oklch_hex(color: Oklch): { hex: string, clipped: boolean } {
    return val_of(Shapes.from_oklch({ color }))
}

// <hex> as the sliders show it (Shapes.to_oklch)
export function hex_oklch(hex: string): Oklch {
    return val_of(Shapes.to_oklch({ hex }))
}

// what the track of the slider <which> would give, the other three held: 13 stops of from_oklch (the color being
// chosen: document data, as a swatch is). Alpha: the color from clear to whole, over the checker of the theme
export function slider_track(color: Oklch, which: Slider): string {
    if (which === "alpha") {
        const hex = oklch_hex({ ...color, a: 1 }).hex
        return `linear-gradient(to right, ${hex}00, ${hex}), repeating-conic-gradient(var(--checkA) 0 25%, var(--checkB) 0 50%) 0 0 / 10px 10px`
    }
    const stops: string[] = []
    for (let i = 0; i <= 12; i++) {
        const t = i / 12 * SLIDER_RANGE[which].max
        stops.push(oklch_hex({ ...with_slider(color, which, t), a: 1 }).hex)
    }
    return `linear-gradient(to right, ${stops.join(", ")})`
}

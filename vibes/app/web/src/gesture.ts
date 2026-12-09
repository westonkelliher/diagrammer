// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. What a gesture in progress comes to: pure functions of the vsj and the guiState.
// draw.ts lays their result over the vsj's elements, and main.ts sends the same numbers when the gesture ends,
// so what is let go of is what was on screen. The rules are v1's (prototype main.js: pointermove, applyGrab).
// Lines know their boxes (backend specs/links.ts): the lines on a box that is dragged, grabbed or resized are
// shown following it, composed with Links as Doc.move and Doc.resize_box compose it, and an end that is being
// placed is shown on the box it would land on. Which end is on which box stays the backend's: nothing is kept here.
// With Shift held a line's end takes the whole line with it: shown with Shapes.swung, the math Doc.swing_line stores.
import { Shapes, Links, DRAW_WIDTH, BOX_RADIUS, is_hex, val_of } from "./backend.ts"
import type { Vsj, DgElement, ElementId, Box, Line, LinePoint, LineEnd, BoxChange, Point, Rect } from "./backend.ts"
import type { Drag, GuiState } from "./gui_state.ts"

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

// the elements of the canvas, in order, with the gesture in progress laid over them: the moved ones moved, the
// resized one resized, the lines on a moved or resized box following it, the one being drawn last. This is what
// the canvas shows; the vsj itself is never changed
export function shown_elements(vsj: Vsj, gui: GuiState): DgElement[] {
    const drag = gui.drag
    let moving: ElementId[] = []
    let dx = 0
    let dy = 0
    if (gui.grab !== null) {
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
            if (el.type === "line" && !moving.includes(el.id)) lines.push(el)
        }
        const followed = val_of(Links.followed({ lines, changes }))
        for (const line of followed) {
            out[out.findIndex(el => el.id === line.id)] = line
        }
    }
    if (drag !== null) {
        const drawn = drawn_element(vsj, drag)
        if (drawn !== null) out.push(drawn)
    }
    return out
}

// -- the color dialog: what is typed, the color well and the alpha slider show one value, the text -- //
// the Hex that <text> is, capitals lowered and the space at either end dropped; null when it is none (it cannot be sent)
export function typed_hex(text: string): string | null {
    const hex = text.trim().toLowerCase()
    if (!is_hex(hex)) return null
    return hex
}

// the alpha of <hex> as the slider shows it, 0 to 100: 100 when it has no alpha byte
export function alpha_percent(hex: string): number {
    if (hex.length !== 9) return 100
    return Math.round(parseInt(hex.slice(7), 16) / 255 * 100)
}

// the six digits of <hex> with the alpha byte of <percent> (0 to 100): none at 100. The only color math of the page
export function with_alpha(hex: string, percent: number): string {
    const base = hex.slice(0, 7)
    if (percent >= 100) return base
    const byte = Math.round(Math.max(0, percent) * 255 / 100)
    return base + byte.toString(16).padStart(2, "0")
}

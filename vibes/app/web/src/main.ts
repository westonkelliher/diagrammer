// created: 2026-12-09, last_edited: 2026-12-10, author: claude
// note: not reviewed by weston. The page of diagrammer v2: plain TypeScript, no framework. It holds the vsj (the
// backend's picture of everything: document, selection, tool, color, snapshots, file, history), lays the answers'
// diffs over it, owns the one guiState object (gestures in progress, gui_state.ts), draws with draw(vsj, guiState),
// and sends ONE event per finished gesture (POST /events/<name>; the answer is the diff). Keys go through the real
// molten-key (commands.ts). Mouse rules are v1's (prototype main.js), which follow Blender's for move and select.
// A gesture that has been let go stays laid over the vsj until its answer is in (`sent`), so nothing jumps back.
// +5: the edit pane (set_prop; its fields typed in are guiState, gui.pane), k (toggle_kickback), a line's label
// dragged alone (move_label), a snapshot renamed (rename_snapshot), the color dialog's four sliders. 09-Dec: the
// snapshot shown deleted (delete_snapshot: the × on its thumbnail, S-<delete>).
// +6 (weston: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)"): S-f
// or the thumbnail's "+ file" / pencil opens the dialog snapshot-file (set_snapshot_file); S-o or a click on the
// file's name under a thumbnail opens it (open_snapshot_file). +7 (weston: "also make shift-d duplicate like the
// prototype"): S-d grabs ghost copies of the selection; confirmed, duplicate_selection; cancelled, nothing.
import { apply_patch } from "./patch.ts"
import { draw, dialog_files, selected_fields, field_text } from "./draw.ts"
import { new_gui_state, new_drag, context_of } from "./gui_state.ts"
import type { GuiState, Dialog } from "./gui_state.ts"
import { selection_center, scale_factors, drag_delta, grab_delta, drawn_rect, marquee_rect, resized_rect, dragged_point, is_line_point, is_line_end, is_far, round1, selected_line, typed_hex, dragged_label_off, SLIDERS, with_slider, oklch_hex, hex_oklch } from "./gesture.ts"
import { default_bindings } from "./commands.ts"
import { TEXT_SIZE } from "./backend.ts"
import type { Vsj, JsonPatch, ElementId, Point, Line, PropName, PropValue } from "./backend.ts"
import { bind_groups, set_context, combo_of, press_chord } from "../molten-key/command_pane/keys.ts"

type Result<T> = { ok: T } | { err: string, down?: boolean }   // down: the server could not be reached at all
type Args = Record<string, unknown> | null

function part(id: string): HTMLElement {
    const el = document.getElementById(id)
    if (el === null) throw new Error(`index.html has no #${id}`)
    return el
}

let stored_theme: "dark" | "light" = "dark"
if (localStorage.getItem("diagrammer.theme") === "light") stored_theme = "light"

let vsj: Vsj | null = null                      // null until page_load answers
const gui: GuiState = new_gui_state(stored_theme)

// any change of the vsj or of the guiState ends here
function refresh() {
    if (vsj === null) return
    set_context(context_of(gui, selected_line(vsj) !== null))   // what the next key is looked up in, and which key caps show
    draw(vsj, gui)
}

// -- the backend -- //
// one event at a time, in the order fired: two quick ones must not overtake each other
let last_post: Promise<unknown> = Promise.resolve()
let in_flight = 0

function post<T>(name: string, args: Args): Promise<Result<T>> {
    in_flight += 1
    const answer = last_post.then(async (): Promise<Result<T>> => {
        try {
            const res = await fetch(`/events/${name}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(args) })
            return await res.json() as Result<T>
        } catch (e) {
            return { err: `the server does not answer (${e})`, down: true }
        }
    })
    last_post = answer
    return answer
}

function add_toast(text: string, kind: "info" | "done" | "danger") {
    const key = gui.next_toast
    gui.next_toast += 1
    gui.toasts.push({ key, text, kind })
    setTimeout(() => {
        gui.toasts = gui.toasts.filter(t => t.key !== key)
        refresh()
    }, 3000)
}

// Sends the event <name> and lays its answer over the vsj. <settle> runs when the answer is in, before the page is
// drawn again: it takes the gesture that ended in this event out of the guiState. An err is a bug (of the page or
// of the backend): it is shown as a danger toast and nothing else changes
async function fire(name: string, args: Args, settle: (() => void) | null) {
    const r = await post<JsonPatch>(name, args)
    in_flight -= 1
    if (vsj === null) return
    if ("err" in r) {
        if (r.down === true) add_toast(r.err, "danger")
        else add_toast(`bug: ${r.err}`, "danger")
    } else {
        const before = vsj.notif.n
        let fits = true
        try {
            apply_patch(vsj, r.ok)
        } catch (e) {
            // the diff is for a vsj this page does not hold (another window has used the backend since)
            fits = false
            console.warn(`diagrammer: ${e}; the whole vsj is read again`)
        }
        if (fits && vsj.notif.n !== before) add_toast(vsj.notif.text, vsj.notif.kind)
        if (!fits) await reload_vsj()
    }
    if (settle !== null) settle()
    refresh()
}

// the whole vsj again, as at page load
async function reload_vsj() {
    const loaded = await post<Vsj>("page_load", null)
    in_flight -= 1
    if ("ok" in loaded) vsj = loaded.ok
}

// -- typing a text -- //
function start_typing(id: ElementId | null, x: number, y: number, text: string) {
    gui.typing = { id, x, y, text, original: text, sent: false }
    refresh()
    const editor = part("text-editor") as HTMLTextAreaElement
    editor.focus()
    editor.setSelectionRange(editor.value.length, editor.value.length)
}

// the end of typing: one event (add_text for a new text, set_text for one that was there), or none when
// nothing was typed. An emptied text is removed (the backend's rule)
function commit_typing() {
    const typing = gui.typing
    if (typing === null || typing.sent) return
    const done = () => { if (gui.typing === typing) gui.typing = null }
    if (typing.id === null) {
        if (typing.text.trim() === "") {
            gui.typing = null
            refresh()
            return
        }
        typing.sent = true
        fire("add_text", { x: typing.x, y: typing.y, text: typing.text }, done)
    } else {
        if (typing.text === typing.original) {
            gui.typing = null
            refresh()
            return
        }
        typing.sent = true
        fire("set_text", { id: typing.id, text: typing.text }, done)
    }
}

// -- the edit pane (+5) -- //
// one property of the selection set: one event, one undo step
function set_prop(prop: PropName, value: PropValue) {
    fire("set_prop", { prop, value }, null)
}

// the field of the pane being typed in is left (RET, a click elsewhere, the canvas pressed): what is typed is sent,
// when it is something else than the field had. A number that is no finite number is not sent: the field goes back
function commit_pane() {
    const pane = gui.pane
    if (vsj === null || pane === null || pane.sent) return
    const field = selected_fields(vsj).find(f => f.prop === pane.prop)
    let value: PropValue | undefined = undefined
    if (field !== undefined && (field.mixed || pane.text !== field_text(field))) {
        if (field.kind === "number") {
            const typed = pane.text.trim()
            const n = Number(typed)
            if (typed !== "" && Number.isFinite(n)) value = n
        } else {
            value = pane.text
        }
    }
    // marked before the field is left, so leaving it does not commit it again
    if (value === undefined) {
        gui.pane = null
        leave_pane_field()
        refresh()
        return
    }
    pane.sent = true
    leave_pane_field()
    fire("set_prop", { prop: pane.prop, value }, () => { if (gui.pane === pane) gui.pane = null })
}

// ESC in a field of the pane: it shows the value again, and nothing is sent
function cancel_pane() {
    if (gui.pane === null || gui.pane.sent) return
    gui.pane = null
    leave_pane_field()
    refresh()
}

// the focus leaves the pane's field (the keys are the canvas's again)
function leave_pane_field() {
    const active = document.activeElement
    if (active instanceof HTMLElement && active.closest("#editpane") !== null) active.blur()
}

// a click on a control of the pane: a swatch, an option, a toggle, a step of a number
function on_pane_click(target: Element): boolean {
    if (vsj === null) return false
    const field_el = target.closest("#editpane .field")
    if (field_el === null) return false
    const prop = field_el.getAttribute("data-prop") as PropName
    const field = selected_fields(vsj).find(f => f.prop === prop)
    if (field === undefined) return true
    const valued = target.closest("[data-value]")
    const step = target.closest("[data-step]")
    const toggle = target.closest(".toggle")
    if (valued === null && step === null && toggle === null) return true
    commit_pane()
    if (valued !== null) {
        set_prop(prop, valued.getAttribute("data-value"))
    } else if (step !== null) {
        if (field.mixed || typeof field.value !== "number" || step.classList.contains("off")) return true
        let value = field.value + Number(step.getAttribute("data-step"))
        if (field.min !== null) value = Math.max(field.min, value)
        if (field.max !== null) value = Math.min(field.max, value)
        if (value !== field.value) set_prop(prop, value)
    } else {
        // mixed: on
        set_prop(prop, field.mixed || field.value !== true)
    }
    return true
}

// -- grab (g), and a grab of copies (S-d, +7) -- //
function start_grab(copies: boolean, scale = false) {
    if (vsj === null || vsj.canvas.selected.length === 0 || gui.typing !== null || gui.drag !== null || gui.grab !== null) return
    gui.grab = { start: gui.mouse, axis: null, sent: false, copies, scale, center: selection_center(vsj) }
    refresh()
}

function confirm_grab() {
    const grab = gui.grab
    if (grab === null || grab.sent) return
    if (grab.scale) {
        // a scale (s, +8): one scale_selection; a factor of 1 both ways sends nothing
        const f = scale_factors(gui)
        if (f.sx === 1 && f.sy === 1) {
            gui.grab = null
            refresh()
            return
        }
        grab.sent = true
        fire("scale_selection", { x: grab.center.x, y: grab.center.y, sx: f.sx, sy: f.sy }, () => { if (gui.grab === grab) gui.grab = null })
        return
    }
    const d = grab_delta(gui)
    if (grab.copies) {
        // the copies are made where they are, also where the grab began (they then lie on their originals)
        grab.sent = true
        fire("duplicate_selection", { dx: d.dx, dy: d.dy }, () => { if (gui.grab === grab) gui.grab = null })
        return
    }
    if (d.dx === 0 && d.dy === 0) {
        gui.grab = null
        refresh()
        return
    }
    grab.sent = true
    fire("move_selection", { dx: d.dx, dy: d.dy }, () => { if (gui.grab === grab) gui.grab = null })
}

function cancel_grab() {
    if (gui.grab === null || gui.grab.sent) return
    gui.grab = null
    refresh()
}

function cancel_drag() {
    if (gui.drag === null || gui.drag.sent) return
    gui.drag = null
    refresh()
}

// what is in progress on the canvas ends before a command that is not part of it: typing is committed, a grab
// and a drag are dropped
function settle_gestures() {
    commit_typing()
    commit_pane()
    cancel_grab()
    cancel_drag()
    gui.box_select_next = false
}

// -- the Shift key -- //
// held, not pressed: guiState knows it from the key going down and up and from every mouse event (a key let go
// while another window had the focus is seen at the next mouse move). A drag of a handle reads it as it goes
function set_shift(down: boolean) {
    if (gui.shift === down) return
    gui.shift = down
    const drag = gui.drag
    if (drag !== null && !drag.sent && drag.kind === "handle") drag.swing = down
    refresh()
}

// -- the mouse on the canvas -- //
const canvas = part("canvas") as unknown as SVGSVGElement

function to_page(e: MouseEvent): Point {
    const matrix = canvas.getScreenCTM()
    if (matrix === null) return gui.mouse
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
    return { x: round1(p.x), y: round1(p.y) }
}

// the canvas is drawn anew between two presses, so a double click is told by hand: the same element, at the
// same place, within 400ms
function is_double_press(id: ElementId | null, at: Point): boolean {
    const now = performance.now()
    const last = gui.last_press
    const double = id !== null && last.id === id && now - last.time < 400 && !is_far(last.at, at)
    if (double) gui.last_press = { time: 0, id, at }
    else gui.last_press = { time: now, id, at }
    return double
}

function start_marquee(at: Point, e: PointerEvent) {
    const drag = new_drag("marquee", at)
    if (e.shiftKey) drag.mode = "add"
    else if (e.ctrlKey) drag.mode = "subtract"
    gui.drag = drag
    refresh()
}

function on_pointer_down(e: PointerEvent) {
    if (vsj === null) return
    e.preventDefault()   // keep the focus where it is (the text editor, mostly)
    const p = to_page(e)
    gui.mouse = p
    set_shift(e.shiftKey)
    if (gui.grab !== null) {
        if (e.button === 2) cancel_grab()
        else confirm_grab()
        return
    }
    if (e.button === 2) {
        cancel_drag()
        return
    }
    if (e.button !== 0 || gui.drag !== null) return
    // a canvas press commits a field of the edit pane, as it does the text editor
    commit_pane()
    if (gui.typing !== null) {
        commit_typing()
        if (vsj.tools.tool === "text") return
    }
    canvas.setPointerCapture(e.pointerId)

    const target = e.target as Element
    const handle = target.closest("[data-handle]")
    const group = target.closest(".el")
    let id: ElementId | null = null
    if (group !== null) id = Number(group.getAttribute("data-id"))
    const tool = vsj.tools.tool

    if (gui.box_select_next) {
        gui.box_select_next = false
        start_marquee(p, e)
    } else if (tool === "move") {
        if (handle !== null) {
            const drag = new_drag("handle", p)
            drag.id = Number(handle.getAttribute("data-id"))
            drag.handle = handle.getAttribute("data-handle") ?? ""
            drag.swing = e.shiftKey
            gui.drag = drag
            refresh()
            return
        }
        if (id === null) {
            is_double_press(null, p)
            start_marquee(p, e)
            return
        }
        const el = vsj.canvas.elements[id]
        if (el === undefined) return
        const on_label = group !== null && group.getAttribute("data-part") === "label"
        if (e.shiftKey && on_label && group !== null && group.classList.contains("file")) {
            // the label of a line that points at a file is a link: a shift click opens the file
            fire("open_pointed_file", { id }, null)
            return
        }
        if (is_double_press(id, p)) {
            // the first press of the two selected it
            if (el.type === "text") {
                start_typing(id, el.x, el.y, el.text)
                return
            } else if (el.type === "line" && !e.shiftKey && !e.ctrlKey) {
                open_line_dialog("label", el)
                return
            }
        }
        if (e.shiftKey) {
            fire("select", { ids: [id], mode: "toggle" }, null)
            return
        }
        // as in Blender, a press selects at once; the drag that may follow moves what is selected then
        const was_selected = vsj.canvas.selected.includes(id)
        if (!was_selected) fire("select", { ids: [id], mode: "set" }, null)
        // a line's label: a press on it selects the line, and a drag of it moves the label alone (+5)
        if (on_label) {
            const label_drag = new_drag("label", p)
            label_drag.id = id
            gui.drag = label_drag
            refresh()
            return
        }
        const drag = new_drag("move", p)
        if (was_selected) {
            drag.ids = [...vsj.canvas.selected]
            drag.click_id = id
        } else {
            drag.ids = [id]
        }
        gui.drag = drag
        refresh()
    } else if (tool === "box") {
        gui.drag = new_drag("box", p)
    } else if (tool === "line") {
        gui.drag = new_drag("line", p)
    } else if (tool === "brush") {
        const drag = new_drag("brush", p)
        drag.points = [[p.x, p.y]]
        gui.drag = drag
        refresh()
    } else if (tool === "text") {
        if (id !== null) {
            const el = vsj.canvas.elements[id]
            if (el !== undefined && el.type === "text") {
                start_typing(id, el.x, el.y, el.text)
                return
            }
        }
        // the click is where the first line's middle will be (v1)
        start_typing(null, p.x, round1(p.y - TEXT_SIZE * 0.6), "")
    }
}

function on_pointer_move(e: PointerEvent) {
    if (vsj === null || canvas.getScreenCTM() === null) return
    const p = to_page(e)
    gui.mouse = p
    set_shift(e.shiftKey)
    if (gui.grab !== null) {
        if (!gui.grab.sent) refresh()
        return
    }
    const drag = gui.drag
    if (drag === null || drag.sent) return
    if (e.button === 2) {
        // the right button pressed while the left is held comes as a move, not as a press: it drops the drag
        cancel_drag()
        return
    }
    if (e.buttons === 0) {
        // the mouse moves with no button down: the release was missed (it happened in another window). The drag is dropped
        cancel_drag()
        return
    }
    drag.now = p
    if (!drag.moved && is_far(drag.start, p)) drag.moved = true
    if (drag.kind === "box") drag.square = e.shiftKey
    if (drag.kind === "handle") drag.swing = e.shiftKey
    if (drag.kind === "brush") drag.points.push([p.x, p.y])
    refresh()
}

// the end of a drag: the one event it comes to, or none when it did nothing
function on_pointer_up(e: PointerEvent) {
    if (vsj === null) return
    set_shift(e.shiftKey)
    const drag = gui.drag
    if (drag === null || drag.sent || e.button !== 0) return
    if (drag.moved) gui.last_press.time = 0   // a press that became a drag is not the first of a double click
    const done = () => { if (gui.drag === drag) gui.drag = null }
    const none = () => { gui.drag = null; refresh() }

    if (drag.kind === "move") {
        const d = drag_delta(drag)
        if (drag.moved && (d.dx !== 0 || d.dy !== 0)) {
            drag.sent = true
            fire("move_selection", { dx: d.dx, dy: d.dy }, done)
        } else if (!drag.moved && drag.click_id !== null && vsj.canvas.selected.length > 1) {
            // a plain click on one of several selected elements selects it alone
            drag.sent = true
            fire("select", { ids: [drag.click_id], mode: "set" }, done)
        } else {
            none()
        }
    } else if (drag.kind === "marquee") {
        if (drag.moved) {
            const r = marquee_rect(drag)
            drag.sent = true
            fire("select_touching", { x: r.x, y: r.y, w: r.w, h: r.h, mode: drag.mode }, done)
        } else if (drag.mode === "set" && vsj.canvas.selected.length > 0) {
            // a click on the empty page
            drag.sent = true
            fire("select", { ids: [], mode: "set" }, done)
        } else {
            none()
        }
    } else if (drag.kind === "box") {
        // a press without a drag sends nothing: the backend would take a box of no size
        if (drag.moved) {
            const r = drawn_rect(drag)
            drag.sent = true
            fire("add_box", { x: r.x, y: r.y, w: r.w, h: r.h }, done)
        } else {
            none()
        }
    } else if (drag.kind === "line") {
        if (drag.moved) {
            drag.sent = true
            fire("add_line", { p0: drag.start, p3: drag.now }, done)
        } else {
            none()
        }
    } else if (drag.kind === "brush") {
        drag.sent = true
        fire("add_brush", { points: drag.points }, done)
    } else if (drag.kind === "label") {
        // let go without a drag: the press selected the line, nothing more
        let el = undefined
        if (drag.id !== null) el = vsj.canvas.elements[drag.id]
        if (!drag.moved || el === undefined || el.type !== "line") {
            none()
        } else {
            const off = dragged_label_off(el, drag)
            drag.sent = true
            fire("move_label", { id: el.id, x: off.x, y: off.y }, done)
        }
    } else if (drag.kind === "handle") {
        const d = drag_delta(drag)
        let el = undefined
        if (drag.id !== null) el = vsj.canvas.elements[drag.id]
        if (el === undefined || (d.dx === 0 && d.dy === 0)) {
            none()
        } else if (el.type === "box") {
            const r = resized_rect(el, drag.handle, d.dx, d.dy)
            drag.sent = true
            fire("resize_box", { id: el.id, x: r.x, y: r.y, w: r.w, h: r.h }, done)
        } else if (el.type === "line" && is_line_end(drag.handle) && e.shiftKey) {
            // shift is down as the end is let go: the whole line went with it. What is sent is what was shown
            const to = dragged_point(el, drag.handle, d.dx, d.dy)
            drag.swing = true
            drag.sent = true
            fire("swing_line", { id: el.id, end: drag.handle, x: to.x, y: to.y }, done)
        } else if (el.type === "line" && is_line_point(drag.handle)) {
            const to = dragged_point(el, drag.handle, d.dx, d.dy)
            drag.swing = false
            drag.sent = true
            fire("set_line_point", { id: el.id, point: drag.handle, x: to.x, y: to.y }, done)
        } else {
            none()
        }
    }
}

// -- dialogs -- //
function new_dialog(kind: Dialog["kind"]): Dialog {
    return { kind, filter: "", cursor: 0, name: "", then: null, id: null, index: null, sent: false, oklch: null, clipped: false }
}

// the dialog of one field for a line's label or the file it points at, filled with what the line has
function open_line_dialog(kind: "label" | "file", line: Line) {
    settle_gestures()
    const dialog = new_dialog(kind)
    dialog.id = line.id
    if (kind === "label") dialog.name = line.label
    else if (line.file !== null) dialog.name = line.file
    gui.dialog = dialog
    refresh()
}

// the color dialog: for a new color (index null; it starts from the color in hand) or for the palette's swatch <index>
function open_color_dialog(index: number | null) {
    if (vsj === null) return
    const dialog = new_dialog("color")
    dialog.index = index
    if (index === null) dialog.name = vsj.palette.current
    else if (index < vsj.palette.colors.length) dialog.name = vsj.palette.colors[index]
    else return
    const hex = typed_hex(dialog.name)
    if (hex !== null) dialog.oklch = hex_oklch(hex)
    gui.dialog = dialog
    refresh()
}

// the dialog of the file the snapshot <id> points at, filled with its path (+6): S-f, or the thumbnail's button
function open_snapshot_file_dialog(id: number) {
    if (vsj === null) return
    const snap = vsj.snapshots.by_id[id]
    if (snap === undefined) return
    settle_gestures()
    const dialog = new_dialog("snapshot-file")
    dialog.id = id
    if (snap.file !== null && snap.file !== undefined) dialog.name = snap.file
    gui.dialog = dialog
    refresh()
}

// the dialog that renames the snapshot <id>, filled with its name (+5): a double click on a thumbnail's name, or F2
function open_snapshot_dialog(id: number) {
    if (vsj === null) return
    const snap = vsj.snapshots.by_id[id]
    if (snap === undefined) return
    settle_gestures()
    const dialog = new_dialog("snapshot")
    dialog.id = id
    dialog.name = snap.name
    gui.dialog = dialog
    refresh()
}

// the Remove button of the color dialog of a swatch: the swatch leaves the palette (what is drawn keeps its color)
function remove_dialog_color() {
    const dialog = gui.dialog
    if (vsj === null || dialog === null || dialog.sent || dialog.kind !== "color" || dialog.index === null) return
    dialog.sent = true
    fire("remove_color", { index: dialog.index }, () => { if (gui.dialog === dialog) gui.dialog = null })
}

// the files are listed first, so the dialog opens on what is there now
function open_open_dialog() {
    fire("list_diagrams", null, () => { gui.dialog = new_dialog("open") })
}

function open_save_dialog() {
    fire("list_diagrams", null, () => {
        const dialog = new_dialog("save")
        dialog.name = "untitled"
        if (vsj !== null && vsj.file.name !== null) dialog.name = vsj.file.name
        gui.dialog = dialog
    })
}

function close_dialog() {
    if (gui.dialog === null || gui.dialog.sent) return
    gui.dialog = null
    refresh()
}

function confirm_dialog() {
    const dialog = gui.dialog
    if (vsj === null || dialog === null || dialog.sent) return
    const close = () => { if (gui.dialog === dialog) gui.dialog = null }
    if (dialog.kind === "save") {
        const name = dialog.name.trim()
        dialog.sent = true
        // a name the backend does not take is told by its notif: the dialog stays for another try
        fire("save_as", { name }, () => {
            if (vsj !== null && vsj.file.name === name && !vsj.file.dirty) close()
            else dialog.sent = false
        })
    } else if (dialog.kind === "open") {
        const file = dialog_files(vsj, dialog)[dialog.cursor]
        if (file === undefined) return
        dialog.sent = true
        fire("load_diagram", { name: file.name }, close)
    } else if (dialog.kind === "label") {
        // the backend trims it and takes "" as no label; the label it has is no step
        dialog.sent = true
        fire("set_label", { id: dialog.id, text: dialog.name }, close)
    } else if (dialog.kind === "file") {
        dialog.sent = true
        fire("set_file", { id: dialog.id, path: dialog.name }, close)
    } else if (dialog.kind === "snapshot-file") {
        // the backend trims it and takes a blank path as no file; where it points already is no step
        dialog.sent = true
        fire("set_snapshot_file", { id: dialog.id, path: dialog.name }, close)
    } else if (dialog.kind === "snapshot") {
        // the backend trims it; a blank name is told by its notif
        dialog.sent = true
        fire("rename_snapshot", { id: dialog.id, name: dialog.name }, close)
    } else if (dialog.kind === "color") {
        // what is no Hex cannot be sent: the dialog says so and stays
        const hex = typed_hex(dialog.name)
        if (hex === null) return
        dialog.sent = true
        if (dialog.index === null) fire("add_color", { hex }, close)
        else fire("change_color", { index: dialog.index, hex }, close)
    } else {
        // the unsaved work is given up
        if (dialog.then === "new") {
            dialog.sent = true
            fire("new_diagram", null, close)
        } else if (dialog.then === "file") {
            dialog.sent = true
            fire("load_diagram", { name: dialog.name }, close)
        } else {
            gui.dialog = null
            open_open_dialog()
        }
    }
}

function move_dialog_cursor(by: number) {
    const dialog = gui.dialog
    if (vsj === null || dialog === null || dialog.kind !== "open") return
    const count = dialog_files(vsj, dialog).length
    let cursor = dialog.cursor + by
    if (cursor > count - 1) cursor = count - 1
    if (cursor < 0) cursor = 0
    dialog.cursor = cursor
    refresh()
}

// -- commands: what a key (through molten-key) or a button runs -- //
// new and open ask before they drop unsaved work; they wait for what is on its way first, so `dirty` is true
async function file_command(command: "new-diagram" | "open" | "save" | "save-as") {
    settle_gestures()
    await last_post
    if (vsj === null || gui.dialog !== null) return
    if (command === "save") {
        if (vsj.file.path === null) open_save_dialog()   // never saved: it needs a name first (v1)
        else fire("save", null, null)
    } else if (command === "save-as") {
        open_save_dialog()
    } else if (command === "new-diagram") {
        if (vsj.file.dirty) {
            const dialog = new_dialog("discard")
            dialog.then = "new"
            gui.dialog = dialog
            refresh()
        } else {
            fire("new_diagram", null, null)
        }
    } else {
        if (vsj.file.dirty) {
            const dialog = new_dialog("discard")
            dialog.then = "open"
            gui.dialog = dialog
            refresh()
        } else {
            open_open_dialog()
        }
    }
}

// the paper the canvas shows, as the export takes it: the theme's --page, which is a Hex there. null when it is
// something else (a theme file changed to a color the backend does not take)
function paper_color(): string | null {
    let paper = getComputedStyle(document.documentElement).getPropertyValue("--page").trim().toLowerCase()
    if (/^#[0-9a-f]{3}$/.test(paper)) paper = `#${paper[1]}${paper[1]}${paper[2]}${paper[2]}${paper[3]}${paper[3]}`
    if (!/^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(paper)) return null
    return paper
}

// the snapshot shown as a picture. It waits for what is on its way first, so the picture has it
async function export_picture(format: "png" | "svg") {
    settle_gestures()
    await last_post
    if (vsj === null || gui.dialog !== null) return
    const paper = paper_color()
    if (paper === null) {
        add_toast("cannot export: the theme's --page is not a #rrggbb color", "danger")
        refresh()
        return
    }
    fire("export", { format, paper }, null)
}

// the keys of one selected line: its label, the file it points at, opening that file, making it straight
function line_command(command: "edit-label" | "edit-file" | "open-file" | "straighten-line") {
    if (vsj === null) return
    const line = selected_line(vsj)
    if (line === null) return
    if (command === "edit-label") open_line_dialog("label", line)
    else if (command === "edit-file") open_line_dialog("file", line)
    else if (command === "straighten-line") fire("straighten_line", { id: line.id }, null)   // straight already: the backend records no step
    else fire("open_pointed_file", { id: line.id }, null)
}

// the palette is edited in the color dialog: a new color, or the swatch of the color in hand. It waits for what is
// on its way first, so the color in hand is the one just taken
async function color_command(command: "add-color" | "edit-color") {
    settle_gestures()
    await last_post
    if (vsj === null || gui.dialog !== null) return
    if (command === "add-color") {
        open_color_dialog(null)
        return
    }
    const index = vsj.palette.colors.indexOf(vsj.palette.current)
    if (index === -1) {
        // after an undo the color in hand can be one no swatch has
        add_toast("the color in hand has no swatch to edit", "info")
        refresh()
        return
    }
    open_color_dialog(index)
}

function take_tool(tool: string) {
    settle_gestures()
    fire("take_tool", { tool }, null)
}

function pick_color(index: number) {
    if (vsj === null || index >= vsj.palette.colors.length) return
    fire("pick_color", { index }, null)
}

function step_snapshot(by: number) {
    if (vsj === null) return
    const at = vsj.snapshots.order.indexOf(vsj.snapshots.current) + by
    if (at < 0 || at >= vsj.snapshots.order.length) return
    settle_gestures()
    fire("select_snapshot", { id: vsj.snapshots.order[at] }, null)
}

function edit_selected_text() {
    if (vsj === null || vsj.canvas.selected.length !== 1) return
    const el = vsj.canvas.elements[vsj.canvas.selected[0]]
    if (el !== undefined && el.type === "text") start_typing(el.id, el.x, el.y, el.text)
}

function escape() {
    if (vsj === null) return
    if (gui.drag !== null) {
        cancel_drag()
    } else if (gui.box_select_next) {
        gui.box_select_next = false
        refresh()
    } else if (gui.keybinds_open) {
        gui.keybinds_open = false
        refresh()
    } else if (vsj.tools.tool !== "move") {
        take_tool("move")
    } else if (vsj.canvas.selected.length > 0) {
        fire("select", { ids: [], mode: "set" }, null)
    }
}

function run_command(command: string) {
    if (vsj === null) return
    if (command === "save") file_command("save")
    else if (command === "save-as") file_command("save-as")
    else if (command === "open") file_command("open")
    else if (command === "new-diagram") file_command("new-diagram")
    else if (command === "export-png") export_picture("png")
    else if (command === "export-svg") export_picture("svg")
    else if (command === "edit-label" || command === "edit-file" || command === "open-file" || command === "straighten-line") line_command(command)
    else if (command === "add-color" || command === "edit-color") color_command(command)
    else if (command === "dlg-remove") remove_dialog_color()
    else if (command === "toggle-kickback") { settle_gestures(); fire("toggle_kickback", null, null) }
    else if (command === "rename-snapshot") open_snapshot_dialog(vsj.snapshots.current)
    else if (command === "delete-snapshot") { settle_gestures(); fire("delete_snapshot", { id: vsj.snapshots.current }, null) }
    else if (command === "edit-snapshot-file") open_snapshot_file_dialog(vsj.snapshots.current)
    else if (command === "open-snapshot-file") { settle_gestures(); fire("open_snapshot_file", { id: vsj.snapshots.current }, null) }
    else if (command === "duplicate") start_grab(true)
    else if (command === "pane-commit") commit_pane()
    else if (command === "pane-cancel") cancel_pane()
    else if (command === "toggle-theme") {
        if (gui.theme === "dark") gui.theme = "light"
        else gui.theme = "dark"
        localStorage.setItem("diagrammer.theme", gui.theme)
        refresh()
    } else if (command === "toggle-keybinds" || command === "molten-toggle-pane") {
        gui.keybinds_open = !gui.keybinds_open
        refresh()
    }
    else if (command === "tool-move") take_tool("move")
    else if (command === "tool-box") take_tool("box")
    else if (command === "tool-text") take_tool("text")
    else if (command === "tool-line") take_tool("line")
    else if (command === "tool-brush") take_tool("brush")
    else if (command === "grab") start_grab(false)
    else if (command === "scale") start_grab(false, true)
    else if (command === "select-all") fire("select_all", null, null)
    else if (command === "deselect-all") fire("select", { ids: [], mode: "set" }, null)
    else if (command === "select-invert") {
        const selected = vsj.canvas.selected
        const others = vsj.canvas.order.filter(id => !selected.includes(id))
        fire("select", { ids: others, mode: "set" }, null)
    } else if (command === "box-select") {
        gui.box_select_next = true
        refresh()
    } else if (command === "delete") {
        if (vsj.canvas.selected.length > 0) fire("delete_selection", null, null)
    }
    else if (command === "edit-text") edit_selected_text()
    else if (command === "undo") { settle_gestures(); fire("undo", null, null) }
    else if (command === "redo") { settle_gestures(); fire("redo", null, null) }
    else if (command === "color-1") pick_color(0)
    else if (command === "color-2") pick_color(1)
    else if (command === "color-3") pick_color(2)
    else if (command === "color-4") pick_color(3)
    else if (command === "color-5") pick_color(4)
    else if (command === "color-6") pick_color(5)
    else if (command === "color-7") pick_color(6)
    else if (command === "color-8") pick_color(7)
    else if (command === "color-9") pick_color(8)
    else if (command === "color-10") pick_color(9)
    else if (command === "new-snapshot") { settle_gestures(); fire("new_snapshot", null, null) }
    else if (command === "prev-snapshot") step_snapshot(-1)
    else if (command === "next-snapshot") step_snapshot(1)
    else if (command === "escape") escape()
    else if (command === "grab-x" || command === "grab-y") {
        if (gui.grab === null || gui.grab.sent) return
        const axis = command === "grab-x" ? "x" : "y"
        if (gui.grab.axis === axis) gui.grab.axis = null
        else gui.grab.axis = axis
        refresh()
    }
    else if (command === "grab-confirm") confirm_grab()
    else if (command === "grab-cancel") cancel_grab()
    else if (command === "text-commit") commit_typing()
    else if (command === "dlg-confirm") confirm_dialog()
    else if (command === "dlg-cancel") close_dialog()
    else if (command === "dlg-up") move_dialog_cursor(-1)
    else if (command === "dlg-down") move_dialog_cursor(1)
    else add_toast(`bug: no command ${command}`, "danger")
}

// -- keys -- //
// a key press is a key combo for molten-key; one that is not bound in the current context is the browser's
// (a letter typed into the text editor or a dialog's field)
function on_key_down(e: KeyboardEvent) {
    if (e.key === "Shift") set_shift(true)
    if (vsj === null || e.isComposing) return
    const combo = combo_of(e)
    if (combo === null) return
    const pressed = press_chord(null, combo)
    if (pressed.command === null) {
        // a key nothing is bound to: on the canvas the status bar says so (NA); where text is typed it is just a letter
        if (gui.typing === null && gui.dialog === null && gui.pane === null) {
            gui.last_key = { combo, command: null }
            refresh()
        }
        return
    }
    gui.last_key = { combo, command: pressed.command }
    e.preventDefault()
    run_command(pressed.command)
    refresh()
}

// -- clicks outside the canvas -- //
function on_click(e: MouseEvent) {
    if (vsj === null) return
    const target = e.target as Element
    const button = target.closest("[data-cmd]")
    if (button !== null) {
        run_command(button.getAttribute("data-cmd") ?? "")
        return
    }
    if (on_pane_click(target)) return
    const swatch = target.closest("[data-color]")
    if (swatch !== null) {
        // the first click takes the color (and the palette is drawn anew); a second one on the same swatch within
        // 400ms is a double click: the color dialog for that swatch
        const index = Number(swatch.getAttribute("data-color"))
        const now = performance.now()
        if (gui.last_swatch.index === index && now - gui.last_swatch.time < 400) {
            gui.last_swatch = { time: 0, index: -1 }
            settle_gestures()
            open_color_dialog(index)
        } else {
            gui.last_swatch = { time: now, index }
            pick_color(index)
        }
        return
    }
    // the name of the file a snapshot points at, under its thumbnail (+6): a click opens it and does not show that snapshot
    const snap_file = target.closest("[data-snap-file]")
    if (snap_file !== null) {
        if (e.detail < 2) fire("open_snapshot_file", { id: Number(snap_file.getAttribute("data-snap-file")) }, null)
        return
    }
    const snap = target.closest("[data-snap]")
    if (snap !== null) {
        const id = Number(snap.getAttribute("data-snap"))
        if (target.closest(".snap-name") !== null) {
            // its name: a double click renames it (+5), and does not show it; a single click shows it a moment later
            clearTimeout(gui.last_snap_click)
            if (e.detail >= 2) {
                open_snapshot_dialog(id)
            } else if (id !== vsj.snapshots.current) {
                gui.last_snap_click = window.setTimeout(() => {
                    if (vsj === null || gui.dialog !== null || id === vsj.snapshots.current) return
                    settle_gestures()
                    fire("select_snapshot", { id }, null)
                }, 300)
            }
            return
        }
        if (id !== vsj.snapshots.current) {
            settle_gestures()
            fire("select_snapshot", { id }, null)
        }
        return
    }
    const row = target.closest("[data-file]")
    if (row !== null && gui.dialog !== null && gui.dialog.kind === "open") {
        gui.dialog.cursor = Number(row.getAttribute("data-file"))
        confirm_dialog()
        refresh()
    }
}

function on_dialog_input(e: Event) {
    const dialog = gui.dialog
    const input = e.target as HTMLInputElement
    if (dialog === null) return
    if (dialog.kind === "color" && input.id.startsWith("color-")) {
        // a slider: the text becomes Shapes.from_oklch of the four (+5), and says so when the chroma had to be lowered
        const which = SLIDERS.find(w => input.id === `color-${w}`)
        if (which === undefined || dialog.oklch === null) return
        dialog.oklch = with_slider(dialog.oklch, which, Number(input.value))
        const made = oklch_hex(dialog.oklch)
        dialog.name = made.hex
        dialog.clipped = made.clipped
        refresh()
        return
    }
    if (input.id !== "dialog-input") return
    if (dialog.kind === "color") {
        // a Hex typed puts the sliders at it; what is no Hex moves nothing
        dialog.name = input.value
        const hex = typed_hex(input.value)
        if (hex !== null) {
            dialog.oklch = hex_oklch(hex)
            dialog.clipped = false
        }
    } else if (dialog.kind !== "open") {
        dialog.name = input.value
    } else if (dialog.kind === "open") {
        dialog.filter = input.value
        dialog.cursor = 0
    }
    refresh()
}

// -- boot -- //
async function boot() {
    bind_groups(default_bindings)
    const loaded = await post<Vsj>("page_load", null)
    in_flight -= 1
    if ("err" in loaded) {
        document.body.textContent = `diagrammer cannot start: ${loaded.err}`
        return
    }
    vsj = loaded.ok
    gui.mouse = { x: vsj.canvas.w / 2, y: vsj.canvas.h / 2 }
    // the open diagram's file was changed on disk while there is unsaved work here: asked before it is loaded again
    const disk_changed = (loaded as { disk_changed?: string }).disk_changed

    canvas.addEventListener("pointerdown", on_pointer_down)
    canvas.addEventListener("contextmenu", e => e.preventDefault())
    window.addEventListener("pointermove", on_pointer_move)
    window.addEventListener("pointerup", on_pointer_up)
    window.addEventListener("pointercancel", cancel_drag)
    window.addEventListener("resize", refresh)
    window.addEventListener("keydown", on_key_down, true)
    window.addEventListener("keyup", e => { if (e.key === "Shift") set_shift(false) }, true)
    window.addEventListener("blur", () => set_shift(false))
    document.addEventListener("click", on_click)
    // a button never takes the focus from the keys (or from the text editor)
    document.addEventListener("mousedown", e => { if ((e.target as Element).closest("button") !== null) e.preventDefault() })

    const editor = part("text-editor") as HTMLTextAreaElement
    editor.addEventListener("input", () => {
        if (gui.typing === null || gui.typing.sent) return
        gui.typing.text = editor.value
        refresh()
    })
    editor.addEventListener("blur", commit_typing)

    part("dialog").addEventListener("input", on_dialog_input)

    // the edit pane's fields: typing in one is guiState, in the key context pane; leaving it commits it
    const pane = part("editpane")
    pane.addEventListener("focusin", e => {
        const input = e.target as HTMLInputElement
        const prop = input.getAttribute("data-input")
        if (prop === null) return
        if (gui.pane !== null && gui.pane.prop === prop) return
        commit_pane()
        settle_gestures()
        gui.pane = { prop: prop as PropName, text: input.value, sent: false }
        refresh()
    })
    pane.addEventListener("input", e => {
        const input = e.target as HTMLInputElement
        if (gui.pane === null || gui.pane.sent || input.getAttribute("data-input") !== gui.pane.prop) return
        gui.pane.text = input.value
        refresh()
    })
    pane.addEventListener("focusout", e => {
        const input = e.target as HTMLInputElement
        if (gui.pane !== null && input.getAttribute("data-input") === gui.pane.prop) commit_pane()
    })
    part("dialog-back").addEventListener("pointerdown", e => { if (e.target === part("dialog-back")) close_dialog() })

    refresh()
    document.fonts.ready.then(refresh)
    if (disk_changed !== undefined && new URLSearchParams(location.search).get("open") === null) {
        const dialog = new_dialog("discard")
        dialog.then = "file"
        dialog.name = disk_changed
        gui.dialog = dialog
        refresh()
    }
    open_from_url()
}

// ?open=<name>: the launcher (app/diagrammer) asks for the diagram <name>.json of the server's directory. Nothing
// when it is open already; asked first when unsaved work would be dropped. The query is taken off the address, so
// a reload does not ask again
function open_from_url() {
    const params = new URLSearchParams(location.search)
    const name = params.get("open")
    if (name === null) return
    params.delete("open")
    const rest = params.toString()
    history.replaceState(null, "", location.pathname + (rest === "" ? "" : `?${rest}`) + location.hash)
    if (vsj === null || name === "" || vsj.file.name === name) return
    if (vsj.file.dirty) {
        const dialog = new_dialog("discard")
        dialog.then = "file"
        dialog.name = name
        gui.dialog = dialog
        refresh()
    } else {
        fire("load_diagram", { name }, null)
    }
}

// for the tests and for debugging: what the page holds, and whether every event has been answered
declare global {
    interface Window { __diagrammer: { vsj: () => Vsj | null, gui: () => GuiState, idle: () => boolean } }
}
window.__diagrammer = { vsj: () => vsj, gui: () => gui, idle: () => in_flight === 0 }

boot()

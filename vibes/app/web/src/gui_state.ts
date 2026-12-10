// created: 2026-12-09, last_edited: 2026-12-10, author: claude
// note: not reviewed by weston. His words (vibes/backend/specs/gui.ts, proc2 RULINGS.md):
// > 09-Dec-2026 pretty much anything where state changes for every pixel the mouse is registered as moving (like click drag) can be frontend state
// > 03-Dec-2026 all GuiState must exist in 1 object.
// > 03-Dec-2026 no part of the vsj shall ever be considered frontend state.
// So: ONE object, holding only what is in progress on the page. A gesture is here while the mouse is down (or the
// text is being typed, or the dialog is open), ends in one event for the backend, and is gone when the answer is in.
// Nothing here is a copy of the document, the selection, the tool or the color: those are read from the vsj.
// +6 (weston: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)"): the
// dialog snapshot-file. +7 (weston: "also make shift-d duplicate like the prototype"): a grab of copies (S-d).
import type { ElementId, Point, SelectMode, Stroke, Oklch, PropName } from "./backend.ts"

// a mouse drag on the canvas. One shape for every kind: a field a kind does not use keeps its starting value
export type Drag = {
    kind: "move" | "handle" | "marquee" | "box" | "line" | "brush" | "label",
    start: Point,                // where the button went down, in page coordinates
    now: Point,                  // where the mouse is
    moved: boolean,              // it has gone more than 3px from start: before that a press is a click
    sent: boolean,               // let go: its event is on the way; it stays drawn until the answer is in
    ids: ElementId[],            // move: the elements it moves
    click_id: ElementId | null,  // move: it began on an element that was selected already; let go without a move, that one alone is selected
    id: ElementId | null,        // handle: the box or line; label: the line whose label is dragged
    handle: string,              // handle: a box's "nw" "ne" "sw" "se", a line's "p0" "c1" "c2" "p3"
    mode: SelectMode,            // marquee: set, add (shift) or subtract (ctrl)
    square: boolean,             // box: shift is down
    swing: boolean,              // handle: shift is down: an end of a line takes the whole line with it (Shapes.swung), and the drag ends in swing_line
    points: Stroke,              // brush: the stroke so far
}

// a grab (g): the selection follows the mouse without a button held, from where the mouse was when g was pressed.
// copies (S-d, +7): ghost copies of the selection follow the mouse and the originals stay; confirmed, it is
// duplicate_selection, cancelled nothing
// scale (s, +8; weston: "scaling (also blender-like)"): the selection is scaled about <center> (the middle of its bounds)
// by how much further from it the mouse is than at <start>; confirmed, it is scale_selection
export type Grab = { start: Point, axis: "x" | "y" | null, sent: boolean, copies: boolean, scale: boolean, center: Point }

// text being typed in the editor over the canvas. id null: a new text at x, y
export type Typing = { id: ElementId | null, x: number, y: number, text: string, original: string, sent: boolean }

// an open dialog. open: the list of vsj.diagrams with a filter and a cursor. save: a name. discard: the question
// before unsaved work is dropped, and what was asked for (then). label, file: one field (name) for the label of
// the line <id>, or the file it points at. color: the color being chosen, as text (name: what is typed so far,
// what the four sliders write too), for the palette's swatch <index>, or a new color (index null); oklch: the four
// sliders' values, kept with the text so a slider taken through gray keeps the hue it was at; clipped: the last
// slider moved gave a color sRGB has not, and the chroma was lowered (+5). snapshot: one field (name) that renames
// the snapshot <id> (+5). snapshot-file: one field (name) for the file the snapshot <id> points at (+6)
export type Dialog = {
    kind: "open" | "save" | "discard" | "label" | "file" | "color" | "snapshot" | "snapshot-file",
    filter: string, cursor: number, name: string, then: "new" | "open" | "file" | null, id: number | null, index: number | null, sent: boolean,
    oklch: Oklch | null, clipped: boolean,
}

// a field of the edit pane being typed in (+5): its property and the text so far. sent: committed, its event is
// on the way. Nothing is sent while it is typed in
export type PaneEdit = { prop: PropName, text: string, sent: boolean }

export type Toast = { key: number, text: string, kind: "info" | "done" | "danger" }

export type GuiState = {
    theme: "dark" | "light",
    drag: Drag | null,
    grab: Grab | null,
    box_select_next: boolean,                 // b was pressed: the next drag is a marquee, whatever is under it
    shift: boolean,                           // the Shift key is held: with one line selected only its end handles show, and a drag of one takes the whole line
    typing: Typing | null,
    dialog: Dialog | null,
    pane: PaneEdit | null,                    // a field of the edit pane is being typed in
    last_snap_click: number,                  // a click on a thumbnail's name selects it a moment later, unless a second makes it a double click (rename)
    keybinds_open: boolean,
    mouse: Point,                             // the last place of the mouse on the page: a grab starts from it
    last_press: { time: number, id: ElementId | null, at: Point },   // for a double click: the canvas is drawn anew between the two
    last_swatch: { time: number, index: number },                    // for a double click on a swatch: the palette is drawn anew between the two
    last_key: { combo: string, command: string | null } | null,   // shown in the status bar
    toasts: Toast[],                          // the notifs on screen: each leaves after 3s
    next_toast: number,
}

export function new_gui_state(theme: "dark" | "light"): GuiState {
    return {
        theme,
        drag: null,
        grab: null,
        box_select_next: false,
        shift: false,
        typing: null,
        dialog: null,
        pane: null,
        last_snap_click: 0,
        keybinds_open: false,
        mouse: { x: 0, y: 0 },
        last_press: { time: 0, id: null, at: { x: 0, y: 0 } },
        last_swatch: { time: 0, index: -1 },
        last_key: null,
        toasts: [],
        next_toast: 1,
    }
}

export function new_drag(kind: Drag["kind"], at: Point): Drag {
    return {
        kind, start: at, now: at, moved: false, sent: false,
        ids: [], click_id: null, id: null, handle: "", mode: "set", square: false, swing: false, points: [],
    }
}

// the molten-key context the page is in: what the next key is looked up in. <one_line>: exactly one line is
// selected with the move tool (gesture.ts selected_line): the canvas with a line's own keys (label, file, open)
export function context_of(gui: GuiState, one_line: boolean): string {
    if (gui.dialog !== null) return "dialog"
    else if (gui.pane !== null && !gui.pane.sent) return "pane"
    else if (gui.typing !== null) return "text-edit"
    else if (gui.grab !== null) return "grab"
    else if (one_line) return "line"
    else return "canvas"
}

// created: 2026-12-09, last_edited: 2026-12-10, author: claude
//// Gui Implementation //// (spec: specs/gui.ts)
// The page's verbs: one mut per event the page can fire, and the reads the server makes right
// after. An event calls at most one step of Diagram, then "answers": the Vsj is brought up to the
// modules, its diff is taken, stashed and settled. What a person can run into is told with
// Vsj.notify; an err is always a bug in the page or here. Writing a file and listing the directory
// are the outside world: sent to external.ts, answered to the receivers saved and diagrams_listed.
// So are writing a picture (export: sent as export_picture, answered to exported) and opening the
// file a line points at (open_pointed_file: sent as open_file, answered to pointed_file_opened);
// what those two send can be read without sending it (export_path, pointed_file).
// +6 (weston: "I want to be able to associate a file to a snapshot as well (similar to the files on
// lines rn)"): set_snapshot_file, and open_snapshot_file: a second sender of open_file, answered by
// pointed_file_opened as a line's file is (what it sends: snapshot_file).
// +7 (weston: "also make shift-d duplicate like the prototype"): duplicate_selection, the end of the
// page's grab of ghost copies (S-d).
// Its own state: the stashed diff, the diagrams' directory, and the tool and the color in hand
// (never undone).
import { type YldResult, type MutResult, type JsonPatch, OK, ok, err, isErr, val, isObj, isStr, isNum, isCount, file_name } from "./_util.ts"
import { _module as Vsj } from "./_vsj.ts"
import { _module as Diagram } from "./_diagram.ts"
import { fs_write, fs_list, export_picture, open_file } from "../external.ts"
import type { Vsj as VsjType, DiagramFileInfo, Tool } from "./_vsj.ts"
import type { Point } from "./_bezier.ts"
import type { Hex, ElementId, LinePoint, Stroke, Line } from "./_shapes.ts"
import type { SnapshotId, PropName, PropValue } from "./_doc.ts"
import type { SelectMode } from "./_selection.ts"
import type { Path, Sha256 } from "./_diagram.ts"

// -- state -- //
// the diff produced by the most recent event (state.working vs state.base before it settled)
var pending_diff: JsonPatch = [];
// where diagrams are listed and saved: given by startup
var dir: Path = "";
// in hand: never undone
var tool: Tool = "move";
var color: Hex = "#000000";   // the color new elements are drawn in: one of the palette's when it was taken. An undo or redo that changes the palette leaves it as it is (it is never undone): it can then be a color no swatch has, until another is taken

// -- helpers -- //
// pure: whether <x> is a Tool
function is_tool(x: unknown): x is Tool {
    return x === "move" || x === "box" || x === "text" || x === "line" || x === "brush"
}

// reads state: an err when the vsj does not allow the event <name>
function check_event(name: string): MutResult {
    const allowed = Vsj.is_event_allowed({ event_name: name })
    if (isErr(allowed)) return allowed
    if (!val(allowed)) return err(`event not allowed: ${name}`)
    return OK
}

// changes state: brings the Vsj up to the modules: the six Vsj.show_*, in the order of "it answers"
function show_all(): MutResult {
    // the file
    const path = Diagram.file_path(null)
    if (isErr(path)) return path
    const dirty = Diagram.is_dirty(null)
    if (isErr(dirty)) return dirty
    const file = Vsj.show_file({ path: val(path), dirty: val(dirty) })
    if (isErr(file)) return file

    // the history
    const can_undo = Diagram.can_undo(null)
    if (isErr(can_undo)) return can_undo
    const can_redo = Diagram.can_redo(null)
    if (isErr(can_redo)) return can_redo
    const undo_label = Diagram.undo_label(null)
    if (isErr(undo_label)) return undo_label
    const redo_label = Diagram.redo_label(null)
    if (isErr(redo_label)) return redo_label
    const history = Vsj.show_history({ can_undo: val(can_undo), can_redo: val(can_redo), undo_label: val(undo_label), redo_label: val(redo_label) })
    if (isErr(history)) return history

    // the snapshots, each with its thumbnail
    const row = Diagram.snapshots(null)
    if (isErr(row)) return row
    const current = Diagram.current_snapshot(null)
    if (isErr(current)) return current
    const order: SnapshotId[] = []
    const names: Record<string, string> = {}
    const svgs: Record<string, string> = {}
    const files: Record<string, string> = {}
    for (const snap of val(row)) {
        const svg = Diagram.snapshot_svg({ id: snap.id })
        if (isErr(svg)) return svg
        order.push(snap.id)
        names[snap.id] = snap.name
        svgs[snap.id] = val(svg)
        if (snap.file !== null) files[snap.id] = snap.file
    }
    const snapshots = Vsj.show_snapshots({ order, current: val(current), names, svgs, files })
    if (isErr(snapshots)) return snapshots

    // the palette and the color in hand
    const colors = Diagram.palette(null)
    if (isErr(colors)) return colors
    const palette = Vsj.show_palette({ colors: val(colors), current: color })
    if (isErr(palette)) return palette

    // the tool in hand
    const tools = Vsj.show_tool({ tool })
    if (isErr(tools)) return tools

    // the canvas: the current snapshot's elements and the selection
    const page = Diagram.page(null)
    if (isErr(page)) return page
    const elements = Diagram.elements(null)
    if (isErr(elements)) return elements
    const selected = Diagram.selected(null)
    if (isErr(selected)) return selected
    return Vsj.show_canvas({ w: val(page).w, h: val(page).h, elements: val(elements), selected: val(selected) })
}

// changes state: the end of every event ("it answers"): show_all, then the diff is stashed and settled
function answer(): MutResult {
    const shown = show_all()
    if (isErr(shown)) return shown
    const diff = Vsj.get_diff(null)
    if (isErr(diff)) return diff
    pending_diff = val(diff)
    return Vsj.settle_diff(null)
}

// changes state: a notif, then it answers
function notify_and_answer(text: string, kind: "info" | "done" | "danger"): MutResult {
    const told = Vsj.notify({ text, kind })
    if (isErr(told)) return told
    return answer()
}

// pure: whether <name> can be a diagram's file name: 1 to 100 of letters, digits, space, . _ - and no dot first
function is_file_name(name: string): boolean {
    if (!/^[A-Za-z0-9 ._-]{1,100}$/.test(name)) return false
    if (name.startsWith(".")) return false
    return true
}

// pure: whether <x> is a picture format of export
function is_format(x: unknown): x is "svg" | "png" {
    return x === "svg" || x === "png"
}

// reads state: where export(<format>) writes: "<dir>/exports/<diagram>.<snapshot>.<format>"
function export_path_of(format: "svg" | "png"): YldResult<Path> {
    const path = Diagram.file_path(null)
    if (isErr(path)) return path
    let diagram = "untitled"
    const at = val(path)
    if (at !== null) diagram = file_name(at)
    const row = Diagram.snapshots(null)
    if (isErr(row)) return row
    const current = Diagram.current_snapshot(null)
    if (isErr(current)) return current
    let snapshot = ""
    for (const snap of val(row)) {
        if (snap.id === val(current)) snapshot = snap.name
    }
    // what a file name cannot have (save_as) is written as "_"
    snapshot = snapshot.replace(/[^A-Za-z0-9 ._-]/g, "_")
    return ok(`${dir}/exports/${diagram}.${snapshot}.${format}`)
}

// reads state: the line <id> of the current snapshot. <proto> is the proto asking, for the err
function line_of(proto: string, id: unknown): YldResult<Line> {
    const not_a_line = err(`${proto}: ${JSON.stringify(id)} is not a line of the current snapshot`)
    if (!isCount(id)) return not_a_line
    const has = Diagram.has_element({ id })
    if (isErr(has)) return has
    if (!val(has)) return not_a_line
    const type = Diagram.type_of({ id })
    if (isErr(type)) return type
    if (val(type) !== "line") return not_a_line
    const elements = Diagram.elements(null)
    if (isErr(elements)) return elements
    for (const el of val(elements)) {
        if (el.id === id && el.type === "line") return ok(el)
    }
    return not_a_line
}

// reads state: the directory a pointed-at path that is not absolute is taken from: that of the
// diagram's file (its path up to the last "/"; "." when it has none); the diagrams' directory for a
// diagram never saved
function pointed_base(): YldResult<Path> {
    const path = Diagram.file_path(null)
    if (isErr(path)) return path
    let base = dir
    const at = val(path)
    if (at !== null) {
        const slash = at.lastIndexOf("/")
        base = "."
        if (slash !== -1) base = at.slice(0, slash)
    }
    return ok(base)
}

// reads state: what open_pointed_file(<id>) sends; null when the line points at no file
function pointed_file_of(proto: string, id: unknown): YldResult<{ file: string, base: Path } | null> {
    const line = line_of(proto, id)
    if (isErr(line)) return line
    const file = val(line).file
    if (file === null) return ok(null)
    const base = pointed_base()
    if (isErr(base)) return base
    return ok({ file, base: val(base) })
}

// reads state: what open_snapshot_file(<id>) sends; null when the snapshot points at no file.
// <proto> is the proto asking, for the err
function snapshot_file_of(proto: string, id: unknown): YldResult<{ file: string, base: Path } | null> {
    const has = Diagram.has_snapshot({ id: id as SnapshotId })
    if (isErr(has)) return has
    if (!val(has)) return err(`${proto}: no snapshot ${JSON.stringify(id)}`)
    const row = Diagram.snapshots(null)
    if (isErr(row)) return row
    let file: string | null = null
    for (const snap of val(row)) {
        if (snap.id === id) file = snap.file
    }
    if (file === null) return ok(null)
    const base = pointed_base()
    if (isErr(base)) return base
    return ok({ file, base: val(base) })
}

// -- interface -- //
interface _interface {
    get_pending_diff(args: null): YldResult<JsonPatch>;
    get_full_vsj(args: null): YldResult<VsjType>;
    page_load(args: null): MutResult;
    startup(args: { dir: Path }): MutResult;
    take_tool(args: { tool: Tool }): MutResult;
    pick_color(args: { index: number }): MutResult;
    select(args: { ids: ElementId[], mode: SelectMode }): MutResult;
    select_touching(args: { x: number, y: number, w: number, h: number, mode: SelectMode }): MutResult;
    select_all(args: null): MutResult;
    add_box(args: { x: number, y: number, w: number, h: number }): MutResult;
    add_line(args: { p0: Point, p3: Point }): MutResult;
    add_brush(args: { points: Stroke }): MutResult;
    add_text(args: { x: number, y: number, text: string }): MutResult;
    move_selection(args: { dx: number, dy: number }): MutResult;
    resize_box(args: { id: ElementId, x: number, y: number, w: number, h: number }): MutResult;
    set_line_point(args: { id: ElementId, point: LinePoint, x: number, y: number }): MutResult;
    set_text(args: { id: ElementId, text: string }): MutResult;
    delete_selection(args: null): MutResult;
    new_snapshot(args: null): MutResult;
    select_snapshot(args: { id: SnapshotId }): MutResult;
    undo(args: null): MutResult;
    redo(args: null): MutResult;
    new_diagram(args: null): MutResult;
    load_diagram(args: { diagram_fixture: Path, hash: Sha256 }): MutResult;
    list_diagrams(args: null): MutResult;
    diagrams_listed(args: { files: DiagramFileInfo[], error: string | null }): MutResult;
    save(args: null): MutResult;
    save_as(args: { name: string }): MutResult;
    saved(args: { path: Path, error: string | null }): MutResult;
    swing_line(args: { id: ElementId, end: "p0" | "p3", x: number, y: number }): MutResult;
    straighten_line(args: { id: ElementId }): MutResult;
    export(args: { format: "svg" | "png", paper: Hex }): MutResult;
    export_path(args: { format: "svg" | "png" }): YldResult<Path>;
    exported(args: { path: Path, error: string | null }): MutResult;
    set_label(args: { id: ElementId, text: string }): MutResult;
    set_file(args: { id: ElementId, path: string }): MutResult;
    open_pointed_file(args: { id: ElementId }): MutResult;
    pointed_file(args: { id: ElementId }): YldResult<{ file: string, base: Path } | null>;
    pointed_file_opened(args: { path: Path, error: string | null }): MutResult;
    add_color(args: { hex: Hex }): MutResult;
    change_color(args: { index: number, hex: Hex }): MutResult;
    remove_color(args: { index: number }): MutResult;
    set_prop(args: { prop: PropName, value: PropValue }): MutResult;
    toggle_kickback(args: null): MutResult;
    move_label(args: { id: ElementId, x: number, y: number }): MutResult;
    rename_snapshot(args: { id: SnapshotId, name: string }): MutResult;
    delete_snapshot(args: { id: SnapshotId }): MutResult;
    set_snapshot_file(args: { id: SnapshotId, path: string }): MutResult;
    open_snapshot_file(args: { id: SnapshotId }): MutResult;
    snapshot_file(args: { id: SnapshotId }): YldResult<{ file: string, base: Path } | null>;
    duplicate_selection(args: { dx: number, dy: number }): MutResult;
    scale_selection(args: { x: number, y: number, sx: number, sy: number }): MutResult;
}

export const _muts = [
    "page_load", "startup", "take_tool", "pick_color", "select", "select_touching", "select_all",
    "add_box", "add_line", "add_brush", "add_text", "move_selection", "resize_box", "set_line_point", "set_text", "delete_selection",
    "new_snapshot", "select_snapshot", "undo", "redo",
    "new_diagram", "load_diagram", "list_diagrams", "diagrams_listed", "save", "save_as", "saved",
    "swing_line", "straighten_line", "export", "exported", "set_label", "set_file", "open_pointed_file", "pointed_file_opened",
    "add_color", "change_color", "remove_color",
    "set_prop", "toggle_kickback", "move_label", "rename_snapshot", "delete_snapshot",
    "set_snapshot_file", "open_snapshot_file", "duplicate_selection", "scale_selection",
];

export const _module: _interface = {

    /** standard **/
    // every surface in the driver pattern has these

    get_pending_diff(args: null): YldResult<JsonPatch> {
        return ok(pending_diff)
    },
    /* .returns: state.pending_diff */

    get_full_vsj(args: null): YldResult<VsjType> {
        return Vsj.get_full_vsj(null)
    },
    /* .returns: Vsj.get_full_vsj() */

    page_load(args: null): MutResult {
        const shown = show_all()
        if (isErr(shown)) return shown
        return Vsj.settle_diff(null)
    },
    /* .endpoint */
    /* .effect: brings the Vsj up to the modules (the six Vsj.show_* of "it answers", in that order) and settles without stashing a diff (the page gets get_full_vsj) */
    /* .details: a reload of the page loses nothing: the diagram, its history and the selection are here */

    startup(args: { dir: Path }): MutResult {
        if (!isObj(args) || !isStr(args.dir) || args.dir === "") return err("startup: dir must be a non-empty string")
        const started = Diagram.new_diagram(null)
        if (isErr(started)) return started
        dir = args.dir
        return OK
    },
    /* .effect: state.dir becomes <dir>; a new diagram is started (Diagram.new_diagram) */
    /* .details: the boot event: the web server fires it once when it starts listening */

    /** tool and color: never undone **/

    take_tool(args: { tool: Tool }): MutResult {
        const allowed = check_event("take_tool")
        if (isErr(allowed)) return allowed
        if (!isObj(args) || !is_tool(args.tool)) return err(`take_tool: not a Tool: ${JSON.stringify(args?.tool)}`)
        tool = args.tool
        const none = Diagram.select({ ids: [], mode: "set" })
        if (isErr(none)) return none
        return answer()
    },
    /* .endpoint */
    /* .effect: state.tool becomes <tool> and nothing is selected (deselecting is one undo step when something was; the tool does not come back with it); it answers */
    /* .errors: if the vsj does not allow the event; <tool> is not a Tool */

    pick_color(args: { index: number }): MutResult {
        const allowed = check_event("pick_color")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("pick_color: args must be { index }")
        const colors = Diagram.palette(null)
        if (isErr(colors)) return colors
        if (!isCount(args.index) || args.index >= val(colors).length) return err(`pick_color: no color at ${JSON.stringify(args.index)}`)
        color = val(colors)[args.index]
        return answer()
    },
    /* .endpoint */
    /* .effect: state.color becomes the palette's color at <index>; it answers */
    /* .errors: if the vsj does not allow the event; no color at <index> */

    /** selecting: one undo step when the selection changes, none when it does not **/

    select(args: { ids: ElementId[], mode: SelectMode }): MutResult {
        const allowed = check_event("select")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("select: args must be { ids, mode }")
        const selected = Diagram.select({ ids: args.ids, mode: args.mode })
        if (isErr(selected)) return selected
        return answer()
    },
    /* .endpoint */
    /* .effect: changes the selection by <mode> (Diagram.select); it answers */
    /* .details: a click on an element is set [id]; a shift click toggle [id]; a click on the empty page set [] */
    /* .errors: if the vsj does not allow the event; one of <ids> is not in the current snapshot */

    select_touching(args: { x: number, y: number, w: number, h: number, mode: SelectMode }): MutResult {
        const allowed = check_event("select_touching")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("select_touching: args must be { x, y, w, h, mode }")
        if (args.mode === "toggle") return err("select_touching: mode is toggle (a marquee sets, adds or subtracts)")
        const ids = Diagram.ids_touching({ rect: { x: args.x, y: args.y, w: args.w, h: args.h } })
        if (isErr(ids)) return ids
        const selected = Diagram.select({ ids: val(ids), mode: args.mode })
        if (isErr(selected)) return selected
        return answer()
    },
    /* .endpoint */
    /* .effect: changes the selection by <mode> with the elements a marquee of that rect selects (Diagram.ids_touching); it answers */
    /* .details: the end of a marquee drag; the marquee itself is the page's */
    /* .errors: if the vsj does not allow the event; <mode> is toggle */

    select_all(args: null): MutResult {
        const allowed = check_event("select_all")
        if (isErr(allowed)) return allowed
        const elements = Diagram.elements(null)
        if (isErr(elements)) return elements
        const ids: ElementId[] = []
        for (const el of val(elements)) ids.push(el.id)
        const selected = Diagram.select({ ids, mode: "set" })
        if (isErr(selected)) return selected
        return answer()
    },
    /* .endpoint */
    /* .effect: every element of the current snapshot is selected; it answers */
    /* .errors: if the vsj does not allow the event */

    /** drawing and changing: each is one undo step **/

    add_box(args: { x: number, y: number, w: number, h: number }): MutResult {
        const allowed = check_event("add_box")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("add_box: args must be { x, y, w, h }")
        const added = Diagram.add_box({ rect: { x: args.x, y: args.y, w: args.w, h: args.h }, color })
        if (isErr(added)) return added
        tool = "move"
        return answer()
    },
    /* .endpoint */
    /* .effect: adds a box in state.color; it alone is selected and state.tool becomes "move"; it answers */
    /* .details: the end of a drag with the box tool; a press without a drag sends nothing (the backend would take a box of no size). weston's brainstorm: "after drawing a box or line it stays selected (tool switches to move)" */
    /* .errors: if the vsj does not allow the event; what Diagram.add_box refuses */

    add_line(args: { p0: Point, p3: Point }): MutResult {
        const allowed = check_event("add_line")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("add_line: args must be { p0, p3 }")
        const added = Diagram.add_line({ p0: args.p0, p3: args.p3, color })
        if (isErr(added)) return added
        tool = "move"
        return answer()
    },
    /* .endpoint */
    /* .effect: adds a straight line from <p0> to <p3> in state.color; it alone is selected and state.tool becomes "move"; it answers */
    /* .details: the end of a drag with the line tool; a press without a drag sends nothing (the backend would take a line of no length) */
    /* .errors: if the vsj does not allow the event */

    add_brush(args: { points: Stroke }): MutResult {
        const allowed = check_event("add_brush")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("add_brush: args must be { points }")
        const added = Diagram.add_brush({ points: args.points, color })
        if (isErr(added)) return added
        return answer()
    },
    /* .endpoint */
    /* .effect: adds a brush stroke in state.color; state.tool stays as it is (the brush) and nothing is selected; it answers */
    /* .details: the end of a stroke: the page collects the points */
    /* .errors: if the vsj does not allow the event; <points> is empty */

    add_text(args: { x: number, y: number, text: string }): MutResult {
        const allowed = check_event("add_text")
        if (isErr(allowed)) return allowed
        if (!isObj(args) || !isStr(args.text)) return err("add_text: text must be a string")
        if (!isNum(args.x) || !isNum(args.y)) return err("add_text: x and y must be numbers")
        // nothing typed: nothing is added
        if (args.text.trim() === "") return answer()
        const added = Diagram.add_text({ at: { x: args.x, y: args.y }, text: args.text, color })
        if (isErr(added)) return added
        return answer()
    },
    /* .endpoint */
    /* .effect: adds a text with its top left at <x>, <y> in state.color, and it alone is selected; an empty or all-whitespace <text> adds nothing. It answers */
    /* .details: what was typed at a click with the text tool, sent when the typing ends: a text element exists only once it has text */
    /* .errors: if the vsj does not allow the event */

    move_selection(args: { dx: number, dy: number }): MutResult {
        const allowed = check_event("move_selection")
        if (isErr(allowed)) return allowed
        if (!isObj(args) || !isNum(args.dx) || !isNum(args.dy)) return err("move_selection: dx and dy must be numbers")
        const selected = Diagram.selected(null)
        if (isErr(selected)) return selected
        if (val(selected).length === 0) return answer()
        if (args.dx === 0 && args.dy === 0) return answer()
        const moved = Diagram.move({ ids: val(selected), dx: args.dx, dy: args.dy })
        if (isErr(moved)) return moved
        return answer()
    },
    /* .endpoint */
    /* .effect: shifts the selected elements by <dx>, <dy>; with nothing selected, or both 0, nothing changes. It answers */
    /* .details: the end of a drag of the selection, or of a grab (g) confirmed; a grab cancelled sends nothing */
    /* .details: the key hint (09-Dec weston: "it is not currently clear that g is to move"; the keys are shown "so I don't forget"). The status bar has one place for the keys of what is going on, and it is the first thing in it: right after the key context chip, on the left, in the text color at 13px, in a bar 32px high (it was the last thing on the right, 11px in a bar of 26px: easy to miss). Each key is a key badge (the key as the page's badges show it, so a rebound key shows) followed by a plain verb, with " · " between. With the move tool, something selected and nothing else going on (no grab, no typing, no dialog, no box-select armed): "g move · x delete". Exactly one text selected: then "TAB edit text". Exactly one line selected (the key context line): then "TAB edit label · f set file · o open file (only when it points at one) · S-s straighten · Shift swing: drag an end". With Shift held on that line the Shift badge is lit (the class "on") and the hint is "Shift swing: drag an end · S-s straighten". Nothing selected: no hint. A grab, typing and an armed box-select show their own keys in this same place, as they did. When the bar is too narrow the hint is the last to give way: what is right of it (tool, count, last key) is cut first */
    /* .details: the hint names the duplicate too: with the move tool, something selected and nothing else going on it begins "g move · S-d duplicate · x delete" (each key as the page's badges show it) */
    /* .errors: if the vsj does not allow the event */

    resize_box(args: { id: ElementId, x: number, y: number, w: number, h: number }): MutResult {
        const allowed = check_event("resize_box")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("resize_box: args must be { id, x, y, w, h }")
        const resized = Diagram.resize_box({ id: args.id, rect: { x: args.x, y: args.y, w: args.w, h: args.h } })
        if (isErr(resized)) return resized
        return answer()
    },
    /* .endpoint */
    /* .effect: the box <id> gets that rect; it answers */
    /* .details: the end of a drag of one of its corner handles */
    /* .errors: if the vsj does not allow the event; what Diagram.resize_box refuses */

    set_line_point(args: { id: ElementId, point: LinePoint, x: number, y: number }): MutResult {
        const allowed = check_event("set_line_point")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("set_line_point: args must be { id, point, x, y }")
        const bent = Diagram.set_line_point({ id: args.id, point: args.point, to: { x: args.x, y: args.y } })
        if (isErr(bent)) return bent
        return answer()
    },
    /* .endpoint */
    /* .effect: <point> of the line <id> is put at <x>, <y> (an end takes its control point along); it answers */
    /* .details: the end of a drag of one of its four handles */
    /* .errors: if the vsj does not allow the event; what Diagram.set_line_point refuses */

    set_text(args: { id: ElementId, text: string }): MutResult {
        const allowed = check_event("set_text")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("set_text: args must be { id, text }")
        const set = Diagram.set_text({ id: args.id, text: args.text })
        if (isErr(set)) return set
        return answer()
    },
    /* .endpoint */
    /* .effect: the text <id> gets <text>; an empty one removes it, and it is no longer selected. It answers */
    /* .errors: if the vsj does not allow the event; what Diagram.set_text refuses */

    delete_selection(args: null): MutResult {
        const allowed = check_event("delete_selection")
        if (isErr(allowed)) return allowed
        const selected = Diagram.selected(null)
        if (isErr(selected)) return selected
        if (val(selected).length === 0) return answer()
        const removed = Diagram.remove({ ids: val(selected) })
        if (isErr(removed)) return removed
        return answer()
    },
    /* .endpoint */
    /* .effect: removes the selected elements and nothing is selected; with nothing selected nothing changes. It answers */
    /* .errors: if the vsj does not allow the event */

    /** snapshots **/

    new_snapshot(args: null): MutResult {
        const allowed = check_event("new_snapshot")
        if (isErr(allowed)) return allowed
        const made = Diagram.new_snapshot(null)
        if (isErr(made)) return made
        return answer()
    },
    /* .endpoint */
    /* .effect: a copy of the current snapshot becomes a new one, last in the row and current (one undo step); nothing is selected; it answers */
    /* .errors: if the vsj does not allow the event */

    select_snapshot(args: { id: SnapshotId }): MutResult {
        const allowed = check_event("select_snapshot")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("select_snapshot: args must be { id }")
        const shown = Diagram.select_snapshot({ id: args.id })
        if (isErr(shown)) return shown
        return answer()
    },
    /* .endpoint */
    /* .effect: <id> is the one shown and edited and nothing is selected (Diagram.select_snapshot: one undo step, none when <id> is already shown); it answers */
    /* .errors: if the vsj does not allow the event; no snapshot <id> */

    /** history **/

    undo(args: null): MutResult {
        const allowed = check_event("undo")
        if (isErr(allowed)) return allowed
        const can = Diagram.can_undo(null)
        if (isErr(can)) return can
        if (!val(can)) return notify_and_answer("nothing to undo", "info")
        const undone = Diagram.undo(null)
        if (isErr(undone)) return undone
        return answer()
    },
    /* .endpoint */
    /* .effect: takes back the last step (Diagram.undo): the document, the snapshot shown and the selection are as before it. With nothing to undo: only a notif ("nothing to undo"). It answers */
    /* .errors: if the vsj does not allow the event */

    redo(args: null): MutResult {
        const allowed = check_event("redo")
        if (isErr(allowed)) return allowed
        const can = Diagram.can_redo(null)
        if (isErr(can)) return can
        if (!val(can)) return notify_and_answer("nothing to redo", "info")
        const redone = Diagram.redo(null)
        if (isErr(redone)) return redone
        return answer()
    },
    /* .endpoint */
    /* .effect: makes the last undone step again (Diagram.redo): the document, the snapshot shown and the selection are as after it. With nothing to redo: only a notif ("nothing to redo"). It answers */
    /* .errors: if the vsj does not allow the event */

    /** files **/

    new_diagram(args: null): MutResult {
        const allowed = check_event("new_diagram")
        if (isErr(allowed)) return allowed
        const started = Diagram.new_diagram(null)
        if (isErr(started)) return started
        const colors = Diagram.palette(null)
        if (isErr(colors)) return colors
        tool = "move"
        color = val(colors)[0]
        return answer()
    },
    /* .endpoint */
    /* .effect: starts a new diagram (Diagram.new_diagram); nothing is selected, the move tool and the palette's first color are in hand; it answers */
    /* .details: the page asks before it sends this over unsaved work (file.dirty) */
    /* .errors: if the vsj does not allow the event */

    load_diagram(args: { diagram_fixture: Path, hash: Sha256 }): MutResult {
        const allowed = check_event("load_diagram")
        if (isErr(allowed)) return allowed
        if (!isObj(args) || !isStr(args.diagram_fixture)) return err("load_diagram: diagram_fixture must be a string")
        // a file that is not a diagram is no bug: a notif, and nothing else changes
        const problem = Diagram.fixture_problem({ diagram_fixture: args.diagram_fixture, hash: args.hash })
        if (isErr(problem)) return problem
        if (val(problem) !== null) {
            return notify_and_answer(`cannot open ${file_name(args.diagram_fixture)}: ${val(problem)}`, "danger")
        }
        const loaded = Diagram.load_diagram({ diagram_fixture: args.diagram_fixture, hash: args.hash })
        if (isErr(loaded)) return loaded
        // the color in hand is kept when the palette has it, else the palette's first
        const colors = Diagram.palette(null)
        if (isErr(colors)) return colors
        tool = "move"
        if (!val(colors).includes(color)) color = val(colors)[0]
        return answer()
    },
    /* .endpoint */
    /* .effect: opens the diagram in the file <diagram_fixture> (Diagram.load_diagram); nothing is selected, the move tool is in hand, and the color in hand is kept when the palette has it, else the palette's first. A file that is not a diagram (Diagram.fixture_problem) changes nothing but the notif ("cannot open <name>: <why>", <name> the last part of <diagram_fixture> without ".json", <why> what fixture_problem gave). It answers */
    /* .details: the page sends only the name it picked from diagrams.files; the web server makes <diagram_fixture> (state.dir and the name) and <hash> (the sha256 of what the file holds at that moment), so the session log has a short line that replays against that same file */
    /* .errors: if the vsj does not allow the event; what Diagram.fixture_problem refuses (the wrong fixture: no such file, the hash of another content, not JSON) */

    list_diagrams(args: null): MutResult {
        const allowed = check_event("list_diagrams")
        if (isErr(allowed)) return allowed
        fs_list({ dir })
        return OK
    },
    /* .endpoint */
    /* .sends fs_list */
    /* .effect: sends { dir: state.dir } to external.ts, which answers diagrams_listed with the "*.json" files of that directory, newest first. Changes no state */
    /* .errors: if the vsj does not allow the event */

    diagrams_listed(args: { files: DiagramFileInfo[], error: string | null }): MutResult {
        if (!isObj(args)) return err("diagrams_listed: args must be { files, error }")
        if (args.error !== null && args.error !== undefined) {
            if (!isStr(args.error)) return err("diagrams_listed: error must be a string or null")
            return notify_and_answer(args.error, "danger")
        }
        const shown = Vsj.show_diagrams({ dir, files: args.files })
        if (isErr(shown)) return shown
        return answer()
    },
    /* .receives fs_list */
    /* .effect: with <error> null (it worked) the vsj's diagrams become state.dir and <files> as given (external.ts gives them newest first); otherwise only a notif of <error>. It answers */

    save(args: null): MutResult {
        const allowed = check_event("save")
        if (isErr(allowed)) return allowed
        const path = Diagram.file_path(null)
        if (isErr(path)) return path
        const to = val(path)
        if (to === null) return notify_and_answer("no file yet: save as", "info")
        const content = Diagram.file_text(null)
        if (isErr(content)) return content
        fs_write({ path: to, content: val(content) })
        return OK
    },
    /* .endpoint */
    /* .sends fs_write */
    /* .effect: sends { path: the diagram's path, content: Diagram.file_text() } to external.ts, which writes the file and answers saved. A diagram with no path (never saved): nothing is sent, only a notif ("no file yet: save as"), and it answers */
    /* .errors: if the vsj does not allow the event */

    save_as(args: { name: string }): MutResult {
        const allowed = check_event("save_as")
        if (isErr(allowed)) return allowed
        if (!isObj(args) || !isStr(args.name)) return err("save_as: name must be a string")
        if (!is_file_name(args.name)) return notify_and_answer(`not a file name: ${args.name}`, "danger")
        const content = Diagram.file_text(null)
        if (isErr(content)) return content
        fs_write({ path: `${dir}/${args.name}.json`, content: val(content) })
        return OK
    },
    /* .endpoint */
    /* .sends fs_write */
    /* .effect: sends { path: "<state.dir>/<name>.json", content: Diagram.file_text() } to external.ts, which writes the file and answers saved. A file of that name that is already there is overwritten, as v1 did. A <name> that is not 1 to 100 of letters, digits, space, . _ - or starts with a dot: nothing is sent, only a notif ("not a file name: <name>"), and it answers */
    /* .errors: if the vsj does not allow the event */

    saved(args: { path: Path, error: string | null }): MutResult {
        if (!isObj(args) || !isStr(args.path)) return err("saved: path must be a string")
        if (args.error !== null && args.error !== undefined) {
            if (!isStr(args.error)) return err("saved: error must be a string or null")
            return notify_and_answer(args.error, "danger")
        }
        const marked = Diagram.mark_saved({ path: args.path })
        if (isErr(marked)) return marked
        return notify_and_answer(`saved ${args.path}`, "done")
    },
    /* .receives fs_write */
    /* .effect: with <error> null (it worked) the diagram's path is <path> and it is not dirty (Diagram.mark_saved), with a notif "saved <path>"; otherwise only a notif of <error>. It answers */
    /* .details: the present counts as saved: nothing can come between a save and its answer (external.ts writes at once and calls back inside the send) */

    /** a whole line dragged by one end; a line made straight; export; a line's label and the file it points at; the palette changed **/

    swing_line(args: { id: ElementId, end: "p0" | "p3", x: number, y: number }): MutResult {
        const allowed = check_event("swing_line")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("swing_line: args must be { id, end, x, y }")
        const swung = Diagram.swing_line({ id: args.id, end: args.end, to: { x: args.x, y: args.y } })
        if (isErr(swung)) return swung
        return answer()
    },
    /* .endpoint */
    /* .effect: <end> of the line <id> is put at <x>, <y> and the whole line stretches and swings with it about its other end, which stays (Diagram.swing_line: one undo step, "swing line"). The end is on the box it is let go on, as with set_line_point. It answers */
    /* .details: 09-Dec weston. The end of a drag of an end's handle with Shift held. The page: while exactly one line is selected and Shift is down, the two control point handles and their guide lines are not drawn (only the ends can be taken); a drag of an end's handle then shows Shapes.swung of the line as it was when the drag began, with the box the end would land on outlined and its handle filled as for any end, and lets go into this event with the place rounded to one decimal. Shift is read as the drag goes, as it is for a square box: let go of before the mouse button, the drag is a plain drag of that end again and ends in set_line_point. Shift down and the drag are the page's guiState; nothing of them comes here but this event. What else Shift does is as it was (a click on an element adds it to the selection or takes it out, a marquee adds, a box is drawn square, a click on a label that points at a file opens it): none of those is a drag of a handle */
    /* .details: so that it is not forgotten, the key hint in the status bar names it while exactly one line is selected: a key badge "Shift" and "swing: drag an end", lit while Shift is down (move_selection has the whole hint: where it is and what else it names) */
    /* .errors: if the vsj does not allow the event; what Diagram.swing_line refuses */

    straighten_line(args: { id: ElementId }): MutResult {
        const allowed = check_event("straighten_line")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("straighten_line: args must be { id }")
        const straightened = Diagram.straighten_line({ id: args.id })
        if (isErr(straightened)) return straightened
        return answer()
    },
    /* .endpoint */
    /* .effect: the line <id> becomes the straight line between its two ends (Diagram.straighten_line: one undo step, "straighten line"; none when it is straight already). Its ends stay where they are, on their boxes or free, and its label and file are as they were. It answers */
    /* .details: 09-Dec weston. S-s (Shift+S) with exactly one line selected, the key context line; the command straighten-line. No event there was can carry it: set_line_point moves one point, so two of them would be two undo steps. S-s is free: C-s and C-S-s (save, save as) are other chords, S-n is the new snapshot, and nothing else has Shift and s. The key hint names it (move_selection) */
    /* .errors: if the vsj does not allow the event; what Diagram.straighten_line refuses */

    export(args: { format: "svg" | "png", paper: Hex }): MutResult {
        const allowed = check_event("export")
        if (isErr(allowed)) return allowed
        if (!isObj(args) || !is_format(args.format)) return err(`export: format must be svg or png: ${JSON.stringify(args?.format)}`)
        const path = export_path_of(args.format)
        if (isErr(path)) return path
        const current = Diagram.current_snapshot(null)
        if (isErr(current)) return current
        const svg = Diagram.export_svg({ snapshot: val(current), paper: args.paper })
        if (isErr(svg)) return svg
        const page = Diagram.page(null)
        if (isErr(page)) return page
        export_picture({ path: val(path), svg: val(svg), format: args.format, w: val(page).w, h: val(page).h })
        return OK
    },
    /* .endpoint */
    /* .sends export_picture */
    /* .effect: sends { path: export_path(<format>), svg: Diagram.export_svg of the snapshot shown on <paper>, format: <format>, w, h: Diagram.page } to external.ts, which writes the picture and answers exported. A picture of that name that is already there is overwritten. Changes no state */
    /* .details: what is exported is the whole page of the snapshot shown, as the canvas shows it without what the application lays over it (Diagram.export_svg). <paper> is the paper the page shows, from its theme file (--page; the edges of lines, boxes and text are in it too), so the one place that says what color the paper is stays the theme file, and a white element shows in the picture as it does on screen. svg: external.ts writes <svg> with the data of the font put into its <style> (DM Sans, regular and bold), so the file draws the same anywhere. png: it rasters that same svg with headless chrome, <w> x <h> pixels, and writes that. The page has a button for each beside Save, and C-e (png), C-S-e (svg) */
    /* .errors: if the vsj does not allow the event; <format> is neither "svg" nor "png"; <paper> is not a Hex */

    export_path(args: { format: "svg" | "png" }): YldResult<Path> {
        if (!isObj(args) || !is_format(args.format)) return err(`export_path: format must be svg or png: ${JSON.stringify(args?.format)}`)
        return export_path_of(args.format)
    },
    /* .returns: where export(<format>) writes: "<state.dir>/exports/<diagram>.<snapshot>.<format>". <diagram> is the name of the diagram's file without ".json", "untitled" for a diagram never saved; <snapshot> is the name of the snapshot shown, with every character a file name cannot have (save_as: what is not a letter, a digit, a space, "." "_" or "-") written as "_" ("/tmp/d/exports/egstagram.snapshot_0.png"; the snapshot "auth flow/v2" of pointed.json: "/tmp/d/exports/pointed.auth flow_v2.png") */
    /* .details: one file per snapshot and format, in a directory of its own beside the diagrams (the open dialog lists only the "*.json" of state.dir itself): exporting again after a change replaces the picture, so what refers to it stays right */
    /* .errors: <format> is neither "svg" nor "png" */

    exported(args: { path: Path, error: string | null }): MutResult {
        if (!isObj(args) || !isStr(args.path)) return err("exported: path must be a string")
        if (args.error !== null && args.error !== undefined) {
            if (!isStr(args.error)) return err("exported: error must be a string or null")
            return notify_and_answer(args.error, "danger")
        }
        return notify_and_answer(`exported ${args.path}`, "done")
    },
    /* .receives export_picture */
    /* .effect: with <error> null (it worked) a notif "exported <path>" (done); otherwise a notif of <error> (danger). Nothing else changes: an export is no step and does not make the diagram dirty or clean. It answers */

    set_label(args: { id: ElementId, text: string }): MutResult {
        const allowed = check_event("set_label")
        if (isErr(allowed)) return allowed
        if (!isObj(args) || !isStr(args.text)) return err("set_label: text must be a string")
        const line = line_of("set_label", args.id)
        if (isErr(line)) return line
        // every line break a space, no space at either end
        const label = args.text.replace(/\r\n|\r|\n/g, " ").trim()
        const set = Diagram.set_prop({ ids: [args.id], prop: "label", value: label })
        if (isErr(set)) return set
        return answer()
    },
    /* .endpoint */
    /* .effect: the label of the line <id> becomes <text> with every line break in it a space and no space at either end (Diagram.set_prop: one undo step, "set label"; none when that is the label it has). "" takes the label away. It answers */
    /* .details: the page asks for the text in a dialog of one field, the label it has filled in: TAB with one line selected, or a double click on a line or its label. Where the label sits is not set here: beside the line (label_off null) unless the file gave it a place */
    /* .errors: if the vsj does not allow the event; <id> is not a line of the current snapshot */

    set_file(args: { id: ElementId, path: string }): MutResult {
        const allowed = check_event("set_file")
        if (isErr(allowed)) return allowed
        if (!isObj(args) || !isStr(args.path)) return err("set_file: path must be a string")
        const line = line_of("set_file", args.id)
        if (isErr(line)) return line
        // a blank path: it points at no file
        let file: string | null = args.path.trim()
        if (file === "") file = null
        const set = Diagram.set_prop({ ids: [args.id], prop: "file", value: file })
        if (isErr(set)) return set
        return answer()
    },
    /* .endpoint */
    /* .effect: the line <id> points at the file <path>, taken without the space at either end (Diagram.set_prop: one undo step, "set file"; none when it points there already). A blank <path>: it points at no file. It answers */
    /* .details: the page asks for the path in a dialog of one field, the path it has filled in: f with one line selected. The path is kept as it was typed: absolute, from "~", or from the directory of the diagram's file. Nothing looks whether there is such a file until it is opened (open_pointed_file). A line that points at a file shows it: its label is underlined, and with no label of its own the label is the file's name (Shapes.line_geom, label_text) */
    /* .errors: if the vsj does not allow the event; <id> is not a line of the current snapshot */

    open_pointed_file(args: { id: ElementId }): MutResult {
        const allowed = check_event("open_pointed_file")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("open_pointed_file: args must be { id }")
        const pointed = pointed_file_of("open_pointed_file", args.id)
        if (isErr(pointed)) return pointed
        const msg = val(pointed)
        if (msg === null) return notify_and_answer("this line points at no file", "info")
        open_file({ file: msg.file, base: msg.base })
        return OK
    },
    /* .endpoint */
    /* .sends open_file */
    /* .effect: sends pointed_file(<id>) to external.ts, which opens that file in emacs (a new terminal window) and answers pointed_file_opened. A line that points at no file: nothing is sent, only a notif ("this line points at no file", info), and it answers. Changes no state */
    /* .details: a shift click on the line's label, or o with the line selected. external.ts makes the path it opens: "~" at the start of <file> is the home directory; a <file> that is not absolute is taken from <base>. A file that is not there is not opened: it answers with the error "no such file: <the path it made>" */
    /* .errors: if the vsj does not allow the event; <id> is not a line of the current snapshot */

    pointed_file(args: { id: ElementId }): YldResult<{ file: string, base: Path } | null> {
        if (!isObj(args)) return err("pointed_file: args must be { id }")
        return pointed_file_of("pointed_file", args.id)
    },
    /* .returns: what open_pointed_file(<id>) sends: the line's file as it is stored, and the directory a path that is not absolute is taken from: that of the diagram's file (its path up to the last "/"; "." when it has none), state.dir for a diagram never saved. null when the line points at no file */
    /* .errors: <id> is not a line of the current snapshot */

    pointed_file_opened(args: { path: Path, error: string | null }): MutResult {
        if (!isObj(args) || !isStr(args.path)) return err("pointed_file_opened: path must be a string")
        if (args.error !== null && args.error !== undefined) {
            if (!isStr(args.error)) return err("pointed_file_opened: error must be a string or null")
            return notify_and_answer(args.error, "danger")
        }
        return notify_and_answer(`opened ${args.path}`, "info")
    },
    /* .receives open_file */
    /* .effect: with <error> null a notif "opened <path>" (info); otherwise a notif of <error> (danger). It answers */

    add_color(args: { hex: Hex }): MutResult {
        const allowed = check_event("add_color")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("add_color: args must be { hex }")
        const added = Diagram.add_color({ hex: args.hex })
        if (isErr(added)) return added
        color = args.hex
        return answer()
    },
    /* .endpoint */
    /* .effect: <hex> goes last in the palette (Diagram.add_color: one undo step, "add color") and is the color in hand. It answers */
    /* .details: 09-Dec weston: "i cant edit the palette anymore?". The color dialog confirmed for a new color: a "+" tile after the last swatch, or S-c (v1's key). The dialog starts from the color in hand. No upper size: the keys 1 to 9 and 0 take the first ten swatches, one beyond them is taken by a click, and the rail scrolls */
    /* .errors: if the vsj does not allow the event; <hex> is not a Hex */

    change_color(args: { index: number, hex: Hex }): MutResult {
        const allowed = check_event("change_color")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("change_color: args must be { index, hex }")
        const colors = Diagram.palette(null)
        if (isErr(colors)) return colors
        if (!isCount(args.index) || args.index >= val(colors).length) return err(`change_color: no color at ${JSON.stringify(args.index)}`)
        const was = val(colors)[args.index]
        const changed = Diagram.change_color({ index: args.index, hex: args.hex })
        if (isErr(changed)) return changed
        // the color in hand follows its swatch
        if (was === color) color = args.hex
        return answer()
    },
    /* .endpoint */
    /* .effect: the palette's color at <index> becomes <hex> (Diagram.change_color: one undo step, "change color"; none when it is that color already). When the color that was there was the one in hand, <hex> is in hand. It answers */
    /* .details: the color dialog confirmed for a swatch: a double click on the swatch, or M-c for the swatch of the color in hand (v1's key). What is drawn keeps its color: an element has its own copy of the color it was drawn in, so a changed swatch changes what is drawn next, not what is there */
    /* .errors: if the vsj does not allow the event; no color at <index>; <hex> is not a Hex */

    remove_color(args: { index: number }): MutResult {
        const allowed = check_event("remove_color")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("remove_color: args must be { index }")
        const colors = Diagram.palette(null)
        if (isErr(colors)) return colors
        if (!isCount(args.index) || args.index >= val(colors).length) return err(`remove_color: no color at ${JSON.stringify(args.index)}`)
        const can = Diagram.can_remove_color(null)
        if (isErr(can)) return can
        if (!val(can)) return notify_and_answer("the palette needs at least one color", "danger")
        const was = val(colors)[args.index]
        const removed = Diagram.remove_color({ index: args.index })
        if (isErr(removed)) return removed
        // its swatch gone, the color in hand is the palette's first
        if (was === color) {
            const left = Diagram.palette(null)
            if (isErr(left)) return left
            color = val(left)[0]
        }
        return answer()
    },
    /* .endpoint */
    /* .effect: takes the color at <index> out of the palette (Diagram.remove_color: one undo step, "remove color"). When it was the color in hand, the palette's first color is. The palette's only color is not removed: only a notif ("the palette needs at least one color", danger). It answers */
    /* .details: the Remove button of the color dialog of a swatch. What was drawn in that color keeps it. The swatches after it move up, and so do their keys */
    /* .errors: if the vsj does not allow the event; no color at <index> */

    /** the edit pane, the kickback toggle, a label moved, a snapshot renamed (weston's brainstorm, +5) **/

    set_prop(args: { prop: PropName, value: PropValue }): MutResult {
        const allowed = check_event("set_prop")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("set_prop: args must be { prop, value }")
        const selected = Diagram.selected(null)
        if (isErr(selected)) return selected
        if (val(selected).length === 0) return err("set_prop: nothing is selected")
        // a label as set_label takes it, a file as set_file takes it
        let value: PropValue = args.value
        if (args.prop === "label" && isStr(value)) value = value.replace(/\r\n|\r|\n/g, " ").trim()
        if (args.prop === "file" && isStr(value)) {
            value = value.trim()
            if (value === "") value = null
        }
        const fits = Diagram.prop_fits({ prop: args.prop, value })
        if (isErr(fits)) return fits
        if (!val(fits)) return notify_and_answer(`cannot set ${args.prop} to ${JSON.stringify(args.value)}`, "danger")
        const set = Diagram.set_prop({ ids: val(selected), prop: args.prop, value })
        if (isErr(set)) return set
        // a color set is also the color in hand
        if (args.prop === "color" && isStr(value)) color = value
        return answer()
    },
    /* .endpoint */
    /* .effect: sets <prop> on the selected elements to <value> (Diagram.set_prop of the selection: one undo step, "set <prop>"; none when every one of them had it already). A label is taken as set_label takes it, a file as set_file takes it. A color is also the color in hand. A value that cannot be one: nothing changes but the notif "cannot set <prop> to <the value as JSON writes it>" (danger). It answers */
    /* .errors: if the vsj does not allow the event; nothing is selected; what Diagram.prop_fits refuses; what Diagram.set_prop refuses */

    toggle_kickback(args: null): MutResult {
        const allowed = check_event("toggle_kickback")
        if (isErr(allowed)) return allowed
        const selected = Diagram.selected(null)
        if (isErr(selected)) return selected
        const lines: ElementId[] = []
        for (const id of val(selected)) {
            const type = Diagram.type_of({ id })
            if (isErr(type)) return type
            if (val(type) === "line") lines.push(id)
        }
        if (lines.length === 0) return answer()
        const elements = Diagram.elements(null)
        if (isErr(elements)) return elements
        // off only when every selected line has it
        let all_have = true
        for (const el of val(elements)) {
            if (el.type === "line" && lines.includes(el.id) && !el.kickback) all_have = false
        }
        const set = Diagram.set_prop({ ids: lines, prop: "kickback", value: !all_have })
        if (isErr(set)) return set
        return answer()
    },
    /* .endpoint */
    /* .effect: every selected line gets kickback, or, when every one of them has it already, none of them has it (Diagram.set_prop of the selected lines: one undo step, "set kickback"). What else is selected is not touched. With no line selected nothing changes. It answers */
    /* .errors: if the vsj does not allow the event */

    move_label(args: { id: ElementId, x: number, y: number }): MutResult {
        const allowed = check_event("move_label")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("move_label: args must be { id, x, y }")
        const moved = Diagram.move_label({ id: args.id, off: { x: args.x, y: args.y } })
        if (isErr(moved)) return moved
        return answer()
    },
    /* .endpoint */
    /* .effect: the label of the line <id> is put with its middle <x>, <y> from its anchor (Diagram.move_label: one undo step, "move label"; none when it is there already). The line does not move. It answers */
    /* .errors: if the vsj does not allow the event; what Diagram.move_label refuses */

    rename_snapshot(args: { id: SnapshotId, name: string }): MutResult {
        const allowed = check_event("rename_snapshot")
        if (isErr(allowed)) return allowed
        if (!isObj(args) || !isStr(args.name)) return err("rename_snapshot: name must be a string")
        const has = Diagram.has_snapshot({ id: args.id })
        if (isErr(has)) return has
        if (!val(has)) return err(`rename_snapshot: no snapshot ${JSON.stringify(args.id)}`)
        // every line break a space, no space at either end
        const name = args.name.replace(/\r\n|\r|\n/g, " ").trim()
        if (name === "") return notify_and_answer("a snapshot needs a name", "danger")
        const renamed = Diagram.rename_snapshot({ id: args.id, name })
        if (isErr(renamed)) return renamed
        return answer()
    },
    /* .endpoint */
    /* .effect: the snapshot <id> is named <name>, with every line break in it a space and no space at either end (Diagram.rename_snapshot: one undo step, "rename snapshot"; none when that is its name). A name that is then empty: nothing changes but the notif "a snapshot needs a name" (danger). It answers */
    /* .errors: if the vsj does not allow the event; no snapshot <id> */

    delete_snapshot(args: { id: SnapshotId }): MutResult {
        const allowed = check_event("delete_snapshot")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("delete_snapshot: args must be { id }")
        const has = Diagram.has_snapshot({ id: args.id })
        if (isErr(has)) return has
        if (!val(has)) return err(`delete_snapshot: no snapshot ${JSON.stringify(args.id)}`)
        const can = Diagram.can_delete_snapshot(null)
        if (isErr(can)) return can
        if (!val(can)) return notify_and_answer("the last snapshot cannot be deleted", "danger")
        const deleted = Diagram.delete_snapshot({ id: args.id })
        if (isErr(deleted)) return deleted
        return answer()
    },
    /* .endpoint */
    /* .effect: the snapshot <id> is taken out of the row (Diagram.delete_snapshot: one undo step, "delete snapshot"; the diagram is dirty). When it was the one shown, its neighbour is shown (the one after it, or the one before it when it was the last) and nothing is selected. The last snapshot is not deleted (Diagram.can_delete_snapshot false): nothing changes but the notif "the last snapshot cannot be deleted" (danger, v1's words). It answers */
    /* .errors: if the vsj does not allow the event; no snapshot <id> */

    /** a snapshot points at a file (weston, 09-Dec: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)") **/

    set_snapshot_file(args: { id: SnapshotId, path: string }): MutResult {
        const allowed = check_event("set_snapshot_file")
        if (isErr(allowed)) return allowed
        if (!isObj(args) || !isStr(args.path)) return err("set_snapshot_file: path must be a string")
        const has = Diagram.has_snapshot({ id: args.id })
        if (isErr(has)) return has
        if (!val(has)) return err(`set_snapshot_file: no snapshot ${JSON.stringify(args.id)}`)
        // a blank path: it points at no file
        let file: string | null = args.path.trim()
        if (file === "") file = null
        const set = Diagram.set_snapshot_file({ id: args.id, file })
        if (isErr(set)) return set
        return answer()
    },
    /* .endpoint */
    /* .effect: the snapshot <id> points at the file <path>, taken without the space at either end (Diagram.set_snapshot_file: one undo step, "set snapshot file"; none when it points there already). A blank <path>: it points at no file. It answers */
    /* .details: as set_file is for a line. The page asks for the path in a dialog of one field, the path it has filled in: S-f for the snapshot shown (specs/vsj.ts, SnapStrip). The path is kept as it was typed: absolute, from "~", or from the directory of the diagram's file. Nothing looks whether there is such a file until it is opened (open_snapshot_file). Any snapshot can be given a file, not only the one shown, and giving it one does not show it. A snapshot that points at a file shows it: the file's name under its thumbnail's name */
    /* .errors: if the vsj does not allow the event; no snapshot <id> */

    open_snapshot_file(args: { id: SnapshotId }): MutResult {
        const allowed = check_event("open_snapshot_file")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("open_snapshot_file: args must be { id }")
        const pointed = snapshot_file_of("open_snapshot_file", args.id)
        if (isErr(pointed)) return pointed
        const msg = val(pointed)
        if (msg === null) return notify_and_answer("this snapshot points at no file", "info")
        open_file({ file: msg.file, base: msg.base })
        return OK
    },
    /* .endpoint */
    /* .sends open_file */
    /* .effect: sends snapshot_file(<id>) to external.ts, which opens that file in emacs (a new terminal window) and answers pointed_file_opened, as it does for a line's file (open_pointed_file: the same message, the same answer). A snapshot that points at no file: nothing is sent, only a notif ("this snapshot points at no file", info), and it answers. Changes no state */
    /* .details: a click on the file's name under a thumbnail, or S-o for the snapshot shown. external.ts makes the path it opens, as for a line: "~" at the start of <file> is the home directory; a <file> that is not absolute is taken from <base>. A file that is not there is not opened: it answers with the error "no such file: <the path it made>" */
    /* .errors: if the vsj does not allow the event; no snapshot <id> */

    snapshot_file(args: { id: SnapshotId }): YldResult<{ file: string, base: Path } | null> {
        if (!isObj(args)) return err("snapshot_file: args must be { id }")
        return snapshot_file_of("snapshot_file", args.id)
    },
    /* .returns: what open_snapshot_file(<id>) sends: the snapshot's file as it is stored, and the directory a path that is not absolute is taken from, the one pointed_file gives: that of the diagram's file (its path up to the last "/"; "." when it has none), state.dir for a diagram never saved. null when the snapshot points at no file */
    /* .errors: no snapshot <id> */

    /** the selection duplicated (weston, 10-Dec: "also make shift-d duplicate like the prototype") **/

    duplicate_selection(args: { dx: number, dy: number }): MutResult {
        const allowed = check_event("duplicate_selection")
        if (isErr(allowed)) return allowed
        if (!isObj(args) || !isNum(args.dx) || !isNum(args.dy)) return err("duplicate_selection: dx and dy must be finite numbers")
        const selected = Diagram.selected(null)
        if (isErr(selected)) return selected
        if (val(selected).length === 0) return answer()
        const made = Diagram.duplicate({ ids: val(selected), dx: args.dx, dy: args.dy })
        if (isErr(made)) return made
        return answer()
    },
    /* .endpoint */
    /* .effect: adds copies of the selected elements shifted by <dx>, <dy>, and the copies alone are selected (Diagram.duplicate of the selection: one undo step, "duplicate 1 element" or "duplicate <n> elements"). With nothing selected nothing changes. The tool in hand stays. It answers */
    /* .details: S-d (v1's key, the canvas context; v1: "duplicate and grab"). The page grabs ghost copies of the selection: they are drawn following the mouse, as a grab (g) moves the selection itself, x and y holding them to an axis, while the originals stay where they are. Confirming the grab (a click, RET, SPC) sends this with how far the copies were taken; cancelling it (ESC, the right button) sends nothing, so a duplicate that is cancelled leaves no copies and no step (v1 added the copies first and grabbed them after). Confirmed where it began, <dx> and <dy> are 0: the copies lie on their originals, selected */
    /* .errors: if the vsj does not allow the event; what Diagram.duplicate refuses of <dx>, <dy> (not a finite number) */

    /** the selection scaled (10-Dec weston: "scaling (also blender-like)") **/

    scale_selection(args: { x: number, y: number, sx: number, sy: number }): MutResult {
        const allowed = check_event("scale_selection")
        if (isErr(allowed)) return allowed
        if (!isObj(args) || !isNum(args.x) || !isNum(args.y)) return err("scale_selection: x and y must be numbers")
        if (!isNum(args.sx) || !isNum(args.sy) || !(args.sx > 0) || !(args.sy > 0)) return err("scale_selection: sx and sy must be numbers above 0")
        const selected = Diagram.selected(null)
        if (isErr(selected)) return selected
        if (val(selected).length === 0) return answer()
        if (args.sx === 1 && args.sy === 1) return answer()
        const done = Diagram.scale({ ids: val(selected), center: { x: args.x, y: args.y }, sx: args.sx, sy: args.sy })
        if (isErr(done)) return done
        return answer()
    },
    /* .endpoint */
    /* .effect: scales the selected elements about <x>, <y> by <sx> across and <sy> down (Diagram.scale: one undo step, "scale 1 element" or "scale <n> elements"); with nothing selected, or both 1, nothing changes. It answers */
    /* .details: s (Blender's key, the canvas context): the page scales the selection about the middle of its bounds as the mouse goes nearer to or further from that middle, x and y holding it to an axis; a click, RET or SPC confirms and sends this, ESC or the right button cancels and sends nothing */
    /* .errors: if the vsj does not allow the event; <sx> or <sy> is not a number above 0 */

}

// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// Gui Implementation //// (spec: specs/gui.ts)
// The page's verbs: one mut per event the page can fire, and the reads the server makes right
// after. An event calls at most one step of Diagram, then "answers": the Vsj is brought up to the
// modules, its diff is taken, stashed and settled. What a person can run into is told with
// Vsj.notify; an err is always a bug in the page or here. Writing a file and listing the directory
// are the outside world: sent to external.ts, answered to the receivers saved and diagrams_listed.
// Its own state: the stashed diff and the diagrams' directory.
import { type YldResult, type MutResult, type JsonPatch, OK, ok, err, isErr, val, isObj, isStr, isNum, isCount, file_name } from "./_util.ts"
import { _module as Vsj } from "./_vsj.ts"
import { _module as Diagram } from "./_diagram.ts"
import { _module as Tools } from "./_tools.ts"
import { fs_write, fs_list } from "../external.ts"
import type { Vsj as VsjType, DiagramFileInfo } from "./_vsj.ts"
import type { Point } from "./_bezier.ts"
import type { ElementId, SnapshotId, LinePoint, Stroke } from "./_elements.ts"
import type { SelectMode } from "./_selection.ts"
import type { Tool } from "./_tools.ts"
import type { Path, Sha256 } from "./_fixture.ts"

// -- state -- //
// the diff produced by the most recent event (state.working vs state.base before it settled)
var pending_diff: JsonPatch = [];
// where diagrams are listed and saved: given by startup
var dir: Path = "";

// -- helpers -- //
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
    for (const snap of val(row)) {
        const svg = Diagram.snapshot_svg({ id: snap.id })
        if (isErr(svg)) return svg
        order.push(snap.id)
        names[snap.id] = snap.name
        svgs[snap.id] = val(svg)
    }
    const snapshots = Vsj.show_snapshots({ order, current: val(current), names, svgs })
    if (isErr(snapshots)) return snapshots

    // the palette and the color in hand
    const colors = Diagram.palette(null)
    if (isErr(colors)) return colors
    const color = Tools.color(null)
    if (isErr(color)) return color
    const palette = Vsj.show_palette({ colors: val(colors), current: val(color) })
    if (isErr(palette)) return palette

    // the tool in hand
    const tool = Tools.tool(null)
    if (isErr(tool)) return tool
    const tools = Vsj.show_tool({ tool: val(tool) })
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
}

export const _muts = [
    "page_load", "startup", "take_tool", "pick_color", "select", "select_touching", "select_all",
    "add_box", "add_line", "add_brush", "add_text", "move_selection", "resize_box", "set_line_point", "set_text", "delete_selection",
    "new_snapshot", "select_snapshot", "undo", "redo",
    "new_diagram", "load_diagram", "list_diagrams", "diagrams_listed", "save", "save_as", "saved",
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
        if (!isObj(args)) return err("take_tool: args must be { tool }")
        const taken = Tools.take({ tool: args.tool })
        if (isErr(taken)) return taken
        const none = Diagram.select({ ids: [], mode: "set" })
        if (isErr(none)) return none
        return answer()
    },
    /* .endpoint */
    /* .effect: <tool> is in hand and nothing is selected (deselecting is one undo step when something was; the tool does not come back with it); it answers */
    /* .errors: if the vsj does not allow the event; <tool> is not a Tool */

    pick_color(args: { index: number }): MutResult {
        const allowed = check_event("pick_color")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("pick_color: args must be { index }")
        const colors = Diagram.palette(null)
        if (isErr(colors)) return colors
        if (!isCount(args.index) || args.index >= val(colors).length) return err(`pick_color: no color at ${JSON.stringify(args.index)}`)
        const used = Tools.use_color({ hex: val(colors)[args.index] })
        if (isErr(used)) return used
        return answer()
    },
    /* .endpoint */
    /* .effect: the palette's color at <index> is in hand; it answers. Since +inc1, when elements are selected they get that color too (one step, as set_prop) */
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
        const color = Tools.color(null)
        if (isErr(color)) return color
        const added = Diagram.add_box({ rect: { x: args.x, y: args.y, w: args.w, h: args.h }, color: val(color) })
        if (isErr(added)) return added
        const taken = Tools.take({ tool: "move" })
        if (isErr(taken)) return taken
        return answer()
    },
    /* .endpoint */
    /* .effect: adds a box in the color in hand; it alone is selected and the move tool is in hand; it answers */
    /* .details: the end of a drag with the box tool; a press without a drag sends nothing (the backend would take a box of no size). weston's brainstorm: "after drawing a box or line it stays selected (tool switches to move)" */
    /* .errors: if the vsj does not allow the event; what Diagram.add_box refuses */

    add_line(args: { p0: Point, p3: Point }): MutResult {
        const allowed = check_event("add_line")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("add_line: args must be { p0, p3 }")
        const color = Tools.color(null)
        if (isErr(color)) return color
        const added = Diagram.add_line({ p0: args.p0, p3: args.p3, color: val(color) })
        if (isErr(added)) return added
        const taken = Tools.take({ tool: "move" })
        if (isErr(taken)) return taken
        return answer()
    },
    /* .endpoint */
    /* .effect: adds a straight line from <p0> to <p3> in the color in hand; it alone is selected and the move tool is in hand; it answers */
    /* .details: the end of a drag with the line tool; a press without a drag sends nothing (the backend would take a line of no length) */
    /* .errors: if the vsj does not allow the event */

    add_brush(args: { points: Stroke }): MutResult {
        const allowed = check_event("add_brush")
        if (isErr(allowed)) return allowed
        if (!isObj(args)) return err("add_brush: args must be { points }")
        const color = Tools.color(null)
        if (isErr(color)) return color
        const added = Diagram.add_brush({ points: args.points, color: val(color) })
        if (isErr(added)) return added
        return answer()
    },
    /* .endpoint */
    /* .effect: adds a brush stroke in the color in hand; the brush stays in hand and nothing is selected; it answers */
    /* .details: the end of a stroke: the page collects the points */
    /* .errors: if the vsj does not allow the event; <points> is empty */

    add_text(args: { x: number, y: number, text: string }): MutResult {
        const allowed = check_event("add_text")
        if (isErr(allowed)) return allowed
        if (!isObj(args) || !isStr(args.text)) return err("add_text: text must be a string")
        if (!isNum(args.x) || !isNum(args.y)) return err("add_text: x and y must be numbers")
        // nothing typed: nothing is added
        if (args.text.trim() === "") return answer()
        const color = Tools.color(null)
        if (isErr(color)) return color
        const added = Diagram.add_text({ at: { x: args.x, y: args.y }, text: args.text, color: val(color) })
        if (isErr(added)) return added
        return answer()
    },
    /* .endpoint */
    /* .effect: adds a text with its top left at <x>, <y> in the color in hand, and it alone is selected; an empty or all-whitespace <text> adds nothing. It answers */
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
        const taken = Tools.take({ tool: "move" })
        if (isErr(taken)) return taken
        const colors = Diagram.palette(null)
        if (isErr(colors)) return colors
        const used = Tools.use_color({ hex: val(colors)[0] })
        if (isErr(used)) return used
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
        const taken = Tools.take({ tool: "move" })
        if (isErr(taken)) return taken
        // the color in hand is kept when the palette has it, else the palette's first
        const colors = Diagram.palette(null)
        if (isErr(colors)) return colors
        const color = Tools.color(null)
        if (isErr(color)) return color
        if (!val(colors).includes(val(color))) {
            const used = Tools.use_color({ hex: val(colors)[0] })
            if (isErr(used)) return used
        }
        return answer()
    },
    /* .endpoint */
    /* .effect: opens the diagram in the file <diagram_fixture> (Diagram.load_diagram); nothing is selected, the move tool is in hand, and the color in hand is kept when the palette has it, else the palette's first. A file that is not a diagram (Diagram.fixture_problem) changes nothing but the notif ("cannot open <name>: <why>", <name> the last part of <diagram_fixture> without ".json", <why> what fixture_problem gave). It answers */
    /* .details: the page sends only the name it picked from diagrams.files; the web server makes <diagram_fixture> (state.dir and the name) and <hash> (the sha256 of what the file holds at that moment), so the session log has a short line that replays against that same file */
    /* .errors: if the vsj does not allow the event; what Fixture.read refuses (no such file, the hash of another content, not JSON) */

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

}

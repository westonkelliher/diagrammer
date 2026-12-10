// created: 2026-12-09, last_edited: 2026-12-10, author: claude
//// Vsj Implementation //// (spec: specs/vsj.ts)
// The visual state of the diagrammer: everything the page can draw without a roundtrip. A base and
// a working copy, set by Gui's events and diffed into Json Patches for the page. The standard
// protos and the base/working pair are grim's stocker's.
// +6 (weston: "I want to be able to associate a file to a snapshot as well (similar to the files on
// lines rn)"): a thumbnail carries the file its snapshot points at; the strip has set_snapshot_file and
// open_snapshot_file. +7 (weston: "also make shift-d duplicate like the prototype"): the canvas has
// duplicate_selection.
import {
    type YldResult, type MutResult, type JsonPatch, OK, ok, err,
    isObj, isStr, isBool, isNum, isCount, isIdList, json_diff, has_event, file_name,
} from "./_util.ts"
import { element_problem, element_name, canon_element } from "./checks.ts"
import { is_hex } from "./color.ts"
import type { Hex, Element, ElementId } from "./_shapes.ts"
import type { SnapshotId } from "./_doc.ts"

// -- datashapes -- //
export type Vsj = {
    file: FileBar,
    history: HistoryBar,
    snapshots: SnapStrip,
    palette: PaletteBar,
    tools: ToolBar,
    canvas: Canvas,
    diagrams: Diagrams,
    notif: Notif,
};

export type FileBar = {
    name: string | null,   // the file's name without ".json"; null: never saved ("untitled")
    path: string | null,
    dirty: boolean,
    _events: ["new_diagram", "list_diagrams", "load_diagram", "save", "save_as", "export"],
};

export type HistoryBar = {
    can_undo: boolean,
    can_redo: boolean,
    undo_label: string,   // "move 3 elements": the tooltip of undo
    redo_label: string,
    _events: ["undo", "redo"],
};

export type SnapStrip = {
    order: SnapshotId[],   // oldest on the left
    current: SnapshotId,
    by_id: Record<string, SnapThumb>,
    _events: ["new_snapshot", "select_snapshot", "rename_snapshot", "delete_snapshot", "set_snapshot_file", "open_snapshot_file"],
};
export type SnapThumb = {
    name: string,
    svg: string,   // the inside of an <svg viewBox="0 0 w h">, from Render
    file: string | null,   // the file the snapshot points at, as it is stored; null: none
};

export type PaletteBar = {
    colors: Hex[],
    current: Hex,   // the color in hand
    _events: ["pick_color", "add_color", "change_color", "remove_color"],
};

export type Tool = "move" | "box" | "text" | "line" | "brush";
export type ToolBar = {
    tool: Tool,
    _events: ["take_tool"],
};

export type Canvas = {
    w: number,
    h: number,
    order: ElementId[],                  // the order added
    elements: Record<string, Element>,   // by id, so a change of one element is a small patch
    selected: ElementId[],
    _events: ["select", "select_touching", "select_all", "add_box", "add_text", "add_line", "add_brush", "move_selection", "resize_box", "set_line_point", "set_text", "delete_selection", "swing_line", "straighten_line", "set_label", "set_file", "open_pointed_file", "set_prop", "toggle_kickback", "move_label", "duplicate_selection", "scale_selection"],
};

export type Diagrams = {
    dir: string,
    files: DiagramFileInfo[],   // newest first; as of the last list_diagrams
};
export type DiagramFileInfo = { name: string, mtime: number };   // name: the file's name without ".json", as file.name and save_as's name; mtime: when it was last written, ms since 1970

export type Notif = {
    n: number,   // goes up by 1 with every notif, so the same text twice is still a change; 0: none yet
    text: string,
    kind: "info" | "done" | "danger",
};

export type { JsonPatchOp, JsonPatch } from "./_util.ts"

// -- state -- //
var base: Vsj = {
    file: { name: null, path: null, dirty: false, _events: ["new_diagram", "list_diagrams", "load_diagram", "save", "save_as", "export"] },
    history: { can_undo: false, can_redo: false, undo_label: "", redo_label: "", _events: ["undo", "redo"] },
    snapshots: { order: [], current: 0, by_id: {}, _events: ["new_snapshot", "select_snapshot", "rename_snapshot", "delete_snapshot", "set_snapshot_file", "open_snapshot_file"] },
    palette: { colors: [], current: "#000000", _events: ["pick_color", "add_color", "change_color", "remove_color"] },
    tools: { tool: "move", _events: ["take_tool"] },
    canvas: { w: 1600, h: 900, order: [], elements: {}, selected: [], _events: ["select", "select_touching", "select_all", "add_box", "add_text", "add_line", "add_brush", "move_selection", "resize_box", "set_line_point", "set_text", "delete_selection", "swing_line", "straighten_line", "set_label", "set_file", "open_pointed_file", "set_prop", "toggle_kickback", "move_label", "duplicate_selection", "scale_selection"] },
    diagrams: { dir: "", files: [] },
    notif: { n: 0, text: "", kind: "info" },
};

var working: Vsj = structuredClone(base); // must be a copy by value, never an alias of base

// -- interface -- //
interface _interface {
    is_event_allowed(args: { event_name: string }): YldResult<boolean>;
    get_full_vsj(args: null): YldResult<Vsj>;
    get_diff(args: null): YldResult<JsonPatch>;
    settle_diff(args: null): MutResult;
    discard_diff(args: null): MutResult;
    show_file(args: { path: string | null, dirty: boolean }): MutResult;
    show_history(args: { can_undo: boolean, can_redo: boolean, undo_label: string, redo_label: string }): MutResult;
    show_snapshots(args: { order: SnapshotId[], current: SnapshotId, names: Record<string, string>, svgs: Record<string, string>, files: Record<string, string> }): MutResult;
    show_palette(args: { colors: Hex[], current: Hex }): MutResult;
    show_tool(args: { tool: Tool }): MutResult;
    show_canvas(args: { w: number, h: number, elements: Element[], selected: ElementId[] }): MutResult;
    show_diagrams(args: { dir: string, files: DiagramFileInfo[] }): MutResult;
    notify(args: { text: string, kind: "info" | "done" | "danger" }): MutResult;
}

export const _muts = [
    "settle_diff", "discard_diff",
    "show_file", "show_history", "show_snapshots", "show_palette", "show_tool", "show_canvas", "show_diagrams", "notify",
];

export const _module: _interface = {

    /** standard **/
    // every Vsj module has these

    is_event_allowed(args: { event_name: string }): YldResult<boolean> {
        if (!isObj(args) || !isStr(args.event_name)) return err("is_event_allowed: event_name must be a string")
        return ok(has_event(working, args.event_name))
    },
    /* .returns: true if and only if <event_name> appears in an _events array somewhere in state.working */
    /* .details: no event of the core is ever switched off, so a Gui event cannot be seen refused: this proto is tested here, on Vsj */

    get_full_vsj(args: null): YldResult<Vsj> {
        return ok(structuredClone(working))
    },
    /* .returns: a deep copy of state.working */

    get_diff(args: null): YldResult<JsonPatch> {
        return ok(json_diff(base, working))
    },
    /* .returns: the Json Patch (RFC 6902) that transforms state.base into state.working */
    /* .details: the ambient json_diff; arrays are leaves (a changed array is one replace op of the whole array) */

    settle_diff(args: null): MutResult {
        base = structuredClone(working)
        return OK
    },
    /* .effect: sets state.base to a deep copy of state.working */

    discard_diff(args: null): MutResult {
        working = structuredClone(base)
        return OK
    },
    /* .effect: sets state.working to a deep copy of state.base */

    /** diagrammer **/

    show_file(args: { path: string | null, dirty: boolean }): MutResult {
        if (!isObj(args)) return err("show_file: args must be { path, dirty }")
        if (args.path !== null && !isStr(args.path)) return err("show_file: path must be a string or null")
        if (!isBool(args.dirty)) return err("show_file: dirty must be a boolean")
        working.file.path = args.path
        working.file.dirty = args.dirty
        if (args.path === null) {
            working.file.name = null
        } else {
            working.file.name = file_name(args.path)
        }
        return OK
    },
    /* .effect: sets file.path, file.dirty and file.name (the last part of <path> without ".json"; null for a null <path>) in state.working */

    show_history(args: { can_undo: boolean, can_redo: boolean, undo_label: string, redo_label: string }): MutResult {
        if (!isObj(args)) return err("show_history: args must be { can_undo, can_redo, undo_label, redo_label }")
        if (!isBool(args.can_undo) || !isBool(args.can_redo)) return err("show_history: can_undo and can_redo must be booleans")
        if (!isStr(args.undo_label) || !isStr(args.redo_label)) return err("show_history: undo_label and redo_label must be strings")
        working.history.can_undo = args.can_undo
        working.history.can_redo = args.can_redo
        working.history.undo_label = args.undo_label
        working.history.redo_label = args.redo_label
        return OK
    },
    /* .effect: sets the four members of history in state.working */

    show_snapshots(args: { order: SnapshotId[], current: SnapshotId, names: Record<string, string>, svgs: Record<string, string>, files: Record<string, string> }): MutResult {
        if (!isObj(args) || !isIdList(args.order)) return err("show_snapshots: order must be a list of snapshot ids")
        if (!isCount(args.current)) return err("show_snapshots: current must be a snapshot id")
        if (!isObj(args.names) || !isObj(args.svgs)) return err("show_snapshots: names and svgs must be objects by snapshot id")
        if (!isObj(args.files)) return err("show_snapshots: files must be an object of paths by snapshot id")
        const by_id: Record<string, SnapThumb> = {}
        for (const id of args.order) {
            if (!isStr(args.names[id])) return err(`show_snapshots: names lacks snapshot ${id}`)
            if (!isStr(args.svgs[id])) return err(`show_snapshots: svgs lacks snapshot ${id}`)
            // an id <files> lacks points at no file
            let file: string | null = null
            if (Object.hasOwn(args.files, String(id)) && isStr(args.files[id])) file = args.files[id]
            by_id[id] = { name: args.names[id], svg: args.svgs[id], file }
        }
        working.snapshots.order = [...args.order]
        working.snapshots.current = args.current
        working.snapshots.by_id = by_id
        return OK
    },
    /* .effect: sets snapshots.order, snapshots.current and snapshots.by_id (name, svg and file of each id of <order>) in state.working. <files> has the file of each snapshot that points at one, by id: an id of <order> it lacks gets file null */
    /* .errors: <names> or <svgs> lacks an id of <order> */

    show_palette(args: { colors: Hex[], current: Hex }): MutResult {
        if (!isObj(args) || !Array.isArray(args.colors)) return err("show_palette: colors must be a list of colors")
        for (const color of args.colors) {
            if (!is_hex(color)) return err(`show_palette: not a Hex: ${JSON.stringify(color)}`)
        }
        if (!is_hex(args.current)) return err(`show_palette: current is not a Hex: ${JSON.stringify(args.current)}`)
        working.palette.colors = [...args.colors]
        working.palette.current = args.current
        return OK
    },
    /* .effect: sets palette.colors and palette.current in state.working */

    show_tool(args: { tool: Tool }): MutResult {
        if (!isObj(args)) return err("show_tool: args must be { tool }")
        const tool = args.tool
        if (tool !== "move" && tool !== "box" && tool !== "text" && tool !== "line" && tool !== "brush") {
            return err(`show_tool: not a Tool: ${JSON.stringify(tool)}`)
        }
        working.tools.tool = tool
        return OK
    },
    /* .effect: sets tools.tool in state.working */

    show_canvas(args: { w: number, h: number, elements: Element[], selected: ElementId[] }): MutResult {
        if (!isObj(args) || !isNum(args.w) || !isNum(args.h)) return err("show_canvas: w and h must be numbers")
        if (!Array.isArray(args.elements)) return err("show_canvas: elements must be a list of elements")
        if (!isIdList(args.selected)) return err("show_canvas: selected must be a list of element ids")
        const order: ElementId[] = []
        const elements: Record<string, Element> = {}
        for (let i = 0; i < args.elements.length; i++) {
            const el = args.elements[i]
            const problem = element_problem(el)
            if (problem !== null) return err(`show_canvas: ${element_name(el, i)}: ${problem}`)
            order.push(el.id)
            elements[el.id] = canon_element(el)
        }
        working.canvas.w = args.w
        working.canvas.h = args.h
        working.canvas.order = order
        working.canvas.elements = elements
        working.canvas.selected = [...args.selected]
        return OK
    },
    /* .effect: sets canvas.w, canvas.h, canvas.order (the ids of <elements>, in order), canvas.elements (by id) and canvas.selected in state.working */

    show_diagrams(args: { dir: string, files: DiagramFileInfo[] }): MutResult {
        if (!isObj(args) || !isStr(args.dir)) return err("show_diagrams: dir must be a string")
        if (!Array.isArray(args.files)) return err("show_diagrams: files must be a list of { name, mtime }")
        const files: DiagramFileInfo[] = []
        for (const file of args.files) {
            if (!isObj(file) || !isStr(file.name) || !isNum(file.mtime)) return err("show_diagrams: files must be a list of { name, mtime }")
            files.push({ name: file.name, mtime: file.mtime })
        }
        working.diagrams.dir = args.dir
        working.diagrams.files = files
        return OK
    },
    /* .effect: sets diagrams.dir and diagrams.files in state.working */

    notify(args: { text: string, kind: "info" | "done" | "danger" }): MutResult {
        if (!isObj(args) || !isStr(args.text)) return err("notify: text must be a string")
        if (args.kind !== "info" && args.kind !== "done" && args.kind !== "danger") return err("notify: kind must be info, done or danger")
        working.notif = { n: working.notif.n + 1, text: args.text, kind: args.kind }
        return OK
    },
    /* .effect: in state.working, sets notif.text and notif.kind and adds 1 to notif.n */

}

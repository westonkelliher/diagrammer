// created: 2026-12-09, last_edited: 2026-12-10, author: claude
//// Format Implementation //// (spec: specs/format.ts)
// The diagram file: it turns a file's value into a DocState and back. No state, ylds only. It
// writes version 2 and reads versions 1 and 2 (version 1 is what vibes/prototype writes). A file
// that is not a diagram is not a bug: problem says why in words. What it calls a diagram is a
// document Doc.set_state takes (checks.ts: state_problem).
// A line's from_box and to_box are written as they are. Read, one that names no box of the line's
// own snapshot is null (so is every one of a version 1 file): Format looks nothing up, Doc does
// (link_free_ends) after the load.
// A line's file is written after to_box. Read, a line without it, or with one that is no path (not
// a string, or blank), has null. A file without a palette is read as black and white (FILE_PALETTE),
// not as the ten colors a new diagram starts with.
// +6 (weston: "I want to be able to associate a file to a snapshot as well (similar to the files on
// lines rn)"): a snapshot that points at a file has the key "file" after its name; one that points at
// none has no such key. Read, a snapshot without it, or with one that is no path, points at none.
import { type YldResult, ok, err, isObj, isStr, isCount, isPoint } from "./_util.ts"
import {
    DRAW_WIDTH, TEXT_SIZE, BOX_RADIUS, DEFAULT_COLOR, PAGE_W, PAGE_H, FILE_PALETTE,
    isFileOrNull, element_problem, canon_element, state_problem, canon_state,
} from "./checks.ts"
import type { Element } from "./_shapes.ts"
import type { DocState } from "./_doc.ts"

// -- datashapes -- //
export type DiagramFile = unknown;   // the parsed JSON of a diagram file, of any version, or of anything else

// -- helpers (pure) -- //
const NEWEST = 2   // the version this diagrammer writes

// what reading a file gives: the document it holds, or why it is not a diagram
type Reading = { state: DocState } | { problem: string }

// what an element must have to be an element at all, after its id and type
const BOX_MUST = ["x", "y", "w", "h"]
const TEXT_MUST = ["x", "y", "text"]
const LINE_MUST = ["p0", "c1", "c2", "p3"]
const BRUSH_MUST = ["points"]

// "a box without w": the first thing <el> lacks of what it must have, in the order id, type, then
// the fields of its type; null when it lacks none of them
function lacking(el: Record<string, any>): string | null {
    let a = "an element"
    let must: string[] = []
    if (el.type === "box") {
        a = "a box"
        must = BOX_MUST
    } else if (el.type === "text") {
        a = "a text"
        must = TEXT_MUST
    } else if (el.type === "line") {
        a = "a line"
        must = LINE_MUST
    } else if (el.type === "brush") {
        a = "a brush"
        must = BRUSH_MUST
    }
    if (el.id === undefined) return `${a} without id`
    if (el.type === undefined) return `${a} without type`
    for (const key of must) {
        if (el[key] === undefined) return `${a} without ${key}`
    }
    return null
}

// a version 1 element with the names of version 2, a line stored as two curves made one.
// { el } or { problem }
function upgraded_v1(el: Record<string, any>): { el: Record<string, any> } | { problem: string } {
    const out: Record<string, any> = { ...el }
    if (out.type !== "line") return { el: out }
    if (out.label_off === undefined && out.labelOff !== undefined) out.label_off = out.labelOff
    // what v1 wrote when it saved is dropped: every end is looked up after the load
    out.from_box = null
    out.to_box = null
    if (out.m !== undefined && out.m !== null) {
        // v1's own upgradeLine (vibes/prototype/web/js/model.js): p0 c1 c2 m | m c3 c4 p3 was a
        // split at the middle, and this is its inverse, so the end tangents are kept
        if (!isPoint(out.p0) || !isPoint(out.c1) || !isPoint(out.c4) || !isPoint(out.p3)) {
            return { problem: "a line stored as two curves without a good p0, c1, c4 or p3" }
        }
        const c1 = { x: out.p0.x + 2 * (out.c1.x - out.p0.x), y: out.p0.y + 2 * (out.c1.y - out.p0.y) }
        const c2 = { x: out.p3.x + 2 * (out.c4.x - out.p3.x), y: out.p3.y + 2 * (out.c4.y - out.p3.y) }
        out.c1 = c1
        out.c2 = c2
    }
    return { el: out }
}

// <el> with every field it lacks at the default a new element of its type has
function with_defaults(el: Record<string, any>): Record<string, any> {
    const out: Record<string, any> = { ...el }
    if (out.color === undefined) out.color = DEFAULT_COLOR
    if (out.type === "box") {
        if (out.width === undefined) out.width = DRAW_WIDTH
        if (out.fill === undefined) out.fill = "none"
        if (out.radius === undefined) out.radius = BOX_RADIUS
        if (out.dashed === undefined) out.dashed = false
    } else if (out.type === "text") {
        if (out.size === undefined) out.size = TEXT_SIZE
        if (out.bold === undefined) out.bold = true
    } else if (out.type === "line") {
        if (out.width === undefined) out.width = DRAW_WIDTH
        if (out.kickback === undefined) out.kickback = false
        if (out.dashed === undefined) out.dashed = false
        if (out.label === undefined) out.label = ""
        if (out.label_off === undefined) out.label_off = null
        if (out.from_box === undefined) out.from_box = null
        if (out.to_box === undefined) out.to_box = null
        // what is no path (not there, not a string, blank) is read as no file
        if (!isFileOrNull(out.file)) out.file = null
    } else if (out.type === "brush") {
        if (out.width === undefined) out.width = DRAW_WIDTH
    }
    return out
}

// the document a file's value holds, or the first reason it is not a diagram (specs/format.ts, problem)
function read(file: unknown): Reading {
    if (!isObj(file) || file.format !== "diagrammer") return { problem: "not a diagrammer file" }
    if (!isCount(file.version) || file.version < 1) return { problem: "not a diagrammer file" }
    if (file.version > NEWEST) return { problem: `version ${file.version} is newer than this diagrammer` }
    const version: number = file.version
    if (!Array.isArray(file.snapshots) || file.snapshots.length === 0) return { problem: "no snapshots" }
    const snapshots: unknown[] = file.snapshots

    // first: the first element that lacks something it must have
    for (let s = 0; s < snapshots.length; s++) {
        const snap = snapshots[s]
        if (!isObj(snap) || !Array.isArray(snap.elements)) continue
        for (let e = 0; e < snap.elements.length; e++) {
            const el = snap.elements[e]
            if (!isObj(el)) continue
            const lack = lacking(el)
            if (lack !== null) return { problem: `snapshot ${s}, element ${e}: ${lack}` }
        }
    }

    // then: the snapshots and their elements, one by one
    const order: number[] = []
    const names: Record<number, string> = {}
    const files: Record<number, string> = {}
    const by_snapshot: Record<number, Element[]> = {}
    let largest_id = 0
    for (let s = 0; s < snapshots.length; s++) {
        const snap = snapshots[s]
        if (!isObj(snap)) return { problem: `snapshot ${s} is not a snapshot` }
        if (!Array.isArray(snap.elements)) return { problem: `snapshot ${s} has no list of elements` }
        if (!isStr(snap.name)) return { problem: `snapshot ${s} has no name` }
        // version 1: a snapshot's id is its place in the list
        let id = s
        if (version === 2) {
            if (!isCount(snap.id)) return { problem: `snapshot ${s} has no id` }
            id = snap.id
        }
        if (order.includes(id)) return { problem: `the snapshot id ${id} is used twice` }
        // the ids of this snapshot's boxes: what a line's from_box and to_box may name
        const boxes: unknown[] = []
        for (const el of snap.elements) {
            if (isObj(el) && el.type === "box") boxes.push(el.id)
        }
        const elements: Element[] = []
        for (let e = 0; e < snap.elements.length; e++) {
            let el = snap.elements[e]
            if (!isObj(el)) return { problem: `snapshot ${s}, element ${e}: not an element` }
            if (version === 1) {
                const up = upgraded_v1(el)
                if ("problem" in up) return { problem: `snapshot ${s}, element ${e}: ${up.problem}` }
                el = up.el
            }
            el = with_defaults(el)
            if (el.type === "line") {
                // an end that names no box of its own snapshot is read as free
                if (!boxes.includes(el.from_box)) el.from_box = null
                if (!boxes.includes(el.to_box)) el.to_box = null
            }
            const problem = element_problem(el)
            if (problem !== null) return { problem: `snapshot ${s}, element ${e}: ${problem}` }
            if (el.id > largest_id) largest_id = el.id
            // whatever is no field of the type is dropped here
            elements.push(canon_element(el as Element))
        }
        order.push(id)
        names[id] = snap.name
        // what is no path (not there, not a string, blank) is read as no file
        if (isStr(snap.file) && snap.file.trim() !== "") files[id] = snap.file
        by_snapshot[id] = elements
    }

    let state: DocState
    if (version === 1) {
        // a current that is missing is 0, and one past the last snapshot is the last
        let current = 0
        if (file.current !== undefined && file.current !== null) {
            if (!isCount(file.current)) return { problem: "current is not the place of a snapshot" }
            current = Math.min(file.current, snapshots.length - 1)
        }
        let counter = snapshots.length
        if (file.snapCounter !== undefined && file.snapCounter !== null) counter = file.snapCounter
        let next_id = largest_id + 1
        if (file.nextId !== undefined && file.nextId !== null) next_id = file.nextId
        let palette = [...FILE_PALETTE]
        if (file.palette !== undefined && file.palette !== null) palette = file.palette
        state = {
            page: { w: PAGE_W, h: PAGE_H },
            palette,
            snapshots: { order, names, current, counter, files },
            elements: { by_snapshot, next_id },
        }
    } else {
        state = {
            page: file.page,
            palette: file.palette,
            snapshots: { order, names, current: file.current, counter: file.snap_counter, files },
            elements: { by_snapshot, next_id: file.next_id },
        }
    }
    // last: everything else Doc.set_state would refuse (a palette that is none, an id used twice, a counter too low)
    const problem = state_problem(state)
    if (problem !== null) return { problem }
    return { state: canon_state(state) }
}

// -- interface -- //
interface _interface {
    problem(args: { file: DiagramFile }): YldResult<string | null>;
    decode(args: { file: DiagramFile }): YldResult<DocState>;
    encode(args: { state: DocState }): YldResult<string>;
}

export const _muts: string[] = [];

export const _module: _interface = {

    problem(args: { file: DiagramFile }): YldResult<string | null> {
        if (!isObj(args)) return err("problem: args must be { file }")
        const reading = read(args.file)
        if ("problem" in reading) return ok(reading.problem)
        return ok(null)
    },
    /* .returns: null when <file> is a diagram this version reads; otherwise why not, for the user. The first of these that holds: "not a diagrammer file" (not an object, or its format is not "diagrammer", or its version is no number from 1 up); "version <n> is newer than this diagrammer" (a version above 2); "no snapshots" (snapshots is missing, not a list, or empty); "snapshot <s>, element <e>: a <type> without <field>" (an element lacks something it must have: <s> and <e> are places in their lists, counted from 0, the first such element, and <field> the first it lacks in the order id, then as listed in the description; "snapshot 1, element 2: a box without w"). Anything else that keeps it from being a diagram gets a sentence of its own */

    decode(args: { file: DiagramFile }): YldResult<DocState> {
        if (!isObj(args)) return err("decode: args must be { file }")
        const reading = read(args.file)
        if ("problem" in reading) return err(`decode: ${reading.problem}`)
        return ok(reading.state)
    },
    /* .returns: the document <file> holds, a version 1 file upgraded */
    /* .errors: problem(<file>) is not null */

    encode(args: { state: DocState }): YldResult<string> {
        if (!isObj(args)) return err("encode: args must be { state }")
        const problem = state_problem(args.state)
        if (problem !== null) return err(`encode: ${problem}`)
        const state = canon_state(args.state)
        const snapshots = []
        for (const id of state.snapshots.order) {
            // the key "file" only for a snapshot that points at one, after its name
            if (Object.hasOwn(state.snapshots.files, String(id))) {
                snapshots.push({ id, name: state.snapshots.names[id], file: state.snapshots.files[id], elements: state.elements.by_snapshot[id] })
            } else {
                snapshots.push({ id, name: state.snapshots.names[id], elements: state.elements.by_snapshot[id] })
            }
        }
        const file = {
            format: "diagrammer",
            version: NEWEST,
            page: state.page,
            palette: state.palette,
            current: state.snapshots.current,
            snap_counter: state.snapshots.counter,
            next_id: state.elements.next_id,
            snapshots,
        }
        return ok(JSON.stringify(file, null, 1) + "\n")
    },
    /* .returns: the text of a version 2 file holding <state>: JSON indented by one space, ending in a line break. Snapshots in row order, elements in the order added */

}

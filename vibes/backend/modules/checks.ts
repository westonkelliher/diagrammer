// created: 2026-12-09, last_edited: 2026-12-10, author: claude
// The shape checks of the document's data, shared by the modules that take it: Doc (set_state
// checks everything before it changes anything), Format (a file it calls a diagram must be one Doc
// takes), Shapes, Render and Vsj (a whole element). Not a module. Everything is pure: a *_problem
// function gives null for a good value, else what is wrong with it, in words. Also the one piece of
// geometry two modules must agree on without asking each other: arrow_ends (Links.route gives it, and
// Doc.can_connect asks whether there is one: a yld of Doc cannot branch on Links.route's err).
import { isObj, isStr, isBool, isNum, isCount, isPoint, copy } from "./_util.ts"
import { is_hex } from "./color.ts"
import type { Point, Rect } from "./_bezier.ts"
import type { Element } from "./_shapes.ts"
import type { Row, All, DocState, PropName } from "./_doc.ts"

// what a new element starts with (specs/doc.ts state): Doc adds with these, Format fills
// a field a file's element lacks with them
export const DRAW_WIDTH = 6
export const TEXT_SIZE = 38
export const BOX_RADIUS = 6
export const DEFAULT_COLOR = "#000000"

// a new diagram's page and palette (specs/doc.ts): document data, not colors of the application
export const PAGE_W = 1600
export const PAGE_H = 900
// NEW_PALETTE: what a new diagram starts with (Doc): black, white, gray, red, orange, green, blue,
// purple, then two light ones for filling. FILE_PALETTE: what a file without a palette is read
// with (Format): black and white, as v1 had it. A file keeps its palette; no load changes one
export const NEW_PALETTE = ["#000000", "#ffffff", "#6b7280", "#d93a2b", "#c8640a", "#18914a", "#2f7cf6", "#7c4ddb", "#fde9a8", "#cfe0fc"]
export const FILE_PALETTE = ["#000000", "#ffffff"]

// -- the fields of each element type, in the order of specs/shapes.ts -- //
const isSize = (x: unknown): boolean => isNum(x) && x >= 0
const isFill = (x: unknown): boolean => x === "none" || x === "tint" || x === "solid"
const isPointOrNull = (x: unknown): boolean => x === null || isPoint(x)
const isIdOrNull = (x: unknown): boolean => x === null || isCount(x)
// the file a line points at: null, or a path, which is never blank (empty or only whitespace)
export const isFileOrNull = (x: unknown): boolean => x === null || (isStr(x) && x.trim() !== "")
// -- the properties table (specs/doc.ts set_prop; specs/shapes.ts fields) -- //
// which element types have a property, whether a value is of its kind, for a number the range
// set_prop keeps it within, and how the edit pane draws it (kind; options of an enum). In the
// order of the edit pane's fields. Doc.set_prop and Shapes.fields both read it
export type PropKind = "color" | "number" | "enum" | "bool" | "string" | "path";
export type Prop = { types: string[], fits: (value: unknown) => boolean, range: [number, number] | null, kind: PropKind, options: string[] }
export const PROPS: Record<PropName, Prop> = {
    color: { types: ["box", "text", "line", "brush"], fits: is_hex, range: null, kind: "color", options: [] },
    width: { types: ["box", "line", "brush"], fits: isNum, range: [1, 24], kind: "number", options: [] },
    fill: { types: ["box"], fits: isFill, range: null, kind: "enum", options: ["none", "tint", "solid"] },
    radius: { types: ["box"], fits: isNum, range: [0, 60], kind: "number", options: [] },
    dashed: { types: ["box", "line"], fits: isBool, range: null, kind: "bool", options: [] },
    size: { types: ["text"], fits: isNum, range: [8, 120], kind: "number", options: [] },
    bold: { types: ["text"], fits: isBool, range: null, kind: "bool", options: [] },
    label: { types: ["line"], fits: isStr, range: null, kind: "string", options: [] },
    kickback: { types: ["line"], fits: isBool, range: null, kind: "bool", options: [] },
    file: { types: ["line"], fits: isFileOrNull, range: null, kind: "path", options: [] },
}
export const PROP_ORDER = Object.keys(PROPS) as PropName[]

export function isStroke(x: unknown): x is [number, number][] {
    if (!Array.isArray(x)) return false
    for (const p of x) {
        if (!Array.isArray(p) || p.length !== 2 || !isNum(p[0]) || !isNum(p[1])) return false
    }
    return true
}
const isFilledStroke = (x: unknown): boolean => isStroke(x) && x.length > 0

type Field = { key: string, good: (x: unknown) => boolean }
const BOX_FIELDS: Field[] = [
    { key: "id", good: isCount }, { key: "type", good: x => x === "box" },
    { key: "x", good: isNum }, { key: "y", good: isNum }, { key: "w", good: isSize }, { key: "h", good: isSize },
    { key: "color", good: is_hex }, { key: "width", good: isSize }, { key: "fill", good: isFill },
    { key: "radius", good: isSize }, { key: "dashed", good: isBool },
]
const TEXT_FIELDS: Field[] = [
    { key: "id", good: isCount }, { key: "type", good: x => x === "text" },
    { key: "x", good: isNum }, { key: "y", good: isNum }, { key: "text", good: isStr },
    { key: "color", good: is_hex }, { key: "size", good: isSize }, { key: "bold", good: isBool },
]
const LINE_FIELDS: Field[] = [
    { key: "id", good: isCount }, { key: "type", good: x => x === "line" },
    { key: "p0", good: isPoint }, { key: "c1", good: isPoint }, { key: "c2", good: isPoint }, { key: "p3", good: isPoint },
    { key: "color", good: is_hex }, { key: "width", good: isSize },
    { key: "kickback", good: isBool }, { key: "dashed", good: isBool },
    { key: "label", good: isStr }, { key: "label_off", good: isPointOrNull },
    { key: "from_box", good: isIdOrNull }, { key: "to_box", good: isIdOrNull },
    { key: "file", good: isFileOrNull },
]
const BRUSH_FIELDS: Field[] = [
    { key: "id", good: isCount }, { key: "type", good: x => x === "brush" },
    { key: "points", good: isFilledStroke }, { key: "color", good: is_hex }, { key: "width", good: isSize },
]

// the fields of an element type and how a problem calls one of it ("a box": "a <type>", specs/format.ts); null for no such type
function fields_of(type: unknown): { fields: Field[], a: string } | null {
    if (type === "box") return { fields: BOX_FIELDS, a: "a box" }
    else if (type === "text") return { fields: TEXT_FIELDS, a: "a text" }
    else if (type === "line") return { fields: LINE_FIELDS, a: "a line" }
    else if (type === "brush") return { fields: BRUSH_FIELDS, a: "a brush" }
    else return null
}

// why <el> is not a whole element of its type ("a box without w", "a line with a bad color"); null when it is one
export function element_problem(el: unknown): string | null {
    if (!isObj(el)) return "not an element"
    if (el.type === undefined) return "an element without type"
    const of = fields_of(el.type)
    if (of === null) return `an element of the unknown type ${JSON.stringify(el.type)}`
    for (const field of of.fields) {
        if (el[field.key] === undefined) return `${of.a} without ${field.key}`
        if (!field.good(el[field.key])) return `${of.a} with a bad ${field.key}`
    }
    return null
}

// a copy of a whole element holding exactly the fields of its type, in the order of specs/shapes.ts
export function canon_element(el: Element): Element {
    const of = fields_of(el.type)
    if (of === null) return copy(el)
    const out: Record<string, unknown> = {}
    for (const field of of.fields) {
        out[field.key] = copy((el as Record<string, unknown>)[field.key])
    }
    return out as Element
}

// how an err names an element of a list: by its id, or by its place in the list (from 0) when it has none
export function element_name(el: unknown, place: number): string {
    if (isObj(el) && isCount(el.id)) return `element ${el.id}`
    return `the element at place ${place}`
}

// a key of by_snapshot or names: a snapshot id as JSON writes it ("0", "12")
const isIdKey = (key: string): boolean => /^(0|[1-9][0-9]*)$/.test(key)

// why <all> is not the elements of a document (DocState.elements); null when it is
export function all_problem(all: unknown): string | null {
    if (!isObj(all)) return "elements must be { by_snapshot, next_id }"
    if (!isCount(all.next_id)) return "next_id must be a whole number"
    if (!isObj(all.by_snapshot)) return "by_snapshot must be an object of element lists"
    for (const key of Object.keys(all.by_snapshot)) {
        if (!isIdKey(key)) return `${JSON.stringify(key)} is not a snapshot id`
        const list = all.by_snapshot[key]
        if (!Array.isArray(list)) return `snapshot ${key}: its elements are not a list`
        const seen: number[] = []
        for (let i = 0; i < list.length; i++) {
            const el = list[i]
            const problem = element_problem(el)
            if (problem !== null) return `snapshot ${key}, ${element_name(el, i)}: ${problem}`
            if (seen.includes(el.id)) return `snapshot ${key}: the id ${el.id} is used twice`
            if (el.id >= all.next_id) return `snapshot ${key}: the id ${el.id} is not below next_id (${all.next_id})`
            seen.push(el.id)
        }
        // a line's ends are on boxes of its own snapshot (specs/links.ts)
        const boxes: number[] = []
        for (const el of list) {
            if (el.type === "box") boxes.push(el.id)
        }
        for (const el of list) {
            if (el.type !== "line") continue
            if (el.from_box !== null && !boxes.includes(el.from_box)) return `snapshot ${key}, element ${el.id}: its from_box ${el.from_box} is not a box of its snapshot`
            if (el.to_box !== null && !boxes.includes(el.to_box)) return `snapshot ${key}, element ${el.id}: its to_box ${el.to_box} is not a box of its snapshot`
        }
    }
    return null
}

// why <row> is not a row of snapshots (DocState.snapshots); null when it is
export function row_problem(row: unknown): string | null {
    if (!isObj(row)) return "snapshots must be { order, names, current, counter, files }"
    if (!Array.isArray(row.order)) return "order must be a list of snapshot ids"
    if (row.order.length === 0) return "no snapshots"
    if (!isCount(row.counter)) return "the snapshot counter must be a whole number"
    const seen: number[] = []
    for (const id of row.order) {
        if (!isCount(id)) return `${JSON.stringify(id)} is not a snapshot id`
        if (seen.includes(id)) return `the snapshot id ${id} is used twice`
        if (id >= row.counter) return `the snapshot id ${id} is not below the counter (${row.counter})`
        seen.push(id)
    }
    if (!isObj(row.names)) return "names must be an object of names by snapshot id"
    for (const id of row.order) {
        if (!isStr(row.names[id])) return `snapshot ${id} has no name`
    }
    for (const key of Object.keys(row.names)) {
        if (!seen.includes(Number(key)) || !isIdKey(key)) return `a name for ${JSON.stringify(key)}, which is not a snapshot of the row`
    }
    if (!seen.includes(row.current)) return `the current snapshot (${JSON.stringify(row.current)}) is not in the row`
    // the file each snapshot points at (+6): a whole row has files, {} when none points at one
    if (!isObj(row.files)) return "files must be an object of paths by snapshot id"
    for (const key of Object.keys(row.files)) {
        if (!isIdKey(key) || !seen.includes(Number(key))) return `a file for ${JSON.stringify(key)}, which is not a snapshot of the row`
        if (!isStr(row.files[key]) || row.files[key].trim() === "") return `snapshot ${key} points at a file that is no path (blank, or not a string)`
    }
    return null
}

// why <colors> is not a palette (DocState.palette); null when it is
export function palette_problem(colors: unknown): string | null {
    if (!Array.isArray(colors)) return "the palette must be a list of colors"
    if (colors.length === 0) return "the palette is empty"
    for (const color of colors) {
        if (!is_hex(color)) return `the palette color ${JSON.stringify(color)} is not a Hex`
    }
    return null
}

// why <state> is not what Doc.set_state takes; null when it is
export function state_problem(state: unknown): string | null {
    if (!isObj(state)) return "a document must be { page, palette, snapshots, elements }"
    if (!isObj(state.page) || !isNum(state.page.w) || !isNum(state.page.h) || state.page.w <= 0 || state.page.h <= 0) {
        return "the page must be { w, h }, both above 0"
    }
    const palette = palette_problem(state.palette)
    if (palette !== null) return palette
    const row = row_problem(state.snapshots)
    if (row !== null) return row
    const all = all_problem(state.elements)
    if (all !== null) return all
    // the snapshots that have elements are exactly the snapshots of the row
    const order: number[] = state.snapshots.order
    for (const id of order) {
        if (state.elements.by_snapshot[id] === undefined) return `snapshot ${id} has no list of elements`
    }
    for (const key of Object.keys(state.elements.by_snapshot)) {
        if (!order.includes(Number(key))) return `elements for snapshot ${key}, which is not in the row`
    }
    return null
}

// <all> with every element in canonical form (canon_element); <all> must have no all_problem
export function canon_all(all: All): All {
    const by_snapshot: Record<number, Element[]> = {}
    for (const key of Object.keys(all.by_snapshot)) {
        const id = Number(key)
        by_snapshot[id] = all.by_snapshot[id].map(canon_element)
    }
    return { by_snapshot, next_id: all.next_id }
}

// a copy of <row> holding exactly its five members, names and files in the row's order; <row> must have no row_problem
export function canon_row(row: Row): Row {
    const names: Record<number, string> = {}
    for (const id of row.order) names[id] = row.names[id]
    const files: Record<number, string> = {}
    for (const id of row.order) {
        if (Object.hasOwn(row.files, String(id))) files[id] = row.files[id]
    }
    return { order: [...row.order], names, current: row.current, counter: row.counter, files }
}

// a copy of <state> in canonical form; <state> must have no state_problem
export function canon_state(state: DocState): DocState {
    return {
        page: { w: state.page.w, h: state.page.h },
        palette: [...state.palette],
        snapshots: canon_row(state.snapshots),
        elements: canon_all(state.elements),
    }
}

// -- a straight arrow from one rect to another (specs/links.ts, route) -- //
// p0 and p3 of a straight arrow from <from> to <to>: both on the line through the middles of the two
// rects, each 4px outside its own rect's outline, each coordinate rounded to one decimal. null when
// there is no room for it: the middles are not further apart than what the two rects take of that
// line and 8 (they overlap, touch, are less than 8px apart along it, or have one middle)
const ARROW_GAP = 4
export function arrow_ends(from: Rect, to: Rect): Point[] | null {
    const c = { x: from.x + from.w / 2, y: from.y + from.h / 2 }
    const e = { x: to.x + to.w / 2, y: to.y + to.h / 2 }
    const length = Math.hypot(e.x - c.x, e.y - c.y)
    if (length === 0) return null
    const d = { x: (e.x - c.x) / length, y: (e.y - c.y) / length }
    // how far from its middle, going along d, a rect is left: the nearer of its side and its top or bottom
    const leaves = (rect: Rect): number => {
        let t = Infinity
        if (d.x !== 0) t = Math.min(t, rect.w / 2 / Math.abs(d.x))
        if (d.y !== 0) t = Math.min(t, rect.h / 2 / Math.abs(d.y))
        return t
    }
    const t_from = leaves(from)
    const t_to = leaves(to)
    if (!(length > t_from + t_to + 2 * ARROW_GAP)) return null
    const r1 = (v: number): number => Math.round(v * 10) / 10
    return [
        { x: r1(c.x + d.x * (t_from + ARROW_GAP)), y: r1(c.y + d.y * (t_from + ARROW_GAP)) },
        { x: r1(e.x - d.x * (t_to + ARROW_GAP)), y: r1(e.y - d.y * (t_to + ARROW_GAP)) },
    ]
}

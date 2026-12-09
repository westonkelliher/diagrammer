// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// Shared helpers of the backend's modules. Not a module: ce loads `_*.ts` files as modules, except `_util.ts`.
// Everything here is pure.

// -- the grim Result (MODULES.md "grim Result") -- //
export type YldResult<T> = { ok: T } | { err: string }
export type MutResult = YldResult<true>
export const OK: MutResult = { ok: true }
export const ok = <T>(v: T): YldResult<T> => ({ ok: v })
export const err = (text: string): { err: string } => ({ err: text })
export const isErr = <T>(r: YldResult<T>): r is { err: string } => "err" in r
// the ok value of a Result already checked not to be an err
export const val = <T>(r: YldResult<T>): T => (r as { ok: T }).ok

// -- what a value is -- //
export const isObj = (x: unknown): x is Record<string, any> => typeof x === "object" && x !== null && !Array.isArray(x)
export const isStr = (x: unknown): x is string => typeof x === "string"
export const isBool = (x: unknown): x is boolean => typeof x === "boolean"
// a number that is not NaN or an infinity
export const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x)
// an id or a counter: a whole number, 0 or above
export const isCount = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x) && x >= 0
export const isPoint = (x: unknown): x is { x: number, y: number } => isObj(x) && isNum(x.x) && isNum(x.y)
export const isRect = (x: unknown): x is { x: number, y: number, w: number, h: number } =>
    isObj(x) && isNum(x.x) && isNum(x.y) && isNum(x.w) && isNum(x.h)
// a Hex (specs/color.ts): "#rrggbb" or "#rrggbbaa", lowercase
export const isHex = (x: unknown): x is string => typeof x === "string" && /^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(x)
// an array of ids
export function isIdList(x: unknown): x is number[] {
    if (!Array.isArray(x)) return false
    for (const id of x) {
        if (!isCount(id)) return false
    }
    return true
}

// a copy by value of a JSON value
export const copy = <T>(x: T): T => structuredClone(x)

// <ids> with every id once, in the order first given
export function unique(ids: number[]): number[] {
    const out: number[] = []
    for (const id of ids) {
        if (!out.includes(id)) out.push(id)
    }
    return out
}

// "1 element", "3 elements"
export function count_of(n: number, word: string): string {
    if (n === 1) return `1 ${word}`
    return `${n} ${word}s`
}

// -- Vsj helpers (as in grim's stocker: modules/_util.ts) -- //
// RFC 6902 Json Patch: what a Vsj module's get_diff yields and the page applies
export type JsonPatchOp = { op: string, path: string, value?: unknown }
export type JsonPatch = JsonPatchOp[]

// true if <name> is in an `_events` array anywhere under <node>
export function has_event(node: unknown, name: string): boolean {
    if (node === null || typeof node !== "object") return false
    if (Array.isArray(node)) return node.some(n => has_event(n, name))
    const rec = node as Record<string, unknown>
    if (Array.isArray(rec._events) && rec._events.includes(name)) return true
    return Object.values(rec).some(v => has_event(v, name))
}

// RFC 6901 pointer escaping for one path segment
const escape_segment = (key: string): string => key.replace(/~/g, "~0").replace(/\//g, "~1")

// Json Patch from <a> to <b>; recurses into plain objects, treats arrays and
// primitives as leaves (one replace op for the whole value)
export function json_diff(a: unknown, b: unknown, path: string = ""): JsonPatch {
    const a_obj = a !== null && typeof a === "object" && !Array.isArray(a)
    const b_obj = b !== null && typeof b === "object" && !Array.isArray(b)
    if (a_obj && b_obj) {
        const ar = a as Record<string, unknown>
        const br = b as Record<string, unknown>
        const removes: JsonPatch = Object.keys(ar)
            .filter(k => !(k in br))
            .map(k => ({ op: "remove", path: `${path}/${escape_segment(k)}` }))
        const rest: JsonPatch = Object.keys(br).flatMap(k =>
            k in ar
                ? json_diff(ar[k], br[k], `${path}/${escape_segment(k)}`)
                : [{ op: "add", path: `${path}/${escape_segment(k)}`, value: structuredClone(br[k]) }])
        return [...removes, ...rest]
    }
    if (JSON.stringify(a) !== JSON.stringify(b)) return [{ op: "replace", path, value: structuredClone(b) }]
    return []
}

// -- file names -- //
// the last part of <path> without ".json": the name of a diagram's file as the page shows it
export function file_name(path: string): string {
    const parts = path.split("/")
    const last = parts[parts.length - 1]
    if (last.endsWith(".json")) return last.slice(0, last.length - ".json".length)
    return last
}

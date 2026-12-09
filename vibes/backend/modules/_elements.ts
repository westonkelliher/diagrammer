// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// Elements Implementation //// (spec: specs/elements.ts)
// The elements of every snapshot, each list in the order added, and the one id counter of the
// diagram. It checks shapes (checks.ts), not meaning. Its state is in memory.
import { type YldResult, type MutResult, OK, ok, err, isObj, isStr, isCount, isPoint, isRect, isHex, isIdList, copy, unique } from "./_util.ts"
import { DRAW_WIDTH, TEXT_SIZE, BOX_RADIUS, isStroke, element_problem, element_name, canon_element, all_problem, canon_all } from "./checks.ts"
import type { Point, Rect } from "./_bezier.ts"
import type { Hex } from "./_color.ts"

// -- datashapes -- //
export type ElementId = number;
export type SnapshotId = number;
export type Stroke = [number, number][];   // a brush stroke's points, x then y
export type LinePoint = "p0" | "c1" | "c2" | "p3";   // a line runs from p0 (where the drag began) to p3 (the arrow head); c1 and c2 bend it
export type Box = { id: ElementId, type: "box", x: number, y: number, w: number, h: number, color: Hex, width: number, fill: "none" | "tint" | "solid", radius: number, dashed: boolean };
export type Text = { id: ElementId, type: "text", x: number, y: number, text: string, color: Hex, size: number, bold: boolean };
export type Line = {
    id: ElementId, type: "line", p0: Point, c1: Point, c2: Point, p3: Point, color: Hex, width: number,
    kickback: boolean, dashed: boolean,
    label: string,              // "" is no label
    label_off: Point | null,    // the label's position from its anchor on the line; null: beside the line
};
export type Brush = { id: ElementId, type: "brush", points: Stroke, color: Hex, width: number };
export type Element = Box | Text | Line | Brush;
export type All = { by_snapshot: Record<SnapshotId, Element[]>, next_id: ElementId };

// -- state -- //
var by_snapshot: Record<SnapshotId, Element[]> = { 0: [] };   // the snapshot a new diagram starts with (Snapshots) has no elements
var next_id: ElementId = 1;
var last_added: ElementId[] = [];   // the ids the last add_* made
// what a new element starts with (weston's brainstorm: draw width 6px, text bold at size 38)
var draw_width: number = DRAW_WIDTH;
var text_size: number = TEXT_SIZE;
var box_radius: number = BOX_RADIUS;

// -- helpers -- //
// reads state: whether there is a snapshot <snapshot>
function has_snapshot(snapshot: unknown): snapshot is SnapshotId {
    return isCount(snapshot) && by_snapshot[snapshot] !== undefined
}

// reads state: the place of the element <id> in the list of <snapshot>, or -1
function place_of(snapshot: SnapshotId, id: ElementId): number {
    const list = by_snapshot[snapshot]
    for (let i = 0; i < list.length; i++) {
        if (list[i].id === id) return i
    }
    return -1
}

// changes state: <element> goes last in <snapshot> with the next id, and last_added becomes that id
function add(snapshot: SnapshotId, element: Element) {
    element.id = next_id
    next_id += 1
    by_snapshot[snapshot].push(element)
    last_added = [element.id]
}

// -- interface -- //
interface _interface {
    add_box(args: { snapshot: SnapshotId, rect: Rect, color: Hex }): MutResult;
    add_text(args: { snapshot: SnapshotId, at: Point, text: string, color: Hex }): MutResult;
    add_line(args: { snapshot: SnapshotId, p0: Point, c1: Point, c2: Point, p3: Point, color: Hex }): MutResult;
    add_brush(args: { snapshot: SnapshotId, points: Stroke, color: Hex }): MutResult;
    replace(args: { snapshot: SnapshotId, elements: Element[] }): MutResult;
    remove(args: { snapshot: SnapshotId, ids: ElementId[] }): MutResult;
    copy_snapshot(args: { from: SnapshotId, to: SnapshotId }): MutResult;
    set_all(args: { all: All }): MutResult;
    of(args: { snapshot: SnapshotId }): YldResult<Element[]>;
    has(args: { snapshot: SnapshotId, id: ElementId }): YldResult<boolean>;
    get(args: { snapshot: SnapshotId, id: ElementId }): YldResult<Element>;
    last_added(args: null): YldResult<ElementId[]>;
    get_all(args: null): YldResult<All>;
}

export const _muts = ["add_box", "add_text", "add_line", "add_brush", "replace", "remove", "copy_snapshot", "set_all"];

export const _module: _interface = {

    add_box(args: { snapshot: SnapshotId, rect: Rect, color: Hex }): MutResult {
        if (!isObj(args)) return err("add_box: args must be { snapshot, rect, color }")
        if (!has_snapshot(args.snapshot)) return err(`add_box: no snapshot ${JSON.stringify(args.snapshot)}`)
        if (!isRect(args.rect)) return err("add_box: rect must be { x, y, w, h }")
        if (args.rect.w < 0 || args.rect.h < 0) return err("add_box: rect has a negative w or h")
        if (!isHex(args.color)) return err(`add_box: color is not a Hex: ${JSON.stringify(args.color)}`)
        const rect = args.rect
        add(args.snapshot, {
            id: 0, type: "box", x: rect.x, y: rect.y, w: rect.w, h: rect.h, color: args.color,
            width: draw_width, fill: "none", radius: box_radius, dashed: false,
        })
        return OK
    },
    /* .effect: adds a box of <rect> in <color> to <snapshot>, with the next id: width draw_width, radius box_radius, no fill, not dashed. last_added becomes its id */
    /* .details: a box of no size (w or h 0) is taken, and so is a line whose ends are one point: the page does not send a press without a drag */
    /* .errors: no snapshot <snapshot>; <rect> has a negative w or h */

    add_text(args: { snapshot: SnapshotId, at: Point, text: string, color: Hex }): MutResult {
        if (!isObj(args)) return err("add_text: args must be { snapshot, at, text, color }")
        if (!has_snapshot(args.snapshot)) return err(`add_text: no snapshot ${JSON.stringify(args.snapshot)}`)
        if (!isPoint(args.at)) return err("add_text: at must be { x, y }")
        if (!isStr(args.text)) return err("add_text: text must be a string")
        if (args.text.trim() === "") return err("add_text: text is empty or only whitespace")
        if (!isHex(args.color)) return err(`add_text: color is not a Hex: ${JSON.stringify(args.color)}`)
        add(args.snapshot, {
            id: 0, type: "text", x: args.at.x, y: args.at.y, text: args.text, color: args.color,
            size: text_size, bold: true,
        })
        return OK
    },
    /* .effect: adds a text with its top left at <at>: size text_size, bold. last_added becomes its id */
    /* .errors: no snapshot <snapshot>; <text> is empty or only whitespace */

    add_line(args: { snapshot: SnapshotId, p0: Point, c1: Point, c2: Point, p3: Point, color: Hex }): MutResult {
        if (!isObj(args)) return err("add_line: args must be { snapshot, p0, c1, c2, p3, color }")
        if (!has_snapshot(args.snapshot)) return err(`add_line: no snapshot ${JSON.stringify(args.snapshot)}`)
        if (!isPoint(args.p0) || !isPoint(args.c1) || !isPoint(args.c2) || !isPoint(args.p3)) {
            return err("add_line: p0, c1, c2 and p3 must each be { x, y }")
        }
        if (!isHex(args.color)) return err(`add_line: color is not a Hex: ${JSON.stringify(args.color)}`)
        add(args.snapshot, {
            id: 0, type: "line",
            p0: { x: args.p0.x, y: args.p0.y }, c1: { x: args.c1.x, y: args.c1.y },
            c2: { x: args.c2.x, y: args.c2.y }, p3: { x: args.p3.x, y: args.p3.y },
            color: args.color, width: draw_width, kickback: false, dashed: false, label: "", label_off: null,
        })
        return OK
    },
    /* .effect: adds a line: width draw_width, no kickback, not dashed, no label. last_added becomes its id */
    /* .errors: no snapshot <snapshot> */

    add_brush(args: { snapshot: SnapshotId, points: Stroke, color: Hex }): MutResult {
        if (!isObj(args)) return err("add_brush: args must be { snapshot, points, color }")
        if (!has_snapshot(args.snapshot)) return err(`add_brush: no snapshot ${JSON.stringify(args.snapshot)}`)
        if (!isStroke(args.points)) return err("add_brush: points must be a list of [x, y]")
        if (args.points.length === 0) return err("add_brush: points is empty")
        if (!isHex(args.color)) return err(`add_brush: color is not a Hex: ${JSON.stringify(args.color)}`)
        add(args.snapshot, { id: 0, type: "brush", points: copy(args.points), color: args.color, width: draw_width })
        return OK
    },
    /* .effect: adds a brush stroke of <points>: width draw_width. last_added becomes its id */
    /* .errors: no snapshot <snapshot>; <points> is empty */

    replace(args: { snapshot: SnapshotId, elements: Element[] }): MutResult {
        if (!isObj(args)) return err("replace: args must be { snapshot, elements }")
        if (!has_snapshot(args.snapshot)) return err(`replace: no snapshot ${JSON.stringify(args.snapshot)}`)
        if (!Array.isArray(args.elements)) return err("replace: elements must be a list of elements")
        // every check first, so a refused replace changes nothing
        const list = by_snapshot[args.snapshot]
        const seen: ElementId[] = []
        for (let i = 0; i < args.elements.length; i++) {
            const el = args.elements[i]
            const problem = element_problem(el)
            if (problem !== null) return err(`replace: ${element_name(el, i)}: ${problem}`)
            const place = place_of(args.snapshot, el.id)
            if (place === -1) return err(`replace: no element ${el.id} in snapshot ${args.snapshot}`)
            if (list[place].type !== el.type) return err(`replace: element ${el.id} is a ${list[place].type}, not a ${el.type}`)
            if (seen.includes(el.id)) return err(`replace: element ${el.id} is given twice`)
            seen.push(el.id)
        }
        for (const el of args.elements) {
            list[place_of(args.snapshot, el.id)] = canon_element(el)
        }
        return OK
    },
    /* .effect: each of <elements> takes the place of the element of <snapshot> with its id, which keeps its place in the order */
    /* .errors: no snapshot <snapshot>; one of <elements> has an id that is not in <snapshot>, another type than the element it replaces, or is not a whole element of its type */

    remove(args: { snapshot: SnapshotId, ids: ElementId[] }): MutResult {
        if (!isObj(args)) return err("remove: args must be { snapshot, ids }")
        if (!has_snapshot(args.snapshot)) return err(`remove: no snapshot ${JSON.stringify(args.snapshot)}`)
        if (!isIdList(args.ids)) return err("remove: ids must be a list of element ids")
        const ids = unique(args.ids)
        for (const id of ids) {
            if (place_of(args.snapshot, id) === -1) return err(`remove: no element ${id} in snapshot ${args.snapshot}`)
        }
        by_snapshot[args.snapshot] = by_snapshot[args.snapshot].filter(el => !ids.includes(el.id))
        return OK
    },
    /* .effect: takes the elements <ids> out of <snapshot> */
    /* .errors: no snapshot <snapshot>; one of <ids> is not in it */

    copy_snapshot(args: { from: SnapshotId, to: SnapshotId }): MutResult {
        if (!isObj(args)) return err("copy_snapshot: args must be { from, to }")
        if (!has_snapshot(args.from)) return err(`copy_snapshot: no snapshot ${JSON.stringify(args.from)}`)
        if (!isCount(args.to)) return err("copy_snapshot: to must be a snapshot id")
        if (has_snapshot(args.to)) return err(`copy_snapshot: snapshot ${args.to} exists`)
        by_snapshot[args.to] = copy(by_snapshot[args.from])
        return OK
    },
    /* .effect: <to> becomes a snapshot holding a copy of every element of <from>, ids and order kept */
    /* .errors: no snapshot <from>; <to> exists */

    set_all(args: { all: All }): MutResult {
        if (!isObj(args)) return err("set_all: args must be { all }")
        const problem = all_problem(args.all)
        if (problem !== null) return err(`set_all: ${problem}`)
        const all = canon_all(args.all)
        by_snapshot = all.by_snapshot
        next_id = all.next_id
        last_added = []
        return OK
    },
    /* .effect: the elements of every snapshot and next_id become <all>; last_added becomes [] */
    /* .errors: an id is used twice in one snapshot, or is not below next_id; an element is not a whole element of its type */

    /** reading **/

    of(args: { snapshot: SnapshotId }): YldResult<Element[]> {
        if (!isObj(args) || !has_snapshot(args.snapshot)) return err(`of: no snapshot ${JSON.stringify(args?.snapshot)}`)
        return ok(copy(by_snapshot[args.snapshot]))
    },
    /* .returns: copies of the elements of <snapshot>, in the order added */
    /* .errors: no snapshot <snapshot> */

    has(args: { snapshot: SnapshotId, id: ElementId }): YldResult<boolean> {
        if (!isObj(args) || !has_snapshot(args.snapshot)) return ok(false)
        return ok(place_of(args.snapshot, args.id) !== -1)
    },
    /* .returns: whether <snapshot> exists and holds an element <id> */

    get(args: { snapshot: SnapshotId, id: ElementId }): YldResult<Element> {
        if (!isObj(args) || !has_snapshot(args.snapshot)) return err(`get: no snapshot ${JSON.stringify(args?.snapshot)}`)
        const place = place_of(args.snapshot, args.id)
        if (place === -1) return err(`get: no element ${JSON.stringify(args.id)} in snapshot ${args.snapshot}`)
        return ok(copy(by_snapshot[args.snapshot][place]))
    },
    /* .returns: a copy of the element <id> of <snapshot> */
    /* .errors: has(<snapshot>, <id>) is false */

    last_added(args: null): YldResult<ElementId[]> {
        return ok([...last_added])
    },
    /* .returns: state.last_added */

    get_all(args: null): YldResult<All> {
        return ok({ by_snapshot: copy(by_snapshot), next_id })
    },
    /* .returns: a copy of the elements of every snapshot, and next_id */

}

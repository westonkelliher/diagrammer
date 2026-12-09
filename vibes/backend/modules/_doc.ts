// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// Doc Implementation //// (spec: specs/doc.ts)
// The document: one diagram: its page, its palette, its row of snapshots and the elements of each,
// and the rules that span them. Every verb works on the current snapshot unless it names another.
// A verb checks all it can refuse before it changes anything, so a refused verb leaves the document
// as it was and uses up no id. It checks shapes (checks.ts), not meaning. Its state is in memory.
import { type YldResult, type MutResult, OK, ok, err, isErr, val, isObj, isStr, isNum, isCount, isPoint, isRect, isIdList, copy, unique } from "./_util.ts"
import { DRAW_WIDTH, TEXT_SIZE, BOX_RADIUS, PAGE_W, PAGE_H, NEW_PALETTE, isStroke, state_problem, canon_state, canon_row } from "./checks.ts"
import { is_hex } from "./color.ts"
import { _module as Shapes } from "./_shapes.ts"
import type { Point, Rect } from "./_bezier.ts"
import type { Hex, Element, ElementId, LinePoint, Stroke, Size } from "./_shapes.ts"

// -- datashapes -- //
export type SnapshotId = number;
export type SnapshotInfo = { id: SnapshotId, name: string };
export type Row = { order: SnapshotId[], names: Record<SnapshotId, string>, current: SnapshotId, counter: number };   // the row of snapshots: state.order, names, current, counter
export type All = { by_snapshot: Record<SnapshotId, Element[]>, next_id: ElementId };   // the elements of every snapshot: state.by_snapshot, next_id
export type DocState = { page: Size, palette: Hex[], snapshots: Row, elements: All };   // everything a diagram is: what undo restores and what a file holds

// -- state -- //
var page: Size = { w: PAGE_W, h: PAGE_H };
var palette: Hex[] = [...NEW_PALETTE];   // diagram content, not a color of the application: it is not in the theme file
// the row of snapshots
var order: SnapshotId[] = [0];
var names: Record<SnapshotId, string> = { 0: "snapshot_0" };
var current: SnapshotId = 0;
var counter: number = 1;   // the id of the next snapshot, and the number in its name
// the elements
var by_snapshot: Record<SnapshotId, Element[]> = { 0: [] };
var next_id: ElementId = 1;
var last_added: ElementId[] = [];   // the ids the last add_* made
// what a new element starts with (weston's brainstorm: draw width 6px, text bold at size 38)
var draw_width: number = DRAW_WIDTH;
var text_size: number = TEXT_SIZE;
var box_radius: number = BOX_RADIUS;

// -- helpers -- //
// reads state: the place of the element <id> in the current snapshot's list, or -1
function place_of(id: unknown): number {
    const list = by_snapshot[current]
    for (let i = 0; i < list.length; i++) {
        if (list[i].id === id) return i
    }
    return -1
}

// reads state: null when every one of <ids> is in the current snapshot, else the first that is not
function first_missing(ids: ElementId[]): ElementId | null {
    for (const id of ids) {
        if (place_of(id) === -1) return id
    }
    return null
}

// reads state: the place in the current snapshot of the element <id>, which must be a <type>
// ("box", "text", "line"). <proto> is the proto asking, for the err
function place_of_type(proto: string, id: unknown, type: string): YldResult<number> {
    if (!isCount(id)) return err(`${proto}: id must be an element id`)
    const place = place_of(id)
    if (place === -1 || by_snapshot[current][place].type !== type) return err(`${proto}: ${id} is not a ${type} of the current snapshot`)
    return ok(place)
}

// changes state: <element> goes last in the current snapshot with the next id, and last_added becomes that id
function add(element: Element) {
    element.id = next_id
    next_id += 1
    by_snapshot[current].push(element)
    last_added = [element.id]
}

// changes state: the whole document becomes <state>, which must have no state_problem; last_added becomes []
function put_state(state: DocState) {
    const fresh = canon_state(state)
    page = fresh.page
    palette = fresh.palette
    order = fresh.snapshots.order
    names = fresh.snapshots.names
    current = fresh.snapshots.current
    counter = fresh.snapshots.counter
    by_snapshot = fresh.elements.by_snapshot
    next_id = fresh.elements.next_id
    last_added = []
}

// -- interface -- //
interface _interface {
    add_box(args: { rect: Rect, color: Hex }): MutResult;
    add_text(args: { at: Point, text: string, color: Hex }): MutResult;
    add_line(args: { p0: Point, p3: Point, color: Hex }): MutResult;
    add_brush(args: { points: Stroke, color: Hex }): MutResult;
    move(args: { ids: ElementId[], dx: number, dy: number }): MutResult;
    resize_box(args: { id: ElementId, rect: Rect }): MutResult;
    set_line_point(args: { id: ElementId, point: LinePoint, to: Point }): MutResult;
    set_text(args: { id: ElementId, text: string }): MutResult;
    remove(args: { ids: ElementId[] }): MutResult;
    new_snapshot(args: null): MutResult;
    select_snapshot(args: { id: SnapshotId }): MutResult;
    reset(args: null): MutResult;
    set_state(args: { state: DocState }): MutResult;
    get_state(args: null): YldResult<DocState>;
    elements(args: null): YldResult<Element[]>;
    elements_of(args: { snapshot: SnapshotId }): YldResult<Element[]>;
    has_element(args: { id: ElementId }): YldResult<boolean>;
    type_of(args: { id: ElementId }): YldResult<string>;
    ids_touching(args: { rect: Rect }): YldResult<ElementId[]>;
    last_added(args: null): YldResult<ElementId[]>;
    snapshots(args: null): YldResult<SnapshotInfo[]>;
    current_snapshot(args: null): YldResult<SnapshotId>;
    has_snapshot(args: { id: SnapshotId }): YldResult<boolean>;
    palette(args: null): YldResult<Hex[]>;
    page(args: null): YldResult<Size>;
}

export const _muts = [
    "add_box", "add_text", "add_line", "add_brush", "move", "resize_box", "set_line_point", "set_text", "remove",
    "new_snapshot", "select_snapshot", "reset", "set_state",
];

export const _module: _interface = {

    /** elements of the current snapshot **/
    // an element that is changed keeps its id and its place in the order; a refused verb uses up no id

    add_box(args: { rect: Rect, color: Hex }): MutResult {
        if (!isObj(args)) return err("add_box: args must be { rect, color }")
        if (!isRect(args.rect)) return err("add_box: rect must be { x, y, w, h }")
        if (args.rect.w < 0 || args.rect.h < 0) return err("add_box: rect has a negative w or h")
        if (!is_hex(args.color)) return err(`add_box: color is not a Hex: ${JSON.stringify(args.color)}`)
        const rect = args.rect
        add({
            id: 0, type: "box", x: rect.x, y: rect.y, w: rect.w, h: rect.h, color: args.color,
            width: draw_width, fill: "none", radius: box_radius, dashed: false,
        })
        return OK
    },
    /* .effect: adds a box of <rect> in <color>, with the next id: width draw_width, radius box_radius, no fill, not dashed. last_added becomes its id */
    /* .details: a box of no size (w or h 0) is taken, and so is a line whose ends are one point: the page does not send a press without a drag */
    /* .errors: <rect> has a negative w or h */

    add_text(args: { at: Point, text: string, color: Hex }): MutResult {
        if (!isObj(args)) return err("add_text: args must be { at, text, color }")
        if (!isPoint(args.at)) return err("add_text: at must be { x, y }")
        if (!isStr(args.text)) return err("add_text: text must be a string")
        if (args.text.trim() === "") return err("add_text: text is empty or only whitespace")
        if (!is_hex(args.color)) return err(`add_text: color is not a Hex: ${JSON.stringify(args.color)}`)
        add({
            id: 0, type: "text", x: args.at.x, y: args.at.y, text: args.text, color: args.color,
            size: text_size, bold: true,
        })
        return OK
    },
    /* .effect: adds a text with its top left at <at>, with the next id: size text_size, bold. last_added becomes its id */
    /* .errors: <text> is empty or only whitespace */

    add_line(args: { p0: Point, p3: Point, color: Hex }): MutResult {
        if (!isObj(args)) return err("add_line: args must be { p0, p3, color }")
        const straight = Shapes.straight({ p0: args.p0, p3: args.p3 })
        if (isErr(straight)) return straight
        if (!is_hex(args.color)) return err(`add_line: color is not a Hex: ${JSON.stringify(args.color)}`)
        const curve = val(straight)
        add({
            id: 0, type: "line", p0: curve.p0, c1: curve.c1, c2: curve.c2, p3: curve.p3,
            color: args.color, width: draw_width, kickback: false, dashed: false, label: "", label_off: null,
        })
        return OK
    },
    /* .effect: adds a straight line from <p0> to <p3> (Shapes.straight), with the next id: width draw_width, no kickback, not dashed, no label. last_added becomes its id */

    add_brush(args: { points: Stroke, color: Hex }): MutResult {
        if (!isObj(args) || !isStroke(args.points)) return err("add_brush: points must be a list of [x, y]")
        if (args.points.length === 0) return err("add_brush: points is empty")
        if (!is_hex(args.color)) return err(`add_brush: color is not a Hex: ${JSON.stringify(args.color)}`)
        const simplified = Shapes.simplified({ points: args.points })
        if (isErr(simplified)) return simplified
        add({ id: 0, type: "brush", points: val(simplified), color: args.color, width: draw_width })
        return OK
    },
    /* .effect: adds a brush stroke of Shapes.simplified(<points>), with the next id: width draw_width. last_added becomes its id */
    /* .errors: <points> is empty */

    move(args: { ids: ElementId[], dx: number, dy: number }): MutResult {
        if (!isObj(args) || !isIdList(args.ids)) return err("move: ids must be a list of element ids")
        if (args.ids.length === 0) return err("move: ids is empty")
        if (!isNum(args.dx) || !isNum(args.dy)) return err("move: dx and dy must be numbers")
        const ids = unique(args.ids)
        const missing = first_missing(ids)
        if (missing !== null) return err(`move: no element ${missing} in the current snapshot`)
        // every element is shifted before any is put back, so a refused move changes nothing
        const list = by_snapshot[current]
        const moved: Element[] = []
        for (const id of ids) {
            const shifted = Shapes.moved({ element: list[place_of(id)], dx: args.dx, dy: args.dy })
            if (isErr(shifted)) return shifted
            moved.push(val(shifted))
        }
        for (const el of moved) {
            list[place_of(el.id)] = el
        }
        return OK
    },
    /* .effect: shifts the elements <ids> by <dx>, <dy> (Shapes.moved) */
    /* .errors: one of <ids> is not in the current snapshot; <ids> is empty */

    resize_box(args: { id: ElementId, rect: Rect }): MutResult {
        if (!isObj(args)) return err("resize_box: args must be { id, rect }")
        const place = place_of_type("resize_box", args.id, "box")
        if (isErr(place)) return place
        if (!isRect(args.rect)) return err("resize_box: rect must be { x, y, w, h }")
        if (args.rect.w < 0 || args.rect.h < 0) return err("resize_box: rect has a negative w or h")
        const box = by_snapshot[current][val(place)]
        if (box.type !== "box") return err(`resize_box: ${args.id} is not a box of the current snapshot`)
        box.x = args.rect.x
        box.y = args.rect.y
        box.w = args.rect.w
        box.h = args.rect.h
        return OK
    },
    /* .effect: the box <id> gets <rect> */
    /* .errors: <id> is not a box of the current snapshot; <rect> has a negative w or h */

    set_line_point(args: { id: ElementId, point: LinePoint, to: Point }): MutResult {
        if (!isObj(args)) return err("set_line_point: args must be { id, point, to }")
        const place = place_of_type("set_line_point", args.id, "line")
        if (isErr(place)) return place
        const line = by_snapshot[current][val(place)]
        if (line.type !== "line") return err(`set_line_point: ${args.id} is not a line of the current snapshot`)
        const bent = Shapes.with_point({ line, point: args.point, to: args.to })
        if (isErr(bent)) return bent
        by_snapshot[current][val(place)] = val(bent)
        return OK
    },
    /* .effect: the line <id> becomes Shapes.with_point(line, <point>, <to>) */
    /* .errors: <id> is not a line of the current snapshot */

    set_text(args: { id: ElementId, text: string }): MutResult {
        if (!isObj(args)) return err("set_text: args must be { id, text }")
        const place = place_of_type("set_text", args.id, "text")
        if (isErr(place)) return place
        if (!isStr(args.text)) return err("set_text: text must be a string")
        const text = by_snapshot[current][val(place)]
        if (text.type !== "text") return err(`set_text: ${args.id} is not a text of the current snapshot`)
        if (args.text.trim() === "") {
            by_snapshot[current].splice(val(place), 1)
        } else {
            text.text = args.text
        }
        return OK
    },
    /* .effect: the text <id> gets <text>; an empty or all-whitespace <text> removes it */
    /* .errors: <id> is not a text of the current snapshot */

    remove(args: { ids: ElementId[] }): MutResult {
        if (!isObj(args) || !isIdList(args.ids)) return err("remove: ids must be a list of element ids")
        if (args.ids.length === 0) return err("remove: ids is empty")
        const ids = args.ids
        const missing = first_missing(ids)
        if (missing !== null) return err(`remove: no element ${missing} in the current snapshot`)
        by_snapshot[current] = by_snapshot[current].filter(el => !ids.includes(el.id))
        return OK
    },
    /* .effect: takes the elements <ids> out of the current snapshot, and of no other; their ids are never used again */
    /* .errors: one of <ids> is not in the current snapshot; <ids> is empty */

    /** snapshots **/

    new_snapshot(args: null): MutResult {
        const id = counter
        order.push(id)
        names[id] = `snapshot_${id}`
        by_snapshot[id] = copy(by_snapshot[current])
        current = id
        counter += 1
        return OK
    },
    /* .effect: a new snapshot with id counter and name "snapshot_<counter>" goes last in the row, holding a copy of every element of the current one (ids and order kept), and becomes current; counter goes up by 1 */
    /* .details: a copy: a change in one snapshot is not a change in the other */

    select_snapshot(args: { id: SnapshotId }): MutResult {
        if (!isObj(args) || !isCount(args.id) || !order.includes(args.id)) return err(`select_snapshot: no snapshot ${JSON.stringify(args?.id)}`)
        current = args.id
        return OK
    },
    /* .effect: <id> becomes current */
    /* .errors: no snapshot <id> */

    /** the whole document **/

    reset(args: null): MutResult {
        put_state({
            page: { w: PAGE_W, h: PAGE_H },
            palette: NEW_PALETTE,
            snapshots: { order: [0], names: { 0: "snapshot_0" }, current: 0, counter: 1 },
            elements: { by_snapshot: { 0: [] }, next_id: 1 },
        })
        return OK
    },
    /* .effect: the document becomes a new diagram, the starting state: one empty snapshot "snapshot_0", black and white, ids from 1, last_added [] */

    set_state(args: { state: DocState }): MutResult {
        if (!isObj(args)) return err("set_state: args must be { state }")
        // everything that can be refused is checked before anything changes
        const problem = state_problem(args.state)
        if (problem !== null) return err(`set_state: ${problem}`)
        put_state(args.state)
        return OK
    },
    /* .effect: the document becomes <state>, taken as it is (the row in any order, its ids need not be 0..n); last_added becomes []. What is added next takes its counters (snapshots.counter, elements.next_id) */
    /* .errors: nothing changes when anything is refused. <state.palette> is empty, or one of its colors is not a Hex. <state.snapshots>: order is empty or has an id twice; names does not have exactly the ids of order; current is not in order; an id is not below counter. <state.elements>: its snapshots are not exactly those of the row; an id is used twice in one snapshot (the same id in two snapshots is how a copied snapshot is), or is not below next_id; an element is not a whole element of its type (specs/shapes.ts) */

    get_state(args: null): YldResult<DocState> {
        return ok({
            page: { w: page.w, h: page.h },
            palette: [...palette],
            snapshots: canon_row({ order, names, current, counter }),
            elements: { by_snapshot: copy(by_snapshot), next_id },
        })
    },
    /* .returns: a copy of the whole document */

    /** reading **/

    elements(args: null): YldResult<Element[]> {
        return ok(copy(by_snapshot[current]))
    },
    /* .returns: copies of the elements of the current snapshot, in the order added */

    elements_of(args: { snapshot: SnapshotId }): YldResult<Element[]> {
        if (!isObj(args) || !isCount(args.snapshot) || !order.includes(args.snapshot)) return err(`elements_of: no snapshot ${JSON.stringify(args?.snapshot)}`)
        return ok(copy(by_snapshot[args.snapshot]))
    },
    /* .returns: copies of the elements of <snapshot>, in the order added */
    /* .errors: no snapshot <snapshot> */

    has_element(args: { id: ElementId }): YldResult<boolean> {
        if (!isObj(args)) return ok(false)
        return ok(place_of(args.id) !== -1)
    },
    /* .returns: whether the current snapshot holds an element <id> */

    type_of(args: { id: ElementId }): YldResult<string> {
        if (!isObj(args)) return err("type_of: args must be { id }")
        const place = place_of(args.id)
        if (place === -1) return err(`type_of: no element ${JSON.stringify(args.id)} in the current snapshot`)
        return ok(by_snapshot[current][place].type)
    },
    /* .returns: the type of the element <id> of the current snapshot: "box", "text", "line" or "brush" */
    /* .errors: has_element(<id>) is false */

    ids_touching(args: { rect: Rect }): YldResult<ElementId[]> {
        if (!isObj(args) || !isRect(args.rect)) return err("ids_touching: rect must be { x, y, w, h }")
        const ids: ElementId[] = []
        for (const el of by_snapshot[current]) {
            const touches = Shapes.touches({ element: el, rect: args.rect })
            if (isErr(touches)) return touches
            if (val(touches)) ids.push(el.id)
        }
        return ok(ids)
    },
    /* .returns: the ids of the elements of the current snapshot that a marquee <rect> selects (Shapes.touches), in the order added */

    last_added(args: null): YldResult<ElementId[]> {
        return ok([...last_added])
    },
    /* .returns: state.last_added */

    snapshots(args: null): YldResult<SnapshotInfo[]> {
        const out: SnapshotInfo[] = []
        for (const id of order) {
            out.push({ id, name: names[id] })
        }
        return ok(out)
    },
    /* .returns: id and name of every snapshot, in row order */

    current_snapshot(args: null): YldResult<SnapshotId> {
        return ok(current)
    },
    /* .returns: state.current */

    has_snapshot(args: { id: SnapshotId }): YldResult<boolean> {
        if (!isObj(args)) return ok(false)
        return ok(order.includes(args.id))
    },
    /* .returns: whether there is a snapshot <id> */

    palette(args: null): YldResult<Hex[]> {
        return ok([...palette])
    },
    /* .returns: the palette, in order */

    page(args: null): YldResult<Size> {
        return ok({ w: page.w, h: page.h })
    },
    /* .returns: state.page */

}

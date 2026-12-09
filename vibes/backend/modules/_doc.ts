// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// Doc Implementation //// (spec: specs/doc.ts)
// The document: one diagram with its snapshots, their elements and its palette, and the rules that
// span them. Every verb works on the current snapshot unless it names another. A verb checks all
// it can refuse before it changes anything, so a refused verb leaves the document as it was. Its
// own state is the page size; the rest is its children's.
import { type YldResult, type MutResult, OK, ok, err, isErr, val, isObj, isStr, isNum, isCount, isRect, isIdList, unique } from "./_util.ts"
import { PAGE_W, PAGE_H, NEW_PALETTE, isStroke, state_problem } from "./checks.ts"
import { _module as Elements } from "./_elements.ts"
import { _module as Snapshots } from "./_snapshots.ts"
import { _module as Palette } from "./_palette.ts"
import { _module as Shapes } from "./_shapes.ts"
import type { Point, Rect } from "./_bezier.ts"
import type { Hex } from "./_color.ts"
import type { Element, ElementId, SnapshotId, LinePoint, Stroke, All } from "./_elements.ts"
import type { SnapshotInfo, Row } from "./_snapshots.ts"

// -- datashapes -- //
export type Size = { w: number, h: number };
export type DocState = { page: Size, palette: Hex[], snapshots: Row, elements: All };   // everything a diagram is: what undo restores and what a file holds

// -- state -- //
var page: Size = { w: PAGE_W, h: PAGE_H };

// -- helpers -- //
// reads state: the element <id> of the current snapshot, which must be a <type> ("box", "text", "line").
// <proto> is the proto asking, for the err
function element_of_type(proto: string, id: unknown, type: string): YldResult<Element> {
    const cur = Snapshots.current(null)
    if (isErr(cur)) return cur
    if (!isCount(id)) return err(`${proto}: id must be an element id`)
    const has = Elements.has({ snapshot: val(cur), id })
    if (isErr(has)) return has
    if (!val(has)) return err(`${proto}: ${id} is not a ${type} of the current snapshot`)
    const el = Elements.get({ snapshot: val(cur), id })
    if (isErr(el)) return el
    if (val(el).type !== type) return err(`${proto}: ${id} is not a ${type} of the current snapshot`)
    return el
}

// reads state: null when every one of <ids> is in the current snapshot, else the first that is not
function first_missing(snapshot: SnapshotId, ids: ElementId[]): YldResult<ElementId | null> {
    for (const id of ids) {
        const has = Elements.has({ snapshot, id })
        if (isErr(has)) return has
        if (!val(has)) return ok(id)
    }
    return ok(null)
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

    add_box(args: { rect: Rect, color: Hex }): MutResult {
        if (!isObj(args)) return err("add_box: args must be { rect, color }")
        const cur = Snapshots.current(null)
        if (isErr(cur)) return cur
        return Elements.add_box({ snapshot: val(cur), rect: args.rect, color: args.color })
    },
    /* .effect: adds a box (Elements.add_box) */
    /* .errors: what Elements.add_box refuses */

    add_text(args: { at: Point, text: string, color: Hex }): MutResult {
        if (!isObj(args)) return err("add_text: args must be { at, text, color }")
        const cur = Snapshots.current(null)
        if (isErr(cur)) return cur
        return Elements.add_text({ snapshot: val(cur), at: args.at, text: args.text, color: args.color })
    },
    /* .effect: adds a text (Elements.add_text) */
    /* .errors: what Elements.add_text refuses */

    add_line(args: { p0: Point, p3: Point, color: Hex }): MutResult {
        if (!isObj(args)) return err("add_line: args must be { p0, p3, color }")
        const cur = Snapshots.current(null)
        if (isErr(cur)) return cur
        const straight = Shapes.straight({ p0: args.p0, p3: args.p3 })
        if (isErr(straight)) return straight
        const curve = val(straight)
        return Elements.add_line({ snapshot: val(cur), p0: curve.p0, c1: curve.c1, c2: curve.c2, p3: curve.p3, color: args.color })
    },
    /* .effect: adds a straight line from <p0> to <p3> (Shapes.straight, Elements.add_line) */

    add_brush(args: { points: Stroke, color: Hex }): MutResult {
        if (!isObj(args) || !isStroke(args.points)) return err("add_brush: points must be a list of [x, y]")
        if (args.points.length === 0) return err("add_brush: points is empty")
        const cur = Snapshots.current(null)
        if (isErr(cur)) return cur
        const simplified = Shapes.simplified({ points: args.points })
        if (isErr(simplified)) return simplified
        return Elements.add_brush({ snapshot: val(cur), points: val(simplified), color: args.color })
    },
    /* .effect: adds a brush stroke of Shapes.simplified(<points>) */
    /* .errors: <points> is empty */

    move(args: { ids: ElementId[], dx: number, dy: number }): MutResult {
        if (!isObj(args) || !isIdList(args.ids)) return err("move: ids must be a list of element ids")
        if (args.ids.length === 0) return err("move: ids is empty")
        if (!isNum(args.dx) || !isNum(args.dy)) return err("move: dx and dy must be numbers")
        const cur = Snapshots.current(null)
        if (isErr(cur)) return cur
        const snapshot = val(cur)
        const ids = unique(args.ids)
        const missing = first_missing(snapshot, ids)
        if (isErr(missing)) return missing
        if (val(missing) !== null) return err(`move: no element ${val(missing)} in the current snapshot`)
        const moved: Element[] = []
        for (const id of ids) {
            const el = Elements.get({ snapshot, id })
            if (isErr(el)) return el
            const shifted = Shapes.moved({ element: val(el), dx: args.dx, dy: args.dy })
            if (isErr(shifted)) return shifted
            moved.push(val(shifted))
        }
        return Elements.replace({ snapshot, elements: moved })
    },
    /* .effect: shifts the elements <ids> by <dx>, <dy> (Shapes.moved) */
    /* .errors: one of <ids> is not in the current snapshot; <ids> is empty */

    resize_box(args: { id: ElementId, rect: Rect }): MutResult {
        if (!isObj(args)) return err("resize_box: args must be { id, rect }")
        const found = element_of_type("resize_box", args.id, "box")
        if (isErr(found)) return found
        const box = val(found)
        if (box.type !== "box") return err(`resize_box: ${args.id} is not a box of the current snapshot`)
        if (!isRect(args.rect)) return err("resize_box: rect must be { x, y, w, h }")
        if (args.rect.w < 0 || args.rect.h < 0) return err("resize_box: rect has a negative w or h")
        box.x = args.rect.x
        box.y = args.rect.y
        box.w = args.rect.w
        box.h = args.rect.h
        const cur = Snapshots.current(null)
        if (isErr(cur)) return cur
        return Elements.replace({ snapshot: val(cur), elements: [box] })
    },
    /* .effect: the box <id> gets <rect> */
    /* .errors: <id> is not a box of the current snapshot; <rect> has a negative w or h */

    set_line_point(args: { id: ElementId, point: LinePoint, to: Point }): MutResult {
        if (!isObj(args)) return err("set_line_point: args must be { id, point, to }")
        const found = element_of_type("set_line_point", args.id, "line")
        if (isErr(found)) return found
        const line = val(found)
        if (line.type !== "line") return err(`set_line_point: ${args.id} is not a line of the current snapshot`)
        const bent = Shapes.with_point({ line, point: args.point, to: args.to })
        if (isErr(bent)) return bent
        const cur = Snapshots.current(null)
        if (isErr(cur)) return cur
        return Elements.replace({ snapshot: val(cur), elements: [val(bent)] })
    },
    /* .effect: the line <id> becomes Shapes.with_point(line, <point>, <to>) */
    /* .errors: <id> is not a line of the current snapshot */

    set_text(args: { id: ElementId, text: string }): MutResult {
        if (!isObj(args)) return err("set_text: args must be { id, text }")
        const found = element_of_type("set_text", args.id, "text")
        if (isErr(found)) return found
        const text = val(found)
        if (text.type !== "text") return err(`set_text: ${args.id} is not a text of the current snapshot`)
        if (!isStr(args.text)) return err("set_text: text must be a string")
        const cur = Snapshots.current(null)
        if (isErr(cur)) return cur
        if (args.text.trim() === "") {
            return Elements.remove({ snapshot: val(cur), ids: [text.id] })
        }
        text.text = args.text
        return Elements.replace({ snapshot: val(cur), elements: [text] })
    },
    /* .effect: the text <id> gets <text>; an empty or all-whitespace <text> removes it */
    /* .errors: <id> is not a text of the current snapshot */

    remove(args: { ids: ElementId[] }): MutResult {
        if (!isObj(args) || !isIdList(args.ids)) return err("remove: ids must be a list of element ids")
        if (args.ids.length === 0) return err("remove: ids is empty")
        const cur = Snapshots.current(null)
        if (isErr(cur)) return cur
        const missing = first_missing(val(cur), args.ids)
        if (isErr(missing)) return missing
        if (val(missing) !== null) return err(`remove: no element ${val(missing)} in the current snapshot`)
        return Elements.remove({ snapshot: val(cur), ids: args.ids })
    },
    /* .effect: takes the elements <ids> out of the current snapshot */
    /* .errors: one of <ids> is not in the current snapshot; <ids> is empty */

    /** snapshots **/

    new_snapshot(args: null): MutResult {
        const from = Snapshots.current(null)
        if (isErr(from)) return from
        const added = Snapshots.add(null)
        if (isErr(added)) return added
        const to = Snapshots.current(null)
        if (isErr(to)) return to
        return Elements.copy_snapshot({ from: val(from), to: val(to) })
    },
    /* .effect: a new snapshot, last in the row, holding a copy of the current one's elements, becomes current (Snapshots.add, Elements.copy_snapshot) */

    select_snapshot(args: { id: SnapshotId }): MutResult {
        if (!isObj(args)) return err("select_snapshot: args must be { id }")
        const has = Snapshots.has({ id: args.id })
        if (isErr(has)) return has
        if (!val(has)) return err(`select_snapshot: no snapshot ${JSON.stringify(args.id)}`)
        return Snapshots.select({ id: args.id })
    },
    /* .effect: <id> becomes current */
    /* .errors: no snapshot <id> */

    /** the whole document **/

    reset(args: null): MutResult {
        const row = Snapshots.set_all({ row: { order: [0], names: { 0: "snapshot_0" }, current: 0, counter: 1 } })
        if (isErr(row)) return row
        const all = Elements.set_all({ all: { by_snapshot: { 0: [] }, next_id: 1 } })
        if (isErr(all)) return all
        const colors = Palette.set_all({ colors: [...NEW_PALETTE] })
        if (isErr(colors)) return colors
        page = { w: PAGE_W, h: PAGE_H }
        return OK
    },
    /* .effect: the document becomes a new diagram: one empty snapshot "snapshot_0", black and white, ids from 1 */

    set_state(args: { state: DocState }): MutResult {
        if (!isObj(args)) return err("set_state: args must be { state }")
        // everything the three children would refuse is checked here first, so a refused state changes none of them
        const problem = state_problem(args.state)
        if (problem !== null) return err(`set_state: ${problem}`)
        const state = args.state
        const row = Snapshots.set_all({ row: state.snapshots })
        if (isErr(row)) return row
        const all = Elements.set_all({ all: state.elements })
        if (isErr(all)) return all
        const colors = Palette.set_all({ colors: state.palette })
        if (isErr(colors)) return colors
        page = { w: state.page.w, h: state.page.h }
        return OK
    },
    /* .effect: the document becomes <state> */
    /* .errors: what Snapshots.set_all, Elements.set_all and Palette.set_all refuse; the snapshots of <state.elements> are not exactly those of <state.snapshots> */

    get_state(args: null): YldResult<DocState> {
        const colors = Palette.colors(null)
        if (isErr(colors)) return colors
        const row = Snapshots.get_all(null)
        if (isErr(row)) return row
        const all = Elements.get_all(null)
        if (isErr(all)) return all
        return ok({ page: { w: page.w, h: page.h }, palette: val(colors), snapshots: val(row), elements: val(all) })
    },
    /* .returns: a copy of the whole document */

    /** reading **/

    elements(args: null): YldResult<Element[]> {
        const cur = Snapshots.current(null)
        if (isErr(cur)) return cur
        return Elements.of({ snapshot: val(cur) })
    },
    /* .returns: the elements of the current snapshot, in the order added */

    elements_of(args: { snapshot: SnapshotId }): YldResult<Element[]> {
        if (!isObj(args)) return err("elements_of: args must be { snapshot }")
        const has = Snapshots.has({ id: args.snapshot })
        if (isErr(has)) return has
        if (!val(has)) return err(`elements_of: no snapshot ${JSON.stringify(args.snapshot)}`)
        return Elements.of({ snapshot: args.snapshot })
    },
    /* .returns: the elements of <snapshot>, in the order added */
    /* .errors: no snapshot <snapshot> */

    has_element(args: { id: ElementId }): YldResult<boolean> {
        if (!isObj(args)) return ok(false)
        const cur = Snapshots.current(null)
        if (isErr(cur)) return cur
        return Elements.has({ snapshot: val(cur), id: args.id })
    },
    /* .returns: whether the current snapshot holds an element <id> */

    type_of(args: { id: ElementId }): YldResult<string> {
        if (!isObj(args)) return err("type_of: args must be { id }")
        const cur = Snapshots.current(null)
        if (isErr(cur)) return cur
        const has = Elements.has({ snapshot: val(cur), id: args.id })
        if (isErr(has)) return has
        if (!val(has)) return err(`type_of: no element ${JSON.stringify(args.id)} in the current snapshot`)
        const el = Elements.get({ snapshot: val(cur), id: args.id })
        if (isErr(el)) return el
        return ok(val(el).type)
    },
    /* .returns: the type of the element <id> of the current snapshot: "box", "text", "line" or "brush" */
    /* .errors: has_element(<id>) is false */

    ids_touching(args: { rect: Rect }): YldResult<ElementId[]> {
        if (!isObj(args) || !isRect(args.rect)) return err("ids_touching: rect must be { x, y, w, h }")
        const cur = Snapshots.current(null)
        if (isErr(cur)) return cur
        const elements = Elements.of({ snapshot: val(cur) })
        if (isErr(elements)) return elements
        const ids: ElementId[] = []
        for (const el of val(elements)) {
            const touches = Shapes.touches({ element: el, rect: args.rect })
            if (isErr(touches)) return touches
            if (val(touches)) ids.push(el.id)
        }
        return ok(ids)
    },
    /* .returns: the ids of the elements of the current snapshot that a marquee <rect> selects (Shapes.touches), in the order added */

    last_added(args: null): YldResult<ElementId[]> {
        return Elements.last_added(null)
    },
    /* .returns: the ids the last add_*, put_copies or connect made (Elements.last_added) */

    snapshots(args: null): YldResult<SnapshotInfo[]> {
        return Snapshots.list(null)
    },
    /* .returns: Snapshots.list() */

    current_snapshot(args: null): YldResult<SnapshotId> {
        return Snapshots.current(null)
    },
    /* .returns: Snapshots.current() */

    has_snapshot(args: { id: SnapshotId }): YldResult<boolean> {
        if (!isObj(args)) return ok(false)
        return Snapshots.has({ id: args.id })
    },
    /* .returns: Snapshots.has(<id>) */

    palette(args: null): YldResult<Hex[]> {
        return Palette.colors(null)
    },
    /* .returns: Palette.colors() */

    page(args: null): YldResult<Size> {
        return ok({ w: page.w, h: page.h })
    },
    /* .returns: state.page */

}

// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// Doc Implementation //// (spec: specs/doc.ts)
// The document: one diagram: its page, its palette, its row of snapshots and the elements of each,
// and the rules that span them. Every verb works on the current snapshot unless it names another.
// A verb checks all it can refuse before it changes anything, so a refused verb leaves the document
// as it was and uses up no id. It checks shapes (checks.ts), not meaning. Its state is in memory.
// Lines know their boxes: a line carries the box each of its ends is on (from_box, to_box), and Doc
// keeps the two right with Links inside the verb that changes a box or a line. "The lines are linked
// again" (relinked): every line of the snapshot becomes Links.linked(line, [], its boxes).
// Properties: set_prop is the one way to change a property of an element once it is drawn; the
// table (PROPS) says which types have a property and what fits it.
import { type YldResult, type MutResult, OK, ok, err, isErr, val, isObj, isStr, isBool, isNum, isCount, isPoint, isRect, isIdList, copy, unique } from "./_util.ts"
import { DRAW_WIDTH, TEXT_SIZE, BOX_RADIUS, PAGE_W, PAGE_H, NEW_PALETTE, isStroke, isFileOrNull, state_problem, canon_state, canon_row } from "./checks.ts"
import { is_hex } from "./color.ts"
import { _module as Shapes } from "./_shapes.ts"
import { _module as Links } from "./_links.ts"
import type { Point, Rect } from "./_bezier.ts"
import type { Hex, Element, ElementId, LinePoint, Stroke, Size, Box, Line } from "./_shapes.ts"
import type { LineEnd, BoxChange } from "./_links.ts"

// -- datashapes -- //
export type SnapshotId = number;
export type SnapshotInfo = { id: SnapshotId, name: string };
export type Row = { order: SnapshotId[], names: Record<SnapshotId, string>, current: SnapshotId, counter: number };   // the row of snapshots: state.order, names, current, counter
export type All = { by_snapshot: Record<SnapshotId, Element[]>, next_id: ElementId };   // the elements of every snapshot: state.by_snapshot, next_id
export type DocState = { page: Size, palette: Hex[], snapshots: Row, elements: All };   // everything a diagram is: what undo restores and what a file holds
export type PropName = "color" | "width" | "fill" | "radius" | "dashed" | "size" | "bold" | "label" | "kickback" | "file";
export type PropValue = string | number | boolean | null;

// -- state -- //
var page: Size = { w: PAGE_W, h: PAGE_H };
var palette: Hex[] = [...NEW_PALETTE];   // the starting palette of ten colors (checks.ts). Diagram content, not a color of the application: it is not in the theme file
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
// the properties table: which element types have a property, whether a value is of its kind, and
// for a number the range set_prop keeps it within
type Prop = { types: string[], fits: (value: unknown) => boolean, range: [number, number] | null }
const PROPS: Record<PropName, Prop> = {
    color: { types: ["box", "text", "line", "brush"], fits: is_hex, range: null },
    width: { types: ["box", "line", "brush"], fits: isNum, range: [1, 24] },
    fill: { types: ["box"], fits: x => x === "none" || x === "tint" || x === "solid", range: null },
    radius: { types: ["box"], fits: isNum, range: [0, 60] },
    dashed: { types: ["box", "line"], fits: isBool, range: null },
    size: { types: ["text"], fits: isNum, range: [8, 120] },
    bold: { types: ["text"], fits: isBool, range: null },
    label: { types: ["line"], fits: isStr, range: null },
    kickback: { types: ["line"], fits: isBool, range: null },
    file: { types: ["line"], fits: isFileOrNull, range: null },
}

// pure: the row of the table for <prop>; null when <prop> is no PropName
function prop_of(prop: unknown): Prop | null {
    if (!isStr(prop) || !Object.hasOwn(PROPS, prop)) return null
    return PROPS[prop as PropName]
}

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

// the boxes of <list>, in its order (the topmost last)
function boxes_of(list: Element[]): Box[] {
    const boxes: Box[] = []
    for (const el of list) {
        if (el.type === "box") boxes.push(el)
    }
    return boxes
}

// pure: <list> with its lines linked again: each line becomes Links.linked(line, its ends in
// <afresh> or [], the boxes of <list>). <afresh>: the ends the user has just put somewhere, by line id
function relinked(list: Element[], afresh: Record<ElementId, LineEnd[]>): YldResult<Element[]> {
    const boxes = boxes_of(list)
    const out: Element[] = []
    for (const el of list) {
        if (el.type !== "line") {
            out.push(el)
            continue
        }
        let ends: LineEnd[] = []
        if (afresh[el.id] !== undefined) ends = afresh[el.id]
        const line = Links.linked({ line: el, afresh: ends, boxes })
        if (isErr(line)) return line
        out.push(val(line))
    }
    return ok(out)
}

// pure: <list> with its lines as Links.followed puts them after <changes> to its boxes
function with_followed(list: Element[], changes: BoxChange[]): YldResult<Element[]> {
    const lines: Line[] = []
    for (const el of list) {
        if (el.type === "line") lines.push(el)
    }
    const followed = Links.followed({ lines, changes })
    if (isErr(followed)) return followed
    const out: Element[] = []
    let n = 0
    for (const el of list) {
        if (el.type === "line") {
            out.push(val(followed)[n])
            n += 1
        } else {
            out.push(el)
        }
    }
    return ok(out)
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
    link_free_ends(args: null): MutResult;
    set_prop(args: { ids: ElementId[], prop: PropName, value: PropValue }): MutResult;
    prop_fits(args: { prop: PropName, value: PropValue }): YldResult<boolean>;
    swing_line(args: { id: ElementId, end: "p0" | "p3", to: Point }): MutResult;
    straighten_line(args: { id: ElementId }): MutResult;
    add_color(args: { hex: Hex }): MutResult;
    change_color(args: { index: number, hex: Hex }): MutResult;
    remove_color(args: { index: number }): MutResult;
    can_remove_color(args: null): YldResult<boolean>;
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
    "new_snapshot", "select_snapshot", "reset", "set_state", "link_free_ends",
    "set_prop", "swing_line", "straighten_line", "add_color", "change_color", "remove_color",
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
        const box: Box = {
            id: next_id, type: "box", x: rect.x, y: rect.y, w: rect.w, h: rect.h, color: args.color,
            width: draw_width, fill: "none", radius: box_radius, dashed: false,
        }
        // the lines as they are with the new box there, before anything changes
        const linked = relinked([...by_snapshot[current], box], {})
        if (isErr(linked)) return linked
        add(box)
        by_snapshot[current] = val(linked)
        return OK
    },
    /* .effect: adds a box of <rect> in <color>, with the next id: width draw_width, radius box_radius, no fill, not dashed. last_added becomes its id */
    /* .details: a box of no size (w or h 0) is taken, and so is a line whose ends are one point: the page does not send a press without a drag */
    /* .details: then the lines are linked again: a free end in reach of the new box is on it. An end that is on another box stays there, though the new box's border is nearer to it */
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
        const line = Links.linked({
            line: {
                id: next_id, type: "line", p0: curve.p0, c1: curve.c1, c2: curve.c2, p3: curve.p3,
                color: args.color, width: draw_width, kickback: false, dashed: false, label: "", label_off: null,
                from_box: null, to_box: null, file: null,
            },
            afresh: ["p0", "p3"],
            boxes: boxes_of(by_snapshot[current]),
        })
        if (isErr(line)) return line
        add(val(line))
        return OK
    },
    /* .effect: adds a straight line from <p0> to <p3> (Shapes.straight), with the next id: width draw_width, no kickback, not dashed, no label. last_added becomes its id */
    /* .details: both its ends are looked up (Links.linked): each is on the box whose border is nearest to it, within reach, or free. Both may be on one box */
    /* .details: it points at no file (file null) */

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
        // the whole list is worked out before it is put back, so a refused move changes nothing
        const list = by_snapshot[current]
        let next: Element[] = [...list]
        const changes: BoxChange[] = []
        const afresh: Record<ElementId, LineEnd[]> = {}
        for (const id of ids) {
            const place = place_of(id)
            const el = list[place]
            const shifted = Shapes.moved({ element: el, dx: args.dx, dy: args.dy })
            if (isErr(shifted)) return shifted
            const now = val(shifted)
            next[place] = now
            if (el.type === "box" && now.type === "box") {
                changes.push({
                    id, before: { x: el.x, y: el.y, w: el.w, h: el.h }, after: { x: now.x, y: now.y, w: now.w, h: now.h },
                })
            } else if (el.type === "line") {
                // a moved line stays on a box that moved with it; its other ends are looked up where they land
                const ends: LineEnd[] = []
                if (el.from_box === null || !ids.includes(el.from_box)) ends.push("p0")
                if (el.to_box === null || !ids.includes(el.to_box)) ends.push("p3")
                afresh[id] = ends
            }
        }
        // the lines that did not move follow the boxes that did
        const rest: Element[] = next.filter(el => !ids.includes(el.id))
        const followed = with_followed(rest, changes)
        if (isErr(followed)) return followed
        for (const el of val(followed)) {
            next[place_of(el.id)] = el
        }
        const linked = relinked(next, afresh)
        if (isErr(linked)) return linked
        by_snapshot[current] = val(linked)
        return OK
    },
    /* .effect: shifts the elements <ids> by <dx>, <dy> (Shapes.moved) */
    /* .details: a line that is not one of <ids> follows the boxes that are (Links.followed): an end on a moved box shifts with it, its other end stays. A line that is one of <ids> shifts as a whole: an end on a box that is also one of <ids> stays on it, and its other ends are looked up afresh where they land (Links.linked with those ends). Then the lines are linked again: a free end that is now in reach of a moved box is on it */
    /* .errors: one of <ids> is not in the current snapshot; <ids> is empty */

    resize_box(args: { id: ElementId, rect: Rect }): MutResult {
        if (!isObj(args)) return err("resize_box: args must be { id, rect }")
        const place = place_of_type("resize_box", args.id, "box")
        if (isErr(place)) return place
        if (!isRect(args.rect)) return err("resize_box: rect must be { x, y, w, h }")
        if (args.rect.w < 0 || args.rect.h < 0) return err("resize_box: rect has a negative w or h")
        const box = by_snapshot[current][val(place)]
        if (box.type !== "box") return err(`resize_box: ${args.id} is not a box of the current snapshot`)
        const rect = { x: args.rect.x, y: args.rect.y, w: args.rect.w, h: args.rect.h }
        const next: Element[] = [...by_snapshot[current]]
        next[val(place)] = { ...box, ...rect }
        const followed = with_followed(next, [{ id: box.id, before: { x: box.x, y: box.y, w: box.w, h: box.h }, after: rect }])
        if (isErr(followed)) return followed
        const linked = relinked(val(followed), {})
        if (isErr(linked)) return linked
        by_snapshot[current] = val(linked)
        return OK
    },
    /* .effect: the box <id> gets <rect> */
    /* .details: the ends on it follow (Links.followed: an end on its edge stays on that edge, at the same place along it); then the lines are linked again */
    /* .errors: <id> is not a box of the current snapshot; <rect> has a negative w or h */

    set_line_point(args: { id: ElementId, point: LinePoint, to: Point }): MutResult {
        if (!isObj(args)) return err("set_line_point: args must be { id, point, to }")
        const place = place_of_type("set_line_point", args.id, "line")
        if (isErr(place)) return place
        const line = by_snapshot[current][val(place)]
        if (line.type !== "line") return err(`set_line_point: ${args.id} is not a line of the current snapshot`)
        const bent = Shapes.with_point({ line, point: args.point, to: args.to })
        if (isErr(bent)) return bent
        if (args.point === "p0" || args.point === "p3") {
            // an end the user has just put somewhere is looked up there
            const linked = Links.linked({ line: val(bent), afresh: [args.point], boxes: boxes_of(by_snapshot[current]) })
            if (isErr(linked)) return linked
            by_snapshot[current][val(place)] = val(linked)
        } else {
            by_snapshot[current][val(place)] = val(bent)
        }
        return OK
    },
    /* .effect: the line <id> becomes Shapes.with_point(line, <point>, <to>) */
    /* .details: p0 or p3: that end is looked up afresh where it is put (Links.linked with it): it leaves its box, stays on it, or lands on another; the other end is not touched. c1 or c2: no end moves and nothing is looked up */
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
        const linked = relinked(by_snapshot[current].filter(el => !ids.includes(el.id)), {})
        if (isErr(linked)) return linked
        by_snapshot[current] = val(linked)
        return OK
    },
    /* .effect: takes the elements <ids> out of the current snapshot, and of no other; their ids are never used again */
    /* .details: then the lines are linked again: a line that was on a removed box stays where it is, and that end is on the box it is still in reach of (the nearest border), or free */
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
    /* .details: a copied line is on the copies of its boxes: the ids are kept, and from_box and to_box name boxes of the line's own snapshot. A box moved in one snapshot takes only that snapshot's lines along */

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
    /* .effect: the document becomes a new diagram, the starting state: one empty snapshot "snapshot_0", the starting palette, ids from 1, last_added [] */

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
    /* .details: a line's file is part of being a whole line: null, or a string that is not blank */
    /* .errors: a line's from_box or to_box is not null and not the id of a box of the line's own snapshot. A free end in reach of a box is not refused and not looked up: the state is taken as it is (what History hands back is right already; a file's is put right by link_free_ends) */

    get_state(args: null): YldResult<DocState> {
        return ok({
            page: { w: page.w, h: page.h },
            palette: [...palette],
            snapshots: canon_row({ order, names, current, counter }),
            elements: { by_snapshot: copy(by_snapshot), next_id },
        })
    },
    /* .returns: a copy of the whole document */

    /** lines know their boxes **/

    link_free_ends(args: null): MutResult {
        // every snapshot is worked out before any is put back
        const fresh: Record<SnapshotId, Element[]> = {}
        for (const id of order) {
            const linked = relinked(by_snapshot[id], {})
            if (isErr(linked)) return linked
            fresh[id] = val(linked)
        }
        by_snapshot = fresh
        return OK
    },
    /* .effect: in every snapshot, every line becomes Links.linked(line, [], the boxes of that snapshot): a free end in reach of a box is on it. An end that is on a box stays on it */
    /* .details: for a document that has just come from a file (Diagram.load_diagram, after set_state): a version 1 file and a file the core wrote have every end free (specs/format.ts), so every end is looked up; a file written since has nothing to look up, and loads as it was saved. The verbs above keep the lines right themselves, in the current snapshot */

    /** properties (the table is PROPS); a whole line dragged by one end; a line made straight; the palette changed **/

    set_prop(args: { ids: ElementId[], prop: PropName, value: PropValue }): MutResult {
        if (!isObj(args) || !isIdList(args.ids)) return err("set_prop: ids must be a list of element ids")
        if (args.ids.length === 0) return err("set_prop: ids is empty")
        const missing = first_missing(args.ids)
        if (missing !== null) return err(`set_prop: no element ${missing} in the current snapshot`)
        const fits = _module.prop_fits({ prop: args.prop, value: args.value })
        if (isErr(fits)) return fits
        if (!val(fits)) return err(`set_prop: ${JSON.stringify(args.value)} does not fit ${args.prop}`)
        const prop = PROPS[args.prop]
        const list = by_snapshot[current]
        if (!args.ids.some(id => prop.types.includes(list[place_of(id)].type))) return err(`set_prop: none of the elements has ${args.prop}`)
        // as it is stored: a number is kept within the property's range
        let value = args.value
        if (prop.range !== null && isNum(value)) value = Math.min(prop.range[1], Math.max(prop.range[0], value))
        for (const id of args.ids) {
            const el = list[place_of(id)]
            if (!prop.types.includes(el.type)) continue;
            (el as Record<string, unknown>)[args.prop] = value
        }
        return OK
    },
    /* .effect: sets <prop> on those of the elements <ids> whose type has it, to <value> as it is stored: a number is kept within the property's range (width 30 is stored as 24), anything else is stored as given. The others of <ids> are left as they are */
    /* .details: nothing else of an element changes: a line given a label keeps its label_off, a line given a file keeps its label */
    /* .errors: <ids> is empty; one of <ids> is not in the current snapshot; none of them has <prop>; prop_fits(<prop>, <value>) is false */

    prop_fits(args: { prop: PropName, value: PropValue }): YldResult<boolean> {
        if (!isObj(args)) return err("prop_fits: args must be { prop, value }")
        const prop = prop_of(args.prop)
        if (prop === null) return err(`prop_fits: no such property: ${JSON.stringify(args.prop)}`)
        return ok(prop.fits(args.value))
    },
    /* .returns: whether <value> is of the kind of <prop>, by the table: a Hex; a finite number (of any size: set_prop keeps it in range); one of the three fills; a boolean; a string; for file, null or a string that is not blank. What a caller asks before set_prop, to tell the user and not err */
    /* .errors: <prop> is not a PropName */

    swing_line(args: { id: ElementId, end: "p0" | "p3", to: Point }): MutResult {
        if (!isObj(args)) return err("swing_line: args must be { id, end, to }")
        const place = place_of_type("swing_line", args.id, "line")
        if (isErr(place)) return place
        const line = by_snapshot[current][val(place)]
        if (line.type !== "line") return err(`swing_line: ${args.id} is not a line of the current snapshot`)
        const swung = Shapes.swung({ line, end: args.end, to: args.to })
        if (isErr(swung)) return swung
        // the end the user has just put somewhere is looked up there; the other end is not touched
        const linked = Links.linked({ line: val(swung), afresh: [args.end], boxes: boxes_of(by_snapshot[current]) })
        if (isErr(linked)) return linked
        by_snapshot[current][val(place)] = val(linked)
        return OK
    },
    /* .effect: the line <id> becomes Shapes.swung(line, <end>, <to>): <end> is at <to>, the other end where it was, the curve between them turned and scaled as a whole. <end> is looked up afresh where it is put, as set_line_point does (Links.linked with it): it leaves its box, stays on it, or lands on another. The other end is not touched: it stays on its box, or free */
    /* .errors: <id> is not a line of the current snapshot; <end> is neither "p0" nor "p3" */

    straighten_line(args: { id: ElementId }): MutResult {
        if (!isObj(args)) return err("straighten_line: args must be { id }")
        const place = place_of_type("straighten_line", args.id, "line")
        if (isErr(place)) return place
        const line = by_snapshot[current][val(place)]
        if (line.type !== "line") return err(`straighten_line: ${args.id} is not a line of the current snapshot`)
        const straight = Shapes.straight({ p0: line.p0, p3: line.p3 })
        if (isErr(straight)) return straight
        // no end moves, so nothing is looked up: from_box and to_box are as they were
        line.c1 = val(straight).c1
        line.c2 = val(straight).c2
        return OK
    },
    /* .effect: the line <id> becomes the straight line between its two ends: c1 and c2 become those of Shapes.straight(p0, p3), a third and two thirds of the way, rounded to one decimal, as a line just drawn has them (add_line). Nothing else of the line changes: p0 and p3 are as they were, and so are from_box, to_box (no end moves, nothing is looked up), label, label_off, file, color, width, kickback, dashed */
    /* .details: 09-Dec weston (vibes/TODO_followup_attach_hotkeys.md): Shift+S on a selected line. A line that is straight already (its c1 and c2 are those) is left as it is */
    /* .errors: <id> is not a line of the current snapshot */

    add_color(args: { hex: Hex }): MutResult {
        if (!isObj(args) || !is_hex(args.hex)) return err(`add_color: not a Hex: ${JSON.stringify(args?.hex)}`)
        palette.push(args.hex)
        return OK
    },
    /* .effect: <hex> goes last in the palette */
    /* .details: the palette has no upper size, and may hold a color twice (v1's palette was the same) */
    /* .errors: <hex> is not a Hex */

    change_color(args: { index: number, hex: Hex }): MutResult {
        if (!isObj(args)) return err("change_color: args must be { index, hex }")
        if (!isCount(args.index) || args.index >= palette.length) return err(`change_color: no color at ${JSON.stringify(args.index)}`)
        if (!is_hex(args.hex)) return err(`change_color: not a Hex: ${JSON.stringify(args.hex)}`)
        palette[args.index] = args.hex
        return OK
    },
    /* .effect: the palette's color at <index> (0 is the first) becomes <hex>; the others, and the order, are as they were */
    /* .details: no element changes: each keeps its own copy of the color it was drawn in (the description), so what is on the page looks as it did */
    /* .errors: no color at <index>; <hex> is not a Hex */

    remove_color(args: { index: number }): MutResult {
        if (!isObj(args)) return err("remove_color: args must be { index }")
        if (palette.length <= 1) return err("remove_color: the palette needs at least one color")
        if (!isCount(args.index) || args.index >= palette.length) return err(`remove_color: no color at ${JSON.stringify(args.index)}`)
        palette.splice(args.index, 1)
        return OK
    },
    /* .effect: takes the color at <index> out of the palette; those after it move up one place. No element changes */
    /* .errors: can_remove_color() is false; no color at <index> */

    can_remove_color(args: null): YldResult<boolean> {
        return ok(palette.length > 1)
    },
    /* .returns: whether the palette has more than one color: it is never empty */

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

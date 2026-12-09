// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// Selection Implementation //// (spec: specs/selection.ts)
// Which elements of the current snapshot are selected: a set of ids, kept in the order they were
// selected. It knows no elements, no snapshot and no history. Its state is in memory.
import { type YldResult, type MutResult, OK, ok, err, isObj, isCount, isIdList, unique } from "./_util.ts"
import type { ElementId } from "./_elements.ts"

// -- datashapes -- //
export type SelectMode = "set" | "add" | "subtract" | "toggle";   // set: only these; toggle: each of them flips (a shift click)

// -- state -- //
var ids: ElementId[] = [];

// -- interface -- //
interface _interface {
    set(args: { ids: ElementId[] }): MutResult;
    add(args: { ids: ElementId[] }): MutResult;
    subtract(args: { ids: ElementId[] }): MutResult;
    toggle(args: { id: ElementId }): MutResult;
    selected(args: null): YldResult<ElementId[]>;
}

export const _muts = ["set", "add", "subtract", "toggle"];

export const _module: _interface = {

    set(args: { ids: ElementId[] }): MutResult {
        if (!isObj(args) || !isIdList(args.ids)) return err("set: ids must be a list of element ids")
        ids = unique(args.ids)
        return OK
    },
    /* .effect: the selection becomes <ids> in the order given, an id given twice counted once, at its first place */

    add(args: { ids: ElementId[] }): MutResult {
        if (!isObj(args) || !isIdList(args.ids)) return err("add: ids must be a list of element ids")
        for (const id of args.ids) {
            if (!ids.includes(id)) ids.push(id)
        }
        return OK
    },
    /* .effect: those of <ids> that are not selected are selected too: put last, in the order given */

    subtract(args: { ids: ElementId[] }): MutResult {
        if (!isObj(args) || !isIdList(args.ids)) return err("subtract: ids must be a list of element ids")
        const gone = args.ids
        ids = ids.filter(id => !gone.includes(id))
        return OK
    },
    /* .effect: those of <ids> that are selected are not any more */

    toggle(args: { id: ElementId }): MutResult {
        if (!isObj(args) || !isCount(args.id)) return err("toggle: id must be an element id")
        const id = args.id
        if (ids.includes(id)) {
            ids = ids.filter(other => other !== id)
        } else {
            ids.push(id)
        }
        return OK
    },
    /* .effect: <id> is selected (put last) when it was not, and not when it was */

    selected(args: null): YldResult<ElementId[]> {
        return ok([...ids])
    },
    /* .returns: the selected ids, in the order they were selected */

}

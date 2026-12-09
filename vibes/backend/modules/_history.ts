// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// History Implementation //// (spec: specs/history.ts)
// Undo and redo: a row of whole states and a place in it. A state is whatever JSON the caller
// hands in; History never looks inside. Its state is in memory.
import { type YldResult, type MutResult, OK, ok, err, isObj, isStr, copy } from "./_util.ts"

// -- datashapes -- //
export type Entry = { state: unknown, label: string };   // label: what the step that made the state did ("move 3 elements"); "" for the state a reset began with

// -- state -- //
var entries: Entry[] = [];   // empty until the first reset
var at: number = -1;         // the place: the index of the present

// -- helpers -- //
const MAX_ENTRIES = 200   // the reset's entry counts as one
const NO_RESET = "no reset yet"

// -- interface -- //
interface _interface {
    reset(args: { state: unknown }): MutResult;
    record(args: { state: unknown, label: string }): MutResult;
    back(args: null): MutResult;
    forward(args: null): MutResult;
    present(args: null): YldResult<unknown>;
    can_undo(args: null): YldResult<boolean>;
    can_redo(args: null): YldResult<boolean>;
    undo_label(args: null): YldResult<string>;
    redo_label(args: null): YldResult<string>;
}

export const _muts = ["reset", "record", "back", "forward"];

export const _module: _interface = {

    reset(args: { state: unknown }): MutResult {
        if (!isObj(args) || args.state === undefined) return err("reset: args must be { state }")
        entries = [{ state: copy(args.state), label: "" }]
        at = 0
        return OK
    },
    /* .effect: the row becomes one entry, a copy of <state> with label ""; the place is on it */
    /* .details: call first: record, back, forward and present err before the first reset. For a new or a loaded diagram: there is nothing to undo into */

    record(args: { state: unknown, label: string }): MutResult {
        if (at === -1) return err(`record: ${NO_RESET}`)
        if (!isObj(args) || args.state === undefined) return err("record: args must be { state, label }")
        if (!isStr(args.label)) return err("record: label must be a string")
        entries = entries.slice(0, at + 1)
        entries.push({ state: copy(args.state), label: args.label })
        at += 1
        if (entries.length > MAX_ENTRIES) {
            entries.shift()
            at -= 1
        }
        return OK
    },
    /* .effect: drops the entries after the place, then appends a copy of <state> with <label> and moves the place to it. Past 200 entries (the reset's entry counts as one) the oldest is dropped: after a reset and 200 records there are 200 entries, the reset's is gone, and 199 undos are possible */
    /* .errors: no reset yet */

    back(args: null): MutResult {
        if (at === -1) return err(`back: ${NO_RESET}`)
        if (at === 0) return err("back: nothing to undo (can_undo is false)")
        at -= 1
        return OK
    },
    /* .effect: the place moves one entry toward the oldest */
    /* .errors: can_undo() is false */

    forward(args: null): MutResult {
        if (at === -1) return err(`forward: ${NO_RESET}`)
        if (at === entries.length - 1) return err("forward: nothing to redo (can_redo is false)")
        at += 1
        return OK
    },
    /* .effect: the place moves one entry toward the newest */
    /* .errors: can_redo() is false */

    present(args: null): YldResult<unknown> {
        if (at === -1) return err(`present: ${NO_RESET}`)
        return ok(copy(entries[at].state))
    },
    /* .returns: a copy of the state at the place */
    /* .errors: no reset yet */

    can_undo(args: null): YldResult<boolean> {
        return ok(at > 0)
    },
    /* .returns: whether there is an entry before the place */

    can_redo(args: null): YldResult<boolean> {
        return ok(at !== -1 && at < entries.length - 1)
    },
    /* .returns: whether there is an entry after the place */

    undo_label(args: null): YldResult<string> {
        if (at > 0) return ok(entries[at].label)
        return ok("")
    },
    /* .returns: the label of the entry at the place (the step undo would take back); "" when can_undo() is false */

    redo_label(args: null): YldResult<string> {
        if (at !== -1 && at < entries.length - 1) return ok(entries[at + 1].label)
        return ok("")
    },
    /* .returns: the label of the entry after the place (the step redo would make again); "" when can_redo() is false */

}

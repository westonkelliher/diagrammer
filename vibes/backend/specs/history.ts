// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. Prior art: ~/dev/vibes/propeller specs/undo.ts (stacks of opaque snapshots)
// note: cut from full/specs/history.ts by tools/cut_core.py: the core and +inc2 and +inc3 and +inc4 and +inc5 and +inc6 and +inc7 and +inc8. What is of another increment (marked +incN there) is left out

/**** History ****/
/* .description: undo and redo: a row of whole states and a place in it. A state is whatever JSON the caller hands in; History never looks inside. The state at the place is the present; back and forward move the place, and the caller then makes the present real. Recording a new state forgets the states after the place (the redo ones). It keeps 200 entries, the one a reset began with counted; beyond that the oldest is dropped. Its state is in memory. */

/*** datashapes ***/
type Entry = { state: unknown, label: string };   // label: what the step that made the state did ("move 3 elements"); "" for the state a reset began with

/*** state ***/
var entries: Entry[] = [];   // empty until the first reset
var at: number = -1;         // the place: the index of the present

/*** protos ***/
interface _interface {

    reset(state: unknown);
    /* .effect: the row becomes one entry, a copy of <state> with label ""; the place is on it */
    /* .details: call first: record, back, forward and present err before the first reset. For a new or a loaded diagram: there is nothing to undo into */

    record(state: unknown, label: string);
    /* .effect: drops the entries after the place, then appends a copy of <state> with <label> and moves the place to it. Past 200 entries (the reset's entry counts as one) the oldest is dropped: after a reset and 200 records there are 200 entries, the reset's is gone, and 199 undos are possible */
    /* .errors: no reset yet */

    back();
    /* .effect: the place moves one entry toward the oldest */
    /* .errors: can_undo() is false */

    forward();
    /* .effect: the place moves one entry toward the newest */
    /* .errors: can_redo() is false */

    present(): unknown;
    /* .returns: a copy of the state at the place */
    /* .errors: no reset yet */

    can_undo(): boolean;
    /* .returns: whether there is an entry before the place */

    can_redo(): boolean;
    /* .returns: whether there is an entry after the place */

    undo_label(): string;
    /* .returns: the label of the entry at the place (the step undo would take back); "" when can_undo() is false */

    redo_label(): string;
    /* .returns: the label of the entry after the place (the step redo would make again); "" when can_redo() is false */

}

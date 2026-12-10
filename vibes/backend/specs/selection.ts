// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston
// > 09-Dec-2026 keep most state as backend state including eg undo and redo and probably even like whats selected and whatnot.
// > 09-Dec-2026 [asked whether selecting stays out of undo] 4 no.
// claude: so it is Diagram's child, not Gui's: Diagram records it with every step and puts it back on undo and redo
// note: cut from full/specs/selection.ts by tools/cut_core.py: the core and +inc2 and +inc3 and +inc4 and +inc5 and +inc6 and +inc7 and +inc8. What is of another increment (marked +incN there) is left out

/**** Selection ****/
/* .description: which elements of the current snapshot are selected: a set of ids, kept in the order they were selected. It knows no elements, no snapshot and no history: Diagram, over it, says which ids exist, empties it when another snapshot is shown, and records it with every undo step. Its state is in memory. */
import { type ElementId } from "./shapes.js";

/*** datashapes ***/
type SelectMode = "set" | "add" | "subtract" | "toggle";   // set: only these; toggle: each of them flips (a shift click)

/*** state ***/
var ids: ElementId[] = [];

/*** protos ***/
interface _interface {

    set(ids: ElementId[]);
    /* .effect: the selection becomes <ids> in the order given, an id given twice counted once, at its first place */

    add(ids: ElementId[]);
    /* .effect: those of <ids> that are not selected are selected too: put last, in the order given */

    subtract(ids: ElementId[]);
    /* .effect: those of <ids> that are selected are not any more */

    toggle(id: ElementId);
    /* .effect: <id> is selected (put last) when it was not, and not when it was */

    selected(): ElementId[];
    /* .returns: the selected ids, in the order they were selected */

}

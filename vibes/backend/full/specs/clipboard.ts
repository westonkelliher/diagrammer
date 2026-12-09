// +inc1
// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston

/**** Clipboard ****/
/* .description: what was copied: elements, and the snapshot they were copied in. A paste into that same snapshot lands 20px down and right, into another one in place. It starts empty. Its state is in memory. */
import { type Element, type SnapshotId } from "./elements.js";

/*** state ***/
var elements: Element[] = [];
var from: SnapshotId | null = null;

/*** protos ***/
interface _interface {

    copy(elements: Element[], from: SnapshotId);
    /* .effect: the clipboard holds copies of <elements>, from snapshot <from> */
    /* .errors: <elements> is empty */

    elements(): Element[];
    /* .returns: copies of what the clipboard holds; [] when empty */

    offset_into(snapshot: SnapshotId): number;
    /* .returns: how far a paste into <snapshot> is shifted, both ways: 20 when it is the snapshot copied from, else 0 */

}

// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. v1 knew a snapshot by its place in the row; here it has an id, so a delete does not renumber the others
// note: the core cut of full/specs/snapshots.ts: the protos of later increments (+inc1..4 there) are left out, and a sentence here that says "since +incN" is not for now

/**** Snapshots ****/
/* .description: the row of snapshots of a diagram: their order (oldest on the left), their names, and which one is current: the one shown and edited. It knows nothing of elements. A diagram always has at least one snapshot; a new diagram has one, snapshot_0. Its state is in memory. */

/*** datashapes ***/
type SnapshotId = number;
type SnapshotInfo = { id: SnapshotId, name: string };
type Row = { order: SnapshotId[], names: Record<SnapshotId, string>, current: SnapshotId, counter: number };

/*** state ***/
var order: SnapshotId[] = [0];
var names: Record<SnapshotId, string> = { 0: "snapshot_0" };
var current: SnapshotId = 0;
var counter: number = 1;   // the id of the next snapshot, and the number in its name

/*** protos ***/
interface _interface {

    add();
    /* .effect: a new snapshot with id counter and name "snapshot_<counter>" goes last in the row and becomes current; counter goes up by 1 */

    select(id: SnapshotId);
    /* .effect: <id> becomes current */
    /* .errors: no snapshot <id> */

    set_all(row: Row);
    /* .effect: the whole state becomes <row> */
    /* .errors: <row.order> is empty or has an id twice; names does not have exactly the ids of order; current is not in order; an id is not below counter */

    /** reading **/

    list(): SnapshotInfo[];
    /* .returns: id and name of every snapshot, in row order */

    current(): SnapshotId;
    /* .returns: state.current */

    has(id: SnapshotId): boolean;
    /* .returns: whether there is a snapshot <id> */

    get_all(): Row;
    /* .returns: a copy of the whole state */

}

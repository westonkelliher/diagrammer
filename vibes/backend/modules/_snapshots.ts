// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// Snapshots Implementation //// (spec: specs/snapshots.ts)
// The row of snapshots of a diagram: their order, their names, and which one is current. It knows
// nothing of elements. Its state is in memory.
import { type YldResult, type MutResult, OK, ok, err, isObj, isCount } from "./_util.ts"
import { row_problem, canon_row } from "./checks.ts"

// -- datashapes -- //
export type SnapshotId = number;
export type SnapshotInfo = { id: SnapshotId, name: string };
export type Row = { order: SnapshotId[], names: Record<SnapshotId, string>, current: SnapshotId, counter: number };

// -- state -- //
var order: SnapshotId[] = [0];
var names: Record<SnapshotId, string> = { 0: "snapshot_0" };
var current: SnapshotId = 0;
var counter: number = 1;   // the id of the next snapshot, and the number in its name

// -- interface -- //
interface _interface {
    add(args: null): MutResult;
    select(args: { id: SnapshotId }): MutResult;
    set_all(args: { row: Row }): MutResult;
    list(args: null): YldResult<SnapshotInfo[]>;
    current(args: null): YldResult<SnapshotId>;
    has(args: { id: SnapshotId }): YldResult<boolean>;
    get_all(args: null): YldResult<Row>;
}

export const _muts = ["add", "select", "set_all"];

export const _module: _interface = {

    add(args: null): MutResult {
        const id = counter
        order.push(id)
        names[id] = `snapshot_${id}`
        current = id
        counter += 1
        return OK
    },
    /* .effect: a new snapshot with id counter and name "snapshot_<counter>" goes last in the row and becomes current; counter goes up by 1 */

    select(args: { id: SnapshotId }): MutResult {
        if (!isObj(args) || !isCount(args.id) || !order.includes(args.id)) return err(`select: no snapshot ${JSON.stringify(args?.id)}`)
        current = args.id
        return OK
    },
    /* .effect: <id> becomes current */
    /* .errors: no snapshot <id> */

    set_all(args: { row: Row }): MutResult {
        if (!isObj(args)) return err("set_all: args must be { row }")
        const problem = row_problem(args.row)
        if (problem !== null) return err(`set_all: ${problem}`)
        const row = canon_row(args.row)
        order = row.order
        names = row.names
        current = row.current
        counter = row.counter
        return OK
    },
    /* .effect: the whole state becomes <row> */
    /* .errors: <row.order> is empty or has an id twice; names does not have exactly the ids of order; current is not in order; an id is not below counter */

    /** reading **/

    list(args: null): YldResult<SnapshotInfo[]> {
        const out: SnapshotInfo[] = []
        for (const id of order) {
            out.push({ id, name: names[id] })
        }
        return ok(out)
    },
    /* .returns: id and name of every snapshot, in row order */

    current(args: null): YldResult<SnapshotId> {
        return ok(current)
    },
    /* .returns: state.current */

    has(args: { id: SnapshotId }): YldResult<boolean> {
        if (!isObj(args)) return ok(false)
        return ok(order.includes(args.id))
    },
    /* .returns: whether there is a snapshot <id> */

    get_all(args: null): YldResult<Row> {
        return ok(canon_row({ order, names, current, counter }))
    },
    /* .returns: a copy of the whole state */

}

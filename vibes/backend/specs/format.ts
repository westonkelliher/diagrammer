// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. Version 1 is what vibes/prototype writes (web/js/main.js saveTo, loadDoc; model.js upgradeLine)
// note: cut from full/specs/format.ts by tools/cut_core.py: the core and +inc2 and +inc3 and +inc4 and +inc5. What is of another increment (marked +incN there) is left out

/**** Format ****/
/* .description: the diagram file: one JSON object holding a whole diagram, every snapshot included. No state, ylds only: it turns a file's value into a DocState and back. It writes version 2 and reads versions 1 and 2. A file that is not a diagram is not a bug: problem says why in words, and the caller tells the user. Version 2: { format: "diagrammer", version: 2, page: {w, h}, palette: Hex[], current: SnapshotId, snap_counter, next_id, snapshots: [{ id, name, elements: Element[] }] }, every key in that order, elements as in specs/shapes.ts. Reading version 1: a snapshot's id is its place in the list and current is that place; a current that is missing is 0 and one past the last snapshot is the last; snapCounter, nextId and labelOff are read as snap_counter, next_id and label_off, and where the first two are missing snap_counter is the number of snapshots and next_id is one more than the largest element id (1 when there is no element); a missing palette is black and white (as it was for v1; not the starting palette of a new diagram); the page is 1600 x 900; a line stored as two curves (p0 c1 c2 m, m c3 c4 p3) becomes one by v1's own upgradeLine (vibes/prototype/web/js/model.js): c1 becomes p0 + 2 x (c1 - p0), c2 becomes p3 + 2 x (c4 - p3), and m, c3, c4 are dropped; from_box and to_box are dropped. Reading either version, a field an element lacks gets the default a new element of its type has in version 2 (specs/doc.ts: a box without radius gets 6, a line without kickback false, a line without file null; an element without color is black, "#000000"); only what makes it an element at all must be there, and its absence is a problem: id and type, then a box's x y w h, a text's x y text, a line's p0 c1 c2 p3, a brush's points. In a version 2 file an element's keys are in the order of its type in specs/shapes.ts. */
// a line has from_box and to_box (specs/shapes.ts), written after label_off: the file is still version 2, with two more keys on a line. Reading version 2: a line without them (a file the core wrote) gets null for both, and so does a from_box or to_box that is not the id of a box of the line's own snapshot (a file changed by hand); any other is kept as it is. Reading version 1: they are dropped, as before (null for both). Format looks nothing up: after a load Doc.link_free_ends puts every free end on the box it lies on, so a file of either kind opens with its arrows on their boxes
// a line has file (specs/shapes.ts), written after to_box: null, or the path of the file it points at. The file is still version 2, with one more key on a line. Reading either version, a line without it gets null (every file written before, and every version 1 file: v1 had no such thing); one that is there and is not a string, or is blank (empty or only whitespace), is read as null, as a from_box that is no id is: such a file is still a diagram. A file written since, opened by a diagrammer from before, loses the key without a word (it reads version 2 and drops what it does not know)
import { type DocState } from "./doc.js";

/*** datashapes ***/
type DiagramFile = unknown;   // the parsed JSON of a diagram file, of any version, or of anything else

/*** protos ***/
interface _interface {

    problem(file: DiagramFile): string | null;
    /* .returns: null when <file> is a diagram this version reads; otherwise why not, for the user. The first of these that holds: "not a diagrammer file" (not an object, or its format is not "diagrammer", or its version is no number from 1 up); "version <n> is newer than this diagrammer" (a version above 2); "no snapshots" (snapshots is missing, not a list, or empty); "snapshot <s>, element <e>: a <type> without <field>" (an element lacks something it must have: <s> and <e> are places in their lists, counted from 0, the first such element, and <field> the first it lacks in the order id, then as listed in the description; "snapshot 1, element 2: a box without w"). Anything else that keeps it from being a diagram gets a sentence of its own */

    decode(file: DiagramFile): DocState;
    /* .returns: the document <file> holds, a version 1 file upgraded */
    /* .errors: problem(<file>) is not null */

    encode(state: DocState): string;
    /* .returns: the text of a version 2 file holding <state>: JSON indented by one space, ending in a line break. Snapshots in row order, elements in the order added */

}

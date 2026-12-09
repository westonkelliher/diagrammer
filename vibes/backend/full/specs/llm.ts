// +inc4
// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston
// > [grim GUIDE.md] Many CEs often have a module specifically design to be the LLM's interface to using the CE "in production"/as an end user. Such a module can be designed in terms of "The LLM user's verbs".
// > 09-Dec-2026 […] dont run via `ce` for web since llms dont need to access it at the same time as human; the llm cli version can run on `ce`
// > [initial_brainstorm.txt] lines carry from_box, to_box under the hood / so it's easier for an LLM to read
// note: 09-Dec fewer modules (vibes/TODO_reduce_modules.md): reading a snapshot as boxes and arrows was the module Outline (one yld); it is describe here
// note: 09-Dec weston dropped increment 1, which set (Diagram.set_prop, PropName, PropValue) and the exposed Diagram.load_element (Doc.put_copies) stood on. Settled with +3 (vibes/TODO_plus3_export.md); what each verb sits on now:
//   set: Diagram.set_prop, Doc.prop_fits, PropName, PropValue: +inc3 (pulled in for a line's label and file). The table has no "text": a text's text is Diagram.set_text, exposed here
//   connect: Diagram.connect, Doc.connect, Links.route (+inc4, as before), then Diagram.set_prop("label") for its <label>: two steps, which an LLM never undoes
//   load_element: Doc.put_copies, re-marked +inc4 (it was +inc1's paste); nothing else of +inc1 comes with it
//   export: Diagram.export_svg(snapshot, paper) (an LLM has no theme file: +4 says which paper, white unless weston wants another) and the "export_picture" send of +inc3 ({ path, svg, format, w, h }, answered by exported(path, error)): external.ts writes the svg and rasters the png for both surfaces
//   describe: Line.file is +inc3; add_box, add_text, load_diagram, save: the core
//   still open for +4: external.ts acts only when someone has connected the receivers, which a ce instance does not do yet

/**** Llm ****/
/* .description: an LLM's verbs on a diagram: read it as boxes and arrows, change it by naming boxes more than coordinates, look at it as a picture, save it. It is one of the two surfaces of the diagrammer (Gui is the other); both are over Diagram, so a diagram means the same to both. It runs as a ce instance built with only this module callable, never at the same time as a person's window: each loads the file and saves it. A session: `ce --init <build> dg`, `ce dg Llm.load_diagram {"diagram_fixture": "<path>", "hash": "<sha256sum of it>"}`, `Llm.describe`, changes, `Llm.export {"path": "/tmp/x.png"}` (then look at the png), `Llm.save`, `Llm.status`, `ce --close dg`. It never selects and never undoes: its verbs name their elements by id. Diagram still keeps a selection in its instance (what was last added), which nothing here reads and which is not in the file; a wrong step is taken back with `ce --rollback`. Elements are drawn in the palette's first color unless set. Its own state: the last answer of the outside world. */
import { type Rect } from "./bezier.js";
import { type ElementId } from "./shapes.js";
import { type Path } from "./diagram.js";
import { type PropName, type PropValue } from "./doc.js";

/*** datashapes ***/
// a snapshot as an LLM reads it: boxes with a title, arrows between boxes, and what is left over
type BoxLine = { id: ElementId, title: string, rect: Rect, inside: ElementId | null };
type Arrow = { id: ElementId, from_box: ElementId | null, from_title: string, to_box: ElementId | null, to_title: string, label: string, kickback: boolean, file: string | null };
type TextLine = { id: ElementId, text: string, in_box: ElementId | null };
type Description = { boxes: BoxLine[], arrows: Arrow[], texts: TextLine[], brush_strokes: number };
type Status = { path: Path | null, dirty: boolean, snapshot: number, last_error: string | null };

/*** state ***/
var last_error: string | null = null;   // why the last save or export failed; null when it did not

/*** child_modules ***/
/* @child Diagram diagram.ts */
/* @expose Diagram.new_diagram Diagram.load_diagram Diagram.load_element */
/* @expose Diagram.move Diagram.resize_box Diagram.set_text Diagram.remove Diagram.last_added */
/* @expose Diagram.new_snapshot Diagram.select_snapshot Diagram.snapshots */

/*** protos ***/
interface _interface {

    /** reading **/

    describe(): Description;
    /* .returns: the current snapshot (Diagram.elements()) as boxes with titles, arrows from box to box, and texts, each list in the order added, and the number of brush strokes. A text belongs to (in_box) the smallest box whose rect holds its top left corner; a box's title is the topmost text that belongs to it ("" when none); a box is inside the smallest other box that holds its whole rect; an arrow's from_box and to_box are as the line has them */

    status(): Status;
    /* .returns: the file's path, whether there are unsaved changes, the current snapshot's id, and last_error */

    /** changing **/

    add_box(x: number, y: number, w: number, h: number, title: string | null);
    /* .effect: adds a box, and with a <title> a text inside its top left corner; Diagram.last_added gives the box's id */
    /* .errors: <w> or <h> is negative */

    add_text(x: number, y: number, text: string);
    /* .effect: adds a text with its top left at <x>, <y> */
    /* .errors: <text> is empty or only whitespace */

    connect(from: ElementId, to: ElementId, label: string | null);
    /* .effect: adds an arrow from the box <from> to the box <to>, with <label> when given; it stays on those boxes when they move */
    /* .errors: Diagram.can_connect(<from>, <to>) is false */

    set(id: ElementId, prop: PropName, value: PropValue);
    /* .effect: sets <prop> of the element <id>: color, width, fill, radius, dashed, size, bold, label, kickback, file (Doc's table; a text's text is set_text) */
    /* .errors: what Diagram.set_prop refuses */

    /** the outside world **/

    save();
    /* .sends fs_write */
    /* .effect: asks external.ts to write Diagram.file_text() to the diagram's path; the answer comes to saved */
    /* .errors: the diagram has no path: save_as */

    save_as(path: Path);
    /* .sends fs_write */
    /* .effect: asks external.ts to write Diagram.file_text() to <path>; the answer comes to saved */

    saved(path: Path, error: string | null);
    /* .receives fs_write */
    /* .effect: last_error becomes <error>; with none, the diagram's path is <path> and it is not dirty */

    export(path: Path);
    /* .sends export_picture */
    /* .effect: asks external.ts to write the current snapshot to <path> as a picture (Diagram.export_svg; the "export_picture" send of specs/gui.ts): svg or png by the ending of <path>; the answer comes to exported */
    /* .errors: <path> ends in neither ".svg" nor ".png" */

    exported(path: Path, error: string | null);
    /* .receives export_picture */
    /* .effect: last_error becomes <error> */

}

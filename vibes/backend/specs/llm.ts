// created: 2026-12-09, last_edited: 2026-12-10, author: claude
// note: not reviewed by weston
// > [grim GUIDE.md] Many CEs often have a module specifically design to be the LLM's interface to using the CE "in production"/as an end user. Such a module can be designed in terms of "The LLM user's verbs".
// > 09-Dec-2026 […] dont run via `ce` for web since llms dont need to access it at the same time as human; the llm cli version can run on `ce`
// > [initial_brainstorm.txt] lines carry from_box, to_box under the hood / so it's easier for an LLM to read
// note: 09-Dec fewer modules (vibes/TODO_reduce_modules.md): reading a snapshot as boxes and arrows was the module Outline (one yld); it is describe here
// note: 09-Dec +4 designed (vibes/TODO_plus4_llm.md; weston, as the coordinator passed it on: file-only, an instance of its own, never while a window has the file open; no live channel to the page). What changed from the first draft of this file, all of it claude's:
//   the outside world is not reached from inside the instance. Nothing connects external.ts in a ce instance, and a ce replay (--rollback) makes every logged mut again, sends included (grim CE.md). So this module has no sender: what is to be written is read with a yld (file_text, export_svg), a command outside the instance writes it (vibes/backend/dg, over external.ts as it is), and a save is answered through ce (saved), so the answer is in the instance's log, as grim's stocker does it. save, save_as, export, exported and last_error are gone
//   load_diagram takes the fixture and the path apart: `dg load` loads a copy that is never written again, so the log still replays after a save. Loaded straight from its own file, an instance is dead at the first rollback after a save (the fixture's hash is another)
//   describe gives lines of text, not a tree; a text belongs to the box its centre is in
//   add_box and add_text find a free place when none is given; add_box centres its text
//   set is Diagram.set_prop, exposed as it is (no proto of its own); a line's ends and bends are Diagram.set_line_point
//   load_element is gone (with Doc.put_copies, back under the dropped +inc1): nothing an LLM is asked to do needs an element prepared in a file
// set_snapshot_file is exposed, and describe's first line says which snapshots point at a file (weston, 09-Dec: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)"): an LLM reads and sets it as it does a line's file (set_prop)
// delete_snapshot and can_delete_snapshot are exposed (09-Dec weston: "make sure we can delete a snapshot"): beside new_snapshot and select_snapshot, as Diagram has them. The last snapshot is not deleted (can_delete_snapshot asks)
// note: cut from full/specs/llm.ts by tools/cut_core.py: the core and +inc2 and +inc3 and +inc4 and +inc5 and +inc6 and +inc7 and +inc8. What is of another increment (marked +incN there) is left out

/**** Llm ****/
/* .description: an LLM's verbs on a diagram: read it as boxes and arrows, change it by naming boxes more than coordinates, save it, get its picture. It is one of the two surfaces of the diagrammer (Gui is the other); both are over Diagram, so a diagram means the same to both. It runs as a ce instance built with only this module callable (`ceb --build --expose Llm`), and works on a file: it loads it, changes it, saves it. Never while a person's window has that file open: the two do not hear of each other, and the one that saves last wins. What is checked: a save is refused when the file is no longer what this instance loaded or last saved (state.file_hash; the check is `dg save`'s). It never selects and never undoes: its verbs name their elements by id (describe gives the ids), Diagram's selection is not read, and a wrong step is taken back with `ce <instance> --rollback`. Elements are drawn in the palette's first color; set_prop changes it. It touches no disk but through the fixture a load reads: the command `vibes/backend/dg` is its outside world (vibes/LLM_USAGE.md): `dg load` copies the file and calls load_diagram, `dg save` writes file_text() and answers with saved, `dg export` writes export_svg() as an svg or a png, `dg describe` prints describe() a line to a line. So a replay of the instance's log writes nothing. An err of one of its own verbs says what to do next, in the words its .errors give (the tests match on them); before there is a diagram every one of them but status, new_diagram and load_diagram refuses with "<verb>: no diagram yet: call Llm.new_diagram, or run dg load <instance> <file>". A verb passed up from Diagram errs in Diagram's words. A box's text is a text element of its own, as it is for the page: it does not move with its box, so a move names both ids. Its own state: the hash of the diagram's file. */
import { type Point } from "./bezier.js";
import { type ElementId, type Size } from "./shapes.js";
import { type Path, type Sha256 } from "./diagram.js";
import { type SnapshotId } from "./doc.js";

/*** datashapes ***/
type Status = {
    started: boolean,          // whether there is a diagram (new_diagram or load_diagram was called)
    path: Path | null,         // the diagram's file; null: it has none yet
    file_hash: Sha256 | null,  // state.file_hash
    dirty: boolean,            // whether there are changes the file does not hold
    snapshot: SnapshotId,      // the snapshot shown and edited
    page: Size,
};

/*** state ***/
var file_hash: Sha256 | null = null;   // the sha256 the diagram's file had when it was loaded or last saved from here: what the file must still hold for a save to go over it. null: no file yet

/*** child_modules ***/
/* @child Diagram diagram.ts */
/* @expose Diagram.move Diagram.resize_box Diagram.set_text Diagram.set_prop Diagram.set_line_point Diagram.remove */
/* @expose Diagram.new_snapshot Diagram.select_snapshot */
/* @expose Diagram.delete_snapshot Diagram.can_delete_snapshot */
/* @expose Diagram.set_snapshot_file */
/* @expose Diagram.last_added Diagram.elements Diagram.can_connect Diagram.prop_fits Diagram.file_text Diagram.export_svg */

/*** protos ***/
interface _interface {

    /** the file **/

    new_diagram();
    /* .effect: Diagram.new_diagram: a new diagram with no file; file_hash becomes null */

    load_diagram(diagram_fixture: Path, hash: Sha256, path: Path);
    /* .effect: Diagram.load_diagram(<diagram_fixture>, <hash>), then the diagram's file is <path> (Diagram.mark_saved) and file_hash is <hash>. It is not dirty */
    /* .details: <path> is the file the diagram is saved to; <diagram_fixture> holds the same bytes. `dg load <instance> <file>` gives a copy of <file> that is never written again as the fixture (kept under the sha256 of its content) and <file> as the path: the instance's log then replays whatever is saved to <file> later, so --rollback keeps working after a save. The two may be one file: then the log replays only until that file is saved over */
    /* .errors: what Diagram.load_diagram refuses, in its words; <path> is not a string, or is empty */

    saved(path: Path, hash: Sha256);
    /* .receives fs_write */
    /* .effect: the diagram's file is <path> and it is not dirty (Diagram.mark_saved); file_hash becomes <hash> */
    /* .details: the answer of `dg save`, which read file_text(), wrote it to <path> and read the file back: <hash> is the sha256 of what the file holds. It comes through ce, so it is in the instance's log and a replay writes nothing. Nobody else calls it: the hash keeps a call that wrote nothing from counting as a save */
    /* .errors: there is no diagram yet; <path> is not a string, or is empty; <hash> is not the sha256 of file_text() as it is now, as utf-8 ("saved: the file does not hold the diagram as it is now: saved is the answer of dg save. Run: dg save <instance>") */

    status(): Status;
    /* .returns: whether there is a diagram, its file (Diagram.file_path), state.file_hash, whether it is dirty (Diagram.is_dirty), the snapshot shown (Diagram.current_snapshot), the page (Diagram.page). It answers before there is a diagram too: started false, path null, dirty false */

    /** reading **/

    describe(): string[];
    /* .returns: the snapshot shown, as lines of text: what an LLM reads to know the diagram and the ids its verbs take. The lines, in this order: the snapshots; the page and the palette; the boxes; the arrows; the texts that belong to no box; the brush strokes (the details below, 1 to 6) */
    /* .details: 1. `snapshots: <id> <name>, <id> <name>`: every snapshot in the row's order, each with ` file <file>` after its name when it points at one, then " (current)" after the one shown (`snapshots: 0 "overview" file "docs/overview.md" (current), 1 "the detail"`) */
    /* .details: 2. `page <w>x<h>; palette <color> <color>`: the page's size and the palette's colors in order */
    /* .details: 3. a line per box, in the order added: `box <id> <x>,<y> <w>x<h> <color>`, then " fill tint" or " fill solid" (not for none), " dashed" when it is, " in box <id>" when it is inside another box, then ": " and its texts, `text <id> <text>` each, joined by ", ", or "no text" */
    /* .details: 4. a line per line, in the order added: `arrow <id> <color>`, then " dashed" and " kickback" when it is, then `: <from> -> <to>`, then ` label <label>` when it has one and ` file <file>` when it points at one. An end on a box is `box <id>`, with the box's title after it when the box has a text (` <text>`: the first of its texts); a free end is `free end at <x>,<y>` */
    /* .details: 5. a line per text that belongs to no box, in the order added: `text <id> <x>,<y> <color> <text>` */
    /* .details: 6. a line per brush stroke, in the order added: `brush <id> <color> <x>,<y> <w>x<h>`, the rect round its points */
    /* .details: a number is written as JSON writes it; a name, a text, a label and a file as JSON writes a string (in double quotes, a line break as \n), so a line is never broken and a quote inside a text is not taken for its end. A snapshot with nothing drawn gives the first two lines */
    /* .details: which box a text belongs to: the box whose rect holds the middle of the text's block (Shapes.bbox of the text; the rect's edges count as inside). Of several, the smallest (w x h); of equally small ones, the one added last. A text is a box's label by where it is, and by nothing else: the model has no other tie between them (a text dragged out of its box in the window is no longer its text here) */
    /* .details: which box a box is in: the smallest box of a greater area (w x h) whose rect holds its whole rect (edges count as inside); of equally small ones, the one added last */
    /* .details: every line is an arrow: it has a head at its to end (p3). What a line does not say (widths, sizes, the bends of a line) elements() gives */
    /* .errors: there is no diagram yet */

    place_for(w: number, h: number): Point | null;
    /* .returns: where add_box and add_text put what is given no place: the top left of the first free <w> x <h> rect on the page of the snapshot shown, or null when there is none */
    /* .details: the places tried are x = 40, 60, 80 ... and y = 40, 60, 80 ..., each while the rect stays 40 inside the page (x + <w> <= page.w - 40, y + <h> <= page.h - 40), row by row from the top, each row from the left. A place is free when the rect grown by 80 on every side overlaps the bbox (Shapes.bbox) of no element of the snapshot; rects that only touch do not overlap. So what is placed is 80 clear of everything: far from any free end's reach, with room for an arrow */
    /* .errors: there is no diagram yet; <w> or <h> is not a number, or is negative */

    /** changing **/

    add_box(text: string | null, at: Point | null, size: Size | null);
    /* .effect: adds a box of <size> with its top left at <at>, in the palette's first color, and with a <text> a text element in the middle of it (the middle of its block is the middle of the box: its top left is the box's x + (w - the block's w) / 2 and y + (h - the block's h) / 2, each rounded to one decimal; size 38 and bold, as Doc makes every new text). The text is added before the box: last_added() is the box's id, and its text's id is one less */
    /* .details: <size> null: 200 x 100, or what the text needs when that is more: w the text's block's w + 48, h its h + 48, each rounded up to a whole 20 (Shapes.text_block of the text at 38, bold). <at> null: place_for(w, h). Two steps of Diagram ("add text", "add box"); an LLM undoes with --rollback, which takes back the call */
    /* .errors: there is no diagram yet; <text> is blank, empty or only whitespace ("add_box: text is blank: give null for a box without text"), or neither a string nor null; <size> is not { w, h } or has a negative one ("add_box: size must be { w, h }, neither negative, or null for a size that fits the text"); <at> is not { x, y } ("add_box: at must be { x, y }, or null for a free place"); <at> is null and place_for gives null ("add_box: no free place for a <w> x <h> box on the page: give at"). Nothing is added when anything is refused: no text without its box */

    add_text(text: string, at: Point | null, in_box: ElementId | null);
    /* .effect: adds a text in the palette's first color: with its top left at <at>; or in the middle of the box <in_box> (as add_box puts its text: that box's text from now on); or, both null, at place_for of its block. last_added() is its id */
    /* .errors: there is no diagram yet; <text> is not a string, or is blank ("add_text: text is blank"); both <at> and <in_box> are given ("add_text: give at or in_box, not both"); <in_box> is not a box of the snapshot shown ("add_text: <in_box> is not a box of the snapshot shown: Llm.describe lists the boxes"); <at> is not { x, y }; both null and place_for gives null ("add_text: no free place for it on the page: give at") */

    connect(from: ElementId, to: ElementId, label: string | null);
    /* .effect: adds an arrow from the box <from> to the box <to> in the palette's first color (Diagram.connect), then with a <label> that is not "" sets it (Diagram.set_prop). The arrow is on those two boxes from the start and follows them when they move. last_added() is its id */
    /* .details: for an arrow that is not straight, or whose end is to sit elsewhere on the border: set_line_point (an end put within 24px of a box's border is on that box, the nearest; put anywhere else it is free) */
    /* .errors: there is no diagram yet; <label> is neither a string nor null ("connect: label must be a string, or null for none"); <from> or <to> is not a box of the snapshot shown ("connect: <id> is not a box of the snapshot shown: Llm.describe lists the boxes"); they are one box ("connect: from and to are one box: an arrow runs between two"); there is no room for an arrow between them, can_connect is false ("connect: boxes <from> and <to> overlap or all but touch: move one first (Llm.move)"). Nothing is added when anything is refused */

}

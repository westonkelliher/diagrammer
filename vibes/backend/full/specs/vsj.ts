// created: 2026-12-09, last_edited: 2026-12-10, author: claude
// note: not reviewed by weston. The standard protos and the base/working pair are stocker's (~/dev/grim/vibes/stocker/specs/vsj.ts)
// note: 09-Dec weston dropped increment 1 (v1 parity: "we don't need v1 parity"). What full/specs marks +inc1 is not planned and is never cut into specs/ (tools/cut_core.py)

/**** Vsj ****/
/* .description: the visual state (vsj) of the diagrammer: everything the page can draw without a roundtrip. A base and a working copy, set by Gui's events and diffed into Json Patches for the page. It holds the elements of the current snapshot as data (the page draws them with Render, laying its drag in progress over them) and every snapshot's thumbnail as a finished picture. What is not here is frontend state: a drag, a grab, a marquee, a brush stroke or a slider in motion, text being typed, an open dialog. */
import { type Hex, type Element, type ElementId } from "./shapes.js";
import { type SnapshotId } from "./doc.js";
import { type Field } from "./shapes.js";   // +inc1

/*** datashapes ***/
// # diagrammer
// @theme trio (~/prompts/trio-style-guide.md): dark first, every color from theme.css

type Vsj = {
    file: FileBar,
    history: HistoryBar,
    snapshots: SnapStrip,
    palette: PaletteBar,
    tools: ToolBar,
    canvas: Canvas,
    edit_pane: EditPane,   // +inc1
    diagrams: Diagrams,
    notif: Notif,
};
// @component Vsj
// header on top (.file, .history), .snapshots under it, .palette above .tools on the left, .canvas fills the rest
// the status bar at the bottom is the page's own (nothing of it is here): the key context, then the key hint (the keys of what is selected or going on, each a key badge and a plain verb: specs/gui.ts, move_selection), then tool, count selected, last key
// .edit_pane on the right of the canvas   // +inc1
// +inc5: the edit pane on the right of the canvas (weston's brainstorm), the page's own: drawn from .canvas (the selected elements, Shapes.fields), nothing of it is here (specs/gui.ts, set_prop). The canvas is narrower by its column

type FileBar = {
    name: string | null,   // the file's name without ".json"; null: never saved ("untitled")
    path: string | null,
    dirty: boolean,
    _events: ["new_diagram", "list_diagrams", "load_diagram", "save", "save_as",
        "export",   // +inc3
    ],
};
// @component FileBar
// .name in mono, a dot when .dirty; buttons New, Open, Save as, Save (the one primary button)
// +inc3: and two more, PNG and SVG, under the word "export": each sends export with its format

type HistoryBar = {
    can_undo: boolean,
    can_redo: boolean,
    undo_label: string,   // "move 3 elements": the tooltip of undo
    redo_label: string,
    _events: ["undo", "redo"],
};
// @component HistoryBar
// two icon buttons, each disabled when its can_ is false

type SnapStrip = {
    order: SnapshotId[],   // oldest on the left
    current: SnapshotId,
    by_id: Record<string, SnapThumb>,
    _events: ["new_snapshot", "select_snapshot",
        "rename_snapshot",   // +inc5
        "delete_snapshot",   // +inc5
        "set_snapshot_file", "open_snapshot_file",   // +inc6
    ],
};
type SnapThumb = {
    name: string,
    svg: string,   // the inside of an <svg viewBox="0 0 w h">, from Render
    file: string | null,   // the file the snapshot points at, as it is stored; null: none   // +inc6
};
// @component SnapStrip
// a row of thumbnails with their names, scrolls sideways, .current marked; a + at the right end
// +inc5: a double click on a thumbnail's name, or F2 for .current, opens a dialog of one field that renames it (rename_snapshot)
// +inc5: the thumbnail of .current has an × in its top right corner, with the key cap of delete-snapshot (S-<delete>, v1's key) beside it, while there is more than one snapshot (the last one is not deleted, so it has none): a click or the key sends delete_snapshot(.current). No question first: it is one undo step
// +inc6: a snapshot points at a file (weston, 09-Dec: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)"). A thumbnail whose .file is not null shows the file's name under the snapshot's name (what follows the last "/" of .file; the whole of it when nothing does), underlined, with a hand over it and "<.file> · click to open" as its title, as a line's label that points at a file is underlined: a click on it sends open_snapshot_file of that snapshot and does not show it. S-f (the canvas context, the snapshots section of the keybind list; f is a line's file) opens a dialog of one field for .current, "file this snapshot points at", filled with the path it has: RET or Set sends set_snapshot_file (a blank field: no file), ESC sends nothing. S-o sends open_snapshot_file(.current). For the mouse, the thumbnail of .current has a small button that opens that dialog, with the key cap of S-f beside it, as its × has: "+ file" while it points at none, a pencil beside the file's name once it does

type PaletteBar = {
    colors: Hex[],
    current: Hex,   // the color in hand
    _events: ["pick_color",
        "add_color", "change_color", "remove_color",   // +inc3
    ],
};
// @component PaletteBar
// swatches in rows of two, as many rows as it takes (a new diagram has ten colors, a file any number), the one equal to .current marked
// +inc3: the palette is edited here (09-Dec weston). After the last swatch a "+" tile, with the key badge of add-color (S-c): it opens the color dialog for a new color, starting from .current. A double click on a swatch (its first click takes the color, as now), or M-c for the swatch of .current, opens the dialog for that swatch; a swatch's title says so ("<hex> · double-click to edit")
// the color dialog is one of the page's dialogs (guiState, as the label's): a preview swatch over the checker (so alpha shows), one field with the color as text ("#rrggbb" or "#rrggbbaa"; capitals are taken and lowered), the browser's own color well (input type color) for the first six digits and a slider for alpha, 0 to 100 (100: no alpha byte); the three show one value. RET or the button (Add / Set) sends add_color / change_color; what is no Hex (the page's own check, modules/color.ts is_hex) cannot be sent, and the dialog says so. For a swatch there is also Remove (remove_color), not offered for the palette's only color. ESC sends nothing. No color math in the page beyond the alpha byte: v1's four OKLCH sliders are not brought back (+inc1's from_oklch, to_oklch stay out)   // +inc3 // -inc5
// +inc5: the color dialog is one of the page's dialogs (guiState, as the label's): a preview swatch over the checker (so alpha shows), one field with the color as text ("#rrggbb" or "#rrggbbaa"; capitals are taken and lowered), and under it the brainstorm's four sliders, "hue, luminosity, chroma, and alpha", in that order (v1's color editor): hue 0 to 360 in steps of 1 (h), luminosity 0 to 100 in steps of 0.5 (l x 100), chroma 0 to 100 in steps of 0.5 (c / 0.37 x 100), alpha 0 to 100 in steps of 1 (a x 100; 100: no alpha byte), each with its value beside it. The text and the sliders show one color: a slider moved makes the text Shapes.from_oklch of the four (the page's copy of Shapes), and says "chroma lowered to fit sRGB" when that clipped; a Hex typed puts the sliders at Shapes.to_oklch of it (what is no Hex moves nothing). The four values are guiState with the text, so a slider taken through gray keeps the hue it was at. Each track is drawn as what it would give, the other three held (13 stops of from_oklch; alpha: the color from clear to whole over the checker): those are the color being chosen, document data like a swatch, not the theme's. The browser's color well of +inc3 goes: the sliders do its work. RET or the button (Add / Set) sends add_color / change_color; what is no Hex (the page's own check, modules/color.ts is_hex) cannot be sent, and the dialog says so. For a swatch there is also Remove (remove_color), not offered for the palette's only color. ESC sends nothing. It opens on the color in hand (a new color) or on the swatch's
// +inc3: the keys 1 to 9 and 0 take the first ten swatches, which carry their key badges; a swatch after the tenth has none and is taken by a click; a key with no swatch does nothing
// the rail (palette and tools) scrolls when the window is too low for it, and shows that it does: a thin scrollbar in the theme's colors whenever there is more than fits (it was hidden: nothing said there were more swatches), and no swatch is cut by it

type Tool = "move" | "box" | "text" | "line" | "brush";
type ToolBar = {
    tool: Tool,
    _events: ["take_tool"],
};
// @component ToolBar
// move, box, text, line, brush

type Canvas = {
    w: number,
    h: number,
    order: ElementId[],                  // the order added
    elements: Record<string, Element>,   // by id, so a change of one element is a small patch
    selected: ElementId[],
    _events: ["select", "select_touching", "select_all", "add_box", "add_text", "add_line", "add_brush", "move_selection", "resize_box", "set_line_point", "set_text", "delete_selection",
        "nudge", "copy_selection", "paste", "select_inverse", "step_width",   // +inc1
        "swing_line", "straighten_line", "set_label", "set_file", "open_pointed_file",   // +inc3
        "set_prop", "toggle_kickback", "move_label",   // +inc5
        "duplicate_selection",   // +inc7
        "scale_selection",   // +inc8
    ],
};
// @component Canvas
// a white page; drawn by Render.page_svg from .elements with the page's drag in progress laid over; .selected get a dashed box, one selected line or box gets handles
// +inc3: with Shift down and exactly one line selected, only the handles of its two ends are drawn: a drag of one sends swing_line (specs/gui.ts), and the status bar says so. S-s sends straighten_line
// +inc7: S-d duplicates the selection (weston, 10-Dec: "also make shift-d duplicate like the prototype"): ghost copies of .selected follow the mouse, a grab of copies (the page's, as a grab is), until it is confirmed (duplicate_selection) or cancelled (nothing sent); the status bar shows the grab's keys
// +inc3: a line of .elements carries file. A line that points at a file has its label underlined and a hand over it (Render: the label's group has the class "file" and a <title> with the path); a shift click on it sends open_pointed_file, a plain click selects the line as before
// +inc2: a line of .elements carries from_box and to_box: the handle of an end that is on a box is drawn filled, and while an end is being placed the box it would land on is outlined (the page's copy of Links)
// +inc2: while exactly one line is selected (whenever its handles are drawn, not only during a drag), the box each of its ends is on is outlined as a landing box is (the class link-target, the theme's --link) and tagged: a small "from" at the outline of from_box, "to" at that of to_box, above its top left corner; both ends on one box: one outline, tagged "from · to". A free end has no outline. While an end is dragged, its outline and tag are on the box it would land on. Drawn from .elements alone (from_box, to_box): no new state, colors from the theme file (09-Dec weston, vibes/TODO_followup_attach_hotkeys.md)

type EditPane = {   // +inc1
    title: string,     // "box", "3 elements", "" when nothing is selected  // +inc1
    fields: Field[],   // only the properties every selected element has  // +inc1
    _events: ["set_prop"],   // +inc1
};   // +inc1
// @component EditPane   // +inc1
// one control per field; a mixed field shows "mixed"   // +inc1

type Diagrams = {
    dir: string,
    files: DiagramFileInfo[],   // newest first; as of the last list_diagrams
};
type DiagramFileInfo = { name: string, mtime: number };   // name: the file's name without ".json", as file.name and save_as's name; mtime: when it was last written, ms since 1970
// @component Diagrams
// the list in the open dialog (the dialog itself, its filter and its cursor are frontend state)

type Notif = {
    n: number,   // goes up by 1 with every notif, so the same text twice is still a change; 0: none yet
    text: string,
    kind: "info" | "done" | "danger",
};
// @component Notifs
// toast bottom-right, 3s

type JsonPatchOp = {
    op: string, // "add" | "remove" | "replace" (RFC 6902)
    path: string,
    value?: unknown,
};
type JsonPatch = Array<JsonPatchOp>;


/*** state ***/
var base: Vsj = {
    file: { name: null, path: null, dirty: false, _events: ["new_diagram", "list_diagrams", "load_diagram", "save", "save_as",
        "export",   // +inc3
    ] },
    history: { can_undo: false, can_redo: false, undo_label: "", redo_label: "", _events: ["undo", "redo"] },
    snapshots: { order: [], current: 0, by_id: {}, _events: ["new_snapshot", "select_snapshot",
        "rename_snapshot",   // +inc5
        "delete_snapshot",   // +inc5
        "set_snapshot_file", "open_snapshot_file",   // +inc6
    ] },
    palette: { colors: [], current: "#000000", _events: ["pick_color",
        "add_color", "change_color", "remove_color",   // +inc3
    ] },
    tools: { tool: "move", _events: ["take_tool"] },
    canvas: { w: 1600, h: 900, order: [], elements: {}, selected: [], _events: ["select", "select_touching", "select_all", "add_box", "add_text", "add_line", "add_brush", "move_selection", "resize_box", "set_line_point", "set_text", "delete_selection",
        "nudge", "copy_selection", "paste", "select_inverse", "step_width",   // +inc1
        "swing_line", "straighten_line", "set_label", "set_file", "open_pointed_file",   // +inc3
        "set_prop", "toggle_kickback", "move_label",   // +inc5
        "duplicate_selection",   // +inc7
        "scale_selection",   // +inc8
    ] },
    edit_pane: { title: "", fields: [], _events: ["set_prop"] },   // +inc1
    diagrams: { dir: "", files: [] },
    notif: { n: 0, text: "", kind: "info" },
};

var working: Vsj = structuredClone(base); // must be a copy by value, never an alias of base


/*** protos ***/
interface _interface {

    /** standard **/
    // every Vsj module has these

    is_event_allowed(event_name: string): boolean;
    /* .returns: true if and only if <event_name> appears in an _events array somewhere in state.working */
    /* .details: no event of the core is ever switched off, so a Gui event cannot be seen refused: this proto is tested here, on Vsj */

    get_full_vsj(): Vsj;
    /* .returns: a deep copy of state.working */

    get_diff(): JsonPatch;
    /* .returns: the Json Patch (RFC 6902) that transforms state.base into state.working */
    /* .details: the ambient json_diff; arrays are leaves (a changed array is one replace op of the whole array) */

    settle_diff();
    /* .effect: sets state.base to a deep copy of state.working */

    discard_diff();
    /* .effect: sets state.working to a deep copy of state.base */

    /** diagrammer **/

    show_file(path: string | null, dirty: boolean);
    /* .effect: sets file.path, file.dirty and file.name (the last part of <path> without ".json"; null for a null <path>) in state.working */

    show_history(can_undo: boolean, can_redo: boolean, undo_label: string, redo_label: string);
    /* .effect: sets the four members of history in state.working */

    show_snapshots(order: SnapshotId[], current: SnapshotId, names: Record<string, string>, svgs: Record<string, string>);   // -inc6
    /* .effect: sets snapshots.order, snapshots.current and snapshots.by_id (name and svg of each id of <order>) in state.working */   // -inc6
    show_snapshots(order: SnapshotId[], current: SnapshotId, names: Record<string, string>, svgs: Record<string, string>, files: Record<string, string>);   // +inc6
    /* .effect: sets snapshots.order, snapshots.current and snapshots.by_id (name, svg and file of each id of <order>) in state.working. <files> has the file of each snapshot that points at one, by id: an id of <order> it lacks gets file null */   // +inc6
    /* .errors: <names> or <svgs> lacks an id of <order> */

    show_palette(colors: Hex[], current: Hex);
    /* .effect: sets palette.colors and palette.current in state.working */

    show_tool(tool: Tool);
    /* .effect: sets tools.tool in state.working */

    show_canvas(w: number, h: number, elements: Element[], selected: ElementId[]);
    /* .effect: sets canvas.w, canvas.h, canvas.order (the ids of <elements>, in order), canvas.elements (by id) and canvas.selected in state.working */

    show_diagrams(dir: string, files: DiagramFileInfo[]);
    /* .effect: sets diagrams.dir and diagrams.files in state.working */

    notify(text: string, kind: "info" | "done" | "danger");
    /* .effect: in state.working, sets notif.text and notif.kind and adds 1 to notif.n */

    /** +inc1 (dropped): the edit pane **/

    show_edit_pane(title: string, fields: Field[]);
    /* .effect: sets edit_pane.title and edit_pane.fields in state.working */

}

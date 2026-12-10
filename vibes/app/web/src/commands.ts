// created: 2026-12-09, last_edited: 2026-12-10, author: claude
// note: not reviewed by weston. The page's commands and their default keys, for the real molten-key (v1 only
// imitated it). The keys are v1's (prototype main.js, the B(...) lines), for what the core can do; undo and redo
// are new: C-z and C-S-z, Blender's, as v1's other keys are. +3: export (C-e png, C-S-e svg) and the keys of one
// selected line (the context `line`: TAB label, f file, o open the file). The follow-up: S-s straightens that
// line, and the palette is edited (S-c a new color, M-c the swatch of the color in hand: v1's keys). +5: k turns the
// kickback arrow of the selected lines on or off, F2 renames the snapshot shown (v1's keys), and a field of the edit
// pane being typed in is a context of its own, `pane` (RET sets it, ESC puts it back). 09-Dec weston ("split up
// hotkeys into more sections. make sure we can delete a snapshot"): S-<delete> deletes the snapshot shown (v1's key),
// and the keybind list shows its keys in titled sections (keybind_sections, below): display only, the contexts and
// so what a key does are as they were.
// +6 (weston: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)"): S-f
// the file the snapshot shown points at, S-o opens it. +7 (weston: "also make shift-d duplicate like the
// prototype"): S-d duplicates the selection and grabs the copies (v1's key).
import type { Group } from "../molten-key/command_pane/keys.ts"
import { MOLTENKEY, moltenkey_bindings } from "../molten-key/command_pane/default_bindings.ts"

// a context and its own keys; it inherits its parent's. `moltenkey` is the top of every application's tree and
// holds C-? (molten-toggle-pane), which no context may rebind. Typing contexts (text-edit, dialog) and grab are
// not under canvas, so a letter typed there is never a tool
export const default_bindings: Group[] = [
    moltenkey_bindings,
    { context: "global", parent: MOLTENKEY, keys: [
        ["C-s", "save"], ["C-S-s", "save-as"], ["C-o", "open"], ["M-n", "new-diagram"], ["M-t", "toggle-theme"],
        ["C-e", "export-png"], ["C-S-e", "export-svg"],
    ] },
    { context: "canvas", parent: "global", keys: [
        ["v", "tool-move"], ["r", "tool-box"], ["t", "tool-text"], ["l", "tool-line"], ["p", "tool-brush"],
        ["g", "grab"], ["s", "scale"], ["a", "select-all"], ["M-a", "deselect-all"], ["C-i", "select-invert"], ["b", "box-select"],
        ["x", "delete"], ["<delete>", "delete"], ["TAB", "edit-text"],
        ["C-z", "undo"], ["C-S-z", "redo"],
        ["1", "color-1"], ["2", "color-2"], ["3", "color-3"], ["4", "color-4"], ["5", "color-5"],
        ["6", "color-6"], ["7", "color-7"], ["8", "color-8"], ["9", "color-9"], ["0", "color-10"],
        ["S-n", "new-snapshot"], [",", "prev-snapshot"], [".", "next-snapshot"],
        ["S-c", "add-color"], ["M-c", "edit-color"],
        ["k", "toggle-kickback"], ["<f2>", "rename-snapshot"], ["S-<delete>", "delete-snapshot"],
        ["S-f", "edit-snapshot-file"], ["S-o", "open-snapshot-file"], ["S-d", "duplicate"],
        ["?", "toggle-keybinds"], ["ESC", "escape"],
    ] },
    // the canvas while exactly one line is selected with the move tool: TAB is the line's label here, a text's text in canvas
    { context: "line", parent: "canvas", keys: [
        ["TAB", "edit-label"], ["f", "edit-file"], ["o", "open-file"], ["S-s", "straighten-line"],
    ] },
    { context: "grab", parent: MOLTENKEY, keys: [
        ["x", "grab-x"], ["y", "grab-y"], ["RET", "grab-confirm"], ["SPC", "grab-confirm"], ["ESC", "grab-cancel"],
    ] },
    { context: "text-edit", parent: MOLTENKEY, keys: [
        ["RET", "text-commit"], ["ESC", "text-commit"],
    ] },
    // a field of the edit pane being typed in (+5): a letter is a letter there, never a tool
    { context: "pane", parent: MOLTENKEY, keys: [
        ["RET", "pane-commit"], ["ESC", "pane-cancel"],
    ] },
    { context: "dialog", parent: MOLTENKEY, keys: [
        ["RET", "dlg-confirm"], ["ESC", "dlg-cancel"], ["<up>", "dlg-up"], ["<down>", "dlg-down"],
    ] },
]

// what each command does, for the keybind list
export const descriptions: Record<string, string> = {
    "molten-toggle-pane": "show / hide keybinds",
    "save": "save diagram",
    "save-as": "save diagram as…",
    "open": "open diagram…",
    "new-diagram": "new diagram",
    "toggle-theme": "dark / light theme",
    "export-png": "export the snapshot as png",
    "export-svg": "export the snapshot as svg",
    "edit-label": "line label…",
    "edit-file": "file the line points at…",
    "open-file": "open the line's file in emacs",
    "straighten-line": "straighten the line",
    "add-color": "add a palette color…",
    "edit-color": "edit the color in hand…",
    "toggle-keybinds": "show / hide keybinds",
    "toggle-kickback": "kickback arrow on / off (selected lines)",
    "rename-snapshot": "rename the snapshot shown…",
    "delete-snapshot": "delete the snapshot shown",
    "edit-snapshot-file": "file the snapshot shown points at…",
    "open-snapshot-file": "open the snapshot's file in emacs",
    "duplicate": "duplicate selection and grab the copies",
    "pane-commit": "set the field",
    "pane-cancel": "put the field back",
    "tool-move": "move tool",
    "tool-box": "box tool",
    "tool-text": "text tool",
    "tool-line": "line tool",
    "tool-brush": "brush tool",
    "grab": "grab / move selection",
    "scale": "scale selection (about its middle)",
    "select-all": "select all",
    "deselect-all": "deselect all",
    "select-invert": "invert selection",
    "box-select": "box select (next drag)",
    "delete": "delete selection",
    "edit-text": "edit text",
    "undo": "undo",
    "redo": "redo",
    "color-1": "palette color 1",
    "color-2": "palette color 2",
    "color-3": "palette color 3",
    "color-4": "palette color 4",
    "color-5": "palette color 5",
    "color-6": "palette color 6",
    "color-7": "palette color 7",
    "color-8": "palette color 8",
    "color-9": "palette color 9",
    "color-10": "palette color 10",
    "new-snapshot": "new snapshot (copy of the one shown)",
    "prev-snapshot": "previous snapshot",
    "next-snapshot": "next snapshot",
    "escape": "cancel / move tool / deselect",
    "grab-x": "constrain to x",
    "grab-y": "constrain to y",
    "grab-confirm": "confirm move / scale",
    "grab-cancel": "cancel move / scale",
    "text-commit": "finish editing",
    "dlg-confirm": "confirm",
    "dlg-cancel": "cancel",
    "dlg-up": "previous file",
    "dlg-down": "next file",
}

// the keybind list's sections, in the order shown, each with its title and its commands in order. Display only:
// a key works in its context (default_bindings) whatever section it is shown in. A section shows the keys of
// its commands in the contexts that are live now (the current one up to the top), so `line` shows only while one
// line is selected. What no section names (grab, a dialog, text being typed) is shown under its context's name
export const keybind_sections: { title: string, commands: string[] }[] = [
    { title: "file", commands: ["new-diagram", "open", "save", "save-as", "export-png", "export-svg"] },
    { title: "tools", commands: ["tool-move", "tool-box", "tool-text", "tool-line", "tool-brush"] },
    { title: "select", commands: ["select-all", "deselect-all", "select-invert", "box-select", "escape"] },
    { title: "edit", commands: ["grab", "scale", "duplicate", "delete", "edit-text", "toggle-kickback", "undo", "redo"] },
    { title: "colors", commands: ["color-1", "color-2", "color-3", "color-4", "color-5", "color-6", "color-7", "color-8", "color-9", "color-10", "add-color", "edit-color"] },
    { title: "snapshots", commands: ["new-snapshot", "prev-snapshot", "next-snapshot", "rename-snapshot", "delete-snapshot", "edit-snapshot-file", "open-snapshot-file"] },
    { title: "line", commands: ["edit-label", "edit-file", "open-file", "straighten-line"] },
    { title: "view / help", commands: ["toggle-theme", "toggle-keybinds"] },
]

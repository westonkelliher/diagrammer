// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. The page's commands and their default keys, for the real molten-key (v1 only
// imitated it). The keys are v1's (prototype main.js, the B(...) lines), for what the core can do; undo and redo
// are new: C-z and C-S-z, Blender's, as v1's other keys are. Later increments add theirs (the edit pane, copy and
// paste, nudge, kickback, width, palette editing, snapshot rename and delete).
import type { Group } from "../molten-key/command_pane/keys.ts"
import { MOLTENKEY, moltenkey_bindings } from "../molten-key/command_pane/default_bindings.ts"

// a context and its own keys; it inherits its parent's. `moltenkey` is the top of every application's tree and
// holds C-? (molten-toggle-pane), which no context may rebind. Typing contexts (text-edit, dialog) and grab are
// not under canvas, so a letter typed there is never a tool
export const default_bindings: Group[] = [
    moltenkey_bindings,
    { context: "global", parent: MOLTENKEY, keys: [
        ["C-s", "save"], ["C-S-s", "save-as"], ["C-o", "open"], ["M-n", "new-diagram"], ["M-t", "toggle-theme"],
    ] },
    { context: "canvas", parent: "global", keys: [
        ["v", "tool-move"], ["r", "tool-box"], ["t", "tool-text"], ["l", "tool-line"], ["p", "tool-brush"],
        ["g", "grab"], ["a", "select-all"], ["M-a", "deselect-all"], ["C-i", "select-invert"], ["b", "box-select"],
        ["x", "delete"], ["<delete>", "delete"], ["TAB", "edit-text"],
        ["C-z", "undo"], ["C-S-z", "redo"],
        ["1", "color-1"], ["2", "color-2"], ["3", "color-3"], ["4", "color-4"], ["5", "color-5"],
        ["6", "color-6"], ["7", "color-7"], ["8", "color-8"], ["9", "color-9"], ["0", "color-10"],
        ["S-n", "new-snapshot"], [",", "prev-snapshot"], [".", "next-snapshot"],
        ["?", "toggle-keybinds"], ["ESC", "escape"],
    ] },
    { context: "grab", parent: MOLTENKEY, keys: [
        ["x", "grab-x"], ["y", "grab-y"], ["RET", "grab-confirm"], ["SPC", "grab-confirm"], ["ESC", "grab-cancel"],
    ] },
    { context: "text-edit", parent: MOLTENKEY, keys: [
        ["RET", "text-commit"], ["ESC", "text-commit"],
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
    "toggle-keybinds": "show / hide keybinds",
    "tool-move": "move tool",
    "tool-box": "box tool",
    "tool-text": "text tool",
    "tool-line": "line tool",
    "tool-brush": "brush tool",
    "grab": "grab / move selection",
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
    "grab-confirm": "confirm move",
    "grab-cancel": "cancel move",
    "text-commit": "finish editing",
    "dlg-confirm": "confirm",
    "dlg-cancel": "cancel",
    "dlg-up": "previous file",
    "dlg-down": "next file",
}

// The key table: every command, its key, section, context and control (contracts/keys.md).
// It drives key handling, the badges on controls, the `?` list and the status-bar hints.

export const SECTIONS = ["File", "Tools", "Select", "Edit", "Colors", "Snapshots", "Line", "View / Help"] as const;
export type Section = (typeof SECTIONS)[number];

/** When a command is live. main.ts decides each from the page state. */
export type Context =
  | "always"
  | "selection"     // something is selected
  | "oneText"       // exactly one element is selected and it is a text
  | "lines"         // the selection is one or more lines and nothing else
  | "canUndo" | "canRedo"
  | "manySnapshots" // more than one snapshot exists
  | "snapshotFile"  // the shown snapshot has a file
  | "lineFile"      // "lines", and the first has a file
  | "manyColors";   // the palette has more than one color

export type Command = {
  id: string;
  section: Section;
  label: string;
  /** Emacs-style: C- ctrl, S- shift, M- alt. The first is the badge. Empty for pointer gestures. */
  keys: string[];
  /** How the keys are shown when that differs from `keys` (ranges, pointer gestures). */
  shown?: string[];
  context: Context;
  /** The control's `data-cmd`; null = a pointer gesture with no button. */
  control: string | null;
  /** Runs even while a text or field has focus. */
  inField?: boolean;
  /** Short word for the status bar. */
  hint?: string;
};

const c = (
  id: string, section: Section, label: string, keys: string[], context: Context = "always", more: Partial<Command> = {},
): Command => ({ id, section, label, keys, context, control: id, ...more });

export const COMMANDS: Command[] = [
  c("file.new", "File", "New diagram", ["M-n"], "always", { inField: true }),
  c("file.open", "File", "Open", ["C-o"], "always", { inField: true }),
  c("file.save", "File", "Save", ["C-s"], "always", { inField: true }),
  c("file.saveAs", "File", "Save as", ["C-S-s"], "always", { inField: true }),
  c("export.svg", "File", "Export SVG", ["C-e"], "always", { inField: true }),
  c("export.png", "File", "Export PNG", ["C-S-e"], "always", { inField: true }),

  c("tool.box", "Tools", "Box", ["b"], "always", { hint: "box" }),
  c("tool.text", "Tools", "Text", ["t"], "always", { hint: "text" }),
  c("tool.line", "Tools", "Line", ["l"], "always", { hint: "line" }),
  c("tool.brush", "Tools", "Brush", ["p"], "always", { hint: "brush" }),
  c("tool.move", "Tools", "Move / select", ["v"], "always", { hint: "move" }),

  c("select.all", "Select", "All", ["a"], "always", { hint: "all" }),
  c("select.none", "Select", "None", ["M-a"], "selection"),
  c("select.pick", "Select", "Pick / toggle", [], "always", { control: null, shown: ["click", "S-click"] }),
  c("select.marquee", "Select", "Marquee (S- adds)", [], "always", { control: null, shown: ["drag"] }),

  c("edit.grab", "Edit", "Grab (move)", ["g"], "selection", { hint: "move" }),
  c("edit.grabConfirm", "Edit", "Grab: confirm", [], "selection", { control: null, shown: ["RET", "click"] }),
  c("edit.grabCancel", "Edit", "Grab: cancel", [], "selection", { control: null, shown: ["ESC", "right click"] }),
  c("edit.duplicate", "Edit", "Duplicate", ["S-d"], "selection", { hint: "duplicate" }),
  c("edit.delete", "Edit", "Delete", ["x", "DEL"], "selection", { hint: "delete" }),
  c("edit.text", "Edit", "Edit text", ["RET"], "oneText", { shown: ["RET", "double click"], hint: "edit text" }),
  c("edit.undo", "Edit", "Undo", ["C-z"], "canUndo"),
  c("edit.redo", "Edit", "Redo", ["C-S-z"], "canRedo"),

  c("color.pick", "Colors", "Pick swatch 1-10", ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"], "always", { shown: ["1-9", "0"] }),
  c("color.add", "Colors", "Add a color", ["c"]),
  c("color.edit", "Colors", "Edit current", ["S-c"]),
  c("color.remove", "Colors", "Remove current", ["M-c"], "manyColors"),

  c("snap.new", "Snapshots", "New (copy of selected)", ["n"]),
  c("snap.prev", "Snapshots", "Previous", ["["], "manySnapshots"),
  c("snap.next", "Snapshots", "Next", ["]"], "manySnapshots"),
  c("snap.rename", "Snapshots", "Rename", ["<f2>"]),
  c("snap.delete", "Snapshots", "Delete", ["S-x"], "manySnapshots"),
  c("snap.setFile", "Snapshots", "Set file", ["S-f"]),
  c("snap.openFile", "Snapshots", "Open file", ["S-o"], "snapshotFile"),

  c("line.kickback", "Line", "Kickback", ["k"], "lines", { hint: "kickback" }),
  c("line.straighten", "Line", "Straighten", ["S-s"], "lines", { hint: "straighten" }),
  c("line.label", "Line", "Edit label", ["RET"], "lines", { hint: "label" }),
  c("line.setFile", "Line", "Set file", ["f"], "lines", { hint: "set file" }),
  c("line.openFile", "Line", "Open file", ["o"], "lineFile", { shown: ["o", "S-click label"], hint: "open file" }),
  c("line.rotate", "Line", "Rotate and scale", [], "lines", { control: null, shown: ["S-drag end"] }),

  c("help.keys", "View / Help", "Key list", ["?"]),
  c("view.theme", "View / Help", "Theme dark / light", ["S-t"]),
  c("ui.escape", "View / Help", "Close dialog, cancel gesture", ["ESC"]),
];

export const command = (id: string): Command => {
  const found = COMMANDS.find((cmd) => cmd.id === id);
  if (!found) throw new Error("no command " + id);
  return found;
};
/** The keys as shown on a badge or in the list. */
export const shownKeys = (cmd: Command): string[] => cmd.shown ?? cmd.keys;
export const badge = (cmd: Command): string => cmd.keys[0] ?? "";

const NAMED: Record<string, string> = { Enter: "RET", Escape: "ESC", Delete: "DEL", F2: "<f2>" };

/** A key event as an emacs-style combo, or null for a bare modifier. */
export function comboOf(e: KeyboardEvent): string | null {
  let base: string;
  let shift = e.shiftKey;
  if (e.key in NAMED) base = NAMED[e.key];
  else if (e.key.length === 1) {
    if (/[a-z]/i.test(e.key)) base = e.key.toLowerCase();
    else { base = e.key; shift = false; } // "?", "[", digits: the character already says it
  } else return null;
  return (e.ctrlKey || e.metaKey ? "C-" : "") + (shift ? "S-" : "") + (e.altKey ? "M-" : "") + base;
}

const canon = (key: string): string => {
  // table order is C-S-M-; accept any order of the prefixes
  const mods = new Set<string>();
  let rest = key;
  while (rest.length > 2 && /^[CSM]-/.test(rest)) { mods.add(rest[0]); rest = rest.slice(2); }
  return (mods.has("C") ? "C-" : "") + (mods.has("S") ? "S-" : "") + (mods.has("M") ? "M-" : "") + rest;
};

export type Dispatch = {
  /** A text or field has the focus: single keys are dead. */
  inField: boolean;
  /** A dialog is open: it owns the keyboard. */
  blocked: boolean;
  live: (cmd: Command) => boolean;
  run: (cmd: Command, combo: string) => void;
};

/** The one key dispatcher. Returns true when a command ran. */
export function dispatchKey(e: KeyboardEvent, d: Dispatch): boolean {
  const combo = comboOf(e);
  if (!combo) return false;
  const matches = COMMANDS.filter((cmd) => cmd.keys.some((k) => canon(k) === combo));
  if (matches.length === 0) return false;
  // Our chords never fall through to the browser (C-s, C-o, ...), live or not.
  if (e.ctrlKey || e.metaKey || e.altKey) e.preventDefault();
  if (d.blocked) return false;
  for (const cmd of matches) {
    if (d.inField && !cmd.inField) continue;
    if (!d.live(cmd)) continue;
    e.preventDefault();
    d.run(cmd, combo);
    return true;
  }
  return false;
}

// State and wiring.
import type { Diagram, DiagramTheme, Element, Color, Line } from "./model.ts";
import {
  newDiagram, deleteElements, setKickback, straighten, recolor, paletteAdd, paletteEdit, paletteRemove,
  newSnapshot, renameSnapshot, deleteSnapshot, setSnapshotFile,
} from "./model.ts";
import { setMeasure } from "./geometry.ts";
import { render, embedFont } from "./render.ts";
import { PAGE_W, PAGE_H } from "./geometry.ts";
import {
  getDiagramTheme, getInfo, listDiagrams, loadDiagram, saveDiagram, openFile, exportFile, dataUri, NAME_RULE,
} from "./api.ts";
import { encode, decode } from "./format.ts";
import { createHistory, push, undo, redo, canUndo, canRedo, markSaved, isUnsaved } from "./history.ts";
import type { Command } from "./keys.ts";
import { command, dispatchKey } from "./keys.ts";
import { initTools } from "./tools.ts";
import type { Tools } from "./tools.ts";
import { initUi } from "./ui.ts";
import type { Ui } from "./ui.ts";

export type Tool = "box" | "text" | "line" | "brush" | "move";

export type State = {
  theme: DiagramTheme;
  /** The document as committed. */
  doc: Diagram;
  /** A gesture in progress shows this instead of `doc`. */
  preview: Diagram | null;
  /** Index of the snapshot on the page. */
  shown: number;
  /** Ids of the selected elements of the shown snapshot. */
  selection: string[];
  tool: Tool;
  /** Index of the current color in the palette. */
  colorIndex: number;
  /** The diagram's name, null until saved. */
  name: string | null;
};

export type App = {
  state: State;
  view(): Diagram;
  elements(): Element[];
  selected(): Element[];
  color(): Color;
  /** Makes `doc` the document: one undo step. */
  commit(doc: Diagram, shown?: number): void;
  setPreview(doc: Diagram | null): void;
  select(ids: string[]): void;
  /** Choosing a tool clears the selection (FR-004), unless the tool change follows a drawing. */
  setTool(tool: Tool, selection?: string[]): void;
  pickColor(index: number): void;
  /** Puts another snapshot on the page; the selection is cleared. */
  show(index: number): void;
  /** Renames the shown snapshot; false when the name is empty or already used. */
  renameSnapshot(name: string): boolean;
  /** Opens a file in the editor and reports how it went. */
  openPath(path: string): Promise<void>;
  run(id: string, combo?: string): void;
  isLive(cmd: Command): boolean;
  grabbing(): boolean;
  /** Changes whenever the committed document does. */
  docStamp(): number;
  /** The document differs from what was last saved or opened. */
  unsaved(): boolean;
  toast(message: string, kind?: "info" | "done" | "danger"): void;
  refresh(): void;
};

const $ = (id: string): HTMLElement => document.getElementById(id)!;

function isField(el: Element | globalThis.Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable;
}

async function start(): Promise<void> {
  const theme = await getDiagramTheme();
  await Promise.all([document.fonts.load('700 38px "DM Sans"'), document.fonts.load('400 12px "JetBrains Mono"')]);

  // Text is measured with the real font, so label boxes and selection marks fit.
  const ctx = document.createElement("canvas").getContext("2d")!;
  ctx.font = '700 100px "DM Sans", sans-serif';
  setMeasure((text, size) => (ctx.measureText(text).width * size) / 100);

  const state: State = {
    theme, doc: newDiagram(theme.default_palette), preview: null, shown: 0, selection: [], tool: "move", colorIndex: 0, name: null,
  };
  let stamp = 1;
  let history = createHistory(state.doc);
  let tools!: Tools;
  let ui!: Ui;
  let drawn: unknown = null;
  let picked: { els: Element[]; ids: string[]; out: Element[] } | null = null;

  const app: App = {
    state,
    view: () => state.preview ?? state.doc,
    elements: () => app.view().snapshots[state.shown].elements,
    selected: () => {
      // asked many times per refresh (every control's liveness): one pass per (snapshot, selection)
      const els = app.elements();
      if (!picked || picked.els !== els || picked.ids !== state.selection) {
        const ids = new Set(state.selection);
        picked = { els, ids: state.selection, out: els.filter((el) => ids.has(el.id)) };
      }
      return picked.out;
    },
    color: () => state.doc.palette[Math.min(state.colorIndex, state.doc.palette.length - 1)],
    commit(doc, shown) {
      state.preview = null;
      if (shown !== undefined) state.shown = shown;
      if (doc !== state.doc) {
        state.doc = doc;
        stamp++;
        push(history, { diagram: doc, shown: state.shown });
      }
      const ids = new Set(app.elements().map((el) => el.id));
      state.selection = state.selection.filter((id) => ids.has(id));
      app.refresh();
    },
    setPreview(doc) {
      state.preview = doc;
      app.refresh();
    },
    select(ids) {
      state.selection = ids;
      app.refresh();
    },
    setTool(tool, selection = []) {
      state.tool = tool;
      state.selection = selection;
      app.refresh();
    },
    pickColor(index) {
      if (index < 0 || index >= state.doc.palette.length) return;
      state.colorIndex = index;
      // A picked swatch is the current color, and every selected element takes it (FR-023).
      app.commit(recolor(state.doc, state.shown, state.selection, state.doc.palette[index]));
    },
    show(index) {
      if (index < 0 || index >= state.doc.snapshots.length || index === state.shown) return;
      tools.cancel();
      state.preview = null;
      state.shown = index;
      state.selection = [];
      app.refresh();
    },
    renameSnapshot(name) {
      const doc = renameSnapshot(state.doc, state.shown, name);
      if (doc) app.commit(doc);
      return doc !== null;
    },
    openPath: (path) => openPath(path),
    run(id, combo) {
      const cmd = command(id);
      if (!app.isLive(cmd)) return;
      handlers[id]?.(combo ?? "");
    },
    isLive(cmd) {
      if (!(cmd.id in handlers)) return false;
      const selected = app.selected();
      switch (cmd.context) {
        case "always": return true;
        case "selection": return selected.length > 0;
        case "oneText": return selected.length === 1 && selected[0].kind === "text";
        case "lines": return selected.length > 0 && selected.every((el) => el.kind === "line");
        case "lineFile": return selected.length > 0 && selected.every((el) => el.kind === "line") && selected[0].kind === "line" && !!selected[0].file;
        case "manySnapshots": return state.doc.snapshots.length > 1;
        case "snapshotFile": return !!state.doc.snapshots[state.shown].file;
        case "manyColors": return state.doc.palette.length > 1;
        case "canUndo": return canUndo(history);
        case "canRedo": return canRedo(history);
      }
    },
    grabbing: () => tools.grabbing(),
    docStamp: () => stamp,
    unsaved: () => isUnsaved(history),
    toast: (message, kind) => ui.toast(message, kind),
    refresh() {
      const snapshot = app.view().snapshots[state.shown];
      if (snapshot !== drawn) {
        $("drawing").innerHTML = render(snapshot, theme);
        drawn = snapshot;
      }
      tools.draw();
      ui.update();
    },
  };

  // ---- the diagram as a whole: new, open, save ----

  /** Puts another diagram on the page; its history starts empty and it counts as saved. */
  function setDocument(doc: Diagram, name: string | null): void {
    tools.cancel();
    state.doc = doc;
    state.preview = null;
    state.shown = 0;
    state.selection = [];
    state.colorIndex = 0;
    state.tool = "move";
    state.name = name;
    stamp++;
    history = createHistory(doc);
    window.history.replaceState(null, "", name ? "/?open=" + encodeURIComponent(name) : "/");
    app.refresh();
  }
  /** Asks before unsaved changes are dropped. True = go on. */
  async function mayDrop(): Promise<boolean> {
    if (!isUnsaved(history)) return true;
    return ui.confirm("Unsaved changes", `"${state.name ?? "untitled"}" has changes that are not saved. Drop them?`, "Drop changes");
  }
  /** Loads a diagram by name. A file that is not a valid diagram gives a message and changes nothing. */
  async function openNamed(name: string): Promise<boolean> {
    let text: string;
    try {
      text = await loadDiagram(name);
    } catch (e) {
      ui.toast(`Could not open "${name}": ${(e as Error).message}`, "danger");
      return false;
    }
    const decoded = decode(text);
    if (!decoded.ok) {
      ui.toast(`"${name}" is not a valid diagram (${decoded.error}). Nothing was changed.`, "danger");
      return false;
    }
    setDocument(decoded.diagram, name);
    return true;
  }
  async function openDialog(): Promise<void> {
    if (!(await mayDrop())) return;
    const list = await listDiagrams();
    const when = (ms: number): string => new Date(ms).toLocaleString();
    const name = await ui.choose("Open a diagram", list.map((d) => ({ name: d.name, note: when(d.mtime) })), "No diagrams in this folder yet.");
    if (name !== null) await openNamed(name);
  }
  async function save(as: boolean): Promise<void> {
    let name = state.name;
    if (as || name === null) {
      const typed = await ui.prompt(as ? "Save as" : "Save", "Diagram name", name ?? "", "letters, digits, space, _ . -");
      if (typed === null) return;
      name = typed.trim().replace(/\.json$/, "");
      if (!NAME_RULE.test(name)) {
        ui.toast("That name will not do: use letters, digits, space, _ . - and start with a letter or digit.", "danger");
        return;
      }
      if (name !== state.name && (await listDiagrams()).some((d) => d.name === name)) {
        if (!(await ui.confirm("Replace?", `A diagram named "${name}" exists. Replace it?`, "Replace"))) return;
      }
    }
    const saving = state.doc;
    try {
      await saveDiagram(name, encode(saving));
    } catch (e) {
      ui.toast(`Not saved: ${(e as Error).message}`, "danger");
      return;
    }
    state.name = name;
    if (state.doc === saving) markSaved(history);
    else history.saved = saving;
    window.history.replaceState(null, "", "/?open=" + encodeURIComponent(name));
    ui.toast(`Saved "${name}"`, "done");
    app.refresh();
  }
  function step(entry: { diagram: Diagram; shown: number } | null): void {
    if (!entry) return;
    tools.cancel();
    state.doc = entry.diagram;
    state.preview = null;
    state.shown = entry.shown;
    stamp++;
    const ids = new Set(app.elements().map((el) => el.id));
    state.selection = state.selection.filter((id) => ids.has(id));
    state.colorIndex = Math.min(state.colorIndex, state.doc.palette.length - 1);
    app.refresh();
  }

  /** Opens a file in the editor and says how it went: success only when the editor really has it (FR-019). */
  async function openPath(path: string): Promise<void> {
    try {
      await openFile(path);
      ui.toast(`Opened ${path} in the editor`, "done");
    } catch (e) {
      ui.toast(`Could not open ${path}: ${(e as Error).message}`, "danger");
    }
  }
  // ---- export: the shown snapshot, the whole page, no interface marks (FR-035) ----

  let font: Promise<string> | null = null;
  /** The export SVG is the page's own render string, plus the font. */
  async function exportSvg(): Promise<string> {
    font ??= dataUri("/web/fonts/dm-sans-latin-700-normal.woff2", "font/woff2");
    return embedFont(render(state.doc.snapshots[state.shown], theme), await font);
  }
  /** SVG → Image → 1600 × 900 canvas → PNG. */
  async function rasterize(svg: string): Promise<Blob> {
    const img = new Image();
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    canvas.getContext("2d")!.drawImage(img, 0, 0, PAGE_W, PAGE_H);
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no PNG"))), "image/png"));
  }
  /** <diagram>__<snapshot>, kept to the characters a file name may have here. */
  function exportName(): string {
    const safe = (s: string): string => s.replace(/[^A-Za-z0-9 _.-]/g, "_");
    const name = `${safe(state.name ?? "untitled")}__${safe(state.doc.snapshots[state.shown].name)}`;
    return /^[A-Za-z0-9]/.test(name) ? name : "x" + name;
  }
  async function exportAs(kind: "svg" | "png"): Promise<void> {
    try {
      const svg = await exportSvg();
      const path = await exportFile(`${exportName()}.${kind}`, kind === "svg" ? svg : await rasterize(svg));
      ui.toast(`Exported ${path}`, "done");
    } catch (e) {
      ui.toast(`Not exported: ${(e as Error).message}`, "danger");
    }
  }

  const selectedLines = (): Line[] => app.selected().filter((el): el is Line => el.kind === "line");

  const handlers: Record<string, (combo: string) => void> = {
    "file.new": async () => { if (await mayDrop()) setDocument(newDiagram(theme.default_palette), null); },
    "file.open": () => { void openDialog(); },
    "file.save": () => { void save(false); },
    "file.saveAs": () => { void save(true); },
    "export.svg": () => { void exportAs("svg"); },
    "export.png": () => { void exportAs("png"); },
    "edit.undo": () => step(undo(history)),
    "edit.redo": () => step(redo(history)),
    "tool.box": () => app.setTool("box"),
    "tool.text": () => app.setTool("text"),
    "tool.line": () => app.setTool("line"),
    "tool.brush": () => app.setTool("brush"),
    "tool.move": () => app.setTool("move"),
    "select.all": () => app.select(app.elements().map((el) => el.id)),
    "select.none": () => app.select([]),
    "edit.grab": () => tools.startGrab(false),
    "edit.duplicate": () => tools.startGrab(true),
    "edit.delete": () => app.commit(deleteElements(state.doc, state.shown, state.selection)),
    "edit.text": () => tools.editText(state.selection[0]),
    "line.kickback": () => {
      const lines = selectedLines();
      app.commit(setKickback(state.doc, state.shown, lines.map((l) => l.id), !lines.every((l) => l.kickback)));
    },
    "line.straighten": () => app.commit(straighten(state.doc, state.shown, state.selection)),
    "line.label": () => ui.focusField("line.label"),
    "line.setFile": () => ui.focusField("line.setFile"),
    "line.openFile": () => { const file = selectedLines()[0]?.file; if (file) void openPath(file); },
    "color.pick": (combo) => app.pickColor((Number(combo) + 9) % 10),
    "color.add": async () => {
      const color = await ui.pickColor("Add a color", app.color(), () => {});
      if (!color) return;
      state.colorIndex = state.doc.palette.length;
      app.commit(paletteAdd(state.doc, color));
    },
    "color.edit": async () => {
      // The palette follows the sliders; the whole edit is one undo step, made on OK.
      const index = state.colorIndex;
      const base = state.doc;
      const color = await ui.pickColor("Edit this color", app.color(), (c) => app.setPreview(paletteEdit(base, index, c)));
      if (state.doc !== base) return;
      if (color) app.commit(paletteEdit(base, index, color));
      else app.setPreview(null);
    },
    "color.remove": () => {
      const doc = paletteRemove(state.doc, state.colorIndex);
      state.colorIndex = Math.min(state.colorIndex, doc.palette.length - 1);
      app.commit(doc);
    },
    "snap.new": () => {
      const made = newSnapshot(state.doc, state.shown);
      state.selection = [];
      app.commit(made.doc, made.index);
    },
    "snap.prev": () => app.show(state.shown - 1),
    "snap.next": () => app.show(state.shown + 1),
    "snap.rename": () => ui.renameSnapshot(),
    "snap.delete": () => {
      const cut = deleteSnapshot(state.doc, state.shown);
      if (!cut) return;
      state.selection = [];
      app.commit(cut.doc, cut.shown);
    },
    "snap.setFile": async () => {
      const at = state.shown;
      const base = state.doc;
      const path = await ui.prompt("File for this snapshot", "Path (from the diagrams folder; empty = none)", base.snapshots[at].file ?? "");
      if (path !== null && state.doc === base) app.commit(setSnapshotFile(base, at, path));
    },
    "snap.openFile": () => { const file = state.doc.snapshots[state.shown].file; if (file) void openPath(file); },
    "help.keys": () => ui.showKeys(),
    "view.theme": () => {
      const root = document.documentElement;
      root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
    },
    "ui.escape": () => { if (!ui.closeDialog()) tools.cancel(); },
  };

  tools = initTools(app);
  ui = initUi(app);

  window.addEventListener("keydown", (e) => {
    // Judged by where the key was typed, not by where the focus is now: a field or dialog that handled
    // Enter may already have given the focus away by the time the event gets here.
    const from = e.target instanceof HTMLElement ? e.target : null;
    if (ui.dialogOpen() || from?.closest("dialog")) {
      dispatchKey(e, { inField: true, blocked: true, live: () => false, run: () => {} });
      return;
    }
    if (isField(from)) {
      dispatchKey(e, { inField: true, blocked: false, live: (cmd) => app.isLive(cmd), run: (cmd, combo) => app.run(cmd.id, combo) });
      return;
    }
    if (tools.key(e)) return;
    dispatchKey(e, {
      inField: false,
      blocked: false,
      live: (cmd) => app.isLive(cmd),
      run: (cmd, combo) => app.run(cmd.id, combo),
    });
  });

  // For the e2e tests and for poking from the console.
  (window as unknown as { __dg: unknown }).__dg = {
    app,
    dump: () => JSON.parse(JSON.stringify({
      doc: state.doc, shown: state.shown, selection: state.selection, tool: state.tool,
      colorIndex: state.colorIndex, name: state.name, grabbing: tools.grabbing(), unsaved: isUnsaved(history),
    })),
    /** Puts a save file's text on the page, as "open" would. */
    load: (text: string, name: string | null = null): string | null => {
      const decoded = decode(text);
      if (!decoded.ok) return decoded.error;
      setDocument(decoded.diagram, name);
      return null;
    },
    encode: () => encode(state.doc),
    /** Ids of the commands that have a handler. */
    handled: () => Object.keys(handlers),
  };

  window.addEventListener("beforeunload", (e) => {
    if (!isUnsaved(history)) return;
    e.preventDefault(); // the browser asks before the window closes
    e.returnValue = true;
  });

  app.refresh();
  // Started on a file (start.sh x.json) or reloaded on one: show it.
  const wanted = new URLSearchParams(location.search).get("open") ?? (await getInfo()).open;
  if (wanted) await openNamed(wanted);
  document.body.dataset.ready = "1";
}

start();

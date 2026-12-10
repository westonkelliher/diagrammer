// Everything around the page: strip, palette, tools, edit pane, status bar, dialogs, toasts.
import type { App, Tool } from "./main.ts";
import type { Color, Element, Line, Diagram, NumberProp, Snapshot } from "./model.ts";
import { setLabelText, setLineFile, setNumber, setTexts, recolor, PROP_RANGE } from "./model.ts";
import { COMMANDS, SECTIONS, command, badge, shownKeys } from "./keys.ts";
import { colorHex } from "./geometry.ts";
import { render } from "./render.ts";

export type Ui = {
  /** Brings every control in line with the state. */
  update(): void;
  dialogOpen(): boolean;
  closeDialog(): boolean;
  toast(message: string, kind?: "info" | "done" | "danger"): void;
  showKeys(): void;
  /** A yes / no question; ESC is no. */
  confirm(title: string, message: string, yes: string): Promise<boolean>;
  /** One line of text; null when cancelled. */
  prompt(title: string, label: string, value: string, hint?: string): Promise<string | null>;
  /** One of a list of names; null when cancelled. */
  choose(title: string, items: Array<{ name: string; note: string }>, empty: string): Promise<string | null>;
  /** Puts the cursor in the edit-pane field of a command. */
  focusField(cmd: string): void;
  /** Four sliders (hue, luminosity, chroma, alpha) with a live preview; null when cancelled. */
  pickColor(title: string, start: Color, onChange: (color: Color) => void): Promise<Color | null>;
  /** Turns the shown snapshot's name into a field, to rename it in place. */
  renameSnapshot(): void;
};

type Child = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, attrs: Record<string, string | number | boolean | null | undefined> = {}, ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = String(v);
    else if (k === "text") el.textContent = String(v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const child of children) if (child) el.append(child);
  return el;
}

export const keyBadge = (key: string): HTMLElement => h("span", { class: "key", text: key });

/** A swatch's ink: the color, with its alpha, over the swatch's own ground. */
export function ink(color: Color): HTMLElement {
  const el = h("span", { class: "ink" });
  el.style.background = colorHex(color);
  el.style.opacity = String(color.a);
  return el;
}

const KIND_WORD: Record<Element["kind"], string> = { box: "box", line: "line", text: "text", stroke: "stroke" };
const TOOLS: Tool[] = ["box", "text", "line", "brush", "move"];

export function initUi(app: App): Ui {
  const { state } = app;
  const $ = (id: string): HTMLElement => document.getElementById(id)!;

  /** The visible control of a command: a button showing its key. */
  function cmdButton(id: string, text?: string, cls = ""): HTMLButtonElement {
    const cmd = command(id);
    const b = h("button", { class: `btn ${cls}`, "data-cmd": id, title: cmd.label, type: "button" },
      h("span", { text: text ?? cmd.label }), keyBadge(badge(cmd)));
    b.addEventListener("click", () => { b.blur(); app.run(id); });
    return b;
  }

  // ---- fixed controls ----

  $("toolbar").append(...TOOLS.map((tool) => cmdButton(`tool.${tool}`)));
  $("selectbar").append(cmdButton("select.all"), cmdButton("select.none"));
  $("statusbar").append(cmdButton("help.keys", "Keys"), cmdButton("view.theme", "Theme"));
  $("palettebar").append(cmdButton("color.add", "Add"), cmdButton("color.edit", "Edit"), cmdButton("color.remove", "Remove", "danger"));
  $("filebar").append(
    cmdButton("file.new", "New"), cmdButton("file.open"), cmdButton("file.save"), cmdButton("file.saveAs"),
    h("span", { class: "gap" }), cmdButton("edit.undo"), cmdButton("edit.redo"),
    h("span", { class: "gap" }), cmdButton("export.svg", "SVG"), cmdButton("export.png", "PNG"),
  );

  // ---- dialogs ----

  function dialog(title: string, ...body: Child[]): HTMLDialogElement {
    closeDialog();
    const close = cmdButton("ui.escape", "Close");
    const dlg = h("dialog", { class: "dlg" }, h("h1", { text: title }), ...body);
    if (!dlg.querySelector(".actions")) dlg.append(h("div", { class: "actions" }, close));
    else dlg.querySelector(".actions")!.prepend(close);
    dlg.addEventListener("cancel", (e) => { e.preventDefault(); closeDialog(); }); // ESC
    document.body.append(dlg);
    dlg.showModal();
    return dlg;
  }
  const openDialogEl = (): HTMLDialogElement | null => document.querySelector("dialog[open]");
  const whenShut = new WeakMap<HTMLDialogElement, () => void>();
  /** The one way a dialog goes away: at once, so the keyboard is the page's again by the next key. */
  function closeDialog(): boolean {
    const dlg = openDialogEl();
    if (!dlg) return false;
    dlg.close();
    dlg.remove();
    whenShut.get(dlg)?.();
    return true;
  }

  function showKeys(): void {
    const sections = SECTIONS.map((section) =>
      h("section", {}, h("h2", { text: section }),
        ...COMMANDS.filter((cmd) => cmd.section === section).map((cmd) =>
          h("div", { class: "line", "data-key-of": cmd.id }, h("span", { text: cmd.label }),
            h("span", { class: "ks" }, ...shownKeys(cmd).map(keyBadge))))));
    dialog("Keys", h("div", { class: "keys" }, ...sections));
  }

  /** A dialog that answers: buttons set the answer, closing any other way gives `none`. */
  function ask<T>(title: string, none: T, build: (answer: (value: T) => void) => { body: Child[]; actions: Child[]; focus?: HTMLElement }): Promise<T> {
    return new Promise((resolve) => {
      let result = none;
      const answer = (value: T): void => { result = value; closeDialog(); };
      const built = build(answer);
      const dlg = dialog(title, ...built.body, h("div", { class: "actions" }, ...built.actions));
      dlg.querySelector<HTMLElement>('[data-cmd="ui.escape"] span')!.textContent = "Cancel";
      whenShut.set(dlg, () => resolve(result));
      const first = built.focus ?? dlg.querySelector<HTMLElement>(".primary");
      first?.focus();
      if (first instanceof HTMLInputElement) first.select();
    });
  }
  const plain = (text: string, cls: string, onClick: () => void): HTMLButtonElement => {
    const b = h("button", { class: `btn ${cls}`, type: "button" }, h("span", { text }));
    b.addEventListener("click", onClick);
    return b;
  };

  function confirm(title: string, message: string, yes: string): Promise<boolean> {
    return ask<boolean>(title, false, (answer) => ({
      body: [h("p", { text: message })],
      actions: [plain(yes, "primary", () => answer(true))],
    }));
  }

  function prompt(title: string, label: string, value: string, hint = ""): Promise<string | null> {
    return ask<string | null>(title, null, (answer) => {
      const input = h("input", { type: "text", value, placeholder: hint, spellcheck: "false" });
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); answer(input.value); } });
      return {
        body: [h("label", { class: "field" }, h("span", { text: label }), input)],
        actions: [plain("OK", "primary", () => answer(input.value))],
        focus: input,
      };
    });
  }

  function choose(title: string, items: Array<{ name: string; note: string }>, empty: string): Promise<string | null> {
    return ask<string | null>(title, null, (answer) => {
      const rows = items.map((item) => {
        const row = h("button", { class: "item", type: "button", "data-name": item.name },
          h("span", { text: item.name }), h("span", { class: "when", text: item.note }));
        row.addEventListener("click", () => answer(item.name));
        return row;
      });
      const list = h("div", { class: "list" }, ...(rows.length ? rows : [h("div", { class: "empty", text: empty })]));
      return { body: [list], actions: [], focus: rows[0] };
    });
  }

  function pickColor(title: string, start: Color, onChange: (color: Color) => void): Promise<Color | null> {
    return ask<Color | null>(title, null, (answer) => {
      const color: Color = { ...start };
      const chip = ink(color);
      const sliders: Array<[keyof Color, string, number, number]> = [
        ["h", "Hue", 360, 1], ["l", "Luminosity", 1, 0.01], ["c", "Chroma", 0.4, 0.005], ["a", "Alpha", 1, 0.01],
      ];
      const rows: Child[] = [];
      for (const [field, name, max, step] of sliders) {
        const range = h("input", { type: "range", min: 0, max, step, value: color[field], "data-slider": field, "aria-label": name });
        const out = h("output", { text: String(color[field]) });
        range.addEventListener("input", () => {
          color[field] = Number(range.value);
          out.textContent = range.value;
          chip.style.background = colorHex(color);
          chip.style.opacity = String(color.a);
          onChange({ ...color });
        });
        rows.push(h("span", { text: name }), range, out);
      }
      return {
        body: [h("div", { class: "preview" }, chip), h("div", { class: "sliders" }, ...rows)],
        actions: [plain("OK", "primary", () => answer({ ...color }))],
      };
    });
  }

  // ---- toasts ----

  function toast(message: string, kind: "info" | "done" | "danger" = "info"): void {
    const el = h("div", { class: `toast ${kind}`, text: message, role: "status" });
    $("toasts").append(el);
    setTimeout(() => el.remove(), kind === "danger" ? 7000 : 4000);
  }

  // ---- palette ----

  let paletteDrawn: Color[] | null = null;
  let currentDrawn = -1;
  function updatePalette(): void {
    const palette = app.view().palette;
    if (palette === paletteDrawn && state.colorIndex === currentDrawn) return;
    paletteDrawn = palette;
    currentDrawn = state.colorIndex;
    $("swatches").replaceChildren(...palette.map((color, i) => {
      // the first ten carry their number key
      const b = h("button", {
        class: `swatch${i === state.colorIndex ? " current" : ""}`, type: "button", "data-swatch": i,
        "data-cmd": i < 10 ? "color.pick" : null, title: `color ${i + 1}`, "aria-pressed": String(i === state.colorIndex),
      }, ink(color), i < 10 ? keyBadge(String((i + 1) % 10)) : null);
      b.addEventListener("click", () => { b.blur(); app.pickColor(i); });
      return b;
    }));
  }

  // ---- snapshot strip ----

  const thumbs = h("div", { class: "thumbs" });
  $("strip").append(thumbs, h("div", { class: "stripside" }, cmdButton("snap.new", "New snapshot", "primary")));
  type Thumb = { el: HTMLElement; pic: HTMLElement; meta: HTMLElement; drawn: Snapshot | null; sig: string };
  let thumbList: Thumb[] = [];
  let shownDrawn = -1;
  let renaming = false;

  function makeThumb(index: number): Thumb {
    const pic = h("div", { class: "pic" });
    const meta = h("div", { class: "meta" });
    const el = h("div", { class: "thumb", "data-index": index }, pic, meta);
    el.addEventListener("click", () => app.show(Number(el.dataset.index)));
    return { el, pic, meta, drawn: null, sig: "" };
  }

  /** The parts of a thumbnail other than its picture: key badge, delete button, file chip, name. */
  function thumbMeta(index: number, snapshot: Snapshot): Node[] {
    const current = index === state.shown;
    const stop = (fn: () => void) => (e: Event): void => { e.stopPropagation(); (e.currentTarget as HTMLElement).blur(); fn(); };
    const parts: Node[] = [];
    if (index === state.shown - 1) parts.push(keyBadge(badge(command("snap.prev"))));
    if (index === state.shown + 1) parts.push(keyBadge(badge(command("snap.next"))));
    if (current) {
      const del = cmdButton("snap.delete", "×", "del danger");
      del.addEventListener("click", (e) => e.stopPropagation());
      parts.push(del);
    }
    const chips: Child[] = [];
    if (snapshot.file) {
      // the file's name: a click opens it in the editor
      const open = h("button", { class: "chip", type: "button", "data-cmd": current ? "snap.openFile" : null, "data-file": snapshot.file, title: `open ${snapshot.file}` },
        h("span", { class: "label", text: snapshot.file.split("/").pop() ?? snapshot.file }), current ? keyBadge(badge(command("snap.openFile"))) : null);
      open.addEventListener("click", stop(() => app.openPath(snapshot.file!)));
      chips.push(open);
    }
    if (current) {
      // on the picture's corner, so the file's name below has the whole row
      const set = h("button", { class: "chip setfile", type: "button", "data-cmd": "snap.setFile", title: "set this snapshot's file" },
        h("span", { class: "label", text: "file" }), keyBadge(badge(command("snap.setFile"))));
      set.addEventListener("click", stop(() => app.run("snap.setFile")));
      parts.push(set);
    }
    const name = h("span", { class: "name", text: snapshot.name, title: snapshot.name });
    name.addEventListener("dblclick", (e) => { e.stopPropagation(); app.show(index); renameSnapshot(); });
    // the name under the thumbnail is the rename control: double click it, or <f2>
    parts.push(h("div", { class: "row", "data-cmd": current ? "snap.rename" : null }, name, current ? keyBadge(badge(command("snap.rename"))) : null));
    parts.push(h("div", { class: "filechip" }, ...chips)); // its own row, so the file's name has room
    return parts;
  }

  function updateStrip(): void {
    const snapshots = app.view().snapshots;
    while (thumbList.length > snapshots.length) thumbList.pop()!.el.remove();
    while (thumbList.length < snapshots.length) {
      const t = makeThumb(thumbList.length);
      thumbList.push(t);
      thumbs.append(t.el);
    }
    snapshots.forEach((snapshot, i) => {
      const t = thumbList[i];
      // Only a snapshot that changed is drawn again: the same render string as the page, in a small box.
      if (t.drawn !== snapshot) {
        t.pic.innerHTML = render(snapshot, state.theme);
        t.drawn = snapshot;
      }
      const sig = [snapshot.name, snapshot.file, state.shown, snapshots.length].join("\u0000");
      if (sig !== t.sig && !(renaming && i === state.shown)) {
        t.sig = sig;
        t.el.classList.toggle("current", i === state.shown);
        t.el.dataset.cmd = i === state.shown - 1 ? "snap.prev" : i === state.shown + 1 ? "snap.next" : "";
        if (!t.el.dataset.cmd) delete t.el.dataset.cmd;
        t.meta.replaceChildren(...thumbMeta(i, snapshot));
      }
    });
    if (shownDrawn !== state.shown || thumbList.length !== thumbs.childElementCount) shownDrawn = -1;
    if (shownDrawn !== state.shown) {
      shownDrawn = state.shown;
      thumbList[state.shown]?.el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }

  function renameSnapshot(): void {
    const t = thumbList[state.shown];
    const name = t?.meta.querySelector<HTMLElement>(".name");
    if (!t || !name || renaming) return;
    renaming = true;
    const input = h("input", { class: "rename", type: "text", value: state.doc.snapshots[state.shown].name, spellcheck: "false" });
    let done = false;
    const finish = (keep: boolean): void => {
      if (done) return;
      done = true;
      renaming = false;
      t.sig = "";
      if (keep && !app.renameSnapshot(input.value)) toast("A snapshot's name must not be empty or already used.", "danger");
      app.refresh();
    };
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); finish(true); }
      if (e.key === "Escape") { e.preventDefault(); finish(false); }
    });
    input.addEventListener("blur", () => finish(true));
    input.addEventListener("click", (e) => e.stopPropagation());
    name.replaceWith(input);
    input.focus();
    input.select();
  }

  // ---- edit pane ----

  type FieldOpts = {
    label: string;
    /** The command this field is the control of: it carries the command's key badge. */
    cmd?: string;
    /** null = the selected elements differ. */
    value: string | null;
    hint?: string;
    /** Several lines: S-RET starts a new one. */
    multiline?: boolean;
    /** The document with this value applied to the selection. */
    apply: (value: string) => Diagram;
  };
  /** A text field of the edit pane: typing previews, leaving the field (or Enter) makes it one undo step. */
  function textField(o: FieldOpts): HTMLElement {
    const attrs = { placeholder: o.value === null ? "mixed" : o.hint ?? "", spellcheck: "false" };
    const input: HTMLElement & { value: string } =
      o.multiline ? h("textarea", { class: "input", rows: 2, ...attrs }) : h("input", { type: "text", ...attrs });
    input.value = o.value ?? "";
    let touched = false;
    input.addEventListener("input", () => { touched = true; app.setPreview(o.apply(input.value)); });
    input.addEventListener("change", () => { if (touched) app.commit(o.apply(input.value)); touched = false; });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !(o.multiline && e.shiftKey)) { e.preventDefault(); input.blur(); }
      if (e.key === "Escape") { e.preventDefault(); touched = false; input.value = o.value ?? ""; app.setPreview(null); input.blur(); }
    });
    input.addEventListener("blur", () => { if (!touched) app.setPreview(null); });
    return h("label", { class: "field", "data-cmd": o.cmd, "data-field": o.label.toLowerCase() },
      h("span", {}, o.label, " ", o.cmd ? keyBadge(badge(command(o.cmd))) : null), input);
  }
  /** A number field of the edit pane; same preview / commit rule as a text field. */
  function numberField(label: string, prop: NumberProp, value: number | null, ids: string[]): HTMLElement {
    const [min, max] = PROP_RANGE[prop];
    const input = h("input", { type: "number", min, max, step: 1, value: value ?? "", placeholder: value === null ? "mixed" : "" });
    const apply = (): Diagram => (input.value === "" ? state.doc : setNumber(state.doc, state.shown, ids, prop, Number(input.value)));
    let touched = false;
    input.addEventListener("input", () => { touched = true; app.setPreview(apply()); });
    input.addEventListener("change", () => { if (touched) app.commit(apply()); touched = false; });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); input.blur(); }
      if (e.key === "Escape") { e.preventDefault(); touched = false; app.setPreview(null); input.blur(); }
    });
    input.addEventListener("blur", () => { if (!touched) app.setPreview(null); });
    return h("label", { class: "field", "data-field": label.toLowerCase() }, h("span", { text: label }), input);
  }

  /** Color is a property of every element: the palette again, small; a click recolors the selection. */
  function colorField(selected: Element[]): HTMLElement {
    const ids = selected.map((el) => el.id);
    const same = (a: Color, b: Color): boolean => a.h === b.h && a.l === b.l && a.c === b.c && a.a === b.a;
    const common = selected.every((el) => same(el.color, selected[0].color)) ? selected[0].color : null;
    const swatches = state.doc.palette.map((color, i) => {
      const b = h("button", { class: `swatch${common && same(common, color) ? " current" : ""}`, type: "button", "data-recolor": i, title: `color ${i + 1}` }, ink(color));
      b.addEventListener("click", () => { b.blur(); app.commit(recolor(state.doc, state.shown, ids, color)); });
      return b;
    });
    return h("div", { class: "field", "data-field": "color" },
      h("span", {}, "Color ", common ? null : h("span", { class: "mixed", text: "mixed" })),
      h("div", { class: "minisw" }, ...swatches));
  }

  /** The value all of them share, or null when they differ. */
  function shared<T, V>(items: T[], get: (item: T) => V): V | null {
    const first = get(items[0]);
    return items.every((item) => get(item) === first) ? first : null;
  }

  function lineFields(lines: Line[]): HTMLElement[] {
    const ids = lines.map((l) => l.id);
    const kick = cmdButton("line.kickback");
    kick.classList.toggle("on", lines.every((l) => l.kickback));
    kick.setAttribute("aria-pressed", String(lines.every((l) => l.kickback)));
    return [
      h("div", { class: "bar", "data-field": "kickback" }, kick, cmdButton("line.straighten")),
      textField({
        label: "Label", cmd: "line.label", value: shared(lines, (l) => l.label?.text ?? ""),
        apply: (v) => setLabelText(state.doc, state.shown, ids, v),
      }),
      numberField("Label size", "labelSize", shared(lines, (l) => l.label?.size ?? 21), ids),
      textField({
        label: "File", cmd: "line.setFile", value: shared(lines, (l) => l.file ?? ""), hint: "path, from the diagrams folder",
        apply: (v) => setLineFile(state.doc, state.shown, ids, v),
      }),
      h("div", { class: "bar" }, cmdButton("line.openFile")),
    ];
  }

  function focusField(cmd: string): void {
    const input = document.querySelector<HTMLInputElement>(`#panebody [data-cmd="${cmd}"] :is(input, textarea)`);
    input?.focus();
    input?.select();
  }

  let paneSig = "";
  function updatePane(): void {
    const selected = app.selected();
    const sig = state.selection.join(",") + "|" + (selected.length ? app.docStamp() : 0);
    const body = $("panebody");
    if (sig === paneSig || (body.contains(document.activeElement) && sig.split("|")[0] === paneSig.split("|")[0])) return;
    paneSig = sig;
    body.replaceChildren();
    if (selected.length === 0) return;
    const kinds = [...new Set(selected.map((el) => KIND_WORD[el.kind]))].join(", ");
    body.append(
      h("div", { class: "what", text: `${selected.length} selected: ${kinds}` }),
      h("div", { class: "bar" }, cmdButton("edit.grab", "Grab"), cmdButton("edit.duplicate"), cmdButton("edit.delete", "Delete", "danger")),
    );
    // Exactly the properties every selected element has (FR-020); a change applies to all of them (FR-021).
    const ids = selected.map((el) => el.id);
    const all = (...kinds: Array<Element["kind"]>): boolean => selected.every((el) => kinds.includes(el.kind));
    body.append(colorField(selected));
    if (all("box", "line", "stroke")) {
      body.append(numberField("Width", "width", shared(selected, (el) => (el.kind === "text" ? 0 : el.width)), ids));
    }
    if (all("text")) {
      body.append(
        textField({
          label: "Text", cmd: "edit.text", multiline: true, value: shared(selected, (el) => (el.kind === "text" ? el.text : "")),
          apply: (v) => setTexts(state.doc, state.shown, ids, v),
        }),
        numberField("Size", "size", shared(selected, (el) => (el.kind === "text" ? el.size : 0)), ids),
      );
    }
    if (all("line")) body.append(...lineFields(selected as Line[]));
  }

  // ---- status bar ----

  function hint(keys: string[], word: string): HTMLElement {
    return h("span", { class: "hint" }, ...keys.map(keyBadge), h("span", { text: word }));
  }
  const hintOf = (id: string): HTMLElement => hint([badge(command(id))], command(id).hint ?? command(id).label);
  let hintSig = "";
  function updateHints(): void {
    const selected = app.selected();
    const oneLine = selected.length === 1 && selected[0].kind === "line";
    const sig = app.grabbing() ? "grab" : oneLine ? "line" : selected.length ? "sel" + app.isLive(command("edit.text")) : "none";
    if (sig === hintSig) return;
    hintSig = sig;
    let hints: HTMLElement[];
    if (app.grabbing()) hints = [hint(["RET", "click"], "confirm"), hint(["ESC", "right click"], "cancel"), hint(["arrows"], "nudge")];
    else if (selected.length) {
      hints = ["edit.grab", "edit.duplicate", "edit.delete"].map(hintOf);
      if (app.isLive(command("edit.text"))) hints.push(hintOf("edit.text"));
      if (oneLine) {
        hints.push(...["line.kickback", "line.straighten", "line.setFile", "line.openFile"].map(hintOf));
        hints.push(hint(["S-drag end"], "rotate + scale"));
      }
    } else hints = [...TOOLS.map((tool) => hintOf(`tool.${tool}`)), hintOf("select.all")];
    $("hints").replaceChildren(...hints);
  }

  function update(): void {
    updateStrip();
    updatePalette();
    updatePane();
    updateHints();
    for (const el of document.querySelectorAll<HTMLButtonElement>("button[data-cmd]")) {
      const id = el.dataset.cmd!;
      el.disabled = !app.isLive(command(id));
      if (id.startsWith("tool.")) el.classList.toggle("on", id === `tool.${state.tool}`);
    }
    const unsaved = app.unsaved();
    $("docname").replaceChildren(state.name ?? "untitled", unsaved ? h("span", { class: "unsaved", title: "unsaved changes", text: "● unsaved" }) : "");
    document.title = `${unsaved ? "● " : ""}${state.name ?? "untitled"} - Diagrammer`;
  }

  return { update, dialogOpen: () => openDialogEl() !== null, closeDialog, toast, showKeys, confirm, prompt, choose, focusField, pickColor, renameSnapshot };
}

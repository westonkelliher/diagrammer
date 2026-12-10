// Pointer gestures on the page: draw, select, move, grab, handles. Marks and handles live in the overlay.
import type { App } from "./main.ts";
import type { Diagram, Element, Line, Box, Pt, BoxHandle } from "./model.ts";
import {
  DEFAULTS, addBox, addLine, addText, moveElements, resizeBox, resizedRect, duplicate, deleteElements, setText, findElement,
  setLineEnd, setCurveHandle, moveLabel, addStroke,
} from "./model.ts";
import type { Rect } from "./geometry.ts";
import {
  PAGE_W, PAGE_H, clampToPage, dist, rectOf, grow, pick, marquee, textBounds, elementBounds, colorHex, LINE_HEIGHT,
  attachTarget, labelBounds,
} from "./geometry.ts";

type Gesture =
  | { kind: "box" | "line"; from: Pt }
  | { kind: "text"; at: Pt }
  | { kind: "brush"; points: Pt[] }
  | { kind: "marquee"; from: Pt; to: Pt; base: string[] }
  | { kind: "move"; from: Pt; ids: string[]; moved: boolean; clicked: string; wasSelected: boolean }
  | { kind: "resize"; id: string; handle: BoxHandle; rect: Rect }
  | { kind: "end"; id: string; which: "start" | "end"; whole: boolean; at: Pt }
  | { kind: "curve"; id: string; which: "c1" | "c2" }
  | { kind: "label"; id: string; from: Pt; at: Pt; moved: boolean }
  | { kind: "grab"; from: Pt | null; ids: string[]; before: string[]; base: Diagram; nudge: Pt; last: Pt };

export type Tools = {
  /** Redraws selection marks and handles. */
  draw(): void;
  /** `g` and `S-d`: the selection (or copies of it) follows the pointer until confirmed or cancelled. */
  startGrab(copies: boolean): void;
  grabbing(): boolean;
  /** Cancels the gesture in progress; false when there was none. */
  cancel(): boolean;
  /** Keys that belong to a gesture in progress. True when the key was used. */
  key(e: KeyboardEvent): boolean;
  editText(id: string): void;
  /** Page units per screen pixel. */
  unit(): number;
};

const MOVE_SLOP = 3; // screen pixels before a press becomes a drag

export function initTools(app: App): Tools {
  const overlay = document.getElementById("overlay") as unknown as SVGSVGElement;
  const pageEl = document.getElementById("page")!;
  const { state } = app;

  let gesture: Gesture | null = null;
  let pointer: Pt | null = null; // last pointer place while over the page
  let shift = false; // Shift is down: a selected line shows its end handles only (FR-016)
  let editor: { area: HTMLTextAreaElement; id: string | null; at: Pt; done: boolean } | null = null;

  const unit = (): number => PAGE_W / (overlay.getBoundingClientRect().width || PAGE_W);
  const toPage = (e: MouseEvent): Pt => {
    const r = overlay.getBoundingClientRect();
    return clampToPage([
      Math.round(((e.clientX - r.left) / r.width) * PAGE_W),
      Math.round(((e.clientY - r.top) / r.height) * PAGE_H),
    ]);
  };
  const elements = (): Element[] => app.elements();

  // ---- overlay ----

  const rectMark = (r: Rect, cls: string, extra = ""): string =>
    `<rect class="${cls}" x="${r.x}" y="${r.y}" width="${Math.max(0, r.w)}" height="${Math.max(0, r.h)}"${extra}/>`;

  function boxHandles(el: Extract<Element, { kind: "box" }>, u: number): string {
    const s = 5 * u;
    const xs: Array<[string, number]> = [["w", el.x], ["", el.x + el.w / 2], ["e", el.x + el.w]];
    const ys: Array<[string, number]> = [["n", el.y], ["", el.y + el.h / 2], ["s", el.y + el.h]];
    let out = "";
    for (const [v, y] of ys) for (const [h, x] of xs) {
      if (v + h === "") continue;
      out += rectMark({ x: x - s, y: y - s, w: 2 * s, h: 2 * s }, "handle", ` data-handle="${v + h}"`);
    }
    return out;
  }

  const outline = (b: Box, u: number): string => rectMark(grow(elementBounds(b), b.width / 2 + 3 * u), "target");

  function tag(word: string, b: Box, u: number, nth: number): string {
    const w = (word.length * 7.4 + 10) * u, hgt = 17 * u;
    const x = b.x - b.width / 2 + nth * (w + 3 * u);
    const above = b.y - b.width / 2 - hgt - 3 * u;
    const y = above >= 0 ? above : b.y + b.width / 2 + 3 * u;
    return (
      `<rect class="tagbg" x="${x}" y="${y}" width="${w}" height="${hgt}" rx="${3 * u}"/>` +
      `<text class="tag" data-tag="${word}" x="${x + 5 * u}" y="${y + 12.5 * u}" style="font-size:${12 * u}px">${word}</text>`
    );
  }

  /** One selected line: its boxes outlined and tagged, two end handles, and (without Shift) two curve handles. */
  function lineHandles(l: Line, u: number, endsOnly: boolean): string {
    let out = "";
    const boxOf = (id: string | null): Box | null => {
      const el = id === null ? undefined : elements().find((e) => e.id === id);
      return el && el.kind === "box" ? el : null;
    };
    const from = boxOf(l.from_box), to = boxOf(l.to_box);
    if (from) out += outline(from, u) + tag("from", from, u, 0);
    if (to) out += (to === from ? "" : outline(to, u)) + tag("to", to, u, to === from ? 1 : 0);
    if (!endsOnly) {
      out += `<path class="guide" d="M${l.start}L${l.c1}M${l.end}L${l.c2}"/>`;
      for (const which of ["c1", "c2"] as const) {
        out += `<circle class="handle curve" data-handle="${which}" cx="${l[which][0]}" cy="${l[which][1]}" r="${4.5 * u}"/>`;
      }
    }
    for (const which of ["start", "end"] as const) {
      const [x, y] = l[which];
      const attached = (which === "start" ? from : to) !== null;
      // an attached end is a filled diamond, a free one a hollow circle
      out += attached
        ? `<rect class="handle end attached" data-handle="${which}" data-attached="1" x="${x - 5.5 * u}" y="${y - 5.5 * u}" width="${11 * u}" height="${11 * u}" transform="rotate(45 ${x} ${y})"/>`
        : `<circle class="handle end" data-handle="${which}" data-attached="0" cx="${x}" cy="${y}" r="${6 * u}"/>`;
    }
    return out;
  }

  function draw(): void {
    const u = unit();
    const selected = new Set(state.selection);
    let marks = "";
    for (const el of elements()) {
      if (!selected.has(el.id)) continue;
      if (el.kind === "box") marks += rectMark(grow(elementBounds(el), el.width / 2 + 4 * u), "sel");
      else if (el.kind === "text") marks += rectMark(grow(textBounds(el), 4 * u), "sel");
      else if (el.kind === "stroke") marks += rectMark(grow(elementBounds(el), el.width / 2 + 4 * u), "sel");
      else {
        marks += `<path class="sel" d="M${el.start}C${el.c1} ${el.c2} ${el.end}"/>`;
        const lb = labelBounds(el);
        if (lb) marks += rectMark(grow(lb, 4 * u), "sel");
      }
    }
    const g = gesture;
    const handles = g === null || g.kind === "resize" || g.kind === "end" || g.kind === "curve";
    if (state.selection.length === 1 && handles) {
      const el = elements().find((e) => e.id === state.selection[0]);
      if (el && el.kind === "box") marks += boxHandles(el, u);
      if (el && el.kind === "line") marks += lineHandles(el, u, g?.kind === "end" ? g.whole : shift && g === null);
    }
    // The box an end being dragged would attach to (FR-015); looked up in the document as it was before the drag.
    const ends: Pt[] = g?.kind === "end" ? [g.at] : g?.kind === "line" && pointer ? [g.from, pointer] : [];
    for (const at of ends) {
      const target = attachTarget(state.doc.snapshots[state.shown].elements, at);
      if (target) marks += outline(target.box, u).replace('class="target"', 'class="target" data-attach="1"');
    }
    if (g?.kind === "marquee") marks += rectMark(rectOf(g.from, g.to), "marquee");
    overlay.innerHTML = marks;
    overlay.setAttribute("class", `overlay tool-${state.tool}${g?.kind === "grab" ? " grabbing" : ""}`);
  }

  // ---- text typed in place ----

  function openEditor(at: Pt, id: string | null): void {
    closeEditor();
    const existing = id ? findElement(state.doc, state.shown, id) : undefined;
    const size = existing && existing.kind === "text" ? existing.size : DEFAULTS.textSize;
    const color = existing ? existing.color : app.color();
    const place: Pt = existing && existing.kind === "text" ? [existing.x, existing.y] : [at[0], at[1] - size * 0.6];
    const area = document.createElement("textarea");
    area.className = "textedit";
    area.spellcheck = false;
    area.rows = 1;
    area.value = existing && existing.kind === "text" ? existing.text : "";
    const u = unit();
    area.style.left = `${place[0] / u}px`;
    area.style.top = `${place[1] / u}px`;
    area.style.fontSize = `${size / u}px`;
    area.style.lineHeight = String(LINE_HEIGHT);
    area.style.color = colorHex(color);
    area.style.caretColor = colorHex(color);
    editor = { area, id, at, done: false };
    if (id) app.setPreview(deleteElements(state.doc, state.shown, [id])); // the text is in the editor, not on the page
    area.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" && !e.shiftKey) || e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeEditor();
      }
    });
    area.addEventListener("blur", () => closeEditor());
    pageEl.append(area);
    area.focus();
    area.select();
  }

  /** Confirms the text being typed. */
  function closeEditor(): void {
    if (!editor || editor.done) return;
    const { area, id, at } = editor;
    editor.done = true;
    editor = null;
    const value = area.value.replace(/\s+$/, "");
    area.remove();
    if (id) {
      const doc = setText(state.doc, state.shown, id, value);
      app.commit(doc);
      app.select(findElement(doc, state.shown, id) ? [id] : []);
    } else {
      const made = addText(state.doc, state.shown, app.color(), at, value);
      if (made) {
        app.commit(made.doc);
        app.setTool("move", [made.id]);
      } else app.refresh();
    }
  }

  // ---- grab ----

  function startGrab(copies: boolean): void {
    if (gesture || state.selection.length === 0) return;
    closeEditor();
    let base = state.doc;
    let ids = state.selection;
    const before = state.selection;
    if (copies) {
      const made = duplicate(state.doc, state.shown, ids);
      base = made.doc;
      ids = made.ids;
    }
    gesture = { kind: "grab", from: pointer, ids, before, base, nudge: [0, 0], last: pointer ?? [0, 0] };
    app.setPreview(base);
    app.select(ids);
  }
  function grabMove(g: Extract<Gesture, { kind: "grab" }>): void {
    const from = g.from ?? g.last;
    app.setPreview(moveElements(g.base, state.shown, g.ids, g.last[0] - from[0] + g.nudge[0], g.last[1] - from[1] + g.nudge[1]));
  }
  function confirmGrab(): void {
    if (gesture?.kind !== "grab") return;
    const doc = app.view();
    const ids = gesture.ids;
    gesture = null;
    app.commit(doc);
    app.select(ids);
  }

  function cancel(): boolean {
    if (editor) { closeEditor(); return true; }
    if (!gesture) return false;
    const g = gesture;
    gesture = null;
    app.setPreview(null);
    if (g.kind === "grab") app.select(g.before);
    else if (g.kind === "marquee") app.select(g.base);
    else app.refresh();
    return true;
  }

  function key(e: KeyboardEvent): boolean {
    if (gesture?.kind !== "grab") return false;
    const step = e.shiftKey ? 1 : 10;
    const arrows: Record<string, Pt> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (e.key === "Enter") confirmGrab();
    else if (e.key === "Escape") cancel();
    else if (e.key in arrows) {
      gesture.nudge = [gesture.nudge[0] + arrows[e.key][0], gesture.nudge[1] + arrows[e.key][1]];
      grabMove(gesture);
    } else if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return false;
    e.preventDefault();
    return true; // a grab owns the keyboard until it ends
  }

  // ---- pointer ----

  function down(e: PointerEvent): void {
    const p = toPage(e);
    pointer = p;
    if (editor) { e.preventDefault(); closeEditor(); return; }
    if (gesture?.kind === "grab") {
      e.preventDefault();
      if (e.button === 0) confirmGrab();
      else cancel();
      return;
    }
    if (e.button !== 0) return;
    overlay.setPointerCapture(e.pointerId);
    const tool = state.tool;
    if (tool === "box" || tool === "line") {
      gesture = { kind: tool, from: p };
    } else if (tool === "brush") {
      gesture = { kind: "brush", points: [p] };
    } else if (tool === "text") {
      gesture = { kind: "text", at: p }; // the editor opens on release, when the focus is ours to give
    } else if (tool === "move") {
      const handle = (e.target as SVGElement | null)?.getAttribute?.("data-handle");
      const only = state.selection.length === 1 ? findElement(state.doc, state.shown, state.selection[0]) : undefined;
      if (handle && only && only.kind === "box") {
        gesture = { kind: "resize", id: only.id, handle: handle as BoxHandle, rect: elementBounds(only) };
        return;
      }
      if (handle && only && only.kind === "line") {
        if (handle === "start" || handle === "end") gesture = { kind: "end", id: only.id, which: handle, whole: e.shiftKey, at: only[handle] };
        else gesture = { kind: "curve", id: only.id, which: handle as "c1" | "c2" };
        draw();
        return;
      }
      const hit = pick(elements(), p);
      const labelled = hit?.part === "label" ? findElement(state.doc, state.shown, hit.id) : undefined;
      if (hit && labelled && labelled.kind === "line" && labelled.label) {
        // A label belongs to its line: a click selects the line, a drag moves the label alone, S-click opens its file.
        if (!state.selection.includes(hit.id) || e.shiftKey) app.select([hit.id]);
        if (e.shiftKey && labelled.file) app.run("line.openFile");
        else if (!e.shiftKey) gesture = { kind: "label", id: hit.id, from: p, at: labelled.label.at, moved: false };
        return;
      }
      if (!hit) {
        gesture = { kind: "marquee", from: p, to: p, base: e.shiftKey ? state.selection : [] };
        if (!e.shiftKey) app.select([]);
      } else if (e.shiftKey) {
        const has = state.selection.includes(hit.id);
        app.select(has ? state.selection.filter((id) => id !== hit.id) : [...state.selection, hit.id]);
      } else {
        const wasSelected = state.selection.includes(hit.id);
        if (!wasSelected) app.select([hit.id]);
        gesture = { kind: "move", from: p, ids: state.selection, moved: false, clicked: hit.id, wasSelected };
      }
    }
  }

  function move(e: PointerEvent): void {
    const p = toPage(e);
    pointer = p;
    const g = gesture;
    if (!g) return;
    const { doc, shown } = state;
    if (g.kind === "grab") {
      if (!g.from) g.from = p;
      g.last = p;
      grabMove(g);
    } else if (g.kind === "brush") {
      if (dist(g.points[g.points.length - 1], p) < 2) return;
      g.points.push(p);
      app.setPreview(addStroke(doc, shown, app.color(), g.points)?.doc ?? null);
    } else if (g.kind === "box") {
      app.setPreview(addBox(doc, shown, app.color(), g.from, p)?.doc ?? null);
    } else if (g.kind === "line") {
      app.setPreview(addLine(doc, shown, app.color(), g.from, p)?.doc ?? null); // redraws the attach outline too
    } else if (g.kind === "move") {
      if (!g.moved && dist(g.from, p) < MOVE_SLOP * unit()) return;
      g.moved = true;
      app.setPreview(moveElements(doc, shown, g.ids, p[0] - g.from[0], p[1] - g.from[1]));
    } else if (g.kind === "resize") {
      app.setPreview(resizeBox(doc, shown, g.id, resizedRect(g.rect, g.handle, p)));
    } else if (g.kind === "end") {
      g.at = p;
      app.setPreview(setLineEnd(doc, shown, g.id, g.which, p, g.whole));
    } else if (g.kind === "curve") {
      app.setPreview(setCurveHandle(doc, shown, g.id, g.which, p));
    } else if (g.kind === "label") {
      if (!g.moved && dist(g.from, p) < MOVE_SLOP * unit()) return;
      g.moved = true;
      app.setPreview(moveLabel(doc, shown, g.id, clampToPage([g.at[0] + p[0] - g.from[0], g.at[1] + p[1] - g.from[1]])));
    } else if (g.kind === "marquee") {
      g.to = p;
      const touched = marquee(elements(), rectOf(g.from, g.to));
      app.select([...g.base, ...touched.filter((id) => !g.base.includes(id))]);
    }
  }

  function up(e: PointerEvent): void {
    const g = gesture;
    if (!g || g.kind === "grab") return;
    const p = toPage(e);
    gesture = null;
    const { doc, shown } = state;
    if (g.kind === "text") {
      openEditor(g.at, null);
    } else if (g.kind === "brush") {
      // One stroke per drag; the brush stays the tool (FR-005).
      const made = addStroke(doc, shown, app.color(), g.points);
      if (made) app.commit(made.doc);
      else app.setPreview(null);
    } else if (g.kind === "box" || g.kind === "line") {
      const made = g.kind === "box" ? addBox(doc, shown, app.color(), g.from, p) : addLine(doc, shown, app.color(), g.from, p);
      if (made) {
        app.commit(made.doc);
        app.setTool("move", [made.id]);
      } else app.setPreview(null);
    } else if (g.kind === "move") {
      if (g.moved) app.commit(app.view());
      else if (g.wasSelected && state.selection.length > 1) app.select([g.clicked]);
      else app.refresh();
    } else if (g.kind === "resize" || g.kind === "end" || g.kind === "curve") {
      app.commit(app.view());
    } else if (g.kind === "label") {
      if (g.moved) app.commit(app.view());
      else app.refresh();
    } else app.refresh(); // marquee: the selection is already set
  }

  overlay.addEventListener("pointerdown", down);
  overlay.addEventListener("pointermove", move);
  overlay.addEventListener("pointerup", up);
  overlay.addEventListener("pointercancel", () => { cancel(); });
  overlay.addEventListener("pointerleave", () => { if (!gesture) pointer = null; });
  overlay.addEventListener("contextmenu", (e) => e.preventDefault());
  overlay.addEventListener("dblclick", (e) => {
    if (state.tool !== "move") return;
    const hit = pick(elements(), toPage(e));
    const el = hit ? findElement(state.doc, state.shown, hit.id) : undefined;
    if (el && el.kind === "text") openEditor([el.x, el.y], el.id);
    else if (el && el.kind === "line" && hit?.part === "label") app.run("line.label");
  });
  const onShift = (e: KeyboardEvent): void => {
    if (shift === e.shiftKey) return;
    shift = e.shiftKey;
    draw();
  };
  window.addEventListener("keydown", onShift);
  window.addEventListener("keyup", onShift);
  window.addEventListener("blur", () => { shift = false; draw(); });
  new ResizeObserver(() => draw()).observe(overlay);

  return {
    draw,
    startGrab,
    grabbing: () => gesture?.kind === "grab",
    cancel,
    key,
    editText(id) {
      const el = findElement(state.doc, state.shown, id);
      if (el && el.kind === "text") openEditor([el.x, el.y], id);
    },
    unit,
  };
}

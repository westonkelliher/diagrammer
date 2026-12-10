// The document: types, defaults and pure commands. Every command returns a new Diagram.
import {
  PAGE_W, PAGE_H, dist, pt, r2, clamp, elementBounds, straightHandles, isStraight, attachTarget, placeOnBox, rotateScale,
  defaultLabelAt,
} from "./geometry.ts";
import type { Rect } from "./geometry.ts";

export type Pt = [number, number];
export type Color = { h: number; l: number; c: number; a: number };

export type Box = { id: string; kind: "box"; color: Color; width: number; x: number; y: number; w: number; h: number };
export type Label = { text: string; size: number; at: Pt };
export type Line = {
  id: string; kind: "line"; color: Color; width: number;
  from_box: string | null; to_box: string | null;
  start: Pt; c1: Pt; c2: Pt; end: Pt;
  kickback: boolean; label: Label | null; file: string | null;
};
export type Text = { id: string; kind: "text"; color: Color; x: number; y: number; text: string; size: number };
export type Stroke = { id: string; kind: "stroke"; color: Color; width: number; points: Pt[] };
export type Element = Box | Line | Text | Stroke;

export type Snapshot = { name: string; file: string | null; elements: Element[] };
export type Diagram = {
  palette: Color[];
  snapshots: Snapshot[];
  next_id: number;
  next_snapshot_index: number;
};

// The fixed diagram colors of web/diagram-theme.json.
export type DiagramTheme = {
  page: Color; edge: Color; label_text_dark: Color; label_text_light: Color; default_palette: Color[];
};

export const DEFAULTS = { width: 6, textSize: 38, labelSize: 21, minDrag: 4, minBox: 8, attachRange: 24 };

export function newDiagram(defaultPalette: Color[]): Diagram {
  return {
    palette: defaultPalette.map((c) => ({ ...c })),
    snapshots: [{ name: "snapshot_1", file: null, elements: [] }],
    next_id: 1,
    next_snapshot_index: 2,
  };
}

// ---- helpers ----

export const elementsOf = (d: Diagram, si: number): Element[] => d.snapshots[si].elements;
export const findElement = (d: Diagram, si: number, id: string): Element | undefined =>
  d.snapshots[si].elements.find((el) => el.id === id);

function withElements(d: Diagram, si: number, elements: Element[]): Diagram {
  const snapshots = d.snapshots.slice();
  snapshots[si] = { ...snapshots[si], elements };
  return { ...d, snapshots };
}
function mapElements(d: Diagram, si: number, fn: (el: Element) => Element): Diagram {
  return withElements(d, si, elementsOf(d, si).map(fn));
}
function append(d: Diagram, si: number, make: (id: string) => Element): { doc: Diagram; id: string } {
  const probe = make("");
  const id = `${probe.kind}_${d.next_id}`;
  const doc = withElements({ ...d, next_id: d.next_id + 1 }, si, [...elementsOf(d, si), make(id)]);
  return { doc, id };
}
const sameColor = (c: Color): Color => ({ h: c.h, l: c.l, c: c.c, a: c.a });

export type Created = { doc: Diagram; id: string };

// ---- adding (FR-006 defaults) ----

/** A box over the dragged extent. A drag under 4 units makes nothing. */
export function addBox(d: Diagram, si: number, color: Color, a: Pt, b: Pt): Created | null {
  if (dist(a, b) < DEFAULTS.minDrag) return null;
  const w = Math.max(DEFAULTS.minBox, Math.abs(a[0] - b[0]));
  const h = Math.max(DEFAULTS.minBox, Math.abs(a[1] - b[1]));
  const x = clamp(Math.min(a[0], b[0]), 0, PAGE_W - 1);
  const y = clamp(Math.min(a[1], b[1]), 0, PAGE_H - 1);
  return append(d, si, (id) => ({ id, kind: "box", color: sameColor(color), width: DEFAULTS.width, x: r2(x), y: r2(y), w: r2(w), h: r2(h) }));
}

/** A straight line from a to b; an end dropped near a box's border attaches to it (FR-013). A drag under 4 units makes nothing. */
export function addLine(d: Diagram, si: number, color: Color, a: Pt, b: Pt): Created | null {
  if (dist(a, b) < DEFAULTS.minDrag) return null;
  const from = attachTarget(elementsOf(d, si), a);
  const to = attachTarget(elementsOf(d, si), b);
  const start = from ? from.pt : pt(a[0], a[1]);
  const end = to ? to.pt : pt(b[0], b[1]);
  return append(d, si, (id) => ({
    id, kind: "line", color: sameColor(color), width: DEFAULTS.width,
    from_box: from ? from.box.id : null, to_box: to ? to.box.id : null,
    start, ...straightHandles(start, end), end, kickback: false, label: null, file: null,
  }));
}

/** Bold text whose first line is centered on the clicked height. Empty text makes nothing. */
export function addText(d: Diagram, si: number, color: Color, at: Pt, text: string): Created | null {
  if (text.trim() === "") return null;
  const size = DEFAULTS.textSize;
  const x = clamp(at[0], 0, PAGE_W - 4);
  const y = clamp(at[1] - size * 0.6, -size * 0.6, PAGE_H - size * 0.6);
  return append(d, si, (id) => ({ id, kind: "text", color: sameColor(color), x: r2(x), y: r2(y), text, size }));
}

// ---- moving ----

function translate<T extends Element>(el: T, dx: number, dy: number): T {
  const mv = (p: Pt): Pt => pt(p[0] + dx, p[1] + dy);
  switch (el.kind) {
    case "box":
    case "text":
      return { ...el, x: r2(el.x + dx), y: r2(el.y + dy) };
    case "stroke":
      return { ...el, points: el.points.map(mv) };
    case "line":
      return {
        ...el, start: mv(el.start), c1: mv(el.c1), c2: mv(el.c2), end: mv(el.end),
        label: el.label ? { ...el.label, at: mv(el.label.at) } : null,
      };
  }
}

const KEEP = 4; // how much of an element must stay on the page

/** The offset nearest to (dx, dy) that leaves every one of these elements partly on the page. */
export function clampOffset(elements: Element[], dx: number, dy: number): Pt {
  let loX = -Infinity, hiX = Infinity, loY = -Infinity, hiY = Infinity;
  for (const el of elements) {
    const b: Rect = elementBounds(el);
    loX = Math.max(loX, KEEP - (b.x + b.w)); hiX = Math.min(hiX, PAGE_W - KEEP - b.x);
    loY = Math.max(loY, KEEP - (b.y + b.h)); hiY = Math.min(hiY, PAGE_H - KEEP - b.y);
  }
  return [loX <= hiX ? clamp(dx, loX, hiX) : 0, loY <= hiY ? clamp(dy, loY, hiY) : 0];
}

/**
 * A line when some of the elements move by (dx, dy).
 * An end attached to a moving box goes with it, its curve handle too (FR-014).
 * A line moved by itself keeps its attachments: attached ends stay on their boxes and the rest of it moves.
 */
function carryLine(l: Line, chosen: Set<string>, dx: number, dy: number): Line {
  const picked = chosen.has(l.id);
  const startBox = l.from_box !== null && chosen.has(l.from_box);
  const endBox = l.to_box !== null && chosen.has(l.to_box);
  const moveStart = picked ? l.from_box === null || startBox : startBox;
  const moveEnd = picked ? l.to_box === null || endBox : endBox;
  if (!picked && !moveStart && !moveEnd) return l;
  if (moveStart && moveEnd) return translate(l, dx, dy);
  const mv = (p: Pt): Pt => pt(p[0] + dx, p[1] + dy);
  const start = moveStart ? mv(l.start) : l.start;
  const end = moveEnd ? mv(l.end) : l.end;
  const keepStraight = isStraight(l) && (moveStart || moveEnd);
  const handles = keepStraight
    ? straightHandles(start, end)
    : { c1: picked || moveStart ? mv(l.c1) : l.c1, c2: picked || moveEnd ? mv(l.c2) : l.c2 };
  const label = picked && l.label ? { ...l.label, at: mv(l.label.at) } : l.label;
  return { ...l, start, end, ...handles, label };
}

/** Moves the elements by one offset; nothing ends wholly off the page. */
export function moveElements(d: Diagram, si: number, ids: string[], dx: number, dy: number): Diagram {
  const chosen = new Set(ids);
  const moving = elementsOf(d, si).filter((el) => chosen.has(el.id));
  if (moving.length === 0) return d;
  const [ox, oy] = clampOffset(moving, dx, dy);
  if (ox === 0 && oy === 0) return d;
  return mapElements(d, si, (el) => {
    if (el.kind === "line") return carryLine(el, chosen, ox, oy);
    return chosen.has(el.id) ? translate(el, ox, oy) : el;
  });
}

// ---- resizing a box ----

export type BoxHandle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/** The box's rectangle after its handle is dragged to p: the opposite side stays put, never under 8 × 8. */
export function resizedRect(box: Rect, handle: BoxHandle, p: Pt): Rect {
  let { x, y, w, h } = box;
  const right = x + w, bottom = y + h, min = DEFAULTS.minBox;
  if (handle.includes("e")) w = Math.max(min, p[0] - x);
  if (handle.includes("s")) h = Math.max(min, p[1] - y);
  if (handle.includes("w")) { x = Math.min(p[0], right - min); w = right - x; }
  if (handle.includes("n")) { y = Math.min(p[1], bottom - min); h = bottom - y; }
  return { x: r2(x), y: r2(y), w: r2(w), h: r2(h) };
}

export function resizeBox(d: Diagram, si: number, id: string, rect: Rect): Diagram {
  const box = findElement(d, si, id);
  if (!box || box.kind !== "box") return d;
  const w = Math.max(DEFAULTS.minBox, rect.w), h = Math.max(DEFAULTS.minBox, rect.h);
  const x = clamp(rect.x, KEEP - w, PAGE_W - KEEP), y = clamp(rect.y, KEEP - h, PAGE_H - KEEP);
  const next: Box = { ...box, x: r2(x), y: r2(y), w: r2(w), h: r2(h) };
  return mapElements(d, si, (el) => {
    if (el.id === id) return next;
    if (el.kind !== "line" || (el.from_box !== id && el.to_box !== id)) return el;
    // Attached ends keep their relative spot on the border; their curve handles go along.
    let line = el;
    if (line.from_box === id) line = withEnd(line, "start", placeOnBox(box, next, line.start));
    if (line.to_box === id) line = withEnd(line, "end", placeOnBox(box, next, line.end));
    return line;
  });
}

/** The line with one end at p: a straight line stays straight, a curved one takes its near handle along. */
function withEnd(l: Line, which: "start" | "end", p: Pt): Line {
  const old = l[which];
  const dx = p[0] - old[0], dy = p[1] - old[1];
  if (dx === 0 && dy === 0) return l;
  const start = which === "start" ? p : l.start;
  const end = which === "end" ? p : l.end;
  if (isStraight(l)) return { ...l, start, end, ...straightHandles(start, end) };
  return which === "start"
    ? { ...l, start, c1: pt(l.c1[0] + dx, l.c1[1] + dy) }
    : { ...l, end, c2: pt(l.c2[0] + dx, l.c2[1] + dy) };
}

// ---- duplicate, delete, text ----

/** Copies of the elements, with new ids, on top of their kind. */
export function duplicate(d: Diagram, si: number, ids: string[]): { doc: Diagram; ids: string[] } {
  const chosen = new Set(ids);
  let next = d.next_id;
  const copyOf = new Map<string, string>();
  for (const el of elementsOf(d, si)) if (chosen.has(el.id)) copyOf.set(el.id, `${el.kind}_${next++}`);
  // A copied line's end goes to the copy of its box when that box was copied with it, else to the same box.
  const boxFor = (id: string | null): string | null => (id === null ? null : copyOf.get(id) ?? id);
  const copies: Element[] = [];
  for (const el of elementsOf(d, si)) {
    const id = copyOf.get(el.id);
    if (id === undefined) continue;
    copies.push(el.kind === "line" ? { ...el, id, from_box: boxFor(el.from_box), to_box: boxFor(el.to_box) } : { ...el, id });
  }
  const doc = withElements({ ...d, next_id: next }, si, [...elementsOf(d, si), ...copies]);
  return { doc, ids: copies.map((el) => el.id) };
}

export function deleteElements(d: Diagram, si: number, ids: string[]): Diagram {
  const chosen = new Set(ids);
  const kept = elementsOf(d, si).filter((el) => !chosen.has(el.id));
  if (kept.length === elementsOf(d, si).length) return d;
  // Deleting a box frees the ends attached to it; the lines stay where they are.
  const freed = kept.map((el) => {
    if (el.kind !== "line") return el;
    const from_box = el.from_box !== null && chosen.has(el.from_box) ? null : el.from_box;
    const to_box = el.to_box !== null && chosen.has(el.to_box) ? null : el.to_box;
    return from_box === el.from_box && to_box === el.to_box ? el : { ...el, from_box, to_box };
  });
  return withElements(d, si, freed);
}

/** Sets a text element's string; an empty string removes the element. */
export function setText(d: Diagram, si: number, id: string, text: string): Diagram {
  if (text.trim() === "") return deleteElements(d, si, [id]);
  return mapElements(d, si, (el) => (el.id === id && el.kind === "text" && el.text !== text ? { ...el, text } : el));
}

// ---- lines ----

function mapLines(d: Diagram, si: number, ids: string[], fn: (l: Line) => Line): Diagram {
  const chosen = new Set(ids);
  return mapElements(d, si, (el) => (el.kind === "line" && chosen.has(el.id) ? fn(el) : el));
}

/**
 * Drops one end of a line at p: it attaches to the nearest box border within 24 units, else it is free (FR-013).
 * `whole` (Shift) rotates and scales the whole line about its other end (FR-016).
 */
export function setLineEnd(d: Diagram, si: number, id: string, which: "start" | "end", p: Pt, whole = false): Diagram {
  const target = attachTarget(elementsOf(d, si), p);
  const place = target ? target.pt : pt(p[0], p[1]);
  const box = target ? target.box.id : null;
  return mapLines(d, si, [id], (l) => {
    const moved = whole ? { ...l, ...rotateScale(l, which, place) } : withEnd(l, which, place);
    return which === "start" ? { ...moved, from_box: box } : { ...moved, to_box: box };
  });
}

/** Bends the line: moves one curve handle; the ends stay. */
export function setCurveHandle(d: Diagram, si: number, id: string, which: "c1" | "c2", p: Pt): Diagram {
  return mapLines(d, si, [id], (l) => ({ ...l, [which]: pt(p[0], p[1]) }));
}

export function straighten(d: Diagram, si: number, ids: string[]): Diagram {
  return mapLines(d, si, ids, (l) => (isStraight(l) ? l : { ...l, ...straightHandles(l.start, l.end) }));
}

export function setKickback(d: Diagram, si: number, ids: string[], on: boolean): Diagram {
  return mapLines(d, si, ids, (l) => (l.kickback === on ? l : { ...l, kickback: on }));
}

/** A label lives while it has text or its line points at a file (the file's name is then shown). */
function labelOf(l: Line, text: string, file: string | null): Label | null {
  if (text === "" && file === null) return null;
  return { text, size: l.label?.size ?? DEFAULTS.labelSize, at: l.label?.at ?? defaultLabelAt(l) };
}

export function setLabelText(d: Diagram, si: number, ids: string[], text: string): Diagram {
  return mapLines(d, si, ids, (l) => ((l.label?.text ?? "") === text ? l : { ...l, label: labelOf(l, text, l.file) }));
}

/** Moves a label without moving its line. */
export function moveLabel(d: Diagram, si: number, id: string, at: Pt): Diagram {
  return mapLines(d, si, [id], (l) => (l.label ? { ...l, label: { ...l.label, at: pt(at[0], at[1]) } } : l));
}

/** Points lines at a file on disk (null or "" = at nothing). */
export function setLineFile(d: Diagram, si: number, ids: string[], path: string | null): Diagram {
  const file = path === null || path.trim() === "" ? null : path.trim();
  return mapLines(d, si, ids, (l) => (l.file === file ? l : { ...l, file, label: labelOf(l, l.label?.text ?? "", file) }));
}

// ---- palette ----

const cleanColor = (c: Color): Color => ({
  h: r2(clamp(c.h, 0, 360)), l: Math.round(clamp(c.l, 0, 1) * 1000) / 1000,
  c: Math.round(clamp(c.c, 0, 0.4) * 1000) / 1000, a: r2(clamp(c.a, 0, 1)),
});
const colorsEqual = (a: Color, b: Color): boolean => a.h === b.h && a.l === b.l && a.c === b.c && a.a === b.a;

export function paletteAdd(d: Diagram, color: Color): Diagram {
  return { ...d, palette: [...d.palette, cleanColor(color)] };
}
/** Changes the palette only: elements carry their own color and keep it. */
export function paletteEdit(d: Diagram, index: number, color: Color): Diagram {
  if (index < 0 || index >= d.palette.length || colorsEqual(d.palette[index], cleanColor(color))) return d;
  return { ...d, palette: d.palette.map((c, i) => (i === index ? cleanColor(color) : c)) };
}
/** Removes a palette color; the last one stays. */
export function paletteRemove(d: Diagram, index: number): Diagram {
  if (d.palette.length <= 1 || index < 0 || index >= d.palette.length) return d;
  return { ...d, palette: d.palette.filter((_, i) => i !== index) };
}

export function recolor(d: Diagram, si: number, ids: string[], color: Color): Diagram {
  const chosen = new Set(ids);
  if (!elementsOf(d, si).some((el) => chosen.has(el.id) && !colorsEqual(el.color, color))) return d;
  return mapElements(d, si, (el) => (chosen.has(el.id) ? { ...el, color: sameColor(color) } : el));
}

// ---- brush strokes ----

/** One freehand stroke. Under 2 points, or shorter than 4 units, makes nothing. */
export function addStroke(d: Diagram, si: number, color: Color, points: Pt[]): Created | null {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += dist(points[i - 1], points[i]);
  if (points.length < 2 || length < DEFAULTS.minDrag) return null;
  const path = points.map((p) => pt(p[0], p[1]));
  return append(d, si, (id) => ({ id, kind: "stroke", color: sameColor(color), width: DEFAULTS.width, points: path }));
}

// ---- properties set from the edit pane, on every selected element that has them ----

export type NumberProp = "width" | "size" | "labelSize";
export const PROP_RANGE: Record<NumberProp, [number, number]> = { width: [1, 60], size: [6, 300], labelSize: [6, 120] };

export function setNumber(d: Diagram, si: number, ids: string[], prop: NumberProp, value: number): Diagram {
  if (!Number.isFinite(value)) return d;
  const v = r2(clamp(value, PROP_RANGE[prop][0], PROP_RANGE[prop][1]));
  const chosen = new Set(ids);
  return mapElements(d, si, (el) => {
    if (!chosen.has(el.id)) return el;
    if (prop === "width" && el.kind !== "text") return el.width === v ? el : { ...el, width: v };
    if (prop === "size" && el.kind === "text") return el.size === v ? el : { ...el, size: v };
    if (prop === "labelSize" && el.kind === "line" && el.label) return el.label.size === v ? el : { ...el, label: { ...el.label, size: v } };
    return el;
  });
}

/** Sets the string of every selected text; an empty string removes them. */
export function setTexts(d: Diagram, si: number, ids: string[], text: string): Diagram {
  const chosen = new Set(ids);
  const texts = elementsOf(d, si).filter((el) => el.kind === "text" && chosen.has(el.id)).map((el) => el.id);
  if (text.trim() === "") return deleteElements(d, si, texts);
  return mapElements(d, si, (el) => (el.kind === "text" && chosen.has(el.id) && el.text !== text ? { ...el, text } : el));
}

// ---- snapshots ----

/** A copy of the snapshot at `si`, added at the right end, named snapshot_<index> (FR-025). Element ids are kept. */
export function newSnapshot(d: Diagram, si: number): { doc: Diagram; index: number } {
  const names = new Set(d.snapshots.map((s) => s.name));
  let n = d.next_snapshot_index;
  while (names.has(`snapshot_${n}`)) n++; // a rename may have taken the name; a number is never reused
  const copy: Snapshot = { name: `snapshot_${n}`, file: null, elements: d.snapshots[si].elements };
  return { doc: { ...d, snapshots: [...d.snapshots, copy], next_snapshot_index: n + 1 }, index: d.snapshots.length };
}

/** Renames a snapshot; null when the name is empty or already used. */
export function renameSnapshot(d: Diagram, si: number, name: string): Diagram | null {
  const clean = name.trim();
  if (clean === "" || d.snapshots.some((s, i) => i !== si && s.name === clean)) return null;
  if (d.snapshots[si].name === clean) return d;
  return { ...d, snapshots: d.snapshots.map((s, i) => (i === si ? { ...s, name: clean } : s)) };
}

/** Deletes a snapshot and says which one to show: its right neighbor, else its left. Null for the only one left. */
export function deleteSnapshot(d: Diagram, si: number): { doc: Diagram; shown: number } | null {
  if (d.snapshots.length <= 1) return null;
  const snapshots = d.snapshots.filter((_, i) => i !== si);
  return { doc: { ...d, snapshots }, shown: Math.min(si, snapshots.length - 1) };
}

/** The file a snapshot goes with (null or "" = none). */
export function setSnapshotFile(d: Diagram, si: number, path: string | null): Diagram {
  const file = path === null || path.trim() === "" ? null : path.trim();
  if (d.snapshots[si].file === file) return d;
  return { ...d, snapshots: d.snapshots.map((s, i) => (i === si ? { ...s, file } : s)) };
}

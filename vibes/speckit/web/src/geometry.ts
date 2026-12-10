// Pure geometry: curves, hit tests, marquee, border attach, and OKLCH → sRGB.
import type { Color, Pt, Element, Box, Line, Text, Stroke } from "./model.ts";

export const PAGE_W = 1600;
export const PAGE_H = 900;

export const r2 = (n: number): number => Math.round(n * 100) / 100;
export const pt = (x: number, y: number): Pt => [r2(x), r2(y)];
export const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
export const dist = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

// ---- color ----

function oklchToLinear(l: number, c: number, hDeg: number): [number, number, number] {
  const h = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
}
const inGamut = (rgb: number[]): boolean => rgb.every((v) => v >= -0.0005 && v <= 1.0005);
const gamma = (v: number): number => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** OKLCH → sRGB bytes. A color outside sRGB keeps its hue and lightness and loses chroma. */
export function oklchToSrgb(color: Color): [number, number, number] {
  const l = clamp(color.l, 0, 1);
  let c = Math.max(0, color.c);
  let lin = oklchToLinear(l, c, color.h);
  if (!inGamut(lin)) {
    let lo = 0;
    let hi = c;
    for (let i = 0; i < 20; i++) {
      c = (lo + hi) / 2;
      if (inGamut(oklchToLinear(l, c, color.h))) lo = c;
      else hi = c;
    }
    lin = oklchToLinear(l, lo, color.h);
  }
  const out = lin.map((v) => Math.round(clamp(gamma(clamp(v, 0, 1)), 0, 1) * 255));
  return [out[0], out[1], out[2]];
}

/** The color as "#rrggbb" (alpha is carried separately, as opacity). */
export function colorHex(color: Color): string {
  return "#" + oklchToSrgb(color).map((v) => v.toString(16).padStart(2, "0")).join("");
}

// ---- rectangles ----

export type Rect = { x: number; y: number; w: number; h: number };

export function rectOf(a: Pt, b: Pt): Rect {
  return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) };
}
export const grow = (r: Rect, by: number): Rect => ({ x: r.x - by, y: r.y - by, w: r.w + 2 * by, h: r.h + 2 * by });
export const inRect = (p: Pt, r: Rect): boolean => p[0] >= r.x && p[0] <= r.x + r.w && p[1] >= r.y && p[1] <= r.y + r.h;
export function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
}
/** True when `inner` lies wholly inside `outer` (and `outer` is a real rectangle). */
export function rectInside(inner: Rect, outer: Rect): boolean {
  return (
    outer.w > 0 && outer.h > 0 &&
    inner.x > outer.x && inner.y > outer.y && inner.x + inner.w < outer.x + outer.w && inner.y + inner.h < outer.y + outer.h
  );
}
export const clampToPage = (p: Pt): Pt => [clamp(p[0], 0, PAGE_W), clamp(p[1], 0, PAGE_H)];

function boundsOfPoints(points: Pt[]): Rect {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const [x, y] of points) {
    x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y);
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

// ---- segments and paths ----

export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const vx = b[0] - a[0], vy = b[1] - a[1];
  const len2 = vx * vx + vy * vy;
  const t = len2 === 0 ? 0 : clamp(((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / len2, 0, 1);
  return Math.hypot(p[0] - (a[0] + t * vx), p[1] - (a[1] + t * vy));
}
export function distToPath(p: Pt, path: Pt[]): number {
  let best = path.length === 1 ? dist(p, path[0]) : Infinity;
  for (let i = 1; i < path.length; i++) best = Math.min(best, distToSegment(p, path[i - 1], path[i]));
  return best;
}
function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt): number => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
}
export function pathTouchesRect(path: Pt[], r: Rect): boolean {
  if (path.some((p) => inRect(p, r))) return true;
  const corners: Pt[] = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
  for (let i = 1; i < path.length; i++) {
    for (let k = 0; k < 4; k++) if (segmentsCross(path[i - 1], path[i], corners[k], corners[(k + 1) % 4])) return true;
  }
  return false;
}

// ---- the line's curve ----

type Curve = Pick<Line, "start" | "c1" | "c2" | "end">;

export function curvePoint(l: Curve, t: number): Pt {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [
    a * l.start[0] + b * l.c1[0] + c * l.c2[0] + d * l.end[0],
    a * l.start[1] + b * l.c1[1] + c * l.c2[1] + d * l.end[1],
  ];
}
/** Unit direction of travel at t. */
export function curveDir(l: Curve, t: number): Pt {
  const e = 0.01;
  const a = curvePoint(l, Math.max(0, t - e));
  const b = curvePoint(l, Math.min(1, t + e));
  let dx = b[0] - a[0], dy = b[1] - a[1];
  if (dx === 0 && dy === 0) { dx = l.end[0] - l.start[0]; dy = l.end[1] - l.start[1]; }
  const len = Math.hypot(dx, dy) || 1;
  return [dx / len, dy / len];
}
export function curvePoints(l: Curve, n = 32, from = 0, to = 1): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) out.push(curvePoint(l, from + ((to - from) * i) / n));
  return out;
}
/** The curve handles that make a straight line of these two ends. */
export function straightHandles(start: Pt, end: Pt): { c1: Pt; c2: Pt } {
  return {
    c1: pt(start[0] + (end[0] - start[0]) / 3, start[1] + (end[1] - start[1]) / 3),
    c2: pt(start[0] + ((end[0] - start[0]) * 2) / 3, start[1] + ((end[1] - start[1]) * 2) / 3),
  };
}
export function isStraight(l: Curve): boolean {
  return distToSegment(l.c1, l.start, l.end) < 0.6 && distToSegment(l.c2, l.start, l.end) < 0.6;
}

// ---- text ----

/** Width of one line of bold text. The page swaps in a real (canvas) measurer; this is the stand-in under Node. */
export type Measure = (text: string, size: number) => number;
let measure: Measure = (text, size) => text.length * size * 0.58;
export function setMeasure(m: Measure): void { measure = m; }
export const textWidth = (text: string, size: number): number => measure(text, size);

export const LINE_HEIGHT = 1.2;
export const BASELINE = 0.94; // of the font size, below the top of a text line

export function textBounds(t: Pick<Text, "x" | "y" | "text" | "size">): Rect {
  const lines = t.text.split("\n");
  const w = Math.max(t.size * 0.3, ...lines.map((line) => measure(line, t.size)));
  return { x: t.x, y: t.y, w, h: lines.length * t.size * LINE_HEIGHT };
}

// ---- line labels ----

/** What a line's label shows: its text, else the name of the file it points at. */
export function labelText(l: Line): string {
  if (!l.label) return "";
  if (l.label.text !== "") return l.label.text;
  return l.file ? l.file.split("/").pop() ?? "" : "";
}
export function labelBounds(l: Line): Rect | null {
  const text = labelText(l);
  if (!l.label || text === "") return null;
  const size = l.label.size;
  const lines = text.split("\n");
  const w = Math.max(...lines.map((line) => measure(line, size))) + size * 0.9;
  const h = lines.length * size * LINE_HEIGHT + size * 0.45;
  return { x: l.label.at[0] - w / 2, y: l.label.at[1] - h / 2, w, h };
}
/** Where a new label goes: beside the middle of the line. */
export function defaultLabelAt(l: Curve): Pt {
  const mid = curvePoint(l, 0.5);
  const d = curveDir(l, 0.5);
  let n: Pt = [-d[1], d[0]];
  if (n[1] > 0) n = [-n[0], -n[1]]; // the side that is up on the page
  return clampToPage(pt(mid[0] + n[0] * 36, mid[1] + n[1] * 36));
}

// ---- bounds, hit tests, picking ----

export function elementBounds(el: Element): Rect {
  switch (el.kind) {
    case "box": return { x: el.x, y: el.y, w: el.w, h: el.h };
    case "text": return textBounds(el);
    case "stroke": return boundsOfPoints(el.points);
    case "line": return boundsOfPoints(curvePoints(el, 16));
  }
}

export const HIT = 5; // how far from the ink a click still counts

/** A box is hit on its border only; its inside is empty. */
export function hitBox(b: Box, p: Pt, tol = HIT): boolean {
  const reach = b.width / 2 + tol;
  const outer = grow({ x: b.x, y: b.y, w: b.w, h: b.h }, reach);
  const inner = grow({ x: b.x, y: b.y, w: b.w, h: b.h }, -reach);
  if (!inRect(p, outer)) return false;
  return !(inner.w > 0 && inner.h > 0 && p[0] > inner.x && p[0] < inner.x + inner.w && p[1] > inner.y && p[1] < inner.y + inner.h);
}
export const hitLine = (l: Line, p: Pt, tol = HIT): boolean => distToPath(p, curvePoints(l)) <= l.width / 2 + tol;
export const hitStroke = (s: Stroke, p: Pt, tol = HIT): boolean => distToPath(p, s.points) <= s.width / 2 + tol;
export const hitText = (t: Text, p: Pt): boolean => inRect(p, grow(textBounds(t), 2));
export function hitLabel(l: Line, p: Pt): boolean {
  const b = labelBounds(l);
  return b !== null && inRect(p, grow(b, 2));
}

export type Hit = { id: string; part: "body" | "label" };

/** The topmost element under p: text, line labels, lines, strokes, boxes; the latest added first (FR-010). */
export function pick(elements: Element[], p: Pt): Hit | null {
  const latestFirst = [...elements].reverse();
  for (const el of latestFirst) if (el.kind === "text" && hitText(el, p)) return { id: el.id, part: "body" };
  for (const el of latestFirst) if (el.kind === "line" && hitLabel(el, p)) return { id: el.id, part: "label" };
  for (const el of latestFirst) if (el.kind === "line" && hitLine(el, p)) return { id: el.id, part: "body" };
  for (const el of latestFirst) if (el.kind === "stroke" && hitStroke(el, p)) return { id: el.id, part: "body" };
  for (const el of latestFirst) if (el.kind === "box" && hitBox(el, p)) return { id: el.id, part: "body" };
  return null;
}

/** Marquee: every element the rectangle touches; a box only when the rectangle overlaps its border (FR-008). */
export function marquee(elements: Element[], r: Rect): string[] {
  const ids: string[] = [];
  for (const el of elements) {
    let touched = false;
    if (el.kind === "box") {
      const rect = { x: el.x, y: el.y, w: el.w, h: el.h };
      touched = rectsIntersect(grow(rect, el.width / 2), r) && !rectInside(r, grow(rect, -el.width / 2));
    } else if (el.kind === "text") {
      touched = rectsIntersect(textBounds(el), r);
    } else if (el.kind === "stroke") {
      touched = pathTouchesRect(el.points, grow(r, el.width / 2));
    } else {
      const label = labelBounds(el);
      touched = pathTouchesRect(curvePoints(el), grow(r, el.width / 2)) || (label !== null && rectsIntersect(label, r));
    }
    if (touched) ids.push(el.id);
  }
  return ids;
}

// ---- attaching line ends to boxes (FR-013, FR-014, FR-016) ----

/** The point of the box's border nearest to p, from inside or outside, and how far it is. */
export function nearestBorderPoint(b: Rect, p: Pt): { pt: Pt; dist: number } {
  const cx = clamp(p[0], b.x, b.x + b.w);
  const cy = clamp(p[1], b.y, b.y + b.h);
  let on: Pt;
  if (cx !== p[0] || cy !== p[1]) on = [cx, cy]; // outside: the clamped point is on the border
  else {
    const sides: Array<[number, Pt]> = [
      [p[0] - b.x, [b.x, p[1]]], [b.x + b.w - p[0], [b.x + b.w, p[1]]],
      [p[1] - b.y, [p[0], b.y]], [b.y + b.h - p[1], [p[0], b.y + b.h]],
    ];
    on = sides.reduce((best, side) => (side[0] < best[0] ? side : best))[1];
  }
  return { pt: pt(on[0], on[1]), dist: dist(p, on) };
}

export const ATTACH_RANGE = 24;

/** The box a line end dropped at p attaches to: the nearest border within range, else none. */
export function attachTarget(elements: Element[], p: Pt, range = ATTACH_RANGE): { box: Box; pt: Pt } | null {
  let best: { box: Box; pt: Pt; dist: number } | null = null;
  for (const el of elements) {
    if (el.kind !== "box") continue;
    const near = nearestBorderPoint(el, p);
    if (near.dist <= range && (!best || near.dist <= best.dist)) best = { box: el, pt: near.pt, dist: near.dist };
  }
  return best && { box: best.box, pt: best.pt };
}

/** The same relative spot on a box after it moved or changed size (research.md 14). */
export function placeOnBox(before: Rect, after: Rect, p: Pt): Pt {
  const fx = before.w === 0 ? 0 : (p[0] - before.x) / before.w;
  const fy = before.h === 0 ? 0 : (p[1] - before.y) / before.h;
  return pt(after.x + fx * after.w, after.y + fy * after.h);
}

/** The whole curve rotated and scaled about its other end so that the dragged end lands on `to`. */
export function rotateScale(l: Curve, which: "start" | "end", to: Pt): Curve {
  const pivot = which === "start" ? l.end : l.start;
  const from = which === "start" ? l.start : l.end;
  const vx = from[0] - pivot[0], vy = from[1] - pivot[1];
  const wx = to[0] - pivot[0], wy = to[1] - pivot[1];
  const len2 = vx * vx + vy * vy;
  if (len2 === 0) return { ...l, [which]: pt(to[0], to[1]) };
  // w = (a + bi) · v, as complex numbers
  const a = (wx * vx + wy * vy) / len2;
  const b = (wy * vx - wx * vy) / len2;
  const turn = (q: Pt): Pt => {
    const x = q[0] - pivot[0], y = q[1] - pivot[1];
    return pt(pivot[0] + a * x - b * y, pivot[1] + b * x + a * y);
  };
  const out = { start: l.start, c1: turn(l.c1), c2: turn(l.c2), end: l.end };
  out[which] = pt(to[0], to[1]);
  return out;
}

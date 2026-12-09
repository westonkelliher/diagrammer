// model.js — the diagram document, its snapshots and elements, and bezier geometry.

export const PAGE_W = 1600, PAGE_H = 900;
export const TYPE_ORDER = ['box', 'brush', 'line', 'text']; // bottom -> top (line labels sit between line and text)

export function newDoc(palette) {
  const doc = { format: 'diagrammer', version: 1, palette, snapshots: [], current: 0, snapCounter: 0, nextId: 1 };
  doc.snapshots.push(newSnapshot(doc, []));
  return doc;
}

export function newSnapshot(doc, elements) {
  return { name: `snapshot_${doc.snapCounter++}`, elements };
}

export const cur = doc => doc.snapshots[doc.current];
export const clone = x => JSON.parse(JSON.stringify(x));

export function addElement(doc, el) {
  el.id = doc.nextId++;
  cur(doc).elements.push(el);
  return el;
}

export function byId(doc, id) { return cur(doc).elements.find(e => e.id === id); }

/** elements sorted bottom -> top: by type order, then creation order */
export function zSorted(elements) {
  return [...elements].sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || a.id - b.id);
}

// ---- element defaults ---- //
export const DRAW_WIDTH = 6, TEXT_SIZE = 38;
export const makeBox = (x, y, w, h, color) => ({ type: 'box', x, y, w, h, color, width: DRAW_WIDTH, fill: 'none', radius: 6, dashed: false });
export const makeText = (x, y, color) => ({ type: 'text', x, y, text: '', color, size: TEXT_SIZE, bold: true });
export const makeBrush = (points, color) => ({ type: 'brush', points, color, width: DRAW_WIDTH });
// a line is one cubic bezier: p0 c1 c2 p3
export const LINE_PTS = ['p0', 'c1', 'c2', 'p3'];
export function makeLine(p0, p3, color) {
  const at = t => lerp(p0, p3, t);
  return {
    type: 'line', p0, c1: at(1 / 3), c2: at(2 / 3), p3, color, width: DRAW_WIDTH,
    kickback: false, dashed: false, label: '', labelOff: null,
  };
}
/** two-segment lines (p0 c1 c2 m | m c3 c4 p3) from older files: merge back to one, keeping the end tangents
 *  (exact inverse of the old split at t = 0.5) */
export function upgradeLine(l) {
  if (!l.m) return l;
  const c1 = lerp(l.p0, l.c1, 2), c2 = lerp(l.p3, l.c4, 2);
  delete l.m; delete l.c3; delete l.c4;
  return Object.assign(l, { c1, c2 });
}

// ---- properties shown in the edit pane ---- //
export const PROPS = {
  color: { types: ['box', 'text', 'line', 'brush'], kind: 'color', label: 'color' },
  width: { types: ['box', 'line', 'brush'], kind: 'number', label: 'width', min: 1, max: 24 },
  fill: { types: ['box'], kind: 'enum', label: 'fill', options: ['none', 'tint', 'solid'] },
  radius: { types: ['box'], kind: 'number', label: 'radius', min: 0, max: 60 },
  dashed: { types: ['box', 'line'], kind: 'bool', label: 'dashed' },
  text: { types: ['text'], kind: 'text', label: 'text' },
  size: { types: ['text'], kind: 'number', label: 'size', min: 8, max: 120 },
  bold: { types: ['text'], kind: 'bool', label: 'bold' },
  label: { types: ['line'], kind: 'string', label: 'label' },
  kickback: { types: ['line'], kind: 'bool', label: 'kickback' },
};
export function mutualProps(elements) {
  const types = new Set(elements.map(e => e.type));
  return Object.keys(PROPS).filter(k => [...types].every(t => PROPS[k].types.includes(t)));
}

// ---- geometry ---- //
export const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function bez(l, t) {
  const [a, b, c, d] = [l.p0, l.c1, l.c2, l.p3], s = t, u = 1 - s;
  return {
    x: u * u * u * a.x + 3 * u * u * s * b.x + 3 * u * s * s * c.x + s * s * s * d.x,
    y: u * u * u * a.y + 3 * u * u * s * b.y + 3 * u * s * s * c.y + s * s * s * d.y,
  };
}
export function bezTangent(l, t) {
  const [a, b, c, d] = [l.p0, l.c1, l.c2, l.p3], s = t, u = 1 - s;
  let dx = 3 * u * u * (b.x - a.x) + 6 * u * s * (c.x - b.x) + 3 * s * s * (d.x - c.x);
  let dy = 3 * u * u * (b.y - a.y) + 6 * u * s * (c.y - b.y) + 3 * s * s * (d.y - c.y);
  let n = Math.hypot(dx, dy);
  if (n < 1e-6) { dx = d.x - a.x; dy = d.y - a.y; n = Math.hypot(dx, dy); }
  if (n < 1e-6) { dx = l.p3.x - l.p0.x; dy = l.p3.y - l.p0.y; n = Math.hypot(dx, dy) || 1; }
  return { x: dx / n, y: dy / n };
}
/** cumulative arc length table */
export function arcTable(l, n = 128) {
  const out = [0];
  let prev = l.p0;
  for (let i = 1; i <= n; i++) { const p = bez(l, i / n); out.push(out[i - 1] + dist(prev, p)); prev = p; }
  return out;
}
export function tAtLength(table, s) {
  const n = table.length - 1;
  if (s <= 0) return 0;
  if (s >= table[n]) return 1;
  let i = 1;
  while (table[i] < s) i++;
  const f = (s - table[i - 1]) / (table[i] - table[i - 1] || 1);
  return (i - 1 + f) / n;
}

/** where a line's label connector attaches: near the endpoint */
export function labelAnchor(l) {
  const tab = arcTable(l);
  const L = tab[tab.length - 1];
  return bez(l, tAtLength(tab, Math.max(L * 0.5, L - 40)));
}
export function labelPos(l) {
  const a = labelAnchor(l);
  if (l.labelOff) return { x: a.x + l.labelOff.x, y: a.y + l.labelOff.y };
  const d = bezTangent(l, 0.9);
  return { x: a.x - d.y * 34, y: a.y + d.x * 34 };
}

export function translate(el, dx, dy) {
  const mv = p => ({ x: p.x + dx, y: p.y + dy });
  if (el.type === 'box' || el.type === 'text') { el.x += dx; el.y += dy; }
  else if (el.type === 'line') for (const k of LINE_PTS) el[k] = mv(el[k]);
  else if (el.type === 'brush') el.points = el.points.map(([x, y]) => [x + dx, y + dy]);
}

export function normBox(el) {
  if (el.w < 0) { el.x += el.w; el.w = -el.w; }
  if (el.h < 0) { el.y += el.h; el.h = -el.h; }
}

/** drop near-duplicate points from a brush stroke */
export function simplify(points, tol = 1.5) {
  if (points.length < 3) return points;
  const out = [points[0]];
  for (const p of points.slice(1)) {
    const q = out[out.length - 1];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= tol) out.push(p);
  }
  const last = points[points.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
}

// render.js — snapshot -> SVG markup. Theme colors come in through CSS classes (app.css), never hex.
import { splitAlpha } from './color.js';
import { PAGE_W, PAGE_H, zSorted, arcTable, tAtLength, bez, bezTangent, labelAnchor, labelPos } from './model.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f = n => Math.round(n * 100) / 100;
const HALO = 3;          // white edge on each side of a stroke
export const LABEL_SIZE = 21;

// ---- text measurement (canvas, synchronous) ---- //
const mctx = document.createElement('canvas').getContext('2d');
let sansFamily = null;
export function measure(text, size, bold) {
  sansFamily ??= getComputedStyle(document.documentElement).getPropertyValue('--sans').trim() || 'sans-serif';
  mctx.font = `${bold ? 700 : 400} ${size}px ${sansFamily}`;
  return mctx.measureText(text).width;
}
export function textBox(el) {
  const lines = (el.text || ' ').split('\n');
  const w = Math.max(...lines.map(l => measure(l || ' ', el.size, el.bold)));
  return { x: el.x, y: el.y, w, h: lines.length * el.size * 1.25 };
}
export function labelBox(l) {
  const c = labelPos(l);
  const w = measure(l.label, LABEL_SIZE, false) + 16, h = LABEL_SIZE + 10;
  return { x: c.x - w / 2, y: c.y - h / 2, w, h, cx: c.x, cy: c.y };
}

// ---- bounding boxes in page coordinates ---- //
export function bbox(el) {
  if (el.type === 'box') return { x: el.x, y: el.y, w: el.w, h: el.h };
  if (el.type === 'text') return textBox(el);
  let pts;
  if (el.type === 'brush') pts = el.points.map(([x, y]) => ({ x, y }));
  else { pts = []; for (let i = 0; i <= 64; i++) pts.push(bez(el, i / 64)); }
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

// ---- elements ---- //
function renderBox(el) {
  const { x, y, w, h, radius: r, width } = el;
  const fill = el.fill === 'solid' ? `fill="${el.color}"` : el.fill === 'tint' ? `fill="${el.color}" fill-opacity="0.14"` : 'fill="none"';
  const dash = el.dashed ? `stroke-dasharray="${width * 4} ${width * 3}"` : '';
  const hit = el.fill === 'none' ? `<rect class="hit" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" stroke-width="${width + 12}" fill="none"/>` : '';
  return `<rect class="halo" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" stroke-width="${width + HALO * 2}"/>`
    + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ${fill} stroke="${el.color}" stroke-width="${width}" ${dash}/>` + hit;
}

function renderText(el) {
  if (!el.text) return '';
  const lines = el.text.split('\n');
  const b = textBox(el);
  const spans = lines.map((t, i) => `<tspan x="${f(el.x)}" y="${f(el.y + el.size * (0.95 + 1.25 * i))}">${esc(t) || ' '}</tspan>`).join('');
  return `<rect class="hit-fill" x="${f(b.x)}" y="${f(b.y)}" width="${f(b.w)}" height="${f(b.h)}"/>`
    + `<text class="dg-text halo-text" font-size="${el.size}" font-weight="${el.bold ? 700 : 400}" fill="${el.color}" stroke-width="${HALO * 2}">${spans}</text>`;
}

function brushPath(points) {
  if (points.length === 1) return `M${points[0][0]} ${points[0][1]}l0.01 0`;
  let d = `M${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i], [nx, ny] = points[i + 1];
    d += `Q${x} ${y} ${f((x + nx) / 2)} ${f((y + ny) / 2)}`;
  }
  const last = points[points.length - 1];
  return d + `L${last[0]} ${last[1]}`;
}
function renderBrush(el) {
  const d = brushPath(el.points);
  return `<path d="${d}" fill="none" stroke="${el.color}" stroke-width="${el.width}" stroke-linecap="round" stroke-linejoin="round"/>`
    + `<path class="hit" d="${d}" fill="none" stroke-width="${el.width + 12}"/>`;
}

const pt = p => `${f(p.x)} ${f(p.y)}`;
function arrowHead(tip, d, len, wid, color) {
  const n = { x: -d.y, y: d.x };
  const bx = tip.x - d.x * len, by = tip.y - d.y * len;
  return `<polygon points="${f(tip.x)},${f(tip.y)} ${f(bx + n.x * wid / 2)},${f(by + n.y * wid / 2)} ${f(bx - n.x * wid / 2)},${f(by - n.y * wid / 2)}" fill="${color}"/>`;
}
/** white edge around an arrow head: HALO wide along its sides and base, closing to nothing over the last third so the
 *  tip still touches what it points at */
function headHalo(tip, d, len, wid) {
  const n = { x: -d.y, y: d.x }, k = wid / 2 / len, e = HALO * Math.hypot(1, k);
  const at = (s, side) => `${f(tip.x - d.x * s + n.x * (k * s + e) * side)},${f(tip.y - d.y * s + n.y * (k * s + e) * side)}`;
  return `<polygon class="halo-fill" points="${f(tip.x)},${f(tip.y)} ${at(len / 3, 1)} ${at(len + HALO, 1)} ${at(len + HALO, -1)} ${at(len / 3, -1)}"/>`;
}
export function lineGeom(el) {
  const tab = arcTable(el);
  const L = tab[tab.length - 1];
  const headLen = 9 + el.width * 2.5;
  return { tab, L, headLen, d: `M${pt(el.p0)}C${pt(el.c1)} ${pt(el.c2)} ${pt(el.p3)}` };
}
function renderLine(el) {
  const { tab, L, headLen, d } = lineGeom(el);
  const w = el.width, c = el.color;
  const trimS = 8, trimE = headLen;
  const dir = bezTangent(el, 1);
  let out = '';
  if (L > trimS + trimE) // white edge along the length up to the head (headHalo takes over there), not at the start point
    out += `<path class="halo" d="${d}" stroke-width="${w + HALO * 2}" stroke-dasharray="0 ${f(trimS)} ${f(L - trimS - trimE)} ${f(L + 10)}"/>`;
  if (L > 1) out += headHalo(el.p3, dir, headLen, headLen * 0.8);
  const dash = el.dashed ? `stroke-dasharray="${w * 4} ${w * 3}"` : `stroke-dasharray="${f(Math.max(0, L - headLen * 0.6))} ${f(L + 10)}"`;
  out += `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" ${dash}/>`
    + `<circle cx="${f(el.p0.x)}" cy="${f(el.p0.y)}" r="${f(w / 2)}" fill="${c}"/>`; // round start cap (a linecap would round every dash too)
  if (L > 1) out += arrowHead(el.p3, dir, headLen, headLen * 0.8, c);
  if (el.kickback && L > headLen + 30) {
    const kw = Math.max(1.5, w * 0.75), off = 7 + w * 1.5, kLen = Math.min(34, L * 0.4);
    const s1 = L - headLen - 2, s2 = s1 - kLen;
    const t1 = tAtLength(tab, s1), t2 = tAtLength(tab, s2);
    const n = bezTangent(el, (t1 + t2) / 2), nn = { x: n.y, y: -n.x };
    const a = bez(el, t1), b = bez(el, t2);
    const A = { x: a.x + nn.x * off, y: a.y + nn.y * off }, B = { x: b.x + nn.x * off, y: b.y + nn.y * off };
    const kd = { x: B.x - A.x, y: B.y - A.y }, kn = Math.hypot(kd.x, kd.y) || 1;
    const u = { x: kd.x / kn, y: kd.y / kn }, hl = 5 + kw * 2;
    out += `<path class="halo" d="M${pt(A)}L${pt(B)}" stroke-width="${kw + HALO * 2}"/>` + headHalo(B, u, hl, hl * 0.8)
      + `<path d="M${pt(A)}L${f(B.x - u.x * hl * 0.6)} ${f(B.y - u.y * hl * 0.6)}" stroke="${c}" stroke-width="${kw}" fill="none"/>`
      + arrowHead(B, u, hl, hl * 0.8, c);
  }
  out += `<path class="hit" d="${d}" fill="none" stroke-width="${w + 12}"/>`;
  return out;
}
function renderLabel(el) {
  if (!el.label) return '';
  const a = labelAnchor(el), b = labelBox(el);
  return `<line x1="${f(a.x)}" y1="${f(a.y)}" x2="${f(b.cx)}" y2="${f(b.cy)}" stroke="${el.color}" stroke-width="1"/>`
    + `<circle cx="${f(a.x)}" cy="${f(a.y)}" r="2" fill="${el.color}"/>`
    + `<rect class="label-bg" x="${f(b.x)}" y="${f(b.y)}" width="${f(b.w)}" height="${f(b.h)}" rx="4" stroke="${el.color}" stroke-width="1.5"/>`
    + `<text class="dg-text" x="${f(b.cx)}" y="${f(b.cy)}" font-size="${LABEL_SIZE}" fill="${el.color}" text-anchor="middle" dominant-baseline="central">${esc(el.label)}</text>`;
}

const RENDER = { box: renderBox, text: renderText, brush: renderBrush, line: renderLine };

/** the page and its elements, layered: boxes < brush < lines < line labels < text */
export function renderPage(elements, { hide = null, hideLabel = null } = {}) {
  const sorted = zSorted(elements).filter(e => e.id !== hide);
  // a color's alpha fades the whole element (halo included) as one, so overlapping parts don't darken
  const group = (e, cls, extra, fn) => {
    const [color, a] = splitAlpha(e.color);
    return `<g class="${cls}" data-id="${e.id}"${extra}${a < 1 ? ` opacity="${Math.round(a * 1000) / 1000}"` : ''}>${fn({ ...e, color })}</g>`;
  };
  const layer = type => sorted.filter(e => e.type === type).map(e => group(e, 'el', '', RENDER[type])).join('');
  const labels = sorted.filter(e => e.type === 'line' && e.label && e.id !== hideLabel).map(e => group(e, 'el lbl', ' data-part="label"', renderLabel)).join('');
  return `<rect class="page" x="0" y="0" width="${PAGE_W}" height="${PAGE_H}"/>`
    + layer('box') + layer('brush') + layer('line') + labels + layer('text');
}

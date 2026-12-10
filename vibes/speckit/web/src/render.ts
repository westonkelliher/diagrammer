// (snapshot, diagram theme) → one SVG string. Pure: the page, the thumbnails and the exports all use it.
import type { Snapshot, DiagramTheme, Element, Box, Line, Text, Stroke, Color, Pt } from "./model.ts";
import {
  PAGE_W, PAGE_H, colorHex, curveDir, curvePoint, curvePoints, dist, labelBounds, labelText, textWidth, LINE_HEIGHT, BASELINE,
} from "./geometry.ts";

export const EDGE = 2; // width of the edge every element carries, in page units

const n = (v: number): string => String(Math.round(v * 100) / 100);
const p = (q: Pt): string => `${n(q[0])} ${n(q[1])}`;
const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** One element: a group carrying the color's alpha, its edge drawn first and its ink on top. */
function group(id: string, color: Color, edge: string, ink: string, attr = "data-id"): string {
  const opacity = color.a < 1 ? ` opacity="${n(color.a)}"` : "";
  return `<g ${attr}="${esc(id)}"${opacity}>${edge}${ink}</g>`;
}
const stroked = (d: string, color: string, width: number, cap: "butt" | "round" = "round"): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${n(width)}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;

function box(el: Box, edge: string): string {
  const rect = (color: string, width: number): string =>
    `<rect x="${n(el.x)}" y="${n(el.y)}" width="${n(el.w)}" height="${n(el.h)}" fill="none" stroke="${color}" stroke-width="${n(width)}"/>`;
  return group(el.id, el.color, rect(edge, el.width + 2 * EDGE), rect(colorHex(el.color), el.width));
}

function stroke(el: Stroke, edge: string): string {
  const d = `M${el.points.map(p).join("L")}`;
  return group(el.id, el.color, stroked(d, edge, el.width + 2 * EDGE), stroked(d, colorHex(el.color), el.width));
}

/** The two barbs of the open chevron at the line's end. */
export function headBarbs(el: Line): [Pt, Pt] {
  const d = curveDir(el, 1);
  const len = 14 + el.width * 2.2;
  const spread = 0.5; // radians either side of the shaft
  const barb = (angle: number): Pt => {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    return [el.end[0] - len * (d[0] * cos - d[1] * sin), el.end[1] - len * (d[0] * sin + d[1] * cos)];
  };
  return [barb(spread), barb(-spread)];
}

/**
 * The kickback: a small arrow beside the line near its end, parallel to it, pointing back toward the start.
 * Its head is half a chevron: one barb, on the side away from the line (FR-017).
 */
export function kickback(el: Line): { width: number; shaft: Pt[]; barb: Pt } {
  const width = Math.max(3, el.width * 0.7);
  const path = curvePoints(el, 24);
  let total = 0;
  for (let i = 1; i < path.length; i++) total += dist(path[i - 1], path[i]);
  total = Math.max(total, 1);
  const headLen = 14 + el.width * 2.2;
  const length = Math.min(60 + el.width * 3, total * 0.45);
  const near = Math.max(0.1, 1 - (headLen + 10) / total); // clear of the line's own head
  const far = Math.max(0, near - length / total);
  const off = el.width / 2 + width / 2 + 2 * EDGE + 6;
  const beside = (t: number): Pt => {
    const q = curvePoint(el, t);
    const d = curveDir(el, t);
    return [q[0] - d[1] * off, q[1] + d[0] * off];
  };
  const shaft: Pt[] = [];
  for (let i = 0; i <= 8; i++) shaft.push(beside(near + ((far - near) * i) / 8));
  const tip = shaft[shaft.length - 1];
  const d = curveDir(el, far); // the line's direction there; the kickback travels against it
  const barbLen = 9 + width * 1.8;
  const cos = Math.cos(0.6), sin = Math.sin(0.6);
  // back along the kickback's shaft (the line's direction) and out, away from the line
  const barb: Pt = [tip[0] + barbLen * (d[0] * cos - d[1] * sin), tip[1] + barbLen * (d[1] * cos + d[0] * sin)];
  return { width, shaft, barb };
}

function line(el: Line, edge: string): string {
  const ink = colorHex(el.color);
  const shaft = `M${p(el.start)}C${p(el.c1)} ${p(el.c2)} ${p(el.end)}`;
  const [b1, b2] = headBarbs(el);
  const head = `M${p(b1)}L${p(el.end)}L${p(b2)}`;
  const wide = el.width + 2 * EDGE;
  // The edge is one solid shape under shaft and head; butt-capped, so it does not run across the start.
  // An attached end lies on its box's border, and lines draw over boxes, so the head's edge cuts into that border.
  let under = stroked(shaft, edge, wide, "butt") + stroked(head, edge, wide);
  let over =
    stroked(shaft, ink, el.width, "butt") +
    `<circle cx="${n(el.start[0])}" cy="${n(el.start[1])}" r="${n(el.width / 2)}" fill="${ink}"/>` +
    stroked(head, ink, el.width);
  if (el.kickback) {
    const k = kickback(el);
    const d = `M${k.shaft.map(p).join("L")}L${p(k.barb)}`;
    under += stroked(d, edge, k.width + 2 * EDGE).replace("<path", '<path data-kick="edge"');
    over += stroked(d, ink, k.width).replace("<path", '<path data-kick="ink"');
  }
  return group(el.id, el.color, under, over);
}

/** A line's label: a box in the line's color, joined by a thin connector to a point near the line's end (FR-018). */
function label(el: Line, theme: DiagramTheme, edge: string): string {
  const b = labelBounds(el);
  if (!b || !el.label) return "";
  const ink = colorHex(el.color);
  const size = el.label.size;
  // The connector stops at the side of the line, so its edge does not cut across the shaft.
  const anchor = curvePoint(el, 0.85);
  const reach = dist(el.label.at, anchor);
  const short = reach === 0 ? 0 : Math.min(1, (el.width / 2 + 1) / reach);
  const stop: Pt = [anchor[0] + (el.label.at[0] - anchor[0]) * short, anchor[1] + (el.label.at[1] - anchor[1]) * short];
  const connector = `M${p(el.label.at)}L${p(stop)}`;
  const box = (grow: number, fill: string): string =>
    `<rect x="${n(b.x - grow)}" y="${n(b.y - grow)}" width="${n(b.w + 2 * grow)}" height="${n(b.h + 2 * grow)}" rx="${n(4 + grow)}" fill="${fill}"/>`;
  // The text takes whichever of the theme's two label colors reads better on the box as it will look on the page.
  const seen = el.color.l * el.color.a + theme.page.l * (1 - el.color.a);
  const textInk = colorHex(seen > 0.62 ? theme.label_text_dark : theme.label_text_light);
  const lines = labelText(el).split("\n");
  const cx = b.x + b.w / 2;
  let words = "";
  let underline = "";
  lines.forEach((s, i) => {
    const y = b.y + size * (0.225 + BASELINE + i * LINE_HEIGHT);
    words += `<tspan x="${n(cx)}" y="${n(y)}">${esc(s)}</tspan>`;
    if (el.file) { // a label that opens a file is underlined
      const half = textWidth(s, size) / 2;
      underline += `<path data-underline="" d="M${n(cx - half)} ${n(y + size * 0.14)}H${n(cx + half)}" stroke="${textInk}" stroke-width="${n(Math.max(1.5, size * 0.08))}"/>`;
    }
  });
  const under = stroked(connector, edge, 2 + 2 * EDGE) + box(EDGE, edge);
  const over =
    stroked(connector, ink, 2) + box(0, ink) +
    `<text xml:space="preserve" font-family="'DM Sans', sans-serif" font-weight="700" font-size="${n(size)}" ` +
    `text-anchor="middle" fill="${textInk}">${words}</text>` + underline;
  return group(el.id, el.color, under, over, "data-label-of");
}

function text(el: Text, edge: string): string {
  const lines = el.text.split("\n");
  const spans = lines
    .map((s, i) => `<tspan x="${n(el.x)}" y="${n(el.y + el.size * (BASELINE + i * LINE_HEIGHT))}">${esc(s)}</tspan>`)
    .join("");
  const ink =
    `<text xml:space="preserve" font-family="'DM Sans', sans-serif" font-weight="700" font-size="${n(el.size)}" ` +
    `fill="${colorHex(el.color)}" stroke="${edge}" stroke-width="${n(2 * EDGE)}" stroke-linejoin="round" paint-order="stroke">${spans}</text>`;
  return group(el.id, el.color, "", ink);
}

/** The parts of a snapshot, bottom to top: boxes, strokes, lines, line labels, text (FR-010). */
function layers(snapshot: Snapshot, theme: DiagramTheme): string[] {
  const edge = colorHex(theme.edge);
  const of = <K extends Element["kind"]>(kind: K): Extract<Element, { kind: K }>[] =>
    snapshot.elements.filter((el): el is Extract<Element, { kind: K }> => el.kind === kind);
  return [
    ...of("box").map((el) => box(el, edge)),
    ...of("stroke").map((el) => stroke(el, edge)),
    ...of("line").map((el) => line(el, edge)),
    ...of("line").map((el) => label(el, theme, edge)),
    ...of("text").map((el) => text(el, edge)),
  ];
}

export function render(snapshot: Snapshot, theme: DiagramTheme): string {
  // The root <svg> clips to its viewport, so nothing shows past the page edge.
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE_W}" height="${PAGE_H}" ` +
    `viewBox="0 0 ${PAGE_W} ${PAGE_H}" overflow="hidden">` +
    `<rect width="${PAGE_W}" height="${PAGE_H}" fill="${colorHex(theme.page)}"/>` +
    layers(snapshot, theme).join("") +
    `</svg>`
  );
}

/** The SVG made self-contained: its text font rides along as a data URI, so the file looks the same anywhere. */
export function embedFont(svg: string, fontDataUri: string): string {
  if (!svg.includes("<text")) return svg;
  const style = `<style>@font-face{font-family:"DM Sans";font-weight:700;src:url(${fontDataUri}) format("woff2")}</style>`;
  const at = svg.indexOf(">") + 1;
  return svg.slice(0, at) + style + svg.slice(at);
}

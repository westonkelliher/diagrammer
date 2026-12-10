// The save file: encode, decode, validate, migrate (data-model.md). Plain JSON a person or an LLM can read.
import type { Diagram, Snapshot, Element, Color, Pt, Label } from "./model.ts";

export const FORMAT = "diagrammer";
export const VERSION = 1;

// ---- encode ----

/** JSON on one line, with breathing room: { "a": 1, "b": [1, 2] }. */
function inline(v: unknown): string {
  if (Array.isArray(v)) return "[" + v.map(inline).join(", ") + "]";
  if (v !== null && typeof v === "object") {
    const parts = Object.entries(v).map(([k, val]) => `${JSON.stringify(k)}: ${inline(val)}`);
    return parts.length ? "{ " + parts.join(", ") + " }" : "{}";
  }
  return JSON.stringify(v);
}

/** The element with its fields in the documented order. */
function ordered(el: Element): Record<string, unknown> {
  switch (el.kind) {
    case "box": return { id: el.id, kind: el.kind, color: el.color, width: el.width, x: el.x, y: el.y, w: el.w, h: el.h };
    case "line": return {
      id: el.id, kind: el.kind, color: el.color, width: el.width, from_box: el.from_box, to_box: el.to_box,
      start: el.start, c1: el.c1, c2: el.c2, end: el.end, kickback: el.kickback, label: el.label, file: el.file,
    };
    case "text": return { id: el.id, kind: el.kind, color: el.color, x: el.x, y: el.y, text: el.text, size: el.size };
    case "stroke": return { id: el.id, kind: el.kind, color: el.color, width: el.width, points: el.points };
  }
}

export function encode(d: Diagram): string {
  const list = (items: string[], indent: string): string =>
    items.length ? "[\n" + items.map((s) => indent + "  " + s).join(",\n") + "\n" + indent + "]" : "[]";
  const snapshots = d.snapshots.map((s) =>
    "{\n" +
    `      "name": ${JSON.stringify(s.name)},\n` +
    `      "file": ${JSON.stringify(s.file)},\n` +
    `      "elements": ${list(s.elements.map((el) => inline(ordered(el))), "      ")}\n` +
    "    }");
  return (
    "{\n" +
    `  "format": ${JSON.stringify(FORMAT)},\n` +
    `  "version": ${VERSION},\n` +
    `  "palette": ${list(d.palette.map(inline), "  ")},\n` +
    `  "next_id": ${d.next_id},\n` +
    `  "next_snapshot_index": ${d.next_snapshot_index},\n` +
    `  "snapshots": ${list(snapshots, "  ")}\n` +
    "}\n"
  );
}

// ---- decode ----

export type Decoded = { ok: true; diagram: Diagram } | { ok: false; error: string };

class Bad extends Error {}
const bad = (where: string, what: string): never => { throw new Bad(`${where}: ${what}`); };
type Raw = Record<string, unknown>;

const obj = (v: unknown, where: string): Raw =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : bad(where, "expected an object");
const arr = (v: unknown, where: string): unknown[] => (Array.isArray(v) ? v : bad(where, "expected a list"));
const num = (v: unknown, where: string): number => (typeof v === "number" && Number.isFinite(v) ? v : bad(where, "expected a number"));
const str = (v: unknown, where: string): string => (typeof v === "string" ? v : bad(where, "expected a string"));
const bool = (v: unknown, where: string): boolean => (typeof v === "boolean" ? v : bad(where, "expected true or false"));
const strOrNull = (v: unknown, where: string): string | null => (v === null || v === undefined ? null : str(v, where));
const within = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

function point(v: unknown, where: string): Pt {
  const a = arr(v, where);
  if (a.length !== 2) bad(where, "expected a point [x, y]");
  return [num(a[0], where), num(a[1], where)];
}
function color(v: unknown, where: string): Color {
  const o = obj(v, where);
  return {
    h: within(num(o.h, where + ".h"), 0, 360), l: within(num(o.l, where + ".l"), 0, 1),
    c: within(num(o.c, where + ".c"), 0, 0.4), a: within(num(o.a, where + ".a"), 0, 1),
  };
}
function label(v: unknown, where: string): Label | null {
  if (v === null || v === undefined) return null;
  const o = obj(v, where);
  return { text: str(o.text, where + ".text"), size: num(o.size, where + ".size"), at: point(o.at, where + ".at") };
}

function element(v: unknown, where: string): Element {
  const o = obj(v, where);
  const id = str(o.id, where + ".id");
  if (id === "") bad(where + ".id", "must not be empty");
  const kind = str(o.kind, where + ".kind");
  const col = color(o.color, where + ".color");
  const f = (name: string): number => num(o[name], `${where}.${name}`);
  switch (kind) {
    case "box":
      return { id, kind, color: col, width: f("width"), x: f("x"), y: f("y"), w: Math.max(8, f("w")), h: Math.max(8, f("h")) };
    case "line":
      return {
        id, kind, color: col, width: f("width"),
        from_box: strOrNull(o.from_box, where + ".from_box"), to_box: strOrNull(o.to_box, where + ".to_box"),
        start: point(o.start, where + ".start"), c1: point(o.c1, where + ".c1"),
        c2: point(o.c2, where + ".c2"), end: point(o.end, where + ".end"),
        kickback: bool(o.kickback, where + ".kickback"), label: label(o.label, where + ".label"),
        file: strOrNull(o.file, where + ".file"),
      };
    case "text": {
      const text = str(o.text, where + ".text");
      if (text === "") bad(where + ".text", "must not be empty");
      return { id, kind, color: col, x: f("x"), y: f("y"), text, size: f("size") };
    }
    case "stroke": {
      const points = arr(o.points, where + ".points").map((q, i) => point(q, `${where}.points[${i}]`));
      if (points.length < 2) bad(where + ".points", "needs at least 2 points");
      return { id, kind, color: col, width: f("width"), points };
    }
    default:
      return bad(where + ".kind", `unknown kind "${kind}"`);
  }
}

function snapshot(v: unknown, where: string): Snapshot {
  const o = obj(v, where);
  const name = str(o.name, where + ".name");
  if (name.trim() === "") bad(where + ".name", "must not be empty");
  const elements = arr(o.elements, where + ".elements").map((el, i) => element(el, `${where}.elements[${i}]`));
  const ids = new Set<string>();
  for (const el of elements) {
    if (ids.has(el.id)) bad(where, `two elements share the id "${el.id}"`);
    ids.add(el.id);
  }
  // An end that names a box that is not there loads as free.
  const boxes = new Set(elements.filter((el) => el.kind === "box").map((el) => el.id));
  for (const el of elements) {
    if (el.kind !== "line") continue;
    if (el.from_box !== null && !boxes.has(el.from_box)) el.from_box = null;
    if (el.to_box !== null && !boxes.has(el.to_box)) el.to_box = null;
  }
  return { name, file: strOrNull(o.file, where + ".file"), elements };
}

/** migrate[v] turns a version-v file into a version-(v+1) file. Version 1 is the first, so there are none yet. */
const migrate: Record<number, (raw: Raw) => Raw> = {};

export function decode(text: string): Decoded {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "not JSON" };
  }
  try {
    let o = obj(raw, "file");
    if (o.format !== FORMAT) bad("format", `expected "${FORMAT}"`);
    let version = num(o.version, "version");
    if (!Number.isInteger(version) || version < 1) bad("version", "expected a whole number, 1 or more");
    if (version > VERSION) bad("version", `this file is version ${version}; this tool reads up to version ${VERSION}`);
    for (; version < VERSION; version++) o = migrate[version](o);

    const palette = arr(o.palette, "palette").map((c, i) => color(c, `palette[${i}]`));
    if (palette.length === 0) bad("palette", "needs at least one color");
    const snapshots = arr(o.snapshots, "snapshots").map((s, i) => snapshot(s, `snapshots[${i}]`));
    if (snapshots.length === 0) bad("snapshots", "needs at least one snapshot");
    const names = new Set<string>();
    for (const s of snapshots) {
      if (names.has(s.name)) bad("snapshots", `two snapshots share the name "${s.name}"`);
      names.add(s.name);
    }
    // The counters never fall behind what the file already uses.
    let maxId = 0;
    for (const s of snapshots) for (const el of s.elements) {
      const m = /_(\d+)$/.exec(el.id);
      if (m) maxId = Math.max(maxId, Number(m[1]));
    }
    const next_id = Math.max(Math.floor(num(o.next_id, "next_id")), maxId + 1);
    const next_snapshot_index = Math.max(Math.floor(num(o.next_snapshot_index, "next_snapshot_index")), 1);
    return { ok: true, diagram: { palette, snapshots, next_id, next_snapshot_index } };
  } catch (e) {
    if (e instanceof Bad) return { ok: false, error: e.message };
    throw e;
  }
}

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { encode, decode, VERSION } from "../../web/src/format.ts";
import type { Diagram } from "../../web/src/model.ts";

const fixture = (name: string): string => fs.readFileSync(path.join(import.meta.dirname, "fixtures", name), "utf8");
const load = (text: string): Diagram => {
  const d = decode(text);
  assert.ok(d.ok, d.ok ? "" : d.error);
  return d.diagram;
};
const errorOf = (text: string): string => {
  const d = decode(text);
  assert.ok(!d.ok, "should be rejected");
  return d.error;
};

test("the frozen v1 file loads (Principle III)", () => {
  const d = load(fixture("v1.json"));
  assert.equal(d.palette.length, 3);
  assert.equal(d.snapshots.length, 2);
  assert.deepEqual(d.snapshots.map((s) => s.name), ["snapshot_1", "after the split"]);
  assert.equal(d.snapshots[1].file, "docs/plan.md");
  const els = d.snapshots[0].elements;
  assert.deepEqual(els.map((el) => el.kind), ["box", "box", "line", "text", "stroke", "line"]);
  const line = els[2];
  assert.ok(line.kind === "line");
  assert.deepEqual([line.from_box, line.to_box, line.kickback, line.file], ["box_1", "box_2", true, "src/api.ts"]);
  assert.deepEqual(line.label, { text: "calls", size: 21, at: [520, 140] });
  const dangling = els[5];
  assert.ok(dangling.kind === "line");
  assert.equal(dangling.from_box, "box_2");
  assert.equal(dangling.to_box, null, "an end naming a missing box loads as free");
  assert.ok(!("note" in dangling), "unknown fields are ignored");
  assert.equal(d.next_id, 7);
});

test("encode → decode → encode is the same text, and the same diagram", () => {
  const d = load(fixture("v1.json"));
  const text = encode(d);
  assert.deepEqual(load(text), d);
  assert.equal(encode(load(text)), text);
  assert.ok(text.includes(`"version": ${VERSION}`));
});

test("the file reads well: one element per line, from_box / to_box by name", () => {
  const text = encode(load(fixture("v1.json")));
  const lines = text.split("\n");
  const row = lines.find((l) => l.includes('"line_3"'))!;
  assert.match(row, /"from_box": "box_1", "to_box": "box_2"/);
  assert.match(row, /"file": "src\/api.ts"/);
  assert.ok(lines.find((l) => l.includes('"line_6"'))!.includes('"to_box": null'), "a free end says so");
  JSON.parse(text);
});

test("bad files are rejected with a message", () => {
  assert.equal(errorOf("not json {"), "not JSON");
  assert.match(errorOf("[]"), /expected an object/);
  assert.match(errorOf('{"format":"other","version":1}'), /format/);
  assert.match(errorOf('{"format":"diagrammer","version":99,"palette":[],"snapshots":[]}'), /version 99/);
  const good = JSON.parse(fixture("v1.json"));
  const broken = (change: (o: any) => void): string => {
    const o = structuredClone(good);
    change(o);
    return errorOf(JSON.stringify(o));
  };
  assert.match(broken((o) => { delete o.palette; }), /palette/);
  assert.match(broken((o) => { o.snapshots = []; }), /at least one snapshot/);
  assert.match(broken((o) => { o.snapshots[0].elements[0].x = "100"; }), /snapshots\[0\]\.elements\[0\]\.x: expected a number/);
  assert.match(broken((o) => { delete o.snapshots[0].elements[2].end; }), /elements\[2\]\.end/);
  assert.match(broken((o) => { o.snapshots[0].elements[0].kind = "circle"; }), /unknown kind/);
  assert.match(broken((o) => { o.snapshots[1].name = "snapshot_1"; }), /share the name/);
  assert.match(broken((o) => { delete o.next_id; }), /next_id/);
});

test("the id counter never falls behind the ids in the file", () => {
  const o = JSON.parse(fixture("v1.json"));
  o.next_id = 1;
  assert.equal(load(JSON.stringify(o)).next_id, 7);
});

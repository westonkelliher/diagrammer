import { test } from "node:test";
import assert from "node:assert/strict";
import type { Box, Line, Text, Stroke, Element, Color } from "../../web/src/model.ts";
import {
  oklchToSrgb, colorHex, curvePoint, hitLine, hitBox, textBounds, pick, marquee, isStraight, straightHandles, distToSegment,
} from "../../web/src/geometry.ts";

const K: Color = { h: 0, l: 0, c: 0, a: 1 };
const box = (id: string, x: number, y: number, w: number, h: number): Box => ({ id, kind: "box", color: K, width: 6, x, y, w, h });
const line = (id: string, a: [number, number], b: [number, number]): Line => ({
  id, kind: "line", color: K, width: 6, from_box: null, to_box: null, start: a, ...straightHandles(a, b), end: b,
  kickback: false, label: null, file: null,
});
const text = (id: string, x: number, y: number, s: string): Text => ({ id, kind: "text", color: K, x, y, text: s, size: 38 });
const stroke = (id: string, points: [number, number][]): Stroke => ({ id, kind: "stroke", color: K, width: 6, points });

test("oklchToSrgb: black, white, gray and a clipped color", () => {
  assert.deepEqual(oklchToSrgb({ h: 0, l: 0, c: 0, a: 1 }), [0, 0, 0]);
  assert.deepEqual(oklchToSrgb({ h: 0, l: 1, c: 0, a: 1 }), [255, 255, 255]);
  const [r, g, b] = oklchToSrgb({ h: 0, l: 0.6, c: 0, a: 1 });
  assert.ok(r === g && g === b && r > 110 && r < 140);
  // sRGB red is oklch(0.628 0.2577 29.23)
  const red = oklchToSrgb({ h: 29.23, l: 0.628, c: 0.2577, a: 1 });
  assert.ok(red[0] >= 253 && red[1] <= 3 && red[2] <= 3, String(red));
  // far outside sRGB: chroma is reduced, the result is still a valid color of that hue
  const loud = oklchToSrgb({ h: 145, l: 0.7, c: 0.4, a: 1 });
  assert.ok(loud.every((v) => v >= 0 && v <= 255) && loud[1] > loud[0] && loud[1] > loud[2]);
  assert.equal(colorHex({ h: 0, l: 1, c: 0, a: 0.5 }), "#ffffff");
});

test("curve point and line hit test", () => {
  const l = line("line_1", [100, 100], [400, 100]);
  assert.deepEqual(curvePoint(l, 0), [100, 100]);
  assert.deepEqual(curvePoint(l, 1), [400, 100]);
  assert.ok(Math.abs(curvePoint(l, 0.5)[0] - 250) < 0.01);
  assert.ok(isStraight(l));
  assert.ok(hitLine(l, [250, 104]));
  assert.ok(!hitLine(l, [250, 120]));
  const bent: Line = { ...l, c1: [200, 300], c2: [300, 300] };
  assert.ok(!isStraight(bent));
  assert.ok(hitLine(bent, curvePoint(bent, 0.5)));
  assert.ok(!hitLine(bent, [250, 100]), "the straight path is no longer the line");
  assert.equal(distToSegment([5, 5], [0, 0], [10, 0]), 5);
});

test("a box is hit on its border only", () => {
  const b = box("box_1", 100, 100, 300, 200);
  assert.ok(hitBox(b, [100, 150]));
  assert.ok(hitBox(b, [250, 303]));
  assert.ok(!hitBox(b, [250, 200]), "inside is empty");
  assert.ok(!hitBox(b, [80, 150]), "outside");
});

test("text bounds follow the lines of text", () => {
  const one = textBounds(text("text_1", 10, 20, "API"));
  const two = textBounds(text("text_1", 10, 20, "API\nlonger line"));
  assert.equal(one.x, 10);
  assert.equal(one.y, 20);
  assert.ok(one.w > 30 && one.h > 38);
  assert.ok(two.w > one.w && Math.abs(two.h - 2 * one.h) < 0.01);
});

test("pick takes the topmost: text, line, stroke, box; latest first within a kind", () => {
  const els: Element[] = [
    text("text_1", 180, 180, "API"),
    box("box_2", 100, 100, 300, 200),
    line("line_3", [50, 200], [500, 200]),
    stroke("stroke_4", [[150, 150], [300, 250]]),
    box("box_5", 100, 100, 300, 200),
    line("line_6", [50, 200], [500, 200]),
  ];
  assert.equal(pick(els, [200, 200])?.id, "text_1", "text over lines");
  assert.equal(pick(els, [450, 200])?.id, "line_6", "the later line over the earlier");
  assert.equal(pick([els[1], els[2], els[3]], [100, 200])?.id, "line_3", "line over box");
  assert.equal(pick([els[1], els[3], els[4]], [224, 199])?.id, "stroke_4", "stroke where only a stroke is");
  assert.equal(pick([els[1], els[4]], [100, 150])?.id, "box_5", "the later box");
  assert.equal(pick(els, [800, 800]), null);
});

test("marquee: touches select; a box only by its border", () => {
  const els: Element[] = [box("box_1", 100, 100, 400, 300), text("text_2", 200, 200, "API"), line("line_3", [700, 100], [900, 300])];
  assert.deepEqual(marquee(els, { x: 180, y: 180, w: 150, h: 90 }), ["text_2"], "inside the box: the text alone");
  assert.deepEqual(marquee(els, { x: 50, y: 180, w: 280, h: 90 }), ["box_1", "text_2"], "crossing the border: both");
  assert.deepEqual(marquee(els, { x: 120, y: 320, w: 40, h: 40 }), [], "inside the box, touching nothing");
  assert.deepEqual(marquee(els, { x: 0, y: 0, w: 1600, h: 900 }), ["box_1", "text_2", "line_3"], "around everything");
  assert.deepEqual(marquee(els, { x: 780, y: 180, w: 40, h: 40 }), ["line_3"], "across the line");
  assert.deepEqual(marquee(els, { x: 850, y: 100, w: 40, h: 40 }), [], "beside the line");
});

// ---- US3: attaching ----
import { nearestBorderPoint, attachTarget, placeOnBox, rotateScale, dist } from "../../web/src/geometry.ts";

test("nearest border point, from outside and from inside", () => {
  const b = { x: 100, y: 100, w: 300, h: 200 };
  assert.deepEqual(nearestBorderPoint(b, [90, 150]), { pt: [100, 150], dist: 10 });
  assert.deepEqual(nearestBorderPoint(b, [110, 150]), { pt: [100, 150], dist: 10 });
  assert.deepEqual(nearestBorderPoint(b, [250, 290]), { pt: [250, 300], dist: 10 });
  assert.deepEqual(nearestBorderPoint(b, [420, 320]).pt, [400, 300], "past a corner: the corner");
  assert.equal(nearestBorderPoint(b, [250, 200]).dist, 100);
});

test("an end attaches within 24 units of a border, inside or outside, else it is free", () => {
  const els: Element[] = [box("box_1", 100, 100, 300, 200), box("box_2", 700, 100, 300, 200)];
  assert.equal(attachTarget(els, [424, 200])?.box.id, "box_1");
  assert.deepEqual(attachTarget(els, [424, 200])?.pt, [400, 200]);
  assert.equal(attachTarget(els, [380, 200])?.box.id, "box_1", "from inside");
  assert.equal(attachTarget(els, [425, 200]), null, "25 away: free");
  assert.equal(attachTarget(els, [250, 200]), null, "deep inside a box: free");
  assert.equal(attachTarget(els, [690, 150])?.box.id, "box_2");
  assert.equal(attachTarget([text("text_1", 0, 0, "x")], [5, 5]), null, "only boxes take ends");
});

test("an attached end keeps its relative spot when the box moves or is resized", () => {
  const before = { x: 100, y: 100, w: 300, h: 200 };
  assert.deepEqual(placeOnBox(before, { x: 150, y: 180, w: 300, h: 200 }, [400, 150]), [450, 230], "moved");
  assert.deepEqual(placeOnBox(before, { x: 100, y: 100, w: 600, h: 400 }, [400, 150]), [700, 200], "resized: still on the right side, a quarter down");
  assert.deepEqual(placeOnBox(before, { x: 100, y: 100, w: 600, h: 400 }, [250, 300]), [400, 500], "bottom side, halfway");
});

test("rotate and scale about the other end", () => {
  const l = { start: [0, 0] as [number, number], c1: [10, 5] as [number, number], c2: [20, 5] as [number, number], end: [30, 0] as [number, number] };
  const turned = rotateScale(l, "end", [0, 60]); // a quarter turn, twice as long
  assert.deepEqual(turned.start, [0, 0]);
  assert.deepEqual(turned.end, [0, 60]);
  assert.deepEqual(turned.c1, [-10, 20]);
  assert.deepEqual(turned.c2, [-10, 40]);
  const other = rotateScale(l, "start", [-30, 0]); // pivot at the end, twice as long, no turn
  assert.deepEqual(other.end, [30, 0]);
  assert.deepEqual(other.start, [-30, 0]);
  assert.deepEqual(other.c1, [-10, 10]);
  assert.ok(Math.abs(dist(other.c2, other.end) - 2 * dist(l.c2, l.end)) < 0.01);
});

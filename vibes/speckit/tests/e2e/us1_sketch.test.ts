// US1: sketch a diagram. Scenarios 1-12 of the spec, once by keys and once by visible controls.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import type { Browser, Page } from "playwright-core";
import { openPage, shot, state, elements, click, dblclick, drag, key, moveTo, control, pageErrors } from "./helpers.ts";

let browser: Browser;
let page: Page;
before(async () => { ({ browser, page } = await openPage()); });
after(async () => { await browser.close(); });

const kind = async (k: string): Promise<any[]> => (await elements(page)).filter((el) => el.kind === k);
const sel = async (): Promise<string[]> => (await state(page)).selection;

test("1. box tool: a drag makes a selected box in the current color, tool becomes move", async () => {
  await key(page, "b");
  assert.equal((await state(page)).tool, "box");
  await drag(page, [200, 200], [500, 400]);
  const s = await state(page);
  const [box] = await kind("box");
  assert.deepEqual([box.x, box.y, box.w, box.h, box.width], [200, 200, 300, 200, 6]);
  assert.deepEqual(box.color, s.doc.palette[0]);
  assert.deepEqual(s.selection, [box.id]);
  assert.equal(s.tool, "move");
});

test("edge case: a drag under 4 units makes nothing", async () => {
  await key(page, "b");
  await drag(page, [700, 700], [702, 701]);
  assert.equal((await kind("box")).length, 1);
  await key(page, "v");
});

test("2. line tool: straight line, rounded start, open-chevron head, selected, tool move", async () => {
  await key(page, "l");
  await drag(page, [100, 300], [800, 300]);
  const s = await state(page);
  const [line] = await kind("line");
  assert.deepEqual([line.start, line.end], [[100, 300], [800, 300]]);
  assert.ok(Math.abs(line.c1[1] - 300) < 0.01 && Math.abs(line.c2[1] - 300) < 0.01, "straight");
  assert.deepEqual(s.selection, [line.id]);
  assert.equal(s.tool, "move");
  const g = page.locator(`#drawing [data-id="${line.id}"]`);
  assert.equal(await g.locator("circle").count(), 1, "a round start");
  const head = await g.locator("path").last().getAttribute("d");
  assert.match(head!, /^M[\d. -]+L800 300L[\d. -]+$/, "two barbs meeting at the end, not a closed triangle");
  assert.equal(await g.locator("path").last().getAttribute("fill"), "none");
});

test("3. text tool: click, type, confirm → bold size-38 text at that point", async () => {
  await key(page, "t");
  await click(page, [260, 300]);
  await page.keyboard.type("API");
  await key(page, "g"); // single keys are dead while typing: this is a letter, not a grab
  await page.keyboard.press("Backspace");
  await key(page, "RET");
  const s = await state(page);
  const [text] = await kind("text");
  assert.equal(text.text, "API");
  assert.equal(text.size, 38);
  assert.equal(text.x, 260);
  assert.ok(text.y < 300 && text.y + 38 * 1.2 > 300, "the click is inside the first line");
  assert.deepEqual(s.selection, [text.id]);
  assert.equal(s.tool, "move");
  const weight = await page.locator(`#drawing [data-id="${text.id}"] text`).getAttribute("font-weight");
  assert.equal(weight, "700");
});

test("edge case: a text confirmed empty makes nothing", async () => {
  await key(page, "t");
  await click(page, [900, 700]);
  await key(page, "RET");
  assert.equal((await kind("text")).length, 1);
  await key(page, "v");
});

test("4 + 5. click, shift-click, marquee; a marquee inside a box leaves the box out", async () => {
  const [box] = await kind("box");
  const [line] = await kind("line");
  const [text] = await kind("text");
  await click(page, [500, 250]); // the box's right border
  assert.deepEqual(await sel(), [box.id]);
  await click(page, [650, 300], { shift: true }); // the line
  assert.deepEqual(await sel(), [box.id, line.id]);
  await drag(page, [230, 210], [400, 260]); // inside the box, touching nothing
  assert.deepEqual(await sel(), [], "a marquee wholly inside a box selects nothing");
  await drag(page, [230, 320], [400, 240], { via: [[300, 300]] }); // around the text only... and across the line
  assert.deepEqual((await sel()).sort(), [line.id, text.id].sort(), "the box is not touched from inside");
  await drag(page, [250, 310], [300, 340]);
  assert.deepEqual(await sel(), [text.id], "only the third");
  await drag(page, [150, 310], [300, 340]); // crosses the box's left border
  assert.deepEqual((await sel()).sort(), [box.id, text.id].sort());
  await click(page, [1200, 700]);
  assert.deepEqual(await sel(), [], "a click on empty page deselects");
  await key(page, "a");
  assert.equal((await sel()).length, 3);
  await key(page, "M-a");
  assert.deepEqual(await sel(), []);
});

test("6. g grabs: click confirms, Esc puts it back", async () => {
  await click(page, [500, 250]);
  const before = (await kind("box"))[0];
  await key(page, "g");
  assert.equal((await state(page)).grabbing, true);
  await moveTo(page, [600, 300]);
  await click(page, [600, 300]);
  let now = (await kind("box"))[0];
  assert.deepEqual([now.x - before.x, now.y - before.y], [100, 50]);
  assert.equal((await state(page)).grabbing, false);
  await key(page, "g");
  await moveTo(page, [900, 600]);
  await key(page, "ESC");
  now = (await kind("box"))[0];
  assert.deepEqual([now.x, now.y], [before.x + 100, before.y + 50], "Esc leaves it where it was");
  await key(page, "g");
  await moveTo(page, [100, 100]);
  await click(page, [100, 100], { button: "right" });
  now = (await kind("box"))[0];
  assert.deepEqual([now.x, now.y], [before.x + 100, before.y + 50], "right click cancels too");
  await key(page, "g");
  await key(page, "RET");
  assert.equal((await state(page)).grabbing, false, "Enter confirms");
});

test("7. handles resize one axis or both; the opposite side stays put", async () => {
  let b = (await kind("box"))[0]; // 300,250 300x200
  assert.deepEqual(await sel(), [b.id]);
  await drag(page, [b.x + b.w, b.y + b.h / 2], [b.x + b.w + 60, b.y + b.h / 2 + 33]);
  let n = (await kind("box"))[0];
  assert.deepEqual([n.x, n.y, n.w, n.h], [b.x, b.y, b.w + 60, b.h], "east edge: width only");
  b = n;
  await drag(page, [b.x, b.y], [b.x - 40, b.y - 30]);
  n = (await kind("box"))[0];
  assert.deepEqual([n.x, n.y, n.w, n.h], [b.x - 40, b.y - 30, b.w + 40, b.h + 30], "north-west corner: both");
  assert.equal(n.x + n.w, b.x + b.w, "right side stays");
  assert.equal(n.y + n.h, b.y + b.h, "bottom side stays");
  b = n;
  await drag(page, [b.x + b.w, b.y + b.h], [b.x - 500, b.y - 500]);
  n = (await kind("box"))[0];
  assert.deepEqual([n.x, n.y, n.w, n.h], [b.x, b.y, 8, 8], "never under 8 x 8");
  await drag(page, [n.x + 8, n.y + 8], [b.x + b.w, b.y + b.h]);
  n = (await kind("box"))[0];
  assert.deepEqual([n.x, n.y, n.w, n.h], [b.x, b.y, b.w, b.h]);
});

test("8. S-d duplicates: the copies follow the pointer and become the selection", async () => {
  const b = (await kind("box"))[0];
  await moveTo(page, [b.x, b.y + 50]);
  await key(page, "S-d");
  await moveTo(page, [b.x + 40, b.y + 90]);
  await click(page, [b.x + 40, b.y + 90]);
  const boxes = await kind("box");
  assert.equal(boxes.length, 2);
  assert.notEqual(boxes[1].id, b.id);
  assert.deepEqual([boxes[1].x - b.x, boxes[1].y - b.y, boxes[1].w, boxes[1].h], [40, 40, b.w, b.h]);
  assert.deepEqual(await sel(), [boxes[1].id]);
  await key(page, "S-d");
  await moveTo(page, [900, 700]);
  await key(page, "ESC");
  assert.equal((await kind("box")).length, 2, "cancelling a duplicate leaves nothing");
  assert.deepEqual(await sel(), [boxes[1].id]);
});

test("9. x deletes the selection", async () => {
  await key(page, "x");
  assert.equal((await kind("box")).length, 1);
  assert.deepEqual(await sel(), []);
});

test("10. stacking: text over line over box, each with an edge", async () => {
  const order = await page.locator("#drawing svg > g").evaluateAll((gs) => gs.map((g) => g.getAttribute("data-id")!.split("_")[0]));
  assert.deepEqual(order, ["box", "line", "text"]);
  const edge = await page.evaluate(async () => {
    const theme = await (await fetch("/web/diagram-theme.json")).json();
    const { colorHex } = await import("/web/src/geometry.ts" as string);
    return colorHex(theme.edge);
  });
  const strokes = await page.locator("#drawing svg > g").evaluateAll((gs) =>
    gs.map((g) => [...g.querySelectorAll("[stroke]")].map((n) => [n.getAttribute("stroke"), Number(n.getAttribute("stroke-width"))])));
  for (const s of strokes) assert.ok(s.some(([color]) => color === edge), "has an edge in the theme's edge color");
  const box = strokes[0];
  assert.deepEqual(box.map((s) => s[1]), [10, 6], "a 2-unit edge each side of a width-6 box, under its ink");
  await key(page, "a");
  await shot(page, "us1");
  await key(page, "M-a");
});

test("11. choosing a tool clears the selection", async () => {
  await key(page, "a");
  assert.equal((await sel()).length, 3);
  await key(page, "l");
  assert.deepEqual(await sel(), []);
  await key(page, "a");
  await control(page, "tool.move");
  assert.deepEqual(await sel(), []);
  assert.equal(await page.locator('[data-cmd="tool.move"].on').count(), 1, "the active tool is marked");
  assert.equal(await page.locator("#toolbar .on").count(), 1, "exactly one");
});

test("12. the status bar names the keys that apply; ? lists every hotkey in titled sections", async () => {
  let hints = await page.locator("#hints").innerText();
  assert.match(hints, /b\s*box/);
  await key(page, "a");
  hints = await page.locator("#hints").innerText();
  assert.match(hints, /g\s*move/);
  assert.match(hints, /x\s*delete/);
  await key(page, "g");
  hints = await page.locator("#hints").innerText();
  assert.match(hints, /RET[\s\S]*confirm[\s\S]*ESC[\s\S]*cancel/);
  await key(page, "ESC");
  await key(page, "M-a");
  await key(page, "?");
  const titles = await page.locator("dialog[open] .keys h2").allInnerTexts();
  assert.deepEqual(titles.map((t) => t.toLowerCase()), ["file", "tools", "select", "edit", "colors", "snapshots", "line", "view / help"]);
  await shot(page, "us1-keys");
  await key(page, "b"); // a dialog owns the keyboard
  assert.equal((await state(page)).tool, "move");
  await key(page, "ESC");
  assert.equal(await page.locator("dialog[open]").count(), 0);
});

test("double click edits a text in place; emptying it removes it", async () => {
  const [text] = await kind("text");
  await dblclick(page, [text.x + 20, text.y + 20]);
  await page.keyboard.type("Gateway");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("v2");
  await key(page, "RET");
  assert.equal((await kind("text"))[0].text, "Gateway\nv2");
  await key(page, "RET"); // Enter on the selected text edits it
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Backspace");
  await key(page, "ESC");
  assert.equal((await kind("text")).length, 0);
});

test("the same by visible controls only", async () => {
  await page.reload();
  await page.waitForSelector("body[data-ready]");
  await control(page, "tool.box");
  await drag(page, [100, 100], [400, 300]);
  await control(page, "tool.box");
  await drag(page, [700, 100], [1000, 300]);
  await control(page, "tool.line");
  await drag(page, [450, 200], [650, 200]);
  await control(page, "tool.text");
  await click(page, [180, 200]);
  await page.keyboard.type("API");
  await click(page, [1300, 800]); // a click elsewhere confirms
  let els = await elements(page);
  assert.deepEqual(els.map((el) => el.kind), ["box", "box", "line", "text"]);
  assert.equal((await state(page)).tool, "move");
  // move a box with the Grab button
  await click(page, [100, 200]);
  await control(page, "edit.grab");
  await moveTo(page, [800, 500], 1);
  await moveTo(page, [830, 560], 1);
  await click(page, [830, 560]);
  els = await elements(page);
  assert.deepEqual([els[0].x, els[0].y], [130, 160]);
  // resize it by its south handle
  await drag(page, [280, 360], [280, 420]);
  els = await elements(page);
  assert.deepEqual([els[0].w, els[0].h], [300, 260]);
  // duplicate it with the button
  await control(page, "edit.duplicate");
  await moveTo(page, [600, 600], 1);
  await moveTo(page, [650, 700], 1);
  await click(page, [650, 700]);
  els = await elements(page);
  assert.equal(els.filter((el) => el.kind === "box").length, 3);
  // delete the text with the button
  await click(page, [200, 200]);
  assert.deepEqual(await sel(), [els.find((el) => el.kind === "text").id]);
  await control(page, "edit.delete");
  assert.equal((await kind("text")).length, 0);
  // select all / none, theme and key list by their buttons
  await control(page, "select.all");
  assert.equal((await sel()).length, 4);
  await control(page, "select.none");
  assert.deepEqual(await sel(), []);
  const themeBefore = await page.evaluate(() => document.documentElement.dataset.theme);
  await control(page, "view.theme");
  assert.notEqual(await page.evaluate(() => document.documentElement.dataset.theme), themeBefore);
  await key(page, "S-t");
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), themeBefore);
  await control(page, "help.keys");
  assert.equal(await page.locator("dialog[open]").count(), 1);
  await control(page, "ui.escape");
  assert.equal(await page.locator("dialog[open]").count(), 0);
});

test("no page errors", () => {
  assert.deepEqual(pageErrors.get(page), []);
});

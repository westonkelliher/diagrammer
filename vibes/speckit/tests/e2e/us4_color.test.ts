// US4: color, brush and the edit pane. Scenarios 1-6 of the spec.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import type { Browser, Page } from "playwright-core";
import { openPage, shot, state, elements, click, drag, key, control, pageErrors } from "./helpers.ts";
import { colorHex } from "../../web/src/geometry.ts";

let browser: Browser;
let page: Page;
before(async () => { ({ browser, page } = await openPage()); });
after(async () => { await browser.close(); });

const theme = JSON.parse(fs.readFileSync("web/diagram-theme.json", "utf8"));
const sel = async (): Promise<string[]> => (await state(page)).selection;
const palette = async (): Promise<any[]> => (await state(page)).doc.palette;
const hexOf = (rgb: string): string =>
  "#" + rgb.match(/\d+/g)!.slice(0, 3).map((v) => Number(v).toString(16).padStart(2, "0")).join("");
const swatchHex = (i: number): Promise<string> =>
  page.locator(`#swatches [data-swatch="${i}"] .ink`).evaluate((n) => getComputedStyle(n).backgroundColor).then(hexOf);
const fields = (): Promise<string[]> =>
  page.locator("#panebody [data-field]").evaluateAll((ns) => ns.map((n) => n.getAttribute("data-field")!));
async function slide(field: string, value: number): Promise<void> {
  await page.locator(`dialog[open] [data-slider="${field}"]`).evaluate((n: HTMLInputElement, v) => {
    n.value = String(v);
    n.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}

test("1. a new diagram's palette: about ten colors, black and white first, black current", async () => {
  const p = await palette();
  assert.equal(p.length, 10);
  assert.deepEqual(p, theme.default_palette, "it is the theme file's default palette");
  assert.equal(await page.locator("#swatches .swatch").count(), 10);
  assert.equal(await swatchHex(0), "#000000");
  assert.equal(await swatchHex(1), "#ffffff");
  assert.equal(await page.locator('#swatches .swatch.current').getAttribute("data-swatch"), "0");
  assert.deepEqual(await page.locator("#swatches .key").allInnerTexts(), ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"]);
});

test("2. add a color by four sliders: a preview follows them, the new swatch joins the palette", async () => {
  await key(page, "c");
  assert.equal(await page.locator("dialog[open] h1").innerText(), "Add a color");
  assert.equal(await page.locator("dialog[open] [data-slider]").count(), 4);
  const want = { h: 200, l: 0.7, c: 0.12, a: 0.8 };
  for (const [f, v] of Object.entries(want)) await slide(f, v);
  const chip = page.locator("dialog[open] .preview .ink");
  assert.equal(hexOf(await chip.evaluate((n) => getComputedStyle(n).backgroundColor)), colorHex(want), "the preview follows the sliders");
  assert.equal(await chip.evaluate((n) => getComputedStyle(n).opacity), "0.8");
  assert.equal((await palette()).length, 10, "not added until OK");
  await page.locator("dialog[open] .primary").click();
  const p = await palette();
  assert.equal(p.length, 11);
  assert.deepEqual(p[10], want);
  assert.equal((await state(page)).colorIndex, 10, "the new color is the current one");
  assert.equal(await swatchHex(10), colorHex(want));
  await key(page, "C-z");
  assert.equal((await palette()).length, 10, "adding a color is one undo step");
  await key(page, "C-S-z");
  // cancelling adds nothing
  await control(page, "color.add");
  await slide("h", 10);
  await key(page, "ESC");
  assert.equal((await palette()).length, 11);
});

test("3. a swatch click or a number key sets the current color and recolors the selection", async () => {
  await key(page, "1");
  await key(page, "b"); await drag(page, [100, 100], [400, 300]);
  await key(page, "t"); await click(page, [180, 200]); await page.keyboard.type("API"); await key(page, "RET");
  await key(page, "a");
  const p = await palette();
  await page.locator('#swatches [data-swatch="3"]').click();
  let els = await elements(page);
  assert.equal((await state(page)).colorIndex, 3);
  assert.deepEqual(els.map((el) => el.color), [p[3], p[3]], "both selected elements took the swatch's color");
  assert.equal(await page.locator('#swatches .swatch.current').getAttribute("data-swatch"), "3");
  await key(page, "7");
  els = await elements(page);
  assert.equal((await state(page)).colorIndex, 6);
  assert.deepEqual(els.map((el) => el.color), [p[6], p[6]]);
  await key(page, "0");
  assert.equal((await state(page)).colorIndex, 9);
  await key(page, "C-z");
  assert.deepEqual((await elements(page)).map((el) => el.color), [p[6], p[6]], "a recolor is one undo step");
  // with nothing selected a swatch only becomes current
  await key(page, "M-a");
  await key(page, "4");
  assert.deepEqual((await elements(page)).map((el) => el.color), [p[6], p[6]]);
  // the drawing shows it
  const fill = await page.locator('#drawing [data-id="text_2"] text').getAttribute("fill");
  assert.equal(fill, colorHex(p[6]));
});

test("4. the brush: three drags make three strokes in the current color, and the brush stays", async () => {
  await key(page, "p");
  await drag(page, [600, 150], [900, 250], { via: [[700, 250], [800, 120]] });
  await drag(page, [600, 350], [900, 350], { via: [[750, 420]] });
  await drag(page, [250, 50], [250, 380]); // over the box
  const s = await state(page);
  const strokes = s.doc.snapshots[0].elements.filter((el: any) => el.kind === "stroke");
  assert.equal(strokes.length, 3);
  assert.equal(s.tool, "brush");
  for (const st of strokes) {
    assert.deepEqual(st.color, s.doc.palette[3]);
    assert.equal(st.width, 6);
    assert.ok(st.points.length >= 2);
  }
  await click(page, [1300, 700]); // a click is not a stroke
  assert.equal((await elements(page)).filter((el) => el.kind === "stroke").length, 3);
  // strokes draw over boxes and under lines and text
  await key(page, "l"); await drag(page, [150, 350], [550, 60]);
  const order = await page.locator("#drawing svg > g").evaluateAll((gs) => gs.map((g) => (g.getAttribute("data-id") ?? "").split("_")[0]));
  assert.deepEqual(order, ["box", "stroke", "stroke", "stroke", "line", "text"]);
  // a stroke is an element: click selects it, x deletes it
  await click(page, [750, 420]);
  const picked = await sel();
  assert.equal(picked.length, 1);
  assert.ok(picked[0].startsWith("stroke_"));
  await key(page, "C-z"); // (nothing to undo about a selection: this undoes the line)
  await key(page, "C-S-z");
});

test("5. the edit pane offers exactly the shared properties", async () => {
  const els = await elements(page);
  const box = els.find((el) => el.kind === "box"), line = els.find((el) => el.kind === "line"), text = els.find((el) => el.kind === "text");
  await key(page, "v");
  assert.equal(await page.locator("#panebody").innerText(), "", "empty with nothing selected");
  await click(page, [100, 200]); // the box's left border
  assert.deepEqual(await sel(), [box.id]);
  assert.deepEqual(await fields(), ["color", "width"]);
  await click(page, [line.end[0] - 40, line.end[1] + 29], { shift: true });
  assert.deepEqual((await sel()).sort(), [box.id, line.id].sort());
  assert.deepEqual(await fields(), ["color", "width"], "box + line: color and width only");
  await click(page, [text.x + 10, text.y + 20], { shift: true });
  assert.equal((await sel()).length, 3);
  assert.deepEqual(await fields(), ["color"], "with a text: color only");
  await click(page, [text.x + 10, text.y + 20]);
  assert.deepEqual(await fields(), ["color", "text", "size"]);
  await click(page, [line.end[0] - 40, line.end[1] + 29]);
  assert.deepEqual(await fields(), ["color", "width", "kickback", "label", "label size", "file"]);
});

test("6. a change in the edit pane applies to every selected element; differing values show as mixed", async () => {
  const els = await elements(page);
  const box = els.find((el) => el.kind === "box"), line = els.find((el) => el.kind === "line"), text = els.find((el) => el.kind === "text");
  const width = page.locator('#panebody [data-field="width"] input');
  await width.fill("10");
  await width.press("Enter");
  assert.equal((await elements(page)).find((el) => el.id === line.id).width, 10);
  await click(page, [100, 200], { shift: true });
  assert.deepEqual((await sel()).sort(), [box.id, line.id].sort());
  assert.equal(await width.inputValue(), "");
  assert.equal(await width.getAttribute("placeholder"), "mixed");
  await width.fill("14");
  assert.deepEqual((await elements(page)).filter((el) => el.id === box.id || el.id === line.id).map((el) => el.width), [6, 10], "typing only previews");
  assert.equal(await page.locator(`#drawing [data-id="${box.id}"] rect`).last().getAttribute("stroke-width"), "14", "the page shows the preview");
  await width.press("Enter");
  const now = await elements(page);
  assert.deepEqual([now.find((el) => el.id === box.id).width, now.find((el) => el.id === line.id).width], [14, 14]);
  await key(page, "C-z");
  const back = await elements(page);
  assert.deepEqual([back.find((el) => el.id === box.id).width, back.find((el) => el.id === line.id).width], [6, 10], "one undo step for both");
  await key(page, "C-S-z");
  // color in the pane: mixed, then one click recolors both
  await page.locator('#swatches [data-swatch="0"]').click(); // everything selected turns black
  await click(page, [text.x + 10, text.y + 20], { shift: true });
  assert.equal(await page.locator('#panebody [data-field="color"] .mixed').count(), 1, "box and line are black, the text is not");
  await page.locator('#panebody [data-recolor="5"]').click();
  const p = await palette();
  const chosen = await sel();
  const recolored = (await elements(page)).filter((el) => chosen.includes(el.id));
  assert.equal(recolored.length, 3);
  for (const el of recolored) assert.deepEqual(el.color, p[5]);
  assert.equal(await page.locator('#panebody [data-field="color"] .mixed').count(), 0);
  // text and size, for a text
  await click(page, [text.x + 10, text.y + 20]);
  const size = page.locator('#panebody [data-field="size"] input');
  assert.equal(await size.inputValue(), "38");
  await size.fill("60");
  await size.press("Enter");
  const area = page.locator('#panebody [data-field="text"] textarea');
  assert.equal(await area.inputValue(), "API");
  await area.fill("Gateway");
  await area.press("Enter");
  const t = (await elements(page)).find((el) => el.id === text.id);
  assert.deepEqual([t.text, t.size], ["Gateway", 60]);
  await shot(page, "us4");
});

test("edit the current color: the palette follows the sliders, one undo step; elements keep their color", async () => {
  await key(page, "M-a");
  await key(page, "6"); // the color the three elements now have
  const before = await palette();
  const colored = (await elements(page)).filter((el) => el.kind !== "stroke").map((el) => el.color);
  await key(page, "S-c");
  assert.equal(await page.locator("dialog[open] h1").innerText(), "Edit this color");
  await slide("h", 300);
  await slide("l", 0.5);
  const live = { ...before[5], h: 300, l: 0.5 };
  assert.equal(await swatchHex(5), colorHex(live), "the swatch follows the sliders");
  assert.deepEqual((await palette())[5], before[5], "not committed while sliding");
  await page.locator("dialog[open] .primary").click();
  assert.deepEqual((await palette())[5], live);
  assert.deepEqual((await elements(page)).filter((el) => el.kind !== "stroke").map((el) => el.color), colored, "elements keep the color they had");
  await key(page, "C-z");
  assert.deepEqual(await palette(), before, "the whole edit is one undo step");
  // cancelling an edit changes nothing
  await control(page, "color.edit");
  await slide("c", 0.01);
  await key(page, "ESC");
  assert.deepEqual(await palette(), before);
  assert.equal(await swatchHex(5), colorHex(before[5]));
});

test("remove the current color: elements unchanged; the last color cannot be removed", async () => {
  const before = await palette();
  const colors = (await elements(page)).map((el) => el.color);
  await key(page, "M-c");
  let p = await palette();
  assert.equal(p.length, before.length - 1);
  assert.deepEqual(p, before.filter((_, i) => i !== 5));
  assert.deepEqual((await elements(page)).map((el) => el.color), colors, "elements that used it are unchanged");
  for (let i = 0; i < 20; i++) await key(page, "M-c");
  p = await palette();
  assert.equal(p.length, 1, "the last color stays");
  assert.equal(await page.locator('[data-cmd="color.remove"]').isDisabled(), true, "the control shows it cannot be removed");
  assert.equal(await page.locator("#swatches .swatch").count(), 1);
  assert.equal((await state(page)).colorIndex, 0);
  for (let i = 0; i < before.length - 1; i++) await key(page, "C-z");
  assert.deepEqual(await palette(), before);
});

test("no page errors", () => {
  assert.deepEqual(pageErrors.get(page), []);
});

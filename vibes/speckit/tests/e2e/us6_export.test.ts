// US6: export a picture. Scenarios 1-2 of the spec, and that the export does not depend on the UI theme.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { Browser, Page } from "playwright-core";
import { openPage, state, click, drag, key, control, setTheme, pageErrors, FOLDER, SHOTS } from "./helpers.ts";
import { colorHex } from "../../web/src/geometry.ts";

let browser: Browser;
let page: Page;
before(async () => { ({ browser, page } = await openPage()); });
after(async () => { await browser.close(); });

const EXPORTS = path.join(FOLDER, "exports");
const theme = JSON.parse(fs.readFileSync("web/diagram-theme.json", "utf8"));
const exported = async (): Promise<string> => {
  await page.waitForSelector("#toasts .toast.done");
  const text = await page.locator("#toasts .toast.done").last().innerText();
  await page.locator("#toasts .toast").evaluateAll((ts) => ts.forEach((t) => t.remove()));
  return text.replace(/^Exported /, "");
};
/** Pixels of a PNG file, read back in the browser: [r, g, b] at each asked point, and its size. */
async function pixels(file: string, points: Array<[number, number]>): Promise<{ size: [number, number]; hex: string[] }> {
  const b64 = fs.readFileSync(file).toString("base64");
  return page.evaluate(async ([data, pts]) => {
    const img = new Image();
    img.src = "data:image/png;base64," + data;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const hex = (pts as Array<[number, number]>).map(([x, y]) => {
      const d = ctx.getImageData(x, y, 1, 1).data;
      return "#" + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, "0")).join("");
    });
    return { size: [img.naturalWidth, img.naturalHeight] as [number, number], hex };
  }, [b64, points] as const);
}

test("1. SVG and PNG: the whole page, same elements, colors and stacking, no selection marks", async () => {
  await key(page, "b"); await drag(page, [200, 200], [600, 500]);
  await key(page, "b"); await drag(page, [1000, 200], [1400, 500]);
  await key(page, "l"); await drag(page, [610, 350], [990, 350]);
  await key(page, "k");
  await key(page, "RET"); await page.keyboard.type("calls"); await key(page, "RET");
  await key(page, "4");
  await key(page, "t"); await click(page, [330, 350]); await page.keyboard.type("API"); await key(page, "RET");
  await key(page, "7");
  await key(page, "p"); await drag(page, [300, 650], [1300, 700], { via: [[800, 780]] });
  await key(page, "v");
  await key(page, "a");
  assert.equal((await state(page)).selection.length, 5);
  assert.ok((await page.locator("#overlay .sel").count()) >= 5, "selection marks are on the page");

  await key(page, "C-e");
  const svgPath = await exported();
  assert.equal(svgPath, path.join(EXPORTS, "untitled__snapshot_1.svg"));
  const svg = fs.readFileSync(svgPath, "utf8");
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="1600" height="900" viewBox="0 0 1600 900"/);
  assert.match(svg, /@font-face\{font-family:"DM Sans";font-weight:700;src:url\(data:font\/woff2;base64,/, "the font rides along");
  // (the browser writes <rect ...></rect> where the render string has <rect .../>)
  const onPage = (await page.locator("#drawing").innerHTML()).replace(/><\/(rect|path|circle)>/g, "/>");
  assert.equal(svg.replace(/<style>.*?<\/style>/, ""), onPage, "the file is the page's own picture");
  assert.doesNotMatch(svg, /class=/, "no interface marks: nothing in it is styled by the UI");
  assert.equal((svg.match(/data-id=/g) ?? []).length, 5);

  await control(page, "export.png");
  const pngPath = await exported();
  assert.equal(pngPath, path.join(EXPORTS, "untitled__snapshot_1.png"));
  const png = fs.readFileSync(pngPath);
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const p = (await state(page)).doc.palette;
  const seen = await pixels(pngPath, [[800, 100], [200, 350], [800, 350], [800, 450], [1000, 400]]);
  assert.deepEqual(seen.size, [1600, 900]);
  assert.equal(seen.hex[0], colorHex(theme.page), "empty page: the page color");
  assert.equal(seen.hex[1], colorHex(p[0]), "the first box's border");
  assert.equal(seen.hex[2], colorHex(p[3]), "the line, in the color the 4 key gave it");
  assert.equal(seen.hex[3], colorHex(theme.page), "below the line: no selection mark, no handle");
  assert.equal(seen.hex[4], colorHex(p[0]), "the second box's border");
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.copyFileSync(pngPath, path.join(SHOTS, "us6-export.png"));
});

test("the export is the same in the dark and the light theme", async () => {
  const run = async (mode: "dark" | "light"): Promise<[Buffer, Buffer]> => {
    await setTheme(page, mode);
    await key(page, "C-e");
    const svg = fs.readFileSync(await exported());
    await key(page, "C-S-e");
    return [svg, fs.readFileSync(await exported())];
  };
  const [darkSvg, darkPng] = await run("dark");
  const [lightSvg, lightPng] = await run("light");
  assert.ok(darkSvg.equals(lightSvg), "SVG");
  assert.ok(darkPng.equals(lightPng), "PNG");
  await setTheme(page, "dark");
});

test("2. only the shown snapshot is exported; the file name carries the diagram and snapshot names", async () => {
  await key(page, "C-s"); await page.keyboard.type("us6 export"); await key(page, "RET");
  await exportedOrSaved();
  await key(page, "n");
  await key(page, "<f2>"); await page.keyboard.type("after: v2"); await key(page, "RET");
  await key(page, "a"); await key(page, "x");
  await key(page, "b"); await drag(page, [700, 300], [900, 600]);
  await key(page, "C-e");
  const svgPath = await exported();
  assert.equal(svgPath, path.join(EXPORTS, "us6 export__after_ v2.svg"), "characters a file name cannot have become _");
  const svg = fs.readFileSync(svgPath, "utf8");
  assert.equal((svg.match(/data-id=/g) ?? []).length, 1, "only the shown snapshot's one box");
  await key(page, "C-S-e");
  const pngPath = await exported();
  assert.equal(pngPath, path.join(EXPORTS, "us6 export__after_ v2.png"));
  const seen = await pixels(pngPath, [[700, 450], [200, 350]]);
  assert.equal(seen.hex[0], colorHex((await state(page)).doc.palette[6]), "this snapshot's box, in the current color");
  assert.equal(seen.hex[1], colorHex(theme.page), "the first snapshot's box is not in the picture");
  await key(page, "[");
  await key(page, "C-e");
  assert.equal(await exported(), path.join(EXPORTS, "us6 export__snapshot_1.svg"));
});

async function exportedOrSaved(): Promise<void> {
  await page.waitForSelector("#toasts .toast.done");
  await page.locator("#toasts .toast").evaluateAll((ts) => ts.forEach((t) => t.remove()));
}

test("no page errors", () => {
  assert.deepEqual(pageErrors.get(page), []);
});

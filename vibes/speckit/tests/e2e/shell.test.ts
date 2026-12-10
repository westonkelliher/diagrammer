// The shell: five regions, the page whole in view, the page color from diagram-theme.json in both themes.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import type { Browser, Page } from "playwright-core";
import { openPage, shot, setTheme } from "./helpers.ts";
import { colorHex } from "../../web/src/geometry.ts";

let browser: Browser;
let page: Page;
before(async () => { ({ browser, page } = await openPage()); });
after(async () => { await browser.close(); });

const REGIONS = ["#strip", "#palette", "#tools", "#page", "#pane", "#status"];

test("the five regions are there, laid out as the spec says", async () => {
  const box: Record<string, { x: number; y: number; width: number; height: number }> = {};
  for (const sel of REGIONS) {
    const b = await page.locator(sel).boundingBox();
    assert.ok(b && b.width > 20 && b.height > 20, `${sel} is visible`);
    box[sel] = b;
  }
  assert.ok(box["#strip"].y + box["#strip"].height <= box["#page"].y, "strip is above the page");
  assert.ok(box["#palette"].x + box["#palette"].width <= box["#page"].x, "palette is left of the page");
  assert.ok(box["#tools"].y >= box["#palette"].y + box["#palette"].height, "tools are below the palette");
  assert.ok(box["#pane"].x >= box["#page"].x + box["#page"].width, "edit pane is right of the page");
  assert.ok(box["#status"].y >= box["#page"].y + box["#page"].height, "status bar is below the page");
});

test("the page is whole in view and 16:9", async () => {
  for (const size of [{ width: 1680, height: 1000 }, { width: 1200, height: 900 }, { width: 1900, height: 700 }]) {
    await page.setViewportSize(size);
    const b = (await page.locator("#page").boundingBox())!;
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= size.width && b.y + b.height <= size.height, "inside the window");
    assert.ok(Math.abs(b.width / b.height - 16 / 9) < 0.01, "16:9");
    assert.ok(b.width > 400);
  }
  await page.setViewportSize({ width: 1680, height: 1000 });
});

test("the page color is diagram-theme.json's page, in dark and in light", async () => {
  const theme = JSON.parse(fs.readFileSync("web/diagram-theme.json", "utf8"));
  const want = colorHex(theme.page);
  for (const mode of ["light", "dark"] as const) {
    await setTheme(page, mode);
    const fill = await page.locator("#drawing svg > rect").first().getAttribute("fill");
    assert.equal(fill, want);
    const b = (await page.locator("#page").boundingBox())!;
    const png = await page.screenshot({ clip: { x: b.x + b.width / 2, y: b.y + b.height / 2, width: 1, height: 1 } });
    const pixel = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = "data:image/png;base64," + b64;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = c.height = 1;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      return "#" + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, "0")).join("");
    }, png.toString("base64"));
    assert.equal(pixel, want, `the pixel at the page center in ${mode}`);
    await shot(page, mode === "dark" ? "shell" : "shell-light");
  }
});

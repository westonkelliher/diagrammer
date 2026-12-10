// US5: snapshots. Scenarios 1-6 of the spec.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { Browser, Page } from "playwright-core";
import { openPage, shot, state, click, drag, key, control, pageErrors, FOLDER } from "./helpers.ts";

let browser: Browser;
let page: Page;
before(async () => { ({ browser, page } = await openPage()); });
after(async () => { await browser.close(); });

const snaps = async (): Promise<any[]> => (await state(page)).doc.snapshots;
const names = async (): Promise<string[]> => (await snaps()).map((s) => s.name);
const shown = async (): Promise<number> => (await state(page)).shown;
const thumb = (i: number) => page.locator(`#strip .thumb[data-index="${i}"]`);
const lastToast = async (kind: string): Promise<string> => {
  await page.waitForSelector(`#toasts .toast.${kind}`);
  const text = await page.locator(`#toasts .toast.${kind}`).last().innerText();
  await page.locator("#toasts .toast").evaluateAll((ts) => ts.forEach((t) => t.remove()));
  return text;
};

test("the strip shows one thumbnail per snapshot, with its name, the shown one marked", async () => {
  assert.deepEqual(await names(), ["snapshot_1"]);
  assert.equal(await page.locator("#strip .thumb").count(), 1);
  assert.equal(await thumb(0).locator(".name").innerText(), "snapshot_1");
  assert.equal(await page.locator("#strip .thumb.current").count(), 1);
  assert.equal(await thumb(0).locator(".pic svg").count(), 1);
});

test("1. new snapshot copies the SELECTED one to the right end, names it snapshot_<n>, selects it", async () => {
  await key(page, "b"); await drag(page, [100, 100], [400, 300]);               // snapshot 1: one box
  await key(page, "n");                                                          // 2 = copy of 1
  assert.equal(await shown(), 1);
  await key(page, "b"); await drag(page, [600, 100], [900, 300]);               // snapshot 2: two boxes
  await control(page, "snap.new");                                               // 3 = copy of 2
  await key(page, "b"); await drag(page, [1100, 100], [1400, 300]);             // snapshot 3: three boxes
  assert.deepEqual((await snaps()).map((s) => s.elements.length), [1, 2, 3]);
  await thumb(0).click();                                                        // select snapshot 1
  assert.equal(await shown(), 0);
  await key(page, "n");
  const all = await snaps();
  assert.deepEqual(all.map((s) => s.name), ["snapshot_1", "snapshot_2", "snapshot_3", "snapshot_4"]);
  assert.equal(await shown(), 3, "the new one is at the right end and selected");
  assert.deepEqual(all[3].elements, all[0].elements, "it is a copy of snapshot 1, not of the newest");
  assert.equal(await page.locator("#strip .thumb.current").getAttribute("data-index"), "3");
  assert.equal(await page.locator("#drawing svg > g").count(), 1, "the page shows it");
});

test("2. an edit changes the shown snapshot only, and its thumbnail follows", async () => {
  const before = await snaps();
  const thumbsBefore = await page.locator("#strip .thumb .pic").evaluateAll((ps) => ps.map((p) => p.innerHTML));
  await key(page, "l"); await drag(page, [200, 500], [800, 600]);
  await key(page, "t"); await click(page, [900, 700]); await page.keyboard.type("v4"); await key(page, "RET");
  const after = await snaps();
  assert.equal(after[3].elements.length, 3);
  assert.deepEqual(after.slice(0, 3), before.slice(0, 3), "the other three did not change");
  const thumbsAfter = await page.locator("#strip .thumb .pic").evaluateAll((ps) => ps.map((p) => p.innerHTML));
  assert.deepEqual(thumbsAfter.slice(0, 3), thumbsBefore.slice(0, 3));
  assert.notEqual(thumbsAfter[3], thumbsBefore[3]);
  assert.equal(thumbsAfter[3], await page.locator("#drawing").innerHTML(), "the thumbnail is the page's own picture");
  // switching clears the selection; [ and ] step through
  await key(page, "a");
  assert.equal((await state(page)).selection.length, 3);
  await key(page, "[");
  assert.equal(await shown(), 2);
  assert.deepEqual((await state(page)).selection, []);
  await key(page, "]");
  assert.equal(await shown(), 3);
  await key(page, "]");
  assert.equal(await shown(), 3, "no step past the last");
  // undoing a change made in another snapshot shows that snapshot
  await thumb(0).click();
  await key(page, "C-z");
  assert.equal(await shown(), 3);
  assert.equal((await snaps())[3].elements.length, 2);
  await key(page, "C-S-z");
});

test("4. rename: the new name shows under the thumbnail and in the saved file", async () => {
  await thumb(1).click();
  await key(page, "<f2>");
  const input = thumb(1).locator("input.rename");
  assert.equal(await input.inputValue(), "snapshot_2");
  await page.keyboard.type("after the split");
  await key(page, "x"); // single keys are dead in the field
  await page.keyboard.press("Backspace");
  await key(page, "RET");
  assert.deepEqual(await names(), ["snapshot_1", "after the split", "snapshot_3", "snapshot_4"]);
  assert.equal(await thumb(1).locator(".name").innerText(), "after the split");
  // refused: empty, and a name already used
  await key(page, "<f2>");
  await page.keyboard.press("Control+a"); await page.keyboard.press("Backspace"); await key(page, "RET");
  assert.match(await lastToast("danger"), /must not be empty or already used/);
  await thumb(1).locator(".name").dblclick();
  await page.keyboard.type("snapshot_1"); await key(page, "RET");
  assert.match(await lastToast("danger"), /must not be empty or already used/);
  await key(page, "<f2>"); await page.keyboard.type("nope"); await key(page, "ESC");
  assert.deepEqual(await names(), ["snapshot_1", "after the split", "snapshot_3", "snapshot_4"]);
  await key(page, "C-s"); await page.keyboard.type("us5-snaps"); await key(page, "RET");
  await lastToast("done");
  const text = fs.readFileSync(path.join(FOLDER, "us5-snaps.json"), "utf8");
  assert.match(text, /"name": "after the split"/);
  // a new snapshot never reuses a number
  await key(page, "n");
  assert.equal((await names())[4], "snapshot_5");
});

test("6. a snapshot's file: named at its thumbnail; a click on the name or S-o opens it", async () => {
  fs.writeFileSync(path.join(FOLDER, "plan.md"), "# plan\n");
  fs.rmSync(".tmp/opened.log", { force: true });
  assert.equal(await page.locator('[data-cmd="snap.openFile"]').count(), 0, "no file yet");
  await key(page, "S-f");
  assert.equal(await page.locator("dialog[open] h1").innerText(), "File for this snapshot");
  await page.keyboard.type("plan.md");
  await key(page, "RET");
  assert.equal((await snaps())[4].file, "plan.md");
  const chip = thumb(4).locator('[data-cmd="snap.openFile"]');
  assert.equal(await chip.locator(".label").innerText(), "plan.md");
  await chip.click();
  assert.match(await lastToast("done"), /Opened plan\.md/);
  assert.equal(await shown(), 4);
  await key(page, "S-o");
  assert.match(await lastToast("done"), /Opened plan\.md/);
  assert.deepEqual(fs.readFileSync(".tmp/opened.log", "utf8").trim().split("\n"), [path.join(FOLDER, "plan.md"), path.join(FOLDER, "plan.md")]);
  // the name stays at its thumbnail when another snapshot is shown, and still opens the file
  await thumb(0).click();
  await thumb(4).locator("[data-file]").click();
  assert.match(await lastToast("done"), /Opened plan\.md/);
  assert.equal(await shown(), 0, "opening a file does not switch snapshots");
  // a file that is not there
  await thumb(4).click();
  await thumb(4).locator('[data-cmd="snap.setFile"]').click();
  await page.keyboard.type("gone.md"); await key(page, "RET");
  await key(page, "S-o");
  assert.match(await lastToast("danger"), /Could not open gone\.md/);
  await key(page, "C-z");
  await shot(page, "us5");
});

test("5 + delete. any snapshot but the only one left can be deleted", async () => {
  assert.equal(await shown(), 4);
  await key(page, "S-x");
  assert.deepEqual(await names(), ["snapshot_1", "after the split", "snapshot_3", "snapshot_4"]);
  assert.equal(await shown(), 3, "no right neighbor: the left one is shown");
  await thumb(1).click();
  await thumb(1).locator('[data-cmd="snap.delete"]').click();
  assert.deepEqual(await names(), ["snapshot_1", "snapshot_3", "snapshot_4"]);
  assert.equal(await shown(), 1, "the right neighbor is shown");
  await key(page, "C-z");
  assert.deepEqual(await names(), ["snapshot_1", "after the split", "snapshot_3", "snapshot_4"]);
  assert.equal(await shown(), 1);
  await key(page, "C-S-z");
  await key(page, "S-x"); await key(page, "S-x");
  assert.deepEqual(await names(), ["snapshot_1"]);
  const del = page.locator('[data-cmd="snap.delete"]');
  assert.equal(await del.isDisabled(), true, "the control shows it cannot be deleted");
  await key(page, "S-x");
  assert.deepEqual(await names(), ["snapshot_1"], "nothing is deleted");
  assert.equal((await snaps())[0].elements.length, 1);
});

test("3. more thumbnails than fit: the strip scrolls sideways and the selected one is in view", async () => {
  for (let i = 0; i < 16; i++) await key(page, "n");
  assert.equal((await snaps()).length, 17);
  const box = await page.locator("#strip .thumbs").evaluate((n) => ({ scroll: n.scrollWidth, client: n.clientWidth, left: n.scrollLeft }));
  assert.ok(box.scroll > box.client, "the strip overflows");
  assert.ok(box.left > 0, "it scrolled to the new one");
  const inView = async (i: number): Promise<boolean> => {
    const t = (await thumb(i).boundingBox())!;
    const s = (await page.locator("#strip .thumbs").boundingBox())!;
    return t.x >= s.x - 1 && t.x + t.width <= s.x + s.width + 1;
  };
  assert.ok(await inView(16));
  assert.ok(!(await inView(0)));
  const pageBox = (await page.locator("#page").boundingBox())!;
  const stripBox = (await page.locator("#strip").boundingBox())!;
  assert.ok(stripBox.y + stripBox.height <= pageBox.y, "the strip did not grow over the page");
  for (let i = 0; i < 16; i++) await key(page, "[");
  assert.equal(await shown(), 0);
  assert.ok(await inView(0), "stepping back scrolls the selected one into view");
  await shot(page, "us5-many");
});

test("no page errors", () => {
  const errors = pageErrors.get(page)!.filter((e) => !/status of (404|502)/.test(e));
  assert.deepEqual(errors, []);
});

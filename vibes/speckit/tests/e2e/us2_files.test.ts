// US2: keep work and take it back. Scenarios 1-5 of the spec.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { Browser, Page } from "playwright-core";
import { openPage, shot, state, elements, click, dblclick, drag, key, moveTo, control, pageErrors, FOLDER } from "./helpers.ts";
import { decode } from "../../web/src/format.ts";

let browser: Browser;
let page: Page;
before(async () => { ({ browser, page } = await openPage()); });
after(async () => { await browser.close(); });

const doc = async (): Promise<any> => (await state(page)).doc;
const dialogTitle = (): Promise<string> => page.locator("dialog[open] h1").innerText();
const toastText = (): Promise<string> => page.locator("#toasts .toast").last().innerText();

async function sketch(): Promise<void> {
  await key(page, "b");
  await drag(page, [200, 200], [500, 400]);
  await key(page, "l");
  await drag(page, [600, 300], [900, 500]);
  await key(page, "t");
  await click(page, [260, 300]);
  await page.keyboard.type("API");
  await key(page, "RET");
}

test("1. save under a name, open it again: elements, palette and snapshots are the same", async () => {
  assert.equal((await state(page)).unsaved, false);
  await sketch();
  assert.equal((await state(page)).unsaved, true);
  assert.match(await page.locator("#docname").innerText(), /untitled[\s\S]*unsaved/);
  await key(page, "C-s");
  assert.equal(await dialogTitle(), "Save");
  await page.keyboard.type("us2 keep");
  await key(page, "RET");
  await page.waitForSelector("#toasts .toast.done");
  const saved = await doc();
  const s = await state(page);
  assert.equal(s.name, "us2 keep");
  assert.equal(s.unsaved, false);
  assert.doesNotMatch(await page.locator("#docname").innerText(), /unsaved/);
  // the file on disk is the diagram, as readable JSON
  const text = fs.readFileSync(path.join(FOLDER, "us2 keep.json"), "utf8");
  const decoded = decode(text);
  assert.ok(decoded.ok);
  assert.deepEqual(JSON.parse(JSON.stringify(decoded.diagram)), saved);
  // change it, then open the saved one again
  await key(page, "a");
  await key(page, "x");
  assert.equal((await elements(page)).length, 0);
  await control(page, "file.open");
  assert.equal(await dialogTitle(), "Unsaved changes");
  await page.locator("dialog[open] .primary").click();
  assert.equal(await dialogTitle(), "Open a diagram");
  await shot(page, "us2");
  await page.locator('dialog[open] [data-name="us2 keep"]').click();
  await page.waitForFunction(() => (window as any).__dg.dump().doc.snapshots[0].elements.length === 3);
  assert.deepEqual(await doc(), saved);
  assert.equal((await state(page)).unsaved, false);
  // and after a reload of the window
  await page.reload();
  await page.waitForSelector("body[data-ready]");
  assert.deepEqual(await doc(), saved);
  assert.equal((await state(page)).name, "us2 keep");
});

test("2. ten changes of different kinds: ten undos give the start, ten redos the end", async () => {
  const start = await doc();
  const steps: any[] = [];
  const done = async (): Promise<void> => { steps.push(await doc()); };
  await key(page, "b"); await drag(page, [900, 100], [1200, 250]); await done();          // 1 add box
  await key(page, "l"); await drag(page, [1000, 600], [1300, 700]); await done();         // 2 add line
  await key(page, "t"); await click(page, [700, 700]); await page.keyboard.type("DB"); await key(page, "RET"); await done(); // 3 add text
  await drag(page, [710, 700], [760, 760]); await done();                                  // 4 drag-move the text
  await click(page, [900, 150]); await drag(page, [1200, 175], [1300, 175]); await done(); // 5 resize the box
  await moveTo(page, [900, 150]); await key(page, "S-d"); await moveTo(page, [930, 400]); await click(page, [930, 400]); await done(); // 6 duplicate
  await key(page, "g"); await moveTo(page, [950, 440]); await key(page, "RET"); await done(); // 7 grab
  await key(page, "x"); await done();                                                      // 8 delete
  await dblclick(page, [770, 770]); await page.keyboard.type("Database"); await key(page, "RET"); await done(); // 9 edit text
  await click(page, [1150, 650]); await key(page, "x"); await done();                      // 10 delete the line
  assert.equal(steps.length, 10);
  for (let i = 1; i < steps.length; i++) assert.notDeepEqual(steps[i], steps[i - 1], `step ${i + 1} changed the diagram`);
  for (let i = 9; i >= 1; i--) {
    await key(page, "C-z");
    assert.deepEqual(await doc(), steps[i - 1], `undo ${10 - i}`);
  }
  await control(page, "edit.undo");
  assert.deepEqual(await doc(), start, "the state before the first change");
  assert.equal(await page.locator('[data-cmd="edit.undo"]').isDisabled(), true);
  for (let i = 0; i < 9; i++) {
    await key(page, "C-S-z");
    assert.deepEqual(await doc(), steps[i], `redo ${i + 1}`);
  }
  await control(page, "edit.redo");
  assert.deepEqual(await doc(), steps[9]);
  assert.equal(await page.locator('[data-cmd="edit.redo"]').isDisabled(), true);
  // selection and tool changes are not steps
  await key(page, "a"); await key(page, "b"); await key(page, "v");
  await key(page, "C-z");
  assert.deepEqual(await doc(), steps[8]);
  await key(page, "C-S-z");
});

test("3. unsaved changes: new and open ask first and can be cancelled", async () => {
  const mine = await doc();
  assert.equal((await state(page)).unsaved, true);
  await key(page, "M-n");
  assert.equal(await dialogTitle(), "Unsaved changes");
  await key(page, "ESC");
  assert.deepEqual(await doc(), mine, "cancel keeps the diagram");
  await key(page, "C-o");
  assert.equal(await dialogTitle(), "Unsaved changes");
  await control(page, "ui.escape");
  assert.deepEqual(await doc(), mine);
  await control(page, "file.new");
  await page.locator("dialog[open] .primary").click();
  await page.waitForFunction(() => (window as any).__dg.dump().name === null);
  const s = await state(page);
  assert.equal(s.doc.snapshots[0].elements.length, 0);
  assert.equal(s.name, null);
  assert.equal(s.unsaved, false);
  // with nothing unsaved, nobody asks
  await key(page, "M-n");
  assert.equal(await page.locator("dialog[open]").count(), 0);
});

// Headless Chrome closes a page without showing the browser's own "leave?" prompt, so this checks the page's half:
// it cancels `beforeunload` exactly when there are unsaved changes (the browser then asks).
test("3b. closing the window: the page asks the browser to confirm only when there are unsaved changes", async () => {
  const wouldAsk = (): Promise<boolean> => page.evaluate(() => {
    const e = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(e);
    return e.defaultPrevented;
  });
  assert.equal((await state(page)).unsaved, false);
  assert.equal(await wouldAsk(), false);
  await key(page, "b");
  await drag(page, [200, 200], [400, 400]);
  assert.equal((await state(page)).unsaved, true);
  assert.equal(await wouldAsk(), true);
  await key(page, "C-z");
  assert.equal((await state(page)).unsaved, false, "undo back to the saved state is not unsaved");
  assert.equal(await wouldAsk(), false);
});

test("4. a file that is not a valid diagram: a message, and the screen is untouched", async () => {
  fs.writeFileSync(path.join(FOLDER, "broken.json"), '{"format":"diagrammer","version":1,"palette":[]');
  fs.writeFileSync(path.join(FOLDER, "wrong.json"), '{"format":"diagrammer","version":1,"palette":[],"snapshots":[]}');
  await key(page, "b");
  await drag(page, [100, 100], [300, 300]);
  await key(page, "C-s");
  await page.keyboard.type("us2-mine");
  await key(page, "RET");
  await page.waitForSelector("#toasts .toast.done");
  const mine = await doc();
  for (const [name, why] of [["broken", /not a valid diagram \(not JSON\)/], ["wrong", /not a valid diagram \(palette/]] as const) {
    await key(page, "C-o");
    await page.locator(`dialog[open] [data-name="${name}"]`).click();
    await page.waitForSelector("#toasts .toast.danger");
    assert.match(await toastText(), why);
    assert.deepEqual(await doc(), mine);
    assert.equal((await state(page)).name, "us2-mine");
    await page.locator("#toasts .toast.danger").evaluateAll((ts) => ts.forEach((t) => t.remove()));
  }
});

test("saving under a name that exists asks before replacing", async () => {
  await key(page, "C-S-s");
  assert.equal(await dialogTitle(), "Save as");
  await page.keyboard.press("Control+a");
  await page.keyboard.type("us2 keep");
  await key(page, "RET");
  assert.equal(await dialogTitle(), "Replace?");
  await key(page, "ESC");
  assert.equal((await state(page)).name, "us2-mine", "cancel: nothing saved, the name stays");
  const kept = decode(fs.readFileSync(path.join(FOLDER, "us2 keep.json"), "utf8"));
  assert.ok(kept.ok && kept.diagram.snapshots[0].elements.length === 3);
  await control(page, "file.saveAs");
  await page.keyboard.press("Control+a");
  await page.keyboard.type("bad/name");
  await key(page, "RET");
  await page.waitForSelector("#toasts .toast.danger");
  assert.equal((await state(page)).name, "us2-mine");
});

test("5. started on a file: ?open=<name> shows that diagram", async () => {
  const { browser: b2, page: p2 } = await openPage("?open=us2%20keep");
  const s = await state(p2);
  assert.equal(s.name, "us2 keep");
  assert.equal(s.doc.snapshots[0].elements.length, 3);
  assert.equal(s.unsaved, false);
  assert.match(await p2.locator("#docname").innerText(), /us2 keep/);
  await b2.close();
});

test("no page errors", () => {
  assert.deepEqual(pageErrors.get(page), []);
});

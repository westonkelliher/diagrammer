// US3: arrows that mean something. Scenarios 1-10 of the spec.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { Browser, Page } from "playwright-core";
import { openPage, shot, state, elements, click, drag, key, moveTo, control, toClient, pageErrors, FOLDER } from "./helpers.ts";
import type { XY } from "./helpers.ts";

let browser: Browser;
let page: Page;
before(async () => { ({ browser, page } = await openPage()); });
after(async () => { await browser.close(); });

const el = async (id: string): Promise<any> => (await elements(page)).find((e) => e.id === id);
const sel = async (): Promise<string[]> => (await state(page)).selection;
const onBorder = (b: any, p: XY): boolean => {
  const within = p[0] >= b.x - 0.01 && p[0] <= b.x + b.w + 0.01 && p[1] >= b.y - 0.01 && p[1] <= b.y + b.h + 0.01;
  const onSide = [b.x, b.x + b.w].some((x) => Math.abs(p[0] - x) < 0.01) || [b.y, b.y + b.h].some((y) => Math.abs(p[1] - y) < 0.01);
  return within && onSide;
};
const lastToast = async (kind: string): Promise<string> => {
  await page.waitForSelector(`#toasts .toast.${kind}`);
  const text = await page.locator(`#toasts .toast.${kind}`).last().innerText();
  await page.locator("#toasts .toast").evaluateAll((ts) => ts.forEach((t) => t.remove()));
  return text;
};
const A = "box_1", B = "box_2", L1 = "line_3", L2 = "line_4";
/** A point on a line's curve, to click it wherever it has been bent to. */
const onLine = async (id: string, t = 0.6): Promise<XY> => {
  const l = await el(id);
  const u = 1 - t;
  const f = (i: number): number => u * u * u * l.start[i] + 3 * u * u * t * l.c1[i] + 3 * u * t * t * l.c2[i] + t * t * t * l.end[i];
  return [Math.round(f(0)), Math.round(f(1))];
};

test("1. ends dropped within 24 units of a border attach; the target box is outlined during the drag", async () => {
  await key(page, "b"); await drag(page, [100, 200], [400, 400]);
  await key(page, "b"); await drag(page, [800, 200], [1100, 400]);
  await key(page, "l");
  const from = await toClient(page, [410, 300]);
  const to = await toClient(page, [790, 310]);
  await page.mouse.move(from[0], from[1]);
  await page.mouse.down();
  await page.mouse.move((from[0] + to[0]) / 2, from[1], { steps: 3 });
  assert.equal(await page.locator("#overlay [data-attach]").count(), 1, "mid-drag: only the start's box is outlined");
  await page.mouse.move(to[0], to[1], { steps: 3 });
  assert.equal(await page.locator("#overlay [data-attach]").count(), 2, "near B: B is outlined too");
  await page.mouse.up();
  const line = await el(L1);
  assert.deepEqual([line.from_box, line.to_box], [A, B]);
  assert.deepEqual([line.start, line.end], [[400, 300], [800, 310]], "both ends sit on the borders");
  // the head sits on B's border and the line is drawn over the boxes, so its edge cuts into the border
  const order = await page.locator("#drawing svg > g").evaluateAll((gs) => gs.map((g) => g.getAttribute("data-id")));
  assert.deepEqual(order, [A, B, L1]);
});

test("2. an attached end stays on the same spot of the border when its box is moved or resized", async () => {
  await click(page, [1100, 300]); // B's right border
  assert.deepEqual(await sel(), [B]);
  await key(page, "g"); await moveTo(page, [1150, 380]); await click(page, [1150, 380]);
  let line = await el(L1);
  assert.deepEqual(line.end, [850, 390], "moved with B");
  assert.deepEqual(line.start, [400, 300]);
  assert.ok(onBorder(await el(B), line.end));
  await click(page, [100, 300]); // A
  await drag(page, [400, 300], [500, 300]); // A's east handle
  line = await el(L1);
  assert.deepEqual(line.start, [500, 300], "still on A's right side");
  await drag(page, [300, 400], [300, 600]); // A's south handle
  line = await el(L1);
  assert.deepEqual(line.start, [500, 400], "half way down the right side, as before");
  assert.ok(onBorder(await el(A), line.start));
  assert.deepEqual([line.from_box, line.to_box], [A, B], "no end changed its box");
  // the straight line stayed straight
  const cross = (line.c1[0] - line.start[0]) * (line.end[1] - line.start[1]) - (line.c1[1] - line.start[1]) * (line.end[0] - line.start[0]);
  assert.ok(Math.abs(cross) < 50);
});

test("3. an end dropped more than 24 units from every border is free, inside a box or not", async () => {
  await key(page, "l");
  await drag(page, [700, 720], [250, 350]); // ends deep inside A
  const line = await el(L2);
  assert.deepEqual([line.from_box, line.to_box], [null, null]);
  assert.deepEqual(line.end, [250, 350]);
  await click(page, [100, 300]);
  await key(page, "g"); await moveTo(page, [130, 320]); await click(page, [130, 320]);
  assert.deepEqual((await el(L2)).end, [250, 350], "a free end does not follow the box");
  assert.deepEqual((await el(L1)).start, [530, 420], "the attached one does");
  await key(page, "C-z");
});

test("4. a curve handle bends the line, its ends stay; S-s straightens", async () => {
  await click(page, await onLine(L1)); // on line 1
  assert.deepEqual(await sel(), [L1]);
  const before = await el(L1);
  await drag(page, before.c1 as XY, [620, 250]);
  let line = await el(L1);
  assert.deepEqual(line.c1, [620, 250]);
  assert.deepEqual([line.start, line.end, line.c2], [before.start, before.end, before.c2]);
  await key(page, "S-s");
  line = await el(L1);
  assert.deepEqual([line.c1, line.c2], [before.c1, before.c2]);
  await key(page, "C-z"); // keep it curved for the picture
  await control(page, "line.straighten");
  assert.deepEqual((await el(L1)).c1, before.c1);
  await key(page, "C-z");
});

test("5. one selected line: attached handles look different, its boxes are outlined and tagged", async () => {
  assert.deepEqual(await sel(), [L1]);
  assert.equal(await page.locator('#overlay rect[data-handle="start"][data-attached="1"]').count(), 1);
  assert.equal(await page.locator('#overlay rect[data-handle="end"][data-attached="1"]').count(), 1);
  assert.equal(await page.locator("#overlay .target").count(), 2);
  assert.deepEqual(await page.locator("#overlay [data-tag]").allTextContents(), ["from", "to"]);
  await click(page, await onLine(L2));
  assert.deepEqual(await sel(), [L2]);
  assert.equal(await page.locator('#overlay circle[data-handle="start"][data-attached="0"]').count(), 1, "a free end is a circle");
  assert.equal(await page.locator('#overlay circle[data-handle="end"][data-attached="0"]').count(), 1);
  assert.equal(await page.locator("#overlay .target").count(), 0);
  assert.equal(await page.locator("#overlay [data-tag]").count(), 0);
});

test("6. Shift: only the end handles show, a hint says so, and an end drag rotates and scales the whole line", async () => {
  const start = (await el(L2)).c1;
  await drag(page, start as XY, [500, 700]); // bend line 2 first
  const before = await el(L2);
  assert.equal(await page.locator("#overlay .handle").count(), 4);
  assert.match(await page.locator("#hints").innerText(), /S-drag end\s*rotate \+ scale/);
  await page.keyboard.down("Shift");
  assert.equal(await page.locator("#overlay .handle").count(), 2, "curve handles are hidden while Shift is down");
  assert.equal(await page.locator("#overlay .handle.curve").count(), 0);
  await page.keyboard.up("Shift");
  assert.equal(await page.locator("#overlay .handle").count(), 4);
  await drag(page, before.end as XY, [700, 250], { shift: true });
  const after = await el(L2);
  assert.deepEqual(after.start, before.start, "the other end is the pivot");
  assert.deepEqual(after.end, [700, 250]);
  const d = (a: XY, b: XY): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const scale = d(after.end, after.start) / d(before.end, before.start);
  for (const h of ["c1", "c2"]) {
    assert.ok(Math.abs(d(after[h], after.start) / d(before[h], before.start) - scale) < 0.01, `${h} scaled with the line`);
  }
  assert.notDeepEqual(after.c1, before.c1);
});

test("7. kickback toggles a small arrow near the end with a half-chevron head", async () => {
  await click(page, await onLine(L1));
  assert.deepEqual(await sel(), [L1]);
  await key(page, "k");
  assert.equal((await el(L1)).kickback, true);
  const kick = page.locator(`#drawing [data-id="${L1}"] [data-kick="ink"]`);
  assert.equal(await kick.count(), 1);
  // the kickback is one open path: shaft points then one barb; it runs back toward the start
  const d = (await kick.getAttribute("d"))!;
  const pts = d.slice(1).split("L").map((s) => s.split(" ").map(Number));
  assert.equal(pts.length, 10, "9 shaft points and 1 barb");
  assert.ok(pts[0][0] > pts[8][0], "it points back toward the start (the line runs left to right)");
  const line = await el(L1);
  assert.ok(pts[0][0] > (line.start[0] + line.end[0]) / 2, "near the line's end");
  assert.equal(await page.locator('[data-cmd="line.kickback"].on').count(), 1, "the toggle shows it is on");
  await control(page, "line.kickback");
  assert.equal((await el(L1)).kickback, false);
  assert.equal(await kick.count(), 0);
  await key(page, "k");
});

test("8. a label: typed in the pane, dragged alone, joined to the line by a connector", async () => {
  await key(page, "RET");
  assert.equal(await page.evaluate(() => document.activeElement?.closest("[data-cmd]")?.getAttribute("data-cmd")), "line.label");
  await page.keyboard.type("calls");
  await key(page, "RET");
  let line = await el(L1);
  assert.equal(line.label.text, "calls");
  assert.equal(line.label.size, 21);
  const g = page.locator(`#drawing [data-label-of="${L1}"]`);
  assert.equal(await g.locator("text").textContent(), "calls");
  assert.equal(await g.locator("rect").last().getAttribute("fill"), await page.locator(`#drawing [data-id="${L1}"] circle`).getAttribute("fill"), "the box has the line's color");
  const at = line.label.at as XY;
  await drag(page, at, [at[0] + 100, at[1] - 80]);
  const moved = await el(L1);
  assert.ok(Math.abs(moved.label.at[0] - (at[0] + 100)) < 0.01 && Math.abs(moved.label.at[1] - (at[1] - 80)) < 0.01, "moved by the drag");
  assert.deepEqual([moved.start, moved.c1, moved.c2, moved.end], [line.start, line.c1, line.c2, line.end], "only the label moved");
  assert.deepEqual(await sel(), [L1], "a click on a label selects its line");
  const connector = (await g.locator("path").first().getAttribute("d"))!;
  assert.ok(connector.startsWith(`M${moved.label.at[0]} ${moved.label.at[1]}L`), "the connector still starts at the label");
  // the label travels with its line: move line and both boxes together
  await key(page, "a");
  await key(page, "g"); await moveTo(page, [700, 500]); await moveTo(page, [710, 520]); await key(page, "RET");
  line = await el(L1);
  assert.equal(line.label.at[1] - moved.label.at[1], line.start[1] - moved.start[1]);
  assert.notEqual(line.start[1], moved.start[1]);
  await key(page, "C-z");
  await key(page, "M-a");
  // an emptied label disappears
  await click(page, await onLine(L1));
  await key(page, "RET");
  await page.keyboard.press("Control+a"); await page.keyboard.press("Backspace"); await key(page, "RET");
  assert.equal((await el(L1)).label, null);
  assert.equal(await g.count(), 0);
  await key(page, "C-z");
  assert.equal((await el(L1)).label.text, "calls");
});

test("9. a line that points at a file: underlined label; S-click or `o` opens it; failures say so", async () => {
  fs.writeFileSync(path.join(FOLDER, "notes.md"), "# notes\n");
  fs.writeFileSync(path.join(FOLDER, "will-fail.md"), "the stub opener refuses this one\n");
  fs.rmSync(".tmp/opened.log", { force: true });
  assert.deepEqual(await sel(), [L1]);
  assert.equal(await page.locator('[data-cmd="line.openFile"]').isDisabled(), true, "nothing to open yet");
  await key(page, "f");
  assert.equal(await page.evaluate(() => document.activeElement?.closest("[data-cmd]")?.getAttribute("data-cmd")), "line.setFile");
  await page.keyboard.type("notes.md");
  await key(page, "RET");
  let line = await el(L1);
  assert.equal(line.file, "notes.md");
  assert.equal(await page.locator(`#drawing [data-label-of="${L1}"] [data-underline]`).count(), 1);
  await click(page, line.label.at as XY, { shift: true });
  assert.match(await lastToast("done"), /Opened notes\.md/);
  assert.deepEqual(fs.readFileSync(".tmp/opened.log", "utf8").trim().split("\n"), [path.join(FOLDER, "notes.md")]);
  await key(page, "o");
  assert.match(await lastToast("done"), /Opened notes\.md/);
  await control(page, "line.openFile");
  assert.match(await lastToast("done"), /Opened notes\.md/);
  assert.equal(fs.readFileSync(".tmp/opened.log", "utf8").trim().split("\n").length, 3);
  // a missing file
  await key(page, "f"); await page.keyboard.type("nowhere.md"); await key(page, "RET");
  await key(page, "o");
  assert.match(await lastToast("danger"), /Could not open nowhere\.md: no file at/);
  // an editor that does not start
  await key(page, "f"); await page.keyboard.type("will-fail.md"); await key(page, "RET");
  await key(page, "o");
  assert.match(await lastToast("danger"), /Could not open will-fail\.md: the opener failed/);
  assert.equal(await page.locator("#toasts .toast.done").count(), 0, "never says it opened");
  assert.equal(fs.readFileSync(".tmp/opened.log", "utf8").trim().split("\n").length, 3);
  // with no label text, the label shows the file's name
  await key(page, "RET"); await page.keyboard.press("Control+a"); await page.keyboard.press("Backspace"); await key(page, "RET");
  line = await el(L1);
  assert.equal(line.label.text, "");
  assert.equal(await page.locator(`#drawing [data-label-of="${L1}"] text`).textContent(), "will-fail.md");
  await key(page, "C-z");
  await key(page, "f"); await page.keyboard.type("notes.md"); await key(page, "RET");
  await shot(page, "us3");
});

test("edge cases: delete frees ends; a line moved alone keeps its attachments; the duplicate rule", async () => {
  const before = await el(L1);
  // line 1 alone: both ends are attached, so they stay and the rest moves
  assert.deepEqual(await sel(), [L1]);
  await moveTo(page, [600, 500]); await key(page, "g"); await moveTo(page, [600, 560]); await key(page, "RET");
  let line = await el(L1);
  assert.deepEqual([line.start, line.end], [before.start, before.end]);
  assert.deepEqual([line.from_box, line.to_box], [A, B]);
  assert.equal(line.c1[1] - before.c1[1], 60, "the rest of it moved");
  await key(page, "C-z");
  // duplicate B and line 1 together: the copy's end goes to the copy of B, its start stays on A
  await click(page, [1150, 380]); // B's right border
  await click(page, await onLine(L1), { shift: true });
  assert.deepEqual((await sel()).sort(), [B, L1].sort());
  await key(page, "S-d"); await moveTo(page, [600, 500]); await moveTo(page, [640, 640]); await key(page, "RET");
  const copies = await sel();
  const boxCopy = copies.find((id) => id.startsWith("box_"))!;
  const lineCopy = await el(copies.find((id) => id.startsWith("line_"))!);
  assert.deepEqual([lineCopy.from_box, lineCopy.to_box], [A, boxCopy]);
  assert.ok(onBorder(await el(boxCopy), lineCopy.end));
  assert.deepEqual(lineCopy.start, before.start, "the end on A did not move");
  await key(page, "C-z");
  // deleting A frees the start; the line stays where it is
  await click(page, [100, 300]);
  assert.deepEqual(await sel(), [A]);
  await key(page, "x");
  line = await el(L1);
  assert.deepEqual([line.from_box, line.to_box], [null, B]);
  assert.deepEqual([line.start, line.end], [before.start, before.end]);
  await key(page, "C-z");
});

test("10. the saved file names the box each line comes from and goes to, or says the end is free", async () => {
  await key(page, "C-s");
  await page.keyboard.type("us3-arrows");
  await key(page, "RET");
  await page.waitForSelector("#toasts .toast.done");
  const rows = fs.readFileSync(path.join(FOLDER, "us3-arrows.json"), "utf8").split("\n");
  const l1 = rows.find((r) => r.includes(`"id": "${L1}"`))!;
  const l2 = rows.find((r) => r.includes(`"id": "${L2}"`))!;
  assert.match(l1, /"from_box": "box_1", "to_box": "box_2"/);
  assert.match(l1, /"file": "notes\.md"/);
  assert.match(l1, /"kickback": true/);
  assert.match(l2, /"from_box": null, "to_box": null/);
});

test("no page errors", () => {
  // the two failed opens are answered with 404 / 502 on purpose
  const errors = pageErrors.get(page)!.filter((e) => !/status of (404|502)/.test(e));
  assert.deepEqual(errors, []);
});

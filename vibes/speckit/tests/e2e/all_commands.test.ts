// Polish: every command has a key, a visible control showing the key, and a row under `?` (SC-005);
// a 200-element, 30-snapshot diagram still draws, drags and switches within 100 ms (SC-007).
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { Browser, Page } from "playwright-core";
import { openPage, shot, state, click, drag, key, moveTo, toClient, pageErrors, FOLDER } from "./helpers.ts";
import { COMMANDS, SECTIONS, shownKeys, badge } from "../../web/src/keys.ts";
import { encode } from "../../web/src/format.ts";
import type { Diagram, Element, Color } from "../../web/src/model.ts";
import { straightHandles } from "../../web/src/geometry.ts";

let browser: Browser;
let page: Page;
before(async () => { ({ browser, page } = await openPage()); });
after(async () => { await browser.close(); });

/** Every visible control on the page: its command and the key badges it shows. */
async function controls(): Promise<Map<string, string[]>> {
  const found = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[data-cmd]")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
      })
      .map((el) => [el.dataset.cmd!, [...el.querySelectorAll(".key")].map((k) => k.textContent ?? "")] as [string, string[]]));
  const map = new Map<string, string[]>();
  for (const [cmd, keys] of found) map.set(cmd, [...(map.get(cmd) ?? []), ...keys]);
  return map;
}

test("the key table is whole: every command has a section, and a key or a pointer gesture", () => {
  const ids = new Set<string>();
  for (const cmd of COMMANDS) {
    assert.ok(!ids.has(cmd.id), `${cmd.id} is listed once`);
    ids.add(cmd.id);
    assert.ok(SECTIONS.includes(cmd.section));
    assert.ok(shownKeys(cmd).length > 0, `${cmd.id} shows a key or gesture`);
    if (cmd.control !== null) assert.ok(cmd.keys.length > 0, `${cmd.id} has a control, so it has a key`);
  }
  // no two commands that can be live together share a key (RET is split by what is selected)
  const byKey = new Map<string, string[]>();
  for (const cmd of COMMANDS) for (const k of cmd.keys) byKey.set(k, [...(byKey.get(k) ?? []), cmd.id]);
  for (const [k, cmds] of byKey) if (cmds.length > 1) assert.deepEqual([k, cmds], ["RET", ["edit.text", "line.label"]]);
});

test("SC-005: every command has a visible control that shows its key", async () => {
  // a diagram in which every context can be reached: a text, a line with a file, three snapshots, one with a file
  fs.writeFileSync(path.join(FOLDER, "cmd.md"), "x\n");
  await key(page, "b"); await drag(page, [100, 200], [400, 400]);
  await key(page, "b"); await drag(page, [800, 200], [1100, 400]);
  await key(page, "l"); await drag(page, [410, 300], [790, 300]);
  await key(page, "f"); await page.keyboard.type("cmd.md"); await key(page, "RET");
  await key(page, "t"); await click(page, [180, 290]); await page.keyboard.type("API"); await key(page, "RET");
  await key(page, "n"); await key(page, "n"); await key(page, "[");
  await key(page, "S-f"); await page.keyboard.type("cmd.md"); await key(page, "RET");
  assert.equal((await state(page)).shown, 1);
  const handled: string[] = await page.evaluate(() => (window as any).__dg.handled());

  const seen = new Map<string, string[]>();
  const look = async (): Promise<void> => { for (const [cmd, keys] of await controls()) seen.set(cmd, [...(seen.get(cmd) ?? []), ...keys]); };
  await look();                                        // nothing selected
  await click(page, [190, 290]); await look();         // a text
  await click(page, [600, 300]); await look();         // a line
  await shot(page, "all-commands");
  await key(page, "?"); await look();                  // a dialog
  await key(page, "ESC");

  for (const cmd of COMMANDS) {
    if (cmd.control === null) continue; // a pointer gesture: listed under ?, no button
    assert.ok(handled.includes(cmd.id), `${cmd.id} does something`);
    const keys = seen.get(cmd.control);
    assert.ok(keys, `${cmd.id} has a visible control`);
    if (cmd.id === "color.pick") assert.deepEqual(keys.slice(0, 10), ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"]);
    else assert.ok(keys.includes(badge(cmd)), `the control of ${cmd.id} shows ${badge(cmd)} (it shows ${keys.join(" ")})`);
  }
});

test("SC-005: every command and its keys are listed under ?, in the eight titled sections", async () => {
  await key(page, "?");
  const titles = await page.locator("dialog[open] .keys h2").allInnerTexts();
  assert.deepEqual(titles.map((t) => t.toLowerCase()), SECTIONS.map((s) => s.toLowerCase()));
  const rows = await page.locator("dialog[open] [data-key-of]").evaluateAll((ns) =>
    ns.map((n) => ({
      id: n.getAttribute("data-key-of")!,
      section: n.closest("section")!.querySelector("h2")!.textContent!,
      keys: [...n.querySelectorAll(".key")].map((k) => k.textContent!),
    })));
  assert.equal(rows.length, COMMANDS.length);
  for (const cmd of COMMANDS) {
    const row = rows.find((r) => r.id === cmd.id);
    assert.ok(row, `${cmd.id} is listed`);
    assert.equal(row.section, cmd.section);
    assert.deepEqual(row.keys, shownKeys(cmd));
  }
  await shot(page, "keys");
  await key(page, "ESC");
});

test("FR-002: the page does not shift when the edit pane fills or empties; the light theme holds up", async () => {
  await key(page, "M-a");
  const empty = await page.locator("#page").boundingBox();
  assert.equal((await page.locator("#panebody").innerText()).trim(), "");
  await key(page, "a");
  assert.notEqual((await page.locator("#panebody").innerText()).trim(), "");
  assert.deepEqual(await page.locator("#page").boundingBox(), empty);
  await key(page, "S-t");
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "light");
  await shot(page, "light");
  await key(page, "S-t");
  await key(page, "M-a");
});

// ---- SC-007 ----

const K: Color = { h: 0, l: 0, c: 0, a: 1 };
function bigDiagram(snapshots: number, perSnapshot: number): Diagram {
  const elements: Element[] = [];
  let id = 1;
  const cols = 10;
  for (let i = 0; elements.length < perSnapshot; i++) {
    const x = 40 + (i % cols) * 155, y = 30 + Math.floor(i / cols) * 170;
    const box = `box_${id++}`;
    elements.push({ id: box, kind: "box", color: K, width: 6, x, y, w: 110, h: 90 });
    const start: [number, number] = [x + 110, y + 45], end: [number, number] = [x + 150, y + 120];
    elements.push({
      id: `line_${id++}`, kind: "line", color: { h: 257, l: 0.58, c: 0.19, a: 1 }, width: 6, from_box: box, to_box: null,
      start, ...straightHandles(start, end), end, kickback: i % 2 === 0,
      label: i % 3 === 0 ? { text: "calls", size: 21, at: [x + 120, y + 140] } : null, file: null,
    });
    elements.push({ id: `text_${id++}`, kind: "text", color: K, x: x + 12, y: y + 20, text: `S${i}`, size: 38 });
    elements.push({ id: `stroke_${id++}`, kind: "stroke", color: { h: 27, l: 0.6, c: 0.21, a: 1 }, width: 6, points: [[x, y + 100], [x + 30, y + 112], [x + 60, y + 100], [x + 90, y + 112]] });
  }
  elements.length = perSnapshot;
  return {
    palette: [K, { h: 0, l: 1, c: 0, a: 1 }],
    snapshots: Array.from({ length: snapshots }, (_, i) => ({ name: `snapshot_${i + 1}`, file: null, elements })),
    next_id: id,
    next_snapshot_index: snapshots + 1,
  };
}

test("SC-007: 200 elements x 30 snapshots: drawing, dragging and switching answer within 100 ms", async () => {
  const text = encode(bigDiagram(30, 200));
  const t0 = Date.now();
  const error = await page.evaluate((t) => (window as any).__dg.load(t), text);
  assert.equal(error, null);
  const s = await state(page);
  assert.equal(s.doc.snapshots.length, 30);
  assert.equal(s.doc.snapshots[0].elements.length, 200);
  assert.equal(await page.locator("#strip .thumb").count(), 30);
  console.log(`  load + first draw of 30 x 200: ${Date.now() - t0} ms`);

  // Times each pointer move, release and key: from the event to the frame after its work was drawn.
  await page.evaluate(() => {
    const w = window as any;
    w.__perf = [];
    let start = 0;
    const before = (): void => { start = performance.now(); };
    const afterwards = (e: Event): void => {
      const t = start;
      document.getElementById("drawing")!.getBoundingClientRect(); // style and layout count
      const work = performance.now() - t;
      requestAnimationFrame(() => setTimeout(() => w.__perf.push({ type: e.type, work, frame: performance.now() - t })));
    };
    for (const type of ["pointermove", "pointerup", "keydown"]) {
      window.addEventListener(type, before, true);
      window.addEventListener(type, afterwards, false);
    }
  });
  const take = async (): Promise<{ work: number; frame: number; n: number }> => {
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30))));
    const times: Array<{ work: number; frame: number }> = await page.evaluate(() => (window as any).__perf.splice(0));
    assert.ok(times.length > 0);
    return { work: Math.max(...times.map((t) => t.work)), frame: Math.max(...times.map((t) => t.frame)), n: times.length };
  };
  const report = (what: string, t: { work: number; frame: number; n: number }): void => {
    console.log(`  ${what}: slowest of ${t.n} events: ${t.work.toFixed(1)} ms of work, ${t.frame.toFixed(1)} ms to the drawn frame`);
    assert.ok(t.frame < 100, `${what} took ${t.frame.toFixed(1)} ms`);
  };

  // draw: a new box, live while dragging, committed on release
  await key(page, "b");
  await take();
  await drag(page, [1420, 700], [1560, 860], { via: [[1450, 730], [1480, 760], [1510, 800], [1540, 840]] });
  report("drawing a box", await take());
  assert.equal((await state(page)).doc.snapshots[0].elements.length, 201);

  // drag: everything selected, moved together
  await key(page, "a");
  assert.equal((await state(page)).selection.length, 201);
  await take();
  const from = await toClient(page, [40, 75]); // the first box's left border
  await page.mouse.move(from[0], from[1]);
  await page.mouse.down();
  for (let i = 1; i <= 15; i++) await page.mouse.move(from[0] + i * 6, from[1] + i * 4);
  await page.mouse.up();
  report("dragging 201 selected elements", await take());
  assert.equal((await state(page)).doc.snapshots[0].elements[0].x > 40, true, "they moved");
  await key(page, "M-a");

  // switch snapshots: one key, then the frame it draws, as a person pressing a key sees it
  // (twelve presses inside a few milliseconds would only measure the queue behind them)
  const frame = (): Promise<void> => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 20))));
  await take();
  for (let i = 0; i < 12; i++) { await key(page, "]"); await frame(); }
  report("switching snapshots", await take());
  assert.equal((await state(page)).shown, 12);
  for (let i = 0; i < 5; i++) await page.locator(`#strip .thumb[data-index="${i * 6}"]`).click();
  assert.equal((await state(page)).shown, 24);

  // grab, the keyboard way
  await key(page, "a");
  await moveTo(page, [800, 450]);
  await key(page, "g");
  await take();
  for (let i = 1; i <= 10; i++) await moveTo(page, [800 + i * 5, 450 + i * 3], 1);
  report("grabbing 200 elements", await take());
  await key(page, "ESC");
  await shot(page, "big");
});

test("no page errors", () => {
  assert.deepEqual(pageErrors.get(page), []);
});

// Headless Chrome against the running page. Everything written lands under .tmp/.
import { chromium } from "playwright-core";
import type { Browser, Page } from "playwright-core";
import path from "node:path";
import fs from "node:fs";

export const URL_BASE = process.env.DIAGRAMMER_URL ?? "http://127.0.0.1:3141";
export const FOLDER = process.env.DIAGRAMMER_FOLDER ?? path.resolve(".tmp/diagrams");
export const SHOTS = path.resolve(".tmp/shots");
export type XY = [number, number];

export async function openPage(query = "", size = { width: 1680, height: 1000 }): Promise<{ browser: Browser; page: Page }> {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: size });
  const errors: string[] = [];
  pageErrors.set(page, errors);
  page.on("pageerror", (e) => { errors.push(String(e)); console.error("PAGE ERROR", e); });
  page.on("console", (m) => { if (m.type() === "error") { errors.push(m.text()); console.error("CONSOLE", m.text()); } });
  await page.goto(URL_BASE + "/" + query);
  await page.waitForSelector("body[data-ready]");
  return { browser, page };
}

/** Page units → client pixels. */
export async function toClient(page: Page, p: XY): Promise<XY> {
  const box = (await page.locator("#overlay").boundingBox())!;
  return [box.x + (p[0] / 1600) * box.width, box.y + (p[1] / 900) * box.height];
}

type Mods = { shift?: boolean; button?: "left" | "right" };

export async function moveTo(page: Page, p: XY, steps = 3): Promise<void> {
  const [x, y] = await toClient(page, p);
  await page.mouse.move(x, y, { steps });
}

/** Clicks the visible control of a command. */
export async function control(page: Page, cmd: string): Promise<void> {
  await page.locator(`[data-cmd="${cmd}"]:visible`).first().click();
}

/** Page errors seen so far; a test asserts this stays empty. */
export const pageErrors = new WeakMap<Page, string[]>();

export async function click(page: Page, p: XY, mods: Mods = {}): Promise<void> {
  const [x, y] = await toClient(page, p);
  if (mods.shift) await page.keyboard.down("Shift");
  await page.mouse.move(x, y);
  await page.mouse.click(x, y, { button: mods.button ?? "left" });
  if (mods.shift) await page.keyboard.up("Shift");
}

export async function dblclick(page: Page, p: XY): Promise<void> {
  const [x, y] = await toClient(page, p);
  await page.mouse.dblclick(x, y);
}

/** Press at a, move through the given points, release at the last one. */
export async function drag(page: Page, a: XY, b: XY, mods: Mods & { via?: XY[] } = {}): Promise<void> {
  const [ax, ay] = await toClient(page, a);
  if (mods.shift) await page.keyboard.down("Shift");
  await page.mouse.move(ax, ay);
  await page.mouse.down();
  for (const p of [...(mods.via ?? []), b]) {
    const [x, y] = await toClient(page, p);
    await page.mouse.move(x, y, { steps: 4 });
  }
  await page.mouse.up();
  if (mods.shift) await page.keyboard.up("Shift");
}

const NAMED: Record<string, string> = { RET: "Enter", ESC: "Escape", DEL: "Delete", "<f2>": "F2" };

/** Press a key written emacs-style: "g", "S-d", "C-S-z", "M-a", "RET", "<f2>", "?". */
export async function key(page: Page, combo: string): Promise<void> {
  const parts: string[] = [];
  let rest = combo;
  for (;;) {
    if (rest.length > 2 && rest.startsWith("C-")) { parts.push("Control"); rest = rest.slice(2); }
    else if (rest.length > 2 && rest.startsWith("S-")) { parts.push("Shift"); rest = rest.slice(2); }
    else if (rest.length > 2 && rest.startsWith("M-")) { parts.push("Alt"); rest = rest.slice(2); }
    else break;
  }
  parts.push(NAMED[rest] ?? rest);
  await page.keyboard.press(parts.join("+"));
}

/** A JSON copy of the page's state (see window.__dg in main.ts). */
export async function state(page: Page): Promise<any> {
  return page.evaluate(() => (window as any).__dg.dump());
}

export async function elements(page: Page): Promise<any[]> {
  const s = await state(page);
  return s.doc.snapshots[s.shown].elements;
}

export async function shot(page: Page, name: string): Promise<string> {
  fs.mkdirSync(SHOTS, { recursive: true });
  const file = path.join(SHOTS, name + ".png");
  await page.screenshot({ path: file });
  return file;
}

export async function setTheme(page: Page, theme: "dark" | "light"): Promise<void> {
  await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
}

/** The computed background of a selector, as "rgb(r, g, b)". */
export async function cssOf(page: Page, selector: string, prop: string): Promise<string> {
  return page.evaluate(([s, p]) => getComputedStyle(document.querySelector(s)!).getPropertyValue(p), [selector, prop]);
}

// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. What e2e.mjs and shots.mjs share: headless chrome through playwright-core (the
// installed google-chrome, never a visible window), real mouse and key events on the real page, and the backend's
// state read from the server. Coordinates are the diagram's (the 1600 x 900 page), turned into screen pixels here.
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"

const APP = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const { chromium } = createRequire(path.join(APP, "package.json"))("playwright-core")

export async function open_browser(width, height) {
    const browser = await chromium.launch({ channel: "chrome", headless: true })
    const context = await browser.newContext({ viewport: { width, height } })
    return { browser, context }
}

// a page on <url>, with every page error and console error collected in <errors>
export async function open_page(context, url, errors) {
    const page = await context.newPage()
    page.on("pageerror", e => errors.push(`pageerror: ${e.message}`))
    page.on("console", m => { if (m.type() === "error") errors.push(`console: ${m.text()}`) })
    await page.goto(url)
    await idle(page)
    await page.evaluate(() => document.fonts.ready)
    return page
}

// every event the page has sent is answered and drawn
export async function idle(page) {
    await page.waitForFunction(() => globalThis.__diagrammer && globalThis.__diagrammer.vsj() !== null && globalThis.__diagrammer.idle(), null, { timeout: 10000 })
    await page.waitForTimeout(25)
    await page.waitForFunction(() => globalThis.__diagrammer.idle(), null, { timeout: 10000 })
}

// the screen position of the diagram's point x, y
export async function screen_of(page, x, y) {
    return await page.evaluate(([px, py]) => {
        const m = document.getElementById("canvas").getScreenCTM()
        return { x: m.e + px * m.a, y: m.f + py * m.d }
    }, [x, y])
}

export async function move_to(page, x, y) {
    const s = await screen_of(page, x, y)
    await page.mouse.move(s.x, s.y)
}

// press at the first point, go through the others, and stay down (the gesture is in progress)
export async function press_and_drag(page, points) {
    await move_to(page, points[0][0], points[0][1])
    await page.mouse.down()
    for (let i = 1; i < points.length; i++) {
        const s = await screen_of(page, points[i][0], points[i][1])
        await page.mouse.move(s.x, s.y, { steps: 4 })
    }
}

export async function drag(page, points) {
    await press_and_drag(page, points)
    await page.mouse.up()
    await idle(page)
}

export async function click_at(page, x, y, modifiers = []) {
    for (const m of modifiers) await page.keyboard.down(m)
    await move_to(page, x, y)
    await page.mouse.down()
    await page.mouse.up()
    for (const m of modifiers) await page.keyboard.up(m)
    await idle(page)
}

export async function key(page, name) {
    await page.keyboard.press(name)
    await idle(page)
}

// the backend's state, asked of the server itself (not of the page): its full vsj. page_load changes nothing
export async function backend(url) {
    const res = await fetch(`${url}/events/page_load`, { method: "POST" })
    const body = await res.json()
    if (body.err !== undefined) throw new Error(`page_load: ${body.err}`)
    return body.ok
}

// the elements of the canvas, in order
export function elements_of(vsj) {
    return vsj.canvas.order.map(id => vsj.canvas.elements[id])
}

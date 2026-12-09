// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. Screenshots of diagrammer v2 at 1600 x 1000, headless, in the dark and the light
// theme: the empty app, a drawn diagram with a selection, a gesture in progress (a box mid-drag while it is
// moved), the keybind list, the open dialog, an opened v1 file. +5: the edit pane (a line with kickback and its label
// dragged away, a box, a box and a line), the color dialog's four sliders, the rename dialog. `run.sh --shots` runs it on a server of its own.
// usage: node shots.mjs <url> <diagrams dir> <shots dir>
import path from "node:path"
import { open_browser, open_page, idle, drag, press_and_drag, click_at, key } from "./lib.mjs"

const [url, , out] = process.argv.slice(2)
const { browser, context } = await open_browser(1600, 1000)
const errors = []
const page = await open_page(context, url, errors)

// one shot in each theme: M-t is the page's own key for it
async function shot(name) {
    await page.waitForTimeout(150)
    await page.screenshot({ path: path.join(out, `${name}_dark.png`) })
    await page.evaluate(() => { document.documentElement.dataset.theme = "light" })
    await page.waitForTimeout(100)
    await page.screenshot({ path: path.join(out, `${name}_light.png`) })
    await page.evaluate(() => { document.documentElement.dataset.theme = "dark" })
    console.log(`shot ${name}_dark.png ${name}_light.png`)
}

async function text_at(x, y, text) {
    await key(page, "t")
    await click_at(page, x, y)
    await page.keyboard.type(text)
    await key(page, "Enter")
}
async function box(x, y, w, h) {
    await key(page, "r")
    await drag(page, [[x, y], [x + w / 2, y + h / 2], [x + w, y + h]])
}
async function line(x0, y0, x1, y1) {
    await key(page, "l")
    await drag(page, [[x0, y0], [(x0 + x1) / 2, (y0 + y1) / 2], [x1, y1]])
}

await shot("1_empty")

// a small diagram: three boxes with names, arrows between them, a brush mark
await box(150, 200, 320, 180)
await box(650, 200, 320, 180)
await box(1150, 200, 320, 180)
await box(650, 560, 320, 180)
await line(470, 290, 650, 290)
await line(970, 290, 1150, 290)
await line(810, 380, 810, 560)
await text_at(235, 290, "page")
await text_at(730, 290, "server")
await text_at(1215, 290, "backend")
await text_at(730, 650, "files")
await key(page, "p")
await drag(page, [[1180, 600], [1230, 560], [1280, 640], [1330, 580], [1380, 650], [1430, 600]])
await key(page, "v")
// bend the last arrow by its control point, so the handles have something to show
await click_at(page, 810, 470)
await drag(page, [[810, 440], [850, 440], [880, 440]])
await key(page, "Shift+N")
await key(page, ",")
// a selection of two: the server box (by its top edge) and its arrow down
await click_at(page, 760, 200)
await click_at(page, 845, 470, ["Shift"])
await shot("2_drawn_two_selected")
await click_at(page, 1000, 850)
await click_at(page, 845, 470)
await shot("3_drawn_line_selected_handles")

// +5: the edit pane of one line (above); k turns its kickback on; its label, dragged away from the line
await key(page, "k")
await key(page, "Tab")
await page.locator("#dialog-input").fill("calls")
await key(page, "Enter")
{
    const at = await page.locator("#diagram g.el.lbl rect").first().boundingBox()
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2)
    await page.mouse.down()
    await page.mouse.move(at.x + at.width / 2 + 110, at.y + at.height / 2 + 10, { steps: 6 })
    await page.mouse.up()
    await idle(page)
}
await shot("3b_pane_line_kickback_label_moved")
// the pane of one box, and of a box and a line (mixed: only what both have)
await click_at(page, 760, 200)
await shot("3c_pane_box")
await click_at(page, 845, 470, ["Shift"])
await shot("3d_pane_mixed")
// the color dialog's four sliders, and the rename dialog (F2)
await key(page, "Shift+C")
await page.locator("#dialog-input").fill("#2f7cf6")
await idle(page)
await shot("3e_color_sliders")
await key(page, "Escape")
await key(page, "F2")
await shot("3f_rename_snapshot")
await page.locator("#dialog-input").fill("overview")
await key(page, "Enter")
await click_at(page, 1000, 850)

// a gesture in progress: the selected box mid-drag (the backend has not heard of it)
await click_at(page, 760, 200)
await press_and_drag(page, [[760, 200], [700, 300], [670, 380]])
await shot("4_gesture_move_mid_drag")
await page.mouse.up()
await idle(page)
await key(page, "Control+z")
// and a box being drawn
await key(page, "r")
await press_and_drag(page, [[1100, 480], [1250, 600], [1480, 760]])
await shot("5_gesture_box_being_drawn")
await page.mouse.up()
await idle(page)
await key(page, "Control+z")
await key(page, "Escape")

// text being typed
await key(page, "t")
await click_at(page, 180, 620)
await page.keyboard.type("typing this")
await shot("6_gesture_typing")
await key(page, "Enter")
await key(page, "v")

await key(page, "?")
await shot("7_keybinds")
// one line selected: the line section too (09-Dec, the keybind list in titled sections)
await click_at(page, 560, 290)
await shot("7b_keybinds_line_selected")
await key(page, "?")
await key(page, "Escape")

// save it, so the open dialog has two files
await key(page, "Control+Shift+s")
await page.locator("#dialog-input").fill("shots_drawing")
await shot("8_save_as_dialog")
await key(page, "Enter")
await page.waitForTimeout(3200)   // the toast leaves
await key(page, "Control+o")
await shot("9_open_dialog")
await page.keyboard.type("egst")
await key(page, "Enter")
await shot("10_v1_file_opened")
await key(page, "a")
await shot("11_v1_file_all_selected")

if (errors.length > 0) console.log(`ERRORS\n${errors.join("\n")}`)
await browser.close()
process.exit(errors.length === 0 ? 0 : 1)

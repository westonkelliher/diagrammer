// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. diagrammer v2 end to end: the real page in headless chrome, driven with real mouse
// and key events; after each step the DOM and the backend's state (asked of the server) are checked.
// The last part is +2: lines know their boxes (an arrow follows a box that is dragged, grabbed or resized).
// run.sh starts the server on a scratch diagrams directory and stops it. Prints PASS/FAIL per check; exits 1 on a failure.
// usage: node e2e.mjs <url> <diagrams dir>      the dir holds egstagram.json, a copy of a v1 file
import fs from "node:fs"
import path from "node:path"
import crypto from "node:crypto"
import { open_browser, open_page, idle, drag, press_and_drag, click_at, key, move_to, backend, elements_of } from "./lib.mjs"

const [url, dir] = process.argv.slice(2)

let n = 0
let failed = 0
function check(name, ok, detail = "") {
    n++
    if (ok) {
        console.log(`PASS ${name}`)
    } else {
        failed++
        console.log(`FAIL ${name}${detail === "" ? "" : `\n  ${detail}`}`)
    }
}
function same(name, want, got) {
    check(name, JSON.stringify(want) === JSON.stringify(got), `expected ${JSON.stringify(want)}\n  got      ${JSON.stringify(got)}`)
}
// numbers that came through the mouse: within half a pixel of the diagram
function near(name, want, got) {
    let ok = Array.isArray(got) && got.length === want.length
    if (ok) {
        for (let i = 0; i < want.length; i++) {
            if (typeof got[i] !== "number" || Math.abs(got[i] - want[i]) > 0.5) ok = false
        }
    }
    check(name, ok, `expected about ${JSON.stringify(want)}\n  got ${JSON.stringify(got)}`)
}

const { browser, context } = await open_browser(1600, 1000)
const errors = []
const page = await open_page(context, url, errors)

const count = (selector) => page.locator(selector).count()
const text_of = (selector) => page.locator(selector).first().textContent()
const state = () => backend(url)
const gui = () => page.evaluate(() => globalThis.__diagrammer.gui())
const tool_on = () => page.locator(".tool.on").getAttribute("data-cmd")
const file_hash = (name) => crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, name))).digest("hex")
const v1_hash = file_hash("egstagram.json")

// ---- the empty app
{
    const s = await state()
    same("start: no elements, one snapshot, move tool, black in hand", [[], 1, "move", "#000000"],
        [s.canvas.order, s.snapshots.order.length, s.tools.tool, s.palette.current])
    same("start: the header says untitled, not dirty", ["untitled", "dot"], [await text_of("#file-name"), await page.locator("#dirty").getAttribute("class")])
    same("start: one thumbnail, two swatches, five tools", [1, 2, 5], [await count(".snap"), await count(".swatch"), await count(".tool")])
    same("start: the move tool is on, in the canvas context", ["tool-move", "canvas"], [await tool_on(), await text_of("#status-context")])
    same("start: DM Sans is loaded in both weights", true, await page.evaluate(() => document.fonts.check("400 20px 'DM Sans'") && document.fonts.check("700 20px 'DM Sans'")))
    same("start: key caps are on the controls", ["r", "C-s", "1"],
        [await text_of(`[data-cmd="tool-box"] .badge`), await text_of(`[data-cmd="save"] .badge`), await text_of(`[data-color="0"] .badge`)])
    same("start: undo and redo are off", [1, 1], [await count("#undo.off"), await count("#redo.off")])
}

// ---- a box: one event, on release
await key(page, "r")
same("r: the box tool, in the backend and on the page", ["box", "tool-box"], [(await state()).tools.tool, await tool_on()])
await press_and_drag(page, [[200, 200], [350, 300], [500, 400]])
{
    const s = await state()
    const g = await gui()
    same("box, mid drag: the backend has nothing yet", [], s.canvas.order)
    same("box, mid drag: the drag is guiState and the box is on the canvas", ["box", true, 1], [g.drag.kind, g.drag.moved, await count("#diagram g.el")])
}
await page.mouse.up()
await idle(page)
{
    const s = await state()
    const box = elements_of(s)[0]
    same("box: one box, selected, the move tool in hand", [1, "box", [1], "move"], [s.canvas.order.length, box.type, s.canvas.selected, s.tools.tool])
    near("box: its rect is the drag", [200, 200, 300, 200], [box.x, box.y, box.w, box.h])
    same("box: defaults (width 6, radius 6, no fill, black)", [6, 6, "none", "#000000"], [box.width, box.radius, box.fill, box.color])
    same("box: drawn, with a selection box and four handles", [1, 1, 4], [await count(`#diagram g.el[data-id="1"]`), await count("#overlay .sel-box"), await count("#overlay rect.handle")])
    same("box: the gesture is gone from guiState", null, (await gui()).drag)
    same("box: the file is dirty and undo says what", ["dot dirty", "undo: add box"], [await page.locator("#dirty").getAttribute("class"), await page.locator("#undo").getAttribute("title")])
    same("box: the thumbnail shows it", true, (await page.locator(".snap svg").first().innerHTML()).includes("<rect"))
}

// a press without a drag adds nothing
await key(page, "r")
await click_at(page, 700, 700)
same("box tool, a press without a drag: nothing is added", 1, (await state()).canvas.order.length)
await key(page, "Escape")
same("ESC: back to the move tool", "move", (await state()).tools.tool)

// ---- a line
await key(page, "l")
await drag(page, [[600, 200], [750, 300], [900, 400]])
{
    const s = await state()
    const line = elements_of(s)[1]
    same("line: added, selected, the move tool in hand", ["line", [2], "move"], [line.type, s.canvas.selected, s.tools.tool])
    near("line: from the press to the release", [600, 200, 900, 400], [line.p0.x, line.p0.y, line.p3.x, line.p3.y])
    near("line: straight (control points at the thirds)", [700, 266.7, 800, 333.3], [line.c1.x, line.c1.y, line.c2.x, line.c2.y])
    same("line: four handles (two ends, two control points)", [4, 2], [await count("#overlay circle.handle"), await count("#overlay circle.handle.ctrl")])
}

// ---- a text: typed in the editor over the canvas, one event when the typing ends
await key(page, "t")
await click_at(page, 300, 600)
same("text tool, a click: the editor is open, the context is text-edit, the backend has no text yet",
    [true, "text-edit", 2], [await page.locator("#text-editor").isVisible(), await text_of("#status-context"), (await state()).canvas.order.length])
await page.keyboard.type("hello")
same("typing: the text is guiState only", ["hello", 2], [(await gui()).typing.text, (await state()).canvas.order.length])
await key(page, "Enter")
{
    const s = await state()
    const text = elements_of(s)[2]
    same("text: added and selected, the text tool still in hand", ["text", "hello", [3], "text"], [text.type, text.text, s.canvas.selected, s.tools.tool])
    near("text: its top left is where the click put the first line", [300, 600 - 38 * 0.6], [text.x, text.y])
    same("text: bold at size 38", [38, true], [text.size, text.bold])
    same("text: the editor is closed and the text is drawn", [false, 1, "canvas"], [await page.locator("#text-editor").isVisible(), await count(`#diagram g.el[data-id="3"] text`), await text_of("#status-context")])
}
// an editor left empty adds nothing
await click_at(page, 1200, 200)
await key(page, "Enter")
same("text tool, nothing typed: nothing is added", 3, (await state()).canvas.order.length)

// ---- a brush stroke
await key(page, "p")
await drag(page, [[1100, 600], [1150, 650], [1200, 620], [1250, 680], [1300, 700]])
{
    const s = await state()
    const brush = elements_of(s)[3]
    same("brush: a stroke, nothing selected, the brush still in hand", ["brush", [], "brush"], [brush.type, s.canvas.selected, s.tools.tool])
    near("brush: from the press to the release", [1100, 600, 1300, 700], [brush.points[0][0], brush.points[0][1], brush.points.at(-1)[0], brush.points.at(-1)[1]])
    same("brush: drawn, four elements on the canvas", 4, await count("#diagram g.el"))
}
await key(page, "v")

// ---- selecting: click, shift click, marquee
await click_at(page, 200, 300)   // the box's left edge
same("click on the box: it alone is selected", [[1], "1 selected"], [(await state()).canvas.selected, await text_of("#status-selected")])
await click_at(page, 750, 300, ["Shift"])   // the line's middle
same("shift click on the line: both", [1, 2], (await state()).canvas.selected)
same("two selected: two selection boxes, no handles", [2, 0], [await count("#overlay .sel-box"), await count("#overlay .handle")])
await click_at(page, 200, 300, ["Shift"])
same("shift click on the box again: it is out", [2], (await state()).canvas.selected)
await click_at(page, 320, 600)   // the text
same("click on the text: it alone", [3], (await state()).canvas.selected)
await click_at(page, 1000, 800)
same("click on the empty page: nothing is selected", [[], 0], [(await state()).canvas.selected, await count("#overlay .sel-box")])

await press_and_drag(page, [[150, 150], [500, 300], [950, 450]])
same("marquee, mid drag: drawn, and the backend's selection is as it was", [1, []], [await count("#overlay .marquee"), (await state()).canvas.selected])
await page.mouse.up()
await idle(page)
same("marquee over the box and the line: both, and the marquee is gone", [[1, 2], 0], [(await state()).canvas.selected, await count("#overlay .marquee")])
await drag(page, [[250, 250], [350, 300], [450, 350]])
same("marquee wholly inside the box: the box is not taken", [], (await state()).canvas.selected)
await click_at(page, 200, 300)
await page.keyboard.down("Shift")
await drag(page, [[250, 550], [350, 600], [460, 650]])
await page.keyboard.up("Shift")
same("shift marquee over the text: added to the box", [1, 3], (await state()).canvas.selected)
await page.keyboard.down("Control")
await drag(page, [[150, 150], [300, 300], [550, 450]])
await page.keyboard.up("Control")
same("ctrl marquee over the box: taken out", [3], (await state()).canvas.selected)
await key(page, "a")
same("a: everything", [1, 2, 3, 4], (await state()).canvas.selected)
await key(page, "Control+i")
same("C-i after all: nothing", [], (await state()).canvas.selected)
await key(page, "b")
await drag(page, [[1050, 550], [1200, 650], [1350, 750]])
same("b, then a drag: a marquee (over the brush stroke)", [4], (await state()).canvas.selected)
await key(page, "Alt+a")
same("M-a: nothing", [], (await state()).canvas.selected)

// ---- move, and undo / redo with the selection
await click_at(page, 200, 300)                                  // step: select the box
await press_and_drag(page, [[200, 300], [250, 330], [300, 350]])
{
    const s = await state()
    near("move, mid drag: the backend's box has not moved", [200, 200], [s.canvas.elements[1].x, s.canvas.elements[1].y])
    const drawn = await page.locator(`#diagram g.el[data-id="1"] rect`).first().getAttribute("x")
    near("move, mid drag: the canvas shows it moved", [300], [Number(drawn)])
}
await page.mouse.up()
await idle(page)                                                // step: move
{
    const s = await state()
    near("move: the box is 100 right and 50 down", [300, 250], [s.canvas.elements[1].x, s.canvas.elements[1].y])
    same("move: still selected, and undo says what", [[1], "undo: move 1 element"], [s.canvas.selected, await page.locator("#undo").getAttribute("title")])
}
await click_at(page, 1000, 800)                                 // step: deselect
same("then deselected", [], (await state()).canvas.selected)
await key(page, "Control+z")
{
    const s = await state()
    same("undo: the selection is back with the step", [1], s.canvas.selected)
    near("undo: the box is still where it was moved to", [300, 250], [s.canvas.elements[1].x, s.canvas.elements[1].y])
    same("undo: the page shows the selection again", [1, 4], [await count("#overlay .sel-box"), await count("#overlay rect.handle")])
}
await key(page, "Control+z")
{
    const s = await state()
    near("undo again: the move is taken back", [200, 200], [s.canvas.elements[1].x, s.canvas.elements[1].y])
    same("undo again: the box is still selected (it was, before the move)", [1], s.canvas.selected)
    same("redo is on now", 0, await count("#redo.off"))
}
await key(page, "Control+Shift+z")
near("redo: moved again", [300, 250], [(await state()).canvas.elements[1].x, (await state()).canvas.elements[1].y])
await key(page, "Control+Shift+z")
same("redo again: deselected again", [], (await state()).canvas.selected)
await key(page, "Control+Shift+z")
same("redo with nothing to redo: told", "nothing to redo", await text_of(".toast"))

// a drag of several
await key(page, "a")
await drag(page, [[750, 300], [760, 310], [770, 320]])   // by the line
{
    const s = await state()
    near("move of all four: the box and the line's start went 20, 20", [320, 270, 620, 220], [s.canvas.elements[1].x, s.canvas.elements[1].y, s.canvas.elements[2].p0.x, s.canvas.elements[2].p0.y])
    same("move of all four: undo says four", "undo: move 4 elements", await page.locator("#undo").getAttribute("title"))
}
await key(page, "Control+z")
near("undo: back", [300, 250], [(await state()).canvas.elements[1].x, (await state()).canvas.elements[1].y])
await click_at(page, 750, 300)
same("a plain click on one of several selected: it alone", [2], (await state()).canvas.selected)

// ---- resize a box by a corner; a line by its handles
await click_at(page, 300, 350)   // the box's left edge (it is at 300, 250, 300 x 200)
same("the box is selected", [1], (await state()).canvas.selected)
await press_and_drag(page, [[600, 450], [630, 470], [650, 500]])
near("resize, mid drag: the backend's box is as it was", [300, 200], [(await state()).canvas.elements[1].w, (await state()).canvas.elements[1].h])
await page.mouse.up()
await idle(page)
{
    const box = (await state()).canvas.elements[1]
    near("resize by the south-east corner: 50 wider and taller, the top left stays", [300, 250, 350, 250], [box.x, box.y, box.w, box.h])
}
await drag(page, [[300, 250], [280, 240], [260, 230]])
{
    const box = (await state()).canvas.elements[1]
    near("resize by the north-west corner: the bottom right stays", [260, 230, 390, 270], [box.x, box.y, box.w, box.h])
    same("resize: undo says what", "undo: resize box", await page.locator("#undo").getAttribute("title"))
}
await key(page, "Control+z")
await key(page, "Control+z")
{
    const s = await state()
    near("undo twice: the box has its first size", [300, 250, 300, 200], [s.canvas.elements[1].x, s.canvas.elements[1].y, s.canvas.elements[1].w, s.canvas.elements[1].h])
    same("undo twice: it is still the one selected", [1], s.canvas.selected)
}
await key(page, "Control+Shift+z")
near("redo: the first resize again", [350, 250], [(await state()).canvas.elements[1].w, (await state()).canvas.elements[1].h])

await click_at(page, 750, 300)   // the line
await drag(page, [[900, 400], [920, 430], [940, 460]])   // its end p3
{
    const line = (await state()).canvas.elements[2]
    near("line end: p3 is put there and takes c2 along", [940, 460, 840, 393.3], [line.p3.x, line.p3.y, line.c2.x, line.c2.y])
    near("line end: p0 and c1 stay", [600, 200, 700, 266.7], [line.p0.x, line.p0.y, line.c1.x, line.c1.y])
}
await drag(page, [[700, 266.7], [700, 200], [700, 150]])   // its control point c1
{
    const line = (await state()).canvas.elements[2]
    near("line control point: c1 moves alone (the line bends)", [700, 150, 600, 200, 940, 460], [line.c1.x, line.c1.y, line.p0.x, line.p0.y, line.p3.x, line.p3.y])
}
await key(page, "Control+z")
near("undo: the line is straight at its start again", [700, 266.7], [(await state()).canvas.elements[2].c1.x, (await state()).canvas.elements[2].c1.y])

// ---- grab (g): the selection follows the mouse, one event when it is confirmed
await click_at(page, 320, 600)   // the text
await move_to(page, 500, 500)
await key(page, "g")
same("g: a grab is guiState, the context is grab", [true, "grab"], [(await gui()).grab !== null, await text_of("#status-context")])
await move_to(page, 560, 540)
near("grab, mouse moved: the backend's text has not moved", [300], [(await state()).canvas.elements[3].x])
await key(page, "x")
await key(page, "Enter")
{
    const s = await state()
    near("grab held to x, confirmed: 60 right, not down", [360, 600 - 38 * 0.6], [s.canvas.elements[3].x, s.canvas.elements[3].y])
    same("grab: over, back in the canvas context", [null, "canvas"], [(await gui()).grab, await text_of("#status-context")])
}
await key(page, "g")
await move_to(page, 700, 700)
await key(page, "Escape")
near("grab cancelled: nothing moved", [360], [(await state()).canvas.elements[3].x])

// ---- edit a text: double click, and TAB
await click_at(page, 380, 600)
await click_at(page, 380, 600)
same("double click on the text: the editor opens with it", [true, "hello"], [await page.locator("#text-editor").isVisible(), await page.locator("#text-editor").inputValue()])
await page.keyboard.type(" world")
await key(page, "Enter")
same("typed and RET: the text is changed", "hello world", (await state()).canvas.elements[3].text)
await key(page, "Tab")
await page.keyboard.press("Shift+Enter")
await page.keyboard.type("again")
await key(page, "Escape")
same("TAB, S-RET, more, ESC: a second line", "hello world\nagain", (await state()).canvas.elements[3].text)
same("two lines are drawn", 2, await count(`#diagram g.el[data-id="3"] tspan`))
await key(page, "Control+z")
same("undo: one line again", "hello world", (await state()).canvas.elements[3].text)

// ---- delete, and undo / redo of it
await click_at(page, 380, 600)
await key(page, "x")
{
    const s = await state()
    same("x: the text is gone and nothing is selected", [[1, 2, 4], []], [s.canvas.order, s.canvas.selected])
    same("x: gone from the canvas", 0, await count(`#diagram g.el[data-id="3"]`))
}
await key(page, "Control+z")
{
    const s = await state()
    same("undo: the text is back, and selected as it was", [[1, 2, 3, 4], [3]], [s.canvas.order, s.canvas.selected])
    same("undo: on the canvas again with its selection box", [1, 1], [await count(`#diagram g.el[data-id="3"]`), await count("#overlay .sel-box")])
}
await key(page, "Control+Shift+z")
same("redo: gone again", [1, 2, 4], (await state()).canvas.order)
await key(page, "Control+z")
await key(page, "a")
await key(page, "Delete")
same("select all, <delete>: empty", [], (await state()).canvas.order)
await key(page, "Control+z")
same("undo: all four are back and selected", [[1, 2, 3, 4], [1, 2, 3, 4]], [(await state()).canvas.order, (await state()).canvas.selected])
await key(page, "Escape")

// ---- the color in hand
await key(page, "2")
same("2: white is in hand", ["#ffffff", "1"], [(await state()).palette.current, await page.locator(".swatch.cur").getAttribute("data-color")])
await page.locator(`[data-color="0"]`).click()
await idle(page)
same("a click on the first swatch: black again", "#000000", (await state()).palette.current)

// ---- snapshots
await key(page, "Shift+N")
{
    const s = await state()
    same("S-n: a second snapshot, shown, with a copy of the elements", [[0, 1], 1, [1, 2, 3, 4], "snapshot_1"], [s.snapshots.order, s.snapshots.current, s.canvas.order, s.snapshots.by_id[1].name])
    same("S-n: two thumbnails, the second marked", [2, "1"], [await count(".snap"), await page.locator(".snap.sel").getAttribute("data-snap")])
}
await key(page, "r")
await drag(page, [[1000, 100], [1100, 150], [1200, 200]])
same("a box drawn in the second snapshot", [1, 2, 3, 4, 5], (await state()).canvas.order)
await page.locator(`.snap[data-snap="0"]`).click()
await idle(page)
{
    const s = await state()
    same("a click on the first thumbnail: it is shown, without the new box", [0, [1, 2, 3, 4], []], [s.snapshots.current, s.canvas.order, s.canvas.selected])
    same("the canvas shows four elements", 4, await count("#diagram g.el"))
}
await key(page, ".")
same(". : the next snapshot", [1, 5], [(await state()).snapshots.current, (await state()).canvas.order.length])
await key(page, ",")
same(", : the previous one", 0, (await state()).snapshots.current)
await key(page, "Control+z")
same("undo: showing a snapshot is a step too", 1, (await state()).snapshots.current)
await key(page, ",")

// ---- the keybind list and the theme
await key(page, "?")
same("?: the keybind list is open, with the canvas and global columns", [true, 2], [await page.locator("#keybinds").isVisible(), await count("#keybinds .kb-col")])
same("the list names undo with its key", true, (await text_of("#keybinds")).includes("C-z") && (await text_of("#keybinds")).includes("undo"))
await key(page, "Control+Shift+?")
same("C-?: closed", false, await page.locator("#keybinds").isVisible())
await key(page, "Alt+t")
same("M-t: the light theme", "light", await page.evaluate(() => document.documentElement.dataset.theme))
await key(page, "Alt+t")

// ---- the same by the mouse: buttons, and the rest of the canvas rules
await page.locator(`[data-cmd="tool-line"]`).click()
await idle(page)
same("a click on the line tool's button", ["line", "tool-line"], [(await state()).tools.tool, await tool_on()])
await page.locator(`[data-cmd="tool-move"]`).click()
await idle(page)
await page.locator(`.header [data-cmd="toggle-keybinds"]`).click()
same("a click on ?: the keybind list", true, await page.locator("#keybinds").isVisible())
await page.locator(`.header [data-cmd="toggle-keybinds"]`).click()
same("a click on ? again: closed", false, await page.locator("#keybinds").isVisible())
{
    const had = (await state()).canvas.order.length
    await key(page, "r")
    await page.keyboard.down("Shift")
    await drag(page, [[1000, 500], [1100, 540], [1200, 560]])
    await page.keyboard.up("Shift")
    const square = elements_of(await state()).at(-1)
    near("the box tool with shift: a square of the longer side", [1000, 500, 200, 200], [square.x, square.y, square.w, square.h])
    await page.locator("#undo").click()
    await idle(page)
    same("a click on undo: the square is gone", had, (await state()).canvas.order.length)
    await page.locator("#redo").click()
    await idle(page)
    same("a click on redo: it is back", had + 1, (await state()).canvas.order.length)
    await page.locator("#undo").click()
    await idle(page)

    await key(page, "r")
    await press_and_drag(page, [[1000, 500], [1100, 540], [1200, 560]])
    await page.mouse.down({ button: "right" })
    await page.mouse.up({ button: "right" })
    same("a right click during a drag: the drag is dropped", [null, 0], [(await gui()).drag, await count(`#diagram g.el[data-id="0"]`)])
    await page.mouse.up()
    await idle(page)
    same("and letting go adds nothing", had, (await state()).canvas.order.length)

    await page.locator(".snap-new").click()
    await idle(page)
    same("a click on +: a third snapshot", 3, (await state()).snapshots.order.length)
    await page.locator("#undo").click()
    await idle(page)
    same("undo: two snapshots, the first shown again", [2, 0], [(await state()).snapshots.order.length, (await state()).snapshots.current])

    await key(page, "t")
    await click_at(page, 380, 600)
    same("the text tool, a click on a text: its editor", "hello world", await page.locator("#text-editor").inputValue())
    await page.keyboard.type("!")
    await click_at(page, 1000, 850)
    same("a click elsewhere ends the typing: one set_text, no new text", ["hello world!", had], [(await state()).canvas.elements[3].text, (await state()).canvas.order.length])
    await key(page, "Control+z")
    await key(page, "v")
    same("undone, and the move tool again", ["hello world", "move"], [(await state()).canvas.elements[3].text, (await state()).tools.tool])
}

// ---- save as, save, new, open
await key(page, "Control+s")
same("C-s on a diagram never saved: the save-as dialog, named untitled", [true, "untitled", "dialog"],
    [await page.locator("#dialog").isVisible(), await page.locator("#dialog-input").inputValue(), await text_of("#status-context")])
await page.keyboard.type("../nope")
await key(page, "Enter")
same("a name that cannot be a file: told, the dialog stays, nothing is written", [true, true, false],
    [(await text_of(".toast.danger")).includes("not a file name"), await page.locator("#dialog").isVisible(), fs.existsSync(path.join(path.dirname(dir), "nope.json"))])
await page.locator("#dialog-input").fill("e2e_drawing")
await key(page, "Enter")
{
    const s = await state()
    same("save as: the file is written, the diagram has its name and is not dirty", [true, "e2e_drawing", false], [fs.existsSync(path.join(dir, "e2e_drawing.json")), s.file.name, s.file.dirty])
    same("save as: the page says so", ["e2e_drawing.json", "dot", false, true],
        [await text_of("#file-name"), await page.locator("#dirty").getAttribute("class"), await page.locator("#dialog").isVisible(), (await text_of(".toast.done")).includes("saved")])
    const file = JSON.parse(fs.readFileSync(path.join(dir, "e2e_drawing.json"), "utf8"))
    same("save as: a version 2 file with both snapshots", [2, 2], [file.version, file.snapshots.length])
}
await key(page, "p")
await drag(page, [[200, 780], [300, 800], [400, 780]])
same("a change after saving: dirty again", [true, "dot dirty"], [(await state()).file.dirty, await page.locator("#dirty").getAttribute("class")])
await key(page, "Control+z")
same("undo back to what was saved: not dirty", false, (await state()).file.dirty)
await key(page, "Control+Shift+z")
await key(page, "Control+s")
same("C-s: saved, not dirty", [false, "dot"], [(await state()).file.dirty, await page.locator("#dirty").getAttribute("class")])
await key(page, "v")

const drawing = await state()   // what was saved

await key(page, "Alt+n")
{
    const s = await state()
    same("M-n on saved work: a new diagram at once", [null, [], [0], false], [s.file.name, s.canvas.order, s.snapshots.order, s.file.dirty])
    same("new: the page is empty and untitled", ["untitled", 0, 1], [await text_of("#file-name"), await count("#diagram g.el"), await count(".snap")])
}
await key(page, "r")
await drag(page, [[100, 100], [200, 200], [300, 300]])
await key(page, "Alt+n")
same("M-n on unsaved work: asks first", [true, 1], [(await text_of("#dialog")).includes("unsaved"), (await state()).canvas.order.length])
await key(page, "Escape")
same("ESC: not discarded", [false, 1], [await page.locator("#dialog").isVisible(), (await state()).canvas.order.length])
await key(page, "Control+o")
same("C-o on unsaved work: asks first too", true, (await text_of("#dialog")).includes("unsaved"))
await key(page, "Enter")
{
    const listed = await page.locator("#dialog-list .drow span:first-child").allTextContents()
    same("discard: the open dialog lists the files, the one just saved first", ["e2e_drawing", true], [listed[0], listed.includes("egstagram")])
    same("the open dialog: guiState, with the cursor on the first", ["open", 0, 1], [(await gui()).dialog.kind, (await gui()).dialog.cursor, await count("#dialog-list .drow.cur")])
    await key(page, "ArrowDown")
    same("<down>: the cursor is on the second file", [1, listed[1]], [(await gui()).dialog.cursor, await text_of("#dialog-list .drow.cur span:first-child")])
    await key(page, "ArrowUp")
    same("<up>: on the first again", 0, (await gui()).dialog.cursor)
}
await page.keyboard.type("e2e")
same("the filter leaves one", ["e2e_drawing"], await page.locator("#dialog-list .drow span:first-child").allTextContents())
await key(page, "Enter")
{
    const s = await state()
    same("open: the same drawing as was saved (elements)", drawing.canvas.elements, s.canvas.elements)
    same("open: the same order, snapshots and palette", [drawing.canvas.order, drawing.snapshots.order, drawing.snapshots.by_id, drawing.palette.colors],
        [s.canvas.order, s.snapshots.order, s.snapshots.by_id, s.palette.colors])
    same("open: named, not dirty, nothing to undo, nothing selected", ["e2e_drawing", false, false, []], [s.file.name, s.file.dirty, s.history.can_undo, s.canvas.selected])
    same("open: the page shows it", ["e2e_drawing.json", 2, false], [await text_of("#file-name"), await count(".snap"), await page.locator("#dialog").isVisible()])
}

// ---- a version 1 file
await key(page, "Control+o")
await page.keyboard.type("egstagram")
await key(page, "Enter")
{
    const s = await state()
    const v1 = JSON.parse(fs.readFileSync(path.join(dir, "egstagram.json"), "utf8"))
    same("the v1 file opens: its name, its snapshots, its elements", ["egstagram", v1.snapshots.length, v1.snapshots[v1.current].elements.length, false],
        [s.file.name, s.snapshots.order.length, s.canvas.order.length, s.file.dirty])
    same("the v1 file: every element is drawn, and a line's label", [s.canvas.order.length, true], [await count("#diagram g.el:not(.lbl)"), (await count("#diagram g.el.lbl")) > 0])
    same("the v1 file: its palette is the page's", v1.palette.length, await count(".swatch"))
    same("opening does not write: the v1 file is as it was", v1_hash, file_hash("egstagram.json"))
}

// a press on a line's label selects its line; dragging the label apart is not in the core (+1)
{
    const label = page.locator("#diagram g.el.lbl").first()
    const id = Number(await label.getAttribute("data-id"))
    const was = (await state()).canvas.elements[id]
    const at = await label.boundingBox()
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2)
    await page.mouse.down()
    await page.mouse.move(at.x + at.width / 2 + 60, at.y + at.height / 2 + 40, { steps: 4 })
    await page.mouse.up()
    await idle(page)
    same("a press on a label: its line is selected, and a drag of it moves nothing", [[id], was, false], [(await state()).canvas.selected, (await state()).canvas.elements[id], (await state()).file.dirty])
}

// ---- a reload loses nothing: the diagram is the backend's
await click_at(page, 1500, 880)
await key(page, "a")
const before = await state()
await page.reload()
await idle(page)
{
    const s = await state()
    same("reload: the same file, elements and selection", [before.file.name, before.canvas.order, before.canvas.selected], [s.file.name, s.canvas.order, s.canvas.selected])
    same("reload: the page shows them", [before.canvas.order.length, before.canvas.selected.length > 0], [await count("#diagram g.el:not(.lbl)"), (await count("#overlay .sel-box")) > 0])
}

// ---- lines know their boxes (+2): an arrow's ends are on boxes and follow them; the page shows it while the gesture lasts
{
    // the numbers of a drawn line's path: p0, c1, c2, p3
    const drawn = async (id) => (await page.locator(`#diagram g.el[data-id="${id}"] path`).first().getAttribute("d")).match(/-?[0-9.]+/g).map(Number)
    const targets = () => page.locator("#overlay .link-target").evaluateAll(els => els.map(el => el.getAttribute("data-id")))
    const line_of = async () => (await state()).canvas.elements[3]

    await key(page, "Alt+n")
    same("links: a new diagram", [[], false], [(await state()).canvas.order, (await state()).file.dirty])
    await key(page, "r")
    await drag(page, [[200, 200], [350, 300], [500, 400]])    // box 1: 200, 200, 300 x 200
    await key(page, "r")
    await drag(page, [[900, 200], [1050, 300], [1200, 400]])  // box 2: 900, 200, 300 x 200

    // drawing a line from box to box: the box an end would land on is outlined
    await key(page, "l")
    await press_and_drag(page, [[500, 300], [600, 300], [700, 300]])
    same("line tool, mid drag from a box: the box under its start is outlined, the backend has no line", [["1"], 2], [await targets(), (await state()).canvas.order.length])
    await move_to(page, 900, 300)
    same("line tool, the mouse over the second box: both are outlined", ["1", "2"], await targets())
    await page.mouse.up()
    await idle(page)
    {
        const line = await line_of()
        same("line from box to box: it is on both", [1, 2, [3]], [line.from_box, line.to_box, (await state()).canvas.selected])
        same("line on two boxes: both end handles are filled, no outline is left", [2, 0], [await count("#overlay circle.handle.on"), await count("#overlay .link-target")])
    }

    // a box dragged takes its arrow along, on the page before the backend has heard of it
    await click_at(page, 200, 300)   // box 1, by its left edge
    await press_and_drag(page, [[200, 300], [200, 380], [200, 450]])
    {
        const line = await line_of()
        near("box mid drag: the backend's line is as it was", [500, 300, 633.3, 300], [line.p0.x, line.p0.y, line.c1.x, line.c1.y])
        near("box mid drag: the canvas shows the line's end and its control point following, the other end staying", [500, 450, 633.3, 450, 766.7, 300, 900, 300], await drawn(3))
    }
    await page.mouse.up()
    await idle(page)
    {
        const s = await state()
        const line = s.canvas.elements[3]
        near("box let go: the backend's line followed", [500, 450, 633.3, 450, 766.7, 300, 900, 300], [line.p0.x, line.p0.y, line.c1.x, line.c1.y, line.c2.x, line.c2.y, line.p3.x, line.p3.y])
        same("box let go: the line is on its boxes still, one step named by the box", [1, 2, "undo: move 1 element"], [line.from_box, line.to_box, await page.locator("#undo").getAttribute("title")])
        near("box let go: the canvas shows what the backend has", [500, 450, 633.3, 450, 766.7, 300, 900, 300], await drawn(3))
    }
    await key(page, "Control+z")
    {
        const s = await state()
        near("one undo: the box and the line are back", [200, 500, 300], [s.canvas.elements[1].y, s.canvas.elements[3].p0.x, s.canvas.elements[3].p0.y])
    }
    await key(page, "Control+Shift+z")

    // a grab does the same
    await move_to(page, 600, 600)
    await key(page, "g")
    await move_to(page, 600, 500)
    near("box grabbed: the canvas shows the line following", [500, 350, 633.3, 350], (await drawn(3)).slice(0, 4))
    near("box grabbed: the backend's line is as it was", [500, 450], [(await line_of()).p0.x, (await line_of()).p0.y])
    await key(page, "Enter")
    near("grab confirmed: the backend's line followed", [500, 350, 633.3, 350], [(await line_of()).p0.x, (await line_of()).p0.y, (await line_of()).c1.x, (await line_of()).c1.y])

    // a resize: the end keeps its place along the edge (box 1 is at 200, 250, 300 x 200; the end is half way down its right edge)
    await press_and_drag(page, [[500, 450], [550, 500], [600, 550]])
    near("box resized, mid drag: the canvas shows the end half way down the new right edge", [600, 400, 733.3, 400], (await drawn(3)).slice(0, 4))
    near("box resized, mid drag: the backend's line is as it was", [500, 350], [(await line_of()).p0.x, (await line_of()).p0.y])
    await page.mouse.up()
    await idle(page)
    {
        const line = await line_of()
        near("box resized: the backend's line followed", [600, 400, 733.3, 400, 900, 300], [line.p0.x, line.p0.y, line.c1.x, line.c1.y, line.p3.x, line.p3.y])
        same("box resized: on its boxes still, one step", [1, 2, "undo: resize box"], [line.from_box, line.to_box, await page.locator("#undo").getAttribute("title")])
    }

    // an end handle: let go off its box it is free, let go on a box it is on it; the page shows which before it is let go
    await click_at(page, 750, 350)   // the line's middle
    same("the line is selected, both end handles filled", [[3], 2], [(await state()).canvas.selected, await count("#overlay circle.handle.on")])
    await press_and_drag(page, [[600, 400], [630, 500], [650, 620]])
    same("end handle mid drag, off every box: no outline, that handle is not filled, the backend's end is on its box", [[], 1, 1],
        [await targets(), await count("#overlay circle.handle.on"), (await line_of()).from_box])
    await page.mouse.up()
    await idle(page)
    same("end let go off its box: free; the other end is not touched", [null, 2, 1], [(await line_of()).from_box, (await line_of()).to_box, await count("#overlay circle.handle.on")])
    await press_and_drag(page, [[650, 620], [800, 500], [1000, 400]])
    same("end handle mid drag, over box 2: it is outlined and the handle is filled, the backend's end is free", [["2"], 2, null],
        [await targets(), await count("#overlay circle.handle.on"), (await line_of()).from_box])
    await page.mouse.up()
    await idle(page)
    same("end let go on box 2: on it", [2, 2, 0], [(await line_of()).from_box, (await line_of()).to_box, await count("#overlay .link-target")])

    // the box deleted: the line stays, its ends free; undone, they are on it again
    await click_at(page, 1200, 300)   // box 2, by its right edge
    await key(page, "x")
    same("box deleted: the line stays, both its ends free", [[1, 3], null, null], [(await state()).canvas.order, (await line_of()).from_box, (await line_of()).to_box])
    await key(page, "Control+z")
    same("undone: the box is back and the line is on it", [[1, 2, 3], 2, 2], [(await state()).canvas.order, (await line_of()).from_box, (await line_of()).to_box])
}

same("no page error and no console error", [], errors)
await browser.close()
console.log(`\n${n - failed}/${n} passed`)
process.exit(failed === 0 ? 0 : 1)

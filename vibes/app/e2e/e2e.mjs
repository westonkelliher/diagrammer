// created: 2026-12-09, last_edited: 2026-12-10, author: claude
// note: not reviewed by weston. diagrammer v2 end to end: the real page in headless chrome, driven with real mouse
// and key events; after each step the DOM and the backend's state (asked of the server) are checked.
// Then +2: lines know their boxes (an arrow follows a box that is dragged, grabbed or resized). The last part is
// +3: the arrow head, ten colors, a line's label and file, Shift takes the whole line, pictures (chrome and the
// terminal are the stubs run.sh names: no browser and no window is started). Then the follow-up: an end is on the
// box whose border is nearest, from / to shown on a selected line, the key hint, Shift+S, the palette edited. Last, +5
// (weston's brainstorm): the edit pane, k, a snapshot renamed; a label dragged and the color dialog's four sliders are where those were.
// Then +6 (weston: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)"): a
// snapshot's file (S-f, the thumbnail's link, S-o) and +7 (weston: "also make shift-d duplicate like the prototype"): S-d.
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
    same("start: one thumbnail, ten swatches, five tools", [1, 10, 5], [await count(".snap"), await count(".swatch"), await count(".tool")])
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
    same("box: drawn, with a selection box and eight handles (four corners, four edges)", [1, 1, 8], [await count(`#diagram g.el[data-id="1"]`), await count("#overlay .sel-box"), await count("#overlay rect.handle")])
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
    same("undo: the page shows the selection again", [1, 8], [await count("#overlay .sel-box"), await count("#overlay rect.handle")])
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
same("?: the keybind list is open, in titled sections (09-Dec weston: \"split up hotkeys into more sections\")", [true, ["file", "tools", "select", "edit", "colors", "snapshots", "view / help"]],
    [await page.locator("#keybinds").isVisible(), await page.locator("#keybinds .kb-sec > .label").allTextContents()])
same("the snapshots section has the delete key, S-<delete>", true, (await text_of("#keybinds .kb-sec:nth-child(6)")).includes("S-delete") && (await text_of("#keybinds .kb-sec:nth-child(6)")).includes("delete the snapshot shown"))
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

// a press on a line's label selects its line; a drag of it moves the label alone (+5, weston's brainstorm: "can reposition the label
// anywhere without moving the line"): one step, "move label". Undone again, so the file is clean for what follows
{
    const label = page.locator("#diagram g.el.lbl").first()
    const id = Number(await label.getAttribute("data-id"))
    const was = (await state()).canvas.elements[id]
    // the label's box (its group also holds the connector to the anchor on the line, which stays where it is)
    const at = await label.locator("rect").boundingBox()
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2)
    await page.mouse.down()
    await page.mouse.move(at.x + at.width / 2 + 60, at.y + at.height / 2 + 40, { steps: 4 })
    {
        const mid = await page.locator(`#diagram g.el.lbl[data-id="${id}"] rect`).boundingBox()
        same("label mid drag: it follows the mouse on the page; the backend has heard nothing but the select", [true, true, was.label_off],
            [Math.abs(mid.x - at.x - 60) < 2, Math.abs(mid.y - at.y - 40) < 2, (await state()).canvas.elements[id].label_off])
    }
    await page.mouse.up()
    await idle(page)
    const now = (await state()).canvas.elements[id]
    const moved = await page.locator(`#diagram g.el.lbl[data-id="${id}"] rect`).boundingBox()
    same("a drag of a label: its line is selected, the label moved, the line did not; one step, dirty",
        [[id], { ...was, label_off: now.label_off }, true, true, true, "undo: move label", true],
        [(await state()).canvas.selected, now, now.label_off !== null, Math.abs(moved.x - at.x - 60) < 2, Math.abs(moved.y - at.y - 40) < 2,
            await page.locator("#undo").getAttribute("title"), (await state()).file.dirty])
    same("its offset is to one decimal", true, [now.label_off.x, now.label_off.y].every(v => Math.round(v * 10) / 10 === v))
    await key(page, "Control+z")
    same("one undo: the label is back, the file clean", [was.label_off, false], [(await state()).canvas.elements[id].label_off, (await state()).file.dirty])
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
    const tags = () => page.locator("#overlay .link-tag").evaluateAll(els => els.map(el => el.textContent))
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
        // 09-Dec (weston: the white round an arrow's end): its head is seated 6 into box 2's left side, its tip through the border
        near("line from box to box: its head seated on box 2's border, 6 in, the line straight to it", [500, 300, 635.3, 300, 770.7, 300, 906, 300], await drawn(3))
        same("line on two boxes: both end handles are filled, and its boxes stay outlined, tagged from and to", [2, ["1", "2"], ["from", "to"]], [await count("#overlay circle.handle.on"), await targets(), await tags()])
    }

    // a box dragged takes its arrow along, on the page before the backend has heard of it
    await click_at(page, 200, 300)   // box 1, by its left edge
    await press_and_drag(page, [[200, 300], [200, 380], [200, 450]])
    {
        const line = await line_of()
        near("box mid drag: the backend's line is as it was", [500, 300, 635.3, 300], [line.p0.x, line.p0.y, line.c1.x, line.c1.y])
        near("box mid drag: the canvas shows the line's end and its control point following, the other end staying", [500, 450, 635.3, 450, 770.7, 300, 906, 300], await drawn(3))
    }
    await page.mouse.up()
    await idle(page)
    {
        const s = await state()
        const line = s.canvas.elements[3]
        near("box let go: the backend's line followed", [500, 450, 635.3, 450, 770.7, 300, 906, 300], [line.p0.x, line.p0.y, line.c1.x, line.c1.y, line.c2.x, line.c2.y, line.p3.x, line.p3.y])
        same("box let go: the line is on its boxes still, one step named by the box", [1, 2, "undo: move 1 element"], [line.from_box, line.to_box, await page.locator("#undo").getAttribute("title")])
        near("box let go: the canvas shows what the backend has", [500, 450, 635.3, 450, 770.7, 300, 906, 300], await drawn(3))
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
    near("box grabbed: the canvas shows the line following", [500, 350, 635.3, 350], (await drawn(3)).slice(0, 4))
    near("box grabbed: the backend's line is as it was", [500, 450], [(await line_of()).p0.x, (await line_of()).p0.y])
    await key(page, "Enter")
    near("grab confirmed: the backend's line followed", [500, 350, 635.3, 350], [(await line_of()).p0.x, (await line_of()).p0.y, (await line_of()).c1.x, (await line_of()).c1.y])

    // a resize: the end keeps its place along the edge (box 1 is at 200, 250, 300 x 200; the end is half way down its right edge)
    await press_and_drag(page, [[500, 450], [550, 500], [600, 550]])
    near("box resized, mid drag: the canvas shows the end half way down the new right edge", [600, 400, 735.3, 400], (await drawn(3)).slice(0, 4))
    near("box resized, mid drag: the backend's line is as it was", [500, 350], [(await line_of()).p0.x, (await line_of()).p0.y])
    await page.mouse.up()
    await idle(page)
    {
        const line = await line_of()
        near("box resized: the backend's line followed", [600, 400, 735.3, 400, 906, 300], [line.p0.x, line.p0.y, line.c1.x, line.c1.y, line.p3.x, line.p3.y])
        same("box resized: on its boxes still, one step", [1, 2, "undo: resize box"], [line.from_box, line.to_box, await page.locator("#undo").getAttribute("title")])
    }

    // an end handle: let go off its box it is free, let go on a box it is on it; the page shows which before it is let go
    await click_at(page, 750, 350)   // the line's middle
    same("the line is selected, both end handles filled", [[3], 2], [(await state()).canvas.selected, await count("#overlay circle.handle.on")])
    await press_and_drag(page, [[600, 400], [630, 500], [650, 620]])
    same("end handle mid drag, off every box: only the other end's box is outlined, that handle is not filled, the backend's end is on its box", [["2"], ["to"], 1, 1],
        [await targets(), await tags(), await count("#overlay circle.handle.on"), (await line_of()).from_box])
    await page.mouse.up()
    await idle(page)
    same("end let go off its box: free; the other end is not touched", [null, 2, 1], [(await line_of()).from_box, (await line_of()).to_box, await count("#overlay circle.handle.on")])
    await press_and_drag(page, [[650, 620], [800, 500], [1000, 400]])
    same("end handle mid drag, over box 2: it is outlined once, for both ends, and the handle is filled; the backend's end is free", [["2"], ["from · to"], 2, null],
        [await targets(), await tags(), await count("#overlay circle.handle.on"), (await line_of()).from_box])
    await page.mouse.up()
    await idle(page)
    same("end let go on box 2: on it", [2, 2, ["2"], ["from · to"]], [(await line_of()).from_box, (await line_of()).to_box, await targets(), await tags()])

    // the box deleted: the line stays, its ends free; undone, they are on it again
    await click_at(page, 1200, 300)   // box 2, by its right edge
    await key(page, "x")
    same("box deleted: the line stays, both its ends free", [[1, 3], null, null], [(await state()).canvas.order, (await line_of()).from_box, (await line_of()).to_box])
    await key(page, "Control+z")
    same("undone: the box is back and the line is on it", [[1, 2, 3], 2, 2], [(await state()).canvas.order, (await line_of()).from_box, (await line_of()).to_box])
}

// ---- +3: the arrow head, ten colors, one line's keys (label, file, open), Shift takes the whole line, pictures
{
    const stub_lines = (kind) => {
        const log = process.env.STUB_LOG ?? ""
        if (log === "" || !fs.existsSync(log)) return []
        return fs.readFileSync(log, "utf8").trim().split("\n").map(l => JSON.parse(l)).filter(l => l.stub === kind)
    }
    // the opener is started and left to itself: its line comes a moment after the event is answered
    const opened_files = async (n) => {
        for (let i = 0; i < 100 && stub_lines("opener").length < n; i++) await page.waitForTimeout(50)
        return stub_lines("opener").map(l => l.file)
    }
    const line = async () => (await state()).canvas.elements[2]
    const points = (l) => [l.p0.x, l.p0.y, l.c1.x, l.c1.y, l.c2.x, l.c2.y, l.p3.x, l.p3.y]
    const drawn = async (id) => (await page.locator(`#diagram g.el[data-id="${id}"]:not(.lbl) path`).first().getAttribute("d")).match(/-?[0-9.]+/g).map(Number)
    const hint = async () => (await text_of("#status-hint")).trim()
    // a click on the line itself, a third of the way along it (away from its handles and its label)
    const click_line = async () => {
        const l = await line()
        const at = (a, b, c, d) => 0.343 * a + 0.441 * b + 0.189 * c + 0.027 * d
        await click_at(page, at(l.p0.x, l.c1.x, l.c2.x, l.p3.x), at(l.p0.y, l.c1.y, l.c2.y, l.p3.y))
    }
    const handles = async () => [await count("#overlay circle.handle"), await count("#overlay circle.handle.ctrl"), await count("#overlay .handle-guide")]
    const last_toast = () => page.locator(".toast").last().textContent()
    const label = page.locator(`#diagram g.el.lbl[data-id="2"]`)
    const click_label = async (modifiers = []) => {
        const at = await label.boundingBox()
        for (const m of modifiers) await page.keyboard.down(m)
        await page.mouse.move(at.x + at.width / 2, at.y + at.height - 8)
        await page.mouse.down()
        await page.mouse.up()
        for (const m of modifiers) await page.keyboard.up(m)
        await idle(page)
    }

    await key(page, "Alt+n")
    await key(page, "Enter")   // discard what the last part left
    {
        const s = await state()
        same("+3: a new diagram has ten colors, black in hand", [[], 10, "#000000"], [s.canvas.order, s.palette.colors.length, s.palette.current])
        const boxes = await page.locator(".swatch").evaluateAll(els => els.map(el => { const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] }))
        const rail = await page.locator(".sidebar").evaluate(el => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, el.scrollHeight <= el.clientHeight] })
        same("ten swatches: five rows of two, all inside the rail, which does not have to scroll at this height", [10, 2, 5, true, true],
            [boxes.length, new Set(boxes.map(b => b[0])).size, new Set(boxes.map(b => b[1])).size, boxes.every(b => b[0] >= rail[0] && b[1] >= rail[1] && b[2] <= rail[2] && b[3] <= rail[3]), rail[4]])
        same("the tenth swatch has the key 0", "0", await text_of(`[data-color="9"] .badge`))
        await key(page, "0")
        same("0: the tenth color is in hand", ["#cfe0fc", "9"], [(await state()).palette.current, await page.locator(".swatch.cur").getAttribute("data-color")])
        await key(page, "1")
        same("the header has PNG and SVG beside Save, with their keys", ["C-e", "C-S-e"], [await text_of(`[data-cmd="export-png"] .badge`), await text_of(`[data-cmd="export-svg"] .badge`)])
    }

    // box 1 and line 2 (free, straight, 200,200 to 500,200)
    await key(page, "r")
    await drag(page, [[900, 500], [1050, 600], [1200, 700]])
    await click_at(page, 1500, 100)
    same("nothing selected: no hint", ["", "canvas"], [await hint(), await text_of("#status-context")])
    await click_at(page, 900, 550)
    same("a box selected: the hint names g and x", ["g move · s scale · D duplicate · x delete", "canvas"], [await hint(), await text_of("#status-context")])
    await key(page, "l")
    await drag(page, [[200, 200], [350, 200], [500, 200]])
    near("line 2 is drawn", [200, 200, 300, 200, 400, 200, 500, 200], points(await line()))

    // the head: an open path of three points, its edge under it, no triangle. 09-Dec (weston's mark): the head's edge is one closed
    // shape, filled: the chevron, then a concave curve from each barb's end up to the line (Shapes.line_geom, head_edge)
    {
        const paths = await page.locator(`#diagram g.el[data-id="2"] path`).evaluateAll(els => els.map(el => [el.getAttribute("class") ?? "", el.getAttribute("d"), el.getAttribute("fill"), el.getAttribute("stroke-linejoin") ?? ""]))
        const head = "M480.5 183.5L497 200L480.5 216.5"
        const at = paths.map(p => `${p[0]}:${p[1] === head ? "head" : p[1] === head + "Q480.5 200 468.13 200Q480.5 200 480.5 183.5Z" ? "edge" : "curve"}`)
        same("line: its edge, its head's filled edge, the stroke, the head, the two hit targets, in that order", ["halo:curve", "halo halo-fill:edge", ":curve", ":head", "hit:curve", "hit:head"], at)
        same("the head is an open path of three points, round joined, not filled; no polygon is on the page", [true, "none", "round", 0],
            [/^M[0-9.]+ [0-9.]+L[0-9.]+ [0-9.]+L[0-9.]+ [0-9.]+$/.test(paths[3][1]), paths[3][2], paths[3][3], await count("polygon")])
        same("the head's edge is the paper's (the theme's --page), filled and stroked, wider than the head", [true, "12", "6"], [
            await page.locator(`#diagram g.el[data-id="2"] path.halo`).nth(1).evaluate(el => {
                const probe = document.createElement("i")
                probe.style.color = "var(--page)"
                document.body.append(probe)
                const paper = getComputedStyle(probe).color
                probe.remove()
                return getComputedStyle(el).stroke === paper && getComputedStyle(el).fill === paper
            }),
            await page.locator(`#diagram g.el[data-id="2"] path.halo`).nth(1).getAttribute("stroke-width"), await page.locator(`#diagram g.el[data-id="2"] path:not(.halo):not(.hit)`).nth(1).getAttribute("stroke-width")])
        same("the stroke stops under the head (its dash is the shaft, then a gap past the end)", ["297 310", "0"],
            [await page.locator(`#diagram g.el[data-id="2"] path:not(.halo):not(.hit)`).first().getAttribute("stroke-dasharray"), await page.locator(`#diagram g.el[data-id="2"] path:not(.halo):not(.hit)`).first().getAttribute("stroke-dashoffset")])
    }

    // the hint of one selected line, and Shift
    same("one line selected: the line context, four handles", ["line", [4, 2, 2]], [await text_of("#status-context"), await handles()])
    same("the hint: the line's keys, each a key cap and a verb, Shift last and not lit (no open: it points at no file)", ["g move · s scale · D duplicate · x delete · TAB edit label · f set file · S straighten · Shift swing: drag an end", "Shift", 0, false],
        [await hint(), await page.locator("#status-hint .badge").last().textContent(), await count("#status-hint .badge.on"), (await gui()).shift])
    await page.keyboard.down("Shift")
    await page.waitForTimeout(50)
    same("Shift held: guiState knows, the cap is lit, only the two ends have handles; the backend heard nothing", [true, 1, "Shift swing: drag an end · S straighten", [2, 0, 0], [2]],
        [(await gui()).shift, await count("#status-hint .badge.on"), await hint(), await handles(), (await state()).canvas.selected])
    await page.keyboard.up("Shift")
    await page.waitForTimeout(50)
    same("Shift let go: as before", [false, 0, [4, 2, 2]], [(await gui()).shift, await count("#status-hint .badge.on"), await handles()])

    // bend it first (c1 up by 50), so a turn has something to show
    await drag(page, [[300, 200], [300, 170], [300, 150]])
    near("c1 dragged: the line is bent", [200, 200, 300, 150, 400, 200, 500, 200], points(await line()))
    await page.keyboard.down("Shift")
    await press_and_drag(page, [[500, 200], [400, 400], [200, 500]])
    {
        const g = await gui()
        same("shift drag of an end, mid drag: a swing in guiState", ["handle", "p3", true, true], [g.drag.kind, g.drag.handle, g.drag.swing, g.shift])
        near("shift drag, mid drag: the backend's line is as it was", [200, 200, 300, 150, 400, 200, 500, 200], points(await line()))
        near("shift drag, mid drag: the canvas shows the whole line turned about its other end", [200, 200, 250, 300, 200, 400, 200, 500], await drawn(2))
        same("shift drag, mid drag: still only the two end handles", [2, 0, 0], await handles())
    }
    await page.mouse.up()
    await idle(page)
    await page.keyboard.up("Shift")
    await page.waitForTimeout(50)
    {
        const s = await state()
        near("shift drag let go: the far end stays, both control points went with the turn", [200, 200, 250, 300, 200, 400, 200, 500], points(s.canvas.elements[2]))
        same("shift drag: one step, the line still selected, all four handles again", ["undo: swing line", [2], [4, 2, 2]], [await page.locator("#undo").getAttribute("title"), s.canvas.selected, await handles()])
    }
    await key(page, "Control+z")
    near("one undo: the line is where it was, bent", [200, 200, 300, 150, 400, 200, 500, 200], points(await line()))
    await key(page, "Control+Shift+z")

    // Shift let go before the mouse: an ordinary drag of the end (the other points stay)
    await page.keyboard.down("Shift")
    await press_and_drag(page, [[200, 500], [220, 520], [260, 540]])
    await page.keyboard.up("Shift")
    await move_to(page, 300, 560)
    near("Shift let go mid drag: the canvas shows only the end going (c2 with it)", [200, 200, 250, 300, 300, 460, 300, 560], await drawn(2))
    await page.mouse.up()
    await idle(page)
    near("let go without Shift: set_line_point, as before", [200, 200, 250, 300, 300, 460, 300, 560], points(await line()))
    same("and it is named so", "undo: bend line", await page.locator("#undo").getAttribute("title"))
    await key(page, "Control+z")

    // a swing that ends on a box: the end is on it
    await page.keyboard.down("Shift")
    await press_and_drag(page, [[200, 500], [500, 550], [900, 600]])
    same("shift drag over the box: it is outlined and the handle is filled", [["1"], 1], [await page.locator("#overlay .link-target").evaluateAll(els => els.map(el => el.getAttribute("data-id"))), await count("#overlay circle.handle.on")])
    await page.mouse.up()
    await idle(page)
    await page.keyboard.up("Shift")
    await page.waitForTimeout(50)
    {
        const l = await line()
        same("shift drag let go on the box: the end is on it, the other end is free; its handle is filled, its box tagged", [1, null, 1, ["to"]], [l.to_box, l.from_box, await count("#overlay circle.handle.on"), await page.locator("#overlay .link-tag").evaluateAll(els => els.map(el => el.textContent))])
        // 09-Dec: the end let go on the box's edge is seated 6 into it along the line's direction there (0.87, 0.5)
        near("the end is seated on the box's edge and the far end stayed", [200, 200, 905.2, 603], [l.p0.x, l.p0.y, l.p3.x, l.p3.y])
    }

    // Shift keeps what it meant: a shift click toggles, a shift marquee adds
    await click_at(page, 1200, 550, ["Shift"])   // the box, by its right edge
    same("shift click on the box: added to the line; two selected: only what any selection has", [[1, 2], "g move · s scale · D duplicate · x delete"], [[...(await state()).canvas.selected].sort(), await hint()])
    await click_at(page, 1200, 550, ["Shift"])
    same("shift click again: out", [2], (await state()).canvas.selected)
    await page.keyboard.down("Shift")
    await drag(page, [[850, 450], [1000, 600], [1250, 750]])
    await page.keyboard.up("Shift")
    same("shift marquee over the box: added to the line", [1, 2], [...(await state()).canvas.selected].sort())
    await click_at(page, 1500, 100)

    // the label: TAB, or a double click; one field
    await click_line()
    same("the line alone is selected", [2], (await state()).canvas.selected)
    await key(page, "Tab")
    same("TAB on a line: the label dialog, with what the line has (nothing)", [true, "label", 2, "", "dialog"],
        [await page.locator("#dialog").isVisible(), (await gui()).dialog.kind, (await gui()).dialog.id, await page.locator("#dialog-input").inputValue(), await text_of("#status-context")])
    await page.locator("#dialog-input").fill("  reads from ")
    same("typing in the dialog: guiState only", ["  reads from ", ""], [(await gui()).dialog.name, (await line()).label])
    await key(page, "Enter")
    same("RET: the label is set (trimmed), one step, the dialog is closed", ["reads from", "undo: set label", false, null],
        [(await line()).label, await page.locator("#undo").getAttribute("title"), await page.locator("#dialog").isVisible(), (await gui()).dialog])
    same("the label is drawn: not underlined, no link", ["reads from", null, "el lbl"], [await label.locator("text").textContent(), await label.locator("text").getAttribute("text-decoration"), await label.getAttribute("class")])
    await page.waitForTimeout(450)   // the click before TAB is not the first of this double click
    await click_line()
    await click_line()
    same("a double click on the line: the label dialog, filled", ["label", "reads from"], [(await gui()).dialog.kind, await page.locator("#dialog-input").inputValue()])
    await key(page, "Escape")
    same("ESC: closed, nothing changed", [null, "reads from"], [(await gui()).dialog, (await line()).label])
    await click_label()
    await click_label()
    same("a double click on the label: the same dialog", "label", (await gui()).dialog.kind)
    await key(page, "Escape")

    // the file the line points at: f
    await key(page, "f")
    same("f: the file dialog, empty", ["file", 2, ""], [(await gui()).dialog.kind, (await gui()).dialog.id, await page.locator("#dialog-input").inputValue()])
    await page.locator("#dialog-input").fill(" egstagram.json ")
    await key(page, "Enter")
    same("RET: the line points at the file (the path as typed, trimmed), one step", ["egstagram.json", "undo: set file", null], [(await line()).file, await page.locator("#undo").getAttribute("title"), (await gui()).dialog])
    same("the label is a link now: underlined, the class file, the path as its title", ["reads from", "underline", "el lbl file", "egstagram.json"],
        [await label.locator("text").textContent(), await label.locator("text").getAttribute("text-decoration"), await label.getAttribute("class"), await label.locator("title").textContent()])
    same("the pointer over it is a hand; the hint has o now", ["pointer", "g move · s scale · D duplicate · x delete · TAB edit label · f set file · o open file · S straighten · Shift swing: drag an end"], [await label.evaluate(el => getComputedStyle(el).cursor), await hint()])
    await key(page, "Tab")
    await page.locator("#dialog-input").fill("")
    await key(page, "Enter")
    same("the label emptied: the line shows the file's name, underlined", ["", "egstagram.json", "underline"], [(await line()).label, await label.locator("text").textContent(), await label.locator("text").getAttribute("text-decoration")])
    await key(page, "f")
    same("f again: filled with the path", "egstagram.json", await page.locator("#dialog-input").inputValue())
    await key(page, "Escape")

    // opening it: o, or a shift click on the label. The terminal with emacs is a stub here: nothing opens
    const target = path.join(dir, "egstagram.json")
    await key(page, "o")
    same("o: the opener is run with the file (from the diagrams directory: never saved), and the page is told", [[target], `opened ${target}`], [await opened_files(1), await last_toast()])
    const before_click = await state()
    await click_label(["Shift"])
    same("a shift click on the label: opened again", [target, target], await opened_files(2))
    same("the shift click changed nothing else (no toggle of the selection)", [before_click.canvas.selected, before_click.history], [(await state()).canvas.selected, (await state()).history])
    await click_at(page, 1500, 100)
    await click_label()
    await page.waitForTimeout(300)
    same("a plain click on the label selects its line and opens nothing", [[2], 2], [(await state()).canvas.selected, stub_lines("opener").length])
    await page.waitForTimeout(450)   // not the first press of a double click
    await key(page, "f")
    await page.locator("#dialog-input").fill("nowhere/gone.txt")
    await key(page, "Enter")
    await key(page, "o")
    await page.waitForTimeout(300)
    same("o on a file that is not there: told, nothing is run", [`no such file: ${path.join(dir, "nowhere", "gone.txt")}`, 1, 2],
        [await last_toast(), await count(".toast.danger"), stub_lines("opener").length])
    await key(page, "Control+z")
    same("undo: it points at the file again", "egstagram.json", (await line()).file)

    // pictures of the snapshot shown: C-e and C-S-e, or the buttons. Chrome is a stub here (a blank png of the size asked)
    {
        const before = await state()
        const paper = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--page").trim())
        const png_file = path.join(dir, "exports", "untitled.snapshot_0.png")
        const svg_file = path.join(dir, "exports", "untitled.snapshot_0.svg")
        await key(page, "Control+Shift+e")
        same("C-S-e: an svg under exports/, and the page is told where", [true, `exported ${svg_file}`, 1], [fs.existsSync(svg_file), await last_toast(), await count(".toast.done")])
        const svg = fs.readFileSync(svg_file, "utf8")
        same("the svg: the page's size, the font inside it, the theme's paper, text as text, the link underlined, nothing of the application",
            [true, 2, true, true, true, false, false],
            [svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900"><style>@font-face`), svg.split("@font-face").length - 1,
                svg.includes(`<rect x="0" y="0" width="100%" height="100%" fill="${paper}"/>`), /<text class="dg-text"[^>]*>egstagram\.json<\/text>/.test(svg), svg.includes(`text-decoration="underline"`),
                svg.includes(`class="hit"`), svg.includes("data-id")])
        await key(page, "Control+e")
        const png = fs.readFileSync(png_file)
        same("C-e: a png under exports/, 1600 x 900, and the page is told where", ["89504e470d0a1a0a", 1600, 900, `exported ${png_file}`],
            [png.subarray(0, 8).toString("hex"), png.readUInt32BE(16), png.readUInt32BE(20), await last_toast()])
        const runs = stub_lines("chrome")
        same("the png is chrome's picture of that same svg, headless, cut to the page's size (its window is higher than the page)", [1, true, true, svg],
            [runs.length, runs[0].args.includes("--headless=new"), runs[0].w === 1600 && runs[0].h > 900, runs[0].svg])
        fs.rmSync(png_file)
        fs.rmSync(svg_file)
        await page.locator(`[data-cmd="export-png"]`).click()
        await idle(page)
        await page.locator(`[data-cmd="export-svg"]`).click()
        await idle(page)
        same("the PNG and SVG buttons do the same", [true, true, ["untitled.snapshot_0.png", "untitled.snapshot_0.svg"]], [fs.existsSync(png_file), fs.existsSync(svg_file), fs.readdirSync(path.join(dir, "exports")).sort()])
        const after = await state()
        same("an export is no step: the diagram, its history and its dirt are as they were", [before.canvas, before.history, before.file], [after.canvas, after.history, after.file])
    }

    // TAB on a text is still its editor
    await key(page, "t")
    await click_at(page, 300, 780)
    await page.keyboard.type("note")
    await key(page, "Enter")
    await key(page, "v")
    await click_at(page, 320, 780)
    await key(page, "Tab")
    same("TAB on a text: its editor, not a dialog", [true, null, "note"], [await page.locator("#text-editor").isVisible(), (await gui()).dialog, await page.locator("#text-editor").inputValue()])
    await key(page, "Escape")
    await key(page, "f")
    same("f on a text: nothing (the line's keys are the line's)", null, (await gui()).dialog)

    // a file keeps its palette: one saved with two colors opens with two. Its dashed line ends in a whole dash
    {
        const P = (x, y) => ({ x, y })
        const l = (id, y, more) => ({ id, type: "line", p0: P(100, y), c1: P(200, y), c2: P(300, y), p3: P(400, y), color: "#000000", width: 6, kickback: false, dashed: false, label: "", label_off: null, from_box: null, to_box: null, file: null, ...more })
        fs.writeFileSync(path.join(dir, "two_colors.json"), JSON.stringify({ format: "diagrammer", version: 2, page: { w: 1600, h: 900 }, palette: ["#000000", "#ffffff"], current: 0, snap_counter: 1, next_id: 3,
            snapshots: [{ id: 0, name: "snapshot_0", elements: [l(1, 700, { dashed: true }), l(2, 400, { kickback: true })] }] }))
        await key(page, "Control+o")
        await key(page, "Enter")   // discard
        await page.keyboard.type("two_colors")
        await key(page, "Enter")
        const s = await state()
        same("a file with two colors opens with two", ["two_colors", ["#000000", "#ffffff"], 2], [s.file.name, s.palette.colors, await count(".swatch")])
        const stroke = page.locator(`#diagram g.el[data-id="1"] path:not(.halo):not(.hit)`).first()
        same("a dashed line: dashes of 4 and gaps of 3 widths, shifted so that a whole dash ends under the head", ["24 18", "21"], [await stroke.getAttribute("stroke-dasharray"), await stroke.getAttribute("stroke-dashoffset")])
        const kick = await page.locator(`#diagram g.el[data-id="2"] path:not(.hit)`).evaluateAll(els => els.map(el => `${el.getAttribute("class") ?? ""}:${el.getAttribute("d").split("L").length}`))
        same("a kickback: its stroke and its small head, half a chevron (09-Dec: the barb away from the line), each over its edge; still no polygon", [["halo:1", "halo halo-fill:3", "halo:2", "halo:2", ":1", ":3", ":2", ":2"], 0], [kick, await count("polygon")])
        await key(page, "Alt+n")
        same("and a new diagram after it has the ten again", 10, await count(".swatch"))
    }
}

// ---- the follow-up: nearest border, from / to, the key hint, Shift+S, the palette edited
{
    const targets = () => page.locator("#overlay .link-target").evaluateAll(els => els.map(el => el.getAttribute("data-id")))
    const tags = () => page.locator("#overlay .link-tag").evaluateAll(els => els.map(el => el.textContent))
    const hint = async () => (await page.locator("#status-hint").textContent()).trim()
    const el = async (id) => (await state()).canvas.elements[id]
    const points = (l) => [l.p0.x, l.p0.y, l.c1.x, l.c1.y, l.c2.x, l.c2.y, l.p3.x, l.p3.y]
    const undo_title = () => page.locator("#undo").getAttribute("title")
    const dialog = async () => (await gui()).dialog
    const field = page.locator("#dialog-input")
    // an input's value, null when the page has no such input (so a check fails and the run goes on)
    const value_of = async (sel) => (await count(sel)) > 0 ? await page.locator(sel).inputValue() : null
    const draw_box = async (x, y, x2, y2) => { await key(page, "r"); await drag(page, [[x, y], [(x + x2) / 2, (y + y2) / 2], [x2, y2]]) }
    const draw_line = async (x, y, x2, y2) => { await key(page, "l"); await drag(page, [[x, y], [(x + x2) / 2, (y + y2) / 2], [x2, y2]]) }

    await key(page, "Alt+n")
    await key(page, "Enter")   // discard what the last part left, if it left anything
    same("follow-up: a new diagram", [], (await state()).canvas.order)

    // -- an end is on the box whose border is nearest, within 24px; being inside a box counts for nothing
    await draw_box(200, 200, 600, 500)      // 1: a frame, 400 x 300
    await draw_box(1000, 300, 1200, 400)    // 2
    await draw_line(700, 700, 1220, 350)    // 3: ends 20px right of box 2
    same("an end let go 20px outside a box is on it", [null, 2], [(await el(3)).from_box, (await el(3)).to_box])
    await draw_line(700, 750, 1230, 350)    // 4: ends 30px right of box 2
    same("an end let go 30px outside a box is free", [null, null], [(await el(4)).from_box, (await el(4)).to_box])
    await key(page, "l")
    await press_and_drag(page, [[700, 800], [500, 500], [400, 350]])
    same("line tool, the mouse in the middle of the 400 x 300 frame: no box is outlined", [], await targets())
    await page.mouse.up()
    await idle(page)
    same("an end let go in the middle of the frame is free", [null, null], [(await el(5)).from_box, (await el(5)).to_box])
    await draw_box(300, 300, 380, 360)      // 6: a small box inside the frame
    await key(page, "l")
    await press_and_drag(page, [[700, 850], [500, 500], [390, 330]])
    same("line tool, the mouse 10px outside the small box, inside the frame: the small box is outlined, not the frame", ["6"], await targets())
    await page.mouse.up()
    await idle(page)
    same("a small box inside a frame takes the end near its border", [null, 6], [(await el(7)).from_box, (await el(7)).to_box])
    // an end handle dragged from the small box deep into the frame: no outline, and let go it is free. (09-Dec: the end let go
    // 10px right of the small box was seated in its right side, where the line comes in: its handle is there now)
    {
        const end = (await el(7)).p3
        near("the end let go 10px outside the small box is seated in its border, 6 in", [376.9, 308.1], [end.x, end.y])
        await press_and_drag(page, [[end.x, end.y], [450, 380], [480, 400]])
    }
    same("end handle mid drag, deep in the frame: nothing is outlined", [[], 0], [await targets(), await count("#overlay circle.handle.on")])
    await page.mouse.up()
    await idle(page)
    same("the end let go deep in the frame is free", null, (await el(7)).to_box)
    await key(page, "Control+z")
    same("undone: it is on the small box again", 6, (await el(7)).to_box)

    // -- from / to: one selected line shows the box of each of its ends
    same("line 7 selected (to the small box, from nowhere): one outline, tagged to", [[7], ["6"], ["to"]], [(await state()).canvas.selected, await targets(), await tags()])
    await draw_line(600, 250, 1000, 350)    // 8: from the frame's right side to box 2's left side
    same("a line from box to box, selected: both boxes outlined, tagged from and to", [1, 2, ["1", "2"], ["from", "to"]], [(await el(8)).from_box, (await el(8)).to_box, await targets(), await tags()])
    {
        const geo = await page.evaluate(() => {
            const tag = document.querySelector('#overlay .link-tag[data-id="1"] rect')
            const outline = document.querySelector('#overlay .link-target[data-id="1"]')
            const probe = document.createElement("i")
            probe.style.color = "var(--link)"
            document.body.append(probe)
            const link = getComputedStyle(probe).color
            probe.remove()
            const t = tag.getBoundingClientRect()
            const o = outline.getBoundingClientRect()
            return [t.bottom <= o.top + 1, Math.abs(t.left - o.left) < 4, getComputedStyle(tag).fill === link, getComputedStyle(outline).stroke === link, getComputedStyle(tag.parentElement).pointerEvents]
        })
        same("the tag sits above the outline's top left corner, in the theme's --link like the outline, and takes no clicks", [true, true, true, true, "none"], geo)
    }
    await draw_line(200, 250, 250, 200)     // 9: from the frame's left side to its top side
    same("both ends on one box: one outline, tagged from · to", [1, 1, ["1"], ["from · to"]], [(await el(9)).from_box, (await el(9)).to_box, await targets(), await tags()])
    await click_at(page, 965, 550)          // line 4, half way along it
    same("a line with both ends free, selected: handles, no outline", [[4], 4, [], []], [(await state()).canvas.selected, await count("#overlay circle.handle"), await targets(), await tags()])
    await click_at(page, 800, 300, ["Shift"])   // line 8, half way along it
    same("two lines selected: no outline and no tag", [[4, 8], [], []], [[...(await state()).canvas.selected].sort(), await targets(), await tags()])

    // -- the key hint: first in the status bar, after the context chip
    same("two selected: the hint is what any selection has", "g move · s scale · D duplicate · x delete", await hint())
    await click_at(page, 1500, 100)
    same("nothing selected: no hint, and it takes no room", ["", false], [await hint(), await page.locator("#status-hint").isVisible()])
    await click_at(page, 1100, 400)         // box 2, by its bottom side
    same("a box selected: g move · S-d duplicate · x delete, each key a key cap", ["g move · s scale · D duplicate · x delete", ["g", "s", "D", "x"]], [await hint(), await page.locator("#status-hint .badge").allTextContents()])
    {
        const bar = await page.evaluate(() => {
            const r = (id) => document.getElementById(id).getBoundingClientRect()
            const h = document.getElementById("status-hint")
            return [h.previousElementSibling.id, r("status-hint").left < r("status-tool").left, r("status-context").right <= r("status-hint").left,
                getComputedStyle(h).fontSize, Math.round(r("status").height)]
        })
        same("the hint is right after the context chip, left of the tool, 13px in a bar of 32px", ["status-context", true, true, "13px", 32], bar)
        const probe = await page.evaluate(() => {
            const i = document.createElement("i")
            i.style.color = "var(--text)"
            document.body.append(i)
            const text = getComputedStyle(i).color
            i.remove()
            return getComputedStyle(document.getElementById("status-hint")).color === text
        })
        same("the hint is in the text color", true, probe)
    }
    await key(page, "t")
    await click_at(page, 900, 780)
    await page.keyboard.type("note")
    await key(page, "Enter")
    await key(page, "v")
    await click_at(page, 920, 780)
    same("a text selected: its TAB too", "g move · s scale · D duplicate · x delete · TAB edit text", await hint())
    await click_at(page, 800, 300)          // line 8
    same("a line selected: its keys", ["line", "g move · s scale · D duplicate · x delete · TAB edit label · f set file · S straighten · Shift swing: drag an end"], [await text_of("#status-context"), await hint()])
    await key(page, "g")
    same("a grab shows its keys in the same place", [true, "status-context"], [(await hint()).startsWith("grab"), await page.locator("#status-hint").evaluate(h => h.previousElementSibling.id)])
    await key(page, "Escape")
    await page.setViewportSize({ width: 1000, height: 1000 })
    await page.waitForTimeout(50)
    {
        const narrow = await page.evaluate(() => {
            const h = document.getElementById("status-hint").getBoundingClientRect()
            const bar = document.getElementById("status")
            return [h.right <= innerWidth - 16, h.width > 300, bar.scrollWidth <= bar.clientWidth + 1 || getComputedStyle(bar).overflow === "hidden"]
        })
        same("a 1000px window: the line's whole hint is there; what is right of it gives way", [true, true, true], narrow)
    }
    await page.setViewportSize({ width: 1600, height: 1000 })
    await page.waitForTimeout(50)

    // -- Shift+S makes the selected line straight: one step, none when it is straight already
    await drag(page, [[733.3, 283.3], [733.3, 200], [733.3, 150]])   // line 8's c1, up
    // (09-Dec: line 8's head was seated 6 into box 2's left side along the line: p3 1005.8, 351.5; c1 and c2 at its thirds)
    near("line 8 is bent", [600, 250, 735.3, 150.5, 870.5, 317.7, 1005.8, 351.5], points(await el(8)))
    await key(page, "Shift+S")
    near("S: straight again, its ends where they were", [600, 250, 735.3, 283.8, 870.5, 317.7, 1005.8, 351.5], points(await el(8)))
    same("S: still on its boxes, one step named so, the line still selected", [1, 2, "undo: straighten line", [8], "straighten-line"],
        [(await el(8)).from_box, (await el(8)).to_box, await undo_title(), (await state()).canvas.selected, (await gui()).last_key.command])
    await key(page, "Shift+S")
    same("S again: it is straight, so there is no new step", ["undo: straighten line", "nothing to redo"], [await undo_title(), await page.locator("#redo").getAttribute("title")])
    await key(page, "Control+z")
    near("one undo: bent as it was", [735.3, 150.5], [(await el(8)).c1.x, (await el(8)).c1.y])
    same("and the step before it is the bend", "undo: bend line", await undo_title())
    await key(page, "Control+Shift+z")
    await key(page, "Control+s")
    same("C-s still saves (never saved: it asks for a name)", "save", (await dialog()).kind)
    await key(page, "Escape")
    await key(page, "Control+Shift+s")
    same("C-S-s is still save as", ["save", "undo: straighten line"], [(await dialog()).kind, await undo_title()])
    await key(page, "Escape")
    await click_at(page, 1000, 380)         // box 2
    await key(page, "Shift+S")
    same("S on a box: nothing (the line's keys are the line's)", ["undo: select", null], [await undo_title(), (await gui()).last_key.command])

    // -- the palette is edited: a "+" tile, a double click on a swatch, the color dialog
    await key(page, "Alt+n")
    await key(page, "Enter")
    const palette = async () => (await state()).palette
    same("the + tile comes after the last swatch, with its key", ["swatch-add", "C", 10], [await page.locator("#palette > :last-child").getAttribute("class"), await text_of(`[data-cmd="add-color"] .badge`), await count(".swatch[data-color]")])
    same("a swatch's title says how to edit it", "#000000 · double-click to edit", await page.locator(`[data-color="0"]`).getAttribute("title"))
    await page.locator(`[data-cmd="add-color"]`).click()
    await idle(page)
    same("+: the color dialog for a new color, starting from the color in hand; nothing sent", ["color", null, "#000000", "dialog", 10, 0],
        [(await dialog()).kind, (await dialog()).index, await field.inputValue(), await text_of("#status-context"), (await palette()).colors.length, await count("#color-remove")])
    same("+5: the dialog has the text and the brainstorm's four sliders (hue, luminosity, chroma, alpha) showing one value; no color well", [0, ["hue", "luminosity", "chroma", "alpha"], ["range", "range", "range", "range"], ["0", "0", "0", "100"], "100%"],
        [await count("#color-well"), await page.locator(".color-slider .label").allTextContents(), await page.locator(".color-slider input").evaluateAll(els => els.map(e => e.type)),
            [await value_of("#color-hue"), await value_of("#color-luminosity"), await value_of("#color-chroma"), await value_of("#color-alpha")], await text_of("#color-alpha-value")])
    await field.fill("#FF88")
    same("what is no Hex: the dialog says so", [1, true], [await count("#dialog.invalid"), (await text_of("#dialog-hint")).startsWith("not a color")])
    await key(page, "Enter")
    same("RET on what is no Hex: nothing is sent, the dialog stays", ["color", 10, "nothing to undo"], [(await dialog()).kind, (await palette()).colors.length, await undo_title()])
    await field.fill(" #FF8800 ")
    same("capitals are taken: the sliders (Shapes.to_oklch) and the preview show it", [["56", "74.5", "49", "100"], 0, "#ff8800"],
        [[await value_of("#color-hue"), await value_of("#color-luminosity"), await value_of("#color-chroma"), await value_of("#color-alpha")],
            await count("#dialog.invalid"), await page.locator("#color-preview").evaluate(e => e.style.getPropertyValue("--c"))])
    await key(page, "Enter")
    same("RET: the color is the last swatch and in hand, one step, the diagram dirty", [11, "#ff8800", "#ff8800", "undo: add color", true, null],
        [(await palette()).colors.length, (await palette()).colors[10], (await palette()).current, await undo_title(), (await state()).file.dirty, await dialog()])
    same("the eleventh swatch has no key cap, and is the one marked", [0, "10", 10], [await count(`[data-color="10"] .badge`), await page.locator(".swatch.cur").getAttribute("data-color"), await count(".swatch .badge")])
    await page.locator(`[data-color="0"]`).click()
    await idle(page)
    await page.waitForTimeout(450)   // not the first click of a double click
    await page.locator(`[data-color="10"]`).click()
    await idle(page)
    same("the eleventh swatch is taken by a click", ["#ff8800", null], [(await palette()).current, await dialog()])
    await page.waitForTimeout(450)

    await page.locator(`[data-color="10"]`).dblclick()
    await idle(page)
    same("a double click on a swatch: its dialog, with Remove", ["color", 10, "#ff8800", 1], [(await dialog()).kind, (await dialog()).index, await field.inputValue(), await count("#color-remove")])
    await page.locator("#color-alpha").fill("50")
    same("the alpha slider at 50: eight digits", ["#ff880080", "50%"], [await field.inputValue(), await text_of("#color-alpha-value")])
    if (await count("#color-luminosity") > 0) await page.locator("#color-luminosity").fill("0")
    same("+5: luminosity at 0: black, the alpha stays, and the dialog says the chroma was lowered", ["#00000080", "50", true],
        [await field.inputValue(), await value_of("#color-alpha"), (await text_of("#dialog-hint")).includes("chroma lowered to fit sRGB")])
    await field.fill("#11223380")
    same("+5: a Hex typed puts the four sliders at it", ["250", "24.5", "11", "50"],
        [await value_of("#color-hue"), await value_of("#color-luminosity"), await value_of("#color-chroma"), await value_of("#color-alpha")])
    await page.locator("#color-alpha").fill("100")
    same("the slider at 100: no alpha byte", "#112233", await field.inputValue())
    await page.locator("#color-alpha").fill("25")
    await page.locator(`[data-cmd="dlg-confirm"]`).click()
    await idle(page)
    same("Set: the swatch is that color, and so is the color in hand (it was the swatch's); one step", ["#11223340", "#11223340", "undo: change color", 11, null],
        [(await palette()).colors[10], (await palette()).current, await undo_title(), (await palette()).colors.length, await dialog()])
    await key(page, "Control+z")
    same("undo: the swatch is back; the color in hand is never undone", ["#ff8800", "#11223340", 0], [(await palette()).colors[10], (await palette()).current, await count(".swatch.cur")])
    await key(page, "Alt+c")
    same("M-c with a color in hand that no swatch has: no dialog", null, await dialog())
    await key(page, "2")
    await key(page, "Alt+c")
    same("M-c: the dialog of the swatch of the color in hand", ["color", 1, "#ffffff"], [(await dialog()).kind, (await dialog()).index, await field.inputValue()])
    await key(page, "Escape")
    same("ESC: nothing is sent", [null, "undo: add color"], [await dialog(), await undo_title()])
    await key(page, "Shift+C")
    same("S-c: the dialog for a new color, from the color in hand", ["color", null, "#ffffff"], [(await dialog()).kind, (await dialog()).index, await field.inputValue()])
    await key(page, "Escape")

    await page.locator(`[data-color="10"]`).dblclick()
    await idle(page)
    await page.locator("#color-remove").click()
    await idle(page)
    same("Remove: the swatch is gone, one step", [10, false, "undo: remove color", null], [(await palette()).colors.length, (await palette()).colors.includes("#ff8800"), await undo_title(), await dialog()])
    await key(page, "Control+z")
    same("undo: it is back", [11, "#ff8800"], [(await palette()).colors.length, (await palette()).colors[10]])

    // saved and opened again, the palette is as it was
    await key(page, "Control+s")
    await field.fill("e2e_palette")
    await key(page, "Enter")
    same("saved with eleven colors", [true, false], [fs.existsSync(path.join(dir, "e2e_palette.json")), (await state()).file.dirty])
    same("the file has the palette", 11, JSON.parse(fs.readFileSync(path.join(dir, "e2e_palette.json"), "utf8")).palette.length)
    await key(page, "Alt+n")
    same("a new diagram has ten", 10, (await palette()).colors.length)
    await key(page, "Control+o")
    await page.keyboard.type("e2e_palette")
    await key(page, "Enter")
    same("opened again: eleven, the last the one added", ["e2e_palette", 11, "#ff8800"], [(await state()).file.name, (await palette()).colors.length, (await palette()).colors[10]])

    // the rail shows that it scrolls when the window is too low for it, and no swatch is cut
    for (const hex of ["#aa0000", "#00aa00", "#0000aa"]) {
        await key(page, "Shift+C")
        await field.fill(hex)
        await key(page, "Enter")
    }
    same("fourteen swatches", 14, await count(".swatch[data-color]"))
    const rail = () => page.locator(".sidebar").evaluate(el => {
        const r = el.getBoundingClientRect()
        const inside = [...el.querySelectorAll(".swatch, .swatch-add, .tool")].every(b => { const q = b.getBoundingClientRect(); return q.left >= r.left && q.right <= r.left + el.clientLeft + el.clientWidth })
        const before = el.scrollTop
        el.scrollTop = 10000
        const scrolled = el.scrollTop
        el.scrollTop = before
        return { overflows: el.scrollHeight > el.clientHeight, bar: el.offsetWidth - el.clientWidth, style: getComputedStyle(el).scrollbarWidth, inside, scrolled: scrolled > 0 }
    })
    same("at 1000px high the rail holds them all: nothing to scroll", [false, true], [(await rail()).overflows, (await rail()).inside])
    await page.setViewportSize({ width: 1600, height: 500 })
    await page.waitForTimeout(50)
    {
        const r = await rail()
        same("at 500px high: it overflows, scrolls, has a scrollbar of its own width beside the swatches, and none is cut by it", [true, true, true, "auto", true], [r.overflows, r.scrolled, r.bar >= 6, r.style, r.inside])
    }
    await page.setViewportSize({ width: 1600, height: 1000 })
    await page.waitForTimeout(50)

    // the palette's only color cannot be removed: its dialog has no Remove
    fs.writeFileSync(path.join(dir, "one_color.json"), JSON.stringify({ format: "diagrammer", version: 2, page: { w: 1600, h: 900 }, palette: ["#123456"], current: 0, snap_counter: 1, next_id: 1,
        snapshots: [{ id: 0, name: "snapshot_0", elements: [] }] }))
    await key(page, "Control+o")
    await key(page, "Enter")   // discard
    await page.keyboard.type("one_color")
    await key(page, "Enter")
    same("a file with one color", ["one_color", ["#123456"]], [(await state()).file.name, (await palette()).colors])
    await page.locator(`[data-color="0"]`).dblclick()
    await idle(page)
    same("the only color: its dialog has no Remove", ["color", 0, 0], [(await dialog()).kind, (await dialog()).index, await count("#color-remove")])
    await key(page, "Escape")
    await key(page, "Alt+n")
    same("and a new diagram after it has the ten again", 10, await count(".swatch[data-color]"))
}

// ---- +5: weston's brainstorm (vibes/TODO_plus5_brainstorm.md): the edit pane on the right with only the properties every selected
// element has; the kickback toggle (k); a snapshot renamed. (A label dragged and the color dialog's four sliders are checked above.)
{
    const dialog = async () => (await gui()).dialog
    const field = page.locator("#dialog-input")
    const undo_title = () => page.locator("#undo").getAttribute("title")
    const el = async (id) => (await state()).canvas.elements[id]
    const props = () => page.locator("#editpane .field").evaluateAll(els => els.map(e => e.getAttribute("data-prop")))
    const pane_title = () => page.locator("#editpane .pane-title").textContent()
    const control = (prop, sel) => page.locator(`#editpane .field[data-prop="${prop}"] ${sel}`)
    const click = async (locator) => { await locator.click(); await idle(page) }
    page.setDefaultTimeout(3000)
    try {
    await key(page, "Alt+n")
    if ((await dialog()) !== null) await key(page, "Enter")
    const stage_w = async () => Math.round((await page.locator("#stage").boundingBox()).width)
    {
        const r = await page.evaluate(() => {
            const b = (id) => document.getElementById(id).getBoundingClientRect()
            return [Math.round(b("editpane").width), b("editpane").left >= b("stage").right - 1, Math.round(b("editpane").right) <= innerWidth]
        })
        same("+5 the edit pane: a column 240px wide on the right of the canvas", [240, true, true], r)
    }
    same("nothing selected: no panel in the column", 0, await count("#editpane .pane"))
    const width_before = await stage_w()

    // one box: its five properties
    await key(page, "r")
    await drag(page, [[200, 200], [350, 300], [500, 400]])     // box 1, selected
    same("one box selected: the pane, titled box, with color, width, fill, radius, dashed", [1, "box", ["color", "width", "fill", "radius", "dashed"]], [await count("#editpane .pane"), (await pane_title()).trim(), await props()])
    same("the canvas does not change size as the selection does", width_before, await stage_w())
    same("its values: the color marked, width 6, fill none lit, radius 6, not dashed", ["#000000", "6", "none", "6", 0],
        [await control("color", ".cur").getAttribute("data-value"), await control("width", "input").inputValue(), await control("fill", ".on").getAttribute("data-value"), await control("radius", "input").inputValue(), await count(`#editpane .field[data-prop="dashed"] .toggle.on`)])
    await click(control("color", `[data-value="#d93a2b"]`))
    same("a swatch of the pane: the box is red, one step, and red is in hand", ["#d93a2b", "undo: set color", "#d93a2b", "#d93a2b"],
        [(await el(1)).color, await undo_title(), (await state()).palette.current, await control("color", ".cur").getAttribute("data-value")])
    await click(control("width", `[data-step="1"]`))
    same("+ beside the width: 7, one step", [7, "undo: set width"], [(await el(1)).width, await undo_title()])
    await control("width", "input").click()
    await page.keyboard.press("Control+a")
    await page.keyboard.type("12r")
    same("typing in a field: the context pane, guiState only, and r is a letter, not the box tool", ["pane", 7, "move"], [await text_of("#status-context"), (await el(1)).width, (await state()).tools.tool])
    await page.keyboard.press("Backspace")
    await key(page, "Enter")
    same("RET: width 12, one step", [12, "undo: set width"], [(await el(1)).width, await undo_title()])
    await control("radius", "input").click()
    await page.keyboard.press("Control+a")
    await page.keyboard.type("40")
    await key(page, "Escape")
    same("ESC: the field goes back, nothing sent", [6, "6", "undo: set width"], [(await el(1)).radius, await control("radius", "input").inputValue(), await undo_title()])
    await click(control("fill", `[data-value="tint"]`))
    await click(control("dashed", ".toggle"))
    same("fill tint, dashed on: one step each", ["tint", true, "undo: set dashed"], [(await el(1)).fill, (await el(1)).dashed, await undo_title()])
    await key(page, "Control+z")
    same("one undo takes back one control", [false, "tint"], [(await el(1)).dashed, (await el(1)).fill])

    // one line: its six; the kickback toggle shows k
    await key(page, "l")
    await drag(page, [[900, 600], [1100, 600], [1300, 600]])   // line 2, free, selected
    same("one line selected: color, width, dashed, label, kickback, file", ["line", ["color", "width", "dashed", "label", "kickback", "file"]], [(await pane_title()).trim(), await props()])
    same("the kickback toggle shows its key, k; label and file show TAB and f", ["k", "TAB", "f"],
        [await control("kickback", ".badge").first().textContent(), await control("label", ".badge").first().textContent(), await control("file", ".badge").first().textContent()])
    await click(control("kickback", ".toggle"))
    same("the toggle: kickback, one step", [true, "undo: set kickback", 1], [(await el(2)).kickback, await undo_title(), await count(`#editpane .field[data-prop="kickback"] .toggle.on`)])
    await key(page, "k")
    same("k: off again, one step", [false, "undo: set kickback"], [(await el(2)).kickback, await undo_title()])
    await key(page, "k")
    same("k: on", true, (await el(2)).kickback)
    await control("label", "input").click()
    await page.keyboard.type("  calls  ")
    await key(page, "Enter")
    same("the label field: trimmed, one step, drawn", ["calls", "undo: set label", 1], [(await el(2)).label, await undo_title(), await count(`#diagram g.el.lbl[data-id="2"]`)])
    await control("file", "input").click()
    await page.keyboard.type("src/api.ts")
    await click_at(page, 1500, 850)                          // leaving the field commits it (and the click deselects)
    same("leaving the file field sends it", ["src/api.ts", "undo: select"], [(await el(2)).file, await undo_title()])

    // a box and a line: what both have; a mixed width
    await click_at(page, 200, 300)                           // box 1, by its left edge
    await click_at(page, 1100, 600, ["Shift"])               // line 2
    same("a box and a line: 2 elements, color, width, dashed", ["2 elements", ["color", "width", "dashed"]], [(await pane_title()).trim(), await props()])
    same("their widths differ: the field is empty, mixed", ["", "mixed"], [await control("width", "input").inputValue(), await control("width", "input").getAttribute("placeholder")])
    await click(control("dashed", ".toggle"))
    same("dashed for both, one step", [true, true, "undo: set dashed"], [(await el(1)).dashed, (await el(2)).dashed, await undo_title()])
    await key(page, "k")
    same("k with a box and a line: only the line", [false, "undo: set kickback", false], [(await el(2)).kickback, await undo_title(), "kickback" in (await el(1))])
    await click_at(page, 1500, 850)
    same("nothing selected: the panel is gone", 0, await count("#editpane .pane"))
    const before_k = await undo_title()
    await key(page, "k")
    same("k with nothing selected: nothing", before_k, await undo_title())

    // a snapshot renamed: a double click on its name, or F2 for the one shown
    await page.locator(`.snap[data-snap="0"] .snap-name`).dblclick()
    await idle(page)
    same("+5 a double click on a thumbnail's name: a dialog of one field with its name", ["snapshot", "snapshot_0", "dialog"], [(await dialog()).kind, await field.inputValue(), await text_of("#status-context")])
    await field.fill("  overview ")
    await key(page, "Enter")
    same("RET: renamed (trimmed), one step, the strip shows it", ["overview", "undo: rename snapshot", "overview", null],
        [(await state()).snapshots.by_id[0].name, await undo_title(), (await text_of(`.snap[data-snap="0"] .snap-name`)).trim(), await dialog()])
    await key(page, "Shift+N")
    await key(page, "F2")
    same("F2: the dialog for the snapshot shown", ["snapshot", "snapshot_1"], [(await dialog()).kind, await field.inputValue()])
    await key(page, "Escape")
    await page.locator(`.snap[data-snap="0"] .snap-name`).dblclick()
    await idle(page)
    await field.fill("   ")
    await key(page, "Enter")
    same("a blank name: a toast, the name stays", ["overview", "a snapshot needs a name"], [(await state()).snapshots.by_id[0].name, (await page.locator(".toast").last().textContent()).trim()])
    if ((await dialog()) !== null) await key(page, "Escape")
    same("renaming did not show the other snapshot", 1, (await state()).snapshots.current)

    // a snapshot deleted (09-Dec weston: "make sure we can delete a snapshot"): the × on the one shown, or S-<delete>
    same("the × is on the thumbnail shown only, with its key cap", [1, 1, "S-delete"],
        [await count(".snap .snap-del"), await count(".snap.sel .snap-del"), (await text_of(".snap.sel .snap-del .badge")).trim()])
    await page.locator(".snap.sel .snap-del").click()
    await idle(page)
    same("a click on ×: deleted, its neighbour shown, one step, dirty", [[0], 0, "undo: delete snapshot", true],
        [(await state()).snapshots.order, (await state()).snapshots.current, await undo_title(), (await state()).file.dirty])
    same("the last snapshot has no ×", 0, await count(".snap .snap-del"))
    await key(page, "Shift+Delete")
    same("S-<delete> on the last snapshot: a toast, it stays", [[0], "the last snapshot cannot be deleted"],
        [(await state()).snapshots.order, (await page.locator(".toast").last().textContent()).trim()])
    await key(page, "Control+z")
    same("undo: it is back, shown", [[0, 1], 1], [(await state()).snapshots.order, (await state()).snapshots.current])
    await key(page, "Shift+Delete")
    same("S-<delete>: the snapshot shown is deleted", [[0], 0, "undo: delete snapshot"], [(await state()).snapshots.order, (await state()).snapshots.current, await undo_title()])
    await key(page, "Control+z")
    } catch (e) {
        check("+5: the checks ran to their end", false, e.message.split("\n")[0])
        if ((await gui()).dialog !== null) await key(page, "Escape")
    }
    page.setDefaultTimeout(30000)
}

// ---- +6: a snapshot points at a file (weston: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)")
{
    const dialog = async () => (await gui()).dialog
    const field = page.locator("#dialog-input")
    const undo_title = () => page.locator("#undo").getAttribute("title")
    const snaps = async () => (await state()).snapshots
    const last_toast = async () => (await page.locator(".toast").last().textContent()).trim()
    const openers = () => {
        const log = process.env.STUB_LOG ?? ""
        if (log === "" || !fs.existsSync(log)) return []
        return fs.readFileSync(log, "utf8").trim().split("\n").map(l => JSON.parse(l)).filter(l => l.stub === "opener").map(l => l.file)
    }
    const opened_files = async (n) => {
        for (let i = 0; i < 100 && openers().length < n; i++) await page.waitForTimeout(50)
        return openers()
    }
    const heights = () => page.locator(".snap").evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().height)))
    const strip_h = async () => Math.round((await page.locator("#snapstrip").boundingBox()).height)
    const target = path.join(dir, "egstagram.json")
    page.setDefaultTimeout(3000)
    try {
    await key(page, "Alt+n")
    if ((await dialog()) !== null) await key(page, "Enter")
    const strip_before = await strip_h()
    same("+6 the snapshot shown has a + file button with the key cap of S-f, and no link", ["+ file", "F", 0],
        [(await text_of(".snap.sel .snap-file-btn")).trim(), (await text_of(".snap.sel .snap-file-row .badge")).trim(), await count(".snap-file")])
    await key(page, "Shift+F")
    same("S-f: the dialog of the snapshot's file, empty, in the dialog context", ["snapshot-file", 0, "", "dialog", "file this snapshot points at"],
        [(await dialog()).kind, (await dialog()).id, await field.inputValue(), await text_of("#status-context"), (await text_of("#dialog .label")).trim()])
    await field.fill("  egstagram.json ")
    await key(page, "Enter")
    same("RET: the snapshot points at the file (trimmed), one step, dirty", ["egstagram.json", "undo: set snapshot file", true, null],
        [(await snaps()).by_id[0].file, await undo_title(), (await state()).file.dirty, await dialog()])
    const link = page.locator(`.snap[data-snap="0"] .snap-file`)
    same("the file's name under the thumbnail's name: underlined, a hand, its path in the title; the button is a pencil",
        ["egstagram.json", "underline", "pointer", "egstagram.json · click to open", 1, 0],
        [(await link.textContent()).trim(), await link.evaluate(e => getComputedStyle(e).textDecorationLine), await link.evaluate(e => getComputedStyle(e).cursor),
            await link.getAttribute("title"), await count(".snap.sel .snap-file-btn.edit svg"), await count(".snap.sel .snap-file-btn:not(.edit)")])
    same("the strip keeps its height", strip_before, await strip_h())

    await key(page, "Shift+N")
    same("a new snapshot points at no file; the other keeps its link, and only the one shown has the button", [null, "egstagram.json", 1, 1, 0],
        [(await snaps()).by_id[1].file, (await snaps()).by_id[0].file, await count(".snap-file"), await count(`.snap[data-snap="1"] .snap-file-btn`), await count(`.snap[data-snap="0"] .snap-file-btn`)])
    const h = await heights()
    same("thumbnails with a file and without are as high", [2, true], [h.length, h[0] === h[1]])
    same("and the strip as before", strip_before, await strip_h())

    const was = openers().length
    await link.click()
    await idle(page)
    same("a click on the file's name: the opener is run with it (from the diagrams directory: never saved), told, and that snapshot is not shown",
        [target, `opened ${target}`, 1], [(await opened_files(was + 1))[was], await last_toast(), (await snaps()).current])
    await key(page, "Shift+O")
    same("S-o on a snapshot without a file: only told", ["this snapshot points at no file", was + 1], [await last_toast(), openers().length])
    await page.locator(`.snap[data-snap="1"] .snap-file-btn`).click()
    await idle(page)
    same("+ file of the shown thumbnail: the dialog, empty", ["snapshot-file", 1, ""], [(await dialog()).kind, (await dialog()).id, await field.inputValue()])
    await field.fill("x.md")
    await key(page, "Escape")
    same("ESC: nothing sent", [null, null, "undo: new snapshot"], [await dialog(), (await snaps()).by_id[1].file, await undo_title()])

    await page.locator(`.snap[data-snap="0"] svg`).click()
    await idle(page)
    await key(page, "Shift+O")
    same("S-o on the snapshot shown: its file is opened", [target, 0], [(await opened_files(was + 2))[was + 1], (await snaps()).current])
    await page.locator(".snap.sel .snap-file-btn.edit").click()
    await idle(page)
    same("the pencil: the dialog, filled with the path and selected", ["snapshot-file", "egstagram.json", true],
        [(await dialog()).kind, await field.inputValue(), await field.evaluate(e => e.selectionStart === 0 && e.selectionEnd === e.value.length)])
    await field.fill("   ")
    await key(page, "Enter")
    same("a blank path: no file, the link gone, + file back, one step", [null, 0, "+ file", "undo: set snapshot file"],
        [(await snaps()).by_id[0].file, await count(".snap-file"), (await text_of(".snap.sel .snap-file-btn")).trim(), await undo_title()])
    await key(page, "Control+z")
    same("undo: it points at the file again", ["egstagram.json", 1], [(await snaps()).by_id[0].file, await count(".snap-file")])

    // kept in the file: saved, a new diagram, opened again
    await key(page, "Control+s")
    await field.fill("e2e_snapfile")
    await key(page, "Enter")
    const written = JSON.parse(fs.readFileSync(path.join(dir, "e2e_snapfile.json"), "utf8"))
    same("saved: the snapshot's key file after its name; the other has none", [["id", "name", "file", "elements"], "egstagram.json", ["id", "name", "elements"]],
        [Object.keys(written.snapshots[0]), written.snapshots[0].file, Object.keys(written.snapshots[1])])
    await key(page, "Alt+n")
    same("a new diagram: no file", [null, 0], [(await snaps()).by_id[0].file, await count(".snap-file")])
    await key(page, "Control+o")
    await page.keyboard.type("e2e_snapfile")
    await key(page, "Enter")
    same("opened again: it points at the file, and shows it", ["e2e_snapfile", "egstagram.json", null, "egstagram.json"],
        [(await state()).file.name, (await snaps()).by_id[0].file, (await snaps()).by_id[1].file, (await text_of(`.snap[data-snap="0"] .snap-file`)).trim()])

    // the keybind list: the two keys in the snapshots section
    await key(page, "?")
    const section = page.locator(".kb-sec", { hasText: "snapshots" })
    same("the keybind list: S-f and S-o in the snapshots section", [true, true],
        [(await section.textContent()).includes("file the snapshot shown points at…"), (await section.textContent()).includes("open the snapshot's file in emacs")])
    await key(page, "?")
    } catch (e) {
        check("+6: the checks ran to their end", false, e.message.split("\n")[0])
        if ((await gui()).dialog !== null) await key(page, "Escape")
    }
    page.setDefaultTimeout(30000)
}

// ---- +7: the selection duplicated (weston: "also make shift-d duplicate like the prototype"): S-d grabs ghost copies
{
    const dialog = async () => (await gui()).dialog
    const undo_title = () => page.locator("#undo").getAttribute("title")
    const hint = async () => (await text_of("#status-hint")).trim()
    const bbox = (id) => page.evaluate(i => { const g = document.querySelector(`#diagram g.el[data-id="${i}"]`); if (g === null) return null; const b = g.getBBox(); return [b.x, b.y, b.width, b.height] }, id)
    page.setDefaultTimeout(3000)
    try {
    await key(page, "Alt+n")
    if ((await dialog()) !== null) await key(page, "Enter")
    await key(page, "r")
    await drag(page, [[200, 200], [300, 250], [400, 300]])          // box 1
    await key(page, "r")
    await drag(page, [[600, 200], [700, 250], [800, 300]])          // box 2
    await key(page, "l")
    await drag(page, [[400, 250], [500, 250], [600, 250]])          // line 3, box 1 to box 2
    await key(page, "v")
    await key(page, "a")
    same("+7 three selected, the line on both boxes; the hint names S-d", [[1, 2, 3], 1, 2, "g move · s scale · D duplicate · x delete"],
        [(await state()).canvas.selected, (await state()).canvas.elements[3].from_box, (await state()).canvas.elements[3].to_box, await hint()])
    const box1 = await bbox(1)
    const shown = await count("#diagram g.el")
    await move_to(page, 500, 500)
    await key(page, "Shift+D")
    same("S-d: a grab of copies, the grab context, its hint", [true, true, "grab", true],
        [(await gui()).grab !== null, (await gui()).grab.copies, await text_of("#status-context"), (await hint()).startsWith("grab copies · x/y constrain")])
    await move_to(page, 500, 700)
    {
        const ghost = await bbox(4)
        same("mouse moved: the backend has nothing new", [1, 2, 3], (await state()).canvas.order)
        check("the originals stay where they are, the ghost copies follow the mouse (200 down)", JSON.stringify(await bbox(1)) === JSON.stringify(box1) && ghost !== null
            && Math.abs(ghost[1] - box1[1] - 200) < 0.6 && Math.abs(ghost[0] - box1[0]) < 0.6, `box 1 ${JSON.stringify(await bbox(1))} (was ${JSON.stringify(box1)}), ghost ${JSON.stringify(ghost)}`)
        same("three ghosts more on the canvas, and the selection boxes are theirs", [shown + 3, 3], [await count("#diagram g.el"), await count("#overlay .sel-box")])
    }
    await click_at(page, 500, 700)
    {
        const s = await state()
        same("a click confirms: three copies 200 down, the copies alone selected, the copied line on the copied boxes, one step",
            [[1, 2, 3, 4, 5, 6], [4, 5, 6], 400, 4, 5, "undo: duplicate 3 elements", null, 200],
            [s.canvas.order, s.canvas.selected, s.canvas.elements[4].y, s.canvas.elements[6].from_box, s.canvas.elements[6].to_box, await undo_title(), (await gui()).grab, s.canvas.elements[1].y])
    }
    await key(page, "Control+z")
    same("one undo: the copies are gone, the originals selected again", [[1, 2, 3], [1, 2, 3]], [(await state()).canvas.order, (await state()).canvas.selected])

    await key(page, "Shift+D")
    await move_to(page, 700, 800)
    await key(page, "Escape")
    same("ESC cancels: nothing added, no step", [[1, 2, 3], "undo: select", null], [(await state()).canvas.order, await undo_title(), (await gui()).grab])
    await key(page, "Shift+D")
    await move_to(page, 800, 800)
    await page.mouse.down({ button: "right" })
    await page.mouse.up({ button: "right" })
    await idle(page)
    same("the right button cancels: nothing added", [[1, 2, 3], null], [(await state()).canvas.order, (await gui()).grab])

    await key(page, "Shift+D")
    await key(page, "Enter")
    same("RET where it began: copies on their originals, selected", [[1, 2, 3, 4, 5, 6], [4, 5, 6], 200, 200],
        [(await state()).canvas.order, (await state()).canvas.selected, (await state()).canvas.elements[4].x, (await state()).canvas.elements[4].y])
    await key(page, "Control+z")
    await key(page, "Shift+D")
    await key(page, "x")
    await move_to(page, 1000, 900)
    await key(page, " ")
    {
        const s = await state()
        same("held to x, SPC confirms: the copies only go sideways", [[1, 2, 3, 4, 5, 6], 400, 200, "undo: duplicate 3 elements"],
            [s.canvas.order, s.canvas.elements[4].x, s.canvas.elements[4].y, await undo_title()])
    }
    await key(page, "?")
    same("the keybind list: S-d in the edit section", true, (await page.locator(".kb-sec", { hasText: "edit" }).first().textContent()).includes("duplicate selection and grab the copies"))
    await key(page, "?")
    } catch (e) {
        check("+7: the checks ran to their end", false, e.message.split("\n")[0])
        if ((await gui()).dialog !== null) await key(page, "Escape")
    }
    page.setDefaultTimeout(30000)
}

// ---- +8 (10-Dec weston): "edge grabbers instead of just corner grabbers", "snapping on start point for lines", "scaling (also blender-like)"
{
    const dialog = async () => (await gui()).dialog
    const undo_title = () => page.locator("#undo").getAttribute("title")
    const hint = async () => (await text_of("#status-hint")).trim()
    const rect_of = async (id) => { const b = (await state()).canvas.elements[id]; return [b.x, b.y, b.w, b.h] }
    page.setDefaultTimeout(3000)
    try {
    await key(page, "Alt+n")
    if ((await dialog()) !== null) await key(page, "Enter")
    await key(page, "r")
    await drag(page, [[200, 200], [300, 250], [400, 300]])          // box 1: 200, 200, 200 x 100
    same("+8 a box selected: four corner and four edge handles", [4, 4], [await count("#overlay rect.handle.corner"), await count("#overlay rect.handle.edge")])
    // the east edge's handle is a bar just outside the right side (6 / 2 + 7 out)
    await drag(page, [[410, 250], [440, 260], [460, 270]])
    near("the east edge dragged 50 right: only wider", [200, 200, 250, 100], await rect_of(1))
    await drag(page, [[325, 190], [325, 170], [325, 150]])
    near("the north edge dragged 40 up: only taller, the bottom stays", [200, 160, 250, 140], await rect_of(1))
    same("an edge drag is one resize step", "undo: resize box", await undo_title())
    await click_at(page, 200, 230)   // the box's left side: a press on its border still selects (and would move) it
    same("a press on the border's middle is the box, not a handle", [[1], [200, 160, 250, 140]], [(await state()).canvas.selected, await rect_of(1)])

    // a line drawn from 10 inside the box's right side: its start snaps onto the outline
    await key(page, "l")
    await drag(page, [[440, 230], [600, 230], [700, 230]])
    {
        const line = (await state()).canvas.elements[2]
        same("a line's start put 10 inside a box: on it, snapped onto its right side", [1, 450, 230], [line.from_box, line.p0.x, line.p0.y])
    }
    await key(page, "Control+z")

    // s scales the selection about its middle (325, 230) by how much further the mouse is than when s was pressed
    await click_at(page, 200, 230)
    await move_to(page, 375, 230)
    same("the hint names s", true, (await hint()).includes("s scale"))
    await key(page, "s")
    same("s: the grab context, a scale, its hint", ["grab", true, true], [await text_of("#status-context"), (await gui()).grab.scale, (await hint()).startsWith("scale · x/y constrain")])
    await move_to(page, 425, 230)
    near("mid scale: the backend's box is as it was", [200, 160, 250, 140], await rect_of(1))
    same("mid scale: a guide from the middle to the mouse", true, (await count("#overlay line.handle-guide")) >= 1)
    await click_at(page, 425, 230)
    near("a click confirms: twice the size about its middle", [75, 90, 500, 280], await rect_of(1))
    same("one step, the box still selected", ["undo: scale 1 element", [1]], [await undo_title(), (await state()).canvas.selected])
    await key(page, "Control+z")
    near("undo: back", [200, 160, 250, 140], await rect_of(1))
    await move_to(page, 375, 230)
    await key(page, "s")
    await key(page, "y")
    await move_to(page, 425, 230)
    await key(page, "Enter")
    near("held to y: only taller", [200, 90, 250, 280], await rect_of(1))
    await key(page, "Control+z")
    await key(page, "s")
    await move_to(page, 600, 230)
    await key(page, "Escape")
    same("ESC cancels: nothing changed, no step", [[200, 160, 250, 140], "undo: select", null], [await rect_of(1), await undo_title(), (await gui()).grab])
    } catch (e) {
        check("+8: the checks ran to their end", false, e.message.split("\n")[0])
        if ((await gui()).dialog !== null) await key(page, "Escape")
    }
    page.setDefaultTimeout(30000)
}

// ---- ?open=<name>: what the launcher (app/diagrammer) opens a window on
{
    const dialog_kind = (p) => p.evaluate(() => { const d = globalThis.__diagrammer.gui().dialog; return d === null ? null : [d.kind, d.then] })
    // unsaved work first: a new diagram with a box in it
    const work = await open_page(context, url, errors)
    if ((await dialog_kind(work)) !== null) await key(work, "Escape")
    await key(work, "Alt+n")
    await idle(work)
    if ((await dialog_kind(work)) !== null) { await key(work, "Enter"); await idle(work) }
    await key(work, "r")
    await drag(work, [[100, 100], [160, 140], [220, 180]])
    await idle(work)
    same("?open: there is unsaved work to begin with", true, (await state()).file.dirty)
    await work.close()

    const a = await open_page(context, `${url}/?open=egstagram`, errors)
    same("?open with unsaved work: the discard question, for that file", [["discard", "file"], true],
        [await dialog_kind(a), (await a.locator("#dialog-text").textContent()).includes("open egstagram")])
    same("?open: the query is taken off the address", "", await a.evaluate(() => location.search))
    await key(a, "Enter")
    await idle(a)
    same("?open, discarded: the file is open, not dirty", ["egstagram", false, null], [(await state()).file.name, (await state()).file.dirty, await dialog_kind(a)])
    await a.close()

    const b = await open_page(context, `${url}/?open=egstagram`, errors)
    same("?open on the file that is open: nothing asked, nothing changed", [null, "egstagram"], [await dialog_kind(b), (await state()).file.name])
    await b.close()

    const c = await open_page(context, `${url}/?open=e2e_drawing`, errors)
    same("?open with nothing unsaved: opened straight away", [null, "e2e_drawing", false], [await dialog_kind(c), (await state()).file.name, (await state()).file.dirty])
    same("?open: the page shows it", "e2e_drawing.json", await c.locator("#file-name").textContent())
    await c.close()
}

// ---- a reload of the page with the open diagram's file changed on disk and unsaved work here: asked first (10-Dec weston:
// "reloading the page should reload the diagram data from disk"). The reload that loads the file again is test_server.mjs's:
// a load of a file changed under the server cannot replay. The file is put back after, so this run's log replays
{
    const dialog_kind = (p) => p.evaluate(() => { const d = globalThis.__diagrammer.gui().dialog; return d === null ? null : [d.kind, d.then, d.name] })
    const file = path.join(dir, "e2e_drawing.json")
    same("reload: e2e_drawing is open, nothing unsaved", ["e2e_drawing", false], [(await state()).file.name, (await state()).file.dirty])
    const quiet = await open_page(context, url, errors)
    same("a reload with the file as it was: nothing asked", null, await dialog_kind(quiet))
    await key(quiet, "r")
    await drag(quiet, [[1300, 700], [1350, 750], [1400, 800]])
    await idle(quiet)
    await quiet.close()
    const bytes = fs.readFileSync(file)
    fs.writeFileSync(file, bytes.toString().replace(/\n$/, "\n\n"))
    const b = await open_page(context, url, errors)
    same("changed on disk with unsaved work: the discard question, for that file", [["discard", "file", "e2e_drawing"], true], [await dialog_kind(b), (await state()).file.dirty])
    await key(b, "Escape")
    await idle(b)
    same("kept: the unsaved work stays", [null, true], [await dialog_kind(b), (await state()).file.dirty])
    await b.close()
    fs.writeFileSync(file, bytes)
}

same("no page error and no console error", [], errors)
await browser.close()
console.log(`\n${n - failed}/${n} passed`)
process.exit(failed === 0 ? 0 : 1)

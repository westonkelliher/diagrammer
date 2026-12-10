// created: 2026-12-09, last_edited: 2026-12-10, author: claude
// note: not reviewed by weston. The routes of server.ts without a browser: a server of its own on a free port, a
// scratch diagrams directory (a temp dir with a copy of the v1 fixture), its session log in the temp dir too.
// Checks the health route, the page's files, every one of the 33 events, what is refused, the files written and
// read, pictures exported and a line's file opened (chrome and the terminal are the stubs of e2e/stubs: no browser
// and no window is started), and that the session log replays under ceb. Prints PASS/FAIL per check; exits 1 on a failure.
// +6 (a snapshot's file: set_snapshot_file, open_snapshot_file) and +7 (duplicate_selection): their routes, below.
// usage: node test_server.mjs
import { spawn, spawnSync } from "node:child_process"
import fs from "node:fs"
import net from "node:net"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const APP = path.dirname(fileURLToPath(import.meta.url))
const BACKEND = path.join(path.dirname(APP), "backend")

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

function port_is_free(port) {
    return new Promise(resolve => {
        const s = net.createServer()
        s.once("error", () => resolve(false))
        s.listen(port, "127.0.0.1", () => s.close(() => resolve(true)))
    })
}

// ---- a server of its own
const work = fs.mkdtempSync(path.join(os.tmpdir(), "dg-server-test."))
const dir = path.join(work, "diagrams")
const logs = path.join(work, "logs")
fs.mkdirSync(dir)
fs.copyFileSync(path.join(BACKEND, "fixtures", "v1_egstagram.json"), path.join(dir, "egstagram.json"))
fs.writeFileSync(path.join(dir, "notes.json"), `{"hello": "not a diagram"}`)

let port = 0
for (let p = 42300; p < 42400; p++) {
    if (await port_is_free(p)) { port = p; break }
}
if (port === 0) { console.log("no free port from 42300 to 42399"); process.exit(2) }
const url = `http://127.0.0.1:${port}`
// what the stubs were run with: one JSON line each
const stub_log = path.join(work, "stubs.log")
const stubs = () => fs.existsSync(stub_log) ? fs.readFileSync(stub_log, "utf8").trim().split("\n").map(l => JSON.parse(l)) : []
const server = spawn("node", [path.join(APP, "server.ts")], {
    env: { ...process.env, PORT: String(port), DIAGRAMS_DIR: dir, LOG_DIR: logs, STUB_LOG: stub_log,
        DIAGRAMMER_CHROME: path.join(APP, "e2e", "stubs", "chrome_stub.mjs"), DIAGRAMMER_OPENER: path.join(APP, "e2e", "stubs", "opener_stub.sh") },
    stdio: ["ignore", "pipe", "pipe"],
})
let server_out = ""
server.stdout.on("data", d => { server_out += d })
server.stderr.on("data", d => { server_out += d })

// whatever ends this script, the server it started is stopped and its scratch directory removed
process.on("exit", () => {
    server.kill()
    fs.rmSync(work, { recursive: true, force: true })
})
function finish(code) {
    process.exit(code)
}

let up = false
for (let i = 0; i < 100 && !up; i++) {
    try {
        const r = await fetch(`${url}/health`)
        up = r.ok
    } catch {
        await new Promise(r => setTimeout(r, 100))
    }
}
if (!up) { console.log(`the server did not come up:\n${server_out}`); finish(2) }

// an event: the status and the body
async function event(name, args) {
    const init = { method: "POST", headers: { "content-type": "application/json" } }
    if (args !== undefined) init.body = JSON.stringify(args)
    const res = await fetch(`${url}/events/${name}`, init)
    return { status: res.status, body: await res.json() }
}
const vsj = async () => (await event("page_load")).body.ok
const op_at = (patch, at) => patch.find(op => op.path === at)

// ---- health and the page's files
{
    const health = await (await fetch(`${url}/health`)).json()
    same("health: ok, named, with its pid and the diagrams directory", [true, "diagrammer-v2", server.pid, port, dir], [health.ok, health.app, health.pid, health.port, health.diagrams_dir])
    const index = await fetch(`${url}/`)
    same("GET /: the page", [200, true, true], [index.status, index.headers.get("content-type").startsWith("text/html"), (await index.text()).includes(`id="canvas"`)])
    const theme = await fetch(`${url}/theme.css`)
    same("GET /theme.css", [200, true, true], [theme.status, theme.headers.get("content-type").startsWith("text/css"), (await theme.text()).includes("--surfaceRaised")])
    const css = await fetch(`${url}/app.css`)
    same("GET /app.css: no color written in it (colors are the theme's)", [200, null], [css.status, (await css.text()).match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/)])
    const js = await fetch(`${url}/app.js`)
    same("GET /app.js: the bundle", [200, true], [js.status, js.headers.get("content-type").startsWith("text/javascript")])
    for (const file of ["DMSans-Regular.ttf", "DMSans-Bold.ttf"]) {
        const font = await fetch(`${url}/fonts/dm-sans/${file}`)
        same(`GET /fonts/dm-sans/${file}`, [200, "font/ttf", true], [font.status, font.headers.get("content-type"), (await font.arrayBuffer()).byteLength > 40000])
    }
    same("GET of anything else: 404", [404, 404, 404], [(await fetch(`${url}/server.ts`)).status, (await fetch(`${url}/..%2fserver.ts`)).status, (await fetch(`${url}/events/undo`)).status])
}

// ---- the 24 events of the core and +2, each through its route (the five of +3 are further down)
{
    const loaded = await event("page_load")
    same("page_load: the full vsj", [200, ["file", "history", "snapshots", "palette", "tools", "canvas", "diagrams", "notif"]], [loaded.status, Object.keys(loaded.body.ok)])
    same("a new diagram at boot", [null, [], "move"], [loaded.body.ok.file.name, loaded.body.ok.canvas.order, loaded.body.ok.tools.tool])

    const box = await event("add_box", { x: 100, y: 100, w: 200, h: 100 })
    same("add_box: answered with the diff", [200, "add", "box", [1]],
        [box.status, op_at(box.body.ok, "/canvas/elements/1").op, op_at(box.body.ok, "/canvas/elements/1").value.type, op_at(box.body.ok, "/canvas/selected").value])
    const line = await event("add_line", { p0: { x: 400, y: 100 }, p3: { x: 600, y: 300 } })
    same("add_line", [200, "line"], [line.status, op_at(line.body.ok, "/canvas/elements/2").value.type])
    const tool = await event("take_tool", { tool: "brush" })
    same("take_tool", [200, "brush"], [tool.status, op_at(tool.body.ok, "/tools/tool").value])
    const color = await event("pick_color", { index: 1 })
    same("pick_color", [200, "#ffffff"], [color.status, op_at(color.body.ok, "/palette/current").value])
    const brush = await event("add_brush", { points: [[10, 10], [20, 30], [40, 35]] })
    same("add_brush: in the color in hand", [200, "#ffffff"], [brush.status, op_at(brush.body.ok, "/canvas/elements/3").value.color])
    const text = await event("add_text", { x: 300, y: 500, text: "hi" })
    same("add_text", [200, "hi"], [text.status, op_at(text.body.ok, "/canvas/elements/4").value.text])
    const sel = await event("select", { ids: [1], mode: "set" })
    same("select", [200, [1]], [sel.status, op_at(sel.body.ok, "/canvas/selected").value])
    const touching = await event("select_touching", { x: 350, y: 50, w: 300, h: 300, mode: "add" })
    same("select_touching", [200, [1, 2]], [touching.status, op_at(touching.body.ok, "/canvas/selected").value])
    const all = await event("select_all")
    same("select_all (no body)", [200, [1, 2, 3, 4]], [all.status, op_at(all.body.ok, "/canvas/selected").value])
    const moved = await event("move_selection", { dx: 10, dy: 20 })
    same("move_selection", [200, 110, 120], [moved.status, op_at(moved.body.ok, "/canvas/elements/1/x").value, op_at(moved.body.ok, "/canvas/elements/1/y").value])
    const resized = await event("resize_box", { id: 1, x: 110, y: 120, w: 300, h: 150 })
    same("resize_box", [200, 300], [resized.status, op_at(resized.body.ok, "/canvas/elements/1/w").value])
    const point = await event("set_line_point", { id: 2, point: "p3", x: 700, y: 400 })
    same("set_line_point", [200, 700], [point.status, op_at(point.body.ok, "/canvas/elements/2/p3/x").value])
    const retext = await event("set_text", { id: 4, text: "hello" })
    same("set_text", [200, "hello"], [retext.status, op_at(retext.body.ok, "/canvas/elements/4/text").value])
    const undone = await event("undo")
    same("undo", [200, "hi"], [undone.status, op_at(undone.body.ok, "/canvas/elements/4/text").value])
    const redone = await event("redo")
    same("redo", [200, "hello"], [redone.status, op_at(redone.body.ok, "/canvas/elements/4/text").value])
    const snap = await event("new_snapshot")
    same("new_snapshot", [200, [0, 1], 1], [snap.status, op_at(snap.body.ok, "/snapshots/order").value, op_at(snap.body.ok, "/snapshots/current").value])
    const removed = await event("delete_selection")
    same("delete_selection (nothing selected in the new snapshot): an empty diff", [200, []], [removed.status, removed.body.ok])
    const back = await event("select_snapshot", { id: 0 })
    same("select_snapshot", [200, 0], [back.status, op_at(back.body.ok, "/snapshots/current").value])
}

// ---- what is refused
{
    const before = await vsj()
    const bad = await event("take_tool", { tool: "hammer" })
    same("an err of the backend is a bug: 500 and { err }", [500, true], [bad.status, typeof bad.body.err === "string"])
    same("an err changes nothing", before, await vsj())
    same("no such event: 404", 404, (await event("erase_everything", {})).status)
    same("the receivers, the boot event and the reads are not routes", [404, 404, 404, 404, 404, 404, 404, 404, 404],
        [(await event("saved", { path: "/tmp/x", error: null })).status, (await event("diagrams_listed", { files: [], error: null })).status,
            (await event("exported", { path: "/tmp/x.png", error: null })).status, (await event("pointed_file_opened", { path: "/tmp/x", error: null })).status,
            (await event("startup", { dir: "/tmp" })).status, (await event("get_full_vsj")).status, (await event("get_pending_diff")).status,
            (await event("export_path", { format: "png" })).status, (await event("pointed_file", { id: 2 })).status])
    const not_json = await fetch(`${url}/events/add_box`, { method: "POST", body: "{x: 1" })
    same("a body that is not JSON: 400", 400, not_json.status)
    const not_object = await fetch(`${url}/events/add_box`, { method: "POST", body: "[1, 2]" })
    same("a body that is not an object: 400", 400, not_object.status)
}

// ---- files: save, save as, list, load (the fixture pattern), new
{
    const unsaved = await event("save")
    same("save before a name: told, nothing written", ["no file yet: save as", "info", ["egstagram.json", "notes.json"]],
        [op_at(unsaved.body.ok, "/notif/text").value, (await vsj()).notif.kind, fs.readdirSync(dir).sort()])
    const saved = await event("save_as", { name: "first" })
    const file = path.join(dir, "first.json")
    same("save_as: written, named, not dirty, told", [true, file, false, `saved ${file}`, "done"],
        [fs.existsSync(file), op_at(saved.body.ok, "/file/path").value, op_at(saved.body.ok, "/file/dirty").value, op_at(saved.body.ok, "/notif/text").value, (await vsj()).notif.kind])
    const written = JSON.parse(fs.readFileSync(file, "utf8"))
    same("the file: a version 2 diagram with both snapshots", ["diagrammer", 2, 2], [written.format, written.version, written.snapshots.length])
    same("no temporary file is left", ["egstagram.json", "first.json", "notes.json"], fs.readdirSync(dir).sort())
    const bad_name = await event("save_as", { name: "../escape" })
    same("save_as with a name that is no file name: told, nothing written", [200, "not a file name: ../escape", false],
        [bad_name.status, op_at(bad_name.body.ok, "/notif/text").value, fs.existsSync(path.join(work, "escape.json"))])

    await event("add_box", { x: 0, y: 0, w: 50, h: 50 })
    const again = await event("save")
    same("save: the file is written again", [false, true], [op_at(again.body.ok, "/file/dirty").value, fs.readFileSync(file, "utf8") !== JSON.stringify(written)])

    const listed = await event("list_diagrams")
    const files = op_at(listed.body.ok, "/diagrams/files").value
    same("list_diagrams: the json files of the directory, newest first", [dir, "first", ["egstagram", "first", "notes"]],
        [op_at(listed.body.ok, "/diagrams/dir").value, files[0].name, files.map(f => f.name).sort()])

    const fresh = await event("new_diagram")
    same("new_diagram", [200, null, []], [fresh.status, (await vsj()).file.name, (await vsj()).canvas.order])

    const loaded = await event("load_diagram", { name: "first" })
    const now = await vsj()
    same("load_diagram by name: what was saved", [200, "first", file, false, 5, [0, 1]], [loaded.status, now.file.name, now.file.path, now.file.dirty, now.canvas.order.length, now.snapshots.order])
    const v1 = await event("load_diagram", { name: "egstagram" })
    same("load_diagram: a version 1 file", [200, "egstagram", 2], [v1.status, (await vsj()).file.name, (await vsj()).snapshots.order.length])
    const not_diagram = await event("load_diagram", { name: "notes" })
    same("load_diagram of a file that is no diagram: told, nothing else changes", [200, true, "danger", "egstagram"],
        [not_diagram.status, op_at(not_diagram.body.ok, "/notif/text").value.startsWith("cannot open notes"), (await vsj()).notif.kind, (await vsj()).file.name])
    const missing = await event("load_diagram", { name: "gone" })
    same("load_diagram of a file that is not there: 500 and { err }", [500, true], [missing.status, missing.body.err.includes("cannot read")])
    const escape = await event("load_diagram", { name: "../../etc/passwd" })
    same("load_diagram of a path: refused before anything is read", [500, true], [escape.status, escape.body.err.includes("not a file name")])
    same("the v1 file was not written to", fs.readFileSync(path.join(BACKEND, "fixtures", "v1_egstagram.json"), "utf8"), fs.readFileSync(path.join(dir, "egstagram.json"), "utf8"))
}

// ---- +3: a line's label and file, the whole line swung, pictures, the file opened (the five events)
{
    await event("new_diagram")
    const first = await vsj()
    same("a new diagram has the ten colors", [10, "#000000", "#ffffff", "#cfe0fc"], [first.palette.colors.length, first.palette.colors[0], first.palette.colors[1], first.palette.colors[9]])
    await event("add_line", { p0: { x: 100, y: 100 }, p3: { x: 400, y: 100 } })
    const drawn = (await vsj()).canvas.elements[1]
    same("add_line: a line points at no file", [null, ""], [drawn.file, drawn.label])

    const swung = await event("swing_line", { id: 1, end: "p3", x: 100, y: 400 })
    const turned = (await vsj()).canvas.elements[1]
    same("swing_line: the whole line turns about its other end, one step", [200, { x: 100, y: 100 }, { x: 100, y: 200 }, { x: 100, y: 300 }, { x: 100, y: 400 }, "swing line"],
        [swung.status, turned.p0, turned.c1, turned.c2, turned.p3, (await vsj()).history.undo_label])

    const labelled = await event("set_label", { id: 1, text: "  reads\nfrom " })
    same("set_label: trimmed, on one line", [200, "reads from"], [labelled.status, (await vsj()).canvas.elements[1].label])
    const target = path.join(dir, "notes.json")
    const pointed = await event("set_file", { id: 1, path: " notes.json " })
    same("set_file: the path as it was typed, trimmed", [200, "notes.json"], [pointed.status, (await vsj()).canvas.elements[1].file])

    const opened = await event("open_pointed_file", { id: 1 })
    // the opener is started and left to itself (a terminal stays open): its line comes a moment later
    for (let i = 0; i < 100 && stubs().filter(s => s.stub === "opener").length === 0; i++) await new Promise(r => setTimeout(r, 50))
    same("open_pointed_file: the opener is run with the file, from the diagrams directory (never saved), and the page is told",
        [200, `opened ${target}`, [{ stub: "opener", file: target }]], [opened.status, op_at(opened.body.ok, "/notif/text").value, stubs().filter(s => s.stub === "opener")])
    await event("set_file", { id: 1, path: "gone/nowhere.txt" })
    const gone = await event("open_pointed_file", { id: 1 })
    await new Promise(r => setTimeout(r, 300))
    same("open_pointed_file of a file that is not there: told, nothing is run", [200, `no such file: ${path.join(dir, "gone", "nowhere.txt")}`, "danger", 1],
        [gone.status, op_at(gone.body.ok, "/notif/text").value, (await vsj()).notif.kind, stubs().filter(s => s.stub === "opener").length])
    await event("set_file", { id: 1, path: "" })
    const none = await event("open_pointed_file", { id: 1 })
    same("set_file with nothing: no file; open_pointed_file then only tells", [null, "this line points at no file", 1],
        [(await vsj()).canvas.elements[1].file, op_at(none.body.ok, "/notif/text").value, stubs().filter(s => s.stub === "opener").length])
    await event("set_file", { id: 1, path: "notes.json" })

    // pictures: the svg is written as it is, the png is that svg rastered by chrome (here: the stub)
    const before = await vsj()
    const svg_file = path.join(dir, "exports", "untitled.snapshot_0.svg")
    const png_file = path.join(dir, "exports", "untitled.snapshot_0.png")
    const as_svg = await event("export", { format: "svg", paper: "#f2f2f2" })
    same("export svg: written under exports/, told", [200, `exported ${svg_file}`, true], [as_svg.status, op_at(as_svg.body.ok, "/notif/text").value, fs.existsSync(svg_file)])
    const svg = fs.readFileSync(svg_file, "utf8")
    same("the svg: the page's size, the font inside it (both weights), the paper, the label underlined",
        [true, 2, true, true, true],
        [svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900"`), svg.split("@font-face").length - 1,
            svg.includes("data:font/ttf;base64,"), svg.includes(`fill="#f2f2f2"`), /<text[^>]*text-decoration="underline"[^>]*>reads from</.test(svg)])
    same("the svg: no hit target, no data-id (nothing of the application)", [false, false], [svg.includes(`class="hit"`), svg.includes("data-id")])
    const as_png = await event("export", { format: "png", paper: "#f2f2f2" })
    const png = fs.readFileSync(png_file)
    const chrome = stubs().filter(s => s.stub === "chrome")
    same("export png: written under exports/, told; a png of 1600 x 900", [200, `exported ${png_file}`, "89504e470d0a1a0a", 1600, 900],
        [as_png.status, op_at(as_png.body.ok, "/notif/text").value, png.subarray(0, 8).toString("hex"), png.readUInt32BE(16), png.readUInt32BE(20)])
    same("export png: chrome was run once, headless, in a window as wide as the page and higher (its screenshot is cut to the page), on the same svg", [1, true, true, true, true, svg],
        [chrome.length, chrome[0].args.includes("--headless=new"), chrome[0].w === 1600 && chrome[0].h > 900, chrome[0].args.includes("--force-device-scale-factor=1"),
            chrome[0].args.includes("--hide-scrollbars"), chrome[0].svg])
    same("export: only the two pictures are in exports/ (no temporary file)", ["untitled.snapshot_0.png", "untitled.snapshot_0.svg"], fs.readdirSync(path.join(dir, "exports")).sort())
    const after = await vsj()
    same("an export is no step and changes nothing but the notif", [before.history, before.canvas, before.file], [after.history, after.canvas, after.file])
    const bad = await event("export", { format: "gif", paper: "#f2f2f2" })
    same("export of a format that is none: 500 and { err }", [500, true], [bad.status, bad.body.err.includes("format must be svg or png")])

    await event("save_as", { name: "pointed" })
    const file = JSON.parse(fs.readFileSync(path.join(dir, "pointed.json"), "utf8"))
    same("the file keeps the line's file, and the ten colors", ["notes.json", 10], [file.snapshots[0].elements[0].file, file.palette.length])
    fs.copyFileSync(path.join(BACKEND, "fixtures", "empty_v2.json"), path.join(dir, "two.json"))
    await event("load_diagram", { name: "two" })
    same("a file saved with two colors opens with two", ["#000000", "#ffffff"], (await vsj()).palette.colors)
    const listed = op_at((await event("list_diagrams")).body.ok, "/diagrams/files").value
    same("list_diagrams: exports/ is not a diagram", ["egstagram", "first", "notes", "pointed", "two"], listed.map(f => f.name).sort())
}

// ---- the follow-up: a line made straight, the palette changed, an end on the nearest border
{
    await event("new_diagram")
    await event("add_box", { x: 200, y: 200, w: 400, h: 300 })
    await event("add_line", { p0: { x: 900, y: 350 }, p3: { x: 620, y: 350 } })
    await event("add_line", { p0: { x: 900, y: 450 }, p3: { x: 400, y: 350 } })
    const els = (await vsj()).canvas.elements
    same("add_line: an end 20px outside a box is on it, an end in the middle of it is free", [1, null], [els[2].to_box, els[3].to_box])
    await event("set_line_point", { id: 2, point: "c1", x: 800, y: 200 })
    const straightened = await event("straighten_line", { id: 2 })
    const line = (await vsj()).canvas.elements[2]
    // (09-Dec: line 2's head, 20 outside the box's right side, was seated 6 into it when drawn: p3 594, 350)
    same("straighten_line: the control points of a line just drawn, the ends and the box kept, one step", [200, { x: 798, y: 350 }, { x: 696, y: 350 }, { x: 594, y: 350 }, 1, "straighten line"],
        [straightened.status, line.c1, line.c2, line.p3, line.to_box, (await vsj()).history.undo_label])
    const again = await event("straighten_line", { id: 2 })
    same("straighten_line of a straight line: answered, nothing to patch", [200, []], [again.status, again.body.ok])
    const not_a_line = await event("straighten_line", { id: 1 })
    same("straighten_line of a box: 500 and { err }", [500, true], [not_a_line.status, typeof not_a_line.body.err === "string"])

    const added = await event("add_color", { hex: "#ff8800" })
    same("add_color: last in the palette and in hand, one step", [200, 11, "#ff8800", "#ff8800", "add color"],
        [added.status, (await vsj()).palette.colors.length, (await vsj()).palette.colors[10], (await vsj()).palette.current, (await vsj()).history.undo_label])
    const changed = await event("change_color", { index: 10, hex: "#11223380" })
    same("change_color: the swatch and the color in hand", [200, "#11223380", "#11223380", "change color"],
        [changed.status, (await vsj()).palette.colors[10], (await vsj()).palette.current, (await vsj()).history.undo_label])
    const removed = await event("remove_color", { index: 10 })
    same("remove_color: gone, the first color in hand", [200, 10, "#000000", "remove color"],
        [removed.status, (await vsj()).palette.colors.length, (await vsj()).palette.current, (await vsj()).history.undo_label])
    const bad_hex = await event("add_color", { hex: "#FF8800" })
    const bad_index = await event("change_color", { index: 10, hex: "#ff8800" })
    same("what is no Hex, and a swatch that is not there: 500 and { err }", [500, 500, 10], [bad_hex.status, bad_index.status, (await vsj()).palette.colors.length])
    fs.copyFileSync(path.join(BACKEND, "fixtures", "empty_v2.json"), path.join(dir, "two.json"))
    await event("load_diagram", { name: "two" })
    await event("remove_color", { index: 0 })
    const only = await event("remove_color", { index: 0 })
    same("remove_color of the only color: told, not removed", [200, "the palette needs at least one color", ["#ffffff"]],
        [only.status, op_at(only.body.ok, "/notif/text").value, (await vsj()).palette.colors])
}

// ---- 09-Dec: a snapshot deleted (weston: "make sure we can delete a snapshot")
{
    await event("new_diagram")
    const last = await event("delete_snapshot", { id: 0 })
    same("delete_snapshot of the last snapshot: told, it stays", [200, "the last snapshot cannot be deleted", [0]],
        [last.status, op_at(last.body.ok, "/notif/text").value, (await vsj()).snapshots.order])
    await event("new_snapshot")
    const deleted = await event("delete_snapshot", { id: 1 })
    same("delete_snapshot: gone, its neighbour shown, one step", [200, [0], 0, "delete snapshot"],
        [deleted.status, (await vsj()).snapshots.order, (await vsj()).snapshots.current, (await vsj()).history.undo_label])
    const none = await event("delete_snapshot", { id: 7 })
    same("delete_snapshot of no such snapshot: 500 and { err }", [500, true], [none.status, typeof none.body.err === "string"])
}

// ---- +6, a snapshot points at a file (weston: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)")
{
    await event("new_diagram")
    await event("new_snapshot")
    const target = path.join(dir, "notes.json")
    const set = await event("set_snapshot_file", { id: 0, path: " notes.json " })
    same("set_snapshot_file: the path as it was typed, trimmed, of a snapshot not shown; one step", [200, "notes.json", 1, "set snapshot file"],
        [set.status, op_at(set.body.ok, "/snapshots/by_id/0/file").value, (await vsj()).snapshots.current, (await vsj()).history.undo_label])
    const again = await event("set_snapshot_file", { id: 0, path: "notes.json" })
    same("set_snapshot_file where it points already: answered, nothing to patch", [200, []], [again.status, again.body.ok])
    const was = stubs().filter(s => s.stub === "opener").length
    const opened = await event("open_snapshot_file", { id: 0 })
    for (let i = 0; i < 100 && stubs().filter(s => s.stub === "opener").length === was; i++) await new Promise(r => setTimeout(r, 50))
    same("open_snapshot_file: the opener is run with the file, from the diagrams directory (never saved), and the page is told; the snapshot shown stays",
        [200, `opened ${target}`, { stub: "opener", file: target }, 1],
        [opened.status, op_at(opened.body.ok, "/notif/text").value, stubs().filter(s => s.stub === "opener")[was], (await vsj()).snapshots.current])
    await event("set_snapshot_file", { id: 0, path: "gone/nowhere.txt" })
    const gone = await event("open_snapshot_file", { id: 0 })
    await new Promise(r => setTimeout(r, 300))
    same("open_snapshot_file of a file that is not there: told, nothing is run", [200, `no such file: ${path.join(dir, "gone", "nowhere.txt")}`, "danger", was + 1],
        [gone.status, op_at(gone.body.ok, "/notif/text").value, (await vsj()).notif.kind, stubs().filter(s => s.stub === "opener").length])
    const none = await event("open_snapshot_file", { id: 1 })
    same("open_snapshot_file of a snapshot without a file: only told", [200, "this snapshot points at no file", "info", was + 1],
        [none.status, op_at(none.body.ok, "/notif/text").value, (await vsj()).notif.kind, stubs().filter(s => s.stub === "opener").length])
    const cleared = await event("set_snapshot_file", { id: 0, path: "  " })
    same("set_snapshot_file with nothing: no file", [200, null], [cleared.status, (await vsj()).snapshots.by_id[0].file])
    await event("set_snapshot_file", { id: 0, path: "notes.json" })
    await event("save_as", { name: "snapfile" })
    const file = JSON.parse(fs.readFileSync(path.join(dir, "snapfile.json"), "utf8"))
    same("the file keeps the snapshot's file, after its name; a snapshot without one has no such key", [["id", "name", "file", "elements"], "notes.json", ["id", "name", "elements"]],
        [Object.keys(file.snapshots[0]), file.snapshots[0].file, Object.keys(file.snapshots[1])])
    await event("new_diagram")
    await event("load_diagram", { name: "snapfile" })
    same("opened again, it points there still", "notes.json", (await vsj()).snapshots.by_id[0].file)
    const bad = await event("set_snapshot_file", { id: 9, path: "a.md" })
    const bad_open = await event("open_snapshot_file", { id: 9 })
    same("a snapshot that is not there: 500 and { err }", [500, 500], [bad.status, bad_open.status])
    same("what open_snapshot_file sends is no route", 404, (await event("snapshot_file", { id: 0 })).status)
}

// ---- +7, the selection duplicated (weston: "also make shift-d duplicate like the prototype")
{
    await event("new_diagram")
    await event("add_box", { x: 100, y: 100, w: 200, h: 100 })
    const dup = await event("duplicate_selection", { dx: 0, dy: 300 })
    const now = await vsj()
    same("duplicate_selection: a copy, taken that far, alone selected, one step", [200, [1, 2], 400, [2], "duplicate 1 element"],
        [dup.status, now.canvas.order, now.canvas.elements[2].y, now.canvas.selected, now.history.undo_label])
    await event("select", { ids: [], mode: "set" })
    const nothing = await event("duplicate_selection", { dx: 10, dy: 10 })
    same("duplicate_selection with nothing selected: nothing to patch", [200, []], [nothing.status, nothing.body.ok])
    await event("select", { ids: [1], mode: "set" })
    const bad = await event("duplicate_selection", { dx: "far", dy: 0 })
    same("duplicate_selection of a shift that is no number: 500 and { err }", [500, [1, 2]], [bad.status, (await vsj()).canvas.order])
}

// ---- the session log
{
    const names = fs.readdirSync(logs).filter(f => f.endsWith(".ces"))
    same("one session log", 1, names.length)
    const log = path.join(logs, names[0])
    const lines = fs.readFileSync(log, "utf8").split("\n")
    const calls = lines.filter(l => l.startsWith("Gui."))
    same("the log starts with the boot event", `Gui.startup {"dir":${JSON.stringify(dir)}}`, calls[0])
    const save_as = calls.findIndex(l => l.startsWith("Gui.save_as "))
    same("a sender's line comes before its receiver's", [true, true], [save_as >= 0, calls[save_as + 1].startsWith("Gui.saved ")])
    same("a listing is answered in the log too", true, calls.some(l => l.startsWith("Gui.diagrams_listed ")))
    const exported = calls.findIndex(l => l.startsWith("Gui.export "))
    const opened = calls.findIndex(l => l.startsWith("Gui.open_pointed_file "))
    same("an export and an opened file are answered in the log too", [true, true], [calls[exported + 1].startsWith("Gui.exported "), calls[opened + 1].startsWith("Gui.pointed_file_opened ")])
    const snap_opened = calls.findIndex(l => l.startsWith("Gui.open_snapshot_file "))
    same("a snapshot's file opened is answered in the log too", [true, true], [snap_opened >= 0, calls[snap_opened + 1].startsWith("Gui.pointed_file_opened ")])
    same("load_diagram is logged with the path and the hash", true, calls.some(l => /^Gui\.load_diagram \{"diagram_fixture":".*first\.json","hash":"[0-9a-f]{64}"\}$/.test(l)))
    same("a call that erred is a comment, with its err", [false, true], [calls.some(l => l.includes("hammer")), lines.some(l => l.startsWith("# Gui.take_tool") && l.includes("hammer"))])
    const replay = spawnSync("ceb", ["--test", ".", "--script", log], { cwd: BACKEND, encoding: "utf8" })
    check(`the log replays under ceb (${calls.length} calls)`, replay.status === 0, (replay.stdout + replay.stderr).split("\n").filter(l => !l.startsWith("ok")).slice(0, 5).join("\n  "))
}

// ---- 10-Dec (weston: "reloading the page should reload the diagram data from disk cus sometimes i edit the json on disk"): a page
// load finds the open diagram's file changed on disk and loads it again; with unsaved work it says so (disk_changed) and loads nothing.
// After the replay above: a file changed under the server cannot replay, by the fixture pattern
{
    const boxes_x = (v) => Object.values(v.canvas.elements).filter(e => e.type === "box").map(e => e.x)
    await event("new_diagram")
    await event("add_box", { x: 100, y: 100, w: 200, h: 100 })
    await event("save_as", { name: "reload_me" })
    const file = path.join(dir, "reload_me.json")
    const first = (await event("page_load")).body
    same("reload: saved, a page load changes nothing", ["reload_me", false, [100], undefined], [first.ok.file.name, first.ok.file.dirty, boxes_x(first.ok), first.disk_changed])
    const edit = (by) => {
        const value = JSON.parse(fs.readFileSync(file, "utf8"))
        const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v !== null && typeof v === "object") { if (v.type === "box") v.x += by; Object.values(v).forEach(walk) } }
        walk(value)
        fs.writeFileSync(file, JSON.stringify(value, null, 1) + "\n")
    }
    edit(50)
    const second = (await event("page_load")).body
    same("the file edited on disk: a page load loads it again, not dirty", [[150], false, undefined], [boxes_x(second.ok), second.ok.file.dirty, second.disk_changed])
    const third = (await event("page_load")).body
    same("loaded once: the next page load changes nothing", [[150], undefined], [boxes_x(third.ok), third.disk_changed])
    await event("add_box", { x: 500, y: 500, w: 50, h: 50 })
    edit(7)
    const fourth = (await event("page_load")).body
    same("unsaved work, the file edited: nothing loaded, the page is told", [[150, 500], true, "reload_me"], [boxes_x(fourth.ok), fourth.ok.file.dirty, fourth.disk_changed])
    await event("save")
    const fifth = (await event("page_load")).body
    same("saved over it: the page load is quiet again", [[150, 500], false, undefined], [boxes_x(fifth.ok), fifth.ok.file.dirty, fifth.disk_changed])
}

console.log(`\n${n - failed}/${n} passed`)
finish(failed === 0 ? 0 : 1)

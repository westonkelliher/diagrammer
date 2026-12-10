// created: 2026-12-09, last_edited: 2026-12-10, author: claude
// note: not reviewed by weston. The web server of diagrammer v2: plain node, no framework, no database.
// It imports the backend's modules and calls Gui in its own process (vibes/DESIGN_CALLS.md "process").
//   GET  /health                  { ok, app, pid, port, diagrams_dir }
//   GET  / and the page's files   web/index.html, theme.css, app.css, dist/app.js, the DM Sans files
//   POST /events/page_load        Gui.page_load, then { ok: Gui.get_full_vsj() }
//   POST /events/<event>          one of Gui's other 35 endpoint events, then { ok: Gui.get_pending_diff() }
// An err of the backend is always a bug (of the page or of the backend): it is answered { err } with status 500.
// Every proto call goes through logged_call, which writes it to this run's session log (logs/<time>.ces):
//   cd vibes/backend && ceb --test . --script <log>       replays it
// An export writes its picture to <DIAGRAMS_DIR>/exports/ and a line's file is opened in emacs: both are
// backend/external.ts, which also reads DIAGRAMMER_CHROME and DIAGRAMMER_OPENER (a test sets both to stubs).
// env: PORT (3122), DIAGRAMS_DIR (<repo>/diagrams), LOG_DIR (vibes/app/logs)
// +6 (weston: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)"):
// set_snapshot_file, and open_snapshot_file, a second sender of open_file, answered by the same pointed_file_opened.
// +7 (weston: "also make shift-d duplicate like the prototype"): duplicate_selection.
import * as http from "node:http"
import * as fs from "node:fs"
import * as path from "node:path"
import * as crypto from "node:crypto"
import { fileURLToPath } from "node:url"
import { _module as Gui } from "../backend/modules/_gui.ts"
import { connect } from "../backend/external.ts"

type Result = { ok: unknown, disk_changed?: string } | { err: string }
type Json = Record<string, unknown>

const HERE = path.dirname(fileURLToPath(import.meta.url))
const VIBES = path.dirname(HERE)
const REPO = path.dirname(VIBES)
const WEB = path.join(HERE, "web")
const FONTS = path.join(VIBES, "fonts", "dm-sans")
const PORT = Number(process.env.PORT || 3122)
const DIAGRAMS_DIR = path.resolve(process.env.DIAGRAMS_DIR || path.join(REPO, "diagrams"))
const LOG_DIR = path.resolve(process.env.LOG_DIR || path.join(HERE, "logs"))

// -- the session log -- //
fs.mkdirSync(LOG_DIR, { recursive: true })
const STARTED = new Date().toISOString()
const LOG = path.join(LOG_DIR, STARTED.replace(/[:.]/g, "-") + ".ces")
fs.writeFileSync(LOG, `# diagrammer v2 session ${STARTED}\n# replay: cd ${path.join(VIBES, "backend")} && ceb --test . --script ${LOG}\n`
    + `# a load_diagram line replays only while its file still holds what it held then (the hash)\n`)

// A sender (Gui.save, save_as, list_diagrams, export, open_pointed_file, open_snapshot_file) calls its receiver before it returns, so calls nest. The log must
// have the sender's line first: every call takes its place in `waiting` before it runs, and the lines are
// written when the outermost call has returned. A call that erred changed nothing: it is written as a comment.
let depth = 0
let waiting: { line: string, error: string | null }[] = []

function logged_call(proto: string, args: Json | null): Result {
    let line = `Gui.${proto}`
    if (args !== null) line += " " + JSON.stringify(args)
    const entry: { line: string, error: string | null } = { line, error: null }
    waiting.push(entry)
    depth += 1
    let result: Result
    try {
        result = call_gui(proto, args)
    } catch (e) {
        result = { err: `${proto} threw: ${e}` }
    }
    depth -= 1
    if ("err" in result) entry.error = result.err
    if (depth === 0) {
        let text = ""
        for (const w of waiting) {
            if (w.error === null) text += `${w.line}\n`
            else text += `# ${w.line}\n#   err: ${w.error.replace(/\n/g, " ")}\n`
        }
        waiting = []
        fs.appendFileSync(LOG, text)
    }
    return result
}

// the one place that names Gui's protos: the 40 endpoint events, the boot event, the four receivers, the two reads
function call_gui(proto: string, a: Json | null): Result {
    const args = a as any
    if (proto === "startup") return Gui.startup(args)
    else if (proto === "page_load") return Gui.page_load(null)
    else if (proto === "get_full_vsj") return Gui.get_full_vsj(null)
    else if (proto === "get_pending_diff") return Gui.get_pending_diff(null)
    else if (proto === "take_tool") return Gui.take_tool(args)
    else if (proto === "pick_color") return Gui.pick_color(args)
    else if (proto === "select") return Gui.select(args)
    else if (proto === "select_touching") return Gui.select_touching(args)
    else if (proto === "select_all") return Gui.select_all(null)
    else if (proto === "add_box") return Gui.add_box(args)
    else if (proto === "add_line") return Gui.add_line(args)
    else if (proto === "add_brush") return Gui.add_brush(args)
    else if (proto === "add_text") return Gui.add_text(args)
    else if (proto === "move_selection") return Gui.move_selection(args)
    else if (proto === "resize_box") return Gui.resize_box(args)
    else if (proto === "set_line_point") return Gui.set_line_point(args)
    else if (proto === "set_text") return Gui.set_text(args)
    else if (proto === "delete_selection") return Gui.delete_selection(null)
    else if (proto === "new_snapshot") return Gui.new_snapshot(null)
    else if (proto === "select_snapshot") return Gui.select_snapshot(args)
    else if (proto === "undo") return Gui.undo(null)
    else if (proto === "redo") return Gui.redo(null)
    else if (proto === "new_diagram") return Gui.new_diagram(null)
    else if (proto === "load_diagram") return Gui.load_diagram(args)
    else if (proto === "list_diagrams") return Gui.list_diagrams(null)
    else if (proto === "diagrams_listed") return Gui.diagrams_listed(args)
    else if (proto === "save") return Gui.save(null)
    else if (proto === "save_as") return Gui.save_as(args)
    else if (proto === "saved") return Gui.saved(args)
    else if (proto === "swing_line") return Gui.swing_line(args)
    else if (proto === "export") return Gui.export(args)
    else if (proto === "exported") return Gui.exported(args)
    else if (proto === "set_label") return Gui.set_label(args)
    else if (proto === "set_file") return Gui.set_file(args)
    else if (proto === "open_pointed_file") return Gui.open_pointed_file(args)
    else if (proto === "pointed_file_opened") return Gui.pointed_file_opened(args)
    else if (proto === "straighten_line") return Gui.straighten_line(args)
    else if (proto === "add_color") return Gui.add_color(args)
    else if (proto === "change_color") return Gui.change_color(args)
    else if (proto === "remove_color") return Gui.remove_color(args)
    else if (proto === "set_prop") return Gui.set_prop(args)
    else if (proto === "toggle_kickback") return Gui.toggle_kickback(null)
    else if (proto === "move_label") return Gui.move_label(args)
    else if (proto === "rename_snapshot") return Gui.rename_snapshot(args)
    else if (proto === "delete_snapshot") return Gui.delete_snapshot(args)
    else if (proto === "set_snapshot_file") return Gui.set_snapshot_file(args)
    else if (proto === "open_snapshot_file") return Gui.open_snapshot_file(args)
    else if (proto === "duplicate_selection") return Gui.duplicate_selection(args)
    else if (proto === "scale_selection") return Gui.scale_selection(args)
    else return { err: `no proto Gui.${proto}` }
}

// -- events -- //
// the events that take no arguments: whatever the page sent with them is dropped
const NO_ARGS = ["select_all", "delete_selection", "new_snapshot", "undo", "redo", "new_diagram", "list_diagrams", "save", "toggle_kickback"]
const WITH_ARGS = ["take_tool", "pick_color", "select", "select_touching", "add_box", "add_line", "add_brush", "add_text",
    "move_selection", "resize_box", "set_line_point", "set_text", "select_snapshot", "save_as",
    "swing_line", "export", "set_label", "set_file", "open_pointed_file",
    "straighten_line", "add_color", "change_color", "remove_color",
    "set_prop", "move_label", "rename_snapshot", "delete_snapshot",
    "set_snapshot_file", "open_snapshot_file", "duplicate_selection", "scale_selection"]

// a name the page may ask to open: what Gui.save_as takes as a file name (specs/gui.ts), so never a path
function is_file_name(name: unknown): name is string {
    if (typeof name !== "string") return false
    if (!/^[A-Za-z0-9 ._-]{1,100}$/.test(name)) return false
    if (name.startsWith(".")) return false
    return true
}

// the fixture pattern: the page sends the name it picked, and the path and the hash of what the file holds
// at this moment are made here (specs/gui.ts load_diagram .details)
function load_diagram(body: Json): Result {
    const name = body.name
    if (!is_file_name(name)) return { err: `load_diagram: not a file name: ${JSON.stringify(name)}` }
    const file = path.join(DIAGRAMS_DIR, `${name}.json`)
    let bytes: Buffer
    try {
        bytes = fs.readFileSync(file)
    } catch (e) {
        return { err: `load_diagram: cannot read ${file}: ${(e as { code?: string }).code ?? e}` }
    }
    const hash = crypto.createHash("sha256").update(bytes).digest("hex")
    const done = logged_call("load_diagram", { diagram_fixture: file, hash })
    if (!("err" in done)) known.set(file, hash)
    return done
}

// 10-Dec (weston: "reloading the page should reload the diagram data from disk cus sometimes i edit the json on disk"):
// the hash of each diagram file as this server last loaded or saved it. A page load finds the open diagram's file
// changed on disk when its hash is another (or none was kept): then it is loaded again, or, when there is unsaved
// work, the page is told (disk_changed) and asks before dropping it
const known = new Map<string, string>()

function hash_of(file: string): string | null {
    try {
        return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex")
    } catch {
        return null
    }
}

// the name of the open diagram when its file is one of DIAGRAMS_DIR's and has changed on disk since it was loaded or saved; null otherwise
function changed_on_disk(file: { name: string | null, path: string | null } | undefined): string | null {
    if (file === undefined || file.name === null || file.path === null) return null
    const at = path.resolve(file.path)
    if (path.dirname(at) !== DIAGRAMS_DIR || path.basename(at) !== `${file.name}.json`) return null
    const now = hash_of(at)
    if (now === null || now === known.get(at)) return null
    return file.name
}

// null: no such event. Otherwise what the page is answered: the full vsj for page_load, the diff for the rest
function run_event(name: string, body: Json): Result | null {
    if (name === "page_load") {
        const loaded = logged_call("page_load", null)
        if ("err" in loaded) return loaded
        const full = logged_call("get_full_vsj", null)
        if ("err" in full) return full
        const vsj = full.ok as { file?: { name: string | null, path: string | null, dirty: boolean } }
        const stale = changed_on_disk(vsj.file)
        if (stale === null) return full
        if (vsj.file !== undefined && vsj.file.dirty) return { ok: full.ok, disk_changed: stale }
        const again = load_diagram({ name: stale })
        if ("err" in again) {
            console.error(`[diagrammer] reload of ${stale}: ${again.err}`)
            return full
        }
        const shown = logged_call("page_load", null)
        if ("err" in shown) return shown
        return logged_call("get_full_vsj", null)
    }
    let done: Result
    if (name === "load_diagram") {
        done = load_diagram(body)
    } else if (NO_ARGS.includes(name)) {
        done = logged_call(name, null)
    } else if (WITH_ARGS.includes(name)) {
        done = logged_call(name, body)
    } else {
        return null
    }
    if ("err" in done) return done
    return logged_call("get_pending_diff", null)
}

// -- http -- //
const STATIC: Record<string, { file: string, type: string }> = {
    "/": { file: path.join(WEB, "index.html"), type: "text/html; charset=utf-8" },
    "/theme.css": { file: path.join(WEB, "theme.css"), type: "text/css; charset=utf-8" },
    "/app.css": { file: path.join(WEB, "app.css"), type: "text/css; charset=utf-8" },
    "/app.js": { file: path.join(WEB, "dist", "app.js"), type: "text/javascript; charset=utf-8" },
    "/fonts/dm-sans/DMSans-Regular.ttf": { file: path.join(FONTS, "DMSans-Regular.ttf"), type: "font/ttf" },
    "/fonts/dm-sans/DMSans-Bold.ttf": { file: path.join(FONTS, "DMSans-Bold.ttf"), type: "font/ttf" },
}

function send_json(res: http.ServerResponse, code: number, value: unknown) {
    res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" })
    res.end(JSON.stringify(value))
}

function read_body(req: http.IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
        let text = ""
        req.setEncoding("utf8")
        req.on("data", chunk => { text += chunk })
        req.on("end", () => resolve(text))
        req.on("error", reject)
    })
}

async function handle(req: http.IncomingMessage, res: http.ServerResponse) {
    const url = new URL(req.url ?? "/", `http://localhost:${PORT}`)
    if (req.method === "GET" && url.pathname === "/health") {
        return send_json(res, 200, { ok: true, app: "diagrammer-v2", pid: process.pid, port: PORT, diagrams_dir: DIAGRAMS_DIR })
    }
    if (req.method === "GET" && url.pathname === "/favicon.ico") {
        res.writeHead(204)
        return res.end()
    }
    if (req.method === "GET") {
        const found = STATIC[url.pathname]
        if (found === undefined) return send_json(res, 404, { err: `not found: ${url.pathname}` })
        let bytes: Buffer
        try {
            bytes = fs.readFileSync(found.file)
        } catch {
            return send_json(res, 404, { err: `not built or missing: ${url.pathname}` })
        }
        res.writeHead(200, { "content-type": found.type, "cache-control": "no-store" })
        return res.end(bytes)
    }
    if (req.method === "POST" && url.pathname.startsWith("/events/")) {
        const name = url.pathname.slice("/events/".length)
        const text = await read_body(req)
        let body: Json = {}
        if (text !== "") {
            let parsed: unknown
            try {
                parsed = JSON.parse(text)
            } catch {
                return send_json(res, 400, { err: "the body is not JSON" })
            }
            if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed as Json
            else if (parsed !== null) return send_json(res, 400, { err: "the body must be a JSON object or null" })
        }
        const answer = run_event(name, body)
        if (answer === null) return send_json(res, 404, { err: `no event ${name}` })
        if ("err" in answer) {
            console.error(`[diagrammer] ${name}: ${answer.err}`)
            return send_json(res, 500, answer)
        }
        return send_json(res, 200, answer)
    }
    send_json(res, 404, { err: "not found" })
}

// -- boot -- //
// external.ts acts only once it has the receivers; each answer is a Gui call like any other (in the log)
connect({
    saved: (file, error) => {
        logged_call("saved", { path: file, error })
        if (error === null) {
            const hash = hash_of(file)
            if (hash !== null) known.set(path.resolve(file), hash)
        }
    },
    diagrams_listed: (files, error) => { logged_call("diagrams_listed", { files, error }) },
    exported: (file, error) => { logged_call("exported", { path: file, error }) },
    pointed_file_opened: (file, error) => { logged_call("pointed_file_opened", { path: file, error }) },
})

const server = http.createServer((req, res) => {
    handle(req, res).catch(e => {
        console.error(`[diagrammer] ${req.method} ${req.url}: ${e}`)
        if (!res.headersSent) send_json(res, 500, { err: String(e) })
    })
})

server.on("error", e => {
    console.error(`[diagrammer] cannot listen on ${PORT}: ${(e as { code?: string }).code ?? e}`)
    process.exit(1)
})

server.listen(PORT, "127.0.0.1", () => {
    const started = logged_call("startup", { dir: DIAGRAMS_DIR })
    if ("err" in started) {
        console.error(`[diagrammer] startup: ${started.err}`)
        process.exit(1)
    }
    console.log(`diagrammer v2 on http://localhost:${PORT}  (diagrams: ${DIAGRAMS_DIR}, session log: ${LOG})`)
})

function stop() {
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), 500).unref()
}
process.on("SIGTERM", stop)
process.on("SIGINT", stop)

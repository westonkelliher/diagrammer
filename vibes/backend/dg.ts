// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. dg: the outside world of an LLM's ce instance (specs/llm.ts, vibes/LLM_USAGE.md).
// The instance is a build with only Llm callable (`ceb --build <backend> --expose Llm --name dg`), and Llm sends
// nothing: what touches the disk is done here, outside the instance, so a replay of its log (--rollback) writes
// nothing. Every other verb is plain `ce <instance> Llm.<proto> <json>`.
//   dg load <instance> <file> [--force]       the file into the instance (a copy of it, kept under its sha256)
//   dg describe <instance>                    Llm.describe, a line to a line
//   dg save <instance> [<file>] [--force]     Llm.file_text into the file, answered with Llm.saved
//   dg export <instance> <out.png | out.svg> [--snapshot <id>] [--paper <#hex>]
// It calls the instance with `ce` (CE_HOME passes through) and writes with external.ts as it is: fs_write and
// export_picture, connected here to receivers that only keep the error.
// env: DIAGRAMMER_LOADED, where the copies of loaded files are kept (~/.local/state/diagrammer/loaded);
// DIAGRAMMER_CHROME, the chrome that rasters a png (external.ts).
// exit: 0 done, 1 refused or failed (stderr says what to do), 2 usage.
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import * as crypto from "node:crypto"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { connect, fs_write, export_picture } from "./external.ts"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const USAGE = `dg: what touches the disk for an LLM's diagram instance (vibes/LLM_USAGE.md)
  dg load <instance> <file> [--force]       load a diagram file (--force: drop the instance's unsaved changes)
  dg describe <instance>                    the snapshot shown: boxes, arrows, texts, with their ids
  dg save <instance> [<file>] [--force]     write the diagram to its file, or to <file> (--force: over a file that changed)
  dg export <instance> <out.png | out.svg> [--snapshot <id>] [--paper <#hex>]
every other verb: ce <instance> Llm.<proto> '<json>'   (ce <instance> --protos lists them)
exit: 0 done, 1 refused or failed, 2 usage`

type Status = { started: boolean, path: string | null, file_hash: string | null, dirty: boolean, snapshot: number, page: { w: number, h: number } }
type Answer = { ok: unknown } | { err: string }

// ends the command: <msg> on stderr, exit <code> (1: refused or failed; 2: usage)
function die(msg: string, code: number = 1): never {
    process.stderr.write(`dg: ${msg}\n`)
    process.exit(code)
}

function usage(msg: string): never {
    process.stderr.write(`dg: ${msg}\n\n${USAGE}\n`)
    process.exit(2)
}

function sha256(bytes: Buffer): string {
    return crypto.createHash("sha256").update(bytes).digest("hex")
}

// one call of Llm.<proto> on the instance, through ce: what it answered. Anything that is not an answer of the
// proto (no such instance, a closed or dead one, no ce) ends the command with ce's own message
function ask(inst: string, proto: string, args: unknown): Answer {
    let line = `Llm.${proto}`
    if (args !== null) line += ` ${JSON.stringify(args)}`
    const ran = spawnSync("ce", [inst, line], { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] })
    if (ran.error !== undefined && ran.error !== null) {
        if ((ran.error as { code?: string }).code === "ENOENT") die("ce is not on the PATH (grim's executor: ~/dev/grim/vibes/executor/ce)")
        die(`ce: ${ran.error.message}`)
    }
    const out = ran.stdout.trim()
    if (out.startsWith("ok ")) {
        try {
            return { ok: JSON.parse(out.slice(3)) }
        } catch {
            die(`ce ${inst} ${line}: an answer that is not JSON`)
        }
    }
    if (out.startsWith("err ")) {
        try {
            return { err: String(JSON.parse(out.slice(4))) }
        } catch {
            return { err: out.slice(4) }
        }
    }
    die([out, ran.stderr.trim()].filter(text => text !== "").join("\n") || `ce ${inst} ended with ${ran.status ?? ran.signal}`)
}

// the same, for a call that is not expected to be refused: its value, or the end of the command with the err
function call(inst: string, proto: string, args: unknown): unknown {
    const answer = ask(inst, proto, args)
    if ("err" in answer) die(answer.err)
    return answer.ok
}

function status_of(inst: string): Status {
    return call(inst, "status", null) as Status
}

// the bytes of <file>, or the end of the command, saying why it cannot be read
function read_file(file: string): Buffer {
    try {
        return fs.readFileSync(file)
    } catch (e) {
        die(`cannot read ${file}: ${(e as { code?: string }).code ?? String(e)}`)
    }
}

// where the copies of loaded files are kept
function loaded_dir(): string {
    const named = process.env.DIAGRAMMER_LOADED
    if (named !== undefined && named !== "") return path.resolve(named)
    return path.join(os.homedir(), ".local", "state", "diagrammer", "loaded")
}

// the paper the window exports on: --page of the first :root of the page's theme file
function theme_paper(): string {
    const file = path.join(HERE, "..", "app", "web", "theme.css")
    let css = ""
    try {
        css = fs.readFileSync(file, "utf8")
    } catch {
        die(`cannot read ${file} for the paper's color. Give it: --paper <#hex>`)
    }
    const root = /:root\s*\{([^}]*)\}/.exec(css)
    const page = root === null ? null : /--page:\s*(#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?)\s*;/.exec(root[1])
    if (page === null) die(`no --page color in :root of ${file}. Give the paper: --paper <#hex>`)
    return page[1].toLowerCase()
}

// -- the four commands -- //

function load(inst: string, file: string, force: boolean) {
    const real = path.resolve(file)
    if (!fs.existsSync(real)) {
        die(`no such file: ${real}. Nothing loaded.\n  a new diagram: ce ${inst} Llm.new_diagram, then dg save ${inst} ${real}`)
    }
    const status = status_of(inst)
    if (status.started && status.dirty && !force) {
        let save = `dg save ${inst} <file>`
        if (status.path !== null) save = `dg save ${inst}`
        die(`${inst} has changes that are not saved. Nothing loaded.\n  save them first: ${save}\n  or drop them: dg load ${inst} ${real} --force`)
    }
    const bytes = read_file(real)
    const hash = sha256(bytes)
    // the copy the instance reads: never written again, so the instance's log replays whatever is saved to <real> later
    const dir = loaded_dir()
    const copy = path.join(dir, `${hash}.json`)
    let there = false
    try {
        there = sha256(fs.readFileSync(copy)) === hash
    } catch { /* not there yet */ }
    if (!there) {
        try {
            fs.mkdirSync(dir, { recursive: true })
            const tmp = path.join(dir, `.${hash}.${process.pid}.tmp`)
            fs.writeFileSync(tmp, bytes)
            fs.renameSync(tmp, copy)
        } catch (e) {
            die(`cannot keep a copy of ${real} in ${dir}: ${(e as { code?: string }).code ?? String(e)}. Name another directory: DIAGRAMMER_LOADED=<dir>`)
        }
    }
    const answer = ask(inst, "load_diagram", { diagram_fixture: copy, hash, path: real })
    if ("err" in answer) die(`${real} was not loaded: ${answer.err.split(copy).join(real)}`)
    process.stdout.write(`loaded ${real}\n`)
}

function describe(inst: string) {
    const lines = call(inst, "describe", null) as string[]
    process.stdout.write(lines.map(line => `${line}\n`).join(""))
}

function save(inst: string, file: string | null, force: boolean) {
    const status = status_of(inst)
    if (!status.started) die(`${inst} has no diagram yet. Run: ce ${inst} Llm.new_diagram, or dg load ${inst} <file>`)
    let target = status.path
    if (file !== null) target = path.resolve(file)
    if (target === null) die(`this diagram has no file yet. Run: dg save ${inst} <file>`)
    const own = target === status.path
    if (fs.existsSync(target)) {
        const holds = sha256(read_file(target))
        if (holds !== status.file_hash && !force) {
            if (own) {
                die(`${target} changed on disk since this instance loaded or saved it (a window saved it, or this instance was rolled back past a save). Nothing written.\n`
                    + `  keep your changes in another file: dg save ${inst} <other file>\n`
                    + `  or drop them and take the file as it is: dg load ${inst} ${target} --force\n`
                    + `  or write over it: dg save ${inst} --force`)
            }
            die(`${target} is there already, and is not the file this instance loaded. Nothing written.\n`
                + `  give a name that is free: dg save ${inst} <other file>\n`
                + `  or write over it: dg save ${inst} ${target} --force`)
        }
        if (own && holds === status.file_hash && !status.dirty) {
            process.stdout.write(`nothing to save: ${target} holds the diagram\n`)
            return
        }
    }
    const text = call(inst, "file_text", null) as string
    let failed: string | null = null
    connect({ saved: (_path, error) => { failed = error }, diagrams_listed: () => {}, exported: () => {}, pointed_file_opened: () => {} })
    fs_write({ path: target, content: text })
    connect(null)
    if (failed !== null) die(`${failed}. The instance still holds the changes: dg save ${inst} <other file>`)
    // the answer, through ce: it is in the instance's log, so a replay knows of the save and writes nothing
    const answer = ask(inst, "saved", { path: target, hash: sha256(read_file(target)) })
    if ("err" in answer) {
        die(`${target} was written, but the instance did not take the answer (it changed meanwhile, or the file did): ${answer.err}\n  write it again: dg save ${inst} ${target} --force`)
    }
    process.stdout.write(`saved ${target}\n`)
}

function export_to(inst: string, file: string, snapshot_given: string | null, paper_given: string | null) {
    const out = path.resolve(file)
    let format: "png" | "svg" = "png"
    if (out.toLowerCase().endsWith(".svg")) format = "svg"
    const status = status_of(inst)
    if (!status.started) die(`${inst} has no diagram yet. Run: ce ${inst} Llm.new_diagram, or dg load ${inst} <file>`)
    let snapshot = status.snapshot
    if (snapshot_given !== null) snapshot = Number(snapshot_given)
    let paper = paper_given
    if (paper === null) paper = theme_paper()
    const svg = ask(inst, "export_svg", { snapshot, paper })
    if ("err" in svg) die(`${svg.err}\n  dg describe ${inst} lists the snapshots (its first line); a paper is "#rrggbb"`)
    let failed: string | null = null
    connect({ saved: () => {}, diagrams_listed: () => {}, exported: (_path, error) => { failed = error }, pointed_file_opened: () => {} })
    export_picture({ path: out, svg: svg.ok as string, format, w: status.page.w, h: status.page.h })
    connect(null)
    if (failed !== null) {
        let hint = "Check that its directory can be written"
        if (format === "png") hint = `A png is rastered by headless chrome (DIAGRAMMER_CHROME, default google-chrome): an svg needs none: dg export ${inst} <out.svg>`
        die(`${failed}. ${hint}`)
    }
    process.stdout.write(`wrote ${out}\n`)
}

// -- the command line -- //
const argv = process.argv.slice(2)
if (argv.includes("-h") || argv.includes("--help")) {
    process.stdout.write(`${USAGE}\n`)
    process.exit(0)
}
let force = false
let snapshot: string | null = null
let paper: string | null = null
const words: string[] = []
for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === "--force") {
        force = true
    } else if (arg === "--snapshot" || arg === "--paper") {
        const value = argv[i + 1]
        if (value === undefined) usage(`${arg} needs a value`)
        if (arg === "--snapshot") snapshot = value
        else paper = value
        i += 1
    } else if (arg.startsWith("--")) {
        usage(`unknown flag ${arg}`)
    } else {
        words.push(arg)
    }
}
const command = words[0]
const instance = words[1]
if (command === undefined) usage("no command")
if (!["load", "describe", "save", "export"].includes(command)) usage(`unknown command ${command}`)
if (instance === undefined) usage(`${command} needs an instance: its name as given to ce --init`)
if ((snapshot !== null || paper !== null) && command !== "export") usage("--snapshot and --paper are export's")
if (force && command !== "load" && command !== "save") usage("--force is load's and save's")

if (command === "load") {
    if (words.length !== 3) usage("load takes an instance and a file")
    load(instance, words[2], force)
} else if (command === "describe") {
    if (words.length !== 2) usage("describe takes an instance")
    describe(instance)
} else if (command === "save") {
    if (words.length > 3) usage("save takes an instance and at most one file")
    save(instance, words[2] ?? null, force)
} else {
    if (words.length !== 3) usage("export takes an instance and the picture's file")
    if (!/\.(png|svg)$/i.test(words[2])) usage(`the picture's name must end in .png or .svg: ${words[2]}`)
    if (snapshot !== null && !/^\d+$/.test(snapshot)) usage(`--snapshot takes a snapshot's id, a whole number: ${snapshot}`)
    export_to(instance, words[2], snapshot, paper)
}

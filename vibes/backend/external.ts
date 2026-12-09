// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// Code outside the command engine (grim MODULES.md "Determinism and NDE"): the only code of the
// backend that writes the disk or lists a directory. Gui's senders call fs_write and fs_list and
// forget; the answer goes to a receiver (Gui.saved, Gui.diagrams_listed).
//
// It acts only once someone has connected the receivers: the web server calls connect() at boot
// with two functions that make the receiver calls the way it makes every Gui call (so they are
// in its session log). Not connected (ceb --test, ceb --lint, a replay of a log, a ce instance)
// every send does nothing and no receiver is called: a test or a replay makes the receiver call
// itself, from its script.
//
// Both sends work at once and call the receiver before they return (specs/gui.ts, saved:
// "external.ts writes at once and calls back inside the send"). Nothing here throws to its caller,
// and nothing goes to stdout (a ce instance's wire): diagnostics go to stderr.
import * as fs from "node:fs"
import * as path from "node:path"

// what fs_list answers with (specs/vsj.ts): name is the file's name without ".json"; mtime is ms since 1970
export type DiagramFileInfo = { name: string, mtime: number }

// the receiver calls, as whoever connects wants them made; error is null when it worked
export type Receivers = {
    saved: (path: string, error: string | null) => void,
    diagrams_listed: (files: DiagramFileInfo[], error: string | null) => void,
}

let receivers: Receivers | null = null

// from now on the sends act and answer through <to>; null: they do nothing again
export function connect(to: Receivers | null): void {
    receivers = to
}

function log(msg: string) {
    try { process.stderr.write(`[diagrammer external] ${msg}\n`) } catch { /* nowhere to say it */ }
}

// an error in a few words: its code, else the first line of its message
function short(e: unknown): string {
    const x = e as { code?: string, message?: string }
    if (x?.code !== undefined && x.code !== null) return String(x.code)
    let text = String(e)
    if (x?.message !== undefined && x.message !== null) text = String(x.message)
    return text.split("\n")[0].slice(0, 160)
}

// <content> into the file <file>, whole or not at all: a temporary file beside it, fsynced, then
// renamed over it. A file already there is replaced. Its directory is made when it is missing
function write_whole(file: string, content: string) {
    const dir = path.dirname(file)
    fs.mkdirSync(dir, { recursive: true })
    const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.tmp`)
    const fd = fs.openSync(tmp, "w")
    try {
        fs.writeFileSync(fd, content, "utf8")
        fs.fsyncSync(fd)
    } finally {
        fs.closeSync(fd)
    }
    try {
        fs.renameSync(tmp, file)
    } catch (e) {
        try { fs.unlinkSync(tmp) } catch { /* gone already */ }
        throw e
    }
    // the rename itself reaches the disk with the directory; best effort
    try {
        const d = fs.openSync(dir, "r")
        try { fs.fsyncSync(d) } finally { fs.closeSync(d) }
    } catch { /* best effort */ }
}

// the "*.json" files of <dir> (as a shell reads that: no hidden ones), newest first. A directory
// that is not there holds none
function list_json(dir: string): DiagramFileInfo[] {
    let names: string[]
    try {
        names = fs.readdirSync(dir)
    } catch (e) {
        if ((e as { code?: string }).code === "ENOENT") return []
        throw e
    }
    const files: DiagramFileInfo[] = []
    for (const name of names) {
        if (!name.endsWith(".json") || name.startsWith(".")) continue
        let stat: fs.Stats
        try { stat = fs.statSync(path.join(dir, name)) } catch { continue }   // gone since the listing
        if (!stat.isFile()) continue
        files.push({ name: name.slice(0, name.length - ".json".length), mtime: stat.mtimeMs })
    }
    files.sort((a, b) => b.mtime - a.mtime || a.name.localeCompare(b.name))
    return files
}

// fs_write (sent by Gui.save and Gui.save_as): writes <content> to <path>, then answers saved(path, error)
export function fs_write(msg: { path: string, content: string }): void {
    const to = receivers
    if (to === null) return
    let error: string | null = null
    try {
        write_whole(msg.path, msg.content)
    } catch (e) {
        error = `could not save ${msg.path}: ${short(e)}`
        log(error)
    }
    try {
        to.saved(msg.path, error)
    } catch (e) {
        log(`saved: ${short(e)}`)
    }
}

// fs_list (sent by Gui.list_diagrams): lists <dir>, then answers diagrams_listed(files, error)
export function fs_list(msg: { dir: string }): void {
    const to = receivers
    if (to === null) return
    let files: DiagramFileInfo[] = []
    let error: string | null = null
    try {
        files = list_json(msg.dir)
    } catch (e) {
        error = `could not list ${msg.dir}: ${short(e)}`
        log(error)
    }
    try {
        to.diagrams_listed(files, error)
    } catch (e) {
        log(`diagrams_listed: ${short(e)}`)
    }
}

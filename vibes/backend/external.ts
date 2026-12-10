// created: 2026-12-09, last_edited: 2026-12-10, author: claude
// Code outside the command engine (grim MODULES.md "Determinism and NDE"): the only code of the
// backend that writes the disk, lists a directory or starts another program. Gui's senders call
// fs_write, fs_list, export_picture and open_file and forget; the answer goes to a receiver
// (Gui.saved, Gui.diagrams_listed, Gui.exported, Gui.pointed_file_opened).
//
// It acts only once someone has connected the receivers: the web server calls connect() at boot
// with functions that make the receiver calls the way it makes every Gui call (so they are
// in its session log). Not connected (ceb --test, ceb --lint, a replay of a log, a ce instance)
// every send does nothing and no receiver is called: a test or a replay makes the receiver call
// itself, from its script.
//
// env: DIAGRAMMER_CHROME, the chrome that rasters an exported png (google-chrome);
// DIAGRAMMER_OPENER, a program run with a file's path as its one argument in place of the terminal
// with emacs that opens the file a line points at (a test sets both to stubs: no window, no chrome).
//
// The emacs window (weston, 10-Dec: "i want emacs to open approximately centerd and taking up ~2/7ths
// width screen and 4/5ths height of screen"): the terminal open_file starts is placed after it shows,
// on the right of the primary monitor (EMACS_RIGHT_MARGIN from its edge, centered top to bottom),
// EMACS_WIDTH_FRACTION of its width and EMACS_HEIGHT_FRACTION of its
// height (xrandr, xdotool, xprop, wmctrl; X11). Best effort and in the background: the answer does not wait
// for it, and what fails is only logged. Not done for DIAGRAMMER_OPENER.
//
// Every send works at once and calls the receiver before it returns (specs/gui.ts, saved:
// "external.ts writes at once and calls back inside the send"). Nothing here throws to its caller,
// and nothing goes to stdout (a ce instance's wire): diagnostics go to stderr.
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { spawn, spawnSync, execFile } from "node:child_process"
import * as zlib from "node:zlib"
import { fileURLToPath, pathToFileURL } from "node:url"

// the terminal window open_file starts, as a part of the primary monitor (weston: "~2/7ths width
// screen and 4/5ths height of screen", "approximately centerd"; then, 10-Dec: "let's increase emacs
// window width and height a bit": 1/3 wide, claude's number for "a bit"; then: "lets go 9/10s height
// and lets put it on the right side 20 px from right edge")
// then: "increase width more and increase height just s little more": 2/5 and 0.94, claude's numbers. At that
// height the window no longer fits between the top bar and the middle of the screen: it is centered in the
// work area (the screen without its panels), not the screen
export const EMACS_WIDTH_FRACTION = 2 / 5
export const EMACS_HEIGHT_FRACTION = 0.94
export const EMACS_RIGHT_MARGIN = 20   // px between what is seen of the window and the screen's right edge
const PLACE_POLL_MS = 100       // how often the new terminal window is looked for
const PLACE_GIVE_UP_MS = 5000   // and for how long
const X_TOOL_TIMEOUT_MS = 2000  // one call of xrandr, xdotool or wmctrl

// what fs_list answers with (specs/vsj.ts): name is the file's name without ".json"; mtime is ms since 1970
export type DiagramFileInfo = { name: string, mtime: number }

// the receiver calls, as whoever connects wants them made; error is null when it worked
export type Receivers = {
    saved: (path: string, error: string | null) => void,
    diagrams_listed: (files: DiagramFileInfo[], error: string | null) => void,
    exported: (path: string, error: string | null) => void,
    pointed_file_opened: (path: string, error: string | null) => void,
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

// -- export_picture -- //
// the diagram's font, vendored: the same two files the page serves and Shapes' width table was made from
const FONTS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "fonts", "dm-sans")
const FONT_FILES: { weight: number, file: string }[] = [
    { weight: 400, file: "DMSans-Regular.ttf" },
    { weight: 700, file: "DMSans-Bold.ttf" },
]
const CHROME_TIMEOUT_MS = 60000

// the @font-face rules of DM Sans, regular and bold, with the data of the font files in them
function font_faces(): string {
    let css = ""
    for (const font of FONT_FILES) {
        const data = fs.readFileSync(path.join(FONTS, font.file)).toString("base64")
        css += `@font-face{font-family:"DM Sans";font-weight:${font.weight};font-style:normal;src:url(data:font/ttf;base64,${data}) format("truetype")}`
    }
    return css
}

// <svg> (Render.document_svg) with the font's data at the start of its one <style>, so the file
// draws the same on a machine without DM Sans
function with_fonts(svg: string): string {
    const at = svg.indexOf("<style>")
    if (at === -1) throw new Error("the svg has no <style> to put the font in")
    const after = at + "<style>".length
    return svg.slice(0, after) + font_faces() + svg.slice(after)
}

// headless chrome's window is higher than what it draws in (by 87 pixels on Linux in chrome 145: a
// screenshot of a window as high as the picture has a blank band at its bottom), so the window
// is this much higher than the picture and the screenshot is cut to the picture's rows
const WINDOW_PAD = 256
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function png_chunk(name: string, data: Buffer): Buffer {
    const body = Buffer.concat([Buffer.from(name, "ascii"), data])
    const out = Buffer.alloc(8 + data.length + 4)
    out.writeUInt32BE(data.length, 0)
    body.copy(out, 4)
    out.writeUInt32BE(zlib.crc32(body), 8 + data.length)
    return out
}

// the top left <w> x <h> pixels of the png <bytes>, as a png. It reads what chrome writes (8 bits
// a channel, not interlaced, no palette) and throws on anything else
function png_top(bytes: Buffer, w: number, h: number): Buffer {
    if (bytes.length < 8 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error("the screenshot is not a png")
    let header: Buffer | null = null
    const data: Buffer[] = []
    let at = 8
    while (at + 8 <= bytes.length) {
        const length = bytes.readUInt32BE(at)
        const name = bytes.toString("ascii", at + 4, at + 8)
        const chunk = bytes.subarray(at + 8, at + 8 + length)
        if (name === "IHDR") header = chunk
        else if (name === "IDAT") data.push(chunk)
        else if (name === "IEND") break
        at += 12 + length
    }
    if (header === null || header.length < 13) throw new Error("the screenshot has no header")
    const width = header.readUInt32BE(0)
    const height = header.readUInt32BE(4)
    const channels = [1, 0, 3, 0, 2, 0, 4][header[9]] ?? 0   // by color type: gray, rgb, gray + alpha, rgb + alpha
    if (header[8] !== 8 || channels === 0 || header[12] !== 0) throw new Error("the screenshot is a kind of png this cannot cut")
    if (width < w || height < h) throw new Error(`the screenshot is ${width} x ${height}, smaller than the picture`)
    const raw = zlib.inflateSync(Buffer.concat(data))
    const stride = width * channels
    if (raw.length < (stride + 1) * h) throw new Error("the screenshot's data is short")
    // undo each row's filter (a row is told from the one above it and the pixel to its left), keep its first <w> pixels
    const rows = Buffer.alloc((w * channels + 1) * h)
    let above: Buffer = Buffer.alloc(stride)
    for (let y = 0; y < h; y++) {
        const filter = raw[y * (stride + 1)]
        const row = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)))
        for (let i = 0; i < stride; i++) {
            const left = i >= channels ? row[i - channels] : 0
            const up = above[i]
            const up_left = i >= channels ? above[i - channels] : 0
            let add = 0
            if (filter === 1) {
                add = left
            } else if (filter === 2) {
                add = up
            } else if (filter === 3) {
                add = (left + up) >> 1
            } else if (filter === 4) {
                const p = left + up - up_left
                const d_left = Math.abs(p - left)
                const d_up = Math.abs(p - up)
                const d_up_left = Math.abs(p - up_left)
                add = up_left
                if (d_left <= d_up && d_left <= d_up_left) add = left
                else if (d_up <= d_up_left) add = up
            } else if (filter !== 0) {
                throw new Error("the screenshot has a row filter this does not know")
            }
            row[i] = (row[i] + add) & 0xff
        }
        row.copy(rows, y * (w * channels + 1) + 1, 0, w * channels)   // the row's own filter byte stays 0: none
        above = row
    }
    const out_header = Buffer.from(header.subarray(0, 13))
    out_header.writeUInt32BE(w, 0)
    out_header.writeUInt32BE(h, 4)
    return Buffer.concat([PNG_SIGNATURE, png_chunk("IHDR", out_header), png_chunk("IDAT", zlib.deflateSync(rows)), png_chunk("IEND", Buffer.alloc(0))])
}

// the file <svg_file> rastered into the png <png_file>, <w> x <h> pixels, by headless chrome with
// a profile of its own (it never joins a chrome that is running, and opens no window)
function raster(svg_file: string, png_file: string, w: number, h: number, profile: string) {
    let chrome = "google-chrome"
    const named = process.env.DIAGRAMMER_CHROME
    if (named !== undefined && named !== "") chrome = named
    const ran = spawnSync(chrome, [
        "--headless=new", `--screenshot=${png_file}`, `--window-size=${w},${h + WINDOW_PAD}`, "--force-device-scale-factor=1",
        "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", `--user-data-dir=${profile}`,
        pathToFileURL(svg_file).href,
    ], { stdio: "ignore", timeout: CHROME_TIMEOUT_MS })
    if (ran.error !== undefined && ran.error !== null) throw new Error(`${chrome}: ${short(ran.error)}`)
    if (ran.status !== 0) throw new Error(`${chrome} ended with ${ran.status ?? ran.signal}`)
    if (!fs.existsSync(png_file)) throw new Error(`${chrome} wrote no picture`)
    fs.writeFileSync(png_file, png_top(fs.readFileSync(png_file), w, h))
}

// export_picture (sent by Gui.export): writes the picture <svg> to <path>, as it is (format "svg")
// or rastered <w> x <h> (format "png"), the font's data put into it either way; a picture already
// there is replaced. Then answers exported(path, error)
export function export_picture(msg: { path: string, svg: string, format: "svg" | "png", w: number, h: number }): void {
    const to = receivers
    if (to === null) return
    let error: string | null = null
    let work: string | null = null
    try {
        const svg = with_fonts(msg.svg)
        if (msg.format === "svg") {
            write_whole(msg.path, svg)
        } else {
            // chrome reads the svg from a directory of its own and writes the png beside the place it
            // goes to, so the last step is a rename: whole or not at all
            work = fs.mkdtempSync(path.join(os.tmpdir(), "diagrammer-export-"))
            const svg_file = path.join(work, "picture.svg")
            fs.writeFileSync(svg_file, svg, "utf8")
            const dir = path.dirname(msg.path)
            fs.mkdirSync(dir, { recursive: true })
            const tmp = path.join(dir, `.${path.basename(msg.path)}.${process.pid}.tmp.png`)
            try {
                raster(svg_file, tmp, msg.w, msg.h, path.join(work, "profile"))
                fs.renameSync(tmp, msg.path)
            } finally {
                try { fs.unlinkSync(tmp) } catch { /* renamed, or never written */ }
            }
        }
    } catch (e) {
        error = `could not export ${msg.path}: ${short(e)}`
        log(error)
    }
    if (work !== null) {
        try { fs.rmSync(work, { recursive: true, force: true }) } catch { /* best effort */ }
    }
    try {
        to.exported(msg.path, error)
    } catch (e) {
        log(`exported: ${short(e)}`)
    }
}

// -- open_file -- //
// <text> as one word of a shell command
function sh_quote(text: string): string {
    return `'${text.replace(/'/g, `'\\''`)}'`
}

// the path of the file a line points at: "~" at the start of <file> is the home directory; a
// <file> that is not absolute is taken from <base>
function pointed_path(file: string, base: string): string {
    if (file === "~") return os.homedir()
    if (file.startsWith("~/")) return path.join(os.homedir(), file.slice(2))
    if (path.isAbsolute(file)) return path.normalize(file)
    return path.resolve(base, file)
}

// -- where the emacs window goes -- //
export type ScreenRect = { x: number, y: number, w: number, h: number }

// pure: the window on <screen>: EMACS_WIDTH_FRACTION of its width, EMACS_HEIGHT_FRACTION of its
// height, each rounded and no more than <area> has (the part of the screen no panel takes; the screen
// itself when that is not known), EMACS_RIGHT_MARGIN from <area>'s right edge and centered top to bottom
// in <area> (offsets kept: a monitor need not be at 0,0)
export function emacs_window_rect(screen: ScreenRect, area: ScreenRect = screen): ScreenRect {
    const w = Math.min(Math.round(screen.w * EMACS_WIDTH_FRACTION), Math.max(0, area.w - EMACS_RIGHT_MARGIN))
    const h = Math.min(Math.round(screen.h * EMACS_HEIGHT_FRACTION), area.h)
    return { x: area.x + area.w - w - EMACS_RIGHT_MARGIN, y: area.y + Math.round((area.h - h) / 2), w, h }
}

// pure: the work area (the desktop without its panels) in what `xprop -root _NET_WORKAREA` prints
// ("_NET_WORKAREA(CARDINAL) = 0, 64, 4558, 1844, ...": x, y, w, h of the first desktop); null when it is not that
export function workarea_from_xprop(text: string): ScreenRect | null {
    const m = /_NET_WORKAREA\(CARDINAL\) = (\d+), (\d+), (\d+), (\d+)/.exec(text)
    if (m === null) return null
    return { x: Number(m[1]), y: Number(m[2]), w: Number(m[3]), h: Number(m[4]) }
}

// pure: the part of <screen> that is in <area>; <screen> when they do not overlap
export function within(screen: ScreenRect, area: ScreenRect | null): ScreenRect {
    if (area === null) return screen
    const x = Math.max(screen.x, area.x), y = Math.max(screen.y, area.y)
    const w = Math.min(screen.x + screen.w, area.x + area.w) - x, h = Math.min(screen.y + screen.h, area.y + area.h) - y
    if (w <= 0 || h <= 0) return screen
    return { x, y, w, h }
}

// pure: the primary monitor in what `xrandr --query` prints ("HDMI-0 connected primary
// 4558x1908+0+0 (normal ..."); null when no line says primary with a geometry
export function primary_from_xrandr(text: string): ScreenRect | null {
    for (const line of text.split("\n")) {
        const m = /^\S+ connected primary (\d+)x(\d+)\+(-?\d+)\+(-?\d+)/.exec(line)
        if (m !== null) return { x: Number(m[3]), y: Number(m[4]), w: Number(m[1]), h: Number(m[2]) }
    }
    return null
}

// pure: the whole display in what `xdotool getdisplaygeometry` prints ("4558 1908"); null when it is not that
export function screen_from_display_geometry(text: string): ScreenRect | null {
    const m = /^\s*(\d+)\s+(\d+)\s*$/.exec(text)
    if (m === null) return null
    return { x: 0, y: 0, w: Number(m[1]), h: Number(m[2]) }
}

// pure: the window ids in what `xdotool search` prints, one a line
export function window_ids(text: string): string[] {
    return text.split("\n").map(l => l.trim()).filter(l => /^\d+$/.test(l))
}

// pure: the invisible margin a GTK window with its own decorations has round what is seen of it (its shadow), in what
// `xprop -id <id> _GTK_FRAME_EXTENTS` prints ("_GTK_FRAME_EXTENTS(CARDINAL) = 52, 52, 46, 58": left, right, top,
// bottom); null when the window has none
export type FrameExtents = { left: number, right: number, top: number, bottom: number }
export function frame_extents_from_xprop(text: string): FrameExtents | null {
    const m = /_GTK_FRAME_EXTENTS\(CARDINAL\) = (\d+), (\d+), (\d+), (\d+)/.exec(text)
    if (m === null) return null
    return { left: Number(m[1]), right: Number(m[2]), top: Number(m[3]), bottom: Number(m[4]) }
}

// pure: the X window whose seen part is <rect>: grown by its invisible margin on every side
export function with_frame(rect: ScreenRect, frame: FrameExtents | null): ScreenRect {
    if (frame === null) return rect
    return { x: rect.x - frame.left, y: rect.y - frame.top, w: rect.w + frame.left + frame.right, h: rect.h + frame.top + frame.bottom }
}

// pure: the size in what `xdotool getwindowgeometry --shell <id>` prints ("WIDTH=1392" and "HEIGHT=1608" among
// its lines); null when it has neither
export function size_from_geometry(text: string): { w: number, h: number } | null {
    const w = /^WIDTH=(\d+)$/m.exec(text), h = /^HEIGHT=(\d+)$/m.exec(text)
    if (w === null || h === null) return null
    return { w: Number(w[1]), h: Number(h[1]) }
}

// pure: where a window that was asked to be <rect> and took <size> (never more) goes: its right edge where
// <rect>'s is, and as far from top as from bottom of <rect>
export function placed_by_size(rect: ScreenRect, size: { w: number, h: number }): { x: number, y: number } {
    return { x: rect.x + rect.w - size.w, y: rect.y + Math.round((rect.h - size.h) / 2) }
}

// <cmd> <args>, without a shell: its stdout, or null when it could not be run or failed
function run_x(cmd: string, args: string[]): Promise<string | null> {
    return new Promise(resolve => {
        try {
            execFile(cmd, args, { timeout: X_TOOL_TIMEOUT_MS }, (e, out) => {
                if (e !== null) resolve(null)
                else resolve(String(out))
            })
        } catch {
            resolve(null)
        }
    })
}

function pause(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms).unref())
}

// the primary monitor (xrandr), else the whole display (xdotool); null when neither says
async function primary_screen(): Promise<ScreenRect | null> {
    const xrandr = await run_x("xrandr", ["--query"])
    if (xrandr !== null) {
        const primary = primary_from_xrandr(xrandr)
        if (primary !== null) return primary
    }
    const geometry = await run_x("xdotool", ["getdisplaygeometry"])
    if (geometry === null) return null
    return screen_from_display_geometry(geometry)
}

// the ids of the gnome-terminal windows there are (all of them, shown or not); [] when xdotool cannot say
async function terminal_windows(): Promise<string[]> {
    const out = await run_x("xdotool", ["search", "--class", "gnome-terminal"])
    if (out === null) return []
    return window_ids(out)
}

// a gnome-terminal window shown that is not one of <before>, looked for every PLACE_POLL_MS until
// PLACE_GIVE_UP_MS have gone by (gnome-terminal's client exits at once: a server owns the windows);
// null when none came
async function new_terminal_window(before: string[]): Promise<string | null> {
    const until = Date.now() + PLACE_GIVE_UP_MS
    while (Date.now() < until) {
        await pause(PLACE_POLL_MS)
        const out = await run_x("xdotool", ["search", "--onlyvisible", "--class", "gnome-terminal"])
        if (out === null) continue
        const fresh = window_ids(out).filter(id => !before.includes(id))
        if (fresh.length > 0) return fresh[fresh.length - 1]
    }
    return null
}

// the new terminal window (not one of <before>) placed by emacs_window_rect on the primary monitor.
// Best effort: what fails is logged
async function place_terminal(before: string[], file: string): Promise<void> {
    const screen = await primary_screen()
    if (screen === null) {
        log(`place the window of ${file}: no screen size (xrandr, xdotool)`)
        return
    }
    const id = await new_terminal_window(before)
    if (id === null) {
        log(`place the window of ${file}: no new terminal window within ${PLACE_GIVE_UP_MS}ms`)
        return
    }
    // what is seen of the window is to be that part of the screen: gnome-terminal draws its own frame, and its X
    // window is larger by a shadow nobody sees (measured 10-Dec: 52, 52, 46, 58)
    let frame: FrameExtents | null = null
    const xprop = await run_x("xprop", ["-id", id, "_GTK_FRAME_EXTENTS"])
    if (xprop !== null) frame = frame_extents_from_xprop(xprop)
    // the top bar and any other panel are not the window's to cover
    let area: ScreenRect | null = null
    const root = await run_x("xprop", ["-root", "_NET_WORKAREA"])
    if (root !== null) area = workarea_from_xprop(root)
    const rect = with_frame(emacs_window_rect(screen, within(screen, area)), frame)
    // a maximized window takes no size; wmctrl may be missing, which only matters then
    await run_x("wmctrl", ["-ir", id, "-b", "remove,maximized_vert,maximized_horz"])
    const sized = await run_x("xdotool", ["windowsize", id, String(rect.w), String(rect.h)])
    // a terminal takes whole character cells: it comes out a little smaller than asked. It is put by the size
    // it took, so its right edge is EMACS_RIGHT_MARGIN from the screen's whatever a cell is
    let at = { x: rect.x, y: rect.y }
    const took = await run_x("xdotool", ["getwindowgeometry", "--shell", id])
    if (took !== null) {
        const size = size_from_geometry(took)
        if (size !== null) at = placed_by_size(rect, size)
    }
    const moved = await run_x("xdotool", ["windowmove", id, String(at.x), String(at.y)])
    if (sized === null || moved === null) log(`place the window of ${file}: xdotool could not size or move window ${id}`)
}

// the terminal with tmux and emacs on <at>, then its window placed (place_terminal), in the
// background: what fails is logged. <env>: the terminal's environment
async function open_in_terminal(at: string, env: NodeJS.ProcessEnv): Promise<void> {
    const before = await terminal_windows()
    try {
        // a program opening a file in emacs has no tty: a terminal window with tmux and emacs in it
        const emacs = `emacs -nw ${sh_quote(at)}`
        const child = spawn("gnome-terminal", ["--", "bash", "-c", `tmux new-session ${sh_quote(emacs)}`], { detached: true, stdio: "ignore", env })
        child.on("error", e => log(`open ${at}: ${short(e)}`))
        child.unref()
    } catch (e) {
        log(`open ${at}: ${short(e)}`)
        return
    }
    await place_terminal(before, at)
}

// open_file (sent by Gui.open_pointed_file and Gui.open_snapshot_file): opens the file <file> (taken
// from <base> when it is not absolute) in emacs, in a terminal window of its own placed on the
// primary monitor (emacs_window_rect), and does not wait for it. A file that is not there is not
// opened. Then answers pointed_file_opened(path, error)
export function open_file(msg: { file: string, base: string }): void {
    const to = receivers
    if (to === null) return
    let at = msg.file
    let error: string | null = null
    try {
        at = pointed_path(msg.file, msg.base)
        if (!fs.existsSync(at)) {
            error = `no such file: ${at}`
        } else {
            const opener = process.env.DIAGRAMMER_OPENER
            if (opener !== undefined && opener !== "") {
                const child = spawn(opener, [at], { detached: true, stdio: "ignore" })
                // a program that cannot be started says so later, when this has answered: only the log hears it
                child.on("error", e => log(`open ${at}: ${short(e)}`))
                child.unref()
            } else {
                // a server started inside tmux inherits GNOME_TERMINAL_SCREEN of a tab that may be gone:
                // gnome-terminal then fails ("Failed to get screen") yet exits 0. TMUX would nest tmux
                const env = { ...process.env }
                for (const k of ["GNOME_TERMINAL_SCREEN", "GNOME_TERMINAL_SERVICE", "TMUX", "TMUX_PANE"]) delete env[k]
                // the terminal is started once its windows before it are known, and placed when it shows:
                // in the background, so the answer is not held up; what fails there is only logged
                open_in_terminal(at, env).catch(e => log(`open ${at}: ${short(e)}`))
            }
        }
    } catch (e) {
        error = `could not open ${at}: ${short(e)}`
        log(error)
    }
    try {
        to.pointed_file_opened(at, error)
    } catch (e) {
        log(`pointed_file_opened: ${short(e)}`)
    }
}

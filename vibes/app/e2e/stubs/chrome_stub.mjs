#!/usr/bin/env node
// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. Stands in for google-chrome in the app's tests (DIAGRAMMER_CHROME): backend/external.ts
// runs it to raster an exported png. It starts no browser: it writes a blank png of the --window-size it was given
// (which is higher than the picture: external.ts cuts the screenshot to the picture's rows) to the --screenshot path, and appends what it was run with, and the svg it was pointed at, to $STUB_LOG as one
// JSON line. STUB_CHROME_FAILS=1: it writes nothing and ends with 3, as a chrome that could not run.
import fs from "node:fs"
import zlib from "node:zlib"
import { fileURLToPath } from "node:url"

const args = process.argv.slice(2)
const value = (flag) => {
    const found = args.find(a => a.startsWith(`${flag}=`))
    return found === undefined ? null : found.slice(flag.length + 1)
}
const shot = value("--screenshot")
const [w, h] = (value("--window-size") ?? "0,0").split(",").map(Number)
const page = args.find(a => a.startsWith("file://"))
let svg = null
if (page !== undefined) {
    try { svg = fs.readFileSync(fileURLToPath(page), "utf8") } catch { /* not there */ }
}
if (process.env.STUB_LOG) fs.appendFileSync(process.env.STUB_LOG, JSON.stringify({ stub: "chrome", args, w, h, svg }) + "\n")
if (process.env.STUB_CHROME_FAILS === "1" || shot === null) process.exit(3)

// a png: the signature, then IHDR, IDAT and IEND, each a length, a name, its data and a crc of the last two
const TABLE = new Int32Array(256).map((_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c
})
function crc(bytes) {
    let c = -1
    for (const b of bytes) c = TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
    return (c ^ -1) >>> 0
}
function chunk(name, data) {
    const body = Buffer.concat([Buffer.from(name, "ascii"), data])
    const out = Buffer.alloc(8 + data.length + 4)
    out.writeUInt32BE(data.length, 0)
    body.copy(out, 4)
    out.writeUInt32BE(crc(body), 8 + data.length)
    return out
}
const header = Buffer.alloc(13)
header.writeUInt32BE(w, 0)
header.writeUInt32BE(h, 4)
header.set([8, 0, 0, 0, 0], 8)   // 8 bits, one gray channel
const rows = Buffer.alloc((w + 1) * h, 0xff)
for (let y = 0; y < h; y++) rows[y * (w + 1)] = 0   // each row starts with its filter: none
fs.writeFileSync(shot, Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header), chunk("IDAT", zlib.deflateSync(rows)), chunk("IEND", Buffer.alloc(0)),
]))

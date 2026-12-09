// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// The fixture helper (specs/diagram.ts, "the fixture helper"): reads a JSON file as though its
// content had been passed as an argument. The hash pins what the file must hold, so the same call
// always gives the same value or no value at all. A pure helper file, not a module, called only by
// Diagram: the one place of the backend that reads the disk, the wrapper of node's fs and crypto
// (so the page never bundles it).
import * as fs from "node:fs"
import * as crypto from "node:crypto"
import { type YldResult, ok, err, isStr } from "./_util.ts"
import type { Path, Sha256 } from "./_diagram.ts"

// the JSON value in the file at <path>, whose bytes must have the sha256 <hash>. An err names <path> as it was
// given. Who calls with the hash of another content has the wrong fixture: a bug in the caller, or a replay next
// to a file that has changed since
export function read(path: Path, hash: Sha256): YldResult<unknown> {
    if (!isStr(path) || path === "") return err("fixture: path must be a non-empty string")
    if (!isStr(hash)) return err(`fixture ${path}: hash must be a string`)
    // the graceful handling of what fs can throw is here, in its direct wrapper: every failure is one of the errs below
    let bytes: Buffer
    try {
        bytes = fs.readFileSync(path)
    } catch (e) {
        const code = (e as { code?: string }).code
        if (code === "ENOENT" || code === "ENOTDIR") return err(`fixture ${path}: no such file`)
        return err(`fixture ${path}: cannot be read (${code})`)
    }
    const found = crypto.createHash("sha256").update(bytes).digest("hex")
    if (found !== hash) {
        return err(`fixture ${path}: hash is ${found.slice(0, 12)}, expected ${hash.slice(0, 12)}`)
    }
    let value: unknown
    try {
        value = JSON.parse(bytes.toString("utf8"))
    } catch {
        return err(`fixture ${path}: not JSON`)
    }
    return ok(value)
}

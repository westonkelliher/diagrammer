// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// Fixture Implementation //// (spec: specs/fixture.ts)
// Reads a JSON file as though its content had been passed as an argument: the hash pins what the
// file must hold, so the same call always gives the same value or no value at all. The only module
// that reads the disk: the wrapper of node's fs and crypto. No state, ylds only.
import * as fs from "node:fs"
import * as crypto from "node:crypto"
import { type YldResult, ok, err, isObj, isStr } from "./_util.ts"

// -- datashapes -- //
export type Path = string;     // absolute, or relative to the working directory of the process. "~" is not expanded
export type Sha256 = string;   // the sha256 of the file's bytes, 64 hex characters: what `sha256sum <file>` prints

// -- interface -- //
interface _interface {
    read(args: { path: Path, hash: Sha256 }): YldResult<unknown>;
}

export const _muts: string[] = [];

export const _module: _interface = {

    read(args: { path: Path, hash: Sha256 }): YldResult<unknown> {
        if (!isObj(args) || !isStr(args.path) || args.path === "") return err("fixture: path must be a non-empty string")
        if (!isStr(args.hash)) return err(`fixture ${args.path}: hash must be a string`)
        // the graceful handling of what fs can throw is here, in its direct wrapper: every failure is one of the errs below
        let bytes: Buffer
        try {
            bytes = fs.readFileSync(args.path)
        } catch (e) {
            const code = (e as { code?: string }).code
            if (code === "ENOENT" || code === "ENOTDIR") return err(`fixture ${args.path}: no such file`)
            return err(`fixture ${args.path}: cannot be read (${code})`)
        }
        const hash = crypto.createHash("sha256").update(bytes).digest("hex")
        if (hash !== args.hash) {
            return err(`fixture ${args.path}: hash is ${hash.slice(0, 12)}, expected ${args.hash.slice(0, 12)}`)
        }
        let value: unknown
        try {
            value = JSON.parse(bytes.toString("utf8"))
        } catch {
            return err(`fixture ${args.path}: not JSON`)
        }
        return ok(value)
    },
    /* .returns: the JSON value in the file at <path> */
    /* .details: deterministic for its arguments: the content is pinned by <hash>, so two calls that answer give the same value. Who calls with the hash of another content has the wrong fixture: a bug in the caller, or a replay next to a file that has changed since */
    /* .errors: no file at <path> ("fixture <path>: no such file"); the sha256 of its bytes is not <hash> ("fixture <path>: hash is <the first 12 characters of the file's>, expected <the first 12 of <hash>>"); its content is not JSON ("fixture <path>: not JSON"). <path> in these is as it was given */

}

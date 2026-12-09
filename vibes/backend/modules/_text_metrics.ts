// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// TextMetrics Implementation //// (spec: specs/text_metrics.ts)
// How wide text is in DM Sans, regular (400) and bold (700), from a table of advance widths. No
// state, ylds only. The table (dm_sans_widths.ts) is generated from the vendored font files by
// vibes/fonts/gen_widths.mjs. No kerning.
import { type YldResult, ok, err, isObj, isStr, isNum, isBool } from "./_util.ts"
import { UNITS_PER_EM, REGULAR, BOLD } from "./dm_sans_widths.ts"

// -- datashapes -- //
export type Size = { w: number, h: number };

// -- helpers (pure) -- //
const FALLBACK = 0x6e   // "n": what a character the table lacks counts as
const LINE_HEIGHT = 1.25

// the width in pixels of one line of text: the sum of its characters' advances
function line_width(text: string, size: number, bold: boolean): number {
    let table = REGULAR
    if (bold) table = BOLD
    let units = 0
    for (const ch of text) {
        const code = ch.codePointAt(0) as number
        let advance = table[code]
        if (advance === undefined) advance = table[FALLBACK]
        units += advance
    }
    return units * size / UNITS_PER_EM
}

// -- interface -- //
interface _interface {
    width(args: { text: string, size: number, bold: boolean }): YldResult<number>;
    block(args: { text: string, size: number, bold: boolean }): YldResult<Size>;
}

export const _muts: string[] = [];

export const _module: _interface = {

    width(args: { text: string, size: number, bold: boolean }): YldResult<number> {
        if (!isObj(args) || !isStr(args.text)) return err("width: text must be a string")
        if (!isNum(args.size)) return err("width: size must be a number")
        if (!isBool(args.bold)) return err("width: bold must be a boolean")
        if (args.text.includes("\n")) return err("width: text has a line break (block measures several lines)")
        return ok(line_width(args.text, args.size, args.bold))
    },
    /* .returns: the width in pixels of <text> on one line at font size <size>: the sum of its characters' advances, bold or regular. A character the table lacks counts as "n" */
    /* .errors: <text> has a line break */

    block(args: { text: string, size: number, bold: boolean }): YldResult<Size> {
        if (!isObj(args) || !isStr(args.text)) return err("block: text must be a string")
        if (!isNum(args.size)) return err("block: size must be a number")
        if (!isBool(args.bold)) return err("block: bold must be a boolean")
        const lines = args.text.split("\n")
        let widest = 0
        for (const line of lines) {
            let w = 0
            if (line === "") {
                w = line_width(" ", args.size, args.bold)
            } else {
                w = line_width(line, args.size, args.bold)
            }
            if (w > widest) widest = w
        }
        return ok({ w: widest, h: lines.length * args.size * LINE_HEIGHT })
    },
    /* .returns: the box of <text> broken at its line breaks: w is the widest line (an empty line counts as one space), h is lines x <size> x 1.25 */

}

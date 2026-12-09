// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// Palette Implementation //// (spec: specs/palette.ts)
// The colors of a diagram's palette, in order. It never becomes empty. Its state is in memory.
import { type YldResult, type MutResult, OK, ok, err, isObj } from "./_util.ts"
import { palette_problem } from "./checks.ts"
import type { Hex } from "./_color.ts"

// -- state -- //
var colors: Hex[] = ["#000000", "#ffffff"];   // diagram content, not a color of the application: it is not in the theme file

// -- interface -- //
interface _interface {
    set_all(args: { colors: Hex[] }): MutResult;
    colors(args: null): YldResult<Hex[]>;
}

export const _muts = ["set_all"];

export const _module: _interface = {

    set_all(args: { colors: Hex[] }): MutResult {
        if (!isObj(args)) return err("set_all: args must be { colors }")
        const problem = palette_problem(args.colors)
        if (problem !== null) return err(`set_all: ${problem}`)
        colors = [...args.colors]
        return OK
    },
    /* .effect: the palette becomes <colors> */
    /* .errors: <colors> is empty; one of them is not a Hex */

    /** reading **/

    colors(args: null): YldResult<Hex[]> {
        return ok([...colors])
    },
    /* .returns: the palette, in order */

}

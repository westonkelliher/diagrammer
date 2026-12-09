// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// Color Implementation //// (spec: specs/color.ts)
// Colors as the diagram stores them. No state, ylds only. From v1's color.js (splitAlpha).
import { type YldResult, ok, err, isObj, isHex } from "./_util.ts"

// -- datashapes -- //
export type Hex = string;   // "#rrggbb" or "#rrggbbaa", lowercase
export type Split = { hex: Hex, alpha: number };   // hex without alpha; alpha 0 to 1

// -- interface -- //
interface _interface {
    is_hex(args: { text: string }): YldResult<boolean>;
    split_alpha(args: { hex: Hex }): YldResult<Split>;
}

export const _muts: string[] = [];

export const _module: _interface = {

    is_hex(args: { text: string }): YldResult<boolean> {
        if (!isObj(args)) return ok(false)
        return ok(isHex(args.text))
    },
    /* .returns: whether <text> is a Hex */

    split_alpha(args: { hex: Hex }): YldResult<Split> {
        if (!isObj(args) || !isHex(args.hex)) return err(`split_alpha: not a Hex: ${JSON.stringify(args?.hex)}`)
        const hex = args.hex
        if (hex.length === 9) {
            return ok({ hex: hex.slice(0, 7), alpha: parseInt(hex.slice(7), 16) / 255 })
        }
        return ok({ hex, alpha: 1 })
    },
    /* .returns: <hex> without its alpha byte, and the alpha (1 when it has none) */
    /* .errors: <hex> is not a Hex */

}

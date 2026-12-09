// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. From v1's color.js
// note: the core cut of full/specs/color.ts: the protos of later increments (+inc1..4 there) are left out, and a sentence here that says "since +incN" is not for now

/**** Color ****/
/* .description: colors as the diagram stores them ("#rrggbb", or "#rrggbbaa" with alpha) and as the color editor's sliders see them (OKLCH). No state, ylds only. The page bundles this module too: a slider being scrubbed is frontend state and needs no roundtrip. */

/*** datashapes ***/
type Hex = string;   // "#rrggbb" or "#rrggbbaa", lowercase
type Split = { hex: Hex, alpha: number };   // hex without alpha; alpha 0 to 1

/*** protos ***/
interface _interface {

    is_hex(text: string): boolean;
    /* .returns: whether <text> is a Hex: "#" and 6 or 8 hex digits, lowercase ("#AABBCC" is not one) */

    split_alpha(hex: Hex): Split;
    /* .returns: <hex> without its alpha byte, and the alpha (1 when it has none) */
    /* .errors: <hex> is not a Hex */

}

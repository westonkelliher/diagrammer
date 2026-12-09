// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. From v1's color.js

/**** Color ****/
/* .description: colors as the diagram stores them ("#rrggbb", or "#rrggbbaa" with alpha) and as the color editor's sliders see them (OKLCH). No state, ylds only. The page bundles this module too: a slider being scrubbed is frontend state and needs no roundtrip. */

/*** datashapes ***/
type Hex = string;   // "#rrggbb" or "#rrggbbaa", lowercase
type Split = { hex: Hex, alpha: number };   // hex without alpha; alpha 0 to 1
type Oklch = { l: number, c: number, h: number, a: number };   // l 0-1, c 0-0.37, h 0-360, a 0-1  // +inc1
type Fitted = { hex: Hex, clipped: boolean };   // clipped: chroma was lowered to fit sRGB  // +inc1

/*** protos ***/
interface _interface {

    is_hex(text: string): boolean;
    /* .returns: whether <text> is a Hex: "#" and 6 or 8 hex digits, lowercase ("#AABBCC" is not one) */

    split_alpha(hex: Hex): Split;
    /* .returns: <hex> without its alpha byte, and the alpha (1 when it has none) */
    /* .errors: <hex> is not a Hex */

    /** +inc1: the color editor **/

    from_oklch(color: Oklch): Fitted;
    /* .returns: the Hex of <color>, its chroma lowered until it fits sRGB; an alpha byte only when a is below 1 */

    to_oklch(hex: Hex): Oklch;
    /* .returns: <hex> as OKLCH; h is 0 for a gray */
    /* .errors: <hex> is not a Hex */

}

// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston
// note: the core cut of full/specs/palette.ts: the protos of later increments (+inc1..4 there) are left out, and a sentence here that says "since +incN" is not for now

/**** Palette ****/
/* .description: the colors of a diagram's palette, in order. It starts with black and white. An element keeps its own copy of the color it was drawn in, so changing or removing a palette color changes no element. The palette never becomes empty. Its state is in memory. */
import { type Hex } from "./color.js";

/*** state ***/
var colors: Hex[] = ["#000000", "#ffffff"];   // diagram content, not a color of the application: it is not in the theme file

/*** protos ***/
interface _interface {

    set_all(colors: Hex[]);
    /* .effect: the palette becomes <colors> */
    /* .errors: <colors> is empty; one of them is not a Hex */

    /** reading **/

    colors(): Hex[];
    /* .returns: the palette, in order */

}

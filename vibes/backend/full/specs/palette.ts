// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston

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

    /** +inc1: the color editor **/

    add(hex: Hex);
    /* .effect: <hex> goes last in the palette */
    /* .errors: <hex> is not a Hex */

    change(index: number, hex: Hex);
    /* .effect: the color at <index> becomes <hex> */
    /* .errors: no color at <index>; <hex> is not a Hex */

    remove(index: number);
    /* .effect: takes the color at <index> out */
    /* .errors: no color at <index>; it is the only one */

    /** reading **/

    colors(): Hex[];
    /* .returns: the palette, in order */

}

// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston

/**** Tools ****/
/* .description: the tool in hand and the color new elements are drawn in. It starts with the move tool and black. Its state is in memory. */
import { type Hex } from "./color.js";

/*** datashapes ***/
type Tool = "move" | "box" | "text" | "line" | "brush";

/*** state ***/
var tool: Tool = "move";
var color: Hex = "#000000";

/*** protos ***/
interface _interface {

    take(tool: Tool);
    /* .effect: the tool in hand becomes <tool> */
    /* .errors: <tool> is not a Tool */

    use_color(hex: Hex);
    /* .effect: the color in hand becomes <hex> */

    tool(): Tool;
    /* .returns: state.tool */

    color(): Hex;
    /* .returns: state.color */

}

// created: 2026-12-09, last_edited: 2026-12-09, author: claude
//// Tools Implementation //// (spec: specs/tools.ts)
// The tool in hand and the color new elements are drawn in. Its state is in memory.
import { type YldResult, type MutResult, OK, ok, err, isObj, isHex } from "./_util.ts"
import type { Hex } from "./_color.ts"

// -- datashapes -- //
export type Tool = "move" | "box" | "text" | "line" | "brush";

// -- state -- //
var tool: Tool = "move";
var color: Hex = "#000000";

// -- helpers (pure) -- //
function is_tool(x: unknown): x is Tool {
    return x === "move" || x === "box" || x === "text" || x === "line" || x === "brush"
}

// -- interface -- //
interface _interface {
    take(args: { tool: Tool }): MutResult;
    use_color(args: { hex: Hex }): MutResult;
    tool(args: null): YldResult<Tool>;
    color(args: null): YldResult<Hex>;
}

export const _muts = ["take", "use_color"];

export const _module: _interface = {

    take(args: { tool: Tool }): MutResult {
        if (!isObj(args) || !is_tool(args.tool)) return err(`take: not a Tool: ${JSON.stringify(args?.tool)}`)
        tool = args.tool
        return OK
    },
    /* .effect: the tool in hand becomes <tool> */
    /* .errors: <tool> is not a Tool */

    use_color(args: { hex: Hex }): MutResult {
        if (!isObj(args) || !isHex(args.hex)) return err(`use_color: not a Hex: ${JSON.stringify(args?.hex)}`)
        color = args.hex
        return OK
    },
    /* .effect: the color in hand becomes <hex> */

    tool(args: null): YldResult<Tool> {
        return ok(tool)
    },
    /* .returns: state.tool */

    color(args: null): YldResult<Hex> {
        return ok(color)
    },
    /* .returns: state.color */

}

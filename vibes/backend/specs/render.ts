// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. A port of v1: what this spec does not say about the markup (halo widths, dash pattern, tint opacity, the arrow head, the kickback arrow, the label and its connector) is as vibes/prototype/web/js/render.js and model.js draw it. Tests pin structure (layer order, data-id groups, which parts are there), not exact strings
// note: 09-Dec (vibes/TODO_plus3_export.md) the arrow head is an open chevron, as the line tool's icon has (weston; specs/shapes.ts, LineGeom.head), not v1's filled triangle; and the edge of a line runs to its head and under all of it (v1 since its commit 7739625). Before, v1 and this port stopped the edge head_len + 6 before p3 and the head had none, so an arrow's last stretch and its head ran into what they crossed
// note: from v1's render.js; the idea of a pure module that builds the whole svg is ~/dev/vibes/propeller specs/prop_render.ts
// note: cut from full/specs/render.ts by tools/cut_core.py: the core and +inc2 and +inc3 and +inc4 and +inc5. What is of another increment (marked +incN there) is left out

/**** Render ****/
/* .description: elements to SVG markup. No state, no DOM, ylds only. The one drawing code of the diagram: the backend uses it for the snapshot thumbnails and the export, the page has its own copy, built into its script (bundled at build time: the page never calls the backend to draw), and draws the canvas with it (the vsj's elements with the drag in progress laid over them), so what is exported is what is on screen. Layers, bottom to top: boxes, brush strokes, lines, line labels, text; within a layer, in the order given. Every stroke has an edge in the paper's color so it looks to pass over what is under it: all round a box and a text; along a line from 8px after its start to its arrow head and under the whole head (the start still touches what it is on; the tip of the head is the line's end); the kickback arrow has the same along its length and under its head. A line is drawn from Shapes.line_geom and nothing of it is worked out here. Its stroke is the curve's path with stroke-dasharray <dash> and stroke-dashoffset <dash_offset> (it ends at the head's vertex), with a dot of the line's width at p0 for a round start. Its head is the three points of <head> as one open path (no fill), stroked in the line's color and width with round ends and a round corner; the kickback arrow is a stroke from kickback[0] to kickback_head[1] and its head <kickback_head> the same way, both max(1.5, width x 0.75) wide. The edges are those same paths 6px wider in the paper's color: the curve's path shown only from edge.from to edge.to (not at all when edge is null), the head's path, the kickback's two. All of a line's edges are drawn before its stroke and its heads; the head and its edge only when the line is longer than 1px. With targets, a line's click target is its curve and its head, each 12px wider than the line. With <paper> null an edge has the class "halo" (the page's css gives it the paper's color); with a Hex the color is written in, so an exported picture has the same edges. A color's alpha fades the whole element as one: it is painted in the color without its alpha byte, at the opacity of that byte (the color helper's split_alpha: specs/shapes.ts, at Hex). */
import { type Hex, type Element, type ElementId } from "./shapes.js";

/*** child_modules ***/
/* @child Shapes shapes.ts */

/*** protos ***/
interface _interface {

    page_svg(elements: Element[], targets: boolean, paper: Hex | null, hide: ElementId | null, hide_label: ElementId | null): string;
    /* .returns: the inside of an <svg> whose viewBox is the page: the paper, then <elements> in their layers. <targets> true: each element is a <g class="el" data-id> with a wide invisible stroke to click on, and a label a <g class="el lbl" data-part="label">; false: no ids and nothing to click (a thumbnail, an export). <paper> null: the paper and the edges take their color from the page's css (class "page", "halo"); a Hex: it is written in. <hide> is left out, and so is the label of <hide_label>: the page draws its text editor there */
    /* .details: the paper is the first thing in it, exactly `<rect x="0" y="0" width="100%" height="100%" fill="<paper>"/>` for a Hex, and `<rect class="page" x="0" y="0" width="100%" height="100%"/>` for null */
    /* .details: a line's label is drawn when Shapes.line_geom's label_text is not "": that text, in label_box. A line that points at a file has it underlined (text-decoration="underline": it is a link), in a thumbnail and an export too; with <targets> its label's group has the class "file" as well ("el lbl file") and a <title> holding the file's path, so the page can show a hand over it and what a shift click opens */
    /* .errors: one of <elements> is not a whole element of its type (specs/shapes.ts): a color that is not a Hex is refused, not painted */

    /** export **/

    document_svg(elements: Element[], w: number, h: number, paper: Hex): string;
    /* .returns: a whole SVG document of a <w> x <h> page, exactly: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 <w> <h>" width="<w>" height="<h>"><style>.dg-text{font-family:"DM Sans",sans-serif;white-space:pre}</style>`, then page_svg(<elements>, false, <paper>, null, null), then `</svg>`. <w> and <h> are written as JSON writes a number */
    /* .details: every text of the markup has the class "dg-text". The document names the font and does not hold it: who writes the file puts the font's data (@font-face rules) at the start of the one <style> (external.ts, export), so the file draws the same on a machine without DM Sans. Left as it is, it still draws, in the viewer's own sans-serif */
    /* .errors: what page_svg refuses; <w> or <h> is not a number above 0; <paper> is not a Hex */

}

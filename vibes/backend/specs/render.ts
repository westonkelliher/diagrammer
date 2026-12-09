// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. A port of v1: what this spec does not say about the markup (halo widths, dash pattern, tint opacity, the arrow head, the kickback arrow, the label and its connector) is as vibes/prototype/web/js/render.js and model.js draw it. Tests pin structure (layer order, data-id groups, which parts are there), not exact strings
// note: from v1's render.js; the idea of a pure module that builds the whole svg is ~/dev/vibes/propeller specs/prop_render.ts
// note: the core cut of full/specs/render.ts: the protos of later increments (+inc1..4 there) are left out, and a sentence here that says "since +incN" is not for now

/**** Render ****/
/* .description: elements to SVG markup. No state, no DOM, ylds only. The one drawing code of the diagram: the backend uses it for the snapshot thumbnails and the export, the page has its own copy, built into its script (bundled at build time: the page never calls the backend to draw), and draws the canvas with it (the vsj's elements with the drag in progress laid over them), so what is exported is what is on screen. Layers, bottom to top: boxes, brush strokes, lines, line labels, text; within a layer, in the order given. Every stroke has an edge in the paper's color so it looks to pass over what is under it: all round a box and a text, along the length of a line but not at its ends. A color's alpha fades the whole element as one: it is painted in the color without its alpha byte, at the opacity of that byte (the color helper's split_alpha: specs/shapes.ts, at Hex). */
import { type Hex, type Element, type ElementId } from "./shapes.js";

/*** child_modules ***/
/* @child Shapes shapes.ts */

/*** protos ***/
interface _interface {

    page_svg(elements: Element[], targets: boolean, paper: Hex | null, hide: ElementId | null, hide_label: ElementId | null): string;
    /* .returns: the inside of an <svg> whose viewBox is the page: the paper, then <elements> in their layers. <targets> true: each element is a <g class="el" data-id> with a wide invisible stroke to click on, and a label a <g class="el lbl" data-part="label">; false: no ids and nothing to click (a thumbnail, an export). <paper> null: the paper and the edges take their color from the page's css (class "page", "halo"); a Hex: it is written in. <hide> is left out, and so is the label of <hide_label>: the page draws its text editor there */
    /* .errors: one of <elements> is not a whole element of its type (specs/shapes.ts): a color that is not a Hex is refused, not painted */

}

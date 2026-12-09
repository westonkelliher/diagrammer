// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. Replaces v1's canvas measureText, which only a browser has
// note: the core cut of full/specs/text_metrics.ts: the protos of later increments (+inc1..4 there) are left out, and a sentence here that says "since +incN" is not for now

/**** TextMetrics ****/
/* .description: how wide text is in the diagram's font, from a table of advance widths that is part of the module. The font is DM Sans in two weights, regular (400) and bold (700); its files are vendored under vibes/ (the page and the export load the same files), and the implementor generates the table from them: this spec names the font, the weights and the fallback rule, not the numbers. The fallback: a character the table lacks counts as "n". No state, ylds only. A table and no browser, so the backend, an LLM's export and the page all get the same box around the same text. Kerning is left out: a width can be a few pixels off what the browser paints, which only shows in the box around a label. */

/*** datashapes ***/
type Size = { w: number, h: number };

/*** protos ***/
interface _interface {

    width(text: string, size: number, bold: boolean): number;
    /* .returns: the width in pixels of <text> on one line at font size <size>: the sum of its characters' advances, bold or regular. A character the table lacks counts as "n" */
    /* .errors: <text> has a line break */

    block(text: string, size: number, bold: boolean): Size;
    /* .returns: the box of <text> broken at its line breaks: w is the widest line (an empty line counts as one space), h is lines x <size> x 1.25 */

}

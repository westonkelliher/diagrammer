// +inc4
// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston
// > [initial_brainstorm.txt] lines carry from_box, to_box under the hood / so it's easier for an LLM to read

/**** Outline ****/
/* .description: a snapshot as an LLM reads it: boxes with a title, arrows between boxes, and what is left over. No state, ylds only. A text belongs to the smallest box whose rect holds its top left corner; a box's title is the topmost text that belongs to it ("" when none); a box is inside the smallest other box that holds its whole rect. */
import { type Rect } from "./bezier.js";
import { type Element, type ElementId } from "./elements.js";

/*** datashapes ***/
type BoxLine = { id: ElementId, title: string, rect: Rect, inside: ElementId | null };
type Arrow = { id: ElementId, from_box: ElementId | null, from_title: string, to_box: ElementId | null, to_title: string, label: string, kickback: boolean, file: string | null };
type TextLine = { id: ElementId, text: string, in_box: ElementId | null };
type Description = { boxes: BoxLine[], arrows: Arrow[], texts: TextLine[], brush_strokes: number };

/*** protos ***/
interface _interface {

    describe(elements: Element[]): Description;
    /* .returns: <elements> as boxes, arrows and texts, each list in the order added; a line's from_box and to_box as the line has them */

}

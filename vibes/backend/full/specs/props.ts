// +inc1
// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. From v1's model.js (PROPS, mutualProps) and main.js (applyProp)

/**** Props ****/
/* .description: which properties an element type has and what may be set on them: the table behind the edit pane, which shows only the properties that every selected element has. No state, ylds only. The table: color (all four types), width 1-24 (box, line, brush), fill none/tint/solid and radius 0-60 (box), dashed (box, line), text, size 8-120 and bold (text), label and kickback (line), file (line, since +inc3). */
import { type Element } from "./elements.js";

/*** datashapes ***/
type PropName = "color" | "width" | "fill" | "radius" | "dashed" | "text" | "size" | "bold" | "label" | "kickback" | "file";
type PropValue = string | number | boolean | null;
type Field = {
    prop: PropName,
    kind: "color" | "number" | "enum" | "bool" | "text" | "string" | "path",   // which control the edit pane draws
    min: number | null, max: number | null,   // of a number
    options: string[],                        // of an enum
    value: PropValue,                         // what every element has; null when mixed is true
    mixed: boolean,                           // the elements differ
};

/*** protos ***/
interface _interface {

    fields(elements: Element[]): Field[];
    /* .returns: one Field per property that every one of <elements> has, in the table's order; [] for no elements */

    has(element: Element, prop: PropName): boolean;
    /* .returns: whether the type of <element> has <prop> */

    fitted(prop: PropName, value: PropValue): PropValue;
    /* .returns: <value> as it is stored: a number clamped to the property's min and max; anything else as given */
    /* .errors: <value> is not of the property's kind: not a finite number, not one of the options, not a boolean, not a string (file also takes null) */

    with_prop(element: Element, prop: PropName, value: PropValue): Element;
    /* .returns: <element> with <prop> set to fitted(<prop>, <value>) */
    /* .errors: has(<element>, <prop>) is false; what fitted refuses */

}

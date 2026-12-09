// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// The rules of a color as the diagram stores it (Hex: specs/shapes.ts, at Hex). A pure helper file,
// not a module: no state, no protos, tested through its users (Doc, Render, Vsj; the page bundles
// it with them). From v1's color.js (splitAlpha).
import type { Hex } from "./_shapes.ts"

// whether <text> is a Hex: "#rrggbb", or "#rrggbbaa" with alpha, lowercase
export function is_hex(text: unknown): text is Hex {
    return typeof text === "string" && /^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(text)
}

// <hex> without its alpha byte, and the alpha, 0 to 1 (byte / 255; 1 when it has none). <hex> must be a Hex
export function split_alpha(hex: Hex): { hex: Hex, alpha: number } {
    if (hex.length === 9) {
        return { hex: hex.slice(0, 7), alpha: parseInt(hex.slice(7), 16) / 255 }
    }
    return { hex, alpha: 1 }
}

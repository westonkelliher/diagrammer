// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. Lays a Json Patch (RFC 6902) of the backend over the page's vsj. The backend's diff
// has only add, remove and replace, and an array is always replaced whole (specs/vsj.ts get_diff).
import type { JsonPatch } from "./backend.ts"

// RFC 6901: one segment of a pointer, unescaped
function segment(text: string): string {
    return text.replace(/~1/g, "/").replace(/~0/g, "~")
}

export function apply_patch(doc: unknown, patch: JsonPatch) {
    for (const op of patch) {
        const parts = op.path.split("/").slice(1).map(segment)
        if (parts.length === 0) throw new Error(`patch: cannot ${op.op} the whole document`)
        let parent = doc as Record<string, unknown>
        for (let i = 0; i < parts.length - 1; i++) {
            const next = parent[parts[i]]
            if (next === null || typeof next !== "object") throw new Error(`patch: nothing at ${op.path}`)
            parent = next as Record<string, unknown>
        }
        const key = parts[parts.length - 1]
        if (op.op === "add" || op.op === "replace") {
            parent[key] = op.value
        } else if (op.op === "remove") {
            delete parent[key]
        } else {
            throw new Error(`patch: op ${op.op} is not one the backend sends`)
        }
    }
}

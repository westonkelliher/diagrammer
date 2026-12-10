// Undo / redo: a stack of document references (research.md 6). Documents are immutable, so an entry is cheap.
import type { Diagram } from "./model.ts";

export type Entry = { diagram: Diagram; shown: number };
export type History = { entries: Entry[]; index: number; saved: Diagram };

const LIMIT = 500;

/** A fresh history; the starting document counts as saved. */
export function createHistory(diagram: Diagram, shown = 0): History {
  return { entries: [{ diagram, shown }], index: 0, saved: diagram };
}

/** One finished change. Anything that was undone is dropped. */
export function push(h: History, entry: Entry): void {
  h.entries.length = h.index + 1;
  h.entries.push(entry);
  if (h.entries.length > LIMIT) h.entries.shift();
  h.index = h.entries.length - 1;
}

export const current = (h: History): Entry => h.entries[h.index];
export const canUndo = (h: History): boolean => h.index > 0;
export const canRedo = (h: History): boolean => h.index < h.entries.length - 1;

/** Steps back. The snapshot to show is the one the undone change was made in, when it still exists. */
export function undo(h: History): Entry | null {
  if (!canUndo(h)) return null;
  const undone = h.entries[h.index];
  h.index--;
  const now = h.entries[h.index];
  return { diagram: now.diagram, shown: undone.shown < now.diagram.snapshots.length ? undone.shown : now.shown };
}

export function redo(h: History): Entry | null {
  if (!canRedo(h)) return null;
  h.index++;
  return h.entries[h.index];
}

export function markSaved(h: History): void {
  h.saved = current(h).diagram;
}
export const isUnsaved = (h: History): boolean => current(h).diagram !== h.saved;

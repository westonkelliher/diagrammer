// fetch wrappers for the server API (contracts/http-api.md).
import type { DiagramTheme } from "./model.ts";

export type Info = { app: string; folder: string; open: string | null };

async function failure(res: Response): Promise<Error> {
  let message = `${res.status} ${res.statusText}`;
  try {
    const body = await res.json();
    if (body && typeof body.error === "string") message = body.error;
  } catch { /* not JSON */ }
  return new Error(message);
}

export async function getInfo(): Promise<Info> {
  const res = await fetch("/api/info");
  if (!res.ok) throw await failure(res);
  return res.json();
}

export async function getDiagramTheme(): Promise<DiagramTheme> {
  const res = await fetch("/web/diagram-theme.json");
  if (!res.ok) throw await failure(res);
  return res.json();
}

export type Listed = { name: string; mtime: number };
export const NAME_RULE = /^[A-Za-z0-9][A-Za-z0-9 _.-]*$/;

export async function listDiagrams(): Promise<Listed[]> {
  const res = await fetch("/api/diagrams");
  if (!res.ok) throw await failure(res);
  return res.json();
}

/** The file's text, unparsed: the page validates it. */
export async function loadDiagram(name: string): Promise<string> {
  const res = await fetch("/api/diagrams/" + encodeURIComponent(name));
  if (!res.ok) throw await failure(res);
  return res.text();
}

export async function saveDiagram(name: string, text: string): Promise<void> {
  const res = await fetch("/api/diagrams/" + encodeURIComponent(name), { method: "PUT", body: text });
  if (!res.ok) throw await failure(res);
}

/** Opens a file in the user's editor. Resolves only when the editor really has it; rejects with the reason otherwise. */
export async function openFile(path: string): Promise<void> {
  const res = await fetch("/api/open", { method: "POST", body: JSON.stringify({ path }) });
  if (!res.ok) throw await failure(res);
}

/** Writes an export next to the diagrams; resolves to the file's path. */
export async function exportFile(fileName: string, body: string | Blob): Promise<string> {
  const res = await fetch("/api/export/" + encodeURIComponent(fileName), { method: "POST", body });
  if (!res.ok) throw await failure(res);
  return (await res.json()).path;
}

/** A served file as a data URI (the font an exported SVG carries inside it). */
export async function dataUri(url: string, type: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw await failure(res);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${type};base64,${btoa(binary)}`;
}

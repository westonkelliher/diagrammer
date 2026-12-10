// Diagrammer server: static files, type-stripped .ts, and the small API of contracts/http-api.md.
// Usage: node server.ts <folder | file.json>     Env: PORT (default 3140), DIAGRAMMER_OPENER
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { stripTypeScriptTypes } from "node:module";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(ROOT, "web");
const PORT = Number(process.env.PORT ?? 3140);

const target = path.resolve(process.argv[2] ?? path.join(ROOT, "diagrams"));
const startedOnFile = target.endsWith(".json");
const FOLDER = startedOnFile ? path.dirname(target) : target;
const OPEN_NAME = startedOnFile ? path.basename(target, ".json") : null;
fs.mkdirSync(FOLDER, { recursive: true });

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".ts": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

type Res = http.ServerResponse;

function send(res: Res, status: number, type: string, body: string | Buffer): void {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
}
function json(res: Res, status: number, value: unknown): void {
  send(res, status, MIME[".json"], JSON.stringify(value));
}
function fail(res: Res, status: number, message: string): void {
  json(res, status, { error: message });
}

// .ts files are served as JS with the types stripped; one strip per file change.
const stripped = new Map<string, { mtime: number; js: string }>();
function stripTs(file: string): string {
  const mtime = fs.statSync(file).mtimeMs;
  const hit = stripped.get(file);
  if (hit && hit.mtime === mtime) return hit.js;
  const js = stripTypeScriptTypes(fs.readFileSync(file, "utf8"));
  stripped.set(file, { mtime, js });
  return js;
}

function serveStatic(res: Res, rel: string): void {
  const file = path.join(WEB, rel);
  if (!file.startsWith(WEB + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return fail(res, 404, "not found");
  }
  const ext = path.extname(file);
  const type = MIME[ext] ?? "application/octet-stream";
  if (ext === ".ts") return send(res, 200, type, stripTs(file));
  send(res, 200, type, fs.readFileSync(file));
}

type Handler = (req: http.IncomingMessage, res: Res, url: URL) => void | Promise<void>;
// "<METHOD> <path prefix>" → handler; the longest matching prefix wins.
const routes: Array<[string, string, Handler]> = [];
function route(method: string, prefix: string, handler: Handler): void {
  routes.push([method, prefix, handler]);
  routes.sort((a, b) => b[1].length - a[1].length);
}

route("GET", "/api/info", (_req, res) => {
  json(res, 200, { app: "diagrammer", folder: FOLDER, open: OPEN_NAME });
});

// ---- diagrams ----

const NAME = /^[A-Za-z0-9][A-Za-z0-9 _.-]*$/;

function readBody(req: http.IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
/** Writes through a temp file and a rename, so a crash never leaves half a file. */
function writeWhole(file: string, body: string | Buffer): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, body);
  fs.renameSync(tmp, file);
}

route("GET", "/api/diagrams", (_req, res, url) => {
  const rest = decodeURIComponent(url.pathname).slice("/api/diagrams".length);
  if (rest === "" || rest === "/") {
    const list = fs.readdirSync(FOLDER)
      .filter((f) => f.endsWith(".json") && NAME.test(f.slice(0, -5)))
      .map((f) => ({ name: f.slice(0, -5), mtime: fs.statSync(path.join(FOLDER, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
    return json(res, 200, list);
  }
  const name = rest.slice(1);
  if (!NAME.test(name)) return fail(res, 400, "bad name");
  const file = path.join(FOLDER, name + ".json");
  if (!fs.existsSync(file)) return fail(res, 404, `no diagram named ${name}`);
  send(res, 200, "text/plain; charset=utf-8", fs.readFileSync(file));
});

route("PUT", "/api/diagrams/", async (req, res, url) => {
  const name = decodeURIComponent(url.pathname).slice("/api/diagrams/".length);
  if (!NAME.test(name)) return fail(res, 400, "bad name");
  const body = (await readBody(req)).toString("utf8");
  try {
    JSON.parse(body);
  } catch {
    return fail(res, 400, "body is not JSON");
  }
  writeWhole(path.join(FOLDER, name + ".json"), body);
  json(res, 200, { ok: true });
});

// ---- exports ----

route("POST", "/api/export/", async (req, res, url) => {
  const file = decodeURIComponent(url.pathname).slice("/api/export/".length);
  const m = /^(.+)\.(svg|png)$/.exec(file);
  if (!m || !NAME.test(m[1])) return fail(res, 400, "bad export name");
  const body = await readBody(req);
  if (body.length === 0) return fail(res, 400, "empty export");
  const out = path.join(FOLDER, "exports", file);
  writeWhole(out, body);
  json(res, 200, { path: out });
});

// ---- opening a file in the editor ----

const OPENER = process.env.DIAGRAMMER_OPENER ?? path.join(ROOT, "opener.sh");
const OPEN_TIMEOUT_MS = 5000;

/** Runs the opener on one absolute path. Resolves null on exit 0, else why it failed. */
function runOpener(file: string): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(OPENER, [file], { timeout: OPEN_TIMEOUT_MS }, (error) => {
      if (!error) return resolve(null);
      if (error.killed) return resolve("the editor did not start within 5 s");
      resolve(`the opener failed (${error.code ?? error.message})`);
    });
  });
}

route("POST", "/api/open", async (req, res) => {
  let wanted: unknown;
  try {
    wanted = JSON.parse((await readBody(req)).toString("utf8")).path;
  } catch {
    return fail(res, 400, "body is not JSON");
  }
  if (typeof wanted !== "string" || wanted === "") return fail(res, 400, "no path");
  const file = path.resolve(FOLDER, wanted); // a relative path is from the diagrams folder
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return fail(res, 404, `no file at ${file}`);
  const problem = await runOpener(file);
  if (problem) return fail(res, 502, problem);
  json(res, 200, { ok: true }); // only now: the opener said the file is open
});

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const pathname = decodeURIComponent(url.pathname);
  const method = req.method ?? "GET";
  for (const [m, prefix, handler] of routes) {
    if (m === method && pathname.startsWith(prefix)) {
      Promise.resolve(handler(req, res, url)).catch((e) => fail(res, 500, String(e)));
      return;
    }
  }
  if (method === "GET" && pathname === "/") return serveStatic(res, "index.html");
  if (method === "GET" && pathname.startsWith("/web/")) return serveStatic(res, pathname.slice(5));
  fail(res, 404, "not found");
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`diagrammer on http://localhost:${PORT}  folder ${FOLDER}`);
});

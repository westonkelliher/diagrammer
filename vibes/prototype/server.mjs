// server.mjs — serves web/ and reads/writes diagrams (one JSON file each) in DIAGRAMS_DIR. No dependencies.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(HERE, 'web');
const PORT = Number(process.env.PORT || 3121);
const DIR = path.resolve(process.env.DIAGRAMS_DIR || path.join(HERE, '..', '..', 'diagrams'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };

const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};
const safeName = n => /^[\w.\- ]{1,100}$/.test(n) && !n.startsWith('.') ? n.replace(/\.json$/, '') : null;
const readBody = req => new Promise((ok, bad) => { let b = ''; req.on('data', c => (b += c)); req.on('end', () => ok(b)); req.on('error', bad); });

async function api(req, res, rest) {
  await fs.mkdir(DIR, { recursive: true });
  if (rest === '' && req.method === 'GET') {
    const names = (await fs.readdir(DIR)).filter(n => n.endsWith('.json'));
    const list = await Promise.all(names.map(async n => ({ name: n.slice(0, -5), mtime: (await fs.stat(path.join(DIR, n))).mtimeMs })));
    return send(res, 200, { dir: DIR, files: list.sort((a, b) => b.mtime - a.mtime) });
  }
  const name = safeName(decodeURIComponent(rest.slice(1)));
  if (!name) return send(res, 400, { error: 'bad name' });
  const file = path.join(DIR, name + '.json');
  if (req.method === 'GET') {
    try { return send(res, 200, await fs.readFile(file)); } catch { return send(res, 404, { error: 'not found' }); }
  }
  if (req.method === 'PUT') {
    const body = await readBody(req);
    try { JSON.parse(body); } catch { return send(res, 400, { error: 'not json' }); }
    await fs.writeFile(file + '.tmp', body);
    await fs.rename(file + '.tmp', file);
    return send(res, 200, { ok: true, name, path: file });
  }
  send(res, 405, { error: 'method' });
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/health') return send(res, 200, { ok: true });
    if (url.pathname.startsWith('/api/diagrams')) return await api(req, res, url.pathname.slice('/api/diagrams'.length));
    const p = path.normalize(path.join(WEB, url.pathname === '/' ? 'index.html' : url.pathname));
    if (!p.startsWith(WEB)) return send(res, 403, 'no', 'text/plain');
    send(res, 200, await fs.readFile(p), TYPES[path.extname(p)] || 'application/octet-stream');
  } catch (e) {
    send(res, e.code === 'ENOENT' ? 404 : 500, String(e.message), 'text/plain');
  }
}).listen(PORT, () => console.log(`diagrammer on http://localhost:${PORT}  (diagrams: ${DIR})`));

// Kleiner Webserver zum lokalen Spielen: node tools/serve.mjs [Port]
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = normalize(join(fileURLToPath(import.meta.url), '..', '..'));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8' };
export function serve(port = 5180, base = root) {
  return new Promise((ok, fail) => {
    const s = http.createServer(async (q, r) => {
      try {
        let p = normalize(join(base, decodeURIComponent(new URL(q.url, 'http://x').pathname)));
        if (p !== normalize(base) && !p.startsWith(normalize(base).replace(/[\\/]$/, '') + sep)) throw 0;
        if (p.endsWith(sep)) p += 'index.html';
        const d = await readFile(p); r.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache' }); r.end(d);
      } catch { r.writeHead(404); r.end('Nicht gefunden'); }
    });
    s.on('error', fail); s.listen(port, '127.0.0.1', () => ok(s));
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const port = +process.argv[2] || 5180; await serve(port); console.log(`Ultimate Ramp läuft: http://localhost:${port}`); }

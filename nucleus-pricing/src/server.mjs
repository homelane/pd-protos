// Nucleus Pricing: the server, on 127.0.0.1 only. Serves the page and .data/pricing.json (npm run snapshot). It reads
// nothing else, writes nothing and calls nothing outside this Mac. HomeLane's costs and margins: never put this online.
//   npm start   http://127.0.0.1:5287
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { OUT } from './snapshot.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
export const PORT = Number(process.env.NP_PORT ?? 5287);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json' };
const send = (res, status, body, type = TYPES['.json']) => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:", 'x-robots-tag': 'noindex' });
  res.end(body);
};

export function handle(req, res) {
  const p = new URL(req.url ?? '/', 'http://x').pathname;
  if (req.method !== 'GET') return send(res, 405, '{"error":"read only"}');
  if (p === '/' || p === '/index.html') return send(res, 200, fs.readFileSync(path.join(ROOT, 'web/index.html')), TYPES['.html']);
  if (p === '/app.js') return send(res, 200, fs.readFileSync(path.join(ROOT, 'web/app.js')), TYPES['.js']);
  if (p === '/api/health') return send(res, 200, JSON.stringify({ ok: true, snapshot: fs.existsSync(OUT) }));
  if (p === '/api/pricing') {
    if (!fs.existsSync(OUT)) return send(res, 503, '{"error":"no snapshot yet: npm run snapshot"}');
    return send(res, 200, fs.readFileSync(OUT));
  }
  return send(res, 404, '{"error":"not found"}');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  http.createServer(handle).listen(PORT, '127.0.0.1', () => console.log(JSON.stringify({ msg: 'Nucleus Pricing listening', at: `http://127.0.0.1:${PORT}/` })));
}

// Base Unit Lab: the server, on 127.0.0.1 only. It serves the page, the rulebook and the model the page runs
// (src/rules.mjs, src/unit.mjs, src/analysis.mjs, as they are), the business's use of the box (.data/catalogue.json, from
// npm run catalogue), and three.js from SKU Creator V2's packages on this Mac. It writes nothing.
//   npm start      http://127.0.0.1:5290
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
export const PORT = Number(process.env.LAB_PORT ?? 5290);
const HOST = '127.0.0.1';
const THREE = process.env.LAB_THREE ?? path.resolve(ROOT, '../SKU Creator V2/node_modules/three');
const CATALOGUE = path.join(ROOT, '.data', 'catalogue.json');

const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'";
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const send = (res, status, body, type) => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'content-security-policy': CSP, 'x-robots-tag': 'noindex' }); res.end(body); };
const json = (res, status, obj) => send(res, status, JSON.stringify(obj), TYPES['.json']);

// the files the page may have, and nothing else
const WEB = new Set(['/app.js', '/view3d.js', '/sheets.js', '/analysis-view.js', '/style.css']);
const SRC = new Set(['/src/rules.mjs', '/src/unit.mjs', '/src/analysis.mjs', '/src/formula.mjs']);

export const server = http.createServer((req, res) => {
  if (req.method !== 'GET') return json(res, 405, { error: 'reads only' });
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/api/health') return json(res, 200, { ok: true, catalogue: fs.existsSync(CATALOGUE) });
  if (p === '/' || p === '/index.html') return send(res, 200, fs.readFileSync(path.join(ROOT, 'web/index.html')), TYPES['.html']);
  if (WEB.has(p)) return send(res, 200, fs.readFileSync(path.join(ROOT, 'web', p.slice(1))), TYPES[path.extname(p)]);
  if (SRC.has(p)) return send(res, 200, fs.readFileSync(path.join(ROOT, p.slice(1))), TYPES['.mjs']);
  if (p === '/data/catalogue.json') return fs.existsSync(CATALOGUE) ? send(res, 200, fs.readFileSync(CATALOGUE), TYPES['.json']) : json(res, 503, { error: 'not built yet: npm run catalogue' });
  if (p === '/vendor/three.module.js') return send(res, 200, fs.readFileSync(path.join(THREE, 'build/three.module.js')), TYPES['.js']);
  // the orbit controls import 'three' by name; served pointing at the file above, so the page needs no import map
  if (p === '/vendor/OrbitControls.js') return send(res, 200, fs.readFileSync(path.join(THREE, 'examples/jsm/controls/OrbitControls.js'), 'utf8').replace(/from 'three'/g, "from '/vendor/three.module.js'"), TYPES['.js']);
  return json(res, 404, { error: 'not found' });
});

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  server.listen(PORT, HOST, () => console.log(JSON.stringify({ msg: 'Base Unit Lab listening', at: `http://${HOST}:${PORT}/` })));
}

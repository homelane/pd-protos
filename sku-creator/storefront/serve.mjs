// The storefront's server: the site folder, three.js from SKU Creator's own node_modules (no CDN), SpaceCraft's model
// and photo files read where they are (sc/models, sc/thumbs: prototype-3/data/, never copied), and a health check.
// Listens on 127.0.0.1 only (Protos keep every server on this machine).
//   node storefront/serve.mjs        http://127.0.0.1:5260 (STOREFRONT_PORT to change it)

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.join(HERE, 'site');
const THREE = path.resolve(HERE, '../node_modules/three');
const SC_DATA = path.resolve(HERE, '../../SpaceCraft Alterego/prototype-3/data');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

/** The file a request asks for, inside its root, or null. */
function fileOf(root, rel) {
  const f = path.resolve(root, '.' + path.posix.normalize('/' + decodeURIComponent(rel)));
  return f.startsWith(root + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile() ? f : null;
}

export function serve({ port = Number(process.env.STOREFRONT_PORT ?? 5260), host = '127.0.0.1' } = {}) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/health') {
      let meta = null;
      try { meta = JSON.parse(fs.readFileSync(path.join(SITE, 'data/index.json'), 'utf8')).meta; } catch {}
      res.writeHead(200, { 'content-type': TYPES['.json'] });
      return res.end(JSON.stringify({ ok: true, units: meta?.units ?? 0, built_at: meta?.built_at ?? null, release: meta?.release?.id ?? null }));
    }
    const sc = url.pathname.match(/^\/sc\/((models|thumbs)\/.+)$/);
    const f = url.pathname.startsWith('/vendor/three/') ? fileOf(THREE, url.pathname.slice('/vendor/three/'.length))
      : sc ? fileOf(SC_DATA, sc[1]) : fileOf(SITE, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    if (!f) { res.writeHead(404, { 'content-type': TYPES['.txt'] }); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f).toLowerCase()] ?? 'application/octet-stream', 'cache-control': /\.(glb|jpe?g|png|webp)$/i.test(f) || f.startsWith(THREE) ? 'max-age=600' : 'no-cache' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, () => resolve(server)); });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = await serve();
  console.log(`Storefront: http://${s.address().address}:${s.address().port}/`);
}

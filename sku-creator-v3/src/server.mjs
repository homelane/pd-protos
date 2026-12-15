// SKU Creator V3: the server, on 127.0.0.1 only. It serves the page, the code the page runs (the same builder, rules,
// makers and checks the loops test), K1's and K2's layouts, the loops' records, what is live, and three.js from SKU Creator V2's
// packages on this Mac. Reads only; the loops write (node src/loop.mjs).
//   npm start      http://127.0.0.1:5293
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { sofaGet, sofaReady } from './sofa-routes.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
export const PORT = Number(process.env.V3_PORT ?? 5293);
const HOST = '127.0.0.1';
const THREE = process.env.V3_THREE ?? path.resolve(ROOT, '../SKU Creator V2/node_modules/three');
// blob: for the textures a GLB carries inside it (the props page's GLTFLoader reads them by blob address); still nothing off this Mac
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data: blob:; connect-src 'self' blob:";
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const send = (res, status, body, type) => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'content-security-policy': CSP, 'x-robots-tag': 'noindex' }); res.end(body); };
const json = (res, status, obj) => send(res, status, JSON.stringify(obj), TYPES['.json']);
const WEB = new Set(['/switches.html', '/switches.js', '/modules.html', '/modules.js', '/props.html', '/props.js', '/studio.html', '/studio.js', '/claude.js', '/hardware.html', '/hardware.js', '/cadmesh.js', '/run.html', '/runview.js', '/app.js', '/view3d.js', '/sheets.js', '/style.css', '/appliances.html', '/appliances.js']);
const SRC = new Set(['/src/appliance.mjs', '/src/rules/appliances.mjs', '/src/rules/kitchen-base.mjs', '/src/fronts.mjs',  '/src/rules/fronts-offer.mjs', '/src/makers.mjs', '/src/unit.mjs', '/src/checks.mjs', '/src/formula.mjs', '/src/k2shape.mjs', '/src/fitout.mjs', '/src/rules/drawer-fitout.mjs', '/src/lunit.mjs', '/src/checks-l.mjs', '/src/rules/kitchen-lcorner.mjs', '/src/rules/kitchen-gola.mjs', '/src/checks-gola.mjs', '/src/rules/kitchen-sink.mjs', '/src/checks-sink.mjs', '/src/k4cfg.mjs', '/src/rules/kitchen-nobottom.mjs', '/src/checks-nobottom.mjs', '/src/k5cfg.mjs', '/src/rules/kitchen-wall.mjs', '/src/checks-wall.mjs', '/src/wallcfg.mjs', '/src/wallcorner.mjs', '/src/rules/kitchen-tall.mjs', '/src/checks-tall.mjs', '/src/tallcfg.mjs', '/src/rules/kitchen-run.mjs', '/src/run.mjs', '/src/checks-run.mjs', '/src/runs.mjs', '/src/rules/loft.mjs', '/src/loftcfg.mjs', '/src/checks-loft.mjs', '/src/rules/wardrobe.mjs', '/src/wardcfg.mjs', '/src/checks-wardrobe.mjs', '/src/internals.mjs', '/src/checks-internals.mjs', '/src/rules/internals.mjs', '/src/sliding.mjs', '/src/checks-sliding.mjs', '/src/rules/sliding.mjs', '/src/rules/glass-shades.mjs', '/src/rules/finishes.mjs', '/src/finish.mjs', '/src/checks-finish.mjs', '/src/rules/storage.mjs', '/src/storecfg.mjs', '/src/checks-storage.mjs']);

// the few writes V3's page makes: questions and agent runs for Claude (on 127.0.0.1 only, like everything here)
const body = (req, max = 24 << 20) => new Promise((ok, no) => { let n = 0; const b = []; req.on('data', (c) => { n += c.length; if (n > max) { no(new Error('too large')); req.destroy(); } else b.push(c); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(b).toString('utf8') || '{}')); } catch (e) { no(e); } }); });
async function post(req, res) {
  const p = new URL(req.url, 'http://x').pathname;
  try {
    if (p.startsWith('/api/studio')) {
      const S = await import('./studio.mjs'), x = await body(req, 90 << 20), m = p.match(/^\/api\/studio\/([a-z0-9-]+)\/(read|review|approve|ingest)$/);
      if (p === '/api/studio') return json(res, 200, await S.create({ files: x.files ?? [], url: x.url, note: x.note, by: x.by }));
      if (m?.[2] === 'read') { S.read(m[1], { images: x.images ?? [] }).catch(() => {}); return json(res, 202, { started: true }); } // minutes: the page follows the job
      if (m?.[2] === 'review') return json(res, 200, await S.review(m[1], { images: x.images ?? [] }));
      if (m?.[2] === 'approve') return json(res, 200, S.approve(m[1], { by: x.by }));
      if (m?.[2] === 'ingest') { await S.ingest(m[1]); return json(res, 200, S.get(m[1])); }
      return json(res, 404, { error: 'not found' });
    }
    // loop L1's sofa: build a configuration, and the sofa maker's jobs (src/sofa-routes.mjs, src/sofa-maker.mjs)
    if (p.startsWith('/api/sofa/')) { const { sofaPost } = await import('./sofa-routes.mjs'), [st, o] = await sofaPost(p, await body(req, 120 << 20)); return json(res, st, o); }
    // Availability (src/switches.mjs): what a set would do, making a set, undoing one. A person, by name; never Claude
    if (p.startsWith('/api/switches')) {
      const x = await body(req, 1 << 20), S = await import('./switches.mjs');
      try {
        if (p === '/api/switches/preview') return json(res, 200, S.preview(x));
        if (p === '/api/switches') return json(res, 200, S.change(x));
        if (p === '/api/switches/undo') return json(res, 200, S.undo(x));
      } catch (e) { return json(res, 400, { error: e.message }); }
      return json(res, 404, { error: 'not found' });
    }
    const A = await import('./agents.mjs'), x = await body(req);
    if (p === '/api/ask') return json(res, 200, await A.ask({ question: String(x.question ?? '').slice(0, 4000), history: (x.history ?? []).slice(-12), page: String(x.page ?? '').slice(0, 2000) }));
    if (p === '/api/review') return json(res, 200, await A.review({ images: x.images ?? [], about: String(x.about ?? '') }));
    // long runs answer at once with their id; the page follows .data/agent-runs/<id>.json
    if (p === '/api/agents/build') { const pr = A.build({ unit: x.unit, brief: x.brief }); return pr.then(() => {}), json(res, 202, { started: true, note: 'follow /api/agents' }); }
    if (p === '/api/agents/sheets') { A.sheets({ maker: x.maker, brief: x.brief, domains: x.domains ?? [] }); return json(res, 202, { started: true, note: 'follow /api/agents' }); }
    return json(res, 404, { error: 'not found' });
  } catch (e) { return json(res, 500, { error: e.message }); }
}

export const server = http.createServer((req, res) => {
  if (req.method === 'POST') return post(req, res);
  if (req.method !== 'GET') return json(res, 405, { error: 'reads only' });
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/api/health') return json(res, 200, { ok: true });
  // loop A1: each store appliance and the form that stands for it (names and sizes only, never a price)
  if (p === '/api/appliances/coverage') return import('./loops/a1.mjs').then((A) => json(res, 200, A.coverage().map(({ code, name, role, kind, form, size, status, diffs, why }) => ({ code, name, role, kind, form, size, status, diffs, why }))));
  // Claude (src/claude.mjs, src/agents.mjs): what has been spent against the cap, and the agents' runs
  // the CAD studio (src/studio.mjs): its jobs, one job, its mesh
  if (p === '/api/studio') return import('./studio.mjs').then((S) => json(res, 200, { jobs: S.list(), kinds: S.KINDS }));
  const sj = p.match(/^\/api\/studio\/([a-z0-9-]+)(\/mesh\.json)?$/);
  if (sj) return import('./studio.mjs').then((S) => { try { if (sj[2]) { const f = S.meshFile(sj[1]); return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), TYPES['.json']) : json(res, 404, { error: 'no mesh' }); } return json(res, 200, S.get(sj[1])); } catch (e) { return json(res, 400, { error: e.message }); } });
  // the front types a unit offers (loop FX, src/fronts.mjs), for SpaceCraft's front picker: ?loop=K7&layout=S&opening=Handle&W=600&H=720
  if (p === '/api/fronts') return import('./fronts-api.mjs').then((F) => { try { return json(res, 200, F.offer(Object.fromEntries(new URL(req.url, 'http://x').searchParams))); } catch (e) { return json(res, 400, { error: e.message }); } });
  // Availability: every layer option with its configurations and switches, and the sets made
  if (p === '/api/switches') return import('./switches.mjs').then((S) => { const d = S.read(); json(res, 200, { ...S.inventory(), switches: d.switches, sets: d.sets.slice(0, 100) }); });
  if (p === '/api/claude') return import('./claude.mjs').then((c) => json(res, 200, { key: c.hasKey(), cap: c.CAP_USD, ...c.spent() }));
  if (p === '/api/agents') return import('./claude.mjs').then((c) => { const d = c.RUNS; const runs = fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort().reverse().slice(0, 60).map((f) => { const r = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')); return { id: r.id, agent: r.agent, state: r.state, started: r.started, ended: r.ended, cost: r.cost, steps: r.steps.length, summary: r.result?.summary?.slice(0, 300) ?? r.error ?? '' }; }) : []; json(res, 200, { runs }); });
  const ar = p.match(/^\/api\/agents\/([\w-]+)$/);
  if (ar) return import('./claude.mjs').then((c) => { const f = c.runFile(ar[1]); return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), TYPES['.json']) : json(res, 404, { error: 'no such run' }); });
  if (p === '/' || p === '/index.html') return send(res, 200, fs.readFileSync(path.join(ROOT, 'web/index.html')), TYPES['.html']);
  if (WEB.has(p)) return send(res, 200, fs.readFileSync(path.join(ROOT, 'web', p.slice(1))), TYPES[path.extname(p)]);
  if (SRC.has(p)) return send(res, 200, fs.readFileSync(path.join(ROOT, p.slice(1))), TYPES['.mjs']);
  if (p === '/data/k1-layouts.json' || p === '/data/k2-layouts.json' || p === '/data/k3-layouts.json' || p === '/data/k4-layouts.json' || p === '/data/k5-layouts.json' || p === '/data/wall-layouts.json' || p === '/data/tall-layouts.json' || p === '/data/loft-layouts.json' || p === '/data/wardrobe-layouts.json' || p === '/data/storage-layouts.json') return send(res, 200, fs.readFileSync(path.join(ROOT, p.slice(1))), TYPES['.json']);
  const hw = p.match(/^\/data\/hardware\/([a-z0-9-]+)\.json$/); // the makers' parts, meshed from their CAD files (scripts/cad-mesh.mjs)
  if (hw) { const f = path.join(ROOT, 'data/hardware', `${hw[1]}.json`); return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), TYPES['.json']) : json(res, 404, { error: 'not found' }); }
  if (p === '/data/module-links.json' || p === '/data/fronts-offer.json') { const f = path.join(ROOT, p.slice(1)); return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), TYPES['.json']) : json(res, 404, { error: 'not made yet: node scripts/' + (p.includes('module') ? 'catalogue-map.mjs' : 'fronts-offer.mjs') }); }
  if (p === '/data/live.json') { const f = path.join(ROOT, 'data/live.json'); return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), TYPES['.json']) : json(res, 200, { loops: [] }); }
  const lm = p.match(/^\/data\/loops\/([A-Z][A-Z\d]+)\.json$/); // K1, W3, WI, WF
  if (lm) { const f = path.join(ROOT, '.data/loops', `${lm[1]}.json`); return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), TYPES['.json']) : json(res, 404, { error: 'not run yet' }); }
  if (p.startsWith('/api/sofa/')) return sofaReady().then(() => { const sf = sofaGet(p); return sf ? send(res, 200, sf[0], sf[1]) : json(res, 404, { error: 'not found' }); });
  { const sf = sofaGet(p); if (sf) return send(res, 200, sf[0], sf[1]); } // loop L1, the sofa (src/sofa-routes.mjs)
  if (p === '/vendor/three.module.js') return send(res, 200, fs.readFileSync(path.join(THREE, 'build/three.module.js')), TYPES['.js']);
  // the props as models, tagged to the real units of the same shape and size (scripts/props.mjs; each unit's store photo,
  // kept on this Mac in .data/props/photos)
  if (p === '/data/props/tags.json') { const f = path.join(ROOT, 'data/props/tags.json'); return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), TYPES['.json']) : json(res, 200, { models: [], untagged: [] }); }
  const pm = p.match(/^\/data\/props\/models\/([a-z0-9.-]+\.glb)$/i) ?? p.match(/^\/props\/photo\/([A-Za-z0-9._-]+\.jpg)$/);
  if (pm) { const f = path.join(ROOT, p.startsWith('/data/') ? 'data/props/models' : '.data/props/photos', pm[1]); return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), p.endsWith('.glb') ? 'model/gltf-binary' : 'image/jpeg') : json(res, 404, { error: 'not made yet' }); }
  if (p === '/vendor/GLTFLoader.js') return send(res, 200, fs.readFileSync(path.join(THREE, 'examples/jsm/loaders/GLTFLoader.js'), 'utf8').replace(/from 'three'/g, "from '/vendor/three.module.js'").replace(/from '\.\.\/utils\/BufferGeometryUtils\.js'/g, "from '/vendor/BufferGeometryUtils.js'"), TYPES['.js']);
  if (p === '/vendor/BufferGeometryUtils.js') return send(res, 200, fs.readFileSync(path.join(THREE, 'examples/jsm/utils/BufferGeometryUtils.js'), 'utf8').replace(/from 'three'/g, "from '/vendor/three.module.js'"), TYPES['.js']);
  if (p === '/vendor/RoomEnvironment.js') return send(res, 200, fs.readFileSync(path.join(THREE, 'examples/jsm/environments/RoomEnvironment.js'), 'utf8').replace(/from 'three'/g, "from '/vendor/three.module.js'"), TYPES['.js']);
  if (p === '/vendor/OrbitControls.js') return send(res, 200, fs.readFileSync(path.join(THREE, 'examples/jsm/controls/OrbitControls.js'), 'utf8').replace(/from 'three'/g, "from '/vendor/three.module.js'"), TYPES['.js']);
  return json(res, 404, { error: 'not found' });
});

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  server.listen(PORT, HOST, () => console.log(JSON.stringify({ msg: 'SKU Creator V3 listening', at: `http://${HOST}:${PORT}/` })));
}

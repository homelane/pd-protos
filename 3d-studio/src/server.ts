// The 3D Studio (PD, 18 Nov 2026: "separate the 3D Module creator ... from the SKU Creator tool, or fork a separate
// version. I want the tool to be able to do more real 3Ds and that needs some work"). Forked from SKU Creator V2's 3D
// platform; V2 is not changed and keeps its own 3D. On 127.0.0.1 only.
//
// One way in, one way out, as in V2: an item (read from V2) goes in; its model, thumbnails and check report come out,
// kept in .data/models by what made them (the item's version, the look and the studio's code), so a change to the
// studio's geometry makes them again. Three looks:
//   v2      V2's own model of the item, as SpaceCraft gets it today (the modular route is always this: a unit's 3D is
//           drawn from the geometry its cut list and factory files come from, so the two never disagree)
//   studio  drawn by the studio's own copy of the geometry, the copy to make more real
//   real    dressed and detailed for a real look (beds so far: puffed upholstery, a made bed, real fabrics)
// Claude draws bought items to their photos (runs.ts), on V2's key; a run's results go to V2's New only when a person asks.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildModel, THUMBS, type BuildOut } from './build.ts';
import * as v2 from './v2.ts';
import { dressBed, frameColour, isBed, paletteFor } from '../real/beds/dress.ts';
import { BED, BED_RULES_VERSION, passes, RULES, type Level, type RuleResult } from '../real/beds/rules.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
export const PORT = Number(process.env.STUDIO_PORT ?? 5285);
const DATA = process.env.STUDIO_DATA ?? path.join(ROOT, '.data');
const MODELS = path.join(DATA, 'models');
const WHO = 'PD (3D Studio)';

/** The revision of the studio's own drawing code: a change to any of it makes the studio's models again. */
export function studioRev(): string {
  const h = crypto.createHash('sha256');
  const walk = (d: string) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p); else if (/\.ts$/.test(f.name)) h.update(path.relative(ROOT, p)).update(fs.readFileSync(p));
    }
  };
  walk(path.join(ROOT, 'geometry')); walk(path.join(ROOT, 'real'));
  for (const f of ['build.ts', 'render.ts', 'glb.ts']) h.update(fs.readFileSync(path.join(ROOT, 'src', f)));
  return h.digest('hex').slice(0, 16);
}
const REV = studioRev();

export type Look = 'v2' | 'studio' | 'real';
interface Kept { rules?: RuleResult[]; rules_version?: string; level?: Level; look: Look; sku_id: string; code: string; name: string; version_id: string; rev: string; made_at: string; ms: number; ok: boolean; checks: BuildOut['checks']; bounds_mm: BuildOut['bounds_mm'] | null; triangles: number; bytes: number; files: string[] }

/** a GLB's triangles, from its index accessors */
export function trianglesOf(glb: Uint8Array): number {
  const b = Buffer.from(glb), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { meshes: { primitives: { indices?: number }[] }[]; accessors: { count: number }[] };
  return j.meshes.reduce((a, m) => a + m.primitives.reduce((x, p) => x + (p.indices != null ? j.accessors[p.indices].count / 3 : 0), 0), 0);
}

const making = new Map<string, Promise<Kept>>();
const dirOf = (r: v2.Row, look: Look, level: Level = 'full') => path.join(MODELS, r.sku_id.replace(/[^\w-]/g, '_'), `${look}${level === 'full' ? '' : `-${level}`}-${crypto.createHash('sha256').update(`${r.version_id}|${look}|${level}|${look === 'v2' ? 'v2' : REV}`).digest('hex').slice(0, 16)}`);

/** the looks an item can have in the studio. Since PD's 18 Nov 2026 ask ("just keep the models that we are creating
 *  right now and nothing else") the studio makes one thing: beds, made real. The v2 and studio looks stay in the code,
 *  off the screen and the API. */
export function looksOf(r: v2.Row): Look[] {
  return isBed(r.generator_key) && r.route !== 'none' ? ['real'] : [];
}

/** V2's live beds (every designed item on a bed design type), kept ten minutes */
let bedCache: { at: number; rows: v2.Row[] } | null = null;
export async function beds(): Promise<v2.Row[]> {
  if (bedCache && Date.now() - bedCache.at < 600_000) return bedCache.rows;
  const rows: v2.Row[] = [];
  for (let o = 0; ; o += 1000) { const j = await v2.items({ route: 'designed', limit: 1000, offset: o }); rows.push(...j.rows.filter((r) => isBed(r.generator_key))); if (o + 1000 >= j.total) break; }
  rows.sort((a, b) => a.name.localeCompare(b.name));
  bedCache = { at: Date.now(), rows };
  return rows;
}

/** The item's model in a look, made once and kept. */
export async function model(r: v2.Row, look: Look, level: Level = 'full'): Promise<Kept> {
  if (!looksOf(r).includes(look)) throw Object.assign(new Error(`${r.code} has no ${look} look (its route is ${r.route}${r.generator_key ? `, design type ${r.generator_key}` : ', no design type'})`), { status: 400 });
  const dir = dirOf(r, look, level), f = path.join(dir, 'report.json');
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8')) as Kept;
  const key = dir;
  if (!making.has(key)) making.set(key, (async () => {
    const t0 = Date.now();
    const files: Record<string, Uint8Array> = {};
    let out: Pick<Kept, 'ok' | 'checks' | 'bounds_mm' | 'triangles'> & { rules?: RuleResult[] };
    if (look === 'v2') {
      const glb = await v2.v2Model(r.sku_id);
      if (!glb) throw new Error(`V2 has no model for ${r.code}`);
      files['model.glb'] = glb;
      out = { ok: true, checks: [{ id: 'v2', ok: true, what: 'V2\'s own model, as SpaceCraft gets it' }], bounds_mm: null, triangles: 0 };
    } else {
      const version = await v2.version(r.sku_id), hex = await v2.shades();
      const b = await buildModel({ code: r.code, version: version as never, setting: {}, hex });
      Object.assign(files, b.files);
      out = { ok: b.ok, checks: b.checks, bounds_mm: b.bounds_mm, triangles: b.triangles };
      if (look === 'real') {
        // dressed by the bed rulebook (real/beds/rules.ts), every rule checked against what was made
        const pal = paletteFor(frameColour(version), /kid|junior|single/i.test(r.name) || /\.kids\b/.test(r.category_code));
        const d = dressBed(version, r.code, r.name, pal, () => {}, level);
        files['model.glb'] = d.glb;
        out.triangles = trianglesOf(d.glb);
        out.rules = d.rules;
        out.checks = [...out.checks.filter((c) => c.id !== 'triangles' && c.id !== 'glb'), ...d.rules.filter((x) => !x.ok).map((x) => ({ id: x.id, ok: x.severity !== 'must', what: `${x.severity === 'must' ? 'Must' : 'Should'}: ${x.what}` }))];
        out.ok = out.ok && passes(d.rules);
      }
    }
    fs.mkdirSync(dir, { recursive: true });
    for (const [n, data] of Object.entries(files)) fs.writeFileSync(path.join(dir, n), data);
    const k: Kept = { look, sku_id: r.sku_id, code: r.code, name: r.name, version_id: r.version_id, rev: look === 'v2' ? 'v2' : REV, made_at: new Date().toISOString(), ms: Date.now() - t0,
      ...out, ...(out.rules ? { rules_version: BED_RULES_VERSION, level } : {}), bytes: files['model.glb']?.length ?? 0, files: Object.keys(files) };
    fs.writeFileSync(f, JSON.stringify(k, null, 2));
    return k;
  })().finally(() => making.delete(key)));
  return making.get(key)!;
}

// ---- HTTP ----
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.json': 'application/json' };
const STATIC: Record<string, string> = {
  '/vendor/three.module.js': 'node_modules/three/build/three.module.js',
  '/vendor/jsm/controls/OrbitControls.js': 'node_modules/three/examples/jsm/controls/OrbitControls.js',
  '/vendor/jsm/loaders/GLTFLoader.js': 'node_modules/three/examples/jsm/loaders/GLTFLoader.js',
  '/vendor/jsm/environments/RoomEnvironment.js': 'node_modules/three/examples/jsm/environments/RoomEnvironment.js',
  '/vendor/jsm/utils/BufferGeometryUtils.js': 'node_modules/three/examples/jsm/utils/BufferGeometryUtils.js',
  '/vendor/jsm/loaders/RGBELoader.js': 'node_modules/three/examples/jsm/loaders/RGBELoader.js',
};
const send = (res: http.ServerResponse, status: number, body: unknown, type?: string) => {
  const buf = Buffer.isBuffer(body) || body instanceof Uint8Array ? Buffer.from(body as Uint8Array) : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  res.writeHead(status, { 'content-type': type ?? 'application/json', 'cache-control': 'no-store', 'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:" });
  res.end(buf);
};
const readBody = (req: http.IncomingMessage) => new Promise<Record<string, unknown>>((ok) => { let s = ''; req.on('data', (c) => { s += c; }); req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch { ok({}); } }); });

export function studio() {
  return http.createServer(async (req, res) => {
    const u = new URL(req.url ?? '/', 'http://x'), p = u.pathname, q = u.searchParams;
    try {
      if (req.method === 'GET') {
        if (p === '/' || p === '/index.html') return send(res, 200, fs.readFileSync(path.join(ROOT, 'web/index.html')), TYPES['.html']);
        if (p === '/compare' || p === '/compare.html') return send(res, 200, fs.readFileSync(path.join(ROOT, 'web/compare.html')), TYPES['.html']);
        if (/^\/[\w-]+\.(js|css)$/.test(p) && fs.existsSync(path.join(ROOT, 'web', p))) return send(res, 200, fs.readFileSync(path.join(ROOT, 'web', p)), TYPES[path.extname(p)]);
        if (STATIC[p]) return send(res, 200, fs.readFileSync(path.join(ROOT, STATIC[p])), TYPES['.js']);
        // the room's light (assets/hdri, Poly Haven, CC0): the viewer lights the model by it when it is here
        if (p === '/room.hdr') { const f = path.join(ROOT, 'assets/hdri/photo_studio_loft_hall_2k.hdr'); return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), 'application/octet-stream') : send(res, 404, { error: 'no room light: npm run real:fetch' }); }
        if (p === '/api/health') return send(res, 200, { ok: true, rev: REV, v2: await v2.up(), v2_url: v2.V2_URL });
        if (p === '/api/board') { const b = await beds(); const by = new Map<string, number>(); for (const r of b) by.set(r.category_code, (by.get(r.category_code) ?? 0) + 1); return send(res, 200, { total: b.length, categories: [...by.entries()].map(([category, total]) => ({ category, total })) }); }
        if (p === '/api/items') {
          const want = (q.get('q') ?? '').toLowerCase(), cat = q.get('category') ?? '', limit = Number(q.get('limit') ?? 120), offset = Number(q.get('offset') ?? 0);
          const all = (await beds()).filter((r) => (!want || r.name.toLowerCase().includes(want) || r.code.toLowerCase().includes(want)) && (!cat || r.category_code === cat));
          return send(res, 200, { total: all.length, rows: all.slice(offset, offset + limit).map((r) => ({ ...r, looks: looksOf(r) })) });
        }
        if (p === '/api/rules') return send(res, 200, { version: BED_RULES_VERSION, numbers: BED, rules: RULES });
        // one bed at every level (the comparison page): each made once and kept, as any model
        const lm = p.match(/^\/api\/levels\/([^/]+)(?:\/(full|room|light|tiny)\.glb)?$/);
        if (lm) {
          const id = decodeURIComponent(lm[1]), r = (await beds()).find((x) => x.code === id || x.sku_id === id);
          if (!r) return send(res, 404, { error: `${id} is not a live bed` });
          if (lm[2]) { const level = lm[2] as Level; await model(r, 'real', level); return send(res, 200, fs.readFileSync(path.join(dirOf(r, 'real', level), 'model.glb')), TYPES['.glb']); }
          const levels: Record<string, unknown> = {};
          for (const level of Object.keys(BED.levels) as Level[]) { const k = await model(r, 'real', level); levels[level] = { label: BED.levels[level].label, texPx: BED.levels[level].texPx, bytes: k.bytes, triangles: k.triangles, ok: k.ok, ms: k.ms }; }
          return send(res, 200, { code: r.code, name: r.name, levels });
        }
        const im = p.match(/^\/api\/items\/([^/]+)\/(model\.glb|report|photo\/(\d)\.jpg|thumb\/([\w-]+\.png))$/);
        if (im) {
          const id = decodeURIComponent(im[1]), r = (await beds()).find((x) => x.code === id || x.sku_id === id) ?? null;
          if (!r) return send(res, 404, { error: `${im[1]} is not a live bed: the studio makes beds only` });
          if (im[3] != null) { const ph = await v2.photo(r.sku_id, Number(im[3])); return ph ? send(res, 200, ph, TYPES['.jpg']) : send(res, 404, { error: 'no such photo' }); }
          const look = (q.get('look') ?? looksOf(r)[0]) as Look, level = (q.get('level') ?? 'full') as Level;
          if (!(level in BED.levels)) return send(res, 400, { error: `a level is ${Object.keys(BED.levels).join(', ')}` });
          const k = await model(r, look, level);
          if (im[2] === 'report') return send(res, 200, k);
          const file = im[2] === 'model.glb' ? 'model.glb' : im[4];
          if (!k.files.includes(file)) return send(res, 404, { error: `no ${file} for the ${look} look` });
          return send(res, 200, fs.readFileSync(path.join(dirOf(r, look, level), file)), TYPES[path.extname(file)]);
        }
      }
      if (req.method === 'POST') {
        // (the Claude photo runs, src/runs.ts, are parked: PD, 18 Nov 2026, the studio makes real beds only)
        void readBody;
      }
      return send(res, 404, { error: 'not found' });
    } catch (e) {
      const err = e as Error & { status?: number };
      return send(res, err.status && err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  studio().listen(PORT, '127.0.0.1', () => console.log(JSON.stringify({ msg: '3D Studio listening', at: `http://127.0.0.1:${PORT}/`, rev: REV, v2: v2.V2_URL, thumbs: THUMBS.length })));
}

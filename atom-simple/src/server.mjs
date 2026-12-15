// Atom Simple: the server, on 127.0.0.1 only (PD, 2 Dec 2026: "a separate, simpler version" of Project Atom). Three pages:
// Utilisation (last year's R2P homes, modules by room, listed size or made to measure, materials; each brand apart),
// Catalogue (every category of Atom's working catalogue, each row A, B or none for each brand, chosen by the category team
// and kept here with their names) and Modules (structure with facade, every drawer whole, internals apart, and the structures with every
// facade Nucleus allows on them, in 3D, each module with its list price and material cost by size). Reads this folder's .data/utilisation.json (npm run build), Atom's working
// catalogue and its own page's choices, Atom's pictures and page styles and its 3D canvas, Module Analytics' module parts,
// and three.js from SKU Creator V2's packages. Writes one file: the team's choices, .data/choices.json, and only from this
// page (same origin, JSON). Projects and quantities, and on the module pages each module's list price and material cost by
// size (src/prices.mjs: totals only, never a markup, a rate or an input's price). A view-only copy runs on Vercel.
//   npm start   http://127.0.0.1:5289
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { catalogueSummary, categoryRows, catalogueCsv, keysOf } from './catalogue.mjs';
import { applyChoice, merged, mergedLog, readStore, writeStore } from './choices.mjs';
import { INSIDE_KINDS, BOX_FRONT_KINDS } from './split.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
export const PORT = Number(process.env.SIMPLE_PORT ?? 5289);
const HOST = '127.0.0.1';
const DATA_FILE = process.env.SIMPLE_DATA ?? path.join(ROOT, '.data', 'utilisation.json');
// the category team's choices (a copy for tests: SIMPLE_CHOICES)
const CHOICES = process.env.SIMPLE_CHOICES ?? path.join(ROOT, '.data', 'choices.json');
const ATOM = process.env.ATOM_DIR ?? path.resolve(ROOT, '../Catalogue Consolidation Alterego');
const MA_PARTS = process.env.MA_PARTS ?? path.resolve(ROOT, '../Module Analytics Alterego/.data/deconstruct');
const THREE = process.env.SIMPLE_THREE ?? path.resolve(ROOT, '../SKU Creator V2/node_modules/three/build/three.module.js');
// the deployed copy (Vercel, PD 2 Dec 2026) is view only: it shows the catalogue as it stood when deployed, and takes no choices
const READONLY = process.env.SIMPLE_READONLY === '1';
// each module's list price and material cost by size (src/prices.mjs, npm run prices; PD, 2 Dec 2026), on the module pages
const PRICES = process.env.SIMPLE_PRICES ?? path.join(ROOT, '.data', 'prices.json');
const BRANDS = ['HL', 'DC'], SETS = ['kitchen', 'wardrobes', 'other'];

const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; img-src 'self' data:; connect-src 'self'";
const send = (res, status, body, type, extra = {}) => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'content-security-policy': CSP, 'x-robots-tag': 'noindex', ...extra }); res.end(body); };
const json = (res, status, obj) => send(res, status, JSON.stringify(obj), 'application/json');
const fileOr404 = (res, f, type, extra) => (fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), type, extra) : json(res, 404, { error: 'not found' }));

// a file read again only when it changes
const CACHE = new Map();
function readNow(f, parse = (s) => JSON.parse(s)) {
  if (!fs.existsSync(f)) return null;
  const t = fs.statSync(f).mtimeMs, c = CACHE.get(f);
  if (c && c.t === t) return c.v;
  const v = parse(fs.readFileSync(f, 'utf8')); CACHE.set(f, { t, v }); return v;
}
/** the build, with each brand's modules by id */
function util() {
  const d = readNow(DATA_FILE); if (!d) return null;
  if (!d._byId) { d._byId = {}; for (const b of BRANDS) d._byId[b] = new Map(d.brands[b].modules.map((m) => [m.id, m])); }
  return d;
}
const brandOf = (q) => { const b = q.get('brand') ?? 'HL'; if (!BRANDS.includes(b)) throw new Error('brand: HL or DC'); return b; };
const setOf = (q) => { const s = q.get('set') ?? 'all'; if (s !== 'all' && !SETS.includes(s)) throw new Error(`set: all or ${SETS.join(', ')}`); return s; };

/** a module's list price and material cost across its sizes: [least list, most list, least cost, most cost], or null */
function range(id) {
  const p = readNow(PRICES)?.modules?.[id]; if (!p) return null;
  const L = p.steps.map((r) => (r[3] == null ? null : r[3] + r[4])).filter((x) => x != null), C = p.steps.map((r) => r[5] + r[6]);
  return [L.length ? Math.min(...L) : null, L.length ? Math.max(...L) : null, Math.min(...C), Math.max(...C)];
}
/** a module's prices in full, for its page */
function priceOf(id) {
  const P = readNow(PRICES), p = P?.modules?.[id]; if (!p) return null;
  return { version: P.version, city: P.city, config: P.config, listed: !!p.l, steps: p.steps, small: p.small, large: p.large };
}
/** a module in short, for cards and tables */
const short = (m) => (m ? { id: m.id, code: m.code, name: m.name, has3d: m.has3d, pieces: m.pieces, homes: m.homes } : null);
const ref = (D, b, id, n) => ({ ...(short(D._byId[b].get(id)) ?? { id, code: String(id), name: '', has3d: false }), n });
const item = (D, key, extra = {}) => ({ key, ...(D.items[key] ?? { name: key }), ...extra });

export function api(p, q) {
  if (p === '/api/health') return [200, { ok: true, built: fs.existsSync(DATA_FILE), catalogue: fs.existsSync(path.join(ATOM, '.data/abc.json')), parts: fs.existsSync(MA_PARTS) }];
  if (p === '/api/catalogue') {
    const abc = abcNow(); if (!abc) return [503, { error: "Atom's working catalogue is not built (npm run abc in Catalogue Consolidation Alterego)" }];
    const { rows, here, atom } = choicesNow(), cat = q.get('cat');
    if (cat) { const c = categoryRows(abc, rows, cat); return c ? [200, { homes: abc.homes, readOnly: READONLY, ...c }] : [404, { error: 'no such category' }]; }
    return [200, { readOnly: READONLY, ...catalogueSummary(abc, rows), log: named(abc, mergedLog(here, atom)), changes: { here: (here.log ?? []).length, atom: (atom.log ?? []).length } }];
  }
  const D = util(); if (!D) return [503, { error: 'not built yet: npm run build' }];
  const meta = { made: D.made, rule: D.rule };
  if (p === '/api/overview') return [200, { ...meta, brands: Object.fromEntries(BRANDS.map((b) => [b, { ...D.brands[b].overview, spaces: D.brands[b].spaces.map(({ subs, ...s }) => s), kit: { cabinets: D.brands[b].kit.cabinets, structures: D.brands[b].kit.structures.length, sf: D.brands[b].kit.sf.length, internals: D.brands[b].kit.internals.length } }])) }];
  const b = brandOf(q), B = D.brands[b];
  if (p === '/api/rooms') return [200, { ...meta, brand: b, homes: B.overview.homes, spaces: B.spaces.map((s) => ({ ...s, subs: s.subs.map((x) => ({ ...x, top: x.top.map(([id, n]) => ref(D, b, id, n)), parts: x.parts.map(([id, n]) => ref(D, b, id, n)) })) })), modules: B.modules.map(({ carries, dims, labels, sf, s, in: _in, ...m }) => m) }];
  if (p === '/api/sizes') return [200, { ...meta, brand: b, sizes: B.sizes, cabinets: B.modules.filter((m) => m.part === false && m.std + m.range + m.nonstd > 0).map(({ carries, dims, labels, sf, s, in: _in, subs, ...m }) => ({ ...m, top: dims[0] ?? null })) }];
  if (p === '/api/materials') {
    const cat = q.get('cat');
    return [200, { ...meta, brand: b, homes: B.overview.homes, cats: B.cats, rows: B.materials.filter((x) => !cat || x.cat === cat).map(({ mods, partMods, ...x }) => ({ ...item(D, x.key), ...x, top: mods[0] ? ref(D, b, mods[0][0], mods[0][1]) : partMods[0] ? ref(D, b, partMods[0][0], partMods[0][1]) : null })) }];
  }
  if (p === '/api/material') {
    const x = B.materials.find((y) => y.key === q.get('key')); if (!x) return [404, { error: 'no such material for this brand' }];
    return [200, { ...meta, brand: b, homes: B.overview.homes, material: { ...item(D, x.key), ...x, mods: x.mods.map(([id, n]) => ref(D, b, id, n)), partMods: x.partMods.map(([id, n]) => ref(D, b, id, n)) } }];
  }
  const mm = p.match(/^\/api\/module\/(\d+)$/);
  if (mm) {
    const id = Number(mm[1]), m = B.modules.find((x) => x.id === id) ?? null;
    const other = m ? null : BRANDS.find((o) => D._byId[o].has(id)) ?? null;
    if (!m) return other ? [200, { ...meta, brand: other, module: moduleView(D, other, D._byId[other].get(id)) }] : [404, { error: 'not on an R2P quote of the year' }];
    return [200, { ...meta, brand: b, module: moduleView(D, b, m) }];
  }
  if (p === '/api/structures') {
    const F = D.facades; if (!F) return [503, { error: 'no structures: the Nucleus dump SKU Creator V2 staged is not on this Mac' }];
    const set = setOf(q), list = F.structures.filter((x) => set === 'all' || x.sets[set]);
    return [200, { ...meta, rule: F.rule, lines: F.lines, set, total: F.structures.length, structures: list.map(({ fronts, ...x }) => ({ ...x, fronts: fronts.length, brands: ['HL', 'DC'].filter((b) => fronts.some((f) => f.brands.includes(b))) })), mods: Object.fromEntries(list.map((x) => [x.lead, F.mods[x.lead]])) }];
  }
  if (p === '/api/structure') {
    const F = D.facades, x = F?.structures.find((y) => y.s === q.get('s')); if (!x) return [404, { error: 'no such structure in the list' }];
    const ids = new Set(x.fronts.flatMap((f) => [f.lead, ...f.modules]).concat(x.lead));
    return [200, { ...meta, rule: F.rule, structure: { ...x, fronts: x.fronts.map((f) => ({ ...f, glass: f.glass != null ? F.glassSets[f.glass] : null, chosen: Object.fromEntries(Object.entries(f.chosen).map(([fam, c]) => [fam, { pieces: c.pieces, top: c.top.map(([k, n]) => item(D, k, { n })) }])) })) }, mods: Object.fromEntries([...ids].filter((id) => id != null).map((id) => [id, { ...F.mods[id], pr: range(id) }])) }];
  }
  if (p === '/api/kit') {
    const set = setOf(q), K = B.kit, inSet = (x) => set === 'all' || x.set === set, ids = new Set();
    const sf = K.sf.filter(inSet), internals = K.internals.filter(inSet), structures = K.structures.filter(inSet);
    for (const g of [...sf, ...internals]) for (const id of g.modules) ids.add(id);
    const fit = (side) => B.fittings.filter((f) => f.side === side).map((f) => ({ ...f, top: f.top.map((k) => { const x = B.materials.find((y) => y.key === k); return item(D, k, { homes: x?.homes ?? 0, qty: x?.qty ?? 0, unit: x?.unit ?? null }); }) }));
    return [200, { ...meta, brand: b, set, homes: B.overview.homes, cabinets: K.cabinets, cabPieces: K.cabPieces, none: K.none?.[set] ?? null, structures, sf, internals, inLabels: K.inLabels,
      mods: Object.fromEntries([...ids].map((id) => { const m = D._byId[b].get(id); return [id, { ...short(m), set: m.set, live: m.live, group: m.group, labels: m.labels, in: m.in, sf: m.sf, pr: range(id) }]; })),
      fittings: { internals: fit('internals'), box: fit('box') }, kinds: { internals: INSIDE_KINDS, box: BOX_FRONT_KINDS } }];
  }
  return [404, { error: 'not found' }];
}
/** one module in full: its use by space and size, the sizes homes chose, and what it carries */
function moduleView(D, b, m) {
  const { carries, ...rest } = m;
  return { ...rest, carries: Object.fromEntries(Object.entries(carries).map(([cat, xs]) => [cat, xs.map(([k, n]) => item(D, k, { pieces: n }))])), brandHomes: D.brands[b].overview.homes, price: priceOf(m.id) };
}

// Atom's working catalogue and the choices in force (this app's and Atom's page's, the later wins), read again on change
// the laminate rule's lines are variables in Atom (PD, 2 Dec 2026): a category that carries its pre-work's inputs (prep:
// decorative laminates, fronts) is tiered again at the lines a person saved on Atom's page (its settings.json, abcLines),
// with Atom's own tierPrep, as Atom's /api/abc does; with none saved, the pre-work stands (the starting lines)
const { tierPrep } = await import(pathToFileURL(path.join(ATOM, 'src/laminates.mjs')).href);
const ABCV = { key: '', d: null };
function abcNow() {
  const f = path.join(ATOM, '.data/abc.json'), sf = path.join(ATOM, '.data/settings.json'), abc = readNow(f); if (!abc) return null;
  const key = `${fs.statSync(f).mtimeMs}|${fs.existsSync(sf) ? fs.statSync(sf).mtimeMs : 0}`;
  if (ABCV.key !== key) {
    const saved = readNow(sf)?.abcLines ?? {};
    ABCV.d = { ...abc, cats: abc.cats.map((c) => {
      const { prep, ...rest } = c, sv = saved[c.id]; if (!prep || !sv?.lines) return rest;
      const t = tierPrep(prep, sv.lines), at = new Map(prep.items.map((x, n) => [x.k, t.tiers[n]]));
      return { ...rest, linesSaved: { lines: sv.lines, by: sv.by ?? null, at: sv.at ?? null }, rows: c.rows.map((r) => { const x = at.get(r.k); return x ? { ...r, p: x.p, w: x.w } : r; }) };
    }) };
    ABCV.key = key;
  }
  return ABCV.d;
}
// each row's name and category, for the log
const NAMES = new WeakMap();
function named(abc, log) {
  if (!NAMES.has(abc)) NAMES.set(abc, new Map((abc.cats ?? []).flatMap((c) => c.rows.map((r) => [r.k, { name: r.n, cat: c.label }]))));
  const m = NAMES.get(abc); return log.map((x) => ({ ...x, ...(m.get(x.key) ?? {}) }));
}
function choicesNow() {
  const here = readNow(CHOICES) ?? { rows: {}, log: [] }, atom = readNow(path.join(ATOM, '.data/abc-choices.json')) ?? { rows: {}, log: [] };
  return { here, atom, rows: merged(here, atom) };
}
// a write comes only from this page: same origin (or none, from a script on this Mac), and JSON
const local = (req) => { const o = req.headers.origin; return (!o || /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(o)) && String(req.headers['content-type'] ?? '').startsWith('application/json'); };
function body(req, limit = 1e4) {
  return new Promise((ok, no) => { let n = 0; const parts = []; req.on('data', (c) => { n += c.length; if (n > limit) { no(new Error('too large')); req.destroy(); } else parts.push(c); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts).toString('utf8') || '{}')); } catch { no(new Error('not JSON')); } }); });
}
/** one choice from the page: checked, kept with the person's name, and the row as it now stands */
export function choose(b) {
  const abc = abcNow(); if (!abc) return [503, { error: "Atom's working catalogue is not built" }];
  const next = applyChoice(readStore(CHOICES), b, keysOf(abc)); writeStore(CHOICES, next);
  const { rows, here, atom } = choicesNow(), cat = String(b.key).split('|')[0], c = categoryRows(abc, rows, cat);
  return [200, { row: c?.items.find((x) => x.k === b.key) ?? null, count: c?.count ?? null, log: named(abc, mergedLog(here, atom, 40)) }];
}

const WEB = { '/app.js': 'app.js', '/split3d.js': 'split3d.js', '/style.css': 'style.css' };
export async function handle(req, res) {
  const u = new URL(req.url ?? '/', 'http://x'), p = u.pathname;
  if (req.method === 'POST') {
    if (p !== '/api/choice') return json(res, 404, { error: 'not found' });
    if (READONLY) return json(res, 403, { error: "view only: choices are made on the team's own copy" });
    if (!local(req)) return json(res, 403, { error: 'choices come only from this page, as JSON' });
    try { const [s, out] = choose(await body(req)); return json(res, s, out); } catch (e) { return json(res, 400, { error: e.message }); }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'not allowed' });
  if (p === '/api/catalogue.csv') {
    const abc = abcNow(); if (!abc) return json(res, 503, { error: "Atom's working catalogue is not built" });
    return send(res, 200, catalogueCsv(abc, choicesNow().rows), 'text/csv; charset=utf-8', { 'content-disposition': `attachment; filename="atom-catalogue-${new Date().toISOString().slice(0, 10)}.csv"` });
  }
  if (p === '/' || p === '/index.html') return fileOr404(res, path.join(ROOT, 'web/index.html'), 'text/html; charset=utf-8');
  if (WEB[p]) return fileOr404(res, path.join(ROOT, 'web', WEB[p]), p.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8');
  // the split rule, one file for the numbers and the 3D (src/split.mjs: no Node imports, so the page loads it as it is)
  if (p === '/split.mjs') return fileOr404(res, path.join(ROOT, 'src/split.mjs'), 'text/javascript; charset=utf-8');
  // Atom's look and its 3D canvas, read from its folder as they are
  if (p === '/front.css') return fileOr404(res, path.join(ATOM, '.data/front.css'), 'text/css; charset=utf-8');
  if (p === '/canvas3d.js') return fileOr404(res, path.join(ATOM, 'web/canvas3d.js'), 'text/javascript; charset=utf-8');
  if (p === '/vendor/three.module.js') return fileOr404(res, THREE, 'text/javascript; charset=utf-8', { 'cache-control': 'max-age=3600' });
  const pic = p.match(/^\/pictures\/([a-f0-9]{16}\.jpg)$/);
  if (pic) return fileOr404(res, path.join(ATOM, '.data/pictures', pic[1]), 'image/jpeg', { 'cache-control': 'max-age=3600' });
  // a module's parts as V2's generator built them for Module Analytics, and their drilling
  const pm = p.match(/^\/api\/parts\/(\d+)$/);
  if (pm) {
    const f = path.join(MA_PARTS, `${pm[1]}.json`); if (!fs.existsSync(f)) return json(res, 404, { error: 'no parts for this module' });
    const d = JSON.parse(fs.readFileSync(f, 'utf8')); return json(res, 200, { id: d.id, name: d.name, size: d.size, bounds: d.bounds, parts: d.parts, drilling: d.drilling ?? null });
  }
  if (p.startsWith('/api/')) { try { const [s, body] = api(p, u.searchParams); return json(res, s, body); } catch (e) { return json(res, 400, { error: e.message }); } }
  return json(res, 404, { error: 'not found' });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!fs.existsSync(DATA_FILE)) {
    console.log('Building the utilisation first (npm run build)…');
    const { build, OUT } = await import('./build.mjs'); const r = await build();
    fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(r));
  }
  http.createServer((req, res) => { handle(req, res).catch((e) => { try { json(res, 500, { error: e.message }); } catch {} }); }).listen(PORT, HOST, () => console.log(`Atom Simple on http://${HOST}:${PORT}`));
}

// Module Analytics: the server, on 127.0.0.1 only. Reads .data/modules.json (npm run snapshot), and the modules built and
// read (npm run construct, read, merge: construction.json, readings.json, merged.json), and serves the screen and its
// API, with every module in words and a search over them (src/describe.mjs, src/search.mjs). It writes nothing but the chat's
// spend; the chat (src/chat.mjs, Claude Haiku, PD's $50 cap) is offered on this Mac only, never with the sign-in on.
//   npm start            http://127.0.0.1:5286
import fs from 'node:fs';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { breakdown, DIMENSIONS, pick, summary, twins } from './analytics.mjs';
import { DATA, lessDc, OUT } from './snapshot.mjs';
import { gate } from './gate.mjs';
import { carcassWords, families } from './reading.mjs';
import { V2_DIR } from './construct.mjs';
import { familiesOf } from './families.mjs';
import { sameness } from './sameness.mjs';
import { structures } from './structures.mjs';
import { utilisation } from './utilisation.mjs';
import { describeAll, nucleusFor } from './describe.mjs';
import { fittingsFor } from './fittings.mjs';
import { buildIndex, search } from './search.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
export const PORT = Number(process.env.MA_PORT ?? 5286);

let data = null, loadedAt = 0;
function load() {
  if (!fs.existsSync(OUT)) throw Object.assign(new Error('no snapshot yet: npm run snapshot'), { status: 503 });
  const t = fs.statSync(OUT).mtimeMs;
  if (!data || t !== loadedAt) { data = JSON.parse(fs.readFileSync(OUT, 'utf8')); loadedAt = t; }
  return data;
}
// the built and read files, each reloaded when it changes
const files = {};
function file(name) {
  const f = path.join(DATA, name);
  if (!fs.existsSync(f)) return null;
  const t = fs.statSync(f).mtimeMs;
  if (!files[name] || files[name].t !== t) files[name] = { t, v: name.endsWith('.jsonl') ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : JSON.parse(fs.readFileSync(f, 'utf8')) };
  return files[name].v;
}
/** The modules with a reading, and what is put together from them. */
function readState(mods) {
  const built = file('construction.json')?.modules ?? {}, rd = file('readings.json'), spend = file('claude-spend.jsonl') ?? [];
  const by = new Map(mods.map((m) => [m.id, m]));
  const rows = rd ? Object.entries(rd.modules).map(([id, k]) => ({ m: by.get(Number(id)), r: rd.byKey[k] })).filter((x) => x.m && x.r) : [];
  return { built, rd, rows, by, status: {
    built: Object.keys(built).length, constructions: new Set(Object.values(built).map((c) => c.readKey)).size,
    read: rows.length, readConstructions: rd ? Object.keys(rd.byKey).length : 0, model: rd?.model ?? null,
    spent: +spend.reduce((s, e) => s + e.cost, 0).toFixed(2), calls: spend.length,
    perConstruction: (() => { const r = spend.filter((e) => e.key); return r.length ? +(r.reduce((s, e) => s + e.cost, 0) / r.length).toFixed(4) : null; })(),
  } };
}
/** an error's plain heading: the rule it breaks, or the kind of drilling clash */
const heading = (e) => {
  const x = /^Drilling: .*?: ([a-z ]+) \(Ø\d+\) and ([a-z ]+) \(/.exec(e);
  if (x) return `Drilling clash: ${x[1]} and ${x[2]}`;
  if (/no parts/.test(e)) return 'Nothing in Nucleus to build';
  if (/does not build/.test(e)) return 'Does not build';
  if (/^at (its|\d)/.test(e)) return 'Breaks at a size';
  return e.split(':')[0];
};
const brief = (m) => ({ id: m.id, name: m.name, group: m.group, status: m.status, kind: m.kind, remarks: m.remarks, w: m.size.w, h: m.size.h, d: m.size.d });

// families for every module (src/families.mjs), worked out again when the modules or the construction change
let famCache = null;
function famState(mods) {
  const c = file('construction.json');
  if (famCache && famCache.c === c && famCache.mods === mods) return famCache;
  const built = c?.modules ?? {};
  famCache = { c, mods, ...familiesOf(mods, built), frontOf: (id) => built[id]?.frontKey ?? '', carcassOf: (id) => built[id]?.carcassKey ?? '' };
  return famCache;
}

// every module in words (src/describe.mjs) and the search over them (src/search.mjs), made again when the data changes
let words = null;
function wordState(mods) {
  const c = file('construction.json'), u = file('utilisation.json'), q = file('deconstruct.json'), a = file('accessories.json');
  if (words && words.mods === mods && words.c === c && words.u === u && words.q === q && words.a === a) return words;
  const d = describeAll(mods, c?.modules ?? {}, u, q, a);
  const homes = (m) => { const x = u?.brands?.[m.group]?.modules?.[m.id]; return x?.homes?.length ? x.homes[x.homes.length - 1] : 0; };
  words = { mods, c, u, q, a, d, homes, index: buildIndex(mods, d, homes) };
  return words;
}

/** a module as the search and the chat hand it out: no price */
const rowOf = (w, m) => ({ ...brief(m), type: m.type, homes: w.homes(m), description: w.d.get(m.id) });
/** the chat: one question, answered by Claude Haiku over the search and descriptions (src/chat.mjs) */
async function chatPost(req, res) {
  const origin = req.headers.origin;
  if (origin && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)) return send(res, 403, { error: 'asked from this page only' });
  let body = '';
  for await (const ch of req) { body += ch; if (body.length > 64000) return send(res, 413, { error: 'too long' }); }
  let x; try { x = JSON.parse(body || '{}'); } catch { return send(res, 400, { error: 'not JSON' }); }
  if (!String(x.question ?? '').trim()) return send(res, 400, { error: 'ask something' });
  const c = await import('./chat.mjs'), api = await c.liveApi();
  if (!api) return send(res, 503, { error: "V2's key file is not there (~/.protos/sku-creator-v2.env)" });
  const mods = load().modules, w = wordState(mods), byId = new Map(mods.map((m) => [m.id, m]));
  const ctx = {
    find: (query, limit) => { const r = search(w.index, query, { limit }); return { read: r.ask, total: r.total, rows: r.rows.map(({ m }) => ({ ...rowOf(w, m), remarks: undefined })) }; },
    get: (id) => { const m = byId.get(id); return m ? { ...rowOf(w, m), uses: m.uses, created: m.created, end: m.end, twins: m.twin.map((t) => byId.get(t)).filter(Boolean).map((t) => ({ id: t.id, name: t.name, group: t.group, status: t.status })) } : null; },
  };
  try {
    const r = await c.ask({ question: x.question, history: Array.isArray(x.history) ? x.history : [], ctx, api });
    return send(res, 200, { ...r, rows: (r.ids ?? []).map((id) => byId.get(id)).filter(Boolean).map((m) => rowOf(w, m)) });
  } catch (e) { return send(res, 502, { error: `Claude: ${e.message}` }); }
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const send = (res, status, body, type = 'application/json') => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:" });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

// the deployed build signs people in first (src/gate.mjs); on this Mac the gate is off
const GATED = process.env.MA_GATE === '1';
export function server() { return http.createServer(handle); }
export async function handle(req, res) {
    if (GATED && !(await gate(req, res))) return;
    const u = new URL(req.url ?? '/', 'http://x'), p = u.pathname, q = Object.fromEntries(u.searchParams);
    try {
      // the chat (src/chat.mjs) is this Mac's only: offered with the sign-in off, asked from this page only
      if (p === '/api/chat' && req.method === 'POST' && !GATED) return chatPost(req, res);
      if (req.method !== 'GET') return send(res, 405, { error: 'read only' });
      // the construction principles page (npm run principles:page): self-contained, its one script allowed by its hash
      if (p === '/principles') {
        const f = path.join(ROOT, 'docs/construction-principles.html');
        if (!fs.existsSync(f)) return send(res, 404, { error: 'no principles page yet: npm run principles:page' });
        const html = fs.readFileSync(f, 'utf8'), js = html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/)?.[1] ?? '';
        res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store', 'content-security-policy': `default-src 'self'; style-src 'unsafe-inline'; script-src 'sha256-${crypto.createHash('sha256').update(js).digest('base64')}'; img-src 'self' data:` });
        return res.end(html);
      }
      if (p === '/' || p === '/index.html') return send(res, 200, fs.readFileSync(path.join(ROOT, 'web/index.html')), TYPES['.html']);
      if (/^\/[\w-]+\.(js|css)$/.test(p) && fs.existsSync(path.join(ROOT, 'web', p))) return send(res, 200, fs.readFileSync(path.join(ROOT, 'web', p)), TYPES[path.extname(p)]);
      // three.js for the 3D view, from V2's own packages on this Mac (nothing from the internet)
      if (p === '/vendor/three.module.js') return send(res, 200, fs.readFileSync(process.env.MA_THREE ?? path.join(V2_DIR, 'node_modules/three/build/three.module.js')), TYPES['.js']);
      if (p === '/api/health') return send(res, 200, { ok: true, snapshot: fs.existsSync(OUT), signedIn: GATED });
      const d = load(), mods = d.modules;
      if (p === '/api/summary') return send(res, 200, { source: d.source, dumped: d.dumped, made: d.made, ...summary(mods) });
      // find a module by asking in plain words: the modules that answer, each with its description
      if (p === '/api/search') {
        const w = wordState(mods), r = search(w.index, q.q ?? '', { limit: Math.min(Number(q.limit ?? 12), 50) });
        return send(res, 200, { ask: r.ask, total: r.total, rows: r.rows.map(({ m, missing }) => ({ ...brief(m), type: m.type, homes: w.homes(m), description: w.d.get(m.id), missing })) });
      }
      if (p === '/api/chat/status') {
        if (GATED) return send(res, 200, { on: false });
        const c = await import('./chat.mjs'), k = await c.client().then((x) => x.hasKey()).catch(() => false);
        return send(res, 200, { on: k, model: c.MODEL, cap: c.CAP, spent: +c.chatSpent().toFixed(2), why: k ? null : "V2's key file is not there (~/.protos/sku-creator-v2.env)" });
      }
      if (p === '/api/accessories') {
        const a = file('accessories.json');
        if (!a) return send(res, 503, { error: 'no accessories yet: npm run accessories' });
        const byId = new Map(mods.map((m) => [m.id, m]));
        // which modules each accessory reaches, live ones counted apart
        const live = new Map();
        for (const [id, r] of Object.entries(a.modules)) { const m = byId.get(Number(id)); if (m?.status !== 'live') continue; for (const x of r.accessories) live.set(x, (live.get(x) ?? 0) + 1); }
        const rows = a.accessories.map(({ hardware, ...x }) => ({ ...x, liveModules: live.get(x.id) ?? 0, parts: hardware.length }));
        const kinds = {};
        for (const x of rows) { const k = (kinds[x.kind] ??= { kind: x.kind, total: 0, enabled: 0, linked: 0, makes: new Set() }); k.total++; if (x.enabled) k.enabled++; if (x.linked) k.linked++; if (x.make) k.makes.add(x.make); }
        const withAcc = Object.entries(a.modules).filter(([id, r]) => r.accessories.length && byId.get(Number(id))).length;
        const allowNone = mods.filter((m) => m.status === 'live' && m.accessories?.max > 0 && !a.modules[m.id]?.accessories.length).map(brief);
        return send(res, 200, {
          source: a.source, dumped: a.dumped, accessories: rows,
          kinds: Object.values(kinds).map((k) => ({ ...k, makes: [...k.makes].sort() })).sort((x, y) => y.total - x.total),
          modulesWithAccessories: withAcc, allowButNone: allowNone,
          fittings: a.fittings, hardware: a.hardware, wardrobeSets: a.wardrobeSets,
        });
      }
      const am = p.match(/^\/api\/accessories\/(\d+)$/);
      if (am) {
        const a = file('accessories.json'), x = a?.accessories.find((r) => r.id === Number(am[1]));
        if (!x) return send(res, 404, { error: `no accessory ${am[1]}` });
        const ids = Object.entries(a.modules).filter(([, r]) => r.accessories.includes(x.id)).map(([id]) => Number(id));
        const byId = new Map(mods.map((m) => [m.id, m]));
        return send(res, 200, { ...x, addonTo: x.addonTo.map((i) => a.accessories.find((r) => r.id === i)).filter(Boolean).map((r) => ({ id: r.id, name: r.name })), moduleRows: ids.map((i) => byId.get(i)).filter(Boolean).map(brief) });
      }
      if (p === '/api/dump') {
        const a = file('accessories.json');
        if (!a) return send(res, 503, { error: 'no accessories yet: npm run accessories' });
        return send(res, 200, { source: a.source, dumped: a.dumped, tables: a.tables, leftOut: a.leftOut });
      }
      if (p === '/api/dimensions') return send(res, 200, DIMENSIONS.map(({ key, label }) => ({ key, label })));
      if (p === '/api/breakdown') return send(res, 200, breakdown(pick(mods, { status: q.status ?? 'live' }), q.dim ?? 'type'));
      if (p === '/api/twins') return send(res, 200, twins(mods));
      if (p === '/api/modules') {
        const fs_ = famState(mods);
        const matched = pick(mods, q).sort((a, b) => a.name.localeCompare(b.name));
        // the families among the modules the other filters leave, with how many of them each holds
        const count = new Map();
        for (const m of matched) { const f = fs_.of.get(m.id); const c = count.get(f) ?? { n: 0, HomeLane: 0, DesignCafe: 0, Other: 0, fronts: new Set() }; c.n++; c[m.group]++; c.fronts.add(fs_.frontOf(m.id)); count.set(f, c); }
        const fams = [...count.entries()].sort((a, b) => b[1].n - a[1].n || a[0].id - b[0].id).map(([f, c]) => ({ id: f.id, label: f.label, kind: f.kind, construction: f.construction, plinth: f.plinth, size: f.size, panels: f.panels, carcasses: f.carcasses, constructions: f.constructions.length, n: c.n, HomeLane: c.HomeLane, DesignCafe: c.DesignCafe, Other: c.Other, fronts: c.fronts.size }));
        const want = q.fam ? new Set(q.fam.split(',').map(Number)) : null;
        const rows = want ? matched.filter((m) => want.has(fs_.of.get(m.id).id)) : matched;
        const limit = Math.min(Number(q.limit ?? 200), 6000), offset = Number(q.offset ?? 0);
        return send(res, 200, { total: rows.length, families: fams, rows: rows.slice(offset, offset + limit).map((m) => ({ id: m.id, name: m.name, group: m.group, status: m.status, kind: m.kind, type: m.type, line: m.line, remarks: m.remarks, w: m.size.w, h: m.size.h, d: m.size.d, standard: m.size.standard, pricedCities: m.pricedCities, twins: m.twin.length, fam: fs_.of.get(m.id).id, front: `${fs_.carcassOf(m.id)}|${fs_.frontOf(m.id)}` })) });
      }
      // HomeLane against DesignCafe, unit by unit: the same, partly similar, standalone
      if (p === '/api/sameness') {
        const st = famState(mods), status = q.status === 'all' ? 'all' : 'live';
        st.same ??= {};
        st.same[status] ??= sameness(mods, file('construction.json')?.modules ?? {}, st, status);
        return send(res, 200, st.same[status]);
      }
      // Extended like for like: structures compared across the brands, facades listed (src/structures.mjs)
      if (p === '/api/structures') {
        const st = famState(mods);
        st.structures ??= structures(mods, file('construction.json')?.modules ?? {});
        return send(res, 200, st.structures);
      }
      // Utilisation: homes per module at each stage in the last year, from Snowflake's quotes (src/utilisation.mjs)
      if (p === '/api/utilisation') {
        const u = file('utilisation.json');
        if (!u) return send(res, 503, { error: 'no utilisation counts yet: run scripts/utilisation.sql, then npm run utilisation' });
        const st = famState(mods);
        if (!st.util || st.util.u !== u) {
          st.structures ??= structures(mods, file('construction.json')?.modules ?? {});
          st.util = { u, v: utilisation(mods, u, st.structures) };
        }
        return send(res, 200, st.util.v);
      }
      // what a card needs to draw its module in 2D: the panels and fronts at its typical size
      if (p === '/api/thumbs') {
        const built = file('construction.json')?.modules ?? {};
        const out = {};
        for (const id of String(q.ids ?? '').split(',').filter(Boolean).slice(0, 200)) { const b = built[id]; if (b) out[id] = { size: b.size, panels: b.panels, fronts: b.fronts }; }
        return send(res, 200, out);
      }
      if (p === '/api/qc') {
        const q = file('deconstruct.json');
        if (!q) return send(res, 404, { error: 'not taken apart yet: npm run deconstruct' });
        const by = new Map(mods.map((m) => [m.id, m]));
        const t = {};
        const kinds = new Map();
        for (const [id, x] of Object.entries(q.modules)) {
          const m = by.get(Number(id)); if (!m) continue;
          const k = `${m.group}|${m.status}`; t[k] ??= { group: m.group, status: m.status, pass: 0, warn: 0, fail: 0 }; t[k][x.status]++;
          // each error under a plain heading, with the modules it is on
          for (const e of new Set(x.errors.map(heading))) { const g = kinds.get(e) ?? { kind: e, HomeLane: 0, DesignCafe: 0, Other: 0, live: 0, modules: [] }; g[m.group]++; if (m.status === 'live') g.live++; g.modules.push(brief(m)); kinds.set(e, g); }
        }
        const all = Object.values(q.modules);
        return send(res, 200, { made: q.made, batches: q.batches, byBrand: Object.values(t), kinds: [...kinds.values()].sort((a, b) => b.modules.length - a.modules.length),
          totals: { modules: all.length, pass: all.filter((x) => x.status === 'pass').length, warn: all.filter((x) => x.status === 'warn').length, fail: all.filter((x) => x.status === 'fail').length,
            holes: all.reduce((s, x) => s + (x.holes ?? 0), 0), drilled: all.reduce((s, x) => s + (x.drilled ?? 0), 0), exact: all.filter((x) => x.parity && !x.parity.nucleus_only.length).length, withRows: all.filter((x) => x.parity).length } });
      }
      const pm = p.match(/^\/api\/parts\/(\d+)$/);
      if (pm) {
        const f = path.join(DATA, 'deconstruct', `${pm[1]}.json`);
        const qc = file('deconstruct.json')?.modules?.[pm[1]] ?? null;
        if (!fs.existsSync(f)) return send(res, qc ? 200 : 404, qc ? { qc, parts: null } : { error: `module ${pm[1]} not taken apart yet: npm run deconstruct` });
        return send(res, 200, { ...JSON.parse(fs.readFileSync(f, 'utf8')), qc });
      }
      if (p === '/api/read/status') return send(res, 200, readState(mods).status);
      if (p === '/api/families') {
        const st = readState(mods);
        return send(res, 200, { status: st.status, families: families(st.rows).map((f) => ({ ...f, fronts: f.fronts.map((x) => ({ ...x, modules: x.modules.map((id) => brief(st.by.get(id))) })), modules: f.modules.length })) });
      }
      const bm = p.match(/^\/api\/build\/(\d+)$/);
      if (bm) {
        const st = readState(mods), m = st.by.get(Number(bm[1])), c = st.built[bm[1]];
        if (!m || !c) return send(res, 404, { error: `module ${bm[1]} is not built yet: npm run construct` });
        const r = st.rd?.byKey[c.readKey] ?? null;
        // the other modules built exactly the same way (the same panel and front formulas)
        const same = Object.entries(st.built).filter(([id, x]) => x.readKey === c.readKey && id !== bm[1]).map(([id]) => brief(st.by.get(Number(id))));
        return send(res, 200, { module: brief(m), ...c, reading: r ? { ...r, carcass: carcassWords(r) } : null, sameConstruction: same });
      }
      const mm = p.match(/^\/api\/modules\/(\d+)$/);
      if (mm) {
        const m = mods.find((x) => x.id === Number(mm[1]));
        if (!m) return send(res, 404, { error: `no module ${mm[1]}` });
        const acc = file('accessories.json'), have = nucleusFor(m.id, acc), b = file('construction.json')?.modules?.[m.id];
        const fittings = fittingsFor(m, b, have);
        return send(res, 200, { ...m, fittings, nucleusKit: have.kit.map(({ name, make, category, fitting, qty, formula }) => ({ name, make, category, fitting, qty, formula })), accessoryRows: have.accessories.map(({ hardware, ...x }) => x), handleRows: have.handles, description: wordState(mods).d.get(m.id), twins: m.twin.map((id) => mods.find((x) => x.id === id)).filter(Boolean).map((t) => ({ id: t.id, name: t.name, group: t.group, status: t.status })) });
      }
      return send(res, 404, { error: 'not found' });
    } catch (e) { return send(res, e.status ?? 400, { error: e.message }); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  server().listen(PORT, '127.0.0.1', () => console.log(JSON.stringify({ msg: 'Module Analytics listening', at: `http://127.0.0.1:${PORT}/` })));
}

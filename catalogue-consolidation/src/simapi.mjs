// Project Atom, the scenario simulator's routes and store (PD, 30 Nov 2026: "whoever has access to this tool should be able
// to build a scenario and compare other scenarios created by others in the tool"). Scenarios live as one file each in
// <state>/scenarios/ (a ruleset, pins and who made it); anyone can read every scenario, run a draft without saving,
// duplicate any scenario and save their own; only the author changes a scenario, others duplicate it to change it. The
// solver (src/solver.mjs) runs on .data/sim-base.json (src/simbase.mjs), each brand on its own (PD, 1 Dec 2026: separate A,
// B and C for HomeLane and DesignCafe; the parts nobody sees one shared catalogue). Nothing here reads costs; stock values
// are SAP's inventory value of today's stock (HomeLane's SAP); DesignCafe's stocking is its own JIT and MSL tagging, which
// carries no value. A pin is for one brand ("HL:list|key") or both ("list|key").
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { solveBrands, defaultRules, KINDS, BRANDS, STOCKS } from './solver.mjs';
import { ethosView, PRINCIPLES, PARAMETERS } from './ethos.mjs';
import { fitRoom } from './roomfit.mjs';
import { kitchenHome } from './sckitchen.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, '.data');
const STATE = process.env.CC_STATE ?? DATA, DIR = path.join(STATE, 'scenarios');
let BASE = null; const RUNS = new Map();
/** the base, read again when rebuilt */
export function baseNow() {
  const f = path.join(DATA, 'sim-base.json'); if (!fs.existsSync(f)) return null;
  // the room library rides with the base: its kit needs for the kits rule, its constructions for the Room kits pages
  const rf = path.join(DATA, 'rooms.json'), rt = fs.existsSync(rf) ? fs.statSync(rf).mtimeMs : 0;
  const t = fs.statSync(f).mtimeMs; if (!BASE || BASE.t !== t || BASE.rt !== rt) { const b = JSON.parse(fs.readFileSync(f, 'utf8')), rooms = rt ? JSON.parse(fs.readFileSync(rf, 'utf8')) : null; b.kitNeeds = rooms?.kitNeeds ?? null; BASE = { t, rt, b, rooms }; RUNS.clear(); }
  return BASE.b;
}
const who = (s) => { const x = String(s ?? '').trim().slice(0, 60); if (!x || !/^[\p{L}\p{N} .,'()-]+$/u.test(x)) throw new Error('your name: letters, numbers, spaces'); return x; };
const idOk = (id) => /^[a-z0-9-]{6,40}$/.test(id);
const file = (id) => path.join(DIR, `${id}.json`);
const readS = (id) => { if (!idOk(id) || !fs.existsSync(file(id))) return null; return JSON.parse(fs.readFileSync(file(id), 'utf8')); };
const writeS = (s) => { fs.mkdirSync(DIR, { recursive: true }); const tmp = `${file(s.id)}.tmp`; fs.writeFileSync(tmp, JSON.stringify(s, null, 1)); fs.renameSync(tmp, file(s.id)); };
const allS = () => (fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => readS(f.slice(0, -5))).filter(Boolean) : []);
function checkPins(pins, base) {
  if (pins == null) return {}; if (typeof pins !== 'object' || Object.keys(pins).length > 5000) throw new Error('pins: at most 5,000');
  const keys = new Set(base.elements.map((e) => `${e.list}|${e.key}`)), out = {};
  for (const [k, p] of Object.entries(pins)) { const bare = /^(HL|DC):/.test(k) ? k.slice(3) : k; if (!keys.has(bare)) throw new Error(`pin: no item ${k.slice(0, 80)}`); if (!['A', 'B', 'C', 'retire'].includes(p?.tier)) throw new Error('pin: tier A, B, C or retire'); out[k] = { tier: p.tier, reason: String(p.reason ?? '').slice(0, 300), by: p.by ? String(p.by).slice(0, 60) : null, at: p.at ?? new Date().toISOString() }; }
  return out;
}
/** a run, cached by the scenario's own content and the base it ran on */
function run(rules, pins) {
  const base = baseNow(), k = crypto.createHash('sha1').update(JSON.stringify([rules, pins, BASE.t])).digest('hex');
  if (!RUNS.has(k)) { if (RUNS.size > 60) RUNS.delete(RUNS.keys().next().value); RUNS.set(k, solveBrands(base, rules, pins)); }
  return RUNS.get(k);
}
const summary = (r) => ({ brands: r.brands, shared: r.shared, homes: r.homes, check: r.check, stocking: r.stocking });
/** the stocking without its item lists, for pages that show many scenarios */
const stockHead = (s) => (s ? { source: s.source, held: s.held, by: s.by, toMSL: { n: s.toMSL.n, hl: s.toMSL.hl, dc: s.toMSL.dc, both: s.toMSL.both }, release: { n: s.release.n, valueB: s.release.valueB, valueC: s.release.valueC, dc: s.release.dc ? { n: s.release.dc.n, noMovement: s.release.dc.noMovement } : null }, unknownA: s.unknownA } : null);
/** a brand's headline: items by tier, homes in full, goals */
const brandHead = (r) => Object.fromEntries(['HL', 'DC'].map((b) => [b, { totals: r.brands[b].totals, served: r.brands[b].served, goals: r.brands[b].goals, homes: r.brands[b].homes }]));
const head = (s) => ({ id: s.id, name: s.name, author: s.author, note: s.note ?? '', status: s.status, created: s.created, updated: s.updated, from: s.from ?? null, rules: s.rules.length, pins: Object.keys(s.pins ?? {}).length });
/** the share of a brand's homes that chose an item and ordered ₹12L or more after discount (the category team's buckets) */
const bigShare = (v) => { const n = (v ?? []).reduce((a, x) => a + x, 0); return n ? Math.round((1000 * (v[3] + v[4])) / n) / 1000 : null; };
/** one list's items at a run, for one brand (HL, DC) or the shared core: tier, reasons, homes, units, value; its stocking
 *  for that brand (DesignCafe's own tagging first for DesignCafe) and the share of its homes in orders of ₹12L or more */
function items(r, list, q = {}) {
  const base = baseNow(), B = q.brand === 'DC' ? 'DC' : q.brand === 'shared' ? 'shared' : 'HL', T = q.t && q.t !== 'all' ? q.t : null, s = String(q.q ?? '').toLowerCase(), ST = q.stock && q.stock !== 'any' ? q.stock : null;
  const tierOf = (p) => (B === 'shared' ? p.shared : p[B]), whyOf = (p) => (B === 'shared' ? [...new Set([...p.why.HL, ...p.why.DC])] : p.why[B]);
  const h = (el) => (B === 'shared' ? el.homes.HL + el.homes.DC : el.homes[B]), u = (el) => (B === 'shared' ? el.units.HL + el.units.DC : el.units[B]);
  return r.placements.filter((p) => base.elements[p.e].list === list && tierOf(p) && (!T || tierOf(p) === T)).map((p) => { const el = base.elements[p.e]; return { key: el.key, name: el.name, sub: el.sub, homes: h(el), hl: el.homes.HL, dc: el.homes.DC, units: u(el), unit: el.unit, pic: el.pic ?? null, hex: el.hex ?? null, module: el.module ?? null, has3d: el.has3d ?? false, grade: el.grade, job: el.job, stock: el.stock ? (B === 'DC' ? el.stockDC?.t ?? el.stock.t : el.stock.t) ?? 'unknown' : null, stockSrc: el.stock ? (B === 'DC' && el.stockDC?.t ? 'dc' : el.stock.src ?? null) : null, stockValue: el.stock?.value ?? 0, stockHealth: B === 'DC' ? el.stockDC?.health ?? null : null, big: el.ob ? (B === 'shared' ? null : bigShare(el.ob[B])) : null, t: tierOf(p), other: B === 'shared' ? null : p[B === 'HL' ? 'DC' : 'HL'], shared: p.shared, why: whyOf(p) }; })
    .filter((x) => !ST || x.stock === ST).filter((x) => !s || `${x.name} ${x.sub ?? ''}`.toLowerCase().includes(s)).sort((a, b) => 'ABCTX'.indexOf(a.t) - 'ABCTX'.indexOf(b.t) || b.homes - a.homes);
}

/** GET routes: null when the path is not the simulator's */
export function simGet(p, q) {
  if (!p.startsWith('/api/sim/')) return null;
  const base = baseNow(); if (!base) return [503, { error: 'not built yet: npm run year, then npm run simbase' }];
  if (p === '/api/sim/meta') return [200, { made: base.made, rule: base.rule, homes: base.homes, lists: base.lists, kinds: KINDS, brands: BRANDS, stocks: STOCKS, stock: base.stock ?? null, stockDC: base.stockDC ?? null, orders: base.orders ?? null, defaults: defaultRules(), principles: PRINCIPLES, parameters: PARAMETERS }];
  if (p === '/api/sim/ethos') return [200, ethosView(base)];
  // the room library (src/rooms.mjs): the scopes each brand and room type has, and one scope's constructions
  if (p === '/api/sim/rooms') { const R = BASE.rooms; if (!R) return [503, { error: 'no room library yet: npm run rooms' }]; return [200, { made: R.made, window: R.window, rule: R.rule, regions: R.regions, scopes: R.scopes, kitNeeds: { HL: Object.keys(R.kitNeeds.HL).length, DC: Object.keys(R.kitNeeds.DC).length } }]; }
  if (p === '/api/sim/rooms/lib') { const R = BASE.rooms; if (!R) return [503, { error: 'no room library yet: npm run rooms' }]; const L = R.library[`${q.get('br')}|${q.get('rt')}|${q.get('scope') ?? 'All'}`]; return L ? [200, L] : [404, { error: 'no such brand, room type or scope' }]; }
  // the room check (src/roomfit.mjs): sampled real kitchens against a scenario's catalogue ('default' is the platform's rules)
  if (p === '/api/sim/rooms/check' || p === '/api/sim/rooms/checks' || p === '/api/sim/rooms/sc') {
    const R = BASE.rooms; if (!R) return [503, { error: 'no room library yet: npm run rooms' }];
    const id = q.get('id') ?? 'default', s = id === 'default' ? { id, name: "The platform's rules", rules: defaultRules(), pins: {} } : readS(id); if (!s) return [404, { error: 'no such scenario' }];
    const B = q.get('br') === 'DC' ? 'DC' : 'HL', r = run(s.rules, s.pins ?? {}), L = R.library[`${B}|Kitchen|All`], cons = (L?.constructions ?? []).filter((c) => c.samples?.length);
    // the same kitchen laid by SpaceCraft v3's rules (src/sckitchen.mjs), for SpaceCraft's own canvas: its home's id, each
    // drawn unit's place, what the rules moved
    if (p === '/api/sim/rooms/sc') {
      const ci = Math.max(0, cons.findIndex((x) => x.type === q.get('type'))), c = cons[ci], smp = c?.samples.find((x) => x.pick === q.get('pick')) ?? c?.samples[0]; if (!smp) return [404, { error: 'no sampled kitchen' }];
      const stand = q.get('stand') === '1', hid = `atom-${B.toLowerCase()}-${ci}-${smp.pick}-${stand ? 's' : 'q'}-${s.id}`;
      const h = kitchenHome(hid, fitRoom(base, r, smp, B), { stand });
      return [200, { home: hid, drawn: h.drawn, moves: h.moves, notes: h.notes, walls: h.walls, window: h.window, topLine: h.topLine, release: h.release }];
    }
    if (p === '/api/sim/rooms/check') {
      const c = cons.find((x) => x.type === q.get('type')) ?? cons[0], smp = c?.samples.find((x) => x.pick === q.get('pick')) ?? c?.samples[0];
      if (!smp) return [404, { error: 'no sampled kitchen' }];
      return [200, { scenario: { id: s.id, name: s.name }, type: c.type, rooms: c.rooms, kit: c.modules.map((m) => m.id), ...fitRoom(base, r, smp, B) }];
    }
    // every sampled kitchen's verdict, and the long-tail items across them: how many kitchens use each, and whether A has a stand-in
    const rows = [], tail = new Map();
    for (const c of cons) for (const smp of c.samples) {
      const f = fitRoom(base, r, smp, B); rows.push({ type: c.type, pick: f.pick, city: f.city, cabinets: f.cabinets.length, verdict: f.verdict });
      for (const x of [...f.cabinets.map((y) => ({ ...y, list: 'cabinets', key: String(y.mod), name: y.code, sub: y.name })), ...f.materials]) {
        if (x.t === 'A') continue; const k = `${x.list}|${x.key}`, t = tail.get(k) ?? tail.set(k, { list: x.list, key: x.key, name: x.name, sub: x.sub ?? null, t: x.t, homes: x.homes, kitchens: 0, none: 0, alt: [] }).get(k);
        t.kitchens++; if (x.alt?.kind === 'none') t.none++; const a = x.alt ? `${x.alt.kind}${x.alt.use ? `: ${x.alt.use.map((u) => u.code ?? u.name).join(' + ')}` : ''}` : ''; if (a && !t.alt.includes(a)) t.alt.push(a);
      }
    }
    return [200, { scenario: { id: s.id, name: s.name }, brand: B, kitchens: rows, tail: [...tail.values()].sort((a, b) => b.none - a.none || b.kitchens - a.kitchens || b.homes - a.homes) }];
  }
  if (p === '/api/sim/scenarios') return [200, { scenarios: allS().filter((s) => s.status !== 'archived' || q.get('all')).map((s) => { const r = run(s.rules, s.pins ?? {}); return { ...head(s), brands: brandHead(r), stocking: stockHead(r.stocking) }; }).sort((a, b) => String(b.updated).localeCompare(String(a.updated))) }];
  const m = p.match(/^\/api\/sim\/scenarios\/([a-z0-9-]+)$/);
  if (m) { const s = readS(m[1]); if (!s) return [404, { error: 'no such scenario' }]; return [200, { scenario: s, result: summary(run(s.rules, s.pins ?? {})) }]; }
  if (p === '/api/sim/items') { const s = readS(q.get('id') ?? ''); if (!s) return [404, { error: 'no such scenario' }]; if (!base.lists.some((l) => l.id === q.get('list'))) return [400, { error: 'list' }]; return [200, { items: items(run(s.rules, s.pins ?? {}), q.get('list'), { brand: q.get('brand'), t: q.get('t'), q: q.get('q'), stock: q.get('stock') }) }]; }
  if (p === '/api/sim/compare') {
    const ids = String(q.get('ids') ?? '').split(',').filter(Boolean).slice(0, 4), ss = ids.map(readS);
    if (ss.length < 2 || ss.some((s) => !s)) return [400, { error: 'ids: two to four scenarios' }];
    const rs = ss.map((s) => run(s.rules, s.pins ?? {})), [a, b] = rs, moves = { HL: {}, DC: {} }, list = [];
    for (const B of ['HL', 'DC']) for (let e = 0; e < base.elements.length; e++) { const ta = a.placements[e][B], tb = b.placements[e][B]; if (ta === tb) continue; const el = base.elements[e], k = `${ta ?? '-'}>${tb ?? '-'}`; moves[B][el.list] ??= {}; moves[B][el.list][k] = (moves[B][el.list][k] ?? 0) + 1; list.push({ brand: B, list: el.list, key: el.key, name: el.name, sub: el.sub, homes: el.homes[B], module: el.module ?? null, from: ta, to: tb, whyFrom: a.placements[e].why[B], whyTo: b.placements[e].why[B] }); }
    list.sort((x, y) => y.homes - x.homes);
    return [200, { scenarios: ss.map((s, i) => ({ ...head(s), brands: brandHead(rs[i]), lists: { HL: rs[i].brands.HL.lists, DC: rs[i].brands.DC.lists }, shared: rs[i].shared, stocking: stockHead(rs[i].stocking) })), moves, moved: list.slice(0, 400), movedCount: { HL: list.filter((x) => x.brand === 'HL').length, DC: list.filter((x) => x.brand === 'DC').length } }];
  }
  return [404, { error: 'not found' }];
}

/** POST routes (writes come only from the page, as JSON): null when the path is not the simulator's */
export function simPost(p, b) {
  if (!p.startsWith('/api/sim/')) return null;
  const base = baseNow(); if (!base) return [503, { error: 'not built yet: npm run simbase' }];
  // a draft: run rules and pins without saving
  if (p === '/api/sim/run') { const r = run(b.rules ?? [], checkPins(b.pins, base)); return [200, b.list ? { ...summary(r), items: items(r, b.list, b) } : summary(r)]; }
  if (p === '/api/sim/scenarios') {
    const author = who(b.as), src = b.from && b.from !== 'default' ? readS(b.from) : null; if (b.from && b.from !== 'default' && !src) throw new Error('from: no such scenario');
    const rules = b.rules ?? src?.rules ?? defaultRules(), pins = checkPins(b.pins ?? src?.pins ?? {}, base); run(rules, pins); // throws on a bad ruleset
    const now = new Date().toISOString(), s = { id: `${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`, name: String(b.name ?? (src ? `${src.name}, copy` : 'New scenario')).slice(0, 120), author, note: String(b.note ?? '').slice(0, 1000), status: 'draft', created: now, updated: now, from: src?.id ?? null, base: base.made, rules, pins };
    writeS(s); return [200, { scenario: s }];
  }
  const m = p.match(/^\/api\/sim\/scenarios\/([a-z0-9-]+)$/);
  if (m) {
    const s = readS(m[1]); if (!s) return [404, { error: 'no such scenario' }];
    if (who(b.as) !== s.author) return [403, { error: `only ${s.author} changes this scenario: duplicate it to make your own` }];
    if (b.rules) { run(b.rules, s.pins ?? {}); s.rules = b.rules; }
    if (b.pins) s.pins = checkPins(b.pins, base);
    if (b.name != null) s.name = String(b.name).slice(0, 120);
    if (b.note != null) s.note = String(b.note).slice(0, 1000);
    if (b.status != null) { if (!['draft', 'shared', 'archived'].includes(b.status)) throw new Error('status: draft, shared or archived'); s.status = b.status; }
    s.updated = new Date().toISOString(); s.base = base.made; writeS(s); return [200, { scenario: s }];
  }
  return [404, { error: 'not found' }];
}

/** what the agent reads (src/agent.mjs): a scenario's rules and run, its items, the room library; it never writes */
/** a room check's kitchen as a SpaceCraft home record, by its id (atom-<brand>-<construction>-<pick>-<q|s>-<scenario>):
 *  what SpaceCraft's page opens; null when the id is not one */
export function scHomeOf(id) {
  const m = String(id).match(/^atom-(hl|dc)-(\d+)-(closest|short|far)-(q|s)-([a-z0-9-]+)$/); if (!m) return null;
  const base = baseNow(), R = BASE?.rooms; if (!base || !R) return null;
  const B = m[1].toUpperCase(), sid = m[5], sc = sid === 'default' ? { rules: defaultRules(), pins: {} } : readS(sid); if (!sc) return null;
  const c = (R.library[`${B}|Kitchen|All`]?.constructions ?? []).filter((x) => x.samples?.length)[Number(m[2])], smp = c?.samples.find((x) => x.pick === m[3]); if (!smp) return null;
  return kitchenHome(id, fitRoom(base, run(sc.rules, sc.pins ?? {}), smp, B), { stand: m[4] === 's' }).record;
}
export function forAgent() {
  const base = baseNow(); if (!base) throw new Error('not built yet: npm run simbase');
  const scen = (id) => { if (!id || id === 'default') return { id: 'default', name: "The platform's rules", author: 'the platform', rules: defaultRules(), pins: {} }; const s = readS(String(id)); if (!s) throw new Error(`no scenario ${id}`); return s; };
  return { base, rooms: BASE.rooms, scen, all: allS, run: (rules, pins) => run(rules, checkPins(pins ?? {}, base)), items: (r, list, q) => items(r, list, q), ethos: () => ethosView(base) };
}

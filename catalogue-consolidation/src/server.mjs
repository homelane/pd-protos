// Catalogue Consolidation: the server, on 127.0.0.1 only. Serves the page (in the consolidation artifact's own look),
// .data/decisions.json (npm run build) and .data/inputs.json (npm run inputs). It writes only from the page on this Mac:
// the unit price chosen for cost and the working catalogue's laminate lines (settings.json), each loop's review (loops.json), the simulator's scenarios
// (scenarios/) and the working catalogue's changes (abc-choices.json). Carries
// HomeLane's input costs and quote counts: never put this online.
//   npm start   http://127.0.0.1:5288
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { records, markdown } from './export.mjs';
import { lightList, SETS } from './modules.mjs';
import { simulate, load as loadCube, reset as resetCube, DEFAULTS as SIM_DEFAULTS, UOM } from './simulate.mjs';
import { relabel, computeOffers, ethosOf, ETHOS_KINDS } from './atom.mjs';
import { kit, kitView, kitModules, kitBrandTiers, resetKit, KIT_DEFAULTS, BASES, SETS as KIT_SETS } from './kit.mjs';
import { useLinesAll, hasLines, categoriseAll, USE_LINES, ABC_LISTS } from './consumption.mjs';
import { structureList, structureDetail, compare, swaps, COMPARE_LISTS } from './tools.mjs';
import { coverage } from './coverage.mjs';
import { simGet, simPost, scHomeOf } from './simapi.mjs';
import { scServe } from './sckitchen.mjs';
import * as Agent from './agent.mjs';
import { checkLines, yearLines, listItems, categoriseYear, platformLines, PLATFORM, YEAR_LISTS, HOMES_CHECK } from './lines.mjs';
import { applyChoice, who } from './abc.mjs';
import { tierPrep, checkLines as checkLamLines, LAM_RULE } from './laminates.mjs';
import { allocate } from './allocation.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, '.data');
// where the page's own choices are kept (a copy for tests: CC_STATE)
const STATE = process.env.CC_STATE ?? DATA;
export const PORT = Number(process.env.CC_PORT ?? 5288);
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; img-src 'self' data:; connect-src 'self'";
const send = (res, status, body, type) => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'content-security-policy': CSP, 'x-robots-tag': 'noindex' }); res.end(body); };
const json = (res, status, obj) => send(res, status, JSON.stringify(obj), 'application/json');
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJson = (f, obj) => { fs.mkdirSync(path.dirname(f), { recursive: true }); const tmp = `${f}.tmp`; fs.writeFileSync(tmp, JSON.stringify(obj, null, 1)); fs.renameSync(tmp, f); };

export const SOURCES = ['nucleus', 'purchase', 'manual'];
export const VERDICTS = ['accepted', 'sent back'];
const KEY = /^[a-z]+:\d+$/;

/** a unit price choice from the page: a category's default, or a source (and a manual value) for picked items */
export function applySettings(cur, body) {
  const s = { unitPrice: { defaults: {}, items: {} }, ...cur, endState: { ...(cur?.endState ?? {}) } };
  s.unitPrice = { defaults: { ...(cur?.unitPrice?.defaults ?? {}) }, items: { ...(cur?.unitPrice?.items ?? {}) } };
  const cat = String(body?.cat ?? '');
  if (!/^[a-z]+$/.test(cat)) throw new Error('cat: a category name');
  const at = new Date().toISOString();
  // an area's cutoff lines (PD, 28 Nov 2026): a breadth line (share of the brand's homes) and a depth line (the share of the
  // area's value the kept items carry together), on paid value or buying cost; an item is kept if it clears either
  if (body.cutoffs) {
    const { area, breadth, depth, basis } = body.cutoffs;
    if (!/^[a-z]+$/.test(String(area))) throw new Error('cutoffs.area: an area');
    if (!(Number(breadth) >= 0 && Number(breadth) <= 50) || !(Number(depth) >= 50 && Number(depth) <= 100) || !['net', 'cost'].includes(basis)) throw new Error('cutoffs: breadth 0 to 50% of homes, depth 50 to 100% of value, basis net or cost');
    s.cutoffs = { ...(cur?.cutoffs ?? {}), [area]: { breadth: Number(breadth), depth: Number(depth), basis, at } };
    return s;
  }
  // the lines the leaders save (PD, 28 Nov 2026: "a set of recommendations from the platform, based on certain variable
  // thresholds we have created, which are editable"): the materials' lines or the module kit's, kept only on a person's own
  // click; null goes back to the platform's lines. The recommendation follows what is saved.
  if (body.lines !== undefined) {
    const which = body.lines?.which, values = body.lines?.values;
    if (!['materials', 'kit', 'utilisation', 'year'].includes(which)) throw new Error('lines.which: materials, kit, utilisation or year');
    s.lines = { ...(cur?.lines ?? {}) };
    if (values == null) { delete s.lines[which]; return s; }
    // the year's A, B and C lines (src/lines.mjs): each list's lines and the lists in the homes check, checked as the page sends them
    if (which === 'year') { const lines = checkLines(values.lines ?? {}), include = checkInclude(values.include); s.lines.year = { values: { lines, include }, by: 'the reviewer, on this Mac', at }; return s; }
    if (typeof values !== 'object' || Object.keys(values).length > (which === 'utilisation' ? 40 : 20)) throw new Error('lines.values: the page\'s lines');
    const q = new URLSearchParams(Object.entries(values).map(([k, v]) => [k, String(v)]));
    if (which === 'materials') simOptions(q); else if (which === 'kit') kitOptions(q); else useLinesAll(q); // throws on anything out of range
    s.lines[which] = { values: Object.fromEntries(q), by: 'the reviewer, on this Mac', at };
    return s;
  }
  // a person's word on a pair the platform proposes as the same look (PD, 29 Nov 2026: the split, step 4): same, not the
  // same, or clear; only "same" merges them
  if (body.equivalents) {
    const { pairs, value } = body.equivalents;
    if (!['same', 'different', 'clear'].includes(value)) throw new Error('equivalents.value: same, different or clear');
    if (!Array.isArray(pairs) || !pairs.length || pairs.length > 500 || !pairs.every((k) => typeof k === 'string' && k.length <= 400 && /^(shades|handles|prelam)~[\w:|.,()+\- \/&]+~[\w:|.,()+\- \/&]+$/.test(k))) throw new Error('equivalents.pairs: area~key~key');
    s.equivalents = { ...(cur?.equivalents ?? {}) };
    for (const k of pairs) { if (value === 'clear') delete s.equivalents[k]; else s.equivalents[k] = { value, at }; }
    return s;
  }
  // the margin floor and target the pricing page marks modules against (PD sets them; defaults removed for the public copy)
  if (body.margins) {
    const floor = Number(body.margins.floor), target = Number(body.margins.target);
    if (![floor, target].every((v) => Number.isFinite(v) && v >= 0 && v <= 95) || target < floor) throw new Error('margins: a floor and a target, 0 to 95%, target at or above the floor');
    s.margins = { floor, target, at };
    return s;
  }
  // the end state (PD, 28 Nov 2026: "a button which says Keep, Discard ... once the whole journey is completed")
  if (body.endState) {
    const { keys, value } = body.endState;
    // the item's category for both brands, or Merge for a duplicate (PD, 29 Nov 2026: A | B | C lists); the older working
    // pages still record keep or discard
    if (!['A', 'B', 'C', 'merge', 'keep', 'discard', 'clear'].includes(value)) throw new Error('endState.value: A, B, C, merge (or keep, discard), or clear');
    if (!Array.isArray(keys) || !keys.length || keys.length > 20000 || !keys.every((k) => typeof k === 'string' && k.length <= 300 && /^[\w:|.,()+\- \/&]+$/.test(k))) throw new Error('endState.keys: names of rows on the page');
    s.endState = { ...(cur?.endState ?? {}) }; s.endState[cat] = { ...(s.endState[cat] ?? {}) };
    for (const k of keys) { if (value === 'clear') delete s.endState[cat][k]; else s.endState[cat][k] = { value, at }; }
    return s;
  }
  if (body.default != null) {
    if (!SOURCES.includes(body.default) || body.default === 'manual') throw new Error('default: nucleus or purchase');
    s.unitPrice.defaults[cat] = { source: body.default, at };
    return s;
  }
  const keys = Array.isArray(body.keys) ? body.keys : [];
  if (!keys.length || keys.length > 20000 || !keys.every((k) => typeof k === 'string' && KEY.test(k) && k.startsWith(`${cat}:`))) throw new Error('keys: items of this category');
  if (body.source === 'default') { for (const k of keys) delete s.unitPrice.items[k]; return s; }
  if (!SOURCES.includes(body.source)) throw new Error('source: nucleus, purchase, manual or default');
  let value = null;
  if (body.source === 'manual') { value = Number(body.value); if (!Number.isFinite(value) || value < 0 || value > 1e7) throw new Error('value: rupees, 0 or more'); }
  for (const k of keys) s.unitPrice.items[k] = { source: body.source, ...(value != null ? { value } : {}), at };
  return s;
}

// a quote line's quantity is in its own unit: boards and laminates in sq ft, edge bands in metres, hardware in the unit
// Nucleus gives it (pieces, sets, or a length or area), as recorded (UOM, src/simulate.mjs)
const TYPE_UNIT = { 'Core Material': 'sq ft', 'Family & Variant': 'sq ft', Edgeband: 'm' };
/** the quotes extract with each item's quantity and unit, and each line type's total quantity a unit, per brand */
export function withQuantities(q, depth) {
  q.typeQty = { HL: {}, DC: {} };
  for (const i of q.items ?? []) {
    const x = depth?.rows?.[i.br]?.id?.[`${i.type}|${i.nid}`]; if (!x || x[1] == null) continue;
    i.q = x[1]; i.u = TYPE_UNIT[i.type] ?? UOM[x[2]] ?? x[2] ?? 'pieces';
    const t = ((q.typeQty[i.br] ??= {})[i.type] ??= {}); t[i.u] = (t[i.u] ?? 0) + i.q;
  }
  return q;
}

// a simulation's settings from the page's query: lines and guards in percent, the palette's categories, the recent
// launch date; anything left out is the recommendation's own (src/simulate.mjs DEFAULTS)
export const SIM_CATS = ['boards', 'prelam', 'laminates', 'fronts', 'edgebands', 'hardware', 'handles', 'glass'];
export function simOptions(q) {
  const o = { ...SIM_DEFAULTS }, num = (k, lo, hi, f) => { if (!q.has(k)) return; const v = Number(q.get(k)); if (!Number.isFinite(v) || v < lo || v > hi) throw new Error(`${k}: ${lo} to ${hi}`); f(v); };
  num('ml', 50, 100, (v) => { o.moduleLine = v / 100; }); num('xl', 50, 100, (v) => { o.materialLine = v / 100; }); num('ql', 0, 100, (v) => { o.quantityLine = v / 100; });
  num('mb', 0, 20, (v) => { o.moduleBreadth = v / 100; }); num('xb', 0, 20, (v) => { o.breadth = v / 100; });
  num('al', 50, 100, (v) => { o.aLine = v / 100; }); num('af', 50, 100, (v) => { o.aFloor = v / 100; }); num('bl', 50, 100, (v) => { o.bLine = v / 100; });
  if (o.aFloor > o.aLine) o.aFloor = o.aLine; if (o.bLine < o.aLine) o.bLine = o.aLine;
  // each brand's wider range (the kinds where it offers every stocked A) and whether its own B is in its default range
  for (const [k, f] of [['hw', 'wideHL'], ['dw', 'wideDC']]) if (q.has(k)) { const v = q.get(k).split(',').filter(Boolean); if (!v.every((x) => ETHOS_KINDS.includes(x))) throw new Error(`${k}: some of ${ETHOS_KINDS.join(', ')}`); o[f] = v; }
  for (const [k, f] of [['hb', 'ownBHL'], ['db', 'ownBDC']]) if (q.has(k)) o[f] = q.get(k) === '1';
  if (q.has('pal')) { const p = q.get('pal').split(',').filter(Boolean); if (!p.every((c) => SIM_CATS.includes(c))) throw new Error(`pal: some of ${SIM_CATS.join(', ')}`); o.palette = p; }
  if (q.has('cab')) o.cabinetsOnly = q.get('cab') !== '0';
  if (q.has('disc')) o.withDiscontinued = q.get('disc') === '1';
  if (q.has('new')) { const d = q.get('new'); if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < '2024-01-01' || d > '2026-11-28') throw new Error('new: a date, 2024-01-01 to 2026-11-28'); o.newSince = d; }
  return o;
}
/** the module kit's lines from the page's query, in percent; anything left out is the platform's own (src/kit.mjs) */
export function kitOptions(q) {
  const o = { ...KIT_DEFAULTS }, num = (k, lo, hi, f) => { if (!q.has(k)) return; const v = Number(q.get(k)); if (!Number.isFinite(v) || v < lo || v > hi) throw new Error(`${k}: ${lo} to ${hi}`); f(v); };
  if (q.has('basis')) { if (!BASES.includes(q.get('basis'))) throw new Error(`basis: ${BASES.join(', ')}`); o.basis = q.get('basis'); }
  num('sl', 50, 100, (v) => { o.structureLine = v / 100; }); num('il', 50, 100, (v) => { o.innerLine = v / 100; }); num('fl', 50, 100, (v) => { o.facadeLine = v / 100; });
  num('b', 0, 20, (v) => { o.breadth = v / 100; }); num('ps', 10, 100, (v) => { o.presetShare = v / 100; }); num('pm', 0, 50, (v) => { o.presetMax = Math.round(v); }); // 0: no cap
  return o;
}

/** what the page shows of a simulation: totals, the tables, and the longest lists cut to their first rows */
export function simView(r, LIM = 400) {
  const st = Object.values(r.modules.stat), mats = Object.fromEntries(['HL', 'DC'].map((b) => [b, Object.values(r.material[b]).reduce((a, x) => ({ used: a.used + x.used, cut: a.cut + x.cut, cost: a.cost + x.cutCost, palette: a.palette + x.palette }), { used: 0, cut: 0, cost: 0, palette: 0 })]));
  const totals = { cabinets: st.reduce((a, x) => a + x.cut, 0), cabinetCost: Math.round(st.reduce((a, x) => a + x.cutCost, 0)), ranked: st.reduce((a, x) => a + x.ranked, 0), keptByBreadth: st.reduce((a, x) => a + x.keptByBreadth, 0), homesTouched: r.modules.homesTouched, alternates: r.modules.alternates, freed: r.freed.items.length, materials: mats, record: r.alreadyDiscontinued.record };
  const cut = (xs) => ({ n: xs.length, rows: xs.slice(0, LIM) });
  return { settings: r.settings, cube: r.cube, homes: r.homes, totals, modules: { stat: r.modules.stat, cut: cut(r.modules.cut) }, material: r.material, materialCut: cut(r.materialCut), palette: cut(r.palette), freed: cut(r.freed.items), alreadyDiscontinued: { note: r.alreadyDiscontinued.note, record: r.alreadyDiscontinued.record, modules: cut(r.alreadyDiscontinued.modules), materials: cut(r.alreadyDiscontinued.materials) } };
}

/** a loop's review, as the person gave it on the page */
export function applyReview(cur, body) {
  const loop = String(body?.loop ?? ''), pass = String(body?.pass ?? ''), verdict = String(body?.verdict ?? ''), note = String(body?.note ?? '').slice(0, 4000);
  if (!/^\d+\.\d+$/.test(loop)) throw new Error('loop: like 1.1');
  if (!['list', 'describe', 'picture', 'match', 'build'].includes(pass)) throw new Error('pass: list, describe, picture, match or build');
  if (!VERDICTS.includes(verdict)) throw new Error('verdict: accepted or sent back');
  if (verdict === 'sent back' && !note.trim()) throw new Error('note: say what to fix');
  const reviews = Array.isArray(cur?.reviews) ? cur.reviews : [];
  return { reviews: [...reviews, { loop, pass, verdict, note, by: 'the reviewer, on this Mac', at: new Date().toISOString() }] };
}

// the working catalogue (src/abc.mjs, npm run abc): its rows and pre-work, read again when the file changes; the page's
// changes, each person's and dated, in abc-choices.json beside the other choices
const ABC = { mt: 0, d: null, keys: null };
function abcData() {
  const f = path.join(DATA, 'abc.json'); if (!fs.existsSync(f)) return null;
  const mt = fs.statSync(f).mtimeMs; if (mt !== ABC.mt) { ABC.d = readJson(f, null); ABC.keys = new Set((ABC.d?.cats ?? []).flatMap((c) => c.rows.map((r) => r.k))); ABC.mt = mt; }
  return ABC.d;
}
const ABC_CHOICES = () => path.join(STATE, 'abc-choices.json');
// the laminate rule's lines, variables on the page (PD, 2 Dec 2026: "make the line a variable"): a tab's pre-work is
// worked out again at the lines saved for it (settings.json, abcLines), or at the lines a person is trying
const ABC_SAVED = () => readJson(path.join(STATE, 'settings.json'), {}).abcLines ?? {};
function abcCat(c, lines, saved) {
  if (!c.prep) return c;
  const { prep, ...rest } = c, out = { ...rest, saved: saved ?? null };
  if (!lines) return out;
  const t = tierPrep(prep, lines), at = new Map(prep.items.map((x, n) => [x.k, t.tiers[n]]));
  return { ...out, rows: c.rows.map((r) => { const x = at.get(r.k); return x ? { ...r, p: x.p, w: x.w, sh: x.sh } : r; }), summary: t.summary, rule: { ...c.rule, lines } };
}
const ABCV = { key: '', d: null };
function abcView() {
  const d = abcData(); if (!d) return null;
  const sf = path.join(STATE, 'settings.json'), key = `${ABC.mt}|${fs.existsSync(sf) ? fs.statSync(sf).mtimeMs : 0}`;
  if (ABCV.key !== key) { const sv = ABC_SAVED(); ABCV.d = { ...d, cats: d.cats.map((c) => abcCat(c, sv[c.id]?.lines ?? null, sv[c.id] ?? null)) }; ABCV.key = key; }
  return ABCV.d;
}
/** try, save or take back one tab's lines: { cat, lines, save?, reset?, as } */
function abcLines(b) {
  const d = abcData(), c = d?.cats.find((x) => x.id === b.cat && x.prep); if (!c) throw new Error('cat: a tab with lines (decorative laminates or fronts)');
  const sf = path.join(STATE, 'settings.json'), st = readJson(sf, {}); st.abcLines ??= {};
  let lines;
  if (b.reset) { who(b.as); delete st.abcLines[c.id]; writeJson(sf, st); lines = LAM_RULE.lines; }
  else { lines = checkLamLines(b.lines); if (b.save) { st.abcLines[c.id] = { lines, by: who(b.as), at: new Date().toISOString() }; writeJson(sf, st); } }
  const v = abcCat(c, lines, st.abcLines[c.id] ?? null);
  return { cat: c.id, lines, saved: v.saved, rows: v.rows.filter((r) => r.sh).map((r) => [r.k, r.p, r.w, r.sh]), summary: v.summary };
}

function body(req, limit = 1e6) {
  return new Promise((ok, no) => { let n = 0; const parts = []; req.on('data', (c) => { n += c.length; if (n > limit) { no(new Error('too large')); req.destroy(); } else parts.push(c); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts).toString('utf8') || '{}')); } catch { no(new Error('not JSON')); } }); });
}
// a write comes only from this page: same origin (or none, from a script on this Mac), and JSON
const local = (req) => { const o = req.headers.origin; return (!o || /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(o)) && String(req.headers['content-type'] ?? '').startsWith('application/json'); };

export async function handle(req, res) {
  const p = new URL(req.url ?? '/', 'http://x').pathname;
  // SpaceCraft v3's own page for the room check (src/sckitchen.mjs): its files from its folder, the check's kitchens as its homes,
  // every write it tries taken and dropped
  if (scServe(req, res, p, scHomeOf)) return;
  if (req.method === 'POST') {
    if (!local(req)) return json(res, 403, { error: 'writes come only from this page, as JSON' });
    try {
      const b = await body(req);
      // the scenario simulator (src/simapi.mjs): drafts, scenarios, each person's own
      const sp = simPost(p, b); if (sp) return json(res, sp[0], sp[1]);
      // Ask Atom (src/agent.mjs): a question answered with the platform's own record; the agent's budget
      if (p === '/api/agent/ask') { try { return json(res, 200, await Agent.ask(b.messages, b.as)); } catch (e) { return json(res, e.status ?? 400, { error: e.message }); } }
      if (p === '/api/agent/budget') return json(res, 200, Agent.setBudget(b.capUsd, b.as));
      if (p === '/api/settings') { const s = applySettings(readJson(path.join(STATE, 'settings.json'), {}), b); writeJson(path.join(STATE, 'settings.json'), s); return json(res, 200, s); }
      if (p === '/api/loops') { const l = applyReview(readJson(path.join(STATE, 'loops.json'), { reviews: [] }), b); writeJson(path.join(STATE, 'loops.json'), l); return json(res, 200, l); }
      if (p === '/api/abc/lines') { if (!abcData()) return json(res, 404, { error: 'no working catalogue yet: npm run abc' }); return json(res, 200, abcLines(b)); }
      if (p === '/api/abc') { if (!abcData()) return json(res, 404, { error: 'no working catalogue yet: npm run abc' }); const c = applyChoice(readJson(ABC_CHOICES(), {}), b, ABC.keys); writeJson(ABC_CHOICES(), c); return json(res, 200, { row: c.rows[b.key] ?? null, log: c.log.slice(-30) }); }
      return json(res, 404, { error: 'not found' });
    } catch (e) { return json(res, 400, { error: e.message }); }
  }
  if (req.method !== 'GET') return json(res, 405, { error: 'read only' });
  { const sg = simGet(p, new URL(req.url, 'http://x').searchParams); if (sg) return json(res, sg[0], sg[1]); }
  if (p === '/api/abc') { const d = abcView(); if (!d) return json(res, 404, { error: 'no working catalogue yet: npm run abc' }); const c = readJson(ABC_CHOICES(), {}); return json(res, 200, { ...d, choices: c.rows ?? {}, log: (c.log ?? []).slice(-30) }); }
  if (p === '/api/agent/status') return json(res, 200, Agent.status());
  if (p === '/api/agent/budget') { const sp = Agent.spend(); return json(res, 200, { status: Agent.status(), budget: Agent.budget(), recent: sp.recent.map(({ q, ...x }) => x) }); }
  if (p === '/' || p === '/index.html') {
    let html = fs.readFileSync(path.join(ROOT, 'web/index.html'), 'utf8');
    // the artifact's logo plate, as the import found it
    const plate = readJson(path.join(DATA, 'decisions.json'), {}).front?.plate ?? '';
    html = html.replace('<!--PLATE-->', plate);
    return send(res, 200, html, 'text/html; charset=utf-8');
  }
  // step 2: modules, a light list for the page and one module's full bill at a time (src/modules.mjs, npm run modules)
  if (p === '/api/modules' || p.startsWith('/api/module/')) {
    const set = new URL(req.url, 'http://x').searchParams.get('set') ?? 'kitchen';
    if (!SETS[set]) return json(res, 400, { error: `no set ${set}` });
    const full = modulesFull(set);
    if (!full) return json(res, 503, { error: `not built yet: npm run modules -- ${set}` });
    if (p === '/api/modules') return json(res, 200, full.light);
    const id = Number(p.slice('/api/module/'.length)), m = full.byId.get(id);
    return m ? json(res, 200, m) : json(res, 404, { error: 'no such module' });
  }
  // pricing and margins (src/pricing.mjs, npm run pricing): a set's modules, with the shared buying prices and principles
  if (p === '/api/pricing') {
    const f = path.join(DATA, 'pricing.json'); if (!fs.existsSync(f)) return json(res, 503, { error: 'not built yet: npm run pricing' });
    const set = new URL(req.url, 'http://x').searchParams.get('set') ?? 'kitchen';
    const t = fs.statSync(f).mtimeMs; if (!PRICING || PRICING.t !== t) PRICING = { t, r: JSON.parse(fs.readFileSync(f, 'utf8')) };
    const r = PRICING.r, s = r.sets[set]; if (!s) return json(res, 404, { error: `no set ${set}` });
    return json(res, 200, { made: r.made, loop: r.loop, ratios: r.ratios, discount: r.discount, rule: r.rule, checks: r.checks, principles: r.principles, items: r.items, designcafe: r.designcafe ?? null, set, ...s });
  }
  // modules drawn (PD, 28 Nov 2026: "2D and 3D visuals ... when we're talking about merge, we should show them visually"):
  // Module Analytics' construction of every module from Nucleus's formulas (front, side, top views, by its own draw.js)
  // and its parts in 3D (V2's generator), read-only from that folder; three.js from V2's own packages on this Mac
  if (p === '/api/draw') {
    const ids = (new URL(req.url, 'http://x').searchParams.get('ids') ?? '').split(',').map(Number).filter(Number.isFinite).slice(0, 400);
    const C = construction(); if (!C) return json(res, 503, { error: 'no construction from Module Analytics (npm run construct there)' });
    return json(res, 200, Object.fromEntries(ids.filter((id) => C[id]).map((id) => { const c = C[id]; return [id, { size: c.size, panels: c.panels, fronts: c.fronts, legs: c.legs, construction: c.construction }]; })));
  }
  // base units, bundled by look, with their use on R2P (src/baseunits.mjs, npm run baseunits), and each one's 3D picture
  // made ahead (scripts/base-units-3d.mjs, npm run baseunits:3d)
  if (p === '/api/base-units') {
    const f = path.join(DATA, 'base-units.json'); if (!fs.existsSync(f)) return json(res, 503, { error: 'not built yet: npm run baseunits' });
    const t = fs.statSync(f).mtimeMs; if (!BASEU || BASEU.t !== t) BASEU = { t, r: JSON.parse(fs.readFileSync(f, 'utf8')) };
    // each unit's pictures: closed, and taken apart as the fly-by does (<id>-open.png)
    const dir = path.join(DATA, 'base-units-3d'), files = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
    const pics = files.filter((x) => /^\d+\.png$/.test(x)).map((x) => Number(x.slice(0, -4))), opens = files.filter((x) => /^\d+-open\.png$/.test(x)).map((x) => Number(x.slice(0, -9)));
    const boxes = files.filter((x) => /^\d+-box\.png$/.test(x)).map((x) => Number(x.slice(0, -8)));
    return json(res, 200, { ...BASEU.r, pics, opens, boxes });
  }
  // the kitchen base units by carcass, and the rules that make today's catalogue (src/carcass.mjs, npm run carcass); the
  // rules file is the same, as a workbook (scripts/carcass-rules.py)
  if (p === '/api/base-units/carcass') { const f = path.join(DATA, 'base-units-carcass.json'); return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), 'application/json; charset=utf-8') : json(res, 503, { error: 'not built yet: npm run carcass' }); }
  // last year's budget split by room, scope of work, BHK, city and size (scripts/budget-split.mjs, npm run budget-split),
  // and what a home like a new one spends, room by room (src/allocation.mjs: city, bhk, sqft, scope, budget, any left out)
  if (p === '/api/budgets') { const f = path.join(DATA, 'budget-split.json'); return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), 'application/json; charset=utf-8') : json(res, 503, { error: 'not built yet: npm run budget-split' }); }
  if (p === '/api/budgets/allocate') {
    const f = path.join(DATA, 'allocation.json'); if (!fs.existsSync(f)) return json(res, 503, { error: 'not built yet: npm run budget-split' });
    const t = fs.statSync(f).mtimeMs; if (!ALLOC || ALLOC.t !== t) ALLOC = { t, m: JSON.parse(fs.readFileSync(f, 'utf8')) };
    const q = new URL(req.url, 'http://x').searchParams;
    return json(res, 200, { ...allocate(ALLOC.m, Object.fromEntries(['city', 'bhk', 'sqft', 'scope', 'budget'].map((k) => [k, q.get(k) ?? undefined]))), cities: ALLOC.m.cities, scopes: ALLOC.m.scopes, bhks: ALLOC.m.bhks, min: ALLOC.m.min, made: ALLOC.m.made });
  }
  if (p === '/api/budgets/model.json') {
    const f = path.join(DATA, 'export', 'room-budget-model.json'); if (!fs.existsSync(f)) return json(res, 503, { error: 'not built yet: npm run budget-split' });
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'content-disposition': 'attachment; filename="room-budget-model.json"', 'cache-control': 'no-store' });
    return res.end(fs.readFileSync(f));
  }
  if (p === '/api/base-units/rules.xlsx') {
    const f = path.join(DATA, 'export', 'kitchen-base-rules.xlsx'); if (!fs.existsSync(f)) return json(res, 503, { error: 'not built yet: npm run carcass' });
    res.writeHead(200, { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': 'attachment; filename="kitchen-base-rules.xlsx"', 'cache-control': 'no-store' });
    return res.end(fs.readFileSync(f));
  }
  const bu3 = p.match(/^\/api\/base-units\/3d\/(\d+)(-open|-detail|-box)?\.png$/);
  if (bu3) { const f = path.join(DATA, 'base-units-3d', `${bu3[1]}${bu3[2] ?? ''}.png`); return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), 'image/png') : json(res, 404, { error: 'no picture yet: npm run baseunits:3d' }); }
  const pm3 = p.match(/^\/api\/parts\/(\d+)$/);
  if (pm3) {
    const f = path.join(MA_DIR, '.data/deconstruct', `${pm3[1]}.json`); if (!fs.existsSync(f)) return json(res, 404, { error: 'no parts for this module' });
    // a base unit taken in detail (src/details.mjs, npm run details) also carries its hinges and runners, drawn where its holes are
    const d = JSON.parse(fs.readFileSync(f, 'utf8')), extra = detailOf()?.byId.get(Number(pm3[1]))?.hardware ?? [];
    return json(res, 200, { id: d.id, name: d.name, size: d.size, bounds: d.bounds, parts: [...d.parts, ...extra], drilling: d.drilling ?? null, detailed: extra.length > 0 });
  }
  if (p === '/api/base-units/detail') { const D = detailOf(); return D ? json(res, 200, D.r) : json(res, 503, { error: 'not built yet: npm run details' }); }
  // the minimum set (src/minset.mjs): its rule, run in the page, and each home's base units to run it on
  if (p === '/minset.mjs') return send(res, 200, fs.readFileSync(path.join(ROOT, 'src/minset.mjs')), 'text/javascript; charset=utf-8');
  if (p === '/api/base-units/homes') { const f = path.join(DATA, 'base-units-homes.json'); return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), 'application/json; charset=utf-8') : json(res, 503, { error: 'not built yet: npm run baseunits' }); }
  if (p === '/draw.js') { const f = path.join(MA_DIR, 'web/draw.js'); return send(res, fs.existsSync(f) ? 200 : 404, fs.existsSync(f) ? fs.readFileSync(f) : '', 'text/javascript; charset=utf-8'); }
  if (p === '/vendor/three.module.js') { const f = path.join(ROOT, '../SKU Creator V2/node_modules/three/build/three.module.js'); return send(res, fs.existsSync(f) ? 200 : 404, fs.existsSync(f) ? fs.readFileSync(f) : '', 'text/javascript; charset=utf-8'); }
  // the recommendation in one place (src/atom.mjs, npm run atom): the overview, or one area's items
  if (p === '/api/recommend' || p.startsWith('/api/recommend/')) {
    let got; try { got = recommendation(new URL(req.url, 'http://x').searchParams); } catch (e) { return json(res, 400, { error: e.message }); }
    if (!got) return json(res, 503, { error: 'not built yet: npm run atom' });
    const { r, linesInfo } = got, area = p.slice('/api/recommend/'.length);
    if (!area) {
      // PD's recorded end states, counted per area (modules are kept under one category, so by each area's keys)
      const es = readJson(path.join(STATE, 'settings.json'), {}).endState ?? {};
      const endStates = Object.fromEntries(Object.entries(r.items).map(([k, rows]) => { const cat = ['kitchen', 'wardrobes', 'other'].includes(k) ? 'modules' : k; return [k, rows.filter((x) => es[cat]?.[x.key]).length]; }));
      return json(res, 200, { made: r.made, calls: r.calls, areas: r.areas, carcass: r.carcass ?? null, line: r.line ?? null, lines: linesInfo, moves: r.moves, checks: r.checks, rulebook: r.rulebook, endStates });
    }
    return r.items[area] ? json(res, 200, { area: r.areas[area], items: r.items[area].map(({ pre, ...x }) => x), lines: linesInfo, line: r.line ?? null }) : json(res, 404, { error: `no area ${area}` });
  }
  // utilisation on R2P projects and the categories it makes (src/consumption.mjs, npm run consumption): the summary with
  // each list's A, B and C at the lines (the page's to try, else the saved ones, else the platform's), or one list's rows
  if (p === '/api/consumption' || p === '/api/consumption/rows') {
    const q = new URL(req.url, 'http://x').searchParams;
    let U; try { U = useAt(q); } catch (e) { return json(res, 400, { error: e.message }); }
    if (!U) return json(res, 503, { error: 'not built yet: npm run consumption' });
    const { L, saved, trying } = U;
    if (p === '/api/consumption') {
      const { rows, ...rest } = USE.r;
      const abc = Object.fromEntries(ABC_LISTS.map((id) => {
        const rs = rows[id], C = USE.cats[id], n = { A: 0, B: 0, C: 0 }, qn = { A: 0, B: 0, C: 0 }; let tot = 0;
        for (const r of rs) { const c = C.get(r.key)?.c ?? 'C'; n[c]++; qn[c] += r.q ?? 0; tot += r.q ?? 0; }
        return [id, { ...n, shareA: tot ? qn.A / tot : 0, shareAB: tot ? (qn.A + qn.B) / tot : 0 }];
      }));
      return json(res, 200, { ...rest, abc, lines: L, platform: USE_LINES, saved: saved ? { lines: useLinesAll(saved.values), by: saved.by, at: saved.at } : null, trying });
    }
    const cat = q.get('cat'), rs = USE.r.rows[cat], C = USE.cats[cat];
    return rs ? json(res, 200, { cat, rows: C ? rs.map((r) => ({ ...r, ...(C.get(r.key) ?? {}) })) : rs }) : json(res, 404, { error: `no category ${cat}` });
  }
  // the dashboard (src/coverage.mjs): the share of the year's projects A alone, A and B, and A, B and C serve in full, at
  // the lines a page sends, else the saved ones, else the platform's
  if (p === '/api/coverage') {
    const q = new URL(req.url, 'http://x').searchParams;
    let U; try { U = useAt(q); } catch (e) { return json(res, 400, { error: e.message }); }
    const cov = coverageNow();
    if (!U || !cov) return json(res, 503, { error: 'not built yet: npm run consumption' });
    const key = JSON.stringify(U.L);
    if (!COV || COV.cov !== cov || COV.key !== key) COV = { cov, key, r: coverage(cov, U.cats) };
    return json(res, 200, { ...COV.r, made: cov.made, rule: U.r.rule, homes: U.r.total.homes, lines: U.L, platform: USE_LINES, saved: U.saved ? { by: U.saved.by, at: U.saved.at } : null, trying: U.trying });
  }
  // last year's R2P (src/year.mjs, npm run year, from the stored quotes): the overview, the modules by space, the sizes, the
  // input materials; one module or one material in full for the shared module view. Reads .data/year.json; keeps nothing.
  if (p.startsWith('/api/year')) {
    const Y = yearNow(); if (!Y) return json(res, 503, { error: 'not built yet: npm run year (after the quote store)' });
    const q = new URL(req.url, 'http://x').searchParams;
    const codeOf = (id) => { const m = Y.byId.get(id); return m ? { id, code: m.code, name: m.name, has3d: m.has3d } : { id, code: String(id), name: '', has3d: false }; };
    // A, B and C at lines a person sets (src/lines.mjs): the lines tried (?l=<json>), else the saved ones, else the platform's
    if (p === '/api/year/lines' || p === '/api/year/lines/items') {
      const saved = readJson(path.join(STATE, 'settings.json'), {}).lines?.year ?? null;
      let lines, include;
      try { lines = q.has('l') ? checkLines(JSON.parse(q.get('l'))) : saved?.values.lines ?? platformLines(); include = q.has('inc') ? checkInclude(q.get('inc').split(',').filter(Boolean)) : saved?.values.include ?? HOMES_CHECK; } catch (e) { return json(res, 400, { error: e.message }); }
      const cov = yearCoverageNow(); if (!cov) return json(res, 503, { error: 'not built yet: npm run year' });
      const r = yearLines(Y.r, cov, lines, include), info = { saved: saved ? { by: saved.by, at: saved.at } : null, trying: q.has('l') || q.has('inc'), platform: PLATFORM, names: YEAR_LISTS };
      if (p === '/api/year/lines') return json(res, 200, { ...info, lines: r.lines, include: r.include, lists: r.lists, check: r.check, homes: Y.r.overview.homes, made: Y.r.made });
      const id = q.get('list'); if (!YEAR_LISTS.some(([x]) => x === id)) return json(res, 400, { error: 'list: one of the year lists' });
      const items = listItems(Y.r, id), C = r.cats[id], tot = items.reduce((a, x) => a + x.units, 0) || 1, { startsAt } = categoriseYear(items, r.lines[id], Y.r.overview.homes);
      return json(res, 200, { ...info, id, lines: r.lines[id], items: items.map((x) => ({ ...x, c: C.get(x.key).c, why: C.get(x.key).why, share: x.units / tot, startsAt: startsAt.get(x.key), top: x.top != null ? codeOf(x.top) : null })).sort((a, b) => 'ABC'.indexOf(a.c) - 'ABC'.indexOf(b.c) || (b.homes.HL + b.homes.DC) - (a.homes.HL + a.homes.DC)) });
    }
    if (p === '/api/year') return json(res, 200, { made: Y.r.made, rule: Y.r.rule, quotes: Y.r.quotes, facts: Y.r.facts, nucleus: Y.r.nucleus, notes: Y.r.notes, overview: Y.r.overview, spaces: Y.r.spaces.map((x) => ({ ...x, subs: x.subs.map((b) => ({ ...b, top: b.top.map(([id, n]) => ({ ...codeOf(id), n })), parts: b.parts.map(([id, n]) => ({ ...codeOf(id), n })) })) })), sizes: Y.r.sizes, catTotals: Y.r.catTotals, services: Y.r.services });
    if (p === '/api/year/modules') return json(res, 200, { notes: Y.r.notes, modules: Y.r.modules.map(({ carries, dims, ...m }) => ({ ...m, top: dims[0] ?? null })) });
    const mm = p.match(/^\/api\/year\/module\/(\d+)$/);
    if (mm) { const m = Y.byId.get(Number(mm[1])); return m ? json(res, 200, { notes: Y.r.notes, module: m }) : json(res, 404, { error: 'not on an R2P quote of the year' }); }
    if (p === '/api/year/materials') { const cat = q.get('cat'); return json(res, 200, { notes: Y.r.notes, cats: Y.r.catTotals, rows: Y.r.materials.filter((x) => !cat || x.cat === cat).map(({ mods, partMods, ...x }) => ({ ...x, top: mods[0] ? codeOf(mods[0][0]) : partMods?.[0] ? codeOf(partMods[0][0]) : null })) }); }
    if (p === '/api/year/material') { const x = Y.byKey.get(q.get('key')); return x ? json(res, 200, { notes: Y.r.notes, material: { ...x, mods: x.mods.map(([id, n]) => ({ ...codeOf(id), n })), partMods: (x.partMods ?? []).map(([id, n]) => ({ ...codeOf(id), n })) } }) : json(res, 404, { error: 'no such material' }); }
    return json(res, 404, { error: 'no such page' });
  }
  // the tools, apart from the analysis (src/tools.mjs): module pricing (src/prices.mjs, npm run prices), the comparator and
  // the swaps; categories at the saved utilisation lines (else the platform's), or the lines a page sends
  if (p.startsWith('/api/tools/')) {
    const q = new URL(req.url, 'http://x').searchParams;
    let U; try { U = useAt(q); } catch (e) { return json(res, 400, { error: e.message }); }
    if (p === '/api/tools/structures' || p.startsWith('/api/tools/structure/')) {
      const P = pricesNow(); if (!P) return json(res, 503, { error: 'not built yet: npm run prices' });
      if (p === '/api/tools/structures') return json(res, 200, { made: P.made, version: P.version, city: P.city, config: P.config, counts: P.counts, lines: U?.L ?? null, structures: structureList(P, U?.r, U?.cats) });
      const d = structureDetail(P, decodeURIComponent(p.slice('/api/tools/structure/'.length)), U?.r, U?.cats);
      return d ? json(res, 200, d) : json(res, 404, { error: 'no such structure' });
    }
    if (['/api/tools/items', '/api/tools/compare', '/api/tools/swaps'].includes(p)) {
      if (!U) return json(res, 503, { error: 'not built yet: npm run consumption' });
      const list = q.get('list') ?? 'laminates'; if (!COMPARE_LISTS.includes(list)) return json(res, 400, { error: `list: ${COMPARE_LISTS.join(', ')}` });
      const rows = [...U.r.rows[list]].sort((a, b) => (b.q ?? 0) - (a.q ?? 0) || b.projects - a.projects), C = U.cats[list], modules = list === 'combinations' ? moduleFacts() : undefined;
      if (p === '/api/tools/items') return json(res, 200, { list, lines: U.L[list] ?? null, items: rows.map((r, i) => ({ key: r.key, name: r.name, sub: r.sub ?? null, pic: r.pic ?? null, hex: r.hex ?? null, lead: r.lead ?? null, rank: i + 1, units: r.units, unit: r.unit, projects: r.projects, c: C.get(r.key)?.c ?? 'C' })) });
      if (p === '/api/tools/compare') {
        const only = ['all', 'A', 'higherA'].includes(q.get('only')) ? q.get('only') : 'all';
        const x = compare(list, rows, C, q.get('key'), { n: Math.min(Number(q.get('n')) || 12, 40), only, modules });
        return x ? json(res, 200, x) : json(res, 404, { error: 'no such element' });
      }
      const from = ['lower A', 'B', 'C', 'all'].includes(q.get('from')) ? q.get('from') : 'lower A', max = Number(q.get('max'));
      return json(res, 200, { lines: U.L[list] ?? null, ...swaps(list, rows, C, { from, max: Number.isFinite(max) && max > 0 ? Math.min(max, 60) : undefined, modules }) });
    }
    return json(res, 404, { error: 'no such tool' });
  }
  // materials on R2P projects (src/r2p.mjs, npm run r2p): the summary, one category's items, or a page of projects
  if (p === '/api/r2p' || p.startsWith('/api/r2p/')) {
    const f = path.join(DATA, 'r2p.json'); if (!fs.existsSync(f)) return json(res, 503, { error: 'not built yet: npm run r2p' });
    const t = fs.statSync(f).mtimeMs; if (!R2P || R2P.t !== t) R2P = { t, r: JSON.parse(fs.readFileSync(f, 'utf8')) };
    const r = R2P.r, sub = p.slice('/api/r2p'.length), q = new URL(req.url, 'http://x').searchParams;
    if (!sub) {
      const top = Object.fromEntries(['HL', 'DC'].map((b) => [b, r.items.filter((it) => it.by[b]?.all?.rank <= 60).sort((x, y) => x.by[b].all.rank - y.by[b].all.rank)]));
      return json(res, 200, { made: r.made, rule: r.rule, extract: r.extract, brands: r.brands, cats: r.cats, overall: r.overall, curve: r.curve, match: r.match, checks: r.checks, top, homes: r.homes ? { made: r.homes.made, dist: r.homes.dist } : null });
    }
    if (sub === '/items') { const cat = q.get('cat'); return json(res, 200, { items: r.items.filter((it) => it.cat === cat) }); }
    if (sub === '/homes') {
      if (!r.homes) return json(res, 503, { error: 'no project extract yet' });
      const br = q.get('br') === 'DC' ? 'DC' : 'HL', sort = q.get('sort') ?? 'material', find = (q.get('q') ?? '').trim().toLowerCase(), page = Math.max(0, Number(q.get('page')) || 0);
      const cov = (h) => (h.material > 0 ? 1 - (h.off + h.none) / h.material : 1);
      const key = { material: (h) => -h.material, list: (h) => -h.list, lines: (h) => -h.n, covered: (h) => cov(h), r2p: (h) => -Date.parse(h.r2p) }[sort] ?? ((h) => -h.material);
      const v = r.homes.rows.filter((h) => h.br === br && (!find || h.id.toLowerCase().includes(find))).sort((x, y) => key(x) - key(y));
      return json(res, 200, { total: v.length, page, rows: v.slice(page * 50, page * 50 + 50) });
    }
    return json(res, 404, { error: 'no such view' });
  }
  // cut simulations on this Mac (src/simulate.mjs, on the cube in .data/cube): the recommendation's lines, or any others
  // the page sets; reads only, keeps nothing (PD, 28 Nov 2026: "a simulation page with sliders ... so the catalogue
  // leaders can try cuts themselves")
  if (p === '/api/simulate') {
    if (!fs.existsSync(path.join(DATA, 'cube/meta.json'))) return json(res, 503, { error: 'no simulation cube yet: scripts/cube.sql, then node scripts/cube-save.mjs' });
    let o; try { o = simOptions(new URL(req.url, 'http://x').searchParams); } catch (e) { return json(res, 400, { error: e.message }); }
    const t = ['cube/meta.json', 'atom.json', 'inputs.json'].map((f) => (fs.existsSync(path.join(DATA, f)) ? fs.statSync(path.join(DATA, f)).mtimeMs : 0)).join('|');
    if (!SIM || SIM.t !== t) { resetCube(); SIM = { t, base: null }; }
    const t0 = Date.now(), r = simulate(o);
    SIM.base ??= simView(simulate(SIM_DEFAULTS), 0).totals;
    return json(res, 200, { ...simView(r), base: SIM.base, defaults: SIM_DEFAULTS, ms: Date.now() - t0 });
  }
  // the module kit (src/kit.mjs): structures, inner sets and facades at the page's lines, and every module's outcome;
  // reads only, keeps nothing
  if (p === '/api/kit' || p === '/api/kit/modules') {
    if (!fs.existsSync(path.join(DATA, 'cube/meta.json')) || !fs.existsSync(path.join(DATA, 'calls.json'))) return json(res, 503, { error: 'needs the simulation cube and the module calls file (npm run calls)' });
    const q = new URL(req.url, 'http://x').searchParams, set = q.get('set') ?? 'kitchen';
    if (!KIT_SETS.includes(set)) return json(res, 400, { error: `set: ${KIT_SETS.join(', ')}` });
    // at the lines in the query, else the saved ones, else the platform's
    const savedKit = readJson(path.join(STATE, 'settings.json'), {}).lines?.kit ?? null, tryingKit = ['basis', 'sl', 'il', 'fl', 'b', 'ps', 'pm'].some((k) => q.has(k));
    let o; try { o = kitOptions(tryingKit ? q : new URLSearchParams(savedKit?.values ?? {})); } catch (e) { return json(res, 400, { error: e.message }); }
    const t = ['cube/meta.json', 'calls.json', ...KIT_SETS.map((x) => `modules-${x}.json`)].map((f) => (fs.existsSync(path.join(DATA, f)) ? fs.statSync(path.join(DATA, f)).mtimeMs : 0)).join('|');
    if (!KIT || KIT.t !== t) { resetKit(); KIT = { t, base: null }; }
    if (p === '/api/kit/modules') return json(res, 200, kitModules(set));
    const t0 = Date.now(), r = kit(o);
    KIT.base ??= (() => { const b = kit(KIT_DEFAULTS); return { kit: b.kit, presets: b.presets, sets: b.sets }; })();
    const linesInfo = { used: o, platform: KIT_DEFAULTS, saved: savedKit, trying: tryingKit };
    if (q.get('summary') === '1') return json(res, 200, { settings: r.settings, kit: r.kit, presets: r.presets, sets: r.sets, lines: linesInfo });
    // each module's category at the saved lines (the recommendation's), for the call the platform preselects
    const recK = recommendation(new URLSearchParams())?.r, cats = Object.fromEntries((recK?.items?.[set] ?? []).map((x) => [x.id, x.tier?.cat ?? null]));
    return json(res, 200, { ...kitView(r, set), cats, base: KIT.base, defaults: KIT_DEFAULTS, lines: linesInfo, ms: Date.now() - t0 });
  }
  // Category A, B and C for one brand (PD, 29 Nov 2026: "separate A | B | C lists for both brands"): per kind, the bands
  // and every item the brand used, most used first, with its category, share, why and SAP; at the page's lines
  if (p === '/api/tiers') {
    const q = new URL(req.url, 'http://x').searchParams, br = q.get('brand') ?? 'HL';
    if (!['HL', 'DC'].includes(br)) return json(res, 400, { error: 'brand: HL or DC' });
    let got; try { got = recommendation(q); } catch (e) { return json(res, 400, { error: e.message }); }
    if (!got) return json(res, 503, { error: 'the recommendation is not built yet: npm run atom' });
    const { r, linesInfo } = got, es = readJson(path.join(STATE, 'settings.json'), {}).endState ?? {}, F = inForce(r, es, linesInfo.used);
    const areas = Object.entries(r.areas).map(([id, a]) => {
      const rows = (r.items[id] ?? []).filter((x) => x.tier?.by?.[br] || F.get(x)?.offer?.[br]).map((x) => { const t = x.tier.by[br] ?? {}, f = F.get(x); return { key: x.key, name: x.name, sub: x.sub ?? '', c: t.c ?? null, stock: f.cat, offer: f.offer[br], q: t.q ?? 0, u: t.u ?? x.tier.by[br === 'HL' ? 'DC' : 'HL']?.u ?? null, sh: t.sh ?? 0, why: t.why ?? (x.tier.by[br === 'HL' ? 'DC' : 'HL'] ? `in stock because ${br === 'HL' ? 'DesignCafe' : 'HomeLane'} needs it: ${x.tier.by[br === 'HL' ? 'DC' : 'HL'].c}` : x.tier.why), oq: x.tier.by[br === 'HL' ? 'DC' : 'HL']?.q ?? 0, merge: f.cat === 'merge' ? x.into : null, homes: x.homes?.[br] ?? 0, held: !!t.held, moved: !!t.t4, issue: x.tier.issue ?? null, stock2: x.tier.stock ?? null, person: f.person, picture: x.picture ?? null, hex: x.hex ?? null, id: x.id ?? null }; })
        .sort((p2, q2) => (p2.merge ? 1 : 0) - (q2.merge ? 1 : 0) || q2.q - p2.q || q2.oq - p2.oq || q2.homes - p2.homes);
      const ins = (r.items[id] ?? []).map((x) => F.get(x));
      const stock = Object.fromEntries(['A', 'B', 'C', 'merge'].map((c) => [c, ins.filter((f) => f.cat === c).length]));
      const offer = Object.fromEntries(['HL', 'DC'].map((b) => [b, { default: ins.filter((f) => f.offer[b] === 'default').length, request: ins.filter((f) => f.offer[b] === 'request').length }]));
      return { id, title: a.title, kind: a.kind, noun: a.noun, tiers: a.tiers ? { ...a.tiers[br], norm: a.tiers.norm } : null, stock, offer, rows };
    });
    return json(res, 200, { brand: br, lines: r.tierLines, linesInfo, homes: r.homesTotal?.[br] ?? null, equivApplied: r.equivApplied ?? 0, areas });
  }
  // the configurator (PD, 29 Nov 2026: "allow for a configurator where people can choose the structure, the possible and
  // relevant facades, and the inners in a single simulation ... build and see complete systems in the three.js canvas"):
  // for one room, every structure in the kit with the inner sets and facades homes put on it (each with a module that
  // carries it on this structure, to draw it from), its configurations, and the kit's other inner sets and facades used on
  // the same kind of cabinet (drawn from their own module, fitted to the box). At the saved kit lines; reads only.
  if (p === '/api/configurator') {
    const q = new URL(req.url, 'http://x').searchParams, set = q.get('set') ?? 'kitchen';
    if (!KIT_SETS.includes(set)) return json(res, 400, { error: `set: ${KIT_SETS.join(', ')}` });
    if (!fs.existsSync(path.join(DATA, 'cube/meta.json')) || !fs.existsSync(path.join(DATA, 'calls.json'))) return json(res, 503, { error: 'needs the simulation cube and the module calls file (npm run calls)' });
    const st = readJson(path.join(STATE, 'settings.json'), {});
    const kr = kit(kitOptions(new URLSearchParams(st.lines?.kit?.values ?? {}))), aLine = recommendation(new URLSearchParams())?.r?.tierLines?.aLine ?? 0.95;
    const kt = kitBrandTiers(kr, { aLine })[set];
    const part = (x) => ({ label: x.label, lead: x.lead.HL ?? x.lead.DC, c: x.c, inKit: x.inKit, pieces: x.pieces.HL + x.pieces.DC });
    const inners = Object.fromEntries(kt.inner.filter((x) => x.inKit).map((x) => [x.key, part(x)]));
    const facades = Object.fromEntries(kt.facade.filter((x) => x.inKit).map((x) => [x.key, part(x)]));
    const cabs = kr.mods.filter((x) => x.set === set && x.cab), kindOf = (m) => `${m.group ?? ''}|${m.kind ?? ''}`;
    // the kit's inner sets and facades on each kind of cabinet, most chosen first
    const byKind = {};
    for (const x of cabs) { const k = byKind[kindOf(x.m)] ??= { inner: new Map(), facade: new Map() }; for (const t of ['inner', 'facade']) if ((t === 'inner' ? inners : facades)[x.parts[t]]) k[t].set(x.parts[t], (k[t].get(x.parts[t]) ?? 0) + (x.pieces ?? 0) + 1e-6); }
    const kinds = Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, { inner: [...v.inner.entries()].sort((a, b) => b[1] - a[1]).map(([key]) => key), facade: [...v.facade.entries()].sort((a, b) => b[1] - a[1]).map(([key]) => key) }]));
    const structures = kt.structure.filter((x) => x.inKit).map((x) => {
      const mods = cabs.filter((y) => y.parts.structure === x.key), m0 = [...mods].sort((a, b) => (b.pieces ?? 0) - (a.pieces ?? 0))[0]?.m;
      // what homes put on this structure: each inner set and facade with the most chosen module that carries it here
      const on = (t) => { const g = new Map(); for (const y of mods) { const k = y.parts[t], cur = g.get(k); if (!cur || (y.pieces ?? 0) > cur.pieces) g.set(k, { key: k, mod: y.m.id, pieces: y.pieces ?? 0, total: (cur?.total ?? 0) + (y.pieces ?? 0) }); else cur.total += y.pieces ?? 0; } return [...g.values()].sort((a, b) => b.total - a.total).map((v) => ({ key: v.key, mod: v.mod, pieces: v.total, inKit: (t === 'inner' ? inners : facades)[v.key] ? true : false })); };
      const w = mods.reduce((a, y) => (y.m.size?.w ? [Math.min(a[0], y.m.size.w[0]), Math.max(a[1], y.m.size.w[1])] : a), [Infinity, -Infinity]);
      const configs = (kr.byStructure.get(x.key) ?? []).filter((f) => f.preset).sort((a, b) => b.pieces - a.pieces).map((f) => ({ inner: f.inner, facade: f.facade, code: f.lead.m.code, name: f.lead.m.name, id: f.lead.m.id, brand: f.lead.brand, pieces: f.pieces }));
      return { key: x.key, label: x.label, lead: x.lead.HL ?? x.lead.DC ?? m0?.id ?? null, c: x.c, pieces: x.pieces.HL + x.pieces.DC, kind: m0 ? kindOf(m0) : '|', group: m0?.group ?? '', name: m0?.name ?? '', code: m0?.code ?? '',
        widths: Number.isFinite(w[0]) ? w : null, innerOn: on('inner'), facadeOn: on('facade'), configs };
    });
    return json(res, 200, { set, structures, inners, facades, kinds, lines: { aLine } });
  }
  // the results at the front (PD, 29 Nov 2026: "what we expose at the front is basically the results ... what does this
  // future catalogue or catalogues of HomeLane and DesignCafe look like? ... build it like a catalogue for A B"): a brand's
  // recommended catalogue (its standard range, A, and its extended range, B), and the module system part by part
  if (p === '/api/catalogue' || p === '/api/modsys') {
    const q = new URL(req.url, 'http://x').searchParams, br = q.get('brand') ?? 'HL';
    if (!['HL', 'DC'].includes(br)) return json(res, 400, { error: 'brand: HL or DC' });
    const got = recommendation(new URLSearchParams()); if (!got) return json(res, 503, { error: 'the recommendation is not built yet: npm run atom' });
    const r = got.r, st = readJson(path.join(STATE, 'settings.json'), {}), F = inForce(r, st.endState ?? {}, got.linesInfo.used);
    let kr = null; try { if (fs.existsSync(path.join(DATA, 'cube/meta.json'))) kr = kit(kitOptions(new URLSearchParams(st.lines?.kit?.values ?? {}))); } catch { kr = null; }
    const kt = kr ? kitBrandTiers(kr, { aLine: r.tierLines.aLine }) : null;
    const ROOMS = [['kitchen', 'Kitchen'], ['wardrobes', 'Wardrobes, lofts and storage'], ['other', 'Beds, jaali and the rest']];
    if (p === '/api/modsys') {
      const sets = kr ? ROOMS.map(([id, title]) => ({ id, title, cabinets: kr.sets[id]?.cabinets ?? 0, outcome: kr.sets[id]?.outcome ?? null, piecesKept: kr.sets[id]?.piecesKept ?? null, pieces: kr.sets[id]?.pieces ?? null, types: Object.fromEntries(Object.entries(kt[id] ?? {}).map(([t, ps]) => [t, ps.map((x) => ({ key: x.key, label: x.label, inKit: x.inKit, c: x.c, sh: x.sh, pieces: x.pieces, lead: x.lead, presets: x.presets.length, top: x.presets.slice(0, 4).map((f) => f.code) }))])) })) : [];
      // one preset to take apart on the page: the most chosen wardrobe with something inside it and shutters in front
      // (most kitchen units have no inner set), else the most chosen kitchen preset
      const fl = (f) => kr.partRows[f.lead?.set]?.facade?.find((x) => x.key === f.facade)?.label ?? '';
      const fabs = kr ? [...kr.byStructure.values()].flat().filter((f) => f.preset).sort((a, b) => b.pieces - a.pieces) : [];
      const ex = fabs.find((f) => f.lead?.set === 'wardrobes' && f.inner !== '[]' && /shutter/i.test(fl(f)) && !/no shutter/i.test(fl(f))) ?? fabs.find((f) => f.lead?.set === 'kitchen') ?? null;
      return json(res, 200, { lines: r.tierLines, kit: kr?.kit ?? null, presets: kr?.presets ?? null, sets, example: ex ? { id: ex.lead.m.id, code: ex.lead.m.code, name: ex.lead.m.name } : null });
    }
    const slimPart = (x) => ({ key: x.key, label: x.label, lead: x.lead[br] ?? x.lead.HL ?? x.lead.DC, sh: x.sh[br], pieces: x.pieces[br], presets: x.presets.length, top: x.presets.slice(0, 5).map((f) => f.code) });
    const mods = kt ? ROOMS.map(([id, title]) => ({ id, title, types: Object.fromEntries(Object.entries(kt[id] ?? {}).map(([t, ps]) => [t, { A: ps.filter((x) => x.c[br] === 'A').map(slimPart), B: ps.filter((x) => x.c[br] === 'B').map(slimPart), C: ps.filter((x) => x.c[br] === 'C').length, used: ps.filter((x) => x.c[br]).length, other: ps.filter((x) => !x.c[br] && x.inKit).length }])), presets: [...kr.byStructure.values()].flat().filter((f) => f.preset && f.lead?.set === id).length, cabinets: kr.sets[id]?.cabinets ?? 0 })) : [];
    const AREAS2 = [['shades', 'Finishes'], ['prelam', 'Prelam colours'], ['handles', 'Handles'], ['boards', 'Boards'], ['hardware', 'Hardware'], ['accessories', 'Accessories'], ['glass', 'Glass and legs'], ['edgebands', 'Edge bands']];
    const areas = AREAS2.map(([id, title]) => {
      const rows = r.items[id] ?? [], A = [], B = [];
      let fromOther = 0, kitParts = 0;
      for (const x of rows) {
        const f = F.get(x), own = x.tier?.by?.[br]?.c ?? null, t = x.tier?.by?.[br] ?? {};
        if (x.knock) { if (f.offer[br]) kitParts++; continue; }
        const it = { key: x.key, name: x.name, group: String(x.sub ?? '').split(' · ')[0], sub: String(x.sub ?? '').split(' · ').slice(1).join(' · '), pic: x.picture ?? null, hex: x.hex ?? null, q: t.q ?? 0, sh: t.sh ?? 0, u: t.u ?? null, homes: x.homes?.[br] ?? 0, theirs: !own, thickness: x.thickness ?? null };
        if (f.offer[br] === 'default' && f.cat === 'A') A.push(it);
        else if (f.cat === 'B' && (f.offer[br] === 'default' || ['A', 'B'].includes(own))) B.push(it);
        else if (f.offer[br] === 'request' && !own) fromOther++;
      }
      const sort = (xs) => xs.sort((p2, q2) => q2.q - p2.q || q2.homes - p2.homes);
      return { id, title, live: r.areas[id]?.today ?? rows.length, chosen: rows.filter((x) => x.tier?.by?.[br] && !x.knock).length, A: sort(A), B: sort(B), fromOther, kitParts, wide: (r.tierLines.ethos?.[br]?.wide ?? []).includes(id) };
    });
    return json(res, 200, { brand: br, lines: r.tierLines, homes: r.homesTotal?.[br] ?? null, mods, areas, plan: r.areas.boards?.plan ?? null });
  }
  // same look, another maker (PD, 29 Nov 2026: the split, step 4): the platform's proposed pairs and a person's word on each
  if (p === '/api/equiv') {
    const got = recommendation(new URLSearchParams()); if (!got) return json(res, 503, { error: 'the recommendation is not built yet: npm run atom' });
    const eq = readJson(path.join(STATE, 'settings.json'), {}).equivalents ?? {}, E = got.r.equiv ?? { shades: [], handles: [] };
    const one = (area) => (E[area] ?? []).map((x) => ({ ...x, id: `${area}~${x.a}~${x.b}`, person: eq[`${area}~${x.a}~${x.b}`]?.value ?? null, at: eq[`${area}~${x.a}~${x.b}`]?.at ?? null }));
    return json(res, 200, { shades: one('shades'), handles: one('handles'), applied: got.r.equivApplied ?? 0 });
  }
  // final calls (PD, 28 Nov 2026: the fourth part): per material kind and per room's modules, what the leaders recorded
  // against what the platform recommends at the saved lines, and where they differ
  if (p === '/api/final') {
    // PD, 28 Nov 2026: the platform's choice preselected and a person's choice on top of it; the call in force is the
    // person's where they made one, else the platform's. Since 29 Nov 2026 the call is the category, A, B or C, or Merge
    const st = readJson(path.join(STATE, 'settings.json'), {}), es = st.endState ?? {};
    const got = recommendation(new URLSearchParams()), rec = got?.r;
    if (!rec) return json(res, 503, { error: 'the recommendation is not built yet: npm run atom' });
    const F = inForce(rec, es, got.linesInfo.used), offerOf = (rows) => Object.fromEntries(['HL', 'DC'].map((b) => [b, { default: rows.filter((x) => F.get(x)?.offer?.[b] === 'default').length, request: rows.filter((x) => F.get(x)?.offer?.[b] === 'request').length }]));
    const platOf = (r) => (r.call === 'Merge' ? 'merge' : r.tier?.cat ?? null);
    const areas = [], differ = [];
    const tally = (one, plat, v, item) => {
      const inForce = v ?? plat; one[inForce ?? 'open'] = (one[inForce ?? 'open'] ?? 0) + 1;
      if (v) { one.byPerson++; if (plat && v !== plat) { one.differ++; if (differ.length < 300) differ.push({ ...item, platform: plat, recorded: v }); } else if (!plat) one.decided++; }
    };
    const blank = (id, title, kind, items) => ({ id, title, kind, items, A: 0, B: 0, C: 0, merge: 0, open: 0, byPerson: 0, differ: 0, decided: 0 });
    for (const id of ['boards', 'prelam', 'shades', 'edgebands', 'handles', 'hardware', 'accessories', 'glass']) {
      const rows = rec.items[id] ?? [], one = blank(id, rec.areas[id]?.title ?? id, 'materials', rows.length);
      for (const r of rows) { const v = es[id]?.[r.key]; tally(one, platOf(r), v?.value ?? null, { area: id, title: one.title, key: r.key, name: r.name, brand: r.brand, at: v?.at }); }
      one.kitParts = rows.filter((r) => r.knock && ['A', 'B'].includes(es[id]?.[r.key]?.value ?? platOf(r))).length; // parts inside module construction kits, kept with their modules
      one.offer = offerOf(rows);
      areas.push(one);
    }
    // the modules, as the module kit decides them at its saved lines (the recommendation follows them), room by room
    for (const set of KIT_SETS) {
      const rows = rec.items[set] ?? [], one = blank(set, { kitchen: 'Kitchen', wardrobes: 'Wardrobes, lofts and storage', other: 'Beds, jaali and the rest' }[set], 'kit', rows.length);
      for (const r of rows) { const v = es.modules?.[r.key]; tally(one, platOf(r), v?.value ?? null, { area: set, title: one.title, key: r.key, name: r.name, brand: r.brand, at: v?.at }); }
      one.offer = offerOf(rows);
      areas.push(one);
    }
    return json(res, 200, { areas, differ, lines: st.lines ?? {} });
  }
  // our draft module calls (src/calls.mjs, npm run calls) and the year's quotes (.data/modules-use/quotes.json)
  if (p === '/api/calls' || p === '/api/quotes') {
    const f = path.join(DATA, p === '/api/calls' ? 'calls.json' : 'modules-use/quotes.json'); if (!fs.existsSync(f)) return json(res, 503, { error: p === '/api/calls' ? 'not built yet: npm run calls' : 'no quotes extract yet' });
    if (p === '/api/quotes') {
      // each item with its quantity on the R2P quotes (PD, 28 Nov 2026: "for whatever is count-based, we need to add the
      // count"), from the depth extract, which reads the same quote lines
      const dq = path.join(DATA, 'modules-use/depth.json'), t = `${fs.statSync(f).mtimeMs}|${fs.existsSync(dq) ? fs.statSync(dq).mtimeMs : 0}`;
      if (!QUOTES || QUOTES.t !== t) QUOTES = { t, body: JSON.stringify(withQuantities(JSON.parse(fs.readFileSync(f, 'utf8')), readJson(dq, null))) };
      return send(res, 200, QUOTES.body, 'application/json');
    }
    const r = JSON.parse(fs.readFileSync(f, 'utf8')), set = new URL(req.url, 'http://x').searchParams.get('set');
    if (!set) return json(res, 200, { made: r.made, rules: r.rules, checks: r.checks, sets: Object.fromEntries(Object.entries(r.sets).map(([k, v]) => [k, { scope: v.scope, summary: v.summary }])) });
    const s = r.sets[set]; return s ? json(res, 200, { made: r.made, rules: r.rules, checks: r.checks, set, ...s }) : json(res, 404, { error: `no set ${set}` });
  }
  if (p === '/app.js' || p === '/outcome.js' || p === '/rooms.js' || p === '/ask.js' || p === '/baseline.js' || p === '/modules.js' || p === '/atom.js' || p === '/view3d.js' || p === '/r2p.js' || p === '/sim.js' || p === '/kit.js' || p === '/canvas3d.js' || p === '/catalogue.js' || p === '/configurator.js' || p === '/use.js' || p === '/tools.js' || p === '/dash.js' || p === '/year.js' || p === '/moduleview.js' || p === '/studio.js' || p === '/abcdesk.js' || p === '/baseunits.js' || p === '/budgets.js') return send(res, 200, fs.readFileSync(path.join(ROOT, 'web', p.slice(1))), 'text/javascript; charset=utf-8');
  if (p === '/front.css') { const f = path.join(DATA, 'front.css'); return send(res, fs.existsSync(f) ? 200 : 404, fs.existsSync(f) ? fs.readFileSync(f) : '', 'text/css; charset=utf-8'); }
  if (p === '/api/health') return json(res, 200, { ok: true, built: fs.existsSync(path.join(DATA, 'decisions.json')), inputs: fs.existsSync(path.join(DATA, 'inputs.json')) });
  if (p === '/api/decisions' || p === '/api/inputs') {
    const f = path.join(DATA, `${p.slice(5)}.json`);
    if (!fs.existsSync(f)) return json(res, 503, { error: p === '/api/inputs' ? 'not built yet: npm run inputs' : 'not built yet: npm run import, then npm run build' });
    return send(res, 200, fs.readFileSync(f), 'application/json');
  }
  // a picture's thumbnail, by its content name only
  const pm = p.match(/^\/pictures\/([a-f0-9]{16}\.jpg)$/);
  if (pm) { const f = path.join(DATA, 'pictures', pm[1]); if (!fs.existsSync(f)) return json(res, 404, { error: 'no such picture' }); res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'max-age=3600' }); return res.end(fs.readFileSync(f)); }
  // the baseline as an AI-readable file: one record a line, or Markdown; no prices (src/export.mjs)
  if (p === '/api/export.jsonl' || p === '/api/export.md') {
    const inputs = readJson(path.join(DATA, 'inputs.json'), null); if (!inputs) return json(res, 503, { error: 'not built yet: npm run inputs' });
    const cat = new URL(req.url, 'http://x').searchParams.get('cat'); const c = ['boards', 'shades', 'edgebands', 'handles', 'hardware', 'accessories', 'glass'].includes(cat) ? cat : null;
    const settings = readJson(path.join(STATE, 'settings.json'), {});
    const md = p.endsWith('.md'), body = md ? markdown(inputs, settings, c) : records(inputs, settings, c).map((r) => JSON.stringify(r)).join('\n') + '\n';
    res.writeHead(200, { 'content-type': md ? 'text/markdown; charset=utf-8' : 'application/x-ndjson; charset=utf-8', 'content-disposition': `attachment; filename="catalogue-baseline${c ? `-${c}` : ''}.${md ? 'md' : 'jsonl'}"`, 'cache-control': 'no-store' });
    return res.end(body);
  }
  if (p === '/api/state') return json(res, 200, { settings: readJson(path.join(STATE, 'settings.json'), {}), loops: readJson(path.join(STATE, 'loops.json'), { reviews: [] }), modules: Object.fromEntries(Object.keys(SETS).map((k) => [k, fs.existsSync(path.join(DATA, `modules-${k}.json`))])), pricing: fs.existsSync(path.join(DATA, 'pricing.json')), calls: fs.existsSync(path.join(DATA, 'calls.json')), recommend: fs.existsSync(path.join(DATA, 'atom.json')) });
  return json(res, 404, { error: 'not found' });
}

/** each row's (by the row itself: a module can sit in two sets) stock category in force (a person's call, else the platform's) and what each brand offers of it */
function inForce(rec, es, lines) {
  const M = new Map(), catOf = (r) => { const cat = ['kitchen', 'wardrobes', 'other'].includes(r.area) ? 'modules' : r.area, v = es[cat]?.[r.key]?.value; return ['A', 'B', 'C', 'merge'].includes(v) ? v : r.call === 'Merge' ? 'merge' : r.tier?.cat ?? null; };
  for (const rows of Object.values(rec.items)) for (const r of rows) { const cat = ['kitchen', 'wardrobes', 'other'].includes(r.area) ? 'modules' : r.area; M.set(r, { cat: catOf(r), offer: { HL: null, DC: null }, person: es[cat]?.[r.key]?.value ?? null }); }
  computeOffers(rec.items, catOf, ethosOf(lines), (r, o) => { M.get(r).offer = o; });
  return M;
}
/** the recommendation (atom.json, read once) at the lines a page is trying (its query), else the saved ones, else the
 * platform's: the cost line applied again only when the lines change */
function recommendation(q) {
  const f = path.join(DATA, 'atom.json'); if (!fs.existsSync(f)) return null;
  const t = fs.statSync(f).mtimeMs; if (!REC || REC.t !== t) { REC = { t, r: JSON.parse(fs.readFileSync(f, 'utf8')), key: JSON.stringify([SIM_DEFAULTS, KIT_DEFAULTS, []]) }; resetCube(); resetKit(); SIM = null; KIT = null; }
  const savedLines = readJson(path.join(STATE, 'settings.json'), {}).lines ?? {};
  const trying = ['ml', 'xl', 'ql', 'mb', 'xb', 'pal', 'cab', 'new', 'al', 'af', 'bl', 'hw', 'dw', 'hb', 'db'].some((k) => q.has(k));
  const lines = simOptions(trying ? q : new URLSearchParams(savedLines.materials?.values ?? {}));
  // modules follow the module kit at its saved lines (the platform's when none are saved)
  // pairs a person confirmed as the same look become one item (src/atom.mjs applyEquivalents)
  const equiv = Object.entries(readJson(path.join(STATE, 'settings.json'), {}).equivalents ?? {}).filter(([, v]) => v.value === 'same').map(([k]) => { const [area, a, b] = k.split('~'); return { area, a, b }; });
  const kitLines = kitOptions(new URLSearchParams(savedLines.kit?.values ?? {})), key = JSON.stringify([lines, kitLines, equiv]);
  if (REC.key !== key && fs.existsSync(path.join(DATA, 'cube/meta.json'))) { relabel(REC.r, lines, loadCube(), kitLines, equiv); REC.key = key; }
  return { r: REC.r, linesInfo: { used: lines, platform: SIM_DEFAULTS, saved: savedLines.materials ?? null, trying } };
}

// the modules file is large (every piece and bill line): read once, again only when it changes
const MODS = {};
let PRICING = null, REC = null, CONS = null, R2P = null, QUOTES = null, SIM = null, KIT = null, USE = null, BASEU = null, DETAIL = null, ALLOC = null;
/** the most used base units in detail (src/details.mjs), read again when rebuilt */
function detailOf() {
  const f = path.join(DATA, 'base-units-detail.json'); if (!fs.existsSync(f)) return null;
  const t = fs.statSync(f).mtimeMs; if (!DETAIL || DETAIL.t !== t) { const r = JSON.parse(fs.readFileSync(f, 'utf8')); DETAIL = { t, r, byId: new Map(r.units.map((u) => [u.id, u])) }; }
  return DETAIL;
}
const MA_DIR = path.resolve(ROOT, '../Module Analytics Alterego');
/** Module Analytics' construction of every module, read once and again only when it changes */
function construction() {
  const f = path.join(MA_DIR, '.data/construction.json'); if (!fs.existsSync(f)) return null;
  const t = fs.statSync(f).mtimeMs; if (!CONS || CONS.t !== t) CONS = { t, m: JSON.parse(fs.readFileSync(f, 'utf8')).modules };
  return CONS.m;
}
function modulesFull(set) {
  const f = path.join(DATA, `modules-${set}.json`);
  if (!fs.existsSync(f)) return null;
  const t = fs.statSync(f).mtimeMs;
  if (!MODS[set] || MODS[set].t !== t) { const r = JSON.parse(fs.readFileSync(f, 'utf8')); MODS[set] = { t, light: lightList(r), byId: new Map(r.modules.map((m) => [m.id, m])) }; }
  return MODS[set];
}

/** utilisation and its categories at the lines a page sends, else the saved ones, else the platform's (null if not built) */
function useAt(q) {
  const f = path.join(DATA, 'consumption.json'); if (!fs.existsSync(f)) return null;
  const t = fs.statSync(f).mtimeMs; if (!USE || USE.t !== t) USE = { t, r: JSON.parse(fs.readFileSync(f, 'utf8')) };
  const saved = readJson(path.join(STATE, 'settings.json'), {}).lines?.utilisation ?? null, trying = hasLines(q);
  const L = useLinesAll(trying ? q : (saved?.values ?? {}));
  const key = JSON.stringify(L); if (USE.key !== key) { USE.cats = categoriseAll(USE.r, L); USE.key = key; }
  return { r: USE.r, cats: USE.cats, L, saved, trying };
}
let PRICES = null, FACTS = null, COVER = null, COV = null, YEAR = null, YCOV = null;
/** each home's items by list (src/year.mjs), read again when rebuilt */
function yearCoverageNow() {
  const f = path.join(DATA, 'year-coverage.json'); if (!fs.existsSync(f)) return null;
  const t = fs.statSync(f).mtimeMs; if (!YCOV || YCOV.t !== t) YCOV = { t, r: JSON.parse(fs.readFileSync(f, 'utf8')) };
  return YCOV.r;
}
/** the lists picked for the homes check: known list ids */
function checkInclude(x) { if (!Array.isArray(x) || x.some((l) => !YEAR_LISTS.some(([id]) => id === l))) throw new Error('include: list ids'); return [...new Set(x)]; }
/** last year's R2P (src/year.mjs), read again when rebuilt */
function yearNow() {
  const f = path.join(DATA, 'year.json'); if (!fs.existsSync(f)) return null;
  const t = fs.statSync(f).mtimeMs;
  if (!YEAR || YEAR.t !== t) { const r = JSON.parse(fs.readFileSync(f, 'utf8')); YEAR = { t, r, byId: new Map(r.modules.map((m) => [m.id, m])), byKey: new Map(r.materials.map((x) => [x.key, x])) }; }
  return YEAR;
}
/** each project's elements in the A, B and C lists (src/consumption.mjs writes it beside consumption.json) */
function coverageNow() {
  const f = path.join(DATA, 'coverage.json'); if (!fs.existsSync(f)) return null;
  const t = fs.statSync(f).mtimeMs; if (!COVER || COVER.t !== t) COVER = { t, r: JSON.parse(fs.readFileSync(f, 'utf8')) };
  return COVER.r;
}
const SETS_LIST = ['kitchen', 'wardrobes', 'other'];
/** every structure priced (src/prices.mjs) */
function pricesNow() {
  const f = path.join(DATA, 'prices.json'); if (!fs.existsSync(f)) return null;
  const t = fs.statSync(f).mtimeMs; if (!PRICES || PRICES.t !== t) PRICES = { t, r: JSON.parse(fs.readFileSync(f, 'utf8')) };
  return PRICES.r;
}
/** what the comparator reads of a module: its kind, box, widths, fronts, drawers and inner set, from every set */
function moduleFacts() {
  const ts = SETS_LIST.map((s) => { const f = path.join(DATA, `modules-${s}.json`); return fs.existsSync(f) ? fs.statSync(f).mtimeMs : 0; }).join('|');
  if (FACTS?.t === ts) return FACTS.m;
  const m = new Map();
  for (const s of SETS_LIST) for (const x of modulesFull(s)?.byId.values() ?? []) m.set(x.id, { kind: x.kind, group: x.group, boxDesc: x.boxDesc, size: x.size, frontSet: x.frontSet, drawers: x.drawers, innerSet: x.innerSet });
  FACTS = { t: ts, m }; return m;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  http.createServer((q, s) => { handle(q, s).catch((e) => json(s, 500, { error: e.message })); }).listen(PORT, '127.0.0.1', () => console.log(JSON.stringify({ msg: 'Catalogue Consolidation listening', at: `http://127.0.0.1:${PORT}/` })));
}

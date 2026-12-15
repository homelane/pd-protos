// Project Atom: cut simulations on this Mac, no Snowflake (PD, 28 Nov 2026: "test out different cuts of data ... run
// multiple simulations ... seamlessly without having to query Snowflake every time"). Reads the simulation cube
// (.data/cube, scripts/cube.sql: which inputs each module carries, which modules and inputs each home used), the module
// lists, the catalogue baseline and the recommendation, and runs the two steps PD set out:
//   1. cabinets: per brand and set, cabinets ranked by their material cost on R2P quotes; those past the module line are
//      cut unless enough of the set's homes chose them (fillers, end panels and shelves follow their cabinets); each cut
//      cabinet is checked for a kept alternate used by more homes (same box, the preset it folds into, same kind and
//      widths); the inputs only cut cabinets carried go with them;
//   2. materials: per brand and category, items ranked by cost; those past the material line are cut unless a guard
//      holds (breadth, a part inside a module's build, an edge band whose laminate or prelam stays, launched recently);
//      laminates and handles go to the palette instead of being cut (PD, 28 Nov 2026: "let the palette decide").
// Anything already discontinued (switched off in Nucleus) is kept apart on its own record, with nothing to decide (PD,
// 28 Nov 2026: "just mark them as discontinued and keep them separate from this list"); --with-discontinued puts them
// back in the lists, as the first Snowflake runs had them.
//   node src/simulate.mjs [--module-line 0.99] [--material-line 0.99] [--quantity-line 0] [--breadth 0.01] [--module-breadth 0.01]
//                         [--palette laminates,handles] [--all-modules] [--new-since 2026-05-28] [--name <name>]
// Writes .data/simulations/<name>.json and prints a summary. Every setting is a flag, so any variation is one command.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { keyIndex, catOf } from './r2p.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, '.data');
const read = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
const SETS = { k: 'kitchen', w: 'wardrobes', o: 'other' };
// the recommendation's lines (PD, 28 Nov 2026: "use 99% and let the palette decide laminates and handles"); the quantity
// line is off (0) unless a simulation sets it: an item past the cost line is kept if it is inside its category's
// quantity line (PD, 28 Nov 2026: low-value items used in numbers "can't be really discontinued")
export const DEFAULTS = { moduleLine: 0.99, materialLine: 0.99, quantityLine: 0, breadth: 0.01, moduleBreadth: 0.01, palette: ['laminates', 'handles'], cabinetsOnly: true, newSince: '2026-05-28', withDiscontinued: false,
  // Category A, B and C (src/atom.mjs applyTiers): A to 95% of each kind's quantity, never under 90%; B to 97% (PD, 29 Nov 2026: "tighten the B line to 97%")
  aLine: 0.95, aFloor: 0.9, bLine: 0.97,
  // what each brand offers by default (src/atom.mjs offerOf): HomeLane its own A; DesignCafe, in finishes and handles,
  // every stocked A and its own B (PD, 29 Nov 2026: "walking with the customer")
  wideHL: [], ownBHL: false, wideDC: ['shades', 'prelam', 'handles'], ownBDC: true };
// a quote line's quantity is in its own unit: boards, laminates and fronts in sq ft, edge bands in metres, the rest as
// Nucleus counts it (pieces, sets, or a length or area). Profiles and rails marked "mm" mostly read as metres or whole
// lengths (a 3 m G profile at 4.5 a home), so they are shown as recorded, never converted
export const UOM = { 'no(s)': 'pieces', 'set(s)': 'sets', set: 'sets', Set: 'sets', mm: 'mm, as recorded', sqmtr: 'sq m', Sft: 'sq ft', rft: 'running ft', 'mtr(s)': 'm' };
const CLS_UNIT = { board: 'sq ft', finish: 'sq ft', edge: 'm', handle: 'pieces' };
const CATS = ['boards', 'prelam', 'laminates', 'fronts', 'edgebands', 'hardware', 'handles', 'glass'];

let CACHE = null;
/** forget what was loaded (the server, when the cube or the recommendation is rebuilt) */
export function reset() { CACHE = null; }
/** everything a simulation reads, loaded once; the recommendation can hand over its own rows while it is being built
 * (src/atom.mjs), since a simulation reads from them only which preset each module folds into */
export function load(opt = {}) {
  if (CACHE && !opt.atom) return CACHE;
  const keys = read('cube/keys.json'), mi = read('cube/module-input.json'), hm = read('cube/home-module.json'), hi = read('cube/home-input.json');
  const inputs = read('inputs.json'), atom = opt.atom ?? read('atom.json');
  let depth = null; try { depth = read('modules-use/depth.json'); } catch { /* quantities are optional */ }
  const M = new Map(); for (const s of Object.values(SETS)) for (const y of read(`modules-${s}.json`).modules) M.set(y.id, { ...y, set: s });
  const A = new Map(); for (const s of Object.values(SETS)) for (const r of atom.items[s]) A.set(r.id, r);
  const idx = keyIndex(inputs, atom), base = new Map(); for (const [c, cat] of Object.entries(inputs.categories)) for (const it of cat.items ?? []) base.set(it.key, { ...it, cat: c });
  const K = new Map(keys.map((k) => [k.k, k]));
  // each key's quantity on the R2P quotes (scripts/depth.sql, the same quote lines)
  for (const k of keys) { const i = k.mk.indexOf(':'), x = depth?.rows?.[k.br]?.[k.mk.slice(0, i)]?.[k.mk.slice(i + 1)]; if (x && x[1] != null) { k.q = x[1]; k.u = CLS_UNIT[k.cls] ?? UOM[x[2]] ?? x[2] ?? 'pieces'; } }
  // each key to its baseline item and display category
  for (const k of keys) { const m = idx.get(k.mk) ?? null; k.item = m ? m.item : `${k.br}|${k.mk}`; k.inBase = !!m; k.live = m ? m.live : false; k.name = m?.name ?? k.mk.replace(/^[a-z]+:/, ''); k.cat = catOf({ cls: k.cls, mk: k.mk, nn: k.name }, m); k.call = m?.atom?.call ?? null; }
  // edge band -> the shade items it is matched to; prelam colour names
  const shadeOfPhys = new Map(); for (const it of inputs.categories.shades.items) for (const p of it.physical ?? []) shadeOfPhys.set(p, it);
  const edgeRows = new Map(inputs.categories.edgebands.rows.map((x) => [x.key, x])), edgeShades = new Map();
  for (const it of inputs.categories.edgebands.items) { const s = new Set(); for (const p of it.physical ?? []) for (const k of inputs.categories.edgebands.phys?.[p]?.keys ?? []) for (const sp of edgeRows.get(k)?.shades ?? []) { const si = shadeOfPhys.get(sp); if (si) s.add(si.key); } edgeShades.set(it.key, s); }
  const norm = (x) => String(x ?? '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  const preName = new Map(inputs.categories.shades.items.filter((x) => x.group === 'pre').map((x) => [x.key, norm(x.name)]));
  const D = { keys, K, mi, hm, hi, M, A, base, edgeShades, preName, norm, meta: read('cube/meta.json') };
  if (!opt.atom) CACHE = D;
  return D;
}

const STOP = new Set(['mm', 'dc', 'hl', 'with', 'for', 'and', 'the', 'of', 'set', 'kg', 'x', 'to', 'in', 'bsl', '8x4', '8x6']);
const tok = (s) => new Set(String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w && !STOP.has(w) && !/^\d+$/.test(w)));
const sim = (a, b) => { const A = tok(a), B = tok(b); let n = 0; for (const x of A) if (B.has(x)) n++; return n / Math.max(1, Math.min(A.size, B.size)); };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), dist = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

/** one simulation; every setting can be changed */
export function simulate(opts = {}, D = load()) {
  const o = { ...DEFAULTS, ...opts };
  const brOf = (y) => (y.brand === 'HL' ? 'HL' : 'DC');
  // homes per brand, per set, per module
  const setHomes = { HL: {}, DC: {} }, modHomes = new Map(), homeCount = { HL: 0, DC: 0 };
  for (const h of D.hm) { homeCount[h.br]++; const seen = new Set(); for (const x of h.mods) { const st = x[0], id = x.slice(1); const k = `${h.br}|${st}|${id}`; modHomes.set(k, (modHomes.get(k) ?? 0) + 1); if (!seen.has(st)) { seen.add(st); setHomes[h.br][st] = (setHomes[h.br][st] ?? 0) + 1; } } }
  // step 1: cabinets
  const rows = D.mi.map((r) => ({ ...r, key: `${r.br}|${r.st}|${r.m ?? ''}`, c: r.pairs.reduce((a, p) => a + p[1], 0), h: modHomes.get(`${r.br}|${r.st}|${r.m ?? ''}`) ?? 0, y: r.m != null ? D.M.get(r.m) : null }));
  const cut = new Set(), stat = {}, discontinued = { modules: [], materials: [] };
  // where each live module (per set it was quoted in: a few are quoted in two) and each material (per brand) stands
  // against the lines, for the recommendation
  const status = { modules: {}, materials: {} };
  for (const b of ['HL', 'DC']) for (const st of Object.keys(SETS)) {
    const v = rows.filter((r) => r.br === b && r.st === st), known = v.filter((r) => r.y);
    const gone = o.withDiscontinued ? [] : known.filter((r) => !r.y.live), liveOnes = known.filter((r) => !gone.includes(r));
    gone.forEach((r) => discontinued.modules.push({ br: b, set: SETS[st], id: r.y.id, code: r.y.code, name: r.y.name, cabinet: !!r.y.carcass, homes: r.h, cost: Math.round(r.c) }));
    const pool = liveOnes.filter((r) => !o.cabinetsOnly || r.y.carcass), tot = pool.reduce((a, r) => a + r.c, 0); let run = 0; const below = [], at = new Map();
    for (const r of [...pool].sort((p, q) => q.c - p.c)) { if (run >= o.moduleLine * tot - 1e-6) below.push(r); at.set(r, tot ? run / tot : 0); run += r.c; }
    const sh = setHomes[b][st] ?? 1, guarded = below.filter((r) => r.h / sh >= o.moduleBreadth), cutHere = below.filter((r) => r.h / sh < o.moduleBreadth);
    cutHere.forEach((r) => cut.add(r.key));
    for (const r of liveOnes) status.modules[`${SETS[st]}|${r.m}`] = { s: !pool.includes(r) ? 'follows' : cutHere.includes(r) ? 'cut' : guarded.includes(r) ? 'breadth' : 'line', c: Math.round(r.c), h: r.h, hs: r.h / sh, ...(at.has(r) ? { cs: tot ? r.c / tot : 0, at: at.get(r) } : {}) };
    stat[`${b} ${SETS[st]}`] = { onQuotes: v.length, notInLists: v.length - known.length, alreadyDiscontinued: gone.length, panels: liveOnes.length - pool.length, ranked: pool.length, below: below.length, keptByBreadth: guarded.length, cut: cutHere.length, cutCost: cutHere.reduce((a, r) => a + r.c, 0), homes: sh };
  }
  const touched = {}; for (const h of D.hm) for (const x of h.mods) if (cut.has(`${h.br}|${x[0]}|${x.slice(1)}`)) { const t = `${h.br} ${SETS[x[0]] ?? x[0]}`; touched[t] = (touched[t] ?? new Set()).add(h.id); }
  for (const [t, s] of Object.entries(touched)) if (stat[t]) stat[t].homesTouched = s.size;
  const homesTouched = { HL: 0, DC: 0 }; { const u = { HL: new Set(), DC: new Set() }; for (const [t, s] of Object.entries(touched)) for (const id of s) u[t.slice(0, 2)].add(id); for (const b of ['HL', 'DC']) homesTouched[b] = u[b].size; }
  // alternates for each cut cabinet
  const keptH = new Map(); for (const r of rows) if (r.y && !cut.has(r.key)) keptH.set(r.m, (keptH.get(r.m) ?? 0) + r.h);
  const live = [...D.M.values()].filter((y) => y.live), ov = (a, c) => a && c && a[0] <= c[1] && c[0] <= a[1];
  const cutModules = [], altCount = { sameBox: 0, preset: 0, sameKind: 0, none: 0 };
  for (const r of rows.filter((x) => cut.has(x.key))) {
    const y = r.y, cands = live.filter((z) => z.id !== y.id && brOf(z) === brOf(y) && (keptH.get(z.id) ?? 0) > r.h);
    const box = cands.filter((z) => z.sig && z.sig === y.sig).sort((p, q) => keptH.get(q.id) - keptH.get(p.id))[0];
    const into = (D.A.get(y.id)?.intoIds ?? []).map((x) => D.M.get(x.id)).filter((z) => z && (keptH.get(z.id) ?? 0) > r.h)[0];
    const kind = cands.filter((z) => z.group === y.group && z.kind === y.kind && z.carcass && ov(z.size?.w, y.size?.w)).sort((p, q) => keptH.get(q.id) - keptH.get(p.id))[0];
    const alt = box ? { how: 'same box', id: box.id, code: box.code, homes: keptH.get(box.id) } : into ? { how: 'its configuration', id: into.id, code: into.code, homes: keptH.get(into.id) } : kind ? { how: 'same kind and widths', id: kind.id, code: kind.code, homes: keptH.get(kind.id) } : null;
    altCount[alt ? { 'same box': 'sameBox', 'its configuration': 'preset', 'same kind and widths': 'sameKind' }[alt.how] : 'none']++;
    const a = D.A.get(y.id);
    cutModules.push({ br: r.br, set: SETS[r.st], id: y.id, code: y.code, name: y.name, homes: r.h, share: r.h / (setHomes[r.br][r.st] ?? 1), cost: Math.round(r.c), call: a?.before?.call ?? a?.call ?? null, alt });
  }
  // inputs only cut cabinets carried go with them (per brand, by key)
  const liveRow = (r) => o.withDiscontinued || !r.y || r.y.live;
  const carriers = new Map(); for (const r of rows) for (const [k] of r.pairs) { const c = carriers.get(k) ?? { live: 0, kept: 0 }; if (liveRow(r)) { c.live++; if (!cut.has(r.key)) c.kept++; } carriers.set(k, c); }
  const freedKeys = new Set([...carriers].filter(([, c]) => c.live > 0 && c.kept === 0).map(([k]) => k)); // freed by this cut
  const orphanKeys = new Set([...carriers].filter(([, c]) => c.live === 0).map(([k]) => k)); // only on modules already discontinued
  // step 2: materials, per brand and category, by baseline item
  const items = new Map();
  for (const r of rows) for (const [k, c] of r.pairs) { const key = D.K.get(k); if (!key || key.cat === 'services') continue; const id = `${key.br}|${key.item}`; const it = items.get(id) ?? { id, br: key.br, item: key.item, name: key.name, cat: key.cat, live: key.live, inBase: key.inBase, call: key.call, cost: 0, keys: new Set(), homes: 0, qs: {} }; it.cost += c; if (!it.keys.has(k) && key.q != null) it.qs[key.u] = (it.qs[key.u] ?? 0) + key.q; it.keys.add(k); items.set(id, it); }
  // an item's quantity in its main unit
  for (const it of items.values()) { const [u, q] = Object.entries(it.qs).sort((a, b) => b[1] - a[1])[0] ?? [null, null]; it.u = u; it.q = q; }
  const keyItem = new Map(); for (const it of items.values()) for (const k of it.keys) keyItem.set(k, it);
  const itemHomes = new Map(); for (const h of D.hi) { const seen = new Set(); for (const k of h.keys) { const it = keyItem.get(k); if (it && !seen.has(it.id)) { seen.add(it.id); it.homes++; } } }
  for (const it of items.values()) { it.freed = [...it.keys].every((k) => freedKeys.has(k) || orphanKeys.has(k)) && [...it.keys].some((k) => freedKeys.has(k)); it.gone = !o.withDiscontinued && it.inBase && !it.live; }
  const mst = (it, s, x = {}) => { status.materials[it.id] = { s, c: Math.round(it.cost), h: it.homes, hs: it.homes / homeCount[it.br], cat: it.cat, ...x }; };
  for (const it of items.values()) if (it.gone && it.cost > 0) { discontinued.materials.push({ br: it.br, cat: it.cat, item: it.item, name: it.name, homes: it.homes, cost: Math.round(it.cost) }); mst(it, 'gone'); }
  for (const it of items.values()) if (it.freed && !it.gone) mst(it, 'freed');
  const material = {}, cutItems = [], palettePool = [];
  for (const b of ['HL', 'DC']) {
    const kept = new Set(), keptPrelam = new Set(); material[b] = {};
    for (const c of CATS) {
      const v = [...items.values()].filter((it) => it.br === b && it.cat === c && it.cost > 0 && !it.freed && !it.gone).sort((p, q) => q.cost - p.cost);
      const tot = v.reduce((a, it) => a + it.cost, 0); let run = 0; const row = { used: v.length, cost: tot, line: 0, quantity: 0, breadth: 0, build: 0, edge: 0, isNew: 0, palette: 0, cut: 0, cutCost: 0, notInBaseline: 0, alt: { like: 0, loose: 0, none: 0, alreadyOff: 0 } };
      // the category's quantity line, in its main unit: the items carrying that share of the quantity, most first
      const units = {}; for (const it of v) if (it.u) units[it.u] = (units[it.u] ?? 0) + 1;
      const unit = Object.entries(units).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null, qv = v.filter((it) => it.u === unit && it.q > 0).sort((p, q) => q.q - p.q), qtot = qv.reduce((a, it) => a + it.q, 0), inQty = new Set();
      row.unit = unit; row.qty = qtot;
      if (o.quantityLine > 0) { let qr = 0; for (const it of qv) { if (qr < o.quantityLine * qtot - 1e-6) inQty.add(it.id); qr += it.q; } }
      const cutHere = [];
      for (const it of v) {
        const B = D.base.get(it.item), inLine = run < o.materialLine * tot - 1e-6, at = tot ? run / tot : 0; run += it.cost;
        let why = inLine ? 'line' : inQty.has(it.id) ? 'quantity' : it.homes / homeCount[b] >= o.breadth ? 'breadth' : c === 'hardware' && B?.inModules?.length ? 'build'
          : c === 'edgebands' && [...(D.edgeShades.get(it.item) ?? [])].some((s) => kept.has(`${b}|${s}`) || (D.preName.has(s) && keptPrelam.has(D.preName.get(s)))) ? 'edge'
          : (B?.created ?? '') > o.newSince ? 'isNew' : o.palette.includes(c) ? 'palette' : null;
        mst(it, why ?? 'cut', { cs: tot ? it.cost / tot : 0, at, q: it.q, u: it.u });
        if (why === 'palette') { row.palette++; palettePool.push({ br: b, cat: c, item: it.item, name: it.name, homes: it.homes, share: it.homes / homeCount[b], cost: Math.round(it.cost), q: it.q, u: it.u }); }
        if (why) { if (why !== 'palette') row[why]++; kept.add(it.id); if (c === 'prelam') for (const side of String(B?.colour ?? '').split('+')) keptPrelam.add(D.norm(side)); } else cutHere.push(it);
      }
      const keptHere = v.filter((z) => kept.has(z.id));
      for (const it of cutHere) {
        const B = D.base.get(it.item); row.cut++; row.cutCost += it.cost;
        const one = { br: b, cat: c, item: it.item, name: it.name, homes: it.homes, share: it.homes / homeCount[b], cost: Math.round(it.cost), q: it.q, u: it.u, qShare: it.u === unit && qtot ? it.q / qtot : null };
        if (!it.inBase) { row.notInBaseline++; cutItems.push({ ...one, alt: null, notInBaseline: true }); continue; }
        if (!it.live) { row.alt.alreadyOff++; cutItems.push({ ...one, alt: null, off: true }); continue; }
        let best = null;
        for (const z of keptHere) { if (z.homes <= it.homes) continue; const Z = D.base.get(z.item); if (B?.group && Z?.group !== B.group) continue;
          const s = ['prelam', 'fronts'].includes(c) && B?.colour?.hex && Z?.colour?.hex ? 1 - dist(B.colour.hex, Z.colour.hex) / 120 : sim(B?.name ?? it.name, Z?.name ?? z.name);
          if (!best || s > best.s || (s === best.s && z.homes > best.homes)) best = { s, name: z.name, homes: z.homes }; }
        row.alt[best ? (best.s >= 0.5 ? 'like' : 'loose') : 'none']++;
        cutItems.push({ ...one, alt: best ? { name: best.name, homes: best.homes, close: best.s >= 0.5 } : null });
      }
      material[b][c] = row;
    }
  }
  const freedItems = [...items.values()].filter((it) => it.freed && !it.gone).map((it) => ({ br: it.br, cat: it.cat, item: it.item, name: it.name, homes: it.homes, cost: Math.round(it.cost) }));
  const record = {};
  for (const b of ['HL', 'DC']) {
    const ms = discontinued.modules.filter((x) => x.br === b), xs = discontinued.materials.filter((x) => x.br === b);
    record[b] = { modules: ms.length, cabinets: ms.filter((x) => x.cabinet).length, moduleCost: ms.reduce((a, x) => a + x.cost, 0), materials: xs.length, materialCost: xs.reduce((a, x) => a + x.cost, 0),
      byCategory: Object.fromEntries(CATS.map((c) => [c, xs.filter((x) => x.cat === c).length]).filter(([, n]) => n)) };
  }
  return { made: new Date().toISOString(), settings: o, cube: D.meta, homes: homeCount, status, modules: { stat, homesTouched, alternates: altCount, cut: cutModules.sort((p, q) => q.homes - p.homes) }, freed: { keys: freedKeys.size, items: freedItems.sort((p, q) => q.homes - p.homes) }, alreadyDiscontinued: { note: 'switched off in Nucleus already: kept apart, nothing to decide', record, modules: discontinued.modules.sort((p, q) => q.homes - p.homes), materials: discontinued.materials.sort((p, q) => q.homes - p.homes) }, material, materialCut: cutItems.sort((p, q) => q.homes - p.homes), palette: palettePool.sort((p, q) => q.homes - p.homes) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), arg = (k) => { const i = a.indexOf(`--${k}`); return i < 0 ? null : a[i + 1]; };
  const opts = {};
  if (arg('module-line')) opts.moduleLine = Number(arg('module-line'));
  if (arg('material-line')) opts.materialLine = Number(arg('material-line'));
  if (arg('quantity-line')) opts.quantityLine = Number(arg('quantity-line'));
  if (arg('breadth')) opts.breadth = Number(arg('breadth'));
  if (arg('module-breadth')) opts.moduleBreadth = Number(arg('module-breadth'));
  if (arg('palette') != null) opts.palette = arg('palette').split(',').filter(Boolean);
  if (arg('new-since')) opts.newSince = arg('new-since');
  if (a.includes('--all-modules')) opts.cabinetsOnly = false;
  if (a.includes('--with-discontinued')) opts.withDiscontinued = true;
  const t0 = Date.now(), r = simulate(opts), name = arg('name') ?? `m${Math.round(r.settings.moduleLine * 100)}-x${Math.round(r.settings.materialLine * 100)}${r.settings.palette.length ? '-palette' : ''}`;
  fs.mkdirSync(path.join(DATA, 'simulations'), { recursive: true });
  fs.writeFileSync(path.join(DATA, 'simulations', `${name}.json`), JSON.stringify(r));
  const L = (x) => (x >= 1e7 ? `₹${(x / 1e7).toFixed(2)} Cr` : `₹${(x / 1e5).toFixed(1)} L`);
  console.log(`simulation ${name}: module line ${r.settings.moduleLine}, material line ${r.settings.materialLine}, breadth ${r.settings.breadth}, palette ${r.settings.palette.join('+') || 'none'}, ${r.settings.cabinetsOnly ? 'cabinets only' : 'all modules'} (${Date.now() - t0} ms)`);
  for (const [k, s] of Object.entries(r.modules.stat)) console.log(`  ${k.padEnd(14)} ranked ${s.ranked}, cut ${s.cut} (${L(s.cutCost)}), kept by breadth ${s.keptByBreadth}, homes touched ${s.homesTouched ?? 0} of ${s.homes}`);
  console.log(`  cut cabinets' alternates: ${JSON.stringify(r.modules.alternates)}; inputs freed with them: ${r.freed.keys} keys, ${r.freed.items.length} items`);
  for (const b of ['HL', 'DC']) { const d = r.alreadyDiscontinued.record[b]; if (!r.settings.withDiscontinued) console.log(`  ${b} already discontinued (kept apart): ${d.modules} modules (${d.cabinets} cabinets, ${L(d.moduleCost)}), ${d.materials} materials (${L(d.materialCost)}) ${JSON.stringify(d.byCategory)}`); }
  for (const b of ['HL', 'DC']) { const m = r.material[b], t = Object.values(m).reduce((a, x) => ({ used: a.used + x.used, cut: a.cut + x.cut, cost: a.cost + x.cutCost, pal: a.pal + x.palette }), { used: 0, cut: 0, cost: 0, pal: 0 });
    console.log(`  ${b} materials: used ${t.used}, cut ${t.cut} (${L(t.cost)}), to the palette ${t.pal} | ${Object.entries(m).map(([c, x]) => `${c} ${x.used}->${x.used - x.cut}${x.palette ? ` (${x.palette} palette)` : ''}`).join(', ')}`); }
}

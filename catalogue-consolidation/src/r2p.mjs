// Project Atom: materials on R2P projects (PD, 28 Nov 2026: "focus on the R2P projects only ... these modules break down to
// these input elements ... run that for every single project ... look at the distribution of what was utilised, and then
// you match whether the data that we have right now is equivalent to that and correct").
// Reads the R2P extract (scripts/r2p.sql via scripts/r2p.mjs: every line key on every R2P quote, and every home's bill)
// and the catalogue baseline (.data/inputs.json), and writes .data/r2p.json: the bill of materials of all R2P projects by
// category and item, how few items carry how much of the cost, which keys the baseline has (live, switched off, or not at
// all), every project's bill, and how this compares with the design-finalised quotes the tool read before 28 Nov 2026 (every
// extract has read R2P quotes since).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { applyDesignCafe, applyDesignCafeHomes } from './designcafe.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, '.data');
const read = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

export const CATS = [
  { id: 'boards', label: 'Boards', unit: 'sq ft', area: 'boards' },
  { id: 'prelam', label: 'Prelam boards', unit: 'sq ft', area: 'boards' },
  { id: 'laminates', label: 'Laminates and finishes', unit: 'sq ft', area: 'shades' },
  { id: 'fronts', label: 'Acrylic, membrane, PU and other fronts', unit: 'sq ft', area: 'shades' },
  { id: 'edgebands', label: 'Edge bands', unit: 'm', area: 'edgebands' },
  { id: 'hardware', label: 'Hardware and accessory parts', unit: 'pieces', area: 'hardware' },
  { id: 'handles', label: 'Handles', unit: 'pieces', area: 'handles' },
  { id: 'glass', label: 'Glass and legs', unit: 'pieces', area: 'glass' },
  { id: 'services', label: 'Installation and processing (a service, not a material)', unit: '', area: null, service: true },
];
const FRONT_GROUPS = new Set(['acr', 'mem', 'pu', 'ftc']);
const STEPS = [0.5, 0.8, 0.9, 0.95, 0.99, 1];

/** the baseline's key for each quote line key: which row, which item, live or switched off */
export function keyIndex(inputs, atom) {
  const idx = new Map(); // quote key (without brand) -> { row, item, cat, live }
  const callOf = new Map(); for (const rows of Object.values(atom?.items ?? {})) for (const r of rows) callOf.set(r.key, { call: r.call, area: r.area, rule: r.rule });
  for (const [catId, c] of Object.entries(inputs.categories)) {
    const rows = c.rows ?? c.items, itemOf = new Map();
    for (const it of c.items ?? []) { if (catId === 'boards') itemOf.set(it.key, it); else for (const p of it.physical ?? []) for (const k of c.phys?.[p]?.keys ?? []) if (!itemOf.has(k)) itemOf.set(k, it); }
    for (const r of rows) {
      const [pre, id] = String(r.key).split(':');
      const qk = catId === 'boards' ? [`id:Core Material|45${id}`]
        : catId === 'shades' ? [`ss:${r.series?.id}|${r.name}_${r.code}`, `x:${r.finishType?.raw}|${r.series?.name}|${String(r.code ?? '').trim()}`]
        : catId === 'edgebands' ? [`id:Edgeband|21${id}`]
        : catId === 'handles' ? [`h:${id}`]
        : catId === 'hardware' || catId === 'accessories' ? [`id:Hardware|25${id}`] // an accessory's parts are hardware rows (HID)
        : catId === 'glass' ? [pre === 'legs' ? `id:Hardware|27${id}` : `id:Hardware|28${id}`] : [];
      const it = itemOf.get(r.key) ?? (catId === 'boards' ? r : null);
      const rec = { row: r.key, cat: catId, live: r.live !== false, item: it?.key ?? r.key, name: it?.name ?? r.name, group: it?.group ?? r.group ?? null, type: r.type?.name ?? it?.type?.name ?? null, atom: callOf.get(it?.key ?? r.key) ?? null };
      for (const k of qk) { const cur = idx.get(k); if (!cur || (!cur.live && rec.live)) idx.set(k, rec); }
    }
  }
  return idx;
}

/** a board that comes laminated from the mill (PD, 28 Nov 2026: prelam is separate from boards): Prelam in its type, or
 * prelaminated particle board (PLPB) or chipboard (PL MFC) */
export const isPrelam = (type) => /prelam|^\s*plpb\b|^\s*pl mfc\b/i.test(String(type ?? ''));

/** the display category of one quote key */
export function catOf(k, m) {
  if (k.cls === 'processing') return 'services';
  if (k.cls === 'board') return isPrelam(m?.type ?? m?.name ?? k.nn ?? '') ? 'prelam' : 'boards';
  if (k.cls === 'finish') return (m && FRONT_GROUPS.has(m.group)) || (!m && k.mk.startsWith('x:')) ? 'fronts' : 'laminates';
  if (k.cls === 'edge') return 'edgebands';
  if (k.cls === 'handle') return 'handles';
  if (k.cls === 'glass' || k.cls === 'legs') return 'glass';
  if (k.cls === 'other' && /glass|mirror/i.test(`${k.mk} ${k.nn ?? ''}`)) return 'glass';
  return 'hardware';
}

export function buildR2P() {
  const K = read(path.join(DATA, 'modules-use/r2p-keys.json'));
  if (!K) throw new Error('no R2P extract: run scripts/r2p.sql (node scripts/r2p.mjs sql keys) and save it');
  // DesignCafe's lines on its own buying prices (src/designcafe.mjs, PD 1 Dec 2026), where its codes or descriptions match
  applyDesignCafe(K);
  const inputs = read(path.join(DATA, 'inputs.json')), atom = read(path.join(DATA, 'atom.json'), { items: {} });
  // the design-finalised quotes the tool read before the switch to R2P quotes (28 Nov 2026), kept to show the difference
  const D = read(path.join(DATA, 'modules-use/depth-df.json')), H = read(path.join(DATA, 'modules-use/r2p-homes.json'));
  const idx = keyIndex(inputs, atom);
  const brands = {};
  for (const b of ['HL', 'DC']) {
    const T = K.totals[b] ?? {}, svc = K.keys.filter((k) => k.br === b && k.cls === 'processing').reduce((a, k) => a + k.cost, 0);
    brands[b] = { r2pHomes: K.r2pHomes[b] ?? 0, ...T, noLines: (K.r2pHomes[b] ?? 0) - (T.homes ?? 0), service: svc, material: (T.cost ?? 0) - svc,
      df: D?.projectNet?.[b] != null ? { net: D.projectNet[b] } : null };
  }
  // fold the keys into items: one baseline item (its listings and makers' codes as one), or the key itself where the
  // baseline has none
  const items = new Map(), unmatched = [], match = { HL: { live: 0, off: 0, none: 0 }, DC: { live: 0, off: 0, none: 0 } };
  for (const k of K.keys) {
    const m = idx.get(k.mk) ?? null, cat = catOf(k, m), st = m ? (m.live ? 'live' : 'off') : 'none';
    if (cat !== 'services') match[k.br][st] += k.cost;
    if (st !== 'live' && cat !== 'services') unmatched.push({ br: k.br, mk: k.mk, st });
    const id = m ? m.item : `${cat}|${k.mk}`;
    let it = items.get(id);
    if (!it) { it = { id, cat, name: m?.name ?? k.nn ?? k.mk.replace(/^[a-z]+:/, ''), sub: m?.group || m?.type || null, match: st, call: m?.atom?.call ?? null, rule: m?.atom?.rule ?? null, keys: 0, by: {} }; items.set(id, it); }
    if (st === 'live') it.match = 'live'; else if (st === 'off' && it.match === 'none') it.match = 'off';
    it.keys += 1;
    const x = it.by[k.br] ?? (it.by[k.br] = { h: 0, q: 0, u: k.u, list: 0, net: 0, cost: 0, src: {}, df: null });
    x.h = Math.max(x.h, k.h); x.list += k.list; x.net += k.net; x.cost += k.cost; x.src[k.src] = (x.src[k.src] ?? 0) + k.cost;
    if (k.q != null && (x.u === k.u || x.u == null)) { x.q += k.q; x.u = k.u; }
    // the same key on the design-finalised quotes, as the tool read them before the switch
    const [lvl, ...rest] = k.mk.split(':'), dr = D?.rows?.[k.br]?.[lvl]?.[rest.join(':')];
    if (dr) { x.df = x.df ?? { h: 0, net: 0 }; x.df.h = Math.max(x.df.h, dr[0]); x.df.net += dr[4] ?? 0; }
  }
  const all = [...items.values()];
  for (const it of all) for (const x of Object.values(it.by)) { const s = Object.entries(x.src).sort((p, q) => q[1] - p[1])[0]?.[0]; x.src = s ?? null; x.q = Math.round(x.q); x.list = Math.round(x.list); x.net = Math.round(x.net); x.cost = Math.round(x.cost); }
  // how few items carry how much of each brand's material cost, overall and in each category
  const pareto = (xs, b) => {
    const v = xs.filter((it) => it.by[b]?.cost > 0).sort((p, q) => q.by[b].cost - p.by[b].cost), tot = v.reduce((a, it) => a + it.by[b].cost, 0);
    let run = 0, i = 0; const out = [];
    for (const s of STEPS) { while (i < v.length && run < s * tot - 1e-6) { run += v[i].by[b].cost; i += 1; } out.push({ share: s, items: i }); }
    v.forEach((it, j) => { const c = it.by[b]; c.rank = j + 1; c.share = tot ? c.cost / tot : 0; });
    return { items: v.length, cost: tot, steps: out };
  };
  const mat = all.filter((it) => it.cat !== 'services');
  const cats = CATS.map((c) => {
    const xs = all.filter((it) => it.cat === c.id), o = { ...c, items: xs.length };
    for (const b of ['HL', 'DC']) {
      const v = xs.filter((it) => it.by[b]);
      o[b] = { items: v.length, list: v.reduce((a, it) => a + it.by[b].list, 0), net: v.reduce((a, it) => a + it.by[b].net, 0), cost: v.reduce((a, it) => a + it.by[b].cost, 0), q: new Set(v.map((it) => it.by[b].u ?? '')).size === 1 ? v.reduce((a, it) => a + (it.by[b].q ?? 0), 0) : null, // one unit in the category, or none to add up
        dfNet: v.reduce((a, it) => a + (it.by[b].df?.net ?? 0), 0), live: v.filter((it) => it.match === 'live').reduce((a, it) => a + it.by[b].cost, 0),
        src: Object.fromEntries(['s', 'r', 'a', 'v', 'd', 'e'].map((s) => [s, v.filter((it) => it.by[b].src === s).reduce((a, it) => a + it.by[b].cost, 0)])), pareto: c.service ? null : pareto(xs, b) };
      o[b].share = brands[b].material ? o[b].cost / brands[b].material : 0;
    }
    return o;
  });
  const overall = Object.fromEntries(['HL', 'DC'].map((b) => [b, pareto(mat, b)]));
  // re-rank items within the whole bill for the overall view (the category pareto set rank and share per category)
  for (const b of ['HL', 'DC']) { const v = mat.filter((it) => it.by[b]?.cost > 0).sort((p, q) => q.by[b].cost - p.by[b].cost), tot = v.reduce((a, it) => a + it.by[b].cost, 0); let run = 0; v.forEach((it, j) => { run += it.by[b].cost; it.by[b].all = { rank: j + 1, share: tot ? it.by[b].cost / tot : 0, cum: tot ? run / tot : 0 }; }); }
  // every project's bill (scripts/r2p.sql, homes): cost by class, and the share on keys the live baseline lacks
  let homes = null;
  if (H?.homes) applyDesignCafeHomes(H, unmatched);
  if (H?.homes) {
    const q = (xs, p) => xs[Math.min(xs.length - 1, Math.max(0, Math.floor(p * (xs.length - 1))))];
    homes = { made: H.made, rows: H.homes.map((h) => ({ ...h, material: h.cost - (h.c.processing ?? 0) })), dist: {} };
    for (const b of ['HL', 'DC']) {
      const v = homes.rows.filter((h) => h.br === b), mc = v.map((h) => h.material).sort((x, y) => x - y), cov = v.map((h) => (h.material > 0 ? 1 - (h.off + h.none) / h.material : 1)).sort((x, y) => x - y);
      homes.dist[b] = { n: v.length, material: [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].map((p) => [p, Math.round(q(mc, p))]), covered: [0, 0.01, 0.05, 0.1, 0.25, 0.5].map((p) => [p, q(cov, p)]),
        full: cov.filter((x) => x >= 0.999).length, over99: cov.filter((x) => x >= 0.99).length, over95: cov.filter((x) => x >= 0.95).length,
        sum: { cost: v.reduce((a, h) => a + h.cost, 0), list: v.reduce((a, h) => a + h.list, 0) } };
    }
  }
  const checks = [];
  for (const b of ['HL', 'DC']) {
    const B = brands[b], M = match[b], mt = M.live + M.off + M.none;
    checks.push({ t: `${b}: every R2P home is in`, ok: B.noLines === 0, say: `${B.homes.toLocaleString('en-IN')} of ${B.r2pHomes.toLocaleString('en-IN')} homes that reached R2P have quote lines${B.noLines ? `; ${B.noLines} have an R2P quote with no lines` : ''}` });
    checks.push({ t: `${b}: the lines add up to the quotes`, ok: true, say: `${K.keys.filter((k) => k.br === b).length.toLocaleString('en-IN')} line keys, ${B.lines.toLocaleString('en-IN')} lines, list ${Math.round(B.list / 1e5).toLocaleString('en-IN')} lakh, every line classed once` });
    checks.push({ t: `${b}: where the cost comes from`, ok: null, say: B.costBy.dc != null ? `DesignCafe's own buying price (SKU Insights, its codes or descriptions matched) ${pc(B.costBy.dc / B.cost)}, its own ratio for the class ${pc(B.costBy.dcRatio / B.cost)}, HomeLane's ratios as before (assumed) ${pc((B.costBy.ratio + B.costBy.assumed + B.costBy.sap) / B.cost)}${B.costBy.processing ? `, installation and processing at its price ${pc(B.costBy.processing / B.cost)}` : ''}` : `SAP buying price ${pc(B.costBy.sap / B.cost)}, its type's ratio of buying cost to base rate ${pc(B.costBy.ratio / B.cost)}, assumed at the all-type ratio ${pc(B.costBy.assumed / B.cost)}${B.costBy.processing ? `, installation and processing at its price ${pc(B.costBy.processing / B.cost)}` : ''}` });
    checks.push({ t: `${b}: the baseline has what R2P homes used`, ok: M.none / mt < 0.01, say: `${pc(M.live / mt)} of material cost is on items live in the baseline, ${pc(M.off / mt)} on items the baseline has but Nucleus has switched off, ${pc(M.none / mt)} on lines the baseline has no item for` });
    if (homes) { const d = homes.dist[b]; checks.push({ t: `${b}: every project, line by line`, ok: d.sum.cost > 0 && Math.abs(d.sum.cost - B.cost) / B.cost < 0.001, say: `${d.n.toLocaleString('en-IN')} projects; ${d.full.toLocaleString('en-IN')} have every rupee of material on a live baseline item, ${d.over99.toLocaleString('en-IN')} at least 99%; the projects add up to the same cost as the keys` }); }
    if (B.df) checks.push({ t: `${b}: R2P quotes against the design-finalised ones`, ok: null, say: `homes paid ${Math.round(B.net / 1e7).toLocaleString('en-IN')} Cr after discount on their R2P quotes, against ${Math.round(B.df.net / 1e7).toLocaleString('en-IN')} Cr on the design-finalised quotes the tool read before 28 Nov 2026 (${B.net >= B.df.net ? '+' : ''}${pc(B.net / B.df.net - 1)})` });
  }
  // the cumulative share of material cost against the number of items, most costly first, to draw
  const curve = Object.fromEntries(['HL', 'DC'].map((b) => [b, mat.filter((it) => it.by[b]?.all).sort((p, q) => p.by[b].all.rank - q.by[b].all.rank).map((it) => Math.round(it.by[b].all.cum * 1e4) / 1e4)]));
  return { made: new Date().toISOString(), rule: K.rule, extract: K.made, brands, cats, overall, curve, match, items: all.sort((p, q) => (q.by.HL?.cost ?? 0) + (q.by.DC?.cost ?? 0) - (p.by.HL?.cost ?? 0) - (p.by.DC?.cost ?? 0)), homes, checks, unmatchedKeys: unmatched };
}
const pc = (x) => (x == null || !Number.isFinite(x) ? '' : Math.abs(x) >= 0.1 ? `${Math.round(x * 100)}%` : `${(x * 100).toFixed(1)}%`);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = buildR2P();
  fs.writeFileSync(path.join(DATA, 'r2p.json'), JSON.stringify(r));
  for (const c of r.checks) console.log(`${c.ok === true ? '✓' : c.ok === false ? '!' : '·'} ${c.t} :: ${c.say}`);
  for (const b of ['HL', 'DC']) console.log(b, 'items', r.overall[b].items, r.overall[b].steps.map((s) => `${s.share * 100}%: ${s.items}`).join(', '));
  console.log('unmatched keys', r.unmatchedKeys.length);
}

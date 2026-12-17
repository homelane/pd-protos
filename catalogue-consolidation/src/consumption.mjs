// Project Atom: utilisation on R2P projects, and the categories it makes (PD, 29 Nov 2026: "We need the utilisation of
// total quantum and the number of projects as the primary factors which determine what was utilised and what was not
// utilised for projects at R2P in the last 1 year for HL and DC combined. Using that, from each list of modules,
// laminates, boards, and prelam, we are going to make category A, category B, and category C ... it should automatically
// start flowing into the actual catalogues"; "break modules down from its current system to the three-part structure and
// say that these are the combinations possible ... list structures, facades, and inners separately, calling out both the
// quantum of usage in terms of square feet and the number of [projects] these were brought into").
// Every home that reached R2P in the 12 months to 28 Nov 2026, read on its R2P quote, HomeLane and DesignCafe together.
//   Inputs: every element of each category with its projects, quantity and cost at buying price.
//   Modules: every cabinet taken into its three parts as the kit does (src/kit.mjs partsOf): structures, inner sets and
//   facades, each with the board it took in square feet (box; inner; front, drawer and drawer front layers on the quotes),
//   the projects it went into and its pieces; then every combination of the three homes chose (a module is one); panels
//   and parts with no box (chimney panels, fillers, skirting) as their own list.
// The categories (categorise): a list ranked by quantity; A is inside the A line of the list's quantity or used by at least
// the A share of projects; B the same at the B lines; C the rest. A combination is as good as its weakest part. The lines
// are the page's, saved only on a person's click (settings lines.utilisation); the platform's are USE_LINES.
// Reads only: the R2P extract (.data/modules-use/r2p-keys.json), the simulation cube (.data/cube), the catalogue baseline
// (.data/inputs.json, .data/atom.json) and the module lists (.data/modules-*.json). Writes .data/consumption.json, and
// .data/coverage.json (each project's elements in the A, B and C lists, for the dashboard).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { keyIndex, catOf, CATS } from './r2p.mjs';
import { applyDesignCafe, dcFactors } from './designcafe.mjs';
import { shutterNames, partsOf, SETS } from './kit.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, '.data');
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch (e) { if (d !== undefined) return d; throw e; } };

// the unit each quote line counts in; boards, laminates and fronts carry none on the line, and count in square feet
const UNIT = { 'no(s)': 'pieces', 'set(s)': 'sets', set: 'sets', Set: 'sets', mm: 'mm', rft: 'running ft', 'mtr(s)': 'm', sqmtr: 'sq m', Sft: 'sq ft' };
const CAT_UNIT = { boards: 'sq ft', prelam: 'sq ft', laminates: 'sq ft', fronts: 'sq ft', edgebands: 'm', handles: 'pieces' };
export const unitOf = (cat, u) => (u == null || u === '' ? CAT_UNIT[cat] ?? null : UNIT[u] ?? u);

const INPUT_CATS = CATS.filter((c) => !c.service).map((c) => ({ id: c.id, label: c.id === 'hardware' ? 'Hardware and accessories' : c.id === 'fronts' ? 'Acrylic, membrane, PU and other fronts' : c.label, kind: 'input' }));
export const MODULE_CATS = [
  { id: 'structures', label: 'Structures', kind: 'part', part: 'structure' },
  { id: 'inners', label: 'Inners', kind: 'part', part: 'inner' },
  { id: 'facades', label: 'Facades', kind: 'part', part: 'facade' },
  { id: 'combinations', label: 'Modules', kind: 'combination' },
  { id: 'panels', label: 'Panels and parts', kind: 'panel' },
];
// the lists that get A, B and C (PD: "modules, laminates, boards, and prelam"; modules by way of their three parts)
export const ABC_LISTS = ['boards', 'prelam', 'laminates', 'structures', 'inners', 'facades', 'combinations', 'panels'];
// which quote layers make each part: the box is the structure; the front, drawer boxes and drawer fronts the facade
const LAYERS = { structure: ['box'], inner: ['inner'], facade: ['front', 'drawer', 'drawer front'] };

// the platform's lines: A inside 90% of a list's quantity or used by 10% of projects; B inside 97% or used by 1%. The
// quantity lines are the A and B lines in force for materials (A 90%, B 97%); 1% of projects is the breadth line in force;
// 10% of projects for A is a starting line for the page to set (PD names quantity and projects as the two factors)
export const USE_LINES = { a: 90, pa: 10, b: 97, pb: 1 };
/** the lines from the page or the saved settings, checked: each 0 to 100; a projects line of 0 is off */
export function useLines(q = {}) {
  const get = (k) => { const v = typeof q.get === 'function' ? q.get(k) : q[k]; return v == null || v === '' ? USE_LINES[k] : Number(v); };
  const L = { a: get('a'), pa: get('pa'), b: get('b'), pb: get('pb') };
  if (!Object.values(L).every((v) => Number.isFinite(v) && v >= 0 && v <= 100)) throw new Error('lines: each 0 to 100');
  if (L.b < L.a) throw new Error('lines: the B quantity line at or above the A line');
  if (L.pa && L.pb > L.pa) throw new Error('lines: the B projects line at or under the A projects line');
  return L;
}
// the lists that carry lines of their own (a combination takes its parts'); each list's lines are its own (PD, 29 Nov
// 2026: "The sliders can be different for different types of goods or materials")
export const LINE_LISTS = ABC_LISTS.filter((id) => id !== 'combinations');
const LINE_RE = /^(?:([a-z]+)\.)?(a|pa|b|pb)$/;
/** every list's lines from the page or the saved settings: "boards.a" for one list, a bare "a" for every list, else the
 * platform's; each checked as useLines checks it */
export function useLinesAll(q = {}) {
  const entries = typeof q.entries === 'function' ? [...q.entries()] : Object.entries(q), all = {}, per = {};
  for (const [k, v] of entries) { const m = String(k).match(LINE_RE); if (!m) continue; if (m[1]) { if (!LINE_LISTS.includes(m[1])) throw new Error(`lines: no list ${m[1]}`); (per[m[1]] ??= {})[m[2]] = v; } else all[m[2]] = v; }
  return Object.fromEntries(LINE_LISTS.map((id) => { try { return [id, useLines({ ...all, ...(per[id] ?? {}) })]; } catch (e) { throw new Error(`${id}: ${e.message}`); } }));
}
/** whether a query carries any lines */
export const hasLines = (q) => [...q.keys()].some((k) => LINE_RE.test(k));

/** A, B or C for each row of one list (key -> { c, by, at, share }): ranked by quantity, most first; inside a line by
 * where the row starts in the running total, or across a projects line */
export function categorise(rows, L, projects) {
  const xs = [...rows].sort((p, q) => (q.q ?? 0) - (p.q ?? 0) || q.projects - p.projects), tot = xs.reduce((a, r) => a + (r.q ?? 0), 0);
  const out = new Map(); let run = 0;
  for (const r of xs) {
    const at = tot ? run / tot : 1, ps = projects ? r.projects / projects : 0, has = (r.q ?? 0) > 0; run += r.q ?? 0;
    const [c, by] = has && at < L.a / 100 - 1e-9 ? ['A', 'quantity'] : L.pa && ps >= L.pa / 100 ? ['A', 'projects']
      : has && at < L.b / 100 - 1e-9 ? ['B', 'quantity'] : L.pb && ps >= L.pb / 100 ? ['B', 'projects'] : ['C', null];
    out.set(r.key, { c, by, at, share: tot ? (r.q ?? 0) / tot : 0 });
  }
  return out;
}
const RANK = { A: 0, B: 1, C: 2 };
/** every list's categories at its lines (one set for every list, or each list's own); a combination takes its weakest
 * part's */
export function categoriseAll(data, L) {
  const P = data.total.projects, out = {};
  for (const id of LINE_LISTS) out[id] = categorise(data.rows[id], L[id] ?? L, P);
  const part = { structure: out.structures, inner: out.inners, facade: out.facades };
  out.combinations = new Map(data.rows.combinations.map((r) => {
    const cs = ['structure', 'inner', 'facade'].map((t) => part[t].get(r.parts[t])?.c ?? 'C'), worst = cs.sort((a, b) => RANK[b] - RANK[a])[0];
    return [r.key, { c: worst, by: 'its parts', parts: Object.fromEntries(['structure', 'inner', 'facade'].map((t) => [t, part[t].get(r.parts[t])?.c ?? 'C'])) }];
  }));
  return out;
}

// the finish groups of the baseline (src/shades.mjs), in words
const GROUP = { dec: 'Decorative laminate', car: 'Carcass and liner laminate', acr: 'Acrylic', mem: 'Membrane', pu: 'PU', ftc: 'Floor to ceiling', pre: 'Prelam colour', oth: 'Other finish' };
/** the line under an element's name: its group and range in the baseline, and for a finish its sheet code */
function describe(it, m) {
  if (!it) return m?.group || m?.type || null;
  const codes = it.key?.startsWith('team:') && GROUP[it.group] ? [...new Set((it.physical ?? []).map((p) => String(p).split('|').pop()))].slice(0, 3).join(', ') : '';
  // the baseline's own notes on which brand's list an item is in say nothing here, where both brands are together
  const sub = String(it.sub ?? '').replace(/\s*\((DC only|HL only|Common|Equivalent)\)/g, '').replace(/^Not in the team's list.*$/, '').trim();
  const g = GROUP[it.group] ?? null, keep = sub && sub !== it.group && !(g && g.toLowerCase().includes(sub.toLowerCase()));
  return [g, keep ? sub : g ? null : it.group || null, codes || null].filter(Boolean).join(' · ') || null;
}

/** one element's units: added up where every line counts in the same unit, else the unit carrying the most cost */
function units(byUnit) {
  const us = Object.entries(byUnit).filter(([u]) => u !== 'null');
  if (!us.length) return { units: null, unit: null };
  us.sort((a, b) => b[1].cost - a[1].cost);
  return { units: Math.round(us[0][1].q), unit: us[0][0], mixed: us.length > 1 || undefined };
}

export function buildConsumption() {
  const K = applyDesignCafe(read('modules-use/r2p-keys.json'));
  const inputs = read('inputs.json'), atom = read('atom.json', { items: {} });
  const dict = read('cube/keys.json'), homeInput = read('cube/home-input.json'), homeModule = read('cube/home-module.json'), modInput = read('cube/module-input.json'), meta = read('cube/meta.json');
  const idx = keyIndex(inputs, atom);
  const itemInfo = new Map(); for (const c of Object.values(inputs.categories)) for (const it of c.items ?? []) itemInfo.set(it.key, it);

  // 1. inputs: every quote line key folded into its item, as src/r2p.mjs folds them; units and cost from the extract
  const items = new Map(), itemOfKey = new Map();
  let material = 0, service = 0;
  for (const k of K.keys) {
    const m = idx.get(k.mk) ?? null, cat = catOf(k, m);
    if (cat === 'services') { service += k.cost; continue; }
    material += k.cost;
    const id = m ? m.item : `${cat}|${k.mk}`;
    itemOfKey.set(`${k.br}|${k.mk}`, id);
    let it = items.get(id);
    if (!it) { const info = m ? itemInfo.get(m.item) : null; it = { id, cat, name: m?.name ?? k.nn ?? k.mk.replace(/^[a-z]+:/, ''), sub: describe(info, m), pic: info?.picture?.file ?? null, hex: info?.picture?.hex ?? null, brands: new Set(), byUnit: {}, cost: 0, projects: 0 }; items.set(id, it); }
    it.cost += k.cost; it.brands.add(k.br);
    const u = unitOf(cat, k.u), x = it.byUnit[u] ?? (it.byUnit[u] = { q: 0, cost: 0 });
    x.q += k.q ?? 0; x.cost += k.cost;
  }
  // projects: the homes whose R2P quote carries any of the item's keys (the cube lists each home's keys), counted once
  const keyItem = new Map(dict.map((d) => [d.k, itemOfKey.get(`${d.br}|${d.mk}`) ?? null]));
  const catProjects = Object.fromEntries(INPUT_CATS.map((c) => [c.id, 0]));
  let unmapped = 0;
  for (const h of homeInput) {
    const seen = new Set(), cats = new Set();
    for (const k of h.keys) { const id = keyItem.get(k); if (id == null) { unmapped++; continue; } if (!seen.has(id)) { seen.add(id); const it = items.get(id); it.projects++; cats.add(it.cat); } }
    for (const c of cats) catProjects[c]++;
  }

  // 2. modules: each module's pieces and board by layer (the module lists, read on the R2P quotes), its projects and the
  // cost of what it carried (the cube); every cabinet in three parts, and the combination of the three it is
  const names = shutterNames(), mods = new Map();
  for (const set of SETS) for (const m of read(`modules-${set}.json`).modules) mods.set(m.id, { m, set });
  const mcost = new Map(); let noModule = 0;
  // DesignCafe's pairs on its own buying prices: each key's change in cost (src/designcafe.mjs)
  const dcf = dcFactors(), kf = new Map((dict ?? []).filter((d) => d.br === 'DC' && dcf.has(d.mk)).map((d) => [d.k, dcf.get(d.mk)]));
  for (const r of modInput) { const c = r.pairs.reduce((a, p) => a + p[1] * (kf.get(p[0]) ?? 1), 0); if (r.m == null || !mods.has(r.m)) { noModule += c; continue; } mcost.set(r.m, (mcost.get(r.m) ?? 0) + c); }
  const board = (m, layers) => layers.reduce((a, l) => a + (m.use?.layers?.[l]?.byType?.['Core Material']?.qty ?? 0), 0);
  const used = [...mcost.keys()].map((id) => mods.get(id)).map(({ m, set }) => {
    const x = { m, set, cost: mcost.get(m.id), pieces: m.use?.pieces ?? 0, projects: 0, sqft: board(m, Object.keys(m.use?.layers ?? {})), ...(m.carcass ? partsOf(m, names) : {}) };
    if (x.parts) { x.partSqft = Object.fromEntries(Object.entries(LAYERS).map(([t, ls]) => [t, board(m, ls)])); x.combo = `${x.parts.structure}|${x.parts.inner}|${x.parts.facade}`; }
    return x;
  });
  const byId = new Map(used.map((x) => [x.m.id, x]));
  const blank = (key, name) => ({ key, name, mods: [], cost: 0, pieces: 0, sqft: 0, projects: 0 });
  const groups = { structure: new Map(), inner: new Map(), facade: new Map() }, combos = new Map();
  for (const x of used) {
    if (!x.parts) continue;
    for (const t of Object.keys(groups)) {
      const g = groups[t].get(x.parts[t]) ?? blank(x.parts[t], x.labels[t]);
      g.mods.push(x); g.cost += x.cost; g.pieces += x.pieces; g.sqft += x.partSqft[t]; groups[t].set(x.parts[t], g);
    }
    const c = combos.get(x.combo) ?? { ...blank(x.combo, null), parts: { ...x.parts }, labels: { ...x.labels } };
    c.mods.push(x); c.cost += x.cost; c.pieces += x.pieces; c.sqft += x.sqft; combos.set(x.combo, c);
  }
  const modProjects = { structures: 0, inners: 0, facades: 0, combinations: 0, panels: 0, modules: 0 };
  for (const h of homeModule) {
    const seen = { module: new Set(), structure: new Set(), inner: new Set(), facade: new Set(), combo: new Set() };
    let panel = false;
    for (const s of h.mods) {
      const x = byId.get(Number(s.slice(1))); if (!x) continue;
      if (!seen.module.has(x.m.id)) { seen.module.add(x.m.id); x.projects++; }
      if (!x.parts) { panel = true; continue; }
      for (const t of Object.keys(groups)) { const k = x.parts[t]; if (!seen[t].has(k)) { seen[t].add(k); groups[t].get(k).projects++; } }
      if (!seen.combo.has(x.combo)) { seen.combo.add(x.combo); combos.get(x.combo).projects++; }
    }
    if (seen.module.size) modProjects.modules++;
    if (panel) modProjects.panels++;
    for (const t of Object.keys(groups)) if (seen[t].size) modProjects[`${t}s`]++;
    if (seen.combo.size) modProjects.combinations++;
  }

  // 3. the rows of every list, most costly first; q is the quantity a list is ranked by for A, B and C
  const round = (n) => Math.round(n), lead = (g) => [...g.mods].sort((a, b) => b.pieces - a.pieces || a.m.id - b.m.id)[0];
  const rows = {};
  for (const c of INPUT_CATS) rows[c.id] = [...items.values()].filter((it) => it.cat === c.id).map((it) => { const u = units(it.byUnit); return { key: it.id, name: it.name, sub: it.sub, pic: it.pic, hex: it.hex, projects: it.projects, ...u, q: u.mixed ? null : u.units, cost: round(it.cost) }; }).sort((a, b) => b.cost - a.cost);
  for (const c of MODULE_CATS.filter((y) => y.part)) {
    rows[c.id] = [...groups[c.part].values()].map((g) => {
      // many structures read the same in words and differ in their panels' sizes: each is named by its most chosen module too
      const l = lead(g), ws = g.mods.map((x) => x.m.size?.w).filter(Boolean);
      const lo = Math.min(...ws.map((w) => w[0])), hi = Math.max(...ws.map((w) => w[1])), wide = c.part === 'structure' && ws.length ? `${lo === hi ? lo : `${lo} to ${hi}`} mm wide; ` : '';
      return { key: g.key, lead: l.m.id, leadCode: l.m.code, name: c.part === 'structure' ? `${g.name} (${l.m.code})` : g.name, sub: `${wide}in ${g.mods.length} module${g.mods.length > 1 ? 's' : ''}${c.part === 'structure' ? '' : `; most chosen ${l.m.code}`}`, modules: g.mods.length, projects: g.projects, units: round(g.sqft), unit: 'sq ft', q: round(g.sqft), pieces: g.pieces, cost: round(g.cost) };
    }).sort((a, b) => b.cost - a.cost);
    // a module whose construction has no inner set can still carry board inside it on the quotes: wardrobe internals
    // (shelves, partitions) chosen per home are quoted on the wardrobe; say so where it happens
    if (c.part === 'inner') for (const r of rows[c.id].filter((x) => x.key === '[]' && x.q > 0)) {
      const top = [...groups.inner.get('[]').mods].sort((p, q) => q.partSqft.inner - p.partSqft.inner)[0];
      r.sub = `in ${r.modules} modules whose construction has no inner set; homes still added ${r.q.toLocaleString('en-IN')} sq ft of shelves and panels inside them on the quotes (internals chosen per home, most on ${top.m.code})`;
    }
    // a few modules share a code (DesignCafe repeats some across its lists): their structures also carry the Nucleus ID
    const seen = new Map(); for (const r of rows[c.id]) seen.set(r.name, (seen.get(r.name) ?? 0) + 1);
    for (const r of rows[c.id]) if (seen.get(r.name) > 1) r.name = r.name.replace(/\)$/, `, Nucleus ID ${r.lead})`);
  }
  // a combination is one structure, one inner set and one facade homes chose together: the modules that are it, as one
  rows.combinations = [...combos.values()].map((g) => {
    const l = lead(g), codes = [...new Set([...g.mods].sort((a, b) => b.pieces - a.pieces).map((x) => x.m.code))];
    return { key: g.key, lead: l.m.id, name: `${l.m.code}${l.m.name && l.m.name !== l.m.code ? ` · ${l.m.name}` : ''}`, sub: `${g.labels.structure}; ${g.labels.inner}; ${g.labels.facade}`, codes: codes.slice(0, 6), modules: g.mods.length, parts: g.parts, projects: g.projects, units: g.pieces, unit: 'pieces', q: g.pieces, sqft: round(g.sqft), cost: round(g.cost) };
  }).sort((a, b) => b.cost - a.cost);
  rows.panels = used.filter((x) => !x.parts).map((x) => ({ key: `m${x.m.id}`, lead: x.m.id, name: x.m.code ?? String(x.m.id), sub: [x.m.name !== x.m.code ? x.m.name : null, x.m.group, x.m.live ? null : 'switched off in Nucleus'].filter(Boolean).join(' · ') || null, projects: x.projects, units: x.pieces, unit: 'pieces', q: x.pieces, sqft: round(x.sqft), cost: round(x.cost) })).sort((a, b) => b.cost - a.cost);

  // 4. the summary: the year's projects, and each list's elements, projects, quantity and cost
  const homes = { HL: K.totals.HL?.homes ?? 0, DC: K.totals.DC?.homes ?? 0 }, projects = homes.HL + homes.DC;
  const cabs = used.filter((x) => x.parts), panels = used.filter((x) => !x.parts);
  const sumUnits = (rs) => { const us = new Set(rs.map((r) => r.unit)); return us.size === 1 && rs.every((r) => !r.mixed) ? { units: rs.reduce((a, r) => a + (r.units ?? 0), 0), unit: [...us][0] } : { units: null, unit: 'mixed' }; };
  const cats = [
    ...INPUT_CATS.map((c) => ({ ...c, elements: rows[c.id].length, projects: catProjects[c.id], ...sumUnits(rows[c.id]), cost: rows[c.id].reduce((a, r) => a + r.cost, 0) })),
    ...MODULE_CATS.map((c) => ({ ...c, elements: rows[c.id].length, projects: modProjects[c.id], ...sumUnits(rows[c.id]), pieces: rows[c.id].reduce((a, r) => a + (r.pieces ?? (r.unit === 'pieces' ? r.units : 0)), 0), cost: rows[c.id].reduce((a, r) => a + r.cost, 0) })),
  ];
  for (const c of cats) if (c.kind === 'input') c.share = material ? c.cost / material : 0;
  const sq = (xs, f) => round(xs.reduce((a, x) => a + f(x), 0));
  const total = {
    projects, homes, r2pHomes: K.r2pHomes, material: round(material), service: round(service), noModule: round(noModule),
    modules: used.length, pieces: used.reduce((a, x) => a + x.pieces, 0),
    cabinets: { modules: cabs.length, pieces: cabs.reduce((a, x) => a + x.pieces, 0), cost: round(cabs.reduce((a, x) => a + x.cost, 0)), sqft: sq(cabs, (x) => x.sqft), parts: sq(cabs, (x) => x.partSqft.structure + x.partSqft.inner + x.partSqft.facade) },
    panels: { modules: panels.length, pieces: panels.reduce((a, x) => a + x.pieces, 0), cost: round(panels.reduce((a, x) => a + x.cost, 0)), sqft: sq(panels, (x) => x.sqft) },
    board: round(rows.boards.reduce((a, r) => a + (r.units ?? 0), 0) + rows.prelam.reduce((a, r) => a + (r.units ?? 0), 0)),
  };
  const checks = [
    { t: 'every R2P project is in', ok: meta.homes === projects, say: `${projects.toLocaleString('en-IN')} projects with quote lines (HomeLane ${homes.HL.toLocaleString('en-IN')}, DesignCafe ${homes.DC.toLocaleString('en-IN')}); the cube holds ${meta.homes.toLocaleString('en-IN')}` },
    { t: 'every line key is in one item', ok: unmapped === 0, say: unmapped ? `${unmapped} home-key links could not be placed` : 'every key a home used falls in one item of one category' },
    { t: 'the categories add up to the material cost', ok: Math.abs(cats.filter((c) => c.kind === 'input').reduce((a, c) => a + c.cost, 0) - material) < cats.length, say: `₹${(material / 1e7).toFixed(1)} Cr of material at buying cost; DesignCafe's installation line (₹${(service / 1e7).toFixed(1)} Cr) is a service and is kept apart` },
    { t: 'the modules carry the same cost', ok: Math.abs(total.cabinets.cost + total.panels.cost + noModule - material) / material < 0.001, say: `cabinets ₹${(total.cabinets.cost / 1e7).toFixed(1)} Cr, panels and parts with no box ₹${(total.panels.cost / 1e7).toFixed(1)} Cr${noModule ? `, lines on no module ₹${(noModule / 1e7).toFixed(1)} Cr` : ''}` },
    { t: 'the modules took the same board as the quotes', ok: Math.abs(total.cabinets.sqft + total.panels.sqft - total.board) / total.board < 0.01, say: `${(total.board / 1e5).toFixed(1)} lakh sq ft of boards and prelam on the quotes; the modules' layers ${((total.cabinets.sqft + total.panels.sqft) / 1e5).toFixed(1)} lakh; the three parts ${(total.cabinets.parts / 1e5).toFixed(1)} lakh (fillers inside cabinets are in no part)` },
  ];
  // 5. each project's elements in every list that gets A, B and C (as positions in that list's rows), so the share of
  // the year's projects a catalogue serves in full can be worked out at any lines (src/coverage.mjs; PD, 29 Nov 2026:
  // "what percent of last year's projects we would be able to cater completely with catalogue A")
  const pos = Object.fromEntries(ABC_LISTS.map((id) => [id, new Map(rows[id].map((r, i) => [r.key, i]))]));
  const hm = new Map(homeModule.map((h) => [h.id, h])), hi = new Map(homeInput.map((h) => [h.id, h]));
  const projectsOut = [];
  for (const id of new Set([...hi.keys(), ...hm.keys()])) {
    const sets = ABC_LISTS.map(() => new Set()), add = (list, key) => { const i = pos[list].get(key); if (i != null) sets[ABC_LISTS.indexOf(list)].add(i); };
    for (const k of hi.get(id)?.keys ?? []) { const it = items.get(keyItem.get(k)); if (it && pos[it.cat]) add(it.cat, it.id); }
    for (const s of hm.get(id)?.mods ?? []) {
      const x = byId.get(Number(s.slice(1))); if (!x) continue;
      if (!x.parts) { add('panels', `m${x.m.id}`); continue; }
      add('structures', x.parts.structure); add('inners', x.parts.inner); add('facades', x.parts.facade); add('combinations', x.combo);
    }
    projectsOut.push([(hi.get(id) ?? hm.get(id)).br, ...sets.map((x) => [...x].sort((a, b) => a - b))]);
  }
  const coverage = { made: new Date().toISOString(), lists: ABC_LISTS, keys: Object.fromEntries(ABC_LISTS.map((id) => [id, rows[id].map((r) => r.key)])), projects: projectsOut };
  checks.push({ t: 'every project in the coverage check', ok: projectsOut.length === projects, say: `${projectsOut.length.toLocaleString('en-IN')} projects, each with the elements it used in the ${ABC_LISTS.length} lists that get A, B and C` });

  return { made: new Date().toISOString(), rule: K.rule, extract: K.made, cube: meta.made, total, cats, rows, checks, coverage };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { coverage, ...r } = buildConsumption();
  fs.writeFileSync(path.join(DATA, 'consumption.json'), JSON.stringify(r));
  fs.writeFileSync(path.join(DATA, 'coverage.json'), JSON.stringify(coverage));
  for (const c of r.checks) console.log(`${c.ok ? '✓' : '!'} ${c.t} :: ${c.say}`);
  for (const c of r.cats) console.log(`${c.label.padEnd(40)} ${String(c.elements).padStart(5)} elements  ${String(c.projects).padStart(6)} projects  ${c.units == null ? 'mixed units'.padStart(16) : `${c.units.toLocaleString('en-IN')} ${c.unit}`.padStart(16)}  ₹${(c.cost / 1e7).toFixed(1)} Cr`);
  const C = categoriseAll(r, useLinesAll());
  for (const id of ABC_LISTS) { const n = { A: 0, B: 0, C: 0 }; for (const v of C[id].values()) n[v.c]++; console.log(`${id.padEnd(14)} A ${n.A}  B ${n.B}  C ${n.C}`); }
}

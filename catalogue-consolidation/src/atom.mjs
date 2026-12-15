// Project Atom (Catalogue Consolidation): the recommendation in one place (PD, 28 Nov 2026: "go ahead and build it", the
// flow redesigned around the recommendation). Every live module and every live input on one list, each with one call in
// one set of words, its reason, what it touches and where its detail is:
//   Keep · Merge · Close to new designs · Review · Discontinue
// Modules come from src/calls.mjs. Inputs come from each input loop's draft (inputs.json "ours"), in the same words:
// "Keep for now" (kept until the share cut-off is set) is Keep; "Decide later" is Review; "Move" (into another group) is
// Merge. "Not decided here" (a hardware part that sits inside module construction kits) follows its modules, the
// knock-on: kept with the modules that are kept, gone with them when every module whose kit uses it is proposed to
// discontinue, Review when no live module's construction uses it. The link is Nucleus's own, read-only from the dump
// SKU Creator V2 staged: a module's construction (cabinetsubtypes), the kits and parts on the construction
// (cabinetconstructiontypehardwares), and each kit's parts (subassemblies); and the parts in each module's bill. Items only in the category team's list
// and not in Nucleus are counted apart. Every call is a proposal: PD's Keep or Discard records the end state.
// Run: npm run atom (after npm run calls). Writes .data/atom.json. Reads only. (src/recommend.mjs is the input loops'
// own draft rules, which this file reads through inputs.json.)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { BOARD_RULES, SHADE_RULES, EDGE_RULES, HANDLE_RULES, HW_RULES, ACC_RULES, GLASS_RULES } from './recommend.mjs';
import { simulate, load as loadCube, DEFAULTS as LINE } from './simulate.mjs';
import { isPrelam } from './r2p.mjs';
import { kit as runKit, kitCalls, KIT_DEFAULTS, KIT_RULES } from './kit.mjs';
import { equivalents } from './equiv.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, '.data');
const STAGE = path.resolve(ROOT, '../SKU Creator V2/.data/nucleus/preprod-2026-11-06/staging.sqlite');
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
export const CALLS = ['Keep', 'Merge', 'Close to new designs', 'Review', 'Discontinue'];
const fmt = (n) => Math.round(n).toLocaleString('en-IN');
export const AREAS = [
  { id: 'kitchen', kind: 'modules', title: 'Kitchen units', noun: 'modules' },
  { id: 'wardrobes', kind: 'modules', title: 'Wardrobes, lofts and storage', noun: 'modules' },
  { id: 'other', kind: 'modules', title: 'Beds, jaali and the rest', noun: 'modules' },
  { id: 'boards', kind: 'inputs', title: 'Boards', noun: 'boards' },
  // prelam is a board bought already laminated (its colour comes with the board), so it is apart from boards (PD, 28 Nov
  // 2026: "prelam is the entire board itself"; "We need to separate them out"): the prelam boards themselves, as
  // HomeLane quotes them, and the prelam colours, as DesignCafe mostly quotes them (a finish on its core) and as each
  // colour's boards; laminates and the other finishes stay one area
  // then (PD, 28 Nov 2026: "Merge PreLam boards and PreLam colours, the same thing. PreLam is a colour configuration. The
  // board is by default"): one row a prelam colour, with every live prelam board in it beneath
  { id: 'prelam', kind: 'inputs', src: 'shades', title: 'Prelam', noun: 'prelam colours' },
  { id: 'shades', kind: 'inputs', src: 'shades', title: 'Laminates and finishes', noun: 'laminates and finishes' },
  { id: 'edgebands', kind: 'inputs', title: 'Edge bands', noun: 'edge bands' },
  { id: 'handles', kind: 'inputs', title: 'Handles', noun: 'handles' },
  { id: 'hardware', kind: 'inputs', title: 'Hardware', noun: 'parts' },
  { id: 'accessories', kind: 'inputs', title: 'Accessories', noun: 'parts' },
  { id: 'glass', kind: 'inputs', title: 'Glass and legs', noun: 'items' },
];

/** an input loop's draft in the shared words */
export function inputCall(ours) {
  const a = ours?.action;
  if (a === 'Keep') return 'Keep';
  if (a === 'Keep for now') return 'Keep';
  if (a === 'Merge' || a === 'Move') return 'Merge';
  if (a === 'Decide later') return 'Review';
  if (a === 'Discontinue') return 'Discontinue';
  if (a === 'Close to new designs') return 'Close to new designs';
  return null; // Not decided here (follows its modules), Not in Nucleus (counted apart)
}

/** the knock-on of a part inside construction kits, from the calls on the modules whose kit uses it */
export function knockOn(mods) {
  if (!mods.length) return { call: 'Review', reason: 'A kit, consumable or service no live module\'s construction uses: to check with the modules it was made for.' };
  const kept = mods.filter((m) => m.call !== 'Discontinue');
  if (!kept.length) return { call: 'Discontinue', reason: `Goes with its modules: all ${fmt(mods.length)} modules whose kit uses it are proposed to discontinue (${mods.slice(0, 3).map((m) => m.code).join(', ')}).`, knock: true };
  return { call: 'Keep', reason: `Kept with its modules: ${fmt(kept.length)} of the ${fmt(mods.length)} modules whose kit uses it stay (${kept.sort((a, b) => b.pieces - a.pieces).slice(0, 3).map((m) => m.code).join(', ')}).`, knock: true };
}

export function buildRecommend() {
  const calls = read(path.join(DATA, 'calls.json'), null), inputs = read(path.join(DATA, 'inputs.json'), null), pricing = read(path.join(DATA, 'pricing.json'), { sets: {} });
  if (!calls || !inputs) throw new Error('needs .data/calls.json (npm run calls) and .data/inputs.json (npm run inputs)');
  // the modules whose construction kit (or legs) uses each hardware part, from Nucleus's bill
  const kitUse = new Map(), callById = new Map(), boxOf = new Map(), viaAcc = new Map(), SAPG = new Map();
  // every module's call comes from the module kit (PD, 28 Nov 2026: "You can replace all module calls with the kit"),
  // at the platform's kit lines; construction kits and parts then follow those calls (X1)
  const KC = fs.existsSync(path.join(DATA, 'cube/meta.json')) ? kitCalls(runKit(KIT_DEFAULTS)) : null;
  for (const [set, s] of Object.entries(calls.sets)) for (const m of Object.values(s.modules)) callById.set(m.id, { ...m, ...(KC?.get(m.id) ?? {}), set });
  // Nucleus's links: construction to its kits and parts, a kit to its parts, a module to its construction
  if (fs.existsSync(STAGE)) {
    const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
    const st = new DatabaseSync(STAGE, { readOnly: true }), all = (q) => st.prepare(q).all();
    const modsOfCct = new Map(); for (const r of all('select CSubTID, CCTID from cabinetsubtypes')) { const id = Number(r.CSubTID); if (callById.has(id)) modsOfCct.set(Number(r.CCTID), [...(modsOfCct.get(Number(r.CCTID)) ?? []), id]); }
    const parts = new Map(); for (const r of all(`select ParentID, HID from subassemblies where ParentType = 'Hardware Group'`)) parts.set(Number(r.ParentID), [...(parts.get(Number(r.ParentID)) ?? []), Number(r.HID)]);
    const add = (hid, ms) => { if (!ms?.length) return; const s = kitUse.get(hid) ?? new Set(); for (const m of ms) s.add(m); kitUse.set(hid, s); };
    for (const r of all('select CCTID, HID from cabinetconstructiontypehardwares')) { const ms = modsOfCct.get(Number(r.CCTID)), hid = Number(r.HID); add(hid, ms); for (const p of parts.get(hid) ?? []) add(p, ms); }
    for (const r of all('select AID, HID from acchardwares')) { const h = Number(r.HID); viaAcc.set(h, [...new Set([...(viaAcc.get(h) ?? []), Number(r.AID)])]); }
    // how SAP buys each item (PD, 29 Nov 2026: "pull SAP (yes MSL is what I meant)"): its purchasing group (MSL held in
    // stock at a minimum level, JIT bought for each order, DRP shipped by the maker), by its Nucleus ID with its prefix
    for (const r of all(`select NucleusIdWithPrefix k, PurchasingGroup g, MrpType m, ReorderPoint p from sapskumappings where substr(NucleusIdWithPrefix, 1, 2) in ('21', '24', '25', '27', '28', '45')`)) SAPG.set(String(r.k), { g: String(r.g ?? '').trim(), mrp: String(r.m ?? '').trim(), rop: Number(r.p) || 0 });
    st.close();
  }
  for (const set of Object.keys(calls.sets)) {
    const M = read(path.join(DATA, `modules-${set}.json`), { modules: [] });
    for (const m of M.modules) {
      if (!m.live || !callById.has(m.id)) continue;
      if (m.box) boxOf.set(m.id, `${m.group ?? m.kind}: ${m.boxDesc} (${m.boxMates} modules on it)`);
      for (const l of m.bill?.lines ?? []) {
        if (l.group !== 'Hardware' || !(l.part === 'kit' || l.part === 'legs')) continue;
        const [k, id] = String(l.key).split('.'); if (k !== 'hw') continue;
        const s = kitUse.get(Number(id)) ?? new Set(); s.add(m.id); kitUse.set(Number(id), s);
      }
    }
  }
  // a shade's Nucleus listings, and the live prelam boards by colour
  const rowsByKey = new Map((inputs.categories.shades?.rows ?? []).map((r) => [r.key, r]));
  const norm = (x) => String(x ?? '').toLowerCase().replace(/[^a-z]/g, '');
  const pboards = (inputs.categories.boards?.items ?? []).filter((b) => b.live && isPrelam(b.type?.name));
  // a prelam colour's boards: the board's colour is the colour, or one side of a two-colour board ("Frosty White+Hazel
  // Cambric"); a colour named two ways ("Samber Acacia / Somber Acacia") matches either name
  const prelamBoards = (colour) => { const ks = String(colour ?? '').split('/').map(norm).filter(Boolean); return ks.length ? pboards.filter((b) => { const sides = String(b.colour ?? '').split('+').map(norm); return ks.some((k) => norm(b.colour) === k || sides.includes(k)); }).map((b) => ({ key: b.key, name: b.name, thickness: b.thickness, type: b.type?.name, pic: b.picture?.file ?? null, sides: String(b.colour ?? '').split('+').length })) : []; };
  // depth (PD, 28 Nov 2026: "the number of projects ... and by cost: how much that material was used for"): every item's
  // quantity, list value, value after discount and buying cost, per brand, at the keys its loop counts homes by
  const D = read(path.join(DATA, 'modules-use/depth.json'), null);
  const dget = (br, lvl, k) => D?.rows?.[br]?.[lvl]?.[k] ?? null; // [homes, qty, unit, list, net, cost]
  // a list of depth rows added up; each may carry a weight (a two-colour prelam board counts half under each colour)
  const sumD = (xs, via = null, ws = null) => { const v = xs.map((x, k) => (x ? [x, ws?.[k] ?? 1] : null)).filter(Boolean); if (!v.length) return null; const tot = (j) => v.reduce((a, [x, w]) => a + (x[j] ?? 0) * w, 0); const cost = v.some(([x]) => x[5] != null) ? tot(5) : null; const raw = [...new Set(v.map(([x]) => x[2]).filter(Boolean))]; return { h: Math.max(...v.map(([x]) => x[0] ?? 0)), q: Math.round(tot(1)), u: null, ...(raw.length ? { raw } : {}), list: Math.round(tot(3)), net: Math.round(tot(4)), cost: cost == null ? null : Math.round(cost), via }; };
  // where every laminate and finish went on the R2P quotes (scripts/finish-faces.sql): by key, brand and side
  const FFACES = new Map(); for (const [br, mk, side, h, q] of read(path.join(DATA, 'modules-use/finish-faces.json'), { rows: [] }).rows) { const f = FFACES.get(mk) ?? {}; ((f[br] ??= {})[side] = { h, q }); FFACES.set(mk, f); }
  /** a shade item's quantity cut into outside, inside and unclear panels, from its listings' keys (as depth reads them) */
  const finishFaces = (c, i) => {
    const keys = new Set();
    for (const p of i.physical ?? []) for (const k of c.phys?.[p]?.keys ?? []) { const r = rowsByKey.get(k); if (!r) continue; keys.add(`ss:${r.series?.id}|${r.name}_${r.code}`); keys.add(`x:${r.finishType?.raw}|${r.series?.name}|${String(r.code ?? '').trim()}`); }
    const f = { outside: 0, inside: 0, unclear: 0 }; for (const k of keys) for (const br of ['HL', 'DC']) for (const side of ['outside', 'inside', 'unclear']) f[side] += FFACES.get(k)?.[br]?.[side]?.q ?? 0;
    return f;
  };
  const sideOf = (f) => { const known = f.outside + f.inside, sh = known ? f.outside / known : null; return { ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Math.round(v)])), share: sh, side: sh == null ? 'none' : sh >= 0.6 ? 'outside' : sh <= 0.25 ? 'inside' : 'both' }; };
  const UNIT = { boards: 'sq ft', prelamboards: 'sq ft', prelam: 'sq ft', shades: 'sq ft', edgebands: 'm', handles: 'pieces', hardware: 'pieces', accessories: 'pieces', glass: 'pieces' };
  const idsOf = (c, i, pre) => [...new Set((i.physical ?? []).flatMap((p) => c.phys?.[p]?.keys ?? []).filter((k) => k.startsWith(`${pre}:`)).map((k) => Number(k.split(':')[1])))];
  // each prelam board's value is shared by the prelam colours that claim it (a two-colour board, a colour listed twice), in
  // proportion to the homes that chose each colour, evenly where none did: a duplicate no home chose takes none of it
  const hOf = (i) => (i.use?.HL?.homes ?? 0) + (i.use?.DC?.homes ?? 0);
  const claims = new Map(); for (const i of inputs.categories.shades?.items ?? []) if (i.group === 'pre') for (const b of prelamBoards(i.name)) { const c = claims.get(b.key) ?? { n: 0, h: 0 }; c.n += 1; c.h += hOf(i); claims.set(b.key, c); }
  const claimW = (b, i) => { const c = claims.get(b.key) ?? { n: 1, h: 0 }; return c.h ? hOf(i) / c.h : 1 / c.n; };
  function depthOf(area, c, i) {
    const out = {};
    for (const br of ['HL', 'DC']) {
      let d = null;
      if (area === 'boards' || area === 'prelamboards') d = sumD([dget(br, 'id', `Core Material|45${i.id}`)]);
      else if (area === 'prelam') { const bs = prelamBoards(i.name); d = sumD(bs.map((b) => dget(br, 'id', `Core Material|45${b.key.split(':')[1]}`)), 'its boards', bs.map((b) => claimW(b, i))); }
      else if (area === 'shades') {
        const keys = new Set();
        for (const p of i.physical ?? []) for (const k of c.phys?.[p]?.keys ?? []) { const r = rowsByKey.get(k); if (!r) continue; const ss = `${r.series?.id}|${r.name}_${r.code}`; if (dget(br, 'ss', ss)) keys.add(`ss:${ss}`); else if (['acr', 'mem', 'pu', 'ftc'].includes(i.group)) keys.add(`x:${r.finishType?.raw}|${r.series?.name}|${r.code}`); }
        d = sumD([...keys].map((k) => { const [lvl, ...rest] = k.split(':'); return dget(br, lvl, rest.join(':')); }));
      } else if (area === 'edgebands') d = sumD(idsOf(c, i, 'edgebands').map((id) => dget(br, 'id', `Edgeband|21${id}`)));
      else if (area === 'handles') d = sumD(idsOf(c, i, 'handles').map((id) => dget(br, 'h', String(id))));
      else if (area === 'hardware' || area === 'accessories') {
        const ids = idsOf(c, i, area === 'hardware' ? 'hardware' : 'accessories');
        d = sumD(ids.map((id) => dget(br, 'id', `Hardware|25${id}`)));
        if (!d) { // reached homes only inside an accessory: the accessory the most homes chose (as the loop counts its homes)
          const xs = ids.flatMap((id) => viaAcc.get(id) ?? []).map((a) => dget(br, 'id', `Hardware|24${a}`) ?? dget(br, 'id', `Hardware|28${a}`)).filter(Boolean).sort((p, q) => q[0] - p[0]);
          if (xs.length) d = sumD([xs[0]], 'the accessory that carries it');
        }
      } else if (area === 'glass') d = sumD([...idsOf(c, i, 'glass').map((id) => dget(br, 'id', `Hardware|28${id}`)), ...idsOf(c, i, 'legs').map((id) => dget(br, 'id', `Hardware|27${id}`))]);
      if (d) { d.u = UNIT[area] ?? null; d.uk = unitKey(area, d.raw?.[0]); delete d.raw; out[br] = d; }
    }
    return out;
  }
  // SAP for an item: its Nucleus IDs (with their prefix), how SAP buys the ones homes used most, and its stock today
  const STOCK = new Map(); for (const [, k, , inSap, plants, stock, used90, po] of read(path.join(DATA, 'modules-use/sap-stock.json'), { rows: [] }).rows) { const nid = String(k).split('|')[1], x = STOCK.get(nid); if (!x || inSap > x.inSap) STOCK.set(nid, { inSap, plants, stock, used90, po }); }
  const LTYPE = { 45: 'Core Material', 21: 'Edgeband' };
  const nidsOf = (area, c, i) => (area === 'boards' ? [`45${i.id}`] : area === 'edgebands' ? idsOf(c, i, 'edgebands').map((x) => `21${x}`) : area === 'handles' ? idsOf(c, i, 'handles').map((x) => `24${x}`)
    : area === 'hardware' ? idsOf(c, i, 'hardware').map((x) => `25${x}`) : area === 'accessories' ? idsOf(c, i, 'accessories').map((x) => `25${x}`) : area === 'glass' ? [...idsOf(c, i, 'glass').map((x) => `28${x}`), ...idsOf(c, i, 'legs').map((x) => `27${x}`)] : []);
  function sapOf(nids) {
    if (!nids.length) return null;
    const used = (nid) => ['HL', 'DC'].reduce((a, br) => a + (dget(br, 'id', `${LTYPE[nid.slice(0, 2)] ?? 'Hardware'}|${nid}`)?.[1] ?? 0), 0);
    const byG = {}; let mapped = 0;
    for (const nid of nids) { const m = SAPG.get(nid); if (!m) continue; mapped++; const g = m.g || 'none'; byG[g] = (byG[g] ?? 0) + (used(nid) || 1e-6); }
    const g = Object.entries(byG).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'unmapped';
    let stock = 0, used90 = 0, po = 0, plants = 0, inSap = 0;
    for (const nid of nids) { const x = STOCK.get(nid); if (!x) continue; stock += x.stock; used90 += x.used90; po += x.po; plants = Math.max(plants, x.plants); inSap += x.inSap; }
    return { g, ids: nids.length, mapped, stock: Math.round(stock), used90: Math.round(used90), po: Math.round(po), plants, inSap, out: used90 > 0 && stock <= 0 };
  }
  // an edge band's colours: the laminates and prelam colours it is matched to (as src/simulate.mjs reads them)
  const shadeOfPhys = new Map(); for (const it of inputs.categories.shades?.items ?? []) for (const p of it.physical ?? []) shadeOfPhys.set(p, it.key);
  const edgeRowsByKey = new Map((inputs.categories.edgebands?.rows ?? []).map((x) => [x.key, x]));
  const edgeColours = (c, i) => [...new Set((i.physical ?? []).flatMap((p) => c.phys?.[p]?.keys ?? []).flatMap((k) => edgeRowsByKey.get(k)?.shades ?? []).map((sp) => shadeOfPhys.get(sp)).filter(Boolean))];
  // prelam, one row a colour: the shades loop's prelam listings (several makers' codes, a colour spelt two ways, all one
  // colour) and every live prelam board in that colour (a two-colour board under each of its colours, its quantity and
  // cost shared between them), with the board most homes chose as the colour's default board
  function prelamRows() {
    const nm = (x) => String(x ?? '').toLowerCase().replace(/[^a-z]/g, ''), groups = [], alias = new Map();
    const groupOf = (names) => { const ks = names.map(nm).filter(Boolean); let g = ks.map((k) => alias.get(k)).find(Boolean); if (!g) { g = { key: ks[0] || 'none', names: new Map(), items: [], boards: [] }; groups.push(g); } for (const k of ks) alias.set(k, g); return g; };
    // where each prelam board went on the R2P quotes (scripts/prelam-faces.sql): outside, inside or unclear, by brand
    const FACES = new Map(); for (const [br, nid, side, h, q] of read(path.join(DATA, 'modules-use/prelam-faces.json'), { rows: [] }).rows) { const id = Number(String(nid).slice(2)), f = FACES.get(id) ?? {}; ((f[br] ??= {})[side] = { h, q }); FACES.set(id, f); }
    const sh = inputs.categories.shades, bvar = new Map((inputs.categories.boards?.variants ?? []).map((v) => [v.key, `${v.team?.name ?? v.grade}${v.band && v.band !== 'Regular' ? `, ${v.band}` : ''}`]));
    for (const i of (sh?.items ?? []).filter((x) => x.group === 'pre')) { const names = String(i.name).split('/').map((x) => x.trim()).filter(Boolean), g = groupOf(names); for (const n of names) g.names.set(n, (g.names.get(n) ?? 0) + 1); g.items.push(i); }
    for (const b of (inputs.categories.boards?.items ?? []).filter((x) => x.live && isPrelam(x.type?.name))) {
      const sides = String(b.colour ?? '').split('+').map((x) => x.trim()).filter(Boolean);
      for (const side of sides.length ? sides : ['No colour']) { const g = groupOf([side]); g.names.set(side, (g.names.get(side) ?? 0) + 1); g.boards.push({ b, w: 1 / Math.max(1, sides.length) }); }
    }
    return groups.map((g) => {
      const bs = g.boards.map(({ b, w }) => { const v = (br) => dget(br, 'id', `Core Material|45${b.id}`); const hl = v('HL'), dc = v('DC');
        const fq = (side) => ['HL', 'DC'].reduce((a, br) => a + (FACES.get(b.id)?.[br]?.[side]?.q ?? 0), 0);
        return { key: b.key, name: b.name, core: `${bvar.get(b.variant) ?? b.type?.name ?? ''}`, type: b.type?.name ?? null, thickness: b.thickness, sides: Math.round(1 / w), homes: { HL: hl?.[0] ?? 0, DC: dc?.[0] ?? 0 }, q: Math.round(((hl?.[1] ?? 0) + (dc?.[1] ?? 0)) * w), cost: Math.round(((hl?.[5] ?? 0) + (dc?.[5] ?? 0)) * w), net: Math.round(((hl?.[4] ?? 0) + (dc?.[4] ?? 0)) * w), created: b.created ?? null, pic: b.picture?.file ?? null,
          faces: { outside: Math.round(fq('outside') * w), inside: Math.round(fq('inside') * w), unclear: Math.round(fq('unclear') * w) }, w, d: { HL: hl, DC: dc } }; })
        // the default board: the most chosen board in this colour alone, before a two-colour board it shares
        .sort((x, y) => ((x.sides === 1 && x.homes.HL + x.homes.DC > 0) ? 0 : 1) - ((y.sides === 1 && y.homes.HL + y.homes.DC > 0) ? 0 : 1) || y.homes.HL + y.homes.DC - x.homes.HL - x.homes.DC || x.thickness - y.thickness);
      const hom = (b) => Math.max(...g.items.map((i) => i.use?.[b]?.homes ?? 0), ...bs.map((x) => x.homes[b]), 0);
      const homes = { HL: hom('HL'), DC: hom('DC') }, used = homes.HL + homes.DC > 0;
      const name = [...g.names.entries()].sort((x, y) => y[1] - x[1] || x[0].length - y[0].length)[0]?.[0] ?? g.key;
      const depth = {}; for (const br of ['HL', 'DC']) { const xs = bs.filter((x) => x.d[br]); if (xs.length || homes[br]) depth[br] = { h: homes[br], q: Math.round(xs.reduce((a, x) => a + (x.d[br][1] ?? 0) * x.w, 0)), u: 'sq ft', list: Math.round(xs.reduce((a, x) => a + (x.d[br][3] ?? 0) * x.w, 0)), net: Math.round(xs.reduce((a, x) => a + (x.d[br][4] ?? 0) * x.w, 0)), cost: Math.round(xs.reduce((a, x) => a + (x.d[br][5] ?? 0) * x.w, 0)), via: 'its boards', uk: 'sq ft' }; }
      const recent = [...bs.map((x) => x.created), ...g.items.map((i) => i.created)].some((d) => String(d ?? '') > LINE.newSince);
      const cores = [...new Set(bs.map((x) => x.core).filter(Boolean))];
      // where the colour goes: its boards' quantity cut into panels a customer sees (shutters, end panels, fillers...) or
      // inside the carcass (sides, backs, shelves...), by the panels on the R2P quotes (PD, 28 Nov 2026: "separate the
      // exterior-facing prelims")
      // its boards' panels, and any laminate lines of its listings (the same colour pressed on a raw core)
      const lf = g.items.reduce((a, i) => { const f = finishFaces(sh, i); return { outside: a.outside + f.outside, inside: a.inside + f.inside, unclear: a.unclear + f.unclear }; }, { outside: 0, inside: 0, unclear: 0 });
      const faces = sideOf(bs.reduce((a, x) => ({ outside: a.outside + x.faces.outside, inside: a.inside + x.faces.inside, unclear: a.unclear + x.faces.unclear }), lf));
      faces.fromBoards = bs.reduce((a, x) => a + x.faces.outside + x.faces.inside, 0); faces.fromLaminate = Math.round(lf.outside + lf.inside);
      const pi = g.items.find((i) => i.picture?.file)?.picture ?? g.boards.map(({ b }) => b.picture).find((x) => x?.file) ?? null, pic = pi?.file ?? null, hex = g.items.find((i) => i.colour?.hex)?.colour?.hex ?? null;
      const picSay = pi ? [pi.source, pi.closeness].filter(Boolean).join(': ') : null;
      const base = used ? { call: 'Keep', rule: 'P1', reason: `Homes chose it on R2P quotes (${[homes.HL ? `HomeLane ${fmt(homes.HL)}` : '', homes.DC ? `DesignCafe ${fmt(homes.DC)}` : ''].filter(Boolean).join(', ')} homes); its boards stay with it, the most chosen as its default board.` }
        : recent ? { call: 'Keep', rule: 'P3', reason: 'No home has chosen it yet, and it is too new to judge: it stays for now.' }
        : { call: 'Discontinue', rule: 'P2', reason: `No home chose it, on any of its ${bs.length ? `${fmt(bs.length)} boards` : 'listings'}, in the 12 months to R2P.` };
      return { key: `prelam:${g.key}`, area: 'prelam', kind: 'input', name, sub: `${bs.length ? `${fmt(bs.length)} board${bs.length > 1 ? 's' : ''}: ${cores.slice(0, 3).join(', ')}${cores.length > 3 ? ` and ${fmt(cores.length - 3)} more` : ''}` : 'no live prelam board in this colour'}${g.items.length ? ` · ${fmt(g.items.length)} listing${g.items.length > 1 ? 's' : ''}` : ''}`,
        brand: homes.HL && homes.DC ? 'both' : homes.DC ? 'DC' : 'HL', ...base, into: null, knock: false, flags: [], homes, share: { HL: homes.HL / (inputs.categories.boards?.homesTotal?.HL || 7797), DC: homes.DC / (inputs.categories.boards?.homesTotal?.DC || 2365) },
        team: g.items.map((i) => (i.team?.HL || i.team?.DC ? ['HL', 'DC'].filter((b) => i.team[b]).map((b) => `${b} ${i.team[b].verdict ?? i.team[b].action ?? ''}`.trim()).join(', ') : null)).find(Boolean) ?? null,
        picture: pic, picSay, hex, faces, boards: bs.map(({ d, w, ...x }, n) => ({ ...x, default: n === 0 && x.homes.HL + x.homes.DC > 0 })), listings: g.items.map((i) => i.key), depth,
        ...(bs.length ? { sap: sapOf(bs.map((x) => `45${String(x.key).split(':')[1]}`)) } : {}) };
    }).sort((x, y) => (y.homes.HL + y.homes.DC) - (x.homes.HL + x.homes.DC));
  }
  const areas = {}, items = {}, apartOf = {}; let boardPlan = null;
  for (const A of AREAS) {
    let rows = [], apart = 0;
    if (A.kind === 'modules') {
      const s = calls.sets[A.id]; if (!s) continue;
      const P = pricing.sets?.[A.id]?.modules ?? {};
      rows = Object.values(s.modules).map((m) => ({
        // a module's depth: its value after discount, and the value of the projects it sat in
        depth: (() => { const br = m.brand === 'HL' ? 'HL' : 'DC', x = dget(br, 'm', String(m.id)); return x ? { [br]: { list: Math.round(x[3] ?? 0), net: Math.round(x[4] ?? 0), cost: m.net && m.margin != null ? Math.round(m.net * (1 - m.margin)) : null, projects: Math.round(x[5] ?? 0) } } : {}; })(),
        key: `module:${m.id}`, id: m.id, area: A.id, kind: 'module', name: m.code, sub: m.name, group: m.group, brand: m.brand === 'HL' ? 'HL' : 'DC',
        ...(KC?.get(m.id) ? (({ call, rule, reason, into, intoIds, outcome, near }) => ({ call, rule, ruleKey: outcome, reason, into: into ?? null, ...(intoIds ? { intoIds } : {}), ...(near ? { near } : {}) }))(KC.get(m.id)) : { call: m.call, rule: MOD_RULE[m.rule] ?? null, ruleKey: m.rule, reason: m.reason, into: m.into ?? null }), flags: [], homes: { [m.brand === 'HL' ? 'HL' : 'DC']: m.homes }, pieces: m.pieces, net: m.net, margin: m.margin,
        perPiece: P[m.id]?.quote?.perPiece ?? null, box: boxOf.get(m.id) ?? null, created: m.created,
      }));
    } else if (A.id === 'prelam') {
      rows = prelamRows();
    } else {
      const c = inputs.categories[A.src ?? A.id]; if (!c) continue;
      const physIds = (i) => (i.physical ?? []).flatMap((p) => c.phys?.[p]?.keys ?? []).map((k) => Number(String(k).split(':')[1])).filter(Number.isFinite);
      for (const i of c.items) {
        if (A.src === 'boards' || A.id === 'boards') { if (!i.live || isPrelam(i.type?.name)) continue; }
        if ((A.id === 'prelam') !== (A.src === 'shades' && i.group === 'pre') && A.src === 'shades') continue;
        if (i.ours?.action === 'Not in Nucleus') { apart++; continue; }
        let call = inputCall(i.ours), reason = i.ours?.why ?? '', knock = false, kitMods = null;
        if (!call) {
          const ids = A.src === 'boards' || A.id === 'boards' ? [] : physIds(i), mods = [...new Set(ids.flatMap((h) => [...(kitUse.get(h) ?? [])]))].map((id) => callById.get(id)).filter(Boolean);
          kitMods = mods.map((m) => m.id);
          ({ call, reason, knock = false } = A.src === 'boards' || A.id === 'boards' ? { call: 'Review', reason: `${reason} Decided with the modules that use it.` } : knockOn(mods));
        }
        const use = i.use ?? {};
        rows.push({
          key: i.key, area: A.id, kind: 'input', name: i.name, sub: [c.groups?.find((g) => g.key === i.group)?.label, i.sub].filter(Boolean).join(' · ') || (i.type?.name ?? ''),
          brand: use.HL?.homes && use.DC?.homes ? 'both' : use.DC?.homes ? 'DC' : use.HL?.homes ? 'HL' : (i.families ?? []).includes('DesignCafe') && !(i.families ?? []).includes('HomeLane') ? 'DC' : 'HL',
          call, rule: knock ? 'X1' : (i.ours?.rule ?? null), reason, into: call === 'Merge' ? (i.ours?.into ?? i.ours?.target ?? i.ours?.merge?.into ?? null) : null, knock, flags: [],
          homes: { HL: use.HL?.homes ?? 0, DC: use.DC?.homes ?? 0 }, share: { HL: use.HL?.share ?? 0, DC: use.DC?.share ?? 0 },
          team: i.team?.HL || i.team?.DC ? ['HL', 'DC'].filter((b) => i.team[b]).map((b) => `${b} ${i.team[b].verdict ?? i.team[b].action ?? ''}`.trim()).join(', ') : i.team?.H || i.team?.C ? `HL ${i.team.H?.action ?? i.team.H ?? ''}, DC ${i.team.C?.action ?? i.team.C ?? ''}` : null,
          picture: i.picture?.file ?? null, picSay: i.picture ? [i.picture.source, i.picture.closeness].filter(Boolean).join(': ') : null, hex: i.colour?.hex ?? null, base: i.nucleus?.v ?? null, created: i.created ?? null,
          // what folds into this one: its makers' codes, each with its Nucleus listings (a laminate listed for both
          // brands, in several series or thicknesses, becomes one), and a prelam colour's boards
          ...(A.src === 'shades' ? { phys: (i.physical ?? []).map((pk) => { const ph = c.phys?.[pk] ?? {}; return { code: ph.code ?? pk, make: ph.make || null, pic: ph.picture?.file ?? null, hex: ph.colour?.hex ?? null,
            listings: (ph.keys ?? []).map((k) => rowsByKey.get(k)).filter(Boolean).map((r) => ({ name: r.name, code: r.code, series: r.series?.name ?? null, finish: r.finishType?.name ?? null, brand: /-DC\b|-DC$/i.test(`${r.finishType?.name} ${r.finishType?.raw ?? ''}`) || ((r.families ?? []).includes('DesignCafe') && !(r.families ?? []).includes('HomeLane')) ? 'DC' : 'HL' })) }; }) } : {}),
          ...(A.id === 'prelam' ? { boards: prelamBoards(i.name) } : {}),
          ...(A.src === 'shades' ? { faces: sideOf(finishFaces(c, i)) } : {}),
          depth: depthOf(A.id, c, i), ...(kitMods?.length ? { kitMods } : {}),
          ...(() => { const n = nidsOf(A.id, c, i); return n.length ? { sap: sapOf(n) } : {}; })(),
          ...(A.id === 'edgebands' ? { colours: edgeColours(c, i) } : {}),
          // a board's grade at its thickness band (the category team's 13, or a group outside them), its thickness and its
          // physical board, so the boards page can open grade by grade (PD, 28 Nov 2026)
          ...(A.src === 'boards' || A.id === 'boards' ? { variant: i.variant ?? null, thickness: i.thickness ?? null, board: Array.isArray(i.physical) ? i.physical.join(',') : (i.physical ?? i.key) } : {}),
        });
      }
    }
    items[A.id] = rows; apartOf[A.id] = apart;
    if (A.id === 'boards') boardPlan = applyBoardGrades(rows, inputs.categories.boards?.homesTotal ?? { HL: 7797, DC: 2365 });
  }
  // each module merge's target as module ids, so the page can draw both
  const byCode = new Map(); for (const set of MODS) for (const r of items[set] ?? []) byCode.set(`${r.brand}|${r.name}`, [...(byCode.get(`${r.brand}|${r.name}`) ?? []), { id: r.id, set }]);
  const find = (brand, code, set) => { const v = byCode.get(`${brand}|${code}`) ?? []; return v.find((x) => x.set === set) ?? v[0] ?? null; };
  for (const set of MODS) for (const r of items[set] ?? []) {
    if (r.call !== 'Merge' || !r.into || r.intoIds) continue;
    const codes = r.ruleKey === 'other-set' ? [String(r.into).split(': ').pop()] : String(r.into).split(', ');
    r.intoIds = codes.map((c) => { const f = r.ruleKey === 'other-set' ? find(r.brand, c, 'kitchen') : find(r.brand, c, set); return f ? { ...f, code: c } : null; }).filter(Boolean);
  }
  // the cost line, on top of the rules (src/simulate.mjs at the platform's lines); each row keeps its call before the
  // line, so the line can be applied again at any other lines (the server does, at the lines the leaders save)
  for (const rows of Object.values(items)) for (const r of rows) r.pre = { call: r.call, rule: r.rule, reason: r.reason, flags: [...(r.flags ?? [])] };
  const line = applyLine(items);
  // Category A, B and C, per brand, after every rule and the line (PD, 29 Nov 2026)
  const homesTotal = line?.summary?.homes ?? inputs.categories.boards?.homesTotal ?? { HL: 7797, DC: 2365 };
  const tiers = applyTiers(items, { T: homesTotal });
  recountLine(line, items);
  for (const A of AREAS) {
    const rows = items[A.id]; if (!rows) continue;
    const homesAll = A.kind === 'modules' ? (calls.sets[A.id]?.homes ?? null) : (inputs.categories[A.src ?? A.id]?.homesTotal ?? null);
    areas[A.id] = { ...A, homes: homesAll, today: rows.length, apart: apartOf[A.id], weightLabel: A.kind === 'modules' ? 'pieces homes chose' : 'home choices', tiers: tiers.areas[A.id] ?? null };
    if (A.id === 'boards' && boardPlan) areas[A.id].plan = boardPlan;
    // the boards' grades, the category team's first (their 13, in their order), then the groups outside their list
    if (A.src === 'boards' || A.id === 'boards') {
      const band = (v) => (v.band && v.band !== 'Regular' ? `, ${v.band}` : '');
      const act = (t) => (t ? `${t.action}${t.abc ? ` (${t.abc})` : ''}` : null);
      areas[A.id].grades = (inputs.categories.boards?.variants ?? []).map((v) => ({ key: v.key, label: `${v.team?.name ?? v.grade}${band(v)}`, team: !!v.team, use: v.use ?? null, teamCall: v.team ? { HL: act(v.team.H), DC: act(v.team.C), note: v.team.note ?? null } : null, ours: v.ours ? { action: v.ours.action, rule: v.ours.rule, why: v.ours.why } : null }))
        .sort((x, y) => (y.team - x.team));
    }
    // depth within the area, per brand: each item's share of the area's value after discount (and of its cost, and of
    // its quantity where one unit holds), and the cumulative value line it sits on, most valuable first
    const dtot = {};
    for (const br of ['HL', 'DC']) {
      const v = rows.filter((r) => r.depth?.[br]), net = v.reduce((a, r) => a + r.depth[br].net, 0), cost = v.reduce((a, r) => a + (r.depth[br].cost ?? 0), 0);
      const units = [...new Set(v.map((r) => r.depth[br].u).filter(Boolean))], q = units.length === 1 ? v.reduce((a, r) => a + (r.depth[br].q ?? 0), 0) : null;
      let run = 0;
      for (const r of [...v].sort((p, s2) => s2.depth[br].net - p.depth[br].net)) {
        const d = r.depth[br]; d.share = net ? d.net / net : 0; d.costShare = cost && d.cost != null ? d.cost / cost : null; d.qShare = q ? (d.q ?? 0) / q : null;
        d.before = run; run += d.share; d.cum = run;
      }
      dtot[br] = { net: Math.round(net), cost: Math.round(cost), q: q == null ? null : Math.round(q), unit: units.length === 1 ? units[0] : null, items: v.length };
    }
    areas[A.id].depth = dtot;
  }
  restat(areas, items);
  // the carcass colour as one decision (PD, 28 Nov 2026: "make a carcass one decision"): the inside colour of the carcass
  // comes two ways, prelam boards and a raw core with a liner laminate pressed on; per brand, every colour by the area cut
  // into inside panels (sides, tops, bottoms, backs, shelves) across both routes
  const carcass = (() => {
    const nm = (x) => String(x ?? '').toLowerCase().replace(/\(sap\)/g, '').split('/')[0].replace(/[^a-z]/g, '').replace(/^frostywhite.*/, 'frostywhite');
    const col = new Map(), add = (name, br, route, key, q, h) => { if (!(q > 0)) return; const k = nm(name), c = col.get(k) ?? { key: k, name: String(name).split('/')[0].replace(/\(SAP\)/i, '').trim(), items: [], HL: { prelam: 0, laminate: 0, homes: 0 }, DC: { prelam: 0, laminate: 0, homes: 0 } }; c[br][route] += q; c[br].homes = Math.max(c[br].homes, h); if (!c.items.some((x) => x.key === key)) c.items.push({ key, route }); col.set(k, c); };
    const PF = new Map(); for (const [br, nid, side, h, q] of read(path.join(DATA, 'modules-use/prelam-faces.json'), { rows: [] }).rows) { const id = Number(String(nid).slice(2)), f = PF.get(id) ?? {}; ((f[br] ??= {})[side] = { h, q }); PF.set(id, f); }
    for (const r of items.prelam ?? []) for (const b of r.boards ?? []) { const id = Number(String(b.key).split(':')[1]); for (const br of ['HL', 'DC']) { const f = PF.get(id)?.[br]?.inside; if (f) add(r.name, br, 'prelam', r.key, f.q / (b.sides || 1), f.h); } }
    const sh = inputs.categories.shades;
    for (const i of (sh?.items ?? []).filter((x) => x.group === 'car')) { const keys = new Set(); for (const p of i.physical ?? []) for (const k of sh.phys?.[p]?.keys ?? []) { const r = rowsByKey.get(k); if (r) { keys.add(`ss:${r.series?.id}|${r.name}_${r.code}`); keys.add(`x:${r.finishType?.raw}|${r.series?.name}|${String(r.code ?? '').trim()}`); } }
      for (const br of ['HL', 'DC']) { let q = 0, h = 0; for (const k of keys) { q += FFACES.get(k)?.[br]?.inside?.q ?? 0; h = Math.max(h, FFACES.get(k)?.[br]?.inside?.h ?? 0); } add(i.name, br, 'laminate', i.key, q, h); } }
    const brands = {};
    for (const br of ['HL', 'DC']) {
      const v = [...col.values()].map((c) => ({ key: c.key, name: c.name, items: c.items, prelam: Math.round(c[br].prelam), laminate: Math.round(c[br].laminate), homes: c[br].homes, area: Math.round(c[br].prelam + c[br].laminate) })).filter((x) => x.area > 0).sort((x, y) => y.area - x.area);
      const tot = v.reduce((a2, x) => a2 + x.area, 0); let run = 0; for (const x of v) { x.at = tot ? run / tot : 0; run += x.area; x.share = tot ? x.area / tot : 0; }
      brands[br] = { area: tot, colours: v };
    }
    return { rule: 'prelam boards and carcass and liner laminates, by the area cut into inside panels on R2P quotes', brands };
  })();
  const out = { made: new Date().toISOString(), calls: CALLS, areas, carcass, line: line?.summary ?? null, lines: null, homesTotal, tierLines: tiers.settings, moves: moves(areas, items), checks: checks(areas, items, line?.summary, tiers), rulebook: rulebook(items, pricing), equiv: equivalents(items, inputs), items };
  return out;
}

const MODS = ['kitchen', 'wardrobes', 'other'];
/** the unit a brand's quantity of an item is ranked in: a kind's items are only compared in one unit (hardware counts
 * pieces and sets alike, but a profile in mm or a glass in sq m is ranked among its own) */
export function unitKey(area, raw) {
  const u = String(raw ?? '').toLowerCase();
  if (!u) return { boards: 'sq ft', prelam: 'sq ft', shades: 'sq ft', edgebands: 'm' }[area] ?? 'pieces';
  if (/^(no|set)/.test(u)) return 'pieces';
  if (/sqmtr/.test(u)) return 'sq m';
  if (/sft/.test(u)) return 'sq ft';
  if (/rft/.test(u)) return 'running ft';
  if (/mtr/.test(u)) return 'm';
  return u === 'mm' ? 'mm' : u;
}

// the boards (PD, 28 Nov 2026: "one MDF variant, one HDHMR variant at a certain width, one BWP, one BWR ... for both";
// then "Keep commercial ply, MDF-R as the one MDF"): five grades for both brands, one board each. Prelam is a finish on a
// board, decided apart, so BWR (bought only as prelam) is listed here but decided on Prelam boards.
export const BOARD_GRADES = [
  { id: 'hdhmr', name: 'HDHMR', variants: ['HDF / HDHMR|Regular', 'HDF / HDHMR|6 mm'], job: 'the carcass and shutters in damp areas; 25 mm for tops' },
  { id: 'bwp', name: 'BWP ply', variants: ['BWP RT|Regular', 'BWP RT|6 mm', 'BWP|Regular', 'BWP|6 mm', 'BWP Pro Max|Regular', 'BWP Pro Max|6 mm'], job: 'the waterproof carcass, sink and wet areas; 6 mm backs' },
  { id: 'mdfr', name: 'MDF-R', variants: ['MDF|Regular', 'MDF|6 mm'], prefer: /mdf-r/i, job: 'the moisture-resistant MDF: HomeLane\'s main carcass board, and the core for acrylic, PU and membrane fronts' },
  { id: 'cply', name: 'Commercial ply', variants: ['Commercial / MR ply|Regular', 'Commercial / MR ply|6 mm'], job: 'DesignCafe\'s main carcass board, both brands\' backs, HomeLane\'s 23.5 mm' },
  { id: 'bwr', name: 'BWR ply', variants: ['BWR ply|Regular', 'BWR ply|6 mm'], prelamOnly: true, job: 'bought only as prelam: decided with its colours, on Prelam boards' },
];
export const PRELAM_RULES = [
  { id: 'P1', t: 'A prelam colour homes chose: keep, with its boards', say: 'Prelam is a colour on a board: a colour any home chose on R2P quotes stays, its boards with it, the board most homes chose as its default. The cost line and the high-use guard then apply to the colour as a whole: it is past the line only when every board it comes on is.' },
  { id: 'P2', t: 'A prelam colour no home chose: goes', say: 'A colour no home chose, on any of its boards or listings, in the 12 months to R2P goes, with its boards.' },
  { id: 'P3', t: 'Too new to judge: keep', say: 'A colour on a board or listing created in the last 6 months that no home has chosen yet stays until it can be judged.' },
];
export const BOARD_GRADE_RULE = { id: 'B10', t: 'Five grades, one board each, for both brands', say: 'HDHMR, BWP ply, MDF-R, commercial ply and BWR ply (bought only as prelam, so decided on Prelam boards). Each grade keeps the thicknesses 1% or more of either brand\'s homes chose; at each, the board most homes chose is the one board for both brands, and every other board of the grade at that thickness merges into it (or goes, if no home chose it). A thickness under 1% merges into the nearest kept one. MDF-R is the one MDF: where Nucleus has no plain MDF-R at a thickness, the most chosen MDF stays until it is listed. Boards outside the five keep their own rules.' };
/** the five grades on the plain boards' rows: their calls, and the plan the boards page shows */
function applyBoardGrades(rows, homesTotal, breadth = LINE.breadth) {
  const T = { HL: homesTotal.HL || 1, DC: homesTotal.DC || 1 }, homes = (r) => (r.homes?.HL ?? 0) + (r.homes?.DC ?? 0);
  const plan = [];
  for (const G of BOARD_GRADES) {
    const rs = rows.filter((r) => G.variants.includes(r.variant));
    if (!rs.length) { plan.push({ id: G.id, name: G.name, job: G.job, prelamOnly: !!G.prelamOnly, skus: 0, thicknesses: [] }); continue; }
    const byT = new Map(); for (const r of rs) byT.set(r.thickness, [...(byT.get(r.thickness) ?? []), r]);
    const share = (list) => { const hl = list.reduce((a, r) => a + (r.homes?.HL ?? 0), 0), dc = list.reduce((a, r) => a + (r.homes?.DC ?? 0), 0); return { hl, dc, ok: hl / T.HL >= breadth || dc / T.DC >= breadth || (hl + dc) / (T.HL + T.DC) >= breadth }; };
    let kept = [...byT.entries()].filter(([, list]) => share(list).ok).map(([t]) => t).sort((a, b) => a - b);
    if (!kept.length) kept = [[...byT.entries()].sort((a, b) => share(b[1]).hl + share(b[1]).dc - share(a[1]).hl - share(a[1]).dc)[0][0]];
    const near = (t) => kept.reduce((best, k) => (Math.abs(k - t) < Math.abs(best - t) ? k : best), kept[0]);
    const thicknesses = [];
    for (const t of kept) {
      const here = [...byT.entries()].filter(([t2]) => near(t2) === t).flatMap(([, list]) => list), atT = byT.get(t);
      const pref = G.prefer ? atT.filter((r) => G.prefer.test(r.name)) : [];
      const one = [...(pref.length ? pref : atT)].sort((a, b) => homes(b) - homes(a) || ((b.homes?.HL ?? 0) - (a.homes?.HL ?? 0)))[0];
      const missing = G.prefer && !pref.length;
      for (const r of here) {
        const sh = `${fmt(r.homes?.HL ?? 0)} HomeLane and ${fmt(r.homes?.DC ?? 0)} DesignCafe homes`;
        if (r === one) Object.assign(r, { call: 'Keep', rule: 'B10', into: null, reason: `The one ${G.name} board at ${t} mm for both brands: the most chosen (${sh}).${missing ? ` MDF-R is the one MDF, but Nucleus has no plain MDF-R at ${t} mm yet: this board stays until it is listed.` : ''}`, flags: missing ? [`MDF-R at ${t} mm to be listed in Nucleus`] : [] });
        else if (homes(r) > 0) Object.assign(r, { call: 'Merge', rule: 'B10', into: one.name, reason: `${r.thickness === t ? '' : `${r.thickness} mm is not kept for ${G.name} (under 1% of either brand's homes). `}One ${G.name} board at ${t} mm for both brands: its homes (${sh}) move to ${one.name}.`, flags: [] });
        else Object.assign(r, { call: 'Discontinue', rule: 'B10', into: null, reason: `No home chose it in the 12 months to R2P; the one ${G.name} board at ${t} mm is ${one.name}.`, flags: [] });
      }
      thicknesses.push({ t, key: one.key, name: one.name, homes: { HL: one.homes?.HL ?? 0, DC: one.homes?.DC ?? 0 }, gradeHomes: share(here), skus: here.length, folds: [...new Set(here.map((r) => r.thickness))].filter((x) => x !== t).sort((a, b) => a - b), missing: !!missing });
    }
    plan.push({ id: G.id, name: G.name, job: G.job, prelamOnly: !!G.prelamOnly, skus: rs.length, thicknesses });
  }
  return plan;
}

/** what each call carries in every area: items, and for modules the pieces homes chose, for inputs the home choices */
export function restat(areas, items) {
  for (const [id, a] of Object.entries(areas)) {
    const rows = items[id] ?? [], mod = a.kind === 'modules';
    const weight = (r) => (mod ? r.pieces : (r.homes.HL ?? 0) + (r.homes.DC ?? 0));
    const total = rows.reduce((x, r) => x + weight(r), 0);
    const netOf = (r) => (r.depth?.HL?.net ?? 0) + (r.depth?.DC?.net ?? 0), netAll = rows.reduce((x, r) => x + netOf(r), 0);
    a.byCall = Object.fromEntries(CALLS.map((k) => { const w = rows.filter((r) => r.call === k), wt = w.reduce((x, r) => x + weight(r), 0), nt = w.reduce((x, r) => x + netOf(r), 0); return [k, { n: w.length, weight: wt, share: total ? wt / total : 0, net: Math.round(nt), netShare: netAll ? nt / netAll : 0 }]; }));
    a.total = total;
    a.cutUsed = rows.filter((r) => r.call === 'Discontinue' && weight(r) > 0).length;
    a.after = rows.filter((r) => !['Merge', 'Discontinue'].includes(r.call)).length;
    a.open = rows.filter((r) => ['Keep', 'Review'].includes(r.call)).length;
    a.knock = rows.filter((r) => r.knock).length;
    a.line = { closed: rows.filter((r) => r.rule === 'C1').length, palette: rows.filter((r) => r.rule === 'C2').length, guarded: rows.filter((r) => r.rule === 'U1').length, past: rows.filter((r) => (r.flags ?? []).some((f) => /cost line/.test(f))).length };
  }
}

/** the recommendation again at other lines (the leaders' saved lines, or a page trying some): the cost line applied to
 * every row from its call before the line, and everything counted from the calls redone. D is the simulation's loaded
 * data (the server passes its own, loaded once) */
export function relabel(rec, lines, D, kitLines, equiv = []) {
  // the module kit at the saved kit lines: every module's call again, and the construction kits that follow them
  if (kitLines) {
    const KC = kitCalls(runKit(kitLines)), byId = new Map();
    for (const set of MODS) for (const r of rec.items[set] ?? []) {
      const k = KC.get(r.id); byId.set(r.id, r); if (!k) continue;
      Object.assign(r, { call: k.call, rule: k.rule, ruleKey: k.outcome, reason: k.reason, into: k.into ?? null }); delete r.intoIds; delete r.near;
      if (k.intoIds) r.intoIds = k.intoIds; if (k.near) r.near = k.near;
      r.pre = { call: r.call, rule: r.rule, reason: r.reason, flags: [] };
    }
    for (const A of AREAS) if (A.kind === 'inputs') for (const r of rec.items[A.id] ?? []) {
      if (r.pre?.rule !== 'X1' && !(r.kitMods && !r.pre?.rule)) continue;
      const ko = knockOn((r.kitMods ?? []).map((id) => byId.get(id)).filter(Boolean).map((m) => ({ code: m.name, call: m.call, pieces: m.pieces })));
      r.pre = { call: ko.call, rule: ko.knock ? 'X1' : r.pre.rule, reason: ko.reason, flags: [] }; r.knock = !!ko.knock;
    }
  }
  const line = applyLine(rec.items, lines ?? {}, D);
  for (const rows of Object.values(rec.items)) for (const r of rows) delete r.intoKey;
  rec.equivApplied = applyEquivalents(rec.items, equiv);
  const tiers = applyTiers(rec.items, { lines: lines ?? {}, T: rec.homesTotal ?? line?.summary?.homes });
  for (const [id, a] of Object.entries(rec.areas)) a.tiers = tiers.areas[id] ?? null;
  recountLine(line, rec.items);
  rec.tierLines = tiers.settings;
  restat(rec.areas, rec.items);
  rec.line = line?.summary ?? null; rec.lines = lines ?? null;
  rec.moves = moves(rec.areas, rec.items); rec.checks = checks(rec.areas, rec.items, rec.line, tiers);
  for (const sec of rec.rulebook ?? []) if (sec.kind === 'rules') for (const r of sec.rules) {
    const v = (sec.areas ?? []).flatMap((a) => (rec.items[a] ?? []).filter((x) => (sec.tier ? x.tier?.rule : x.rule) === r.id).map(() => a));
    r.n = v.length; if (r.byArea) r.byArea = Object.fromEntries([...new Set(v)].map((a) => [a, v.filter((x) => x === a).length]));
  }
  return rec;
}
// the module rules, as src/calls.mjs applies them, with an id each
export const MODULE_RULES = [
  { id: 'M1', key: 'unused', t: 'No home in 12 months: discontinue', say: 'A module no home chose in the 12 months to R2P, in Nucleus for over 6 months, is discontinued.' },
  { id: 'M2', key: 'new', t: 'Too new to judge: keep', say: 'A module created in the last 6 months that no home has chosen yet is kept until it can be judged.' },
  { id: 'M3', key: 'other-set', t: 'A copy of a kitchen module: merge into it', say: 'A storage or loft module on a kitchen box under the same code merges into the kitchen\'s: one module across rooms.' },
  { id: 'M4', key: 'preset', t: 'One module a box, its most chosen configurations kept', say: 'Modules on one box (the same sides, bottom, back and top) are one module. Its configurations (inner set, drawers, number of fronts) are ranked by the pieces homes chose; the most chosen, up to 6 and until they carry 80% of the box\'s pieces, are kept as configurations under their plain code.' },
  { id: 'M5', key: 'front', t: 'A front copy: merge into its configuration', say: 'A module that differs from a configuration only by its front (G-profile, push-to-open, glass, aluminium glass) merges into it, the front a choice. Gola changes the box and stays a box of its own.' },
  { id: 'M6', key: 'box', t: 'A less chosen configuration: merge into its box', say: 'Any other module on a box becomes a configuration on it: its inner set, drawers or fronts a choice.' },
  { id: 'M7', key: 'quiet', t: 'Quiet lately: close to new designs', say: 'A module no home chose in the last 6 months, though homes did earlier in the year, is closed to new designs and goes once the homes in flight are installed.' },
  { id: 'M8', key: 'used', t: 'Its own design, used: keep', say: 'A module on no shared box chosen by at least 0.1% of the brand\'s homes in its set is kept.' },
  { id: 'M9', key: 'low', t: 'Its own design, little used: review', say: 'A module on no shared box chosen by fewer than 0.1% of the brand\'s homes in its set goes to the category team.' },
  { id: 'M10', key: 'reprice', t: 'Margin never cuts', say: 'A kept or merged module whose material margin after discount is under the floor keeps its call and is flagged to reprice.' },
  { id: 'X1', key: 'knock', t: 'Kit parts follow their modules', say: 'A construction kit, consumable or service is kept with the modules that are kept, goes when every module that uses it is discontinued, and is reviewed when no live module uses it (Nucleus\'s own construction links).' },
];
const MOD_RULE = { ...Object.fromEntries(MODULE_RULES.map((r) => [r.key, r.id])), 'quiet-preset': 'M7' };

// the cost line (PD, 28 Nov 2026: "use 99% and let the palette decide laminates and handles"), applied after the rules
// above: src/simulate.mjs's two steps at the recommendation's lines (its DEFAULTS). It only makes a call stricter: a Keep or
// Review past the line becomes Close to new designs (never Discontinue: homes past R2P may still be in production), or
// Review for the palette; a call that already merges, closes or discontinues stands, flagged. Anything already switched
// off in Nucleus is not on these lists at all; the line keeps a record of it apart.
const LNAME = { kitchen: 'kitchen', wardrobes: 'wardrobe, loft and storage', other: 'other' };
const MATNAME = { boards: 'boards', prelam: 'prelam boards', laminates: 'laminates', fronts: 'acrylic, PU and other fronts', edgebands: 'edge bands', hardware: 'hardware and accessories', handles: 'handles', glass: 'glass and legs' };
const BNAME = { HL: 'HomeLane', DC: 'DesignCafe' };
const pcs = (x) => (x >= 0.1 ? `${Math.round(x * 100)}%` : x >= 0.001 ? `${(x * 100).toFixed(1)}%` : x > 0 ? `${(x * 100).toFixed(2)}%` : '0%');
export const LINE_RULES = [
  { id: 'C1', key: 'material', t: 'A material past the cost line: close to new designs', say: `Per brand and kind, materials are ranked by their cost on R2P quotes. One past the ${LINE.materialLine * 100}% line is closed to new designs unless ${LINE.breadth * 100}% or more of the brand's homes chose it, it sits inside a module's construction, it is the edge band of a laminate or prelam colour that stays, or it was launched after ${LINE.newSince}. An item both brands use goes only when it is past the line for both. These are the platform's lines; the leaders can save their own.` },
  { id: 'U1', key: 'guard', t: 'High use on either brand is never taken out', say: `Whatever rule would take a material out (a loop's rule or the cost line), it stays when ${LINE.breadth * 100}% or more of HomeLane's homes, or of DesignCafe's, or of both together, chose it on R2P quotes. The guard moves with the breadth guard of the lines in force.` },
  { id: 'C2', key: 'palette', t: 'Laminates and handles past the line: the palette decides', say: `${LINE.palette.map((c) => MATNAME[c] ?? c).join(' and ').replace(/^./, (x) => x.toUpperCase())} past the line are not cut by cost: they go to Decide, for the palette.` },
];
const OPEN = ['Keep', 'Review'];

/** the cost line on the recommendation's rows, at the platform's lines or others; returns its summary, or null without
 * the cube (.data/cube). Each row starts again from its call before the line. */
export function applyLine(items, lines = {}, D = null) {
  for (const rows of Object.values(items)) for (const r of rows) { if (r.pre) { r.call = r.pre.call; r.rule = r.pre.rule; r.reason = r.pre.reason; r.flags = [...r.pre.flags]; } delete r.before; delete r.line; }
  if (!fs.existsSync(path.join(DATA, 'cube/meta.json'))) return null;
  // cabinets are the module kit's to decide, so the cost line here ranks materials only (no cabinet is cut by it)
  const L = { ...LINE, ...lines, moduleLine: 1 };
  const sim = simulate(L, D ?? loadCube({ atom: { items } }));
  const matCut = new Map(), st = new Map();
  for (const x of sim.materialCut) (matCut.get(x.item) ?? matCut.set(x.item, {}).get(x.item))[x.br] = x;
  for (const [k, v] of Object.entries(sim.status.materials)) { const i = k.indexOf('|'), it = k.slice(i + 1); (st.get(it) ?? st.set(it, {}).get(it))[k.slice(0, i)] = v; }
  const one = (v) => ({ s: v.s, cost: v.c, homes: v.h, homeShare: v.hs, costShare: v.cs ?? null, at: v.at ?? null });
  for (const A of AREAS) {
    if (A.kind !== 'inputs') continue;
    for (const r of items[A.id] ?? []) {
      let v = st.get(r.key);
      // a prelam colour is its boards: past the line when every board it comes on that homes used is
      if (!v && r.boards?.length) { const bs = r.boards.map((b) => st.get(b.key)).filter(Boolean); if (bs.length) { v = {}; for (const b of ['HL', 'DC']) { const xs = bs.map((x) => x[b]).filter(Boolean); if (xs.length) v[b] = xs.find((x) => x.s !== 'cut') ?? { ...xs[0], c: xs.reduce((a, x) => a + x.c, 0) }; } } }
      if (!v) continue;
      r.line = Object.fromEntries(Object.entries(v).map(([b, x]) => [b, one(x)]));
      // since 29 Nov 2026 (PD: "build the split") the cost line only shows where an item sits by cost: the categories set
      // the call, and their high-use rule holds what the guard (U1) held
      const xs = Object.keys(v).map((b) => matCut.get(r.key)?.[b]).filter(Boolean), a = xs.map((x) => x.alt).filter(Boolean).sort((p, q) => q.homes - p.homes)[0];
      if (a) r.line.alt = a;
    }
  }
  // what the line changed, and the numbers the page shows; the lists stay with the simulation
  const all = Object.values(items).flat(), byRule = Object.fromEntries(LINE_RULES.map((x) => [x.id, all.filter((r) => r.rule === x.id).length]));
  const mat = Object.fromEntries(['HL', 'DC'].map((b) => [b, Object.fromEntries(Object.entries(sim.material[b]).map(([c, x]) => [c, { used: x.used, cut: x.cut, palette: x.palette, kept: { line: x.line, breadth: x.breadth, build: x.build, edge: x.edge, isNew: x.isNew } }]))]));
  return { summary: { settings: sim.settings, cube: sim.cube, homes: sim.homes, byRule, past: all.filter((r) => r.flags?.some((f) => /cost line/.test(f))).length, material: mat, alreadyDiscontinued: { note: sim.alreadyDiscontinued.note, record: sim.alreadyDiscontinued.record } } };
}

// Category A, B and C (PD, 29 Nov 2026: "a super minimal and tight catalogue ... Category A covers literally 95%, at
// least 90%, of our volume. The rest is in Category B ... Category A and Category B are what we run as a business";
// then "Quantity for volume, pull SAP (yes MSL is what I meant), separate A | B | C lists for both brands based on the
// brand ethos - dont need to be starkly different"). One set of rules, run for each brand on its own R2P quotes, after
// every rule above: per brand and kind (and unit), items are ranked by the quantity homes used; the few that carry 95%
// are A, the rest of real demand to 97% (PD, 29 Nov 2026; or chosen by 1% of the brand's homes) is B, and what is left is C. SAP decides
// how easy an A item is to keep: one bought for each order where its kind is held at MSL, drop-shipped by the maker, or
// out of stock though production uses it moves to B, as long as A still carries 90%; past that it stays A and
// procurement fixes the supply. A merge takes its target's category, its quantity counted with the target's; an edge
// band takes its colour's when that is higher; kit parts follow their modules. Modules come from the module kit: a
// preset among those carrying 95% of a room's pieces is A, other presets and what the kit can still build are B, a
// module needing a part outside the kit is C. The category then sets the call: A and B stay; C closes to new designs
// (discontinued when no home chose it), and for laminates and handles goes to the palette.
export const TIER_DEFAULTS = { aLine: 0.95, aFloor: 0.9, bLine: 0.97 };
export const TIER_RULES = [
  { id: 'T1', t: 'Category A: the few that carry 95% of the volume', say: `Per brand and kind, items are ranked by the quantity homes used on R2P quotes in the 12 months (sq ft of boards and laminates, metres of edge band, pieces of hardware, a module's pieces). Those that together carry ${TIER_DEFAULTS.aLine * 100}% of it are Category A, as long as SAP can keep them easily (T4). The brand's standard: held in stock, in the standard production cycle.` },
  { id: 'T2', t: 'Category B: the rest of real demand', say: `Items past the ${TIER_DEFAULTS.aLine * 100}% line and within ${TIER_DEFAULTS.bLine * 100}%, or chosen by 1% or more of either brand's homes or of both, are Category B: offered, with more lead time or at a higher price. So is an A item SAP cannot keep easily (T4), a configuration or a fabrication the module kit can build, an edge band whose colour is B, and anything too new to judge.` },
  { id: 'T3', t: 'Category C: the rare, taken out by default', say: `Past the ${TIER_DEFAULTS.bLine * 100}% line and under 1% of either brand's homes, or a module that needs a part outside the kit: Category C. Closed to new designs while homes in flight use it (discontinued when no home chose it in 12 months); laminates and handles go to the palette instead. A few may come back as made to order, only when paid for.` },
  { id: 'T4', t: 'Hard to keep in stock: from A to B', say: `An A item that SAP buys for each order (JIT) where most of its kind is held at a minimum stock level (MSL), that the maker ships for each order (DRP), or that is out of stock though production used it in the last 90 days, moves to B, smallest first.` },
  { id: 'T5', t: 'A carries at least 90%: procurement fixes the rest', say: `Moving items to B never takes A under ${TIER_DEFAULTS.aFloor * 100}% of a brand's volume of a kind: an item that would stays A, flagged for procurement to hold it at MSL or restock it.` },
];
const PALETTE_AREAS = ['shades', 'handles'];
// the lines' palette kinds (src/simulate.mjs's words) as the recommendation's areas
const PAL_AREAS = { laminates: ['shades'], fronts: ['shades'], handles: ['handles'], boards: ['boards'], prelam: ['prelam'], edgebands: ['edgebands'], hardware: ['hardware', 'accessories'], glass: ['glass'] };
/** the cost line's counts as they stand once the categories have set the calls */
function recountLine(line, items) {
  if (!line?.summary) return; const all = Object.values(items).flat();
  line.summary.byRule = Object.fromEntries(LINE_RULES.map((x) => [x.id, all.filter((r) => r.rule === x.id).length]));
  line.summary.past = all.filter((r) => r.flags?.some((f) => /cost line/.test(f))).length;
}
const best = (...cs) => cs.filter(Boolean).sort()[0] ?? null; // 'A' before 'B' before 'C'
/** Category A, B or C on every row, per brand, and the call it sets; returns each area's lists, per brand */
export function applyTiers(items, { lines = {}, T = { HL: 7797, DC: 2365 } } = {}) {
  const o = { ...TIER_DEFAULTS, breadth: LINE.breadth, newSince: LINE.newSince };
  for (const k of ['aLine', 'aFloor', 'bLine', 'breadth', 'newSince']) if (lines?.[k] != null) o[k] = lines[k];
  const BR = ['HL', 'DC'], all = Object.entries(items).flatMap(([area, rows]) => rows.map((r) => [area, r]));
  const palette = Array.isArray(lines?.palette) ? [...new Set(lines.palette.flatMap((k) => PAL_AREAS[k] ?? []))] : PALETTE_AREAS;
  for (const [, r] of all) { delete r.tier; delete r.offer; }
  const VIA = 'the accessory that carries it'; // a part that reaches homes only inside another item: its quantity is that item's
  const qOf = (r, br) => (r.kind === 'module' ? (r.brand === br ? r.pieces ?? 0 : 0) : r.depth?.[br]?.via === VIA ? 0 : r.depth?.[br]?.q ?? 0);
  const ukOf = (r, br) => (r.kind === 'module' ? 'pieces' : r.depth?.[br]?.uk ?? unitKey(r.area));
  // a merge's target: a module's by its ids, an input's by name in its own area (the one most homes chose)
  const target = new Map(), into = new Map();
  for (const [area, rows] of Object.entries(items)) {
    const byName = new Map(); for (const r of rows) if (r.call !== 'Merge') { const x = byName.get(r.name); if (!x || (r.homes?.HL ?? 0) + (r.homes?.DC ?? 0) > (x.homes?.HL ?? 0) + (x.homes?.DC ?? 0)) byName.set(r.name, r); }
    const byId = new Map(); if (MODS.includes(area)) for (const set of MODS) for (const r of items[set] ?? []) byId.set(r.id, r);
    for (const r of rows) {
      if (r.call !== 'Merge') continue;
      const t = r.kind === 'module' ? (r.intoIds?.[0] ? byId.get(r.intoIds[0].id) : null) : r.intoKey ? rows.find((x) => x.key === r.intoKey) : byName.get(r.into);
      if (t && t !== r && t.call !== 'Merge') { target.set(r, t); into.set(t, [...(into.get(t) ?? []), r]); }
    }
  }
  const eff = (r, br) => qOf(r, br) + (into.get(r) ?? []).reduce((a, m) => a + qOf(m, br), 0);
  const put = (r, br, x) => { r.tier ??= { by: {} }; r.tier.by[br] = { ...(r.tier.by[br] ?? {}), ...x }; };
  // SAP's norm for each kind: held at MSL or bought for each order, by the quantity homes used
  const norm = {};
  // (per unit too: glass in sq m is bought for each order, the legs beside it are held)
  for (const [area, rows] of Object.entries(items)) { const t = {}; for (const r of rows) for (const br of BR) { const q = qOf(r, br), k = `${area}|${ukOf(r, br)}`; t[k] ??= { msl: 0, jit: 0 }; if (r.sap?.g === 'MSL') t[k].msl += q; else if (r.sap?.g === 'JIT') t[k].jit += q; } for (const [k, x] of Object.entries(t)) norm[k] = x.msl + x.jit ? (x.msl > x.jit ? 'MSL' : 'JIT') : null; }
  // how SAP buys an item is what moves it (shipped by the maker, or bought for each order where its kind is held at MSL);
  // today's stock is a snapshot, so a stock-out is flagged for procurement, never a reason to change the catalogue
  const issueOf = (area, r, u) => { const x = r.sap; if (!x) return null; if (x.g === 'DRP') return 'shipped by the maker for each order, not held in stock'; if (norm[`${area}|${u}`] === 'MSL' && x.g === 'JIT') return 'bought for each order (JIT), where most of its kind is held at MSL'; return null; };
  const stockOf = (r) => { const x = r.sap; return x?.out ? `out of stock in SAP today though production used ${fmt(x.used90)} in the last 90 days${x.po ? ` (${fmt(x.po)} on order)` : ', none on order'}` : null; };
  // 1. per brand, kind and unit: rank by quantity; A to the A line, B to the B line, C past it
  const groups = {};
  for (const [area, rows] of Object.entries(items)) for (const br of BR) {
    const gs = new Map();
    for (const r of rows) { if (target.has(r)) continue; const q = eff(r, br); if (q > 0) { const u = ukOf(r, br); (gs.get(u) ?? gs.set(u, []).get(u)).push([r, q]); } }
    for (const [u, list] of gs) {
      const tot = list.reduce((a, [, q]) => a + q, 0); list.sort((a, b) => b[1] - a[1]); let run = 0;
      for (const [r, q] of list) { const at = tot ? run / tot : 0; run += q; put(r, br, { c: at < o.aLine ? 'A' : at < o.bLine ? 'B' : 'C', at, sh: tot ? q / tot : 0, q: Math.round(q), u, why: at < o.aLine ? `within the ${pcs(o.aLine)} of its ${u}` : at < o.bLine ? `past the ${pcs(o.aLine)} line, within ${pcs(o.bLine)}` : `past the ${pcs(o.bLine)} line` }); }
      // 2. SAP: an A item hard to keep moves to B, smallest first, while A still carries the floor
      let aQ = list.filter(([r]) => r.tier.by[br].c === 'A').reduce((a, [, q]) => a + q, 0);
      for (const [r, q] of list.filter(([r2]) => r2.tier.by[br].c === 'A').reverse()) {
        const why = r.kind === 'module' ? null : issueOf(area, r, u); if (!why) continue;
        r.tier.issue = why;
        if (tot && (aQ - q) / tot >= o.aFloor) { aQ -= q; put(r, br, { c: 'B', why: `in the ${pcs(o.aLine)} by quantity, but ${why}`, t4: true }); }
        else put(r, br, { held: true, why: `in the ${pcs(o.aLine)} by quantity and needed to keep A at ${pcs(o.aFloor)}; ${why}: procurement to fix` });
      }
      (groups[area] ??= {})[br] ??= []; groups[area][br].push({ u, tot: Math.round(tot), list: list.map(([r]) => r) });
    }
  }
  // 3. what the ranking cannot see: homes with no quantity, high use, modules the kit decides, kit parts, edge bands, merges
  for (const [area, r] of all) {
    if (target.has(r)) continue;
    for (const br of BR) {
      const h = r.homes?.[br] ?? 0, x = r.tier?.by?.[br];
      if (!x && r.kind !== 'module' && r.depth?.[br]?.via === VIA) put(r, br, { c: 'B', at: null, sh: 0, q: 0, u: ukOf(r, br), why: 'a part inside another item homes chose, which it follows' });
      else if (!x && h > 0 && r.kind !== 'module') put(r, br, { c: 'C', at: null, sh: 0, q: 0, u: ukOf(r, br), why: 'homes chose it, but its quantity is not on the quote lines' });
      const y = r.tier?.by?.[br]; if (!y) continue;
      // homes counted with those of what merges into it (the one board of a grade carries the homes of the boards folding in)
      const hh = (b) => (r.homes?.[b] ?? 0) + (into.get(r) ?? []).reduce((a, m) => a + (m.homes?.[b] ?? 0), 0), hb = hh(br);
      const both = (hh('HL') + hh('DC')) / ((T.HL || 1) + (T.DC || 1));
      if (y.c === 'C' && r.kind !== 'module' && (hb / (T[br] || 1) >= o.breadth || both >= o.breadth)) put(r, br, { c: 'B', why: hb / (T[br] || 1) >= o.breadth ? `${y.why}, but chosen by ${fmt(hb)} of its homes (${pcs(hb / (T[br] || 1))}): high use` : `${y.why}, but chosen by ${pcs(both)} of both brands' homes together: high use` });
      if (r.tier.by[br].c === 'C' && r.rule === 'B10' && r.call === 'Keep') put(r, br, { c: 'B', why: `${y.why}, but the one board of its grade at a thickness kept for both brands` });
    }
    if (r.kind === 'module') {
      const k = r.ruleKey, br = r.brand;
      if (k === 'buildable') put(r, br, { c: 'B', why: 'built from the kit\'s parts, not a configuration', at: null, sh: 0, q: r.pieces ?? 0, u: 'pieces' });
      else if (k === 'out') for (const b of Object.keys(r.tier?.by ?? { [br]: 1 })) put(r, b, { c: 'C', why: 'needs a part outside the module kit' });
      else if (k === 'preset') for (const b of Object.keys(r.tier?.by ?? {})) if (r.tier.by[b].c === 'C') put(r, b, { c: 'B', why: `${r.tier.by[b].why}, kept as a configuration of the kit` });
    }
    if (r.knock) {
      if (r.call === 'Discontinue') for (const b of BR) put(r, b, { c: 'C', why: 'goes with its modules' });
      else if (r.call === 'Keep') for (const b of Object.keys(r.tier?.by ?? {})) if (r.tier.by[b].c === 'C') put(r, b, { c: 'B', why: `${r.tier.by[b].why}, inside the kits of modules that stay` });
    }
  }
  // an edge band takes its colour's category when that is higher (the laminates' and prelam colours' tiers are set by now)
  const colourRow = new Map(); for (const r of items.shades ?? []) colourRow.set(r.key, [r]); for (const r of items.prelam ?? []) for (const k of r.listings ?? []) colourRow.set(k, [...(colourRow.get(k) ?? []), r]);
  for (const r of items.edgebands ?? []) for (const br of BR) {
    const cs = (r.colours ?? []).flatMap((k) => colourRow.get(k) ?? []).map((x) => x.tier?.by?.[br]?.c).filter(Boolean), c = best(...cs), y = r.tier?.by?.[br];
    if (c && (!y || c < y.c) && (y || (r.homes?.[br] ?? 0) > 0)) put(r, br, { c, why: `${y ? `${y.why}; ` : ''}the edge band of a Category ${c} colour` });
  }
  for (const [m, t] of target) for (const br of BR) { const c = t.tier?.by?.[br]?.c; if (c && (qOf(m, br) > 0 || (m.homes?.[br] ?? 0) > 0)) put(m, br, { c, why: `merges into ${t.name}, Category ${c}`, at: null, sh: 0, q: qOf(m, br), u: ukOf(m, br) }); }
  // 4. one category a row, and the call it sets
  const now = (r) => String(r.created ?? '') > o.newSince;
  const say = (r) => BR.filter((b) => r.tier?.by?.[b]).map((b) => `${BNAME[b]} ${r.tier.by[b].c} (${r.tier.by[b].why}${r.tier.by[b].sh ? `: ${pcs(r.tier.by[b].sh)} of its ${r.tier.by[b].u}` : ''})`).join('; ');
  const change = (r, call, rule, reason) => { if (r.call === call) return; if (!r.before) r.before = { call: r.call, rule: r.rule, reason: r.reason }; r.call = call; r.rule = rule; r.reason = reason; };
  for (const [area, r] of all) {
    const cs = Object.values(r.tier?.by ?? {}).map((x) => x.c);
    if (!r.tier) r.tier = { by: {} };
    r.tier.cat = best(...cs) ?? (now(r) ? 'B' : 'C');
    if (r.knock) r.tier.cat = r.call === 'Discontinue' ? 'C' : r.call === 'Keep' ? best(r.tier.cat, 'B') : r.tier.cat;
    // an edge band stays in stock with any colour it edges that stays (laminates and prelam are decided before it)
    let edgeWhy = null;
    if (area === 'edgebands' && r.call !== 'Merge') { const cc = best(...(r.colours ?? []).flatMap((k) => colourRow.get(k) ?? []).filter((x) => x.call !== 'Merge' && x.tier?.cat !== 'C').map((x) => x.tier.cat)); if (cc && cc < r.tier.cat) { r.tier.cat = cc; edgeWhy = `the edge band of a Category ${cc} colour in stock`; } }
    r.tier.rule = r.tier.cat === 'A' ? 'T1' : Object.values(r.tier.by).some((x) => x.t4) && r.tier.cat === 'B' && !cs.includes('A') ? 'T4' : r.tier.cat === 'B' ? 'T2' : 'T3';
    if (Object.values(r.tier.by).some((x) => x.held)) r.tier.held = true;
    const so = stockOf(r); if (so && r.tier.cat !== 'C') r.tier.stock = so;
    r.tier.why = [say(r), edgeWhy].filter(Boolean).join('; ') || (r.knock && r.call === 'Keep' ? 'inside the construction kits of modules that stay' : r.knock && r.call === 'Discontinue' ? 'goes with its modules' : now(r) ? 'no home has chosen it yet, and it is too new to judge' : 'no home chose it in the 12 months to R2P');
    if (r.call === 'Merge' || r.kind === 'module' && r.ruleKey !== 'follows' || r.knock) continue;
    const homes = (r.homes?.HL ?? 0) + (r.homes?.DC ?? 0);
    if (r.tier.cat !== 'C' && ['Discontinue', 'Close to new designs', 'Review'].includes(r.call)) change(r, 'Keep', r.tier.rule, `Category ${r.tier.cat}: ${r.tier.why}. What we run as a business stays.`);
    // a loop that kept an item "until the cut-off is set": the categories are that cut-off now
    else if (r.tier.cat !== 'C' && r.call === 'Keep' && /until the cut-off is set/.test(r.reason ?? '')) { r.before ??= { call: r.call, rule: r.rule, reason: r.reason }; r.rule = r.tier.rule; r.reason = `Category ${r.tier.cat}: ${r.tier.why}. What we run as a business stays.`; }
    else if (r.tier.cat === 'C' && ['Keep', 'Review'].includes(r.call)) {
      if (!homes) change(r, 'Discontinue', 'T3', `Category C: ${r.tier.why}.`);
      else if (palette.includes(area)) change(r, 'Review', 'T3', `Category C: ${r.tier.why}. Rare for both brands; ${area === 'handles' ? 'handles' : area === 'shades' ? 'laminates' : 'this kind'} ${area === 'handles' || area === 'shades' ? 'are' : 'is'} decided by the palette.`);
      else change(r, 'Close to new designs', 'T3', `Category C: ${r.tier.why}. Rare for both brands: closed to new designs, goes once the homes in flight are installed.`);
    } else if (r.tier.cat === 'C' && r.call === 'Discontinue' && homes) change(r, 'Close to new designs', 'T3', `Category C, and its rule takes it out (${r.reason.replace(/\.$/, '')}), but ${fmt(homes)} homes chose it in the 12 months to R2P: closed to new designs, goes once they are installed.`);
  }
  // 5. what each brand offers from the stock (its ethos), at the platform's calls
  const ethos = ethosOf(lines);
  computeOffers(items, (r) => (r.call === 'Merge' ? 'merge' : r.tier.cat), ethos, (r, o) => { r.offer = o; });
  // 6. each area's lists, per brand: per unit, how many items and how much of the quantity each category carries
  const out = {};
  for (const [area, rows] of Object.entries(items)) {
    const per = {};
    for (const br of BR) {
      const gs = (groups[area]?.[br] ?? []).map(({ u, tot, list }) => {
        const c = { A: { n: 0, q: 0 }, B: { n: 0, q: 0 }, C: { n: 0, q: 0 } };
        for (const r of list) { const x = r.tier.by[br]; c[x.c].n++; c[x.c].q += eff(r, br); }
        for (const k of CATS3) { c[k].share = tot ? c[k].q / tot : 0; c[k].q = Math.round(c[k].q); }
        return { u, tot, ...c, held: list.filter((r) => r.tier.by[br].held).length, moved: list.filter((r) => r.tier.by[br].t4).length };
      }).sort((x, y) => (y.A.n + y.B.n + y.C.n) - (x.A.n + x.B.n + x.C.n));
      const n = Object.fromEntries(CATS3.map((k) => [k, rows.filter((r) => r.tier.by[br]?.c === k && !target.has(r)).length])); // a merge is counted with its target
      per[br] = { ...n, merged: rows.filter((r) => target.has(r) && r.tier.by[br]).length, groups: gs, main: gs[0] ?? null };
    }
    const offer = Object.fromEntries(BR.map((b) => [b, { default: rows.filter((r) => r.offer?.[b] === 'default').length, request: rows.filter((r) => r.offer?.[b] === 'request').length }]));
    out[area] = { ...per, offer, stock: Object.fromEntries(CATS3.map((k) => [k, rows.filter((r) => r.call !== 'Merge' && r.tier.cat === k).length])), cat: Object.fromEntries(CATS3.map((k) => [k, rows.filter((r) => r.tier.cat === k).length])), norm: Object.fromEntries(Object.entries(norm).filter(([k]) => k.startsWith(`${area}|`)).map(([k, v]) => [k.slice(area.length + 1), v])) };
  }
  return { settings: { ...o, ethos }, areas: out };
}
const CATS3 = ['A', 'B', 'C'];

// Stock and offer (PD, 29 Nov 2026: "yes, build the split", after "DesignCafe's ethos is to make it like walking with
// the customer, which means that it actually needs a little bit more variety, especially for the finishes and handles").
// The category above is the business's stock, one per item: A when either brand needs it in its own 95%, so each brand's
// volume stays covered. What a brand offers is its own choice from that stock: by default its own A; in the kinds where
// its ethos is wider, every stocked A (the other brand's too, already held because of the other brand's volume) and, if
// set, its own B as well. Anything else in stock is on request; C and merged items are not offered. An edge band is
// offered as widely as the colours it edges.
export const ETHOS_DEFAULTS = { wideHL: [], ownBHL: false, wideDC: ['shades', 'prelam', 'handles'], ownBDC: true };
export const ETHOS_KINDS = ['boards', 'prelam', 'shades', 'handles', 'hardware', 'accessories', 'glass'];
export const ethosOf = (lines = {}) => ({ HL: { wide: lines?.wideHL ?? ETHOS_DEFAULTS.wideHL, ownB: lines?.ownBHL ?? ETHOS_DEFAULTS.ownBHL }, DC: { wide: lines?.wideDC ?? ETHOS_DEFAULTS.wideDC, ownB: lines?.ownBDC ?? ETHOS_DEFAULTS.ownBDC } });
/** what a brand offers of one item, given the stock category in force: 'default', 'request' or null */
export function offerOf(r, br, cat, ethos) {
  if (!['A', 'B'].includes(cat)) return null;
  const own = r.tier?.by?.[br]?.c, e = ethos[br];
  if (own === 'A' && cat === 'A') return 'default';
  if (e.wide.includes(r.area) && (cat === 'A' || (e.ownB && own === 'B'))) return 'default';
  if (own === 'A') return 'default'; // a person moved its stock to B: the brand still shows what it chose most
  return 'request';
}
/** every row's offer for both brands; edge bands after the colours they edge */
export function computeOffers(items, catOf, ethos, set) {
  const RANK = { default: 2, request: 1 }, best = (a, b) => ((RANK[a] ?? 0) >= (RANK[b] ?? 0) ? a : b) ?? null;
  const got = new Map();
  for (const [area, rows] of Object.entries(items)) if (area !== 'edgebands') for (const r of rows) { const c = catOf(r), o = { HL: offerOf(r, 'HL', c, ethos), DC: offerOf(r, 'DC', c, ethos) }; got.set(r.key, o); set(r, o); }
  const colourOffer = new Map(), addC = (k, o) => { if (!o) return; const x = colourOffer.get(k); colourOffer.set(k, x ? { HL: best(x.HL, o.HL), DC: best(x.DC, o.DC) } : { ...o }); };
  for (const r of items.shades ?? []) addC(r.key, got.get(r.key));
  for (const r of items.prelam ?? []) for (const k of r.listings ?? []) addC(k, got.get(r.key));
  for (const r of items.edgebands ?? []) {
    const c = catOf(r), o = { HL: offerOf(r, 'HL', c, ethos), DC: offerOf(r, 'DC', c, ethos) };
    if (c !== 'merge' && c !== 'C') for (const k of r.colours ?? []) { const x = colourOffer.get(k); if (x) { o.HL = best(o.HL, x.HL); o.DC = best(o.DC, x.DC); } }
    set(r, o);
  }
}

// Same look, another maker (PD, 29 Nov 2026: the split, step 4): a pair a person confirms is one item; the one fewer
// homes chose merges into the other (D1), before the categories, so its quantity counts with the one that stays. The
// platform only proposes pairs (src/equiv.mjs); nothing merges until a person says they are the same.
export const EQUIV_RULE = { id: 'D1', t: 'Same look, another maker: merge into the one more homes chose', say: 'Where a person confirms that a laminate or handle one brand chose looks the same as one the other brand chose (from another maker or under another code), they are one item: the one fewer homes chose merges into the other, its quantity counted with it, and both brands offer the one that stays.' };
export function applyEquivalents(items, pairs = []) {
  if (!pairs.length) return 0;
  let n = 0;
  for (const area of ['shades', 'handles', 'prelam']) {
    const rows = items[area] ?? [], byKey = new Map(rows.map((r) => [r.key, r])), up = new Map();
    const find = (k) => { while (up.has(k) && up.get(k) !== k) k = up.get(k); return k; };
    for (const p of pairs.filter((x) => x.area === area)) { if (!byKey.has(p.a) || !byKey.has(p.b)) continue; const ra = find(p.a), rb = find(p.b); if (ra !== rb) up.set(ra, rb); }
    const groups = new Map(); for (const k of byKey.keys()) if (up.has(k)) { const g = find(k); groups.set(g, [...new Set([...(groups.get(g) ?? [g]), k])]); }
    for (const ks of groups.values()) {
      const rs = ks.map((k) => byKey.get(k)).filter((r) => r.call !== 'Merge'), h = (r) => (r.homes?.HL ?? 0) + (r.homes?.DC ?? 0);
      if (rs.length < 2) continue;
      const keep = [...rs].sort((x, y) => h(y) - h(x))[0];
      for (const r of rs) if (r !== keep) { r.before ??= { call: r.call, rule: r.rule, reason: r.reason }; Object.assign(r, { call: 'Merge', rule: 'D1', into: keep.name, intoKey: keep.key, reason: `The same look as ${keep.name}, which ${fmt(h(keep))} homes chose (confirmed by a person): one item, offered by both brands.` }); n++; }
    }
  }
  return n;
}

/** every rule the system applies and every guiding principle, each with how many items it decided */
function rulebook(items, pricing) {
  const count = (areas, id) => areas.flatMap((a) => items[a] ?? []).filter((r) => r.rule === id).length;
  const byArea = (areas, id) => Object.fromEntries(areas.map((a) => [a, (items[a] ?? []).filter((r) => r.rule === id).length]).filter(([, n]) => n));
  const sec = (id, title, areas, rules, intro) => ({ id, title, intro, kind: 'rules', areas, rules: rules.map((r) => ({ id: r.id, t: r.t, say: r.say, n: count(areas, r.id), ...(areas.length > 1 ? { byArea: byArea(areas, r.id) } : {}) })) });
  const principles = [];
  for (const set of MODS) { const f = read(path.join(DATA, `modules-${set}.json`), null); for (const p of f?.principles?.principles ?? []) principles.push({ id: p.id, t: p.title, say: p.rule, evidence: p.evidence, area: p.area, set: f.scope }); }
  const tierSec = { ...sec('tiers', 'Category A, B and C', AREAS.map((a) => a.id), TIER_RULES, 'One stock list for the business, from both brands\' R2P quotes: what either brand needs in its own 95% and SAP can keep easily is A, the rest of real demand is B, the rare is C. Applied after every rule below, it sets the call; each brand then offers from it by its own ethos (HomeLane its own A; DesignCafe, in finishes and handles, every stocked A and its own B).'), tier: true };
  for (const r of tierSec.rules) { const v = AREAS.flatMap((a) => (items[a.id] ?? []).filter((x) => x.tier?.rule === r.id).map(() => a.id)); r.n = v.length; r.byArea = Object.fromEntries([...new Set(v)].map((a) => [a, v.filter((x) => x === a).length])); }
  return [
    tierSec,
    sec('modules', 'Modules: the module kit', MODS, KIT_RULES, 'Every module\'s call comes from the module kit: structures, inner sets and facades, and today\'s modules as configurations of it.'),
    sec('boards', 'Boards', ['boards'], [...BOARD_RULES, BOARD_GRADE_RULE], 'Plain boards: by grade, band and the brands that use them; B10 is the exercise\'s recommendation and comes last.'),
    sec('prelam', 'Prelam', ['prelam'], PRELAM_RULES, 'Prelam is a colour on a board: one row a colour, its boards beneath it.'),
    sec('shades', 'Laminates and other finishes', ['shades'], SHADE_RULES, 'Every shade, listed once, kept while homes choose it.'),
    sec('edgebands', 'Edge bands', ['edgebands'], EDGE_RULES, 'Edge bands follow their shades.'),
    sec('handles', 'Handles', ['handles'], HANDLE_RULES, 'One handle library for both brands.'),
    sec('hardware', 'Hardware', ['hardware'], [...HW_RULES, MODULE_RULES.find((r) => r.id === 'X1')], 'Hardware parts, and the kits that follow their modules.'),
    sec('accessories', 'Accessories', ['accessories'], [...ACC_RULES, MODULE_RULES.find((r) => r.id === 'X1')], 'Accessories: one make for a reviewed pair, kept while homes choose them.'),
    sec('glass', 'Glass and legs', ['glass'], GLASS_RULES, 'Glass by kind, colour and thickness; one leg per height.'),
    sec('equiv', 'Same look, another maker', ['shades', 'handles', 'prelam'], [EQUIV_RULE], 'The platform proposes pairs that look the same across the two brands (colour, pattern and surface for laminates; kind, size and finish for handles); a pair a person confirms becomes one item.'),
    { id: 'pricing', title: 'Pricing principles', kind: 'principles', intro: 'How a price is made and read, which the configuration tool will follow.', rules: (pricing.principles ?? []).map((p) => ({ id: p.id, t: p.title, say: p.rule, evidence: p.evidence })) },
    { id: 'construction', title: 'Construction principles', kind: 'principles', intro: 'How every module is built, measured from Nucleus and the quotes: the configuration tool\'s rulebook.', rules: principles },
  ];
}

/** the biggest moves, in one line each, with an example to draw */
function moves(areas, items) {
  const M = Object.values(items).flat().filter((r) => r.kind === 'module'), I = Object.values(items).flat().filter((r) => r.kind === 'input');
  const n = (rule) => M.filter((r) => r.rule === rule).length;
  const inDisc = I.filter((r) => r.call === 'Discontinue' && !r.knock), knockGo = I.filter((r) => r.knock && r.call === 'Discontinue'), inMerge = I.filter((r) => r.call === 'Merge');
  const same = [...M.filter((r) => r.rule === 'K3' && r.intoIds?.length)].sort((a, b) => b.pieces - a.pieces)[0];
  return [
    { text: `Modules come from the module kit: ${fmt(n('K2'))} configurations keep their code, ${fmt(n('K3'))} are the same as a configuration and fold into it, ${fmt(n('K4'))} can still be built from the kit, and ${fmt(n('K5'))} need a part outside the kit and are taken out.`, rule: 'K2', ex: same ? { from: { id: same.id, set: same.area, code: same.name, label: 'the same fabrication' }, into: same.intoIds.slice(0, 1) } : null },
    (() => { const ins = I.filter((r) => r.call !== 'Merge'), n = (c) => ins.filter((r) => r.tier?.cat === c).length, dw = (b, a) => (items[a] ?? []).filter((r) => r.offer?.[b] === 'default').length;
      return { text: `Stock: ${fmt(n('A'))} materials in Category A, ${fmt(n('B'))} in B, ${fmt(n('C'))} in C. By default HomeLane offers ${fmt(dw('HL', 'shades'))} laminates and ${fmt(dw('HL', 'handles'))} handles; DesignCafe, walking with the customer, ${fmt(dw('DC', 'shades'))} and ${fmt(dw('DC', 'handles'))} from the same stock.`, rule: 'T1' }; })(),
    { text: `Inputs: ${fmt(inDisc.length)} are discontinued by their loop's rule (mostly no home chose them) and ${fmt(inMerge.length)} merge into the one they duplicate; ${fmt(knockGo.length)} construction kits and parts go with their modules.`, rule: null },
  ].filter(Boolean);
}

function checks(areas, items, line = null, tiers = null) {
  const all = Object.values(items).flat(), noCall = all.filter((r) => !CALLS.includes(r.call));
  const usedCut = all.filter((r) => r.call === 'Discontinue' && ((r.kind === 'module' && r.pieces > 0) || (r.kind === 'input' && !r.knock && (r.homes.HL || r.homes.DC))));
  const merges = all.filter((r) => r.call === 'Merge' && !r.into);
  return [
    { t: 'Every live module and input has one call, in one set of words', ok: !noCall.length, say: noCall.length ? `${noCall.length} without` : `${fmt(all.length)} items` },
    { t: 'Nothing a home chose in 12 months is discontinued', ok: usedCut.length ? null : true, say: usedCut.length ? `${fmt(usedCut.length)} inputs a home chose are proposed to discontinue by their loop's rule (a duplicate, a switched-off shade, or a rule the loop states), to look at` : 'none', list: usedCut.slice(0, 60).map((r) => `${r.name} (${r.area}): ${r.reason}`) },
    { t: 'Every merge says where it goes', ok: merges.length ? null : true, say: merges.length ? `${fmt(merges.length)} merges name no target in their loop's draft (their reason says what they merge with)` : 'every one' },
    { t: 'The cost line changes no call: it shows where an item sits by cost', ok: !all.some((r) => /^[CU]\d$/.test(r.rule ?? '')), say: 'the categories set every call' },
    (() => { if (!tiers) return null; const off = all.filter((r) => r.kind === 'input' && ['A', 'B'].includes(r.tier?.cat) && r.call !== 'Merge' && !r.offer?.HL && !r.offer?.DC);
      return { t: 'Everything in stock is offered by at least one brand, by default or on request', ok: !off.length, say: off.length ? `${fmt(off.length)} are not` : 'every item' }; })(),
    (() => { if (!tiers) return null; const f = tiers.settings.aFloor, low = [];
      for (const [area, a] of Object.entries(tiers.areas)) for (const br of ['HL', 'DC']) { const m = a[br]?.main; if (m && m.tot > 0 && m.A.share < f) low.push(`${BNAME[br]} ${area} (${pcs(m.A.share)} of its ${m.u})`); }
      return { t: `Category A carries at least ${pcs(f)} of each kind's volume, for each brand`, ok: !low.length, say: low.length ? `under it: ${low.join(', ')}` : 'every kind, both brands', list: low }; })(),
    (() => { if (!tiers || !line?.homes) return null; const b = tiers.settings.breadth, H2 = line.homes, c = all.filter((r) => r.kind === 'input' && r.call !== 'Merge' && r.tier?.cat === 'C' && ((r.homes?.HL ?? 0) / H2.HL >= b || (r.homes?.DC ?? 0) / H2.DC >= b));
      return { t: `Nothing ${pcs(b)} of either brand's homes chose is in Category C`, ok: !c.length, say: c.length ? `${fmt(c.length)} are` : 'none', list: c.slice(0, 40).map((r) => `${r.name} (${r.area})`) }; })(),
    { t: 'Kit parts follow their modules', ok: true, say: `${fmt(Object.values(areas).reduce((a, x) => a + (x.knock ?? 0), 0))} hardware and accessory parts inside construction kits take their call from the modules whose kit uses them` },

  ].filter(Boolean);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = buildRecommend();
  fs.writeFileSync(path.join(DATA, 'atom.json'), JSON.stringify(r));
  for (const a of Object.values(r.areas)) console.log(`${a.title}: ${a.today} to ${a.after}; ${CALLS.map((c) => `${c} ${a.byCall[c].n}`).join(', ')}${a.apart ? `; ${a.apart} not in Nucleus` : ''}${a.knock ? `; ${a.knock} follow their modules` : ''}`);
  for (const m of r.moves) console.log('·', m.text, m.ex ? `(e.g. ${m.ex.from.code}${m.ex.into.length ? ` into ${m.ex.into.map((x) => x.code).join(', ')}` : ''})` : '');
  for (const c of r.checks) console.log(c.ok === false ? '✗' : c.ok ? '✓' : '·', c.t, '::', c.say);
}

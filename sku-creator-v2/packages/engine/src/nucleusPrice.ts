// Pricing a library module as Nucleus does (N9, PD 6 Nov 2026: price is Nucleus's selling price; each item's defaults
// until something is chosen). Two steps, so the bill is the same whoever states the configuration:
//   - nucleusChoice: what a V2 setting (its shades, board, handle, hinge and product) is in Nucleus's terms, by the
//     price version's Nucleus layer (nx.price.* rules: the carcass colour, the front's core, face, backing laminate and
//     band, the hinge, handle and leg, the product);
//   - nucleusBill: the module at a size, in that configuration, as quantities on rate keys (Nucleus's base prices in the
//     version) and a markup class (the module's markup under its product in the city). A panel is its core (and, on a
//     front, its two laminates) x markup x sq ft, plus its edge band, rounded once; a hardware line is unmarked and
//     rounded on its own (Nucleus BOQ System doc; Detail_Pricing.csv).
// The stage's own bill (@v2/nucleus boq) states its configuration in Nucleus's ids and prices with the same nucleusBill,
// so V2's price and the stage's agree wherever the data agrees.
import { evalFormula, hingesFor, sectionOf } from '@v2/geometry';
export { sectionOf };
import { SQFT_PER_SQM } from './nucleus.ts';
import type { ClassPolicy, Policy, Quantity } from './types.ts';

/** A face on a front: its rate key, its Nucleus finish type, its laminate's thickness and its band's rate key. */
export interface NucleusFace { key: string; ft: number; thk: number; band: string | null; name?: string }

/** The price version's Nucleus layer (policy rows of layer 'nucleus', '<map>:<id>'). Bengaluru first. */
export interface NucleusPricing {
  city: string;
  source: string;
  /** a module's markup under a product, '<module>|<product>', Nucleus's in the city (999 and the held ones left out) */
  markups: Record<string, number>;
  /** HomeLane's products: name and the legs it offers, by their height */
  products: Record<string, { name: string; legs?: { id: number; height: number }[] }>;
  /** a module Nucleus merged into its twin: priced under the twin's products and markups (nx.price.alias) */
  aliases: Record<string, number>;
  /** a module V2 builds from that Nucleus no longer sells for HomeLane, and why (nx.price.gone) */
  gone: Record<string, string>;
  /** the core a carcass panel is cut from, '<carcass core>|<colour>|<panel type>' (Nucleus's panel core selection, newest first) */
  select: Record<string, { cmid: number; colour: string; thk: number; band: number | null }>;
  /** a board in a colour at a thickness, '<core>|<colour>|<mm>': its rate key and its own band */
  boards: Record<string, { key: string; band: number | null }>;
  /** a board at a thickness in its lowest priced colour, '<core>|<mm>' (nx.shadow.thickness) */
  lowest: Record<string, { key: string; band: number | null; colour: string }>;
  /** rate keys: an edge band, a hardware part, a handle, a leg (by Nucleus's id) */
  bands: Record<string, string>;
  parts: Record<string, string>;
  handles: Record<string, string>;
  legs: Record<string, string>;
  /** a part by its make and maker's code, '<make>|<code>': the rate of a part V2 names (an item's own hinge) */
  models: Record<string, string>;
  /** a V2 board's prelaminated carcass core: the colours Nucleus makes it in, and the one its base rate is */
  carcass: Record<string, { cmid: number; colours: string[]; common: string }>;
  /** a front's core by its face's finish type and V2's board, '<finish type>|<board>' (nx.price.front-core) */
  fronts: Record<string, { key: string | null; thk: number; band: string | null; name: string }>;
  /** a V2 shade's face, and a V2 finish's common one for a shade Nucleus does not make (nx.price.face) */
  shades: Record<string, NucleusFace>;
  finishes: Record<string, NucleusFace>;
  /** the laminate on a front's inside, by the carcass colour; '*' the one most cabinet laminates are (nx.price.back) */
  backs: Record<string, { key: string; thk: number; name: string }>;
  /** a drawer system (Nucleus's accessory), by its id: what it fits, the front types it goes behind, how many of
   *  HomeLane's modules offer it, its parts and its panels (nx.price.drawer) */
  accessories: Record<string, NucleusAccessory>;
  /** add GST on top of Nucleus's price (nx.price.gst): off, Nucleus's number is the price as it is, until the team says
   *  whether it carries GST */
  gst_on_top: boolean;
  /** a panel whose board Nucleus prices at no rate at its thickness: from the same board's rate at its nearest
   *  thickness, by the millimetre (nx.price.near-thickness; PD, 15 Nov 2026: "Nearest thickness"), said so as assumed.
   *  Off (or absent), such a panel has no price, as the dump has it (decisions 14 and 18). */
  near_thickness?: boolean;
  /** price a unit's own top in its shutter finish (a TV unit's, an HL Junior side table's), the W x D panel Nucleus makes
   *  apart from the module, as a front is priced: its core, both laminates and its band (nx.price.own-top; PD, 15 Nov
   *  2026: "the wooden tops are mostly calibrated and produced separately ... We need to keep that in mind") */
  own_top_priced?: boolean;
  /** a vanity's granite top, priced from the HomeLane Store's own items by the sq ft over the unit's width and its depth
   *  with the top's overhang (nx.price.vanity-top; PD, 15 Nov 2026: "yes, price the vanity tops too"): the stone and its
   *  installation (nosing, the basin's cut-out, polish). Absent, a vanity's top has no price, as Nucleus has none */
  vanity_top?: { material: string; install: string | null; overhang_mm: number } | null;
  /** the fixed choices and counts: the finish types a laminate front is, the reference hinge, the screws, the handles */
  fixed: {
    laminate_types: number[];
    /** every front finish type with a rule: whether it takes the inside laminate, and whether a Nucleus quote has proven
     *  it (laminate, by the B1S sample); a finish type on its own core is keyed '<ft>|*' in fronts (nx.price.front-own-core) */
    front_types?: Record<string, { back: boolean; proven: boolean; name: string }>;
    hinge: number; hinge_screw: number; screws_per_hinge: number; handle_screw: number; screws_per_handle: number;
    handle: Record<string, number>; leg: number; shutter_mm: number;
  };
  round_parts: number;
  round_to: number;
}

/** A drawer system: its name and make, the front heights and unit depths it fits, the front types it goes behind, how
 *  many of HomeLane's modules offer it, its parts' total at Nucleus's base (a tie-break), its parts and its panels. */
export interface NucleusAccessory {
  name: string; make: string; h: [number, number]; d: [number, number]; types: string[]; rank: number; parts_total: number;
  parts: { part: number; name: string; qty: number; formula?: string | null }[];
  panels: { name: string; type: string; thickness: number; w: string; h: string; d: string; qty: number }[];
}

/** A configuration in Nucleus's terms: rate keys, the carcass core and colour, the product. */
export interface NucleusChoice {
  product: number;
  carcass: { cmid: number; colour: string };
  front: { core: string | null; face: string; back: string | null; band: string | null; /** its core's thickness, mm */ thk?: number } | null;
  hinge: string | null; hinge_screw: string | null; screws_per_hinge: number;
  handle: string | null; handle_screw: string | null; screws_per_handle: number;
  leg: string | null;
  /** the make of the item's own drawer runners: its drawer system is that make's where one fits (nx.price.drawer) */
  drawer_make: string | null;
  /** a drawer system chosen (Nucleus's accessory id): behind each drawer front it fits, else the rule's, said so */
  drawer?: number | null;
}

/** The module as its bill reads it: Nucleus's id, rows, fronts, kit, and whether it is a Gola (handleless) unit. */
/** A wardrobe section's internal set (Nucleus's wardrobe internal sets): its panel rows and hardware, in the section's
 *  own width (the span its section's rows take at the module's size) */
export interface NucleusInternals {
  section: string; set: number; name: string;
  rows: { name: string; type: string; thickness: number; w: string; h: string; d: string; x?: string; leg?: boolean; core?: number | null }[];
  kit: { part: number; name: string; qty: number; formula?: string | null; placeholder?: boolean }[];
}
export interface NucleusModuleIn {
  id: number;
  panels: { name: string; type: string; thickness: number; w: string; h: string; d: string; x?: string; leg?: boolean; core?: number | null; section?: string | null }[];
  /** its wardrobe sections' internal sets (nx.internals) */
  internals?: NucleusInternals[];
  fronts: { name: string; type: string; w: string; h: string }[];
  kit?: { part: number; name: string; qty: number; formula?: string | null; placeholder?: boolean }[];
  /** the drawer systems it offers (Nucleus's accessories for it) */
  drawers?: number[];
  gola?: boolean;
  /** it carries a top in its shutter finish over rippers or an open box (a TV unit, an HL Junior side table: geometry's
   *  ownTopOf), which Nucleus makes as a part of its own; priced here when the layer says so (nx.price.own-top) */
  own_top_board?: boolean;
  /** a vanity's own 20 mm granite top over its rippers (geometry's ownTopOf: 'vanity'), priced when the layer says how
   *  (nx.price.vanity-top) */
  own_top_vanity?: boolean;
}

export const NX_FLAT = 'nx.flat';
/** a HomeLane Store item's class: its rate is the store's own selling price, marked up by nothing */
export const STORE_CLASS = 'store';
/** the rate key of a HomeLane Store item's selling price, read from homelanestore.com */
export const storeKey = (code: string) => `store.${code}`;
/** the markup class of a module under a product */
export const nxClass = (module: number, product: number) => `nx.m${module}.p${product}`;
const NX_CLASS = /^nx\.m(\d+)\.p(\d+)$/;

/** A class's policy: the version's own, or a Nucleus markup (stated outright, as Nucleus does) from its Nucleus layer. */
export function classPolicy(pol: Policy, cls: string): ClassPolicy | undefined {
  if (pol.classes[cls]) return pol.classes[cls];
  if (cls === STORE_CLASS) return { markup: 1, decided: "the HomeLane Store's own selling price (homelanestore.com)" };
  // GST on top of Nucleus's price only when the layer says so (nx.price.gst)
  const g = pol.nucleus?.gst_on_top ? 1 + pol.gst_pct / 100 : 1, plus = g === 1 ? '' : `, GST of ${pol.gst_pct}% on top`;
  if (cls === NX_FLAT && pol.nucleus) return { markup: g, decided: `Nucleus: edge band is stored marked up; hardware is unmarked${plus}` };
  const m = NX_CLASS.exec(cls);
  const mk = m && pol.nucleus?.markups[`${m[1]}|${m[2]}`];
  return mk ? { markup: mk * g, decided: `Nucleus's markup for module ${m![1]} under product ${m![2]} in ${pol.nucleus!.city}${plus}` } : undefined;
}

const lc = (s: string) => s.trim().toLowerCase();
const sqft = (a: number, b: number) => (a / 1000) * (b / 1000) * SQFT_PER_SQM;
const metres = (a: number, b: number) => Math.round((2 * (a + b)) / 1000 * 1000) / 1000;

/** A panel as the bill cuts it: its size from Nucleus's own formulas at the module's size, the rate keys of its core, its
 *  faces and its band (the Drawings' cut list and bill of materials, so what the factory cuts is what was priced). */
export interface NucleusCut {
  part: string; group: 'carcass' | 'back' | 'internals' | 'drawer' | 'front'; type: string;
  length: number; width: number; thickness: number | null;
  core: string | null; face?: string | null; back?: string | null; band: string | null; band_m: number;
  /** Nucleus's own id of its edge band (a carcass panel's, in its board's colour), for its SAP code */
  band_id?: number | null;
}

export interface NucleusBill {
  quantities: Quantity[]; missing: string[]; assumed: string[]; markup: number | null;
  /** the drawer system behind each drawer front, and whether it was chosen or the rule's */
  drawers: { front: string; id: number; name: string; chosen: boolean }[];
  /** every panel it cuts, as priced */
  cuts: NucleusCut[];
}

/** The thickness nearest `want` at which Nucleus prices a board, in any colour (the thicker on a tie), or null. */
const thicknessIndex = new WeakMap<object, Map<number, number[]>>();
export function nearestThickness(nx: NucleusPricing, cmid: number, want: number): number | null {
  let ix = thicknessIndex.get(nx.lowest);
  if (!ix) {
    ix = new Map();
    for (const k of Object.keys(nx.lowest)) { const [c, t] = k.split('|').map(Number); if (Number.isFinite(c) && Number.isFinite(t) && t > 0) (ix.get(c) ?? ix.set(c, []).get(c)!).push(t); }
    thicknessIndex.set(nx.lowest, ix);
  }
  const ts = ix.get(Number(cmid));
  if (!ts?.length) return null;
  return [...ts].sort((a, b) => Math.abs(a - want) - Math.abs(b - want) || b - a)[0];
}

/** A module's bill at a size, in a configuration: quantities on rate keys, a markup class for its panels. */
export function nucleusBill(m: NucleusModuleIn, size: { W: number; H: number; D: number; F?: number; S?: number; T?: number }, c: NucleusChoice, nx: NucleusPricing): NucleusBill {
  const qs: Quantity[] = [], missing: string[] = [], assumed: string[] = [], drawers: NucleusBill['drawers'] = [], cuts: NucleusCut[] = [];
  const mid = nx.aliases?.[m.id] ?? m.id;
  const markup = nx.markups[`${mid}|${c.product}`] ?? null;
  if (markup === null) missing.push(`no markup under product ${c.product} in ${nx.city}`);
  const cls = nxClass(mid, c.product);
  const vars = { W: size.W, H: size.H, D: size.D, T: size.T ?? 18, F: size.F ?? 100, S: size.S ?? 0 };
  const panel = (part: string, key: string, q: number, item: string) => qs.push({ key, qty: q, unit: 'sqft', group: 'Panel', item, class: cls, part });
  const band = (part: string, key: string, q: number) => qs.push({ key, qty: q, unit: 'm', group: 'Edge band', item: `${part}: edge band`, class: NX_FLAT, part });
  let hw = 0;
  const part = (key: string | null, q: number, item: string, unit = 'piece') => {
    if (!Number.isFinite(q) || q <= 0) return;
    if (!key) { missing.push(`${item}: no Nucleus price`); return; }
    qs.push({ key, qty: q, unit, group: 'Hardware', item, class: NX_FLAT, part: `hardware ${++hw}` });
  };

  // a carcass panel (a row, or a drawer system's bottom and back): its core as Nucleus picks it, and its band
  const colour = lc(c.carcass.colour);
  const carcassPanel = (r: { name: string; type: string; thickness: number; w: string; h: string; d: string; core?: number | null }, label = r.name, at: Record<string, number> = vars, group: NucleusCut['group'] = /back/i.test(r.type) && r.thickness < 12 ? 'back' : 'carcass') => {
    const v = [r.w, r.h, r.d].map((f) => (String(f ?? '').trim() === '' ? 0 : evalFormula(f, at as typeof vars)));
    if (v.some((x) => !Number.isFinite(x)) || v[0] <= 0 || v[1] <= 0 || v[2] <= 0) return;
    const [a, b] = [...v].sort((x, y) => y - x);
    const rname = label;
    const s = nx.select[`${c.carcass.cmid}|${colour}|${lc(r.type)}`];
    let core: { key: string; band: number | null } | undefined;
    if (s) core = nx.boards[`${s.cmid}|${lc(s.colour)}|${s.thk}`];
    else {
      // a row naming its own core is cut from it where it is priced at its thickness, else from the carcass board; in the
      // carcass colour, else the board's lowest priced colour there (nx.shadow.thickness)
      const own = r.core ?? c.carcass.cmid;
      for (const cmid of [...(r.core ? [r.core] : []), c.carcass.cmid]) {
        const exact = nx.boards[`${cmid}|${colour}|${r.thickness}`], alt = nx.lowest[`${cmid}|${r.thickness}`];
        if (exact) { core = exact; if (cmid !== own) assumed.push(`${rname}: its own core ${r.core} has no ${r.thickness} mm price; the carcass board`); break; }
        if (alt) { core = alt; assumed.push(`${rname}: ${r.thickness} mm in ${alt.colour}${cmid !== own ? `, the carcass board (its own core ${r.core} has no price)` : ", its board's colour at that thickness"}`); break; }
      }
    }
    // none at its thickness: the same board at its nearest thickness Nucleus prices, by the millimetre (nx.price.near-thickness)
    let perMm = 1;
    if (!core && nx.near_thickness) {
      const want = s ? s.thk : r.thickness;
      for (const cmid of s ? [s.cmid] : [...(r.core ? [r.core] : []), c.carcass.cmid]) {
        const t = nearestThickness(nx, cmid, want);
        if (t == null) continue;
        const col = s ? lc(s.colour) : colour;
        core = nx.boards[`${cmid}|${col}|${t}`] ?? nx.lowest[`${cmid}|${t}`];
        perMm = want / t;
        assumed.push(`${rname}: no ${want} mm rate for board ${cmid}; its ${t} mm rate x ${want}/${t} (nx.price.near-thickness)`);
        break;
      }
    }
    if (!core) { missing.push(`${rname}: no ${s ? `${s.thk} mm` : `${r.thickness} mm`} core rate${r.core ? ` for its own core ${r.core}` : ''}`); return; }
    panel(rname, core.key, sqft(a, b) * perMm, perMm === 1 ? `${rname}: core` : `${rname}: core (its board's nearest thickness, x ${Math.round(perMm * 1000) / 1000})`);
    const back = /back/i.test(r.type) && r.thickness < 12;
    const eb = s?.band ? s.band : back ? null : core.band;
    const bk = eb ? nx.bands[eb] ?? null : null;
    if (eb) { if (bk) band(rname, bk, metres(a, b)); else missing.push(`${rname}: edge band ${eb} has no price`); }
    cuts.push({ part: rname, group, type: r.type, length: Math.round(a), width: Math.round(b), thickness: s?.thk ?? r.thickness, core: core.key, band: bk, band_m: bk ? metres(a, b) : 0, band_id: bk ? eb : null });
  };
  for (const r of m.panels) if (!r.leg) carcassPanel(r);
  // its legs
  const legs = m.panels.filter((r) => r.leg).length;
  if (legs) part(c.leg, legs, 'Legs');
  // its kit, part by part
  for (const k of m.kit ?? []) {
    // a placeholder runner is priced as the dump prices it, ₹0.01 (PD, 6 Nov 2026, 1a), and said so
    if (k.placeholder) { if (!nx.parts[k.part]) { missing.push(`${k.name}: a Nucleus placeholder with no price`); continue; } assumed.push(`${k.name}: Nucleus's placeholder price (₹0.01), as the dump prices it`); }
    part(nx.parts[k.part] ?? null, k.formula ? evalFormula(k.formula, vars) : k.qty, k.name);
  }
  // a wardrobe's internals: each section's set, its panels as carcass panels and its hardware, in the section's own width
  for (const ins of m.internals ?? []) {
    const at = { ...vars, W: sectionOf(m.panels, ins.section, vars).w };
    for (const r of ins.rows) if (!r.leg) carcassPanel(r, `${ins.section} internals (${ins.name}): ${r.name}`, at, 'internals');
    for (const k of ins.kit) { if (k.placeholder && nx.parts[k.part]) assumed.push(`${k.name}: Nucleus's placeholder price (₹0.01), as the dump prices it`); part(nx.parts[k.part] ?? null, k.formula ? evalFormula(k.formula, at) : k.qty, `${ins.section} internals (${ins.name}): ${k.name}`); }
  }
  // its fronts: core and both laminates by the sq ft, the band round each, hinges and a handle where it has them
  for (const f of m.fronts) {
    if (/^ns$/i.test(f.type) || /no shutter/i.test(f.name)) continue;
    const w = evalFormula(f.w, vars), h = evalFormula(f.h, vars);
    if (!(w > 0 && h > 0)) continue;
    if (!c.front) { missing.push(`${f.name}: no Nucleus front for its finish`); continue; }
    const q = sqft(w, h);
    if (c.front.core) panel(f.name, c.front.core, q, `${f.name}: core`);
    panel(f.name, c.front.face, q, `${f.name}: face laminate`);
    if (c.front.back) panel(f.name, c.front.back, q, `${f.name}: inside laminate`);
    if (c.front.band) band(f.name, c.front.band, metres(w, h));
    cuts.push({ part: f.name, group: 'front', type: f.type, length: Math.round(Math.max(w, h)), width: Math.round(Math.min(w, h)), thickness: c.front.thk ?? null, core: c.front.core, face: c.front.face, back: c.front.back, band: c.front.band, band_m: c.front.band ? metres(w, h) : 0 });
    const hinged = /shutter/i.test(f.name) && !/drawer|flap|lift|sliding|filler|panel/i.test(f.name);
    if (hinged) {
      const n = hingesFor(h, w);
      part(c.hinge, n, `${f.name}: hinges`);
      part(c.hinge_screw, c.screws_per_hinge * n, `${f.name}: hinge screws`);
    }
    if (c.handle && !m.gola && !/filler|panel|push/i.test(f.name)) {
      part(c.handle, 1, `${f.name}: handle`);
      part(c.handle_screw, c.screws_per_handle, `${f.name}: handle screws`);
    }
    // a drawer front of a module that offers drawer systems takes one: of the item's runner make where one fits its height
    // and the unit's depth, else the one HomeLane's modules offer most, then Nucleus's first (nx.price.drawer; no price
    // decides it, so a consumer with no costs picks the same); its parts and its panels. A module that offers none has its
    // runners in its own kit.
    const offered = (m.drawers ?? []).map((id) => ({ id, a: nx.accessories?.[id] })).filter((x) => x.a && x.a.types.includes(f.type));
    if (/DF$/i.test(f.type) && (m.drawers ?? []).length) {
      const fits = offered.filter((x) => h >= x.a!.h[0] && h <= x.a!.h[1] && vars.D >= x.a!.d[0] && vars.D <= x.a!.d[1]);
      const mk = c.drawer_make ? lc(c.drawer_make) : null;
      const ruled = fits.sort((x, y) => Number(lc(y.a!.make) === mk) - Number(lc(x.a!.make) === mk) || y.a!.rank - x.a!.rank || x.id - y.id)[0];
      // one chosen goes behind every drawer front it fits; where it doesn't, the rule's, said so
      const chosen = c.drawer != null ? fits.find((x) => x.id === c.drawer) : undefined;
      const pick = chosen ?? ruled;
      if (!pick) { missing.push(`${f.name}: no Nucleus drawer system fits a ${Math.round(h)} mm front in a ${vars.D} mm deep unit`); continue; }
      const a = pick.a!;
      if (c.drawer != null && !chosen) assumed.push(`${f.name}: ${nx.accessories?.[c.drawer]?.name ?? `drawer system ${c.drawer}`} does not fit a ${Math.round(h)} mm front in a ${vars.D} mm deep unit; ${a.name}`);
      else if (!chosen && mk && lc(a.make) !== mk) assumed.push(`${f.name}: no ${c.drawer_make} drawer system fits; ${a.name}`);
      drawers.push({ front: f.name, id: pick.id, name: a.name, chosen: !!chosen });
      for (const x of a.parts) part(nx.parts[x.part] ?? null, x.formula ? evalFormula(x.formula, vars) : x.qty, `${f.name}: ${a.name}: ${x.name}`);
      for (const p of a.panels) for (let i = 0; i < (p.qty || 1); i++) carcassPanel(p, `${f.name}: ${p.name}${p.qty > 1 ? ` ${i + 1}` : ''}`, vars, 'drawer');
    }
  }
  // its own top, made apart from the module (nx.price.own-top): a W x D panel in the front's build
  if (m.own_top_board && nx.own_top_priced) {
    const name = 'Own top';
    if (!c.front) missing.push(`${name}: no Nucleus front for its finish`);
    else {
      const q = sqft(vars.W, vars.D);
      if (c.front.core) panel(name, c.front.core, q, `${name}: core`);
      panel(name, c.front.face, q, `${name}: face laminate`);
      if (c.front.back) panel(name, c.front.back, q, `${name}: under laminate`);
      if (c.front.band) band(name, c.front.band, metres(vars.W, vars.D));
      cuts.push({ part: name, group: 'front', type: 'TOP', length: Math.round(Math.max(vars.W, vars.D)), width: Math.round(Math.min(vars.W, vars.D)), thickness: c.front.thk ?? null, core: c.front.core, face: c.front.face, back: c.front.back, band: c.front.band, band_m: c.front.band ? metres(vars.W, vars.D) : 0 } as NucleusCut);
    }
  }
  // a vanity's granite top (nx.price.vanity-top): the store's stone and its installation, by the sq ft
  if (m.own_top_vanity && nx.vanity_top?.material) {
    const vt = nx.vanity_top, q = sqft(vars.W, vars.D + (vt.overhang_mm ?? 0));
    qs.push({ key: storeKey(vt.material), qty: q, unit: 'sqft', group: 'Bought', item: 'Vanity top: granite, the HomeLane Store\'s rate per sq ft', class: STORE_CLASS, part: 'Vanity top' });
    if (vt.install) qs.push({ key: storeKey(vt.install), qty: q, unit: 'sqft', group: 'Bought', item: 'Vanity top: installed, nosing and the basin\'s cut-out, the HomeLane Store\'s rate per sq ft', class: STORE_CLASS, part: 'Vanity top' });
  }
  return { quantities: qs, missing, assumed, markup, drawers, cuts };
}

/** What an item's setting is in Nucleus's terms, by the version's Nucleus layer, or why it cannot be (nx.price.none). */
export function nucleusChoice(
  it: {
    module: { id: number; gola?: boolean; product?: number | null };
    shutter: { shade: string | null; board: string | null } | null;
    carcass: { shade: string | null; board: string | null } | null;
    hinge: { make: string; part_no: string } | null;
    /** the make of its drawer runners, if it names one */
    runner?: { make: string } | null;
    handle: string; base_mm: number;
  },
  product: number | null | undefined,
  nx: NucleusPricing,
  vocab: { shades: { code: string; name: string; finish_code: string }[] },
): { choice: NucleusChoice | null; why: string | null; assumed: string[] } {
  const assumed: string[] = [];
  const no = (why: string) => ({ choice: null, why, assumed });
  if (nx.gone?.[it.module.id]) return no(`${nx.gone[it.module.id]} (nx.price.gone)`);
  const p = product ?? it.module.product ?? null;
  if (p == null) return no('no product to price it under (nx.price.product)');
  if (!(`${nx.aliases?.[it.module.id] ?? it.module.id}|${p}` in nx.markups)) return no(`no Nucleus markup for it under ${nx.products[p]?.name ?? `product ${p}`} in ${nx.city}`);
  const shade = new Map(vocab.shades.map((s) => [s.code, s]));
  // the carcass: the board's prelaminated core in the shade's colour, else the colour its base rate is (nx.price.carcass)
  const cb = it.carcass?.board ?? 'bwr-plywood', cc = nx.carcass[cb];
  if (!cc) return no(`no Nucleus carcass on ${cb}`);
  const cs = it.carcass?.shade ? shade.get(it.carcass.shade) : undefined;
  let colour = cs ? cc.colours.find((x) => lc(x) === lc(cs.name)) : undefined;
  if (!colour) { colour = cc.common; assumed.push(`carcass: ${cs ? `Nucleus makes no ${cs.name} on this board` : 'no shade chosen'}; priced as ${cc.common}`); }
  // the front: its face, its core, the laminate inside it and its band (nx.price.face, front-core, back, front-band)
  let front: NucleusChoice['front'] = null;
  if (it.shutter) {
    const s = it.shutter.shade ? shade.get(it.shutter.shade) : undefined;
    let face = s ? nx.shades[s.code] : undefined;
    if (!face && s) { face = nx.finishes[s.finish_code]; if (face) assumed.push(`front: ${s.name} is not a Nucleus shade; priced as its finish's common ${face.name ?? 'series'}`); }
    if (!face) return no(`no Nucleus price for ${s ? `${s.name} (${s.finish_code})` : 'a front with no shade'}`);
    const kind = nx.fixed.front_types?.[face.ft] ?? (nx.fixed.laminate_types.includes(face.ft) ? { back: true, proven: true, name: 'laminate' } : undefined);
    if (!kind) return no(`no Nucleus rule yet for a ${s?.finish_code ?? 'non-laminate'} front (nx.none)`);
    const core = nx.fronts[`${face.ft}|${it.shutter.board ?? 'bwr-plywood'}`] ?? nx.fronts[`${face.ft}|*`];
    if (!core) return no(`no Nucleus front core for ${s?.finish_code} on ${it.shutter.board}`);
    let back: { key: string; name: string } | null = null;
    if (kind.back) {
      back = nx.backs[lc(colour)] ?? nx.backs['*'] ?? null;
      if (back && !nx.backs[lc(colour)]) assumed.push(`front: no ${colour} cabinet laminate inside; priced as ${back.name}`);
    }
    if (!kind.proven) assumed.push(`front: ${/^[aeiou]/i.test(kind.name) ? 'an' : 'a'} ${kind.name} front by the dump's own rule (${core.name}${core.key ? '' : ', its board in the finish\'s price'}${kind.back ? ', a laminate inside' : ''}), not yet checked against a Nucleus quote`);
    front = { core: core.key, face: face.key, back: back?.key ?? null, band: face.band ?? core.band, thk: core.thk };
  }
  // the hinge: the item's own at Nucleus's base for the same part, else the reference hinge (nx.price.hinge)
  const ref = nx.parts[nx.fixed.hinge] ?? null;
  let hinge = it.hinge ? nx.models[`${lc(it.hinge.make)}|${lc(it.hinge.part_no)}`] ?? null : null;
  if (!hinge) { hinge = ref; if (it.hinge) assumed.push(`hinges: ${it.hinge.make} ${it.hinge.part_no} has no Nucleus price; priced as the reference hinge`); }
  // the handle: a bar or a knob is the one Nucleus's reference names for it (nx.price.handle)
  const hid = it.handle === 'none' ? null : nx.fixed.handle[it.handle] ?? null;
  if (it.handle !== 'none' && (hid == null || !nx.handles[hid])) return no(`no Nucleus handle for a ${it.handle} yet (nx.price.handle)`);
  // the leg: the product's at the plinth's height, else the reference leg (nx.price.leg)
  const offered = nx.products[p]?.legs ?? [];
  const leg = offered.length ? [...offered].sort((a, b) => Math.abs(a.height - it.base_mm) - Math.abs(b.height - it.base_mm) || a.id - b.id)[0].id : nx.fixed.leg;
  return {
    choice: {
      product: p, carcass: { cmid: cc.cmid, colour }, front,
      hinge, hinge_screw: nx.parts[nx.fixed.hinge_screw] ?? null, screws_per_hinge: nx.fixed.screws_per_hinge,
      handle: hid == null ? null : nx.handles[hid] ?? null, handle_screw: nx.parts[nx.fixed.handle_screw] ?? null, screws_per_handle: nx.fixed.screws_per_handle,
      leg: nx.legs[leg] ?? null, drawer_make: it.runner?.make ?? null,
    },
    why: null, assumed,
  };
}

/** The layer as a consumer with no costs gets it (a check pricing by selling rates, SpaceCraft's deployed build): the
 *  rules that make the quantities, never a markup or a price (each markup stands as 1, so where one exists still shows). */
export function nucleusShape(nx: NucleusPricing | undefined): NucleusPricing | undefined {
  if (!nx) return undefined;
  return {
    ...nx, markups: Object.fromEntries(Object.keys(nx.markups).map((k) => [k, 1])),
    accessories: Object.fromEntries(Object.entries(nx.accessories ?? {}).map(([k, a]) => [k, { ...a, parts_total: 0 }])),
  };
}

/** The Nucleus layer from a version's policy rows ('<map>:<id>' keys; 'general:<field>' for the rest). */
export function nucleusFromRows(rows: { key: string; value: unknown }[]): NucleusPricing | undefined {
  if (!rows.length) return undefined;
  const nx: Record<string, unknown> = { markups: {}, products: {}, aliases: {}, gone: {}, accessories: {}, gst_on_top: false, select: {}, boards: {}, lowest: {}, bands: {}, parts: {}, handles: {}, legs: {}, models: {}, carcass: {}, fronts: {}, shades: {}, finishes: {}, backs: {} };
  const MAP: Record<string, string> = { markup: 'markups', product: 'products', alias: 'aliases', gone: 'gone', accessory: 'accessories', select: 'select', board: 'boards', lowest: 'lowest', band: 'bands', part: 'parts', handle: 'handles', leg: 'legs', model: 'models', carcass: 'carcass', front: 'fronts', shade: 'shades', finish: 'finishes', back: 'backs' };
  for (const r of rows) {
    const i = r.key.indexOf(':'), kind = r.key.slice(0, i), id = r.key.slice(i + 1);
    if (kind === 'general') nx[id] = r.value;
    else if (MAP[kind]) (nx[MAP[kind]] as Record<string, unknown>)[id] = r.value;
  }
  return nx as unknown as NucleusPricing;
}

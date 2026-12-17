// A wardrobe's internals are part of the wardrobe (PD, 21 Oct 2026: "if I place a wardrobe in a location, that should
// contain the entire ext, internal carcase, and the internals ... all pre-lam. The pricing should be that combination of
// that entire thing ... Internals should only be a swap: if you don't like this internal, swap either this or this").
//
// Its bays are the spaces between its sides and partitions, over its bottom and under its top (a loft on it is a box of
// its own and has none). A bay holding only the library's loose shelves is open: it takes a fitting, hanging (a top
// shelf, a rail, a lower shelf), long hanging, shelves, or drawers with a shelf above, built by the internals' own
// generators (internals.ts) to the bay's size, on the carcass's pre-lam board, the loose shelves it replaces taken out.
// A bay the library module fits itself (drawers, a fixed shelf) is kept as it is built. Each open bay is a setting,
// bay_1, bay_2, ... (bayParameters): the wardrobe is built with its fittings once its version carries them, and only then,
// so a version approved without them builds as it was approved.
//
// Its price: the wardrobe's own price is for it with its default fittings (BAY_PLAN, as SpaceCraft fills a wardrobe
// nothing is said about); a swap adds or takes off the difference at the internals' rates. The metrics give both: what
// its fittings hold (int_board_sqft, int_rails, int_drawers) and how far they are from its defaults (the same, _swap).

import { partExtent, sqmmToSqft, type GeometryIR, type Part } from '../ir.js';
import type { Parameter, ParamValue } from '../types.js';
import { drawerBay, hangingBay, longHang, shelfBay } from './internals.js';
import { resolveParams } from './index.js';
import type { GeneratorDef, GeneratorOutput } from './types.js';

export type BayFitting = 'hanging' | 'long_hang' | 'shelves' | 'drawers';
export const BAY_FITTINGS: [BayFitting, string][] = [
  ['hanging', 'Hanging, a top and a lower shelf'], ['long_hang', 'Long hanging'], ['shelves', 'Shelves'], ['drawers', 'Drawers, a shelf above'],
];
const GEN: Record<BayFitting, GeneratorDef> = { hanging: hangingBay, long_hang: longHang, shelves: shelfBay, drawers: drawerBay };
/** A wardrobe nothing is said about: hanging beside shelves, round its bays (SpaceCraft's js/hl_complete.js HL_INTERNALS_PLAN). */
export const BAY_PLAN: BayFitting[] = ['hanging', 'shelves', 'shelves', 'hanging'];
/** The bay fittings' rates: pre-lam board by the sq ft, a hanging rail, a drawer on its runners, by the price rule
 *  (priceRule.ts, PD 21 Oct 2026): what each costs to make, by SKU Creator's costing of the 12 wardrobes fitted, times the
 *  woodwork's markup: a sq ft of fitting board (18 mm BWR, liner both faces, edging, fabrication), a drawer on its
 *  runners less its thinner boards counted in the sq ft, and a rail, each kept inside its window. */
export const BAY_RATES = { board_sqft: 0, rails: 0, drawers: 0 } as const; /* confidential: set in the price version, not in this public copy */

export interface Bay { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; open: boolean }
const MIN_W = 300, MIN_H = 1200;
/** a fitting's parts stand in their bay as a box of their own (CutSpec.module): not jointed to the carcass, and not the bay's own */
const BAY_BOX = 'bay';
const LOOSE = /^shelf$/i;

/** Its bays, left to right: open ones take a fitting; ones its own module fits (drawers, a fixed shelf) are kept. */
export function wardrobeBays(ir: GeometryIR): Bay[] {
  // (a loft is a box of its own; a fitting already in a bay, a box of its own too: it is what the bay holds, not its module's)
  const own = ir.parts.filter((p) => !p.context && p.cut && p.cut.module !== 'loft' && p.cut.module !== BAY_BOX && !/^loft/i.test(p.cut.name));
  const ex = (p: Part) => partExtent(p);
  const bottom = own.find((p) => p.cut!.group === 'carcass' && /^bottom$/i.test(p.cut!.name));
  const top = own.find((p) => p.cut!.group === 'carcass' && /^top$/i.test(p.cut!.name));
  if (!bottom || !top) return [];
  const y0 = ex(bottom).max[1], y1 = ex(top).min[1];
  if (y1 - y0 < MIN_H) return [];
  const verticals = own.filter((p) => p.cut!.group === 'carcass' && /side panel|partition/i.test(p.cut!.name) && ex(p).max[1] - ex(p).min[1] >= 0.8 * (y1 - y0))
    .map(ex).sort((a, b) => a.min[0] - b.min[0]);
  const backZ = Math.max(0, ...own.filter((p) => p.cut!.group === 'back' || /back panel/i.test(p.cut!.name)).map((p) => ex(p).max[2]));
  const out: Bay[] = [];
  for (let i = 0; i + 1 < verticals.length; i++) {
    const x0 = verticals[i].max[0], x1 = verticals[i + 1].min[0];
    if (x1 - x0 < MIN_W) continue;
    const z1 = Math.min(verticals[i].max[2], verticals[i + 1].max[2]);
    // what its module puts in it: only loose shelves, or nothing, and it is open
    const inside = own.filter((p) => { const e = ex(p); return ['shelf', 'drawer', 'carcass'].includes(p.cut!.group) && e.min[0] >= x0 - 1 && e.max[0] <= x1 + 1 && e.min[1] > y0 - 1 && e.max[1] < y1 + 1 && !/side panel|partition|^bottom$|^top$|back panel/i.test(p.cut!.name); });
    out.push({ x0, x1, y0, y1, z0: backZ, z1, open: inside.every((p) => p.cut!.group === 'shelf' && LOOSE.test(p.cut!.name)) });
  }
  return out;
}

/** Its open bays as settings, each its default fitting (BAY_PLAN), none for one with no open bay. */
export function bayParameters(ir: GeometryIR): Parameter[] {
  return wardrobeBays(ir).filter((b) => b.open).map((b, i) => ({
    key: `bay_${i + 1}`, label: `Bay ${i + 1} (${Math.round(b.x1 - b.x0)} mm)`, type: 'enum' as const, scope: 'sku' as const,
    options: BAY_FITTINGS.map(([value, label]) => ({ value, label })), default_value: BAY_PLAN[i % BAY_PLAN.length],
  }));
}

const fitting = (x: ParamValue | undefined, i: number): BayFitting =>
  (BAY_FITTINGS.some(([k]) => k === x) ? x : BAY_PLAN[i % BAY_PLAN.length]) as BayFitting;

/** A fitting built to a bay, on the carcass's pre-lam, moved into place; and what it holds. */
function fit(f: BayFitting, b: Bay) {
  const g = GEN[f];
  const ir = g.build({ params: { ...resolveParams(g.params), bay_w_mm: b.x1 - b.x0, bay_h_mm: b.y1 - b.y0, bay_d_mm: b.z1 - b.z0 }, dims: {} });
  const cx = (b.x0 + b.x1) / 2;
  const parts = ir.parts.filter((p) => !p.context).map((p): Part => ({
    ...p, at: [p.at[0] + cx, p.at[1] + b.y0, p.at[2] + b.z0],
    ...(p.slot ? { slot: 'carcass', slot2: undefined } : {}),
    ...(p.cut ? { cut: { ...p.cut, module: BAY_BOX } } : {}),
  }));
  return { parts, m: ir.metrics };
}

/** The wardrobe with its bays fitted as its settings say (bay_1 ...): its parts, metrics and notes. */
export function fitBays(out: GeneratorOutput, params: Record<string, ParamValue>): GeneratorOutput {
  const bays = wardrobeBays(out).filter((b) => b.open);
  if (!bays.length) return out;
  let parts = out.parts;
  const sum = { board_sqft: 0, rails: 0, drawers: 0 }, swap = { board_sqft: 0, rails: 0, drawers: 0 };
  let removed = 0;
  const notes: string[] = [];
  bays.forEach((b, i) => {
    // the library's loose shelves in it give way to its fitting
    parts = parts.filter((p) => {
      if (!p.cut || p.context || p.cut.group !== 'shelf' || !LOOSE.test(p.cut.name)) return true;
      const e = partExtent(p);
      const inBay = e.min[0] >= b.x0 - 1 && e.max[0] <= b.x1 + 1 && e.min[1] > b.y0 - 1 && e.max[1] < b.y1 + 1;
      if (inBay) { const s = [...p.size].sort((x, y) => y - x); removed += sqmmToSqft(s[0] * s[1]); }
      return !inBay;
    });
    const f = fitting(params[`bay_${i + 1}`], i), d = BAY_PLAN[i % BAY_PLAN.length];
    const got = fit(f, b), dflt = f === d ? got : fit(d, b);
    parts = [...parts, ...got.parts];
    for (const k of ['board_sqft', 'rails', 'drawers'] as const) { sum[k] += got.m[k] ?? 0; swap[k] += (got.m[k] ?? 0) - (dflt.m[k] ?? 0); }
    notes.push(`Bay ${i + 1}, ${Math.round(b.x1 - b.x0)} mm: ${BAY_FITTINGS.find(([k]) => k === f)![1].toLowerCase()}${f === d ? '' : ` (in place of ${BAY_FITTINGS.find(([k]) => k === d)![1].toLowerCase()})`}.`);
  });
  const r = (x: number) => Math.round(x * 10) / 10;
  return {
    ...out, parts,
    metrics: { ...out.metrics, int_bays: bays.length, int_board_sqft: r(sum.board_sqft), int_rails: sum.rails, int_drawers: sum.drawers,
      int_board_sqft_swap: r(swap.board_sqft), int_rails_swap: swap.rails, int_drawers_swap: swap.drawers, int_replaced_sqft: r(removed) },
    notes: [...(out.notes ?? []), ...notes],
  };
}

/** A version's settings fit bays: it carries bay_1 ... */
export const hasBaySettings = (params: Record<string, ParamValue>) => Object.keys(params).some((k) => /^bay_\d+$/.test(k));

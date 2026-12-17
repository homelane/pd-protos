// Indicative cost and price from what a SKU actually uses: the cut list's
// boards, faces, edge band, glass and profiles, and the hardware its drilling
// and parts call for, priced from a market rate card. Every line says which
// rate it used, so a buyer can replace market rates with procurement ones.
// This is an estimate for catalogue pricing, not a quote.

import type { CutList } from './cutlist.js';
import type { Drilling } from './drilling.js';
import type { GeometryIR } from './ir.js';
import { hungLoad, LOAD_SPEC } from './loads.js';
import type { PriceClass } from './types.js';

export type Tier = 'low' | 'typical' | 'high';

export interface Rate {
  label: string;
  unit: 'sqft' | 'm' | 'm3' | 'piece' | 'pair' | 'set' | 'sheet' | 'rft' | 'point' | 'window' | 'roll';
  low: number; typical: number; high: number;
  /** true when the sourced price already includes GST (it is taken out before costing) */
  gst_included?: boolean;
  sources: string[];
  /** how the number was arrived at, when it is not a straight quote */
  note?: string;
  /** an assumption until finance sets it, not a market quote */
  assumed?: boolean;
}

/** The margin a price must hold across the discounts given (PD, 13 Oct 2026): a floor, a target and a ceiling. */
export interface PricingPolicy { discount: { min: number; max: number }; margin: { floor: number; target: number; ceiling: number } }

export interface RateCard {
  id: string;
  title: string;
  compiled: string;
  /** the day an ingested card takes effect (rates/contract.ts); the built-in market card has none */
  effective_from?: string;
  gst_pct: number;
  /** boards by material code and thickness (mm), per sq ft, unfinished unless the material says pre-laminated */
  boards: Record<string, Record<number, Rate>>;
  /** surface per sq ft per face, by finish family */
  finishes: Record<string, Rate>;
  /** the inner face of a front, and both faces of a carcass board with a laminate/prelam finish */
  liner: Rate;
  edge_band: { thin: Rate; thick: Rate };
  hardware: Record<string, Rate>;
  /** natural stone slabs by kind (counters, wall cladding), per sq ft, material only */
  stone?: Record<string, Rate>;
  labour: { fabrication_sqft: Rate };
  /** packing, transport (per m3, both legs), installation and site consumables, by cabinet (_unit) or piece (_piece) */
  delivery?: Record<'packing_unit' | 'packing_piece' | 'transport_m3' | 'install_unit' | 'install_piece' | 'consumables_unit' | 'consumables_piece', Rate>;
  /** work a contractor does on site (false ceilings, paint, wallpaper, glass, wiring, fixing panels), at their market
   *  rate for material and labour: what it costs us (priceRule.ts) */
  site?: Record<string, Rate>;
  /** curtains and blinds made to measure: fabric by the metre, stitching, lining, rod or track, fitting (priceRule.ts) */
  soft?: Record<string, Rate>;
  /** getting a bought piece to the home and fitting it: delivery and assembly, an appliance's installation */
  bought?: Record<string, Rate>;
  pricing: {
    /** the woodwork's policy (the modular class's); kept for what reads one policy */
    policy?: PricingPolicy;
    /** each price class's policy (priceRule.ts): the discount every client gets on it (min), the deepest SpaceCraft gives
     *  to fit a budget (max), and the margin to hold there */
    classes?: Record<PriceClass, PricingPolicy & { decided: string }>;
    /** the offer, the one price version every app quotes by: each class's band in full on an order worth min_order or more
     *  at its default discounts, and at `below` of it under that */
    offer?: { min_order: number; below: number; decided: string };
    /** the design and project management fee: on the whole order's MRP (on: 'order'), pct of it (large_pct from large_from,
     *  if set), never past cap, and its discount; without `on`, a share of the woodwork's MRP */
    design_fee?: { on?: 'order'; pct: number; large_pct?: number; large_from?: number; cap?: number; discount: number; decided: string; assumed?: string };
    /** board bought over board cut: nesting and offcuts */
    wastage: number;
    /** material + fabrication to ex-GST selling price, by finish family; default under '*' */
    multiplier: Record<string, { low: number; typical: number; high: number }>;
    multiplier_sources: string[];
    /** market checks the result is compared against */
    benchmarks: {
      label: string; low: number; high: number; unit: 'rft' | 'unit' | 'front_sqft'; sources: string[];
      /** which units it compares with: type, width (±60 mm), drawers or shutters */
      match?: { type?: 'base' | 'wall' | 'tall'; width?: number; drawers?: [number, number]; shutters?: [number, number] };
    }[];
  };
}

export interface CostLine {
  group: 'Board' | 'Finish' | 'Edge band' | 'Hardware' | 'Profile' | 'Glass' | 'Fabrication' | 'Delivery';
  item: string;
  qty: number; unit: string; rate: number; amount: number;
  /** the quantity unrounded (V2, 4 Nov 2026): the engine prices quantities x rates to the paisa */
  qty_exact?: number;
  /** rate card key, so the line can be traced to its sources */
  rate_key: string;
  /** the price class it is marked up in, when not the piece's own (priceRule.ts: a TV wall's cove light is a service) */
  class?: PriceClass;
}

export interface Costing {
  card: string; tier: Tier;
  lines: CostLine[];
  material: number; fabrication: number;
  /** to make it: material + fabrication */
  cost: number;
  /** a cabinet, or a piece (a filler or panel: no back, nothing that opens, no shelf) that packs, travels and fits for less */
  kind: 'unit' | 'piece';
  /** to get it to the home and fit it: packing, transport, installation, consumables */
  deliver: number;
  /** its packed volume, and transport per m3 (both legs), so a made-to-measure size can carry its own transport */
  volume_m3: number; per_m3: number;
  /** made, delivered and fitted: the cost a margin is taken on */
  full: number;
  /** the list price (incl GST) that holds the policy's floor at its deepest discount, so every discount in the band lands
   *  inside the margin band */
  hold_mrp: number | null;
  multiplier: number; price_ex_gst: number; gst: number; mrp: number;
  /** MRP per running foot of width, for per-length pricing */
  per_rft: number | null;
  /** things the estimate could not price, and assumptions it made */
  gaps: string[]; assumptions: string[];
  check: { label: string; ok: boolean; detail: string } | null;
}

const SQFT_PER_SQM = 10.7639;
const round = (x: number, to = 1) => Math.round(x / to) * to;
const exGst = (r: Rate, tier: Tier, gst: number) => (r[tier] ?? r.typical) / (r.gst_included ? 1 + gst / 100 : 1);

/** "Chalk Board (Laminate)" -> "laminate"; "Frosty White / Walnut (Prelam)" -> "prelam" */
export function finishFamily(finish: string): string | null {
  const m = /\(([^)]+)\)\s*$/.exec(finish);
  if (!m) return null;
  const f = m[1].toLowerCase();
  // lacquered glass (a glass shutter's face, Saint-Gobain LG) costs as lacquered glass, not clear float glass
  if (/saint/.test(f) || (/glass/.test(f) && /lacquer/i.test(finish))) return 'glass-lacquered';
  if (/acrylic/.test(f)) return 'acrylic';
  if (/metallic|stainless/.test(f)) return 'metallic';
  if (/\bpu\b|paint|duco/.test(f)) return 'pu';
  if (/membrane/.test(f)) return 'membrane';
  if (/gloss/.test(f)) return 'high-gloss';
  if (/prelam/.test(f)) return 'prelam';
  if (/veneer/.test(f)) return 'veneer';
  if (/glass|lacquer|saint/.test(f)) return 'glass';
  if (/mirror/.test(f)) return 'mirror';
  if (/laminate|suede|textured|thermo/.test(f)) return 'laminate';
  return f;
}

const MATERIAL_CODE: [RegExp, string][] = [
  [/bwp|marine/i, 'bwp-plywood'], [/bwr|ply/i, 'bwr-plywood'], [/hdhmr/i, 'hdhmr'], [/\bhdf\b/i, 'hdf'], [/\bmdf\b/i, 'mdf'], [/particle/i, 'particle-board'],
];

function boardRate(card: RateCard, material: string, thickness: number): { rate: Rate; key: string } | null {
  const code = MATERIAL_CODE.find(([re]) => re.test(material))?.[1];
  const table = code ? card.boards[code] : undefined;
  if (!table) return null;
  const sizes = Object.keys(table).map(Number).sort((a, b) => a - b);
  // the nearest thickness the card has, rounding up
  const t = sizes.find((s) => s >= thickness - 0.5) ?? sizes[sizes.length - 1];
  return { rate: table[t], key: `boards.${code}.${t}` };
}

/** Base, wall or tall, from the geometry: tall from 1500 mm, wall when previewed hung. */
export function unitType(ir: GeometryIR): 'base' | 'wall' | 'tall' {
  if ((ir.bounds.h ?? 0) >= 1500) return 'tall';
  return (ir.notes ?? []).some((n) => /hung|above the floor/i.test(n)) ? 'wall' : 'base';
}

/** A cabinet, or a piece: no back, bottom, shelf or drawer, nothing that opens, and under 1 sq m of board (a filler, a
 *  side, top or base panel). A piece packs, travels and fits with its run, for far less than a cabinet. */
export function unitKind(ir: GeometryIR, cl: CutList, d: Drilling | null): 'unit' | 'piece' {
  const moving = (d?.hinges ?? 0) + (ir.metrics.drawers ?? 0) + (ir.metrics.flaps ?? 0);
  // a box: a back, a shelf, a drawer or a bottom, by group or by name (an open wall unit's 18 mm back is a carcass panel)
  const inside = cl.panels.some((p) => p.group === 'back' || p.group === 'shelf' || p.group === 'drawer' || /\bback panel\b|^back\b|shelf|^bottom\b/i.test(p.name));
  const area = cl.panels.reduce((a, p) => a + (p.length * p.width * p.qty) / 1e6, 0);
  return !moving && !inside && area <= 1 ? 'piece' : 'unit';
}

/** The gross margin a list price (incl GST) earns at a discount, on a full cost (ex GST); null when it sells for nothing. */
export function marginAt(mrp: number, discount: number, full: number, gstPct: number): number | null {
  const net = (mrp * (1 - discount)) / (1 + gstPct / 100);
  return net > 0 ? 1 - full / net : null;
}

/** The list price (incl GST) that earns the policy's floor at its deepest discount: every discount in the band then lands
 *  between the floor and about the ceiling. */
export function holdPrice(full: number, p: PricingPolicy, gstPct: number): number {
  return (full * (1 + gstPct / 100)) / ((1 - p.discount.max) * (1 - p.margin.floor));
}

/** The price rule's markup: full cost (ex GST) to list price (incl GST), holding a margin (the policy's target unless
 *  given) at the policy's deepest discount. */
export const markupFor = (p: PricingPolicy, gstPct: number, margin = p.margin.target) => (1 + gstPct / 100) / ((1 - p.discount.max) * (1 - margin));

/** The list price (incl GST) that earns a margin at the policy's deepest discount. */
export const priceForMargin = (full: number, margin: number, p: PricingPolicy, gstPct: number) => (full * (1 + gstPct / 100)) / ((1 - p.discount.max) * (1 - margin));

/** A unit's permissible price window (PD, 19 Oct 2026: "a permissible range ... to see whether a certain price point makes
 *  sense for that particular unit"). The margin is measured where it binds, at the deepest discount in the band: the price
 *  must earn between the floor and the ceiling there, ideally the target.
 *  (Over the whole band the floor at the deepest discount and the ceiling at the shallowest can meet at one price, so the band is no range.) */
export function priceWindow(full: number, p: PricingPolicy, gstPct: number) {
  const r = (x: number) => Math.round(x / 10) * 10;
  return { low: r(priceForMargin(full, p.margin.floor, p, gstPct)), target: r(priceForMargin(full, p.margin.target, p, gstPct)), high: r(priceForMargin(full, p.margin.ceiling, p, gstPct)) };
}

/** A price against the policy: its margin at the band's ends and middle, its permissible window, and whether it is under
 *  it (it loses the floor at the deepest discount), in it, or over it (more than the ceiling even at the deepest). */
export function priceCheck(mrp: number, full: number, p: PricingPolicy, gstPct: number) {
  const mid = (p.discount.min + p.discount.max) / 2;
  const at = (d: number) => { const m = marginAt(mrp, d, full, gstPct); return m == null ? null : Math.round(m * 1000) / 10; };
  const deepest = at(p.discount.max);
  const window = priceWindow(full, p, gstPct);
  return {
    at_min: at(p.discount.min), at_mid: at(mid), at_max: deepest,
    hold_mrp: window.low,
    window,
    status: deepest == null || deepest < p.margin.floor * 100 - 0.05 ? 'under' as const : deepest > p.margin.ceiling * 100 + 0.05 ? 'over' as const : 'in' as const,
  };
}

/** How a unit is held up: hanging brackets for a wall-hung cabinet (mounted on the wall, or previewed hung), a pair for
 *  every 90 kg it carries, its own weight and 0.65 kg/dm2 on its bottom and shelves (EN 14749), less where it is lower
 *  than deep (EN 15939; PD, 28 Oct 2026: load-bearing to the standards), weighed as HDHMR so it holds whatever its board;
 *  a wall fixing against tipping for a tall unit or a wardrobe (1500 mm or more on the floor); nothing for a loose piece
 *  (a filler, a panel) or a low unit on the floor. */
export function fixingsOf(ir: GeometryIR, cl: CutList, d: Drilling | null, o: { type?: 'base' | 'wall' | 'tall'; mount?: string | null } = {}): { wall_hanger: number; anti_tip: number } {
  if (unitKind(ir, cl, d) === 'piece') return { wall_hanger: 0, anti_tip: 0 };
  const t = o.type ?? unitType(ir);
  const hung = o.mount === 'wall' || t === 'wall';
  const tall = !hung && (t === 'tall' || (ir.bounds.h ?? 0) >= 1500);
  const pair = LOAD_SPEC.hanger_pair_kg * ((ir.bounds.h ?? 0) < (ir.bounds.d ?? 0) ? LOAD_SPEC.hanger_frame_c : 1);
  const pairs = hung ? Math.max(1, Math.ceil(hungLoad(ir, () => 'hdhmr').total / pair)) : 0;
  return { wall_hanger: pairs, anti_tip: tall ? 1 : 0 };
}

/** What a counter top costs to make, a sq ft (market rates, with wastage and fabrication): an 18 mm board top (HDHMR,
 *  decorative laminate over a liner) and a 20 mm granite one. For the tops SpaceCraft lays over a run, which have no SKU. */
export function topRates(card: RateCard, tier: Tier = 'typical') {
  const g = card.gst_pct, w = card.pricing.wastage, r = (x?: Rate) => (x ? exGst(x, tier, g) : 0);
  const fab = r(card.labour.fabrication_sqft);
  return {
    board_sqft: Math.round((r(card.boards.hdhmr?.[18]) + r(card.finishes.laminate) + r(card.liner)) * (1 + w) + fab),
    stone_sqft: Math.round(r(card.stone?.['granite-black']) * (1 + w) + fab),
  };
}

export function costSku(ir: GeometryIR, cl: CutList, d: Drilling | null, card: RateCard, opts: { tier?: Tier; frontSubstrate?: string; type?: 'base' | 'wall' | 'tall'; mount?: string | null; install?: 'unit' | 'panel'; skirting?: 'module' | 'run' } = {}): Costing {
  const tier = opts.tier ?? 'typical';
  const g = card.gst_pct;
  const lines: CostLine[] = [];
  const gaps: string[] = [], assumptions: string[] = [];
  const add = (group: CostLine['group'], item: string, qty: number, unit: string, r: Rate, key: string) => {
    if (!(qty > 0)) return;
    if (!(r.typical > 0)) { gaps.push(`${item}: no market rate yet (${Math.round(qty * 10) / 10} ${unit}).`); return; }
    const rate = exGst(r, tier, g);
    lines.push({ group, item, qty: Math.round(qty * 100) / 100, qty_exact: qty, unit, rate: Math.round(rate * 100) / 100, amount: qty * rate, rate_key: key });
  };
  const frontSub = opts.frontSubstrate ?? 'HDHMR';

  // ---- boards and faces, from the cut list's panels
  const boardArea = new Map<string, { item: string; sqft: number; r: Rate; key: string }>();
  const faces = new Map<string, { item: string; sqft: number; r: Rate; key: string }>();
  let fabricationSqft = 0;
  const membraneFront = { sqft: 0 };
  for (const p of cl.panels) {
    if (/skirting/i.test(p.name)) continue; // PVC skirting is bought by the metre
    const sqft = (p.length * p.width * p.qty) / 1e6 * SQFT_PER_SQM;
    const fam = finishFamily(p.finish);
    const front = p.group === 'front';
    if (front && fam === 'membrane') { membraneFront.sqft += sqft; continue; } // a membrane shutter is bought finished
    let material = p.material;
    if (/not stated/i.test(material) && fam === 'prelam') {
      // a pre-lam face is pre-laminated particle board (a wardrobe internal's shelves, sides and drawer fronts)
      material = 'particle-board';
      if (!assumptions.some((a) => a.startsWith('Pre-lam'))) assumptions.push('Pre-lam panels priced as pre-laminated particle board (no substrate on the slot).');
    }
    if (/not stated/i.test(material)) {
      if (front) { material = frontSub; if (!assumptions.some((a) => a.startsWith('Fronts'))) assumptions.push(`Fronts priced on ${frontSub} board (no substrate on the shutter slot).`); }
      else { gaps.push(`${p.name}: no board material, not priced.`); continue; }
    }
    const br = boardRate(card, material, p.thickness);
    if (!br) { gaps.push(`${p.name}: no market rate for ${material} ${p.thickness} mm.`); continue; }
    const k = br.key;
    const cur = boardArea.get(k) ?? { item: `${br.rate.label}`, sqft: 0, r: br.rate, key: k };
    cur.sqft += sqft;
    boardArea.set(k, cur);
    fabricationSqft += sqft;
    // faces: prelam boards come finished; others take a decorative outer face on fronts and liners elsewhere
    const prelamBoard = /prelam|pre-lam|pre lam/i.test(br.rate.label);
    if (prelamBoard) continue;
    if (front) {
      const fr = fam ? card.finishes[fam] : undefined;
      if (fr) {
        const cf = faces.get(`finishes.${fam}`) ?? { item: `${fr.label}, outer face of fronts`, sqft: 0, r: fr, key: `finishes.${fam}` };
        cf.sqft += sqft; faces.set(`finishes.${fam}`, cf);
      } else gaps.push(`${p.name}: finish ${p.finish} has no market rate.`);
      const cl2 = faces.get('liner.front') ?? { item: `${card.liner.label}, inner face of fronts`, sqft: 0, r: card.liner, key: 'liner' };
      cl2.sqft += sqft; faces.set('liner.front', cl2);
    } else if (fam === 'prelam' || fam === 'laminate') {
      const cl2 = faces.get('liner.carcass') ?? { item: `${card.liner.label}, both faces of carcass boards`, sqft: 0, r: card.liner, key: 'liner' };
      cl2.sqft += sqft * 2; faces.set('liner.carcass', cl2);
    }
  }
  const w = card.pricing.wastage;
  for (const b of boardArea.values()) add('Board', `${b.item} (+${Math.round(w * 100)}% wastage)`, b.sqft * (1 + w), 'sq ft', b.r, b.key);
  for (const f of faces.values()) add('Finish', f.item, f.sqft * (1 + w), 'sq ft', f.r, f.key);
  if (membraneFront.sqft && card.finishes.membrane) add('Finish', `${card.finishes.membrane.label} (finished shutter)`, membraneFront.sqft, 'sq ft', card.finishes.membrane, 'finishes.membrane');
  if (w) assumptions.push(`${Math.round(w * 100)}% added to board and laminate for nesting and offcuts.`);

  // ---- edge band: thin on carcass finishes, thick on fronts (Floor Standing CID: 0.8 mm carcass, 2 mm / 1.3 mm fronts)
  let thin = 0, thick = 0;
  for (const p of cl.panels) {
    if (/skirting/i.test(p.name) || !p.band_mm) continue;
    if (p.group === 'front') thick += p.band_mm / 1000; else thin += p.band_mm / 1000;
  }
  add('Edge band', card.edge_band.thin.label, thin * 1.1, 'm', card.edge_band.thin, 'edge_band.thin');
  add('Edge band', card.edge_band.thick.label, thick * 1.1, 'm', card.edge_band.thick, 'edge_band.thick');
  if (thin + thick) assumptions.push('10% added to edge band for trimming.');

  // ---- glass and profiles
  for (const gl of cl.glass) {
    const sqft = (gl.length * gl.width * gl.qty) / 1e6 * SQFT_PER_SQM;
    const key = /mirror/i.test(gl.name) ? 'mirror' : /lacquer/i.test(gl.name) ? 'glass-lacquered' : /frost/i.test(gl.name) ? 'glass-frosted' : 'glass';
    const r = card.finishes[key];
    if (r) add('Glass', `${gl.name}`, sqft, 'sq ft', r, `finishes.${key}`); else gaps.push(`${gl.name}: no glass rate.`);
  }
  for (const pr of cl.profiles) {
    const gola = /channel|gola|g-profile|g profile/i.test(pr.name);
    // a wardrobe's hanging rail is a rail; a wood frame's rails (a Shoji jaali) are wood, and an aluminium frame's are profile
    const key = gola ? (/mid|\(c\)/i.test(pr.name) ? 'gola_c_m' : 'gola_m') : /wood|rubber/i.test(pr.name) ? 'wood_frame_m' : /hanging|wardrobe rail|oval/i.test(pr.name) ? 'hanging_rail_m' : 'alu_profile_m';
    const r = card.hardware[key];
    if (r) add('Profile', pr.name, pr.metres, 'm', r, `hardware.${key}`);
    else gaps.push(`${pr.name}: no profile rate.`);
  }

  // ---- hardware the unit calls for
  const hw = card.hardware;
  const need = (key: string, what: string, qty: number, unit: string) => {
    if (!(qty > 0)) return;
    const r = hw[key];
    if (r) add('Hardware', r.label, qty, unit, r, `hardware.${key}`); else gaps.push(`${what}: no market rate yet (${qty} ${unit}).`);
  };
  // hinges, a line for each kind a door takes (PD, 28 Oct 2026: to the makers' standards): the crank by its overlay, a
  // wide angle in front of drawers inside; one rate for all until the kinds have their own
  const hinges = d?.hinges ?? 0, kinds = new Map<string, number>();
  for (const door of d?.doors ?? []) {
    const n = d!.hinge_marks.filter((m) => m.door === door.ref && m.at[1] >= door.y0 - 1 && m.at[1] <= door.y1 + 1 && m.at[0] >= door.x0 - 60 && m.at[0] <= door.x1 + 60).length;
    const k = door.push ? ', unsprung, for push to open' : door.wide ? ', wide angle (165)' : door.overlay === 'half' ? ', half overlay (9 crank)' : door.overlay === 'inset' ? ', inset (18 crank)' : '';
    kinds.set(k, (kinds.get(k) ?? 0) + n);
  }
  const typed = [...kinds.values()].reduce((a, n) => a + n, 0);
  if (hinges > typed) kinds.set('', (kinds.get('') ?? 0) + hinges - typed);
  for (const [k, n] of kinds) { if (n > 0 && hw.hinge) add('Hardware', `${hw.hinge.label}${k}`, n, 'piece', hw.hinge, 'hardware.hinge'); }
  if (hinges && !hw.hinge) gaps.push(`Hinges: no market rate yet (${hinges} piece).`);
  // its drawers, and a wardrobe's internal drawers in its bays (wardrobeBays.ts): each on a pair of runners; one over
  // 600 mm wide on the 50 kg class (Hettich, Blum), at the runner rate until that class has its own
  const drawers = (ir.metrics.drawers ?? 0) + (ir.metrics.int_drawers ?? 0);
  const heavy = Math.min(drawers, ir.parts.filter((p) => !p.context && p.cut?.group === 'drawer' && /bottom/i.test(p.cut.name) && Math.max(p.size[0], p.size[2]) > 550).length);
  need('drawer_runner', 'Drawer runners', drawers - heavy, 'pair');
  if (heavy && hw.drawer_runner) add('Hardware', `${hw.drawer_runner.label}, 50 kg class (a drawer over 600 mm wide)`, heavy, 'pair', hw.drawer_runner, 'hardware.drawer_runner');
  need('lift_up', 'Lift-up fittings', ir.metrics.flaps ?? 0, 'pair');
  const count = (purpose: string) => d?.summary.find((s) => s.purpose === purpose)?.count ?? 0;
  need('minifix', 'Minifix connectors', count('joint cam'), 'set');
  need('dowel', 'Dowels', count('dowel'), 'piece');
  const shelves = cl.panels.filter((p) => p.group === 'shelf').reduce((a, p) => a + p.qty, 0);
  need('shelf_support', 'Shelf supports', shelves * 4, 'piece');
  let short = 0, long = 0, knobs = 0, legs = 0;
  for (const h of cl.hardware) {
    const len = Number(/(\d+)\s*mm/.exec(h.name)?.[1] ?? 0);
    if (/bar handle/i.test(h.name)) { if (len > 200) long += h.qty; else short += h.qty; }
    else if (/knob/i.test(h.name)) knobs += h.qty;
    else if (/\bleg\b/i.test(h.name)) legs += h.qty;
  }
  need('handle', 'Bar handles up to 200 mm', short, 'piece');
  need('handle_long', 'Bar handles over 200 mm', long, 'piece');
  need('knob', 'Knobs', knobs, 'piece');
  need('leg', 'Legs', legs, 'piece');
  // the skirting it stands on, by the metre; or none, when skirting is a run item of its own (run.skirting_apart: the
  // project's run line buys it for the room, in whole lengths, cut on site)
  const skirting = cl.panels.filter((p) => /skirting/i.test(p.name)).reduce((a, p) => a + (p.length * p.qty) / 1000, 0);
  if (opts.skirting !== 'run') need('skirting_m', 'Skirting', Math.round(skirting * 100) / 100, 'm');
  // how it is held up (standards on record, 19 Oct 2026): a wall-hung cabinet hangs on a pair of brackets; a tall unit or
  // wardrobe is fixed to the wall against tipping. A loose piece (a filler, a panel) goes with its run.
  const panel = opts.install === 'panel';
  // (a wall panel is fixed to the wall along its back: no hanging brackets or anti-tip fitting)
  const held = panel ? { wall_hanger: 0, anti_tip: 0 } : fixingsOf(ir, cl, d, { type: opts.type, mount: opts.mount });
  need('wall_hanger', 'Wall-hanging brackets', held.wall_hanger, 'pair');
  // sliding doors run on a fitting set (tracks, rollers, guides, soft close) instead of hinges: one set a unit
  if (cl.panels.some((p) => p.group === 'front' && /\bslid(ing|er)\b/i.test(p.name) && !/fold/i.test(p.name)))
    need((ir.bounds.h ?? 0) >= 1500 ? 'slide_set' : 'slide_set_light', 'Sliding door fittings', 1, 'set');
  need('anti_tip', 'Wall fixing against tipping', held.anti_tip, 'set');

  // ---- fabrication, then price
  add('Fabrication', card.labour.fabrication_sqft.label, fabricationSqft, 'sq ft', card.labour.fabrication_sqft, 'labour.fabrication_sqft');
  const material = lines.filter((l) => l.group !== 'Fabrication' && l.group !== 'Delivery').reduce((a, l) => a + l.amount, 0);
  const fabrication = lines.filter((l) => l.group === 'Fabrication').reduce((a, l) => a + l.amount, 0);
  const cost = material + fabrication;

  // ---- getting it to the home and fitting it
  const kind = panel ? 'piece' : unitKind(ir, cl, d);
  const volume_m3 = ((ir.bounds.w ?? 0) * (ir.bounds.h ?? 0) * (ir.bounds.d ?? 0)) / 1e9;
  const dl = card.delivery, fix = card.site?.panel_fix_sqft;
  if (dl && panel && fix) {
    // a wall panel (panelling, a dado, a curtain box) travels flat and is fixed on site by the sq ft of its face, not
    // packed, hung and fitted as a cabinet (PD, 21 Oct 2026: the dado costed as a cabinet earned a large negative margin)
    const face = ir.metrics.area_sqft ?? cl.panels.filter((p) => p.group === 'front').reduce((a, p) => a + (p.length * p.width * p.qty) / 1e6 * SQFT_PER_SQM, 0);
    add('Delivery', dl.packing_piece.label, 1, 'piece', dl.packing_piece, 'delivery.packing_piece');
    add('Delivery', dl.transport_m3.label, Math.round(volume_m3 * 1000) / 1000, 'm3', dl.transport_m3, 'delivery.transport_m3');
    add('Delivery', fix.label, Math.round(face * 10) / 10, 'sq ft', fix, 'site.panel_fix_sqft');
    assumptions.push('A wall panel: packed flat and fixed on site by the sq ft of its face (a carpenter\'s market rate), not fitted as a cabinet.');
  } else if (dl) {
    add('Delivery', dl[`packing_${kind}`].label, 1, 'piece', dl[`packing_${kind}`], `delivery.packing_${kind}`);
    add('Delivery', dl.transport_m3.label, Math.round(volume_m3 * 1000) / 1000, 'm3', dl.transport_m3, 'delivery.transport_m3');
    add('Delivery', dl[`install_${kind}`].label, 1, 'piece', dl[`install_${kind}`], `delivery.install_${kind}`);
    add('Delivery', dl[`consumables_${kind}`].label, 1, 'piece', dl[`consumables_${kind}`], `delivery.consumables_${kind}`);
    assumptions.push(`Delivery and installation are Roster's assumed rates, for ${kind === 'piece' ? 'a piece (a filler or panel fitted with its run)' : 'a cabinet'}, until finance sets them.`);
  }
  const deliver = lines.filter((l) => l.group === 'Delivery').reduce((a, l) => a + l.amount, 0);
  const full = cost + deliver;
  const policy = card.pricing.classes?.modular ?? card.pricing.policy;
  const hold_mrp = policy ? round(holdPrice(full, policy, g), 10) : null;
  let multiplier: number, mrp: number;
  if (policy) {
    // the price rule (priceRule.ts, PD 21 Oct 2026): what it costs made, delivered and fitted, times the woodwork's
    // markup, which holds its target margin at the deepest discount
    multiplier = markupFor(policy, g);
    mrp = round(full * multiplier, 10);
    assumptions.push(`Price = full cost (made, delivered and fitted) x ${multiplier.toFixed(2)}: a ${Math.round(policy.margin.target * 100)}% margin at ${Math.round(policy.discount.max * 100)}% off, GST ${g}% included (the price rule).`);
  } else {
    // a card with no policy: material and fabrication times the market multiplier for its fronts
    const frontFam = [...new Set(cl.panels.filter((p) => p.group === 'front').map((p) => finishFamily(p.finish)).filter(Boolean))] as string[];
    const premium = frontFam.find((f) => card.pricing.multiplier[f]);
    multiplier = (card.pricing.multiplier[premium ?? '*'] ?? card.pricing.multiplier['*'])[tier];
    mrp = round(cost * multiplier * (1 + g / 100), 10);
    assumptions.push(`Price = (material + fabrication) x ${multiplier} for overheads, design, delivery, installation and margin${premium ? ` (${premium} fronts)` : ''}, plus ${g}% GST.`);
  }
  const price_ex_gst = mrp / (1 + g / 100);
  const gst = mrp - price_ex_gst;
  const rft = ir.metrics.length_rft ?? 0;
  const per_rft = rft > 0 ? round(mrp / rft, 10) : null;

  // compare with the market where a benchmark applies
  let check: Costing['check'] = null;
  // the closest like-for-like unit price first, else the per-foot range for a kitchen run
  const type = opts.type ?? unitType(ir);
  const shutters = ir.metrics.shutters ?? 0;
  const wardrobe = type === 'tall' && (ir.bounds.w ?? 0) >= 750 && (ir.metrics.front_sqft ?? 0) > 0;
  const within = (n: number, r?: [number, number]) => (r ? n >= r[0] && n <= r[1] : n === 0);
  // like for like: same type, width within 60 mm, and the same number of drawers and shutters
  const bench = card.pricing.benchmarks.find((b) => b.unit === 'unit' && b.match
      && (!b.match.type || b.match.type === type) && (!b.match.width || Math.abs((ir.bounds.w ?? 0) - b.match.width) <= 60)
      && within(drawers, b.match.drawers) && within(shutters, b.match.shutters) && !(ir.metrics.flaps ?? 0))
    ?? card.pricing.benchmarks.find((b) => b.unit === 'rft' && (!b.match?.type || b.match.type === type))
    ?? (wardrobe ? card.pricing.benchmarks.find((b) => b.unit === 'front_sqft') : undefined);
  if (bench) {
    const v = bench.unit === 'unit' ? mrp : bench.unit === 'front_sqft' ? mrp / (ir.metrics.front_sqft || 1) : per_rft ?? 0;
    const ok = v >= bench.low * 0.8 && v <= bench.high * 1.2;
    const mkt = bench.low === bench.high ? `₹${bench.low.toLocaleString('en-IN')}` : `₹${bench.low.toLocaleString('en-IN')} to ₹${bench.high.toLocaleString('en-IN')}`;
    const pct = Math.round(((v - (bench.low + bench.high) / 2) / ((bench.low + bench.high) / 2)) * 100);
    check = { label: bench.label, ok, detail: `${bench.unit === 'unit' ? 'MRP' : bench.unit === 'front_sqft' ? 'Per sq ft of front' : 'Per running foot'} ₹${Math.round(v).toLocaleString('en-IN')} vs market ${mkt} (${pct >= 0 ? '+' : ''}${pct}%)` };
  }
  return {
    card: card.id, tier, lines: lines.map((l) => ({ ...l, amount: Math.round(l.amount) })),
    material: Math.round(material), fabrication: Math.round(fabrication), cost: Math.round(cost),
    kind, deliver: Math.round(deliver), volume_m3: Math.round(volume_m3 * 1000) / 1000, per_m3: dl ? exGst(dl.transport_m3, tier, g) : 0,
    full: Math.round(full), hold_mrp,
    multiplier, price_ex_gst: Math.round(price_ex_gst), gst: Math.round(gst), mrp, per_rft, gaps, assumptions, check,
  };
}

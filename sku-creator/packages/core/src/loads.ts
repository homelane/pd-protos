// What a unit weighs and carries, against what holds it up (PD, 28 Oct 2026: "where is the width based on how much
// load-bearing the system has? ... add the five load rules"). Five places a load meets a fitting's rating: a drawer on its
// runners, a flap on its lift-up, a door on its hinges, clothes on a hanging rail, a wall unit on its hangers. The loads
// are the standard's (EN 14749:2016+A1:2022 Table 1: 0.2 kg/dm3 in a drawer, 4.0 kg/dm on a clothes rail, 0.65 kg/dm2 on
// every storage surface); the ratings are the module library's or the maker's own; a unit's weight is its own parts at
// its boards' density. The densities are typical figures, not HomeLane's boards weighed: each says where it comes from,
// and weighing one 2440 x 1220 sheet of each grade would settle them (rules/standards.ts checks with them).

import type { GeometryIR, Part } from './ir.js';

export const LOAD_SPEC = {
  /** board density, kg/m3: MDF and HDHMR 900 (Hettich's flap tables; IS 12406:2025 gives 600 to 900, HDHMR makers over
   *  850), particle board 700 (Hettich; IS 12823 500 to 900), BWR plywood 700 and BWP 800 (makers' figures: no standard
   *  states one), HDF 900. Assumed: to confirm by weighing. */
  density: { 'bwr-plywood': 700, 'bwp-plywood': 800, 'particle-board': 700, mdf: 900, hdhmr: 900, hdf: 900 } as Record<string, number>,
  /** glass, kg/m3 (EN 572-1) */
  glass: 2500,
  /** a 1 mm laminate face, kg/m2 (EN 438: 1.35 g/cm3 at the least; Indian makers 1.45); a pre-lam board carries its own */
  laminate: 1.45,
  /** what a drawer carries, kg a dm3 of its inside (EN 14749 Table 1, extension elements; ISO 7170 level 2's 0.35 is not adopted) */
  drawer_kg_dm3: 0.2,
  /** a drawer wider than 600 mm runs on the 50 or 70 kg class (Hettich); wider than 1200 no stabiliser holds it (Hettich, Blum) */
  drawer: { wide: 600, wide_kg: 50, max_w: 1200 },
  /** clothes on a rail, kg a metre (EN 14749 Table 1, 4.0 kg/dm) */
  rail_kg_m: 40,
  /** a 30 x 15 mm oval steel rail takes a centre support from 800 mm and spans 1130 mm free at most (Hettich, DIN 68890) */
  rail: { support_from: 800, max_free: 1130 },
  /** every horizontal storage surface in use, kg/dm2 (EN 14749 Table 1) */
  storage_kg_dm2: 0.65,
  /** the door weight a count of hinges carries, doors up to 600 mm wide (Hettich Sensys chart to 22 kg; Blum CLIP top
   *  BLUMOTION 6 hinges to 27 kg, 7 to 32) */
  hinge_kg: [[7.7, 2], [13.7, 3], [17.1, 4], [22, 5], [27, 6], [32, 7]] as [number, number][],
  /** Blum: one more hinge up to 650 mm wide; wider, a trial fitting */
  hinge_wide: 650,
  /** a pair of wall-hanging brackets, kg. The bill of materials names no make, so the light hanger is assumed: Hettich
   *  SAH 215, 45 kg each on EN 15939 test frame A (a unit taller than deep). A unit lower than it is deep is frame C and
   *  holds less: Hettich SAH 500 takes 50 kg there against 110 on A. Assumed: to confirm with the hanger HomeLane buys. */
  hanger_pair_kg: 90,
  hanger_frame_c: 50 / 110,
  /** Hafele Free Fold, the flap weight with its handle each cabinet height takes, across its models (catalogue 23T9-214) */
  free_fold: [[520, 590, 2.4, 15.2], [650, 730, 2.0, 17.2], [710, 790, 3.6, 14.4], [840, 910, 4.7, 12.2]] as [number, number, number, number][],
  /** Hepo gas springs, flap weight with its handle (Hepo's catalogue, read from search results only: to confirm) */
  gas_lift: { min: 3.2, max: 35 },
  /** push to open (PD, 28 Oct 2026: the makers' limits): a door up to 600 mm wide, 25 kg and 2700 mm high, one unit a leaf
   *  on unsprung hinges, the long-stroke unit past 1300 mm (Hafele 315.11.411, Blum TIP-ON); a drawer up to 50 kg in all
   *  (Hettich Push to open Silent's largest), a synchronisation bar from 600 mm wide; a flap 205 to 600 mm high and up
   *  to 1800 mm wide (Blum AVENTOS HK top TIP-ON) */
  push: { door_w: 600, door_kg: 25, door_h: 2700, long_from: 1300, drawer_kg: 50, sync_from: 600, flap_h: [205, 600] as [number, number], flap_w: 1800 },
};

/** what each material slot is made of: the carcass board, the front board */
export type BoardOf = (slot: string | undefined) => string | null;
const r1 = (x: number) => Math.round(x * 10) / 10;
const isGlass = (p: Part) => p.finish === 'glass' || p.cut?.group === 'glass' || /\bglass\b|\bpanes?\b/i.test(p.cut?.name ?? '');
const isMetal = (p: Part) => p.finish === 'metal' || p.cut?.group === 'hardware' || p.cut?.group === 'profile';

/** A part's weight, kg: a board at its board's density (fronts with a laminate face each side unless pre-lam), glass at
 *  glass's; metal fittings and profiles are not counted (no weight is stated for them). */
export function partKg(p: Part, boardOf: BoardOf): number {
  if (p.context || p.shape !== 'box' || isMetal(p)) return 0;
  const [a, b, c] = p.size, m3 = (a * b * c) / 1e9;
  if (isGlass(p)) return m3 * LOAD_SPEC.glass;
  const board = boardOf(p.slot) ?? 'bwr-plywood';
  const kg = m3 * (LOAD_SPEC.density[board] ?? LOAD_SPEC.density['bwr-plywood']);
  if (p.slot !== 'shutter' || board === 'particle-board') return kg;
  const face = ([a * b, b * c, a * c].sort((x, y) => y - x)[0]) / 1e6;
  return kg + 2 * face * LOAD_SPEC.laminate;
}

/** The unit's own weight, kg, and what it leaves out. */
export function unitKg(ir: GeometryIR, boardOf: BoardOf): number {
  return r1(ir.parts.reduce((s, p) => s + partKg(p, boardOf), 0));
}

const inside = (p: Part, x0: number, x1: number, y0: number, y1: number) => p.at[0] >= x0 - 5 && p.at[0] <= x1 + 5 && p.at[1] >= y0 - 5 && p.at[1] <= y1 + 5;

/** A front's weight, kg: its own parts (its board, or its frame and pane) inside its outline. */
export function frontKg(ir: GeometryIR, name: string, box: { x0: number; x1: number; y0: number; y1: number }, boardOf: BoardOf): number {
  return r1(ir.parts.filter((p) => !p.context && (p.of === name || p.cut?.name === name) && inside(p, box.x0, box.x1, box.y0, box.y1)).reduce((s, p) => s + partKg(p, boardOf), 0));
}

/** The hinges a door of this weight needs (Hettich), one more past 600 mm wide (Blum); null past the chart's 22 kg. */
export function hingesForWeight(kg: number, w: number): number | null {
  const row = LOAD_SPEC.hinge_kg.find(([upTo]) => kg <= upTo + 0.05);
  return row ? row[1] + (w > 600.5 ? 1 : 0) : null;
}

export interface DrawerLoad { name: string; w: number; h: number; inner_dm3: number; content: number; self: number; total: number }
/** Each drawer's load, kg: what it holds (its box's inside at 0.2 kg/dm3), its box and its front (makers rate a drawer
 *  with its own weight in). A drawer front is a front of kind drawer; its box the drawer parts behind it. */
export function drawerLoads(ir: GeometryIR, drawers: { name: string }[], boardOf: BoardOf): DrawerLoad[] {
  const names = new Set(drawers.map((d) => d.name));
  const faces = ir.parts.filter((p) => !p.context && p.of && names.has(p.of) && p.cut?.group === 'front');
  // the box: its board parts, and a metal-sided system's sides (InnoTech), which are not cut but carry the clear height
  const box = ir.parts.filter((p) => !p.context && (p.cut?.group === 'drawer' || /drawer side/i.test(p.cut?.name ?? '')));
  return faces.map((f) => {
    const x0 = f.at[0] - f.size[0] / 2, x1 = f.at[0] + f.size[0] / 2, y0 = f.at[1] - f.size[1] / 2, y1 = f.at[1] + f.size[1] / 2;
    const own = box.filter((p) => inside(p, x0, x1, y0, y1));
    const bottom = own.find((p) => /bottom/i.test(p.cut?.name ?? ''));
    const side = own.find((p) => /side/i.test(p.cut?.name ?? ''));
    const inner = bottom && side ? (bottom.size[0] * bottom.size[2] * side.size[1]) / 1e6 : 0;
    const content = r1(inner * LOAD_SPEC.drawer_kg_dm3);
    const self = r1(own.reduce((s, p) => s + partKg(p, boardOf), 0) + partKg(f, boardOf));
    return { name: f.of!, w: Math.round(f.size[0]), h: Math.round(f.size[1]), inner_dm3: r1(inner), content, self, total: r1(content + self) };
  });
}

/** The same drawer in its unit made wider (a family is one SKU across its widths): a full-width drawer takes all the
 *  extra width, one of two side by side its share; its box keeps its 50 mm of runner clearance and sides. */
export function drawerAtWidth(d: DrawerLoad, insideNow: number, insideThen: number): DrawerLoad {
  const w = Math.round(d.w + (insideThen - insideNow) * Math.min(1, d.w / Math.max(1, insideNow)));
  const grow = (w - 50) / Math.max(1, d.w - 50), content = r1(d.content * grow), self = r1(d.self * (w / Math.max(1, d.w)));
  return { ...d, w, inner_dm3: r1(d.inner_dm3 * grow), content, self, total: r1(content + self) };
}

/** A drawer system's rated load, kg, as its name in the module library states it ("Innotech Drawer - 470 mm - 30 kgs"). */
export function ratedKg(name: string | null | undefined): number | null {
  const m = /(\d+(?:\.\d+)?)\s*kgs?\b/i.exec(name ?? '');
  return m ? Number(m[1]) : null;
}

/** Each hanging rail: its longest free span between its ends and any centre support on it (mm), and the clothes the
 *  whole rail carries (kg). */
export function railSpans(ir: GeometryIR): { span: number; kg: number; length: number; supports: number }[] {
  const supports = ir.parts.filter((p) => !p.context && /rail (centre|center) support/i.test(p.cut?.name ?? ''));
  return ir.parts.filter((p) => !p.context && /hanging rail/i.test(p.cut?.name ?? '')).map((p) => {
    const length = Math.round(p.shape === 'cylinder' ? p.size[1] : Math.max(...p.size));
    const x0 = p.at[0] - length / 2, x1 = p.at[0] + length / 2;
    const xs = supports.filter((s) => s.at[0] > x0 + 20 && s.at[0] < x1 - 20 && Math.abs(s.at[1] - p.at[1]) < 60).map((s) => s.at[0]).sort((a, b) => a - b);
    const cuts = [x0, ...xs, x1], span = Math.round(Math.max(...cuts.slice(1).map((x, i) => x - cuts[i])));
    return { span, kg: r1((length / 1000) * LOAD_SPEC.rail_kg_m), length, supports: xs.length };
  });
}

/** A wall unit's load on its hangers, kg: its own weight and its storage surfaces (its shelves and its lowest board) in use. */
export function hungLoad(ir: GeometryIR, boardOf: BoardOf): { self: number; stored: number; total: number; surface_dm2: number } {
  const own = ir.parts.filter((p) => !p.context && p.shape === 'box');
  const flat = (p: Part) => p.size[1] < Math.min(p.size[0], p.size[2]);
  const shelves = own.filter((p) => p.cut?.group === 'shelf' && flat(p));
  const boards = own.filter((p) => p.cut?.group === 'carcass' && flat(p));
  const lowest = boards.sort((a, b) => a.at[1] - b.at[1])[0];
  const surface = [...shelves, ...(lowest ? [lowest] : [])].reduce((s, p) => s + (p.size[0] * p.size[2]) / 1e4, 0);
  const self = unitKg(ir, boardOf), stored = r1(surface * LOAD_SPEC.storage_kg_dm2);
  return { self, stored, total: r1(self + stored), surface_dm2: r1(surface) };
}

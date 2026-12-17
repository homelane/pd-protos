// Stage S2 (PD, 8 Nov 2026): which of V2's costs each SAP material prices. V2 costs a module from a few dozen rows (a
// board by its material and thickness, an edge band, a hinge, a runner ...), so many SAP materials (a board in every
// shade) price one row. A material is matched, in this order:
//   - known: its code in V2's crosswalk (data/sap/crosswalk.json), which a person agreed, first seeded from HomeLane's
//     own raw-material price list (the Bay One costing sheet's like-for-like lines, PD 4 Nov 2026);
//   - nucleus: its code is one Nucleus keeps for a part (stage N6's erp-codes.json), read by what Nucleus calls it;
//   - words: what its name says, by the rules below, a proposal until a person agrees (then it is known).
// A material none of these matches is listed: SAP holds it and V2 has no cost it prices yet.
import type { Material } from './rules.ts';

export interface CostKey { key: string; unit: string; label: string; value: number }
export interface Known { code: string; key: string; why: string; by: string; at: string }
export interface NucleusCode { code: string; kind: string; name: string; make: string | null; part_no: string | null }
export interface Match { code: string; key: string; basis: 'known' | 'nucleus' | 'words'; why: string }

/** What a name says, as V2's cost rows: the first rule that reaches it (a row V2 doesn't hold is never proposed). */
const thk = (s: string) => { const m = /(\d{1,2}(?:\.\d)?)\s*mm/i.exec(s) ?? /[_\s](\d{1,2})[_\s]/.exec(s); return m ? String(Number(m[1])) : null; };
export const WORDS: [RegExp, (name: string) => string | null, string][] = [
  [/gola|g[- ]?profile/i, (n) => (/\bc\b|c[- ]?type|mid/i.test(n) ? 'hardware.gola_c_m' : 'hardware.gola_m'), 'a Gola profile'],
  [/hinge(?!.*screw)/i, () => 'hardware.hinge', 'a hinge'],
  [/runner|telescopic|drawer (slide|channel)|tandem/i, () => 'hardware.drawer_runner', 'a drawer runner'],
  [/sliding.*(fitting|system|set|track)|slido|topline/i, (n) => (/wardrobe|heavy/i.test(n) ? 'hardware.slide_set' : 'hardware.slide_set_light'), 'a sliding door fitting'],
  [/lift.?up|gas (strut|lift)|aventos|flap stay/i, () => 'hardware.lift_up', 'a lift-up'],
  [/minifix|\bcam\b/i, () => 'hardware.minifix', 'a part of a minifix'],
  [/dowel/i, () => 'hardware.dowel', 'a dowel'],
  [/shelf (support|stud|pin)/i, () => 'hardware.shelf_support', 'a shelf support'],
  [/skirting/i, () => 'hardware.skirting_m', 'a skirting'],
  [/\bleg\b|legs\b/i, () => 'hardware.leg', 'a leg'],
  [/wardrobe rail|hanging rail|oval (tube|rail)/i, () => 'hardware.hanging_rail_m', 'a hanging rail'],
  [/knob/i, () => 'hardware.knob', 'a knob'],
  [/handle(?!less)(?!.*profile)/i, (n) => (/\b(3[2-9]\d|[4-9]\d\d)\s*mm/i.test(n) ? 'hardware.handle_long' : 'hardware.handle'), 'a handle'],
  // an edge band, by its thickness and width as HomeLane writes them (0.8*22, 2*22): V2 costs the 0.8 x 22 and 2 x 22 bands
  [/edge ?band|\beb\b|^\s*(0?\.\d|\d(\.\d)?)\s*[*x]\s*\d{2}(?!\d)/i, (n) => { const m = /(0?\.\d+|\d(?:\.\d)?)\s*(?:mm)?\s*[*x]\s*(\d{2})(?!\d)/i.exec(n); if (!m || Number(m[2]) < 19 || Number(m[2]) > 23) return null; const t = Number(m[1]); return t >= 1.5 && t <= 2.5 ? 'edge_band.thick' : t >= 0.4 && t <= 1 ? 'edge_band.thin' : null; }, 'an edge band'],
  [/hdhmr/i, (n) => (thk(n) ? `boards.hdhmr.${thk(n)}` : null), 'an HDHMR board'],
  [/\bmdf\b/i, (n) => (thk(n) ? `boards.mdf.${thk(n)}` : null), 'an MDF board'],
  [/particle|\bpb\b/i, (n) => (thk(n) ? `boards.particle-board.${thk(n)}` : null), 'a particle board'],
  [/\bbwp\b/i, (n) => (thk(n) ? `boards.bwp-plywood.${thk(n)}` : null), 'a BWP plywood'],
  [/\bbwr\b|\bmr\b.*ply|ply/i, (n) => (thk(n) ? `boards.bwr-plywood.${thk(n)}` : null), 'a plywood'],
  [/liner|balancing/i, () => 'liner', 'a liner'],
  [/acrylic/i, () => 'finishes.acrylic', 'an acrylic'],
  [/high ?gloss/i, () => 'finishes.high-gloss', 'a high-gloss laminate'],
  [/metallic.*lam|lam.*metallic/i, () => 'finishes.metallic', 'a metallic laminate'],
  [/laminate|\blam\b/i, () => 'finishes.laminate', 'a laminate'],
  [/lacquer(ed)? glass/i, () => 'finishes.glass-lacquered', 'a lacquered glass'],
  [/frosted/i, () => 'finishes.glass-frosted', 'a frosted glass'],
  [/mirror/i, () => 'finishes.mirror', 'a mirror'],
  [/glass/i, () => 'finishes.glass', 'a glass'],
  [/veneer/i, () => 'finishes.veneer', 'a veneer'],
];

/** Each material's match, and those with none. */
/** a fixing or an accessory of a part (a screw, a clip, a connector, a stud), never matched by its words to the part */
export const FIXING = /screw|\bclips\b|\bclip\b(?!\s*-?\s*on)|connector|\bstud\b|\bcap\b|end cap|cover|tape|adhesive|clamp|\bplug\b|\bmat\b|bracket/i;

export function crosswalk(materials: Iterable<Material>, keys: CostKey[], known: Known[], nucleus: Map<string, NucleusCode> = new Map()) {
  const have = new Set(keys.map((k) => k.key));
  const byCode = new Map(known.map((k) => [k.code, k]));
  const matches = new Map<string, Match>(), none: Material[] = [];
  for (const m of materials) {
    if (m.state !== 'live' || m.kind !== 'part') continue;
    // a code naming several materials matches by any one of them the crosswalk knows
    const codes = [m.code, ...(m.code.match(/[A-Z]{0,4}\d{6,}/g) ?? [])];
    const k = codes.map((c) => byCode.get(c)).find(Boolean);
    if (k && have.has(k.key)) { matches.set(m.code, { code: m.code, key: k.key, basis: 'known', why: `${k.why} (${k.by}, ${k.at})` }); continue; }
    const nx = nucleus.get(m.code);
    const said = nx ? `${nx.kind} ${nx.name} ${nx.make ?? ''}` : m.name;
    const w = FIXING.test(said) ? undefined : WORDS.find(([re, to]) => re.test(said) && to(said) && have.has(to(said)!));
    if (w) { matches.set(m.code, { code: m.code, key: w[1](said)!, basis: nx ? 'nucleus' : 'words', why: nx ? `Nucleus calls it ${nx.name}${nx.make ? ` (${nx.make})` : ''}: ${w[2]}` : `its name says ${w[2]}: "${m.name}"` }); continue; }
    none.push(m);
  }
  return { matches, none };
}

/** The crosswalk HomeLane's raw-material list gives: each RM code on a like-for-like line, to the cost row it set. */
export function seedFromRm(rm: { id: string; maps?: { key: string; from: string; like_for_like?: boolean }[] }, at: string): Known[] {
  const out: Known[] = [];
  for (const m of rm.maps ?? []) if (m.like_for_like) for (const c of new Set(m.from.match(/RM\d{8,12}/g) ?? [])) out.push({ code: c, key: m.key, why: `${rm.id}: ${m.from.slice(0, 80)}`, by: 'HomeLane\'s raw-material price list (PD, 4 Nov 2026)', at });
  return out;
}

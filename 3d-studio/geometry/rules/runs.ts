// Run items (PD, 12 Nov 2026: "Skirting is cut into the relevant sizes and delivered on site"): skirting, the counter
// top and fillers are not parts of a module but items of their own, bought by the run for the whole home and cut to size
// on site. This is the rule that says what a design's modules call for, room by room, and whether its lines carry it, so
// nothing is missed and no run is left open:
//   - skirting (run.skirting): the metres every floor-standing unit stands on (its plinth's front, and an L corner's
//     return), bought in whole lengths for the room;
//   - the counter top (run.countertop): the metres of kitchen base units that wait for a counter laid over them
//     (counterTopOf), at their depth and its overhang, in the material the customer chooses;
//   - fillers (run.fillers): a run of base, wall or tall units, or a wardrobe, closes at a wall with a filler
//     (FILLER_RULES); without the plan V2 can only say a run has none.
// A module's own costing may already hold its skirting (V2's costing buys it by the metre); Nucleus's bill prices the
// legs but not the skirting, so a Nucleus-priced kitchen's skirting is in its cost and in no price unless a line carries it.
import { ruleParam } from './params.js';

export type RunKind = 'skirting' | 'countertop' | 'filler';
/** where a unit stands in a run, for the filler check */
export type RunPlace = 'base' | 'wall' | 'tall' | 'wardrobe';

/** A module in a design, as much as the run rule needs to know of it. */
export interface RunUnit {
  room: string;
  code: string;
  qty: number;
  /** the metres of skirting it stands on (its costing's skirting line), 0 for a wall-hung or suspended unit */
  skirting_m: number;
  /** its price carries that skirting (a V2 design priced from its own costing); a Nucleus price does not */
  skirting_priced: boolean;
  /** its cost carries that skirting */
  skirting_costed: boolean;
  /** the mm of run a counter is laid over (a kitchen base unit), 0 when it closes its own top */
  counter_mm: number;
  width_mm: number;
  depth_mm: number;
  place: RunPlace | null;
}
/** A line of the design that is itself a run item. */
export interface RunLine { room: string; kind: RunKind; qty: number; code: string | null; name: string; place?: RunPlace | null; metres: number | null }
export interface RunCheck {
  room: string;
  kind: RunKind;
  /** for a filler: the run it closes */
  place?: RunPlace;
  /** what the units call for */
  needed_m: number;
  /** skirting is bought in whole lengths: how many, and their metres */
  lengths?: number;
  buy_m?: number;
  /** of what is needed, the metres already in the units' prices, and in their costs */
  in_price_m?: number;
  in_cost_m?: number;
  /** a counter top's area, sq m */
  sqm?: number;
  /** the run lines sent for it: how many, and their metres where their length is known */
  sent: number;
  sent_m: number | null;
  /** nothing carries it: in no price (skirting), no line (a counter top), no filler on the run */
  short: boolean;
  from: string[];
  why: string;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

/** What a line is when it is a run item: skirting, a counter top or a filler. A module named for its skirting height
 *  ("Base Frame And Shutter, 100mm skirting"), a unit with a top filler, a wardrobe's skirting box, a counter-top display
 *  unit or a hob are none: each is a unit of its own. */
export function runKindOf(name: string | null | undefined, code?: string | null, bucket?: string | null): RunKind | null {
  if (bucket === 'appliances' || bucket === 'furniture' || bucket === 'furnishings') return null;
  const n = String(name ?? '').toLowerCase(), c = String(code ?? '').toUpperCase();
  // (a code's prefix is not enough: HWF-S-1S-S is a wardrobe frame and shutter)
  if ((FILLER_CODE.test(c) || /\bfiller\b/.test(n)) && !/\bwith\b.*\bfiller|\bframe\b|\bcrack\b/.test(n)) return 'filler';
  if (TOP_CODE.test(c) || ((/\bcounter ?top\b|\bworktop\b/.test(n) || /(granite|quartz).*\b(material|supply)\b/.test(n))
    && !/display unit|removal|demoli|chipping|puncture|transportation|cutting|\bhole\b|dado|shield|pani patti|facia|l-angle/.test(n))) return 'countertop';
  if ((/\bskirting\b|\bplinth cover\b/.test(n)) && !/\b(frame|shutter|module|box|flooring|spc|hdf|tile|marble|demolition|installation)\b|\d+ ?mm skirting/.test(n)) return 'skirting';
  return null;
}
const FILLER_CODE = /^(KBF|KWF|KTF|GBF|GBSF|KBSF|GOLA-BSF|SMKBVF|SMKTVF|SMKTF|DW-KBF|DW-KWF|DW-KTF|HWF|INSWF|SFWF|LSF|DW-LSF|OMBF|OMWF|OMTF|OMBSF|GOLA-OMBF|DW-OMBF|VFB|VFW|DW-VFB|DW-VFW|VS-FILLER)/;
const TOP_CODE = /^(CT-UNIT|CT25MM|DW-CTOP|SCTP|CCT-)/;

/** The run a filler line closes, by its code or name. */
export function fillerPlaceOf(name: string | null | undefined, code?: string | null): RunPlace | null {
  const n = String(name ?? '').toLowerCase(), c = String(code ?? '').toUpperCase();
  if (/^(HWF|INSWF|SFWF)/.test(c) || /wardrobe/.test(n)) return 'wardrobe';
  if (/^(KWF|DW-KWF|OMWF|LSF|DW-LSF)/.test(c) || /\bwall\b|\bloft\b/.test(n)) return 'wall';
  if (/^(KTF|DW-KTF|SMKTVF|OMTF)/.test(c) || /\btall\b/.test(n)) return 'tall';
  return 'base';
}

/** Where a module stands in a run, from Nucleus's flags and class (or a V2 design's mount). */
export function runPlaceOf(m: { module_class?: string | null; flags?: { wall?: boolean; tall?: boolean; base?: boolean; suspended?: boolean } | null; mount?: string | null; category?: string | null } | null): RunPlace | null {
  if (!m) return null;
  const cls = `${m.module_class ?? ''} ${m.category ?? ''}`.toLowerCase();
  if (/wardrobe/.test(cls)) return 'wardrobe';
  if (m.flags?.tall || /\btall\b/.test(cls)) return 'tall';
  if (m.flags?.wall || /\bwall\b|\bloft\b/.test(cls) || m.mount === 'wall') return 'wall';
  if (m.flags?.base || /\bbase\b/.test(cls)) return 'base';
  return null;
}

/** The run rule over a design: each room's skirting, counter top and fillers, what its units call for against what its
 *  lines carry. Rooms are as the lines name them; a line with none is the home's. */
export function checkRuns(units: RunUnit[], lines: RunLine[], params: Record<string, number> = {}): RunCheck[] {
  const p = (k: string) => (Number.isFinite(params[k]) ? params[k] : ruleParam(k));
  const stock = p('run.skirting_length_mm'), over = p('run.counter_overhang_mm');
  const rooms = [...new Set([...units.map((u) => u.room), ...lines.map((l) => l.room)])];
  const out: RunCheck[] = [];
  for (const room of rooms) {
    const us = units.filter((u) => u.room === room && u.qty > 0), ls = lines.filter((l) => l.room === room);
    const sent = (k: RunKind, place?: RunPlace) => {
      const x = ls.filter((l) => l.kind === k && (!place || (l.place ?? 'base') === place));
      return { n: x.reduce((a, l) => a + l.qty, 0), m: x.every((l) => l.metres != null) && x.length ? r2(x.reduce((a, l) => a + l.metres! * l.qty, 0)) : null };
    };

    // skirting: every metre a unit stands on, in whole lengths for the room
    const sk = us.filter((u) => u.skirting_m > 0);
    if (sk.length) {
      const needed = r2(sk.reduce((a, u) => a + u.skirting_m * u.qty, 0));
      const priced = r2(sk.filter((u) => u.skirting_priced).reduce((a, u) => a + u.skirting_m * u.qty, 0));
      const costed = r2(sk.filter((u) => u.skirting_costed).reduce((a, u) => a + u.skirting_m * u.qty, 0));
      const lengths = Math.ceil((needed * 1000 - 1) / stock), s = sent('skirting');
      const open = r2(needed - priced);
      const short = open > 0 && s.n === 0;
      out.push({ room, kind: 'skirting', needed_m: needed, lengths, buy_m: r2((lengths * stock) / 1000), in_price_m: priced, in_cost_m: costed, sent: s.n, sent_m: s.m, short,
        from: [...new Set(sk.map((u) => u.code))],
        why: short
          ? `${open} m of skirting under ${sk.filter((u) => !u.skirting_priced).reduce((n, u) => n + u.qty, 0)} unit(s) is in no price and no skirting line carries it: ${lengths} length(s) of ${stock / 1000} m to buy, cut on site`
          : s.n ? `carried by ${s.n} skirting line(s)${s.m != null && s.m < open ? `, ${s.m} m of the ${open} m the units stand on` : ''}`
          : `in the units' own prices (${priced} m)` });
    }

    // the counter top: the kitchen base run a counter is laid over, at its depth and overhang
    const ct = us.filter((u) => u.counter_mm > 0);
    if (ct.length) {
      const needed = r2(ct.reduce((a, u) => a + (u.counter_mm * u.qty) / 1000, 0));
      const sqm = r2(ct.reduce((a, u) => a + (u.counter_mm * (u.depth_mm + over) * u.qty) / 1e6, 0));
      const s = sent('countertop'), short = s.n === 0;
      out.push({ room, kind: 'countertop', needed_m: needed, sqm, sent: s.n, sent_m: s.m, short, from: [...new Set(ct.map((u) => u.code))],
        why: short ? `${needed} m of base run (${sqm} sq m at ${over} mm past the units) waits for a counter top and no line carries one: the customer's choice of top, priced on its own`
          : `carried by ${s.n} counter top line(s)` });
    }

    // fillers: each run of base, wall or tall units, and each wardrobe, has one where it meets a wall
    for (const place of ['base', 'wall', 'tall', 'wardrobe'] as const) {
      const run = us.filter((u) => u.place === place);
      if (!run.length) continue;
      const s = sent('filler', place), short = s.n === 0;
      out.push({ room, kind: 'filler', place, needed_m: r2(run.reduce((a, u) => a + (u.width_mm * u.qty) / 1000, 0)), sent: s.n, sent_m: s.m, short, from: [...new Set(run.map((u) => u.code))],
        why: short ? `a ${place === 'wardrobe' ? 'wardrobe' : `${place} unit`} run with no filler: one closes it where it meets a wall (at least ${ruleParam('filler.least_mm')} mm), unless the plan shows it stands free`
          : `${s.n} filler(s) on the ${place} run` });
    }
  }
  return out;
}

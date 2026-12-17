// The standard discount (PD, 10 Nov 2026, docs/discount-system.md, part 1): what every customer gets from the schedule,
// with no approval, by the value of the quote. A schedule is value bands per class (rupees of MRP, a fraction off).
// Intelligent here means two things: a larger quote earns a larger band, and no unit is taken under its class's margin
// floor, so the discount on a line is the band's, lowered where the line's own headroom is smaller. Costs and margins
// stay inside this file; what leaves it for a person who sees no costs is the percent, never the headroom behind it.
//
// The schedule is a row of the price version's `discount` layer (key `schedule`): changed in New, checked, published.
// The numbers V2 starts with are placeholders (the offer's own bands); the real ones are PD's.
import type { ClassPolicy, Policy } from './types.ts';
import { classPolicy } from './nucleusPrice.ts';

export interface DiscountBand {
  /** the quote's MRP, in rupees, from which this band applies; the first band of a class starts at 0 */
  from: number;
  /** the standard discount, as a fraction of MRP (0.25 is 25%) */
  pct: number;
}
export interface DiscountSchedule {
  /** bands by class (modular, appliances, services...); '*' is every class without bands of its own */
  bands: Record<string, DiscountBand[]>;
  note?: string;
  decided?: string;
}
export type DiscountRows = { schedule?: DiscountSchedule; ladder?: import('./authority.ts').Ladder; quota?: import('./authority.ts').QuotaRule; flow?: import('./flow.ts').FlowRule };

/** the least a band may be and the most: a standard discount is never more than this fraction of MRP */
export const MAX_STANDARD = 0.6;

/** A schedule as people write it, made whole: bands sorted, rounded to 0.01% and checked on their own (no policy yet). */
export function cleanSchedule(x: unknown): DiscountSchedule {
  const s = (x ?? {}) as Partial<DiscountSchedule>;
  if (!s.bands || typeof s.bands !== 'object' || Array.isArray(s.bands) || !Object.keys(s.bands).length) throw new Error('a schedule needs bands for at least one class');
  const bands: DiscountSchedule['bands'] = {};
  for (const [cls, raw] of Object.entries(s.bands)) {
    if (!cls.trim()) throw new Error('a class needs a name');
    if (!Array.isArray(raw) || !raw.length) throw new Error(`${cls}: give at least one band`);
    const list = raw.map((b) => {
      const from = Number((b as DiscountBand).from), pct = Number((b as DiscountBand).pct);
      if (!Number.isFinite(from) || from < 0) throw new Error(`${cls}: a band starts at a quote value of 0 or more`);
      if (!Number.isFinite(pct) || pct < 0 || pct > MAX_STANDARD) throw new Error(`${cls}: a discount is from 0 to ${Math.round(MAX_STANDARD * 100)}% (give 0.25 for 25%)`);
      return { from: Math.round(from), pct: +pct.toFixed(4) };
    }).sort((a, b) => a.from - b.from);
    if (list[0].from !== 0) throw new Error(`${cls}: the first band starts at 0, so every quote has a discount`);
    for (let i = 1; i < list.length; i++) if (list[i].from === list[i - 1].from) throw new Error(`${cls}: two bands start at ₹${list[i].from}`);
    bands[cls.trim()] = list;
  }
  return { bands, ...(s.note?.trim() ? { note: s.note.trim() } : {}), ...(s.decided?.trim() ? { decided: s.decided.trim() } : {}) };
}

/** The bands that apply to a class: its own, else every class's. */
export const bandsOf = (s: DiscountSchedule, cls: string): DiscountBand[] | null => s.bands[cls] ?? s.bands['*'] ?? null;

/** The scheduled discount for a quote of this value: the last band that has begun. No bands for the class: none. */
export function bandAt(bands: DiscountBand[] | null, value: number): number {
  if (!bands) return 0;
  let pct = 0;
  for (const b of bands) if (value >= b.from) pct = b.pct;
  return pct;
}

/** How far a class can be discounted before a sale falls under its margin floor: the list price carries the class's
 *  markup, which holds the target margin at the deepest discount; the floor is lower, so the headroom is past it.
 *  `layer` is the channel, brand and list multipliers on top of the markup. Null when the class states no floor (a price
 *  stated outright by Nucleus or the HomeLane Store). */
export function classHeadroom(p: ClassPolicy | undefined, layer = 1): number | null {
  if (!p || !('margin' in p)) return null;
  const h = 1 - ((1 - p.discount.max) * (1 - p.margin.target)) / (layer * (1 - p.margin.floor));
  return +Math.max(0, h).toFixed(4);
}

/** How far one line can be discounted before its own margin on order value falls to the floor. cost is ex GST, mrp the
 *  list price with GST. Null when the cost is not known. */
export function lineHeadroom(mrp: number, cost: number | null, floor: number | null, gstPct: number): number | null {
  if (cost == null || floor == null || !(mrp > 0) || !(cost >= 0)) return null;
  return +Math.max(0, 1 - (cost * (1 + gstPct / 100)) / (mrp * (1 - floor))).toFixed(4);
}

export interface ScheduleProblem { class: string; from: number; pct: number; why: string; headroom_pct?: number }

/** What is wrong with a schedule against a version's policy, by arithmetic alone (no item): a quote never earns less
 *  for being larger, a class has bands only if it exists, and no band is past the class's headroom at the floor. */
export function scheduleProblems(s: DiscountSchedule, policy: Policy): ScheduleProblem[] {
  const out: ScheduleProblem[] = [];
  for (const [cls, bands] of Object.entries(s.bands)) {
    for (let i = 1; i < bands.length; i++)
      if (bands[i].pct < bands[i - 1].pct) out.push({ class: cls, from: bands[i].from, pct: bands[i].pct, why: `a larger quote earns less (${Math.round(bands[i].pct * 100)}% from ₹${bands[i].from}, ${Math.round(bands[i - 1].pct * 100)}% from ₹${bands[i - 1].from})` });
    if (cls === '*') continue;
    const p = classPolicy(policy, cls);
    if (!p) { out.push({ class: cls, from: 0, pct: bands[0].pct, why: `the price version has no class ${cls}` }); continue; }
    const room = classHeadroom(p);
    if (room == null) continue;
    for (const b of bands) if (b.pct > room + 1e-9) out.push({ class: cls, from: b.from, pct: b.pct, headroom_pct: +(room * 100).toFixed(1), why: `${Math.round(b.pct * 100)}% is past the ${+(room * 100).toFixed(1)}% this class can give before its margin floor` });
  }
  return out;
}

export interface QuoteLine {
  /** a label for the line (an item code, a room) */
  id?: string;
  class: string;
  /** the line's list price with GST, for its quantity */
  mrp: number;
  /** what it costs us, ex GST, for its quantity; absent when the caller sees none */
  cost?: number | null;
}
export interface LineDiscount { id?: string; class: string; mrp: number; scheduled: number; headroom: number | null; applied: number; capped: boolean; uncosted: boolean }
export interface StandardDiscount {
  /** the quote's value in MRP, the figure the bands read */
  value: number;
  lines: LineDiscount[];
  /** the percent of the quote's MRP given, over all lines */
  overall: number;
  /** the rupees off */
  off: number;
  /** how many lines were lowered to hold their floor */
  capped: number;
  /** the schedule that gave it was present */
  scheduled: boolean;
}

/** The standard discount for a quote: each line gets its class's band for the quote's value, lowered to the line's own
 *  headroom where that is smaller. With no schedule there is none. */
export function standardDiscount(s: DiscountSchedule | undefined, policy: Policy, lines: QuoteLine[]): StandardDiscount {
  const value = lines.reduce((a, l) => a + l.mrp, 0);
  const out: LineDiscount[] = lines.map((l) => {
    const scheduled = s ? bandAt(bandsOf(s, l.class), value) : 0;
    const p = classPolicy(policy, l.class);
    const floor = p && 'margin' in p ? p.margin.floor : null;
    const headroom = lineHeadroom(l.mrp, l.cost ?? null, floor, policy.gst_pct);
    const applied = headroom == null ? scheduled : Math.min(scheduled, headroom);
    return { ...(l.id != null ? { id: l.id } : {}), class: l.class, mrp: l.mrp, scheduled, headroom, applied: +applied.toFixed(4), capped: headroom != null && headroom < scheduled, uncosted: headroom == null && scheduled > 0 };
  });
  const off = out.reduce((a, l) => a + l.mrp * l.applied, 0);
  return { value, lines: out, overall: value > 0 ? +(off / value).toFixed(4) : 0, off: Math.round(off), capped: out.filter((l) => l.capped).length, scheduled: !!s };
}

/** The schedule HomeLane's offer already gives, as a starting point (the offer, 7 Oct 2026, v1's card): the class's
 *  deepest default discount from the order minimum, the offer's share of it under. Placeholders until PD sets the real bands. */
export function scheduleFromOffer(policy: Policy): DiscountSchedule {
  // with no offer in the version, one band from 0 at the class's discount
  const min = policy.order?.offer?.min_order ?? 0 /* confidential: set in the price version, not in this public copy */, below = policy.order?.offer?.below ?? 1 /* confidential: set in the price version, not in this public copy */;
  const bands: DiscountSchedule['bands'] = {};
  for (const [cls, p] of Object.entries(policy.classes)) {
    if (!('discount' in p)) continue;
    const full = +p.discount.min.toFixed(4);
    bands[cls] = min > 0 ? [{ from: 0, pct: +(full * below).toFixed(4) }, { from: min, pct: full }] : [{ from: 0, pct: full }];
  }
  return { bands, note: "placeholder: the offer's own bands as bands by quote value, until PD sets the schedule", decided: 'placeholder (not decided)' };
}

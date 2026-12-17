// The standard discount in the store (PD, 10 Nov 2026, docs/discount-system.md part 1): the schedule is one row of the
// price version's 'discount' layer, changed in New like any policy row, and the simulator prices a sample quote on a
// version with it. The engine's discount.ts does the arithmetic; this reads and writes the rows.
import { cleanSchedule, configure, scheduleFromOffer, scheduleProblems, standardDiscount, type DiscountSchedule, type DiscountQuoteLine, type ScheduleProblem, type StandardDiscount } from '@v2/engine';
import { catalogue } from './check.ts';
import type { Store, Who } from './store.ts';

export const SCHEDULE_KEY = 'schedule';

export interface ScheduleView {
  version: string;
  /** the schedule this version holds, else null */
  schedule: DiscountSchedule | null;
  /** Latest's, for what changed */
  latest: DiscountSchedule | null;
  problems: ScheduleProblem[];
  /** the classes the version prices (a schedule may name only these, or '*') */
  classes: string[];
  /** what the offer gives today as bands, to start from */
  from_offer: DiscountSchedule;
}

export async function scheduleOf(store: Store, version?: string): Promise<ScheduleView> {
  const latest = await store.latestId();
  const id = version ?? (await store.newId()) ?? latest;
  if (!id) throw new Error('no price version');
  const v = await store.version(id);
  const was = latest && latest !== id ? (await store.version(latest)).policy.discount?.schedule ?? null : v.policy.discount?.schedule ?? null;
  const schedule = v.policy.discount?.schedule ?? null;
  return { version: id, schedule, latest: was, problems: schedule ? scheduleProblems(schedule, v.policy) : [], classes: Object.keys(v.policy.classes).sort(), from_offer: scheduleFromOffer(v.policy) };
}

/** The schedule set in a New version (the caller opens New): checked on its own and against the version's classes. A
 *  schedule with a problem is still written when `allowProblems` is set, so a person can see it fail the check; the
 *  publish is what stops it. */
export async function saveSchedule(store: Store, version: string, input: unknown, who: Who & { source: string }) {
  const s = cleanSchedule(input);
  const v = await store.version(version);
  const unknown = Object.keys(s.bands).filter((c) => c !== '*' && !v.policy.classes[c]);
  if (unknown.length) throw new Error(`${version} prices no class ${unknown.join(', ')}: ${Object.keys(v.policy.classes).join(', ')}`);
  await store.setPolicy(version, 'discount', SCHEDULE_KEY, s, who);
  return { version, schedule: s, problems: scheduleProblems(s, v.policy) };
}

export interface SimLineIn { code?: string; qty?: number; class?: string; mrp?: number }
export interface Simulated extends StandardDiscount { version: string; unpriced: string[] }

/** A sample quote priced on a version: lines by item code and quantity (priced and costed by the engine), or by class and
 *  MRP (no cost, so no headroom). The standard discount the schedule gives it, line by line. */
export async function simulate(store: Store, lines: SimLineIn[], o: { version?: string; schedule?: DiscountSchedule } = {}): Promise<Simulated> {
  const id = o.version ?? (await store.newId()) ?? (await store.latestId());
  if (!id) throw new Error('no price version');
  if (!lines.length) throw new Error('give at least one line');
  const v = await store.version(id), cat = await catalogue(store);
  const byCode = new Map(cat.live.map((it) => [it.code, it]));
  const out: DiscountQuoteLine[] = [], unpriced: string[] = [];
  for (const l of lines) {
    const qty = l.qty == null ? 1 : Number(l.qty);
    if (!(qty > 0)) throw new Error(`${l.code ?? l.class}: a quantity is more than 0`);
    if (l.code) {
      const it = byCode.get(l.code);
      if (!it) { unpriced.push(`${l.code}: not a live item`); continue; }
      const c = await configure(it, {}, cat.ctx(v));
      if (c.boq.price == null) { unpriced.push(`${l.code}: no price on ${id}`); continue; }
      out.push({ id: l.code, class: String(c.boq.by_class[0]?.class ?? c.class), mrp: c.boq.price * qty, cost: c.boq.missing.length ? null : c.boq.cost * qty });
    } else {
      const mrp = Number(l.mrp);
      if (!l.class || !(mrp > 0)) throw new Error('a line is an item code, or a class and an MRP');
      out.push({ id: l.class, class: l.class, mrp: mrp * qty, cost: null });
    }
  }
  if (!out.length) throw new Error(`nothing could be priced: ${unpriced.join('; ')}`);
  return { ...standardDiscount(o.schedule ?? v.policy.discount?.schedule, v.policy, out), version: id, unpriced };
}

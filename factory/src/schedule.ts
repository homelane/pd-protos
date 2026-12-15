// The forecast: the day's plan run day by day over the horizon, so every project ready to produce gets a slot (the day it
// is cut, at which factory) and from that its dispatch and its handover to the customer, against the handover it is due.
// It runs twice. First each project only at its own factory (the one Homebook gave it, else every factory home to its
// city), to find when its own factory has room. Then with the buffer rules: a project waits for its own factory up to
// wait_days; past that, or when waiting makes it late, another factory may take it if it hands over at least
// min_gain_days sooner, no more than max_extra_days further on the road, and in another region only as cross_region
// allows. Each day draws its boards from stock and the purchases it raises arrive as the stock rows say.
import type { Project } from './parts.ts';
import { addDays, days, plan, type Decision, type Plan, type PlanOpts } from './planner.ts';
import { makeDays, reachOf, type State, type StockRow } from './store.ts';

export interface Slot {
  project: string; city: string;
  status: 'slotted' | 'no slot in the horizon' | 'on hold' | 'not ready' | 'in a batch' | 'in production' | 'no modular work';
  home: string[];
  /** the day it is cut, and where */
  date: string | null; factory: string | null; moved: Decision['moved'] | null;
  /** when it leaves the factory, and its handover to the customer */
  dispatch: string | null; handover: string | null;
  /** the handover it is due (programme, promise told or move-in) */
  due: string | null; binding: string | null;
  /** days its forecast handover is after the one it is due, and what that costs */
  slip: number; cost: number;
  /** first slot at its own factory, had it waited */
  home_slot: { date: string; factory: string } | null;
  why: string;
}
/** A board on a day of the forecast: what was there, what came in, what the day cut, what is left, what was ordered. */
export interface BoardDay {
  date: string; board: string; kind: 'msl' | 'jit';
  /** MSL rows: the minimum stock level and what a top-up fills to */
  msl: number; max: number;
  /** on hand at the start of the day, arrivals that day included; arrived that day; cut that day; left at the end */
  open: number; arrived: number; drawn: number; close: number;
  /** ordered that day (a top-up or a just-in-time purchase), and on order for later days after it */
  raised: number; raised_kind: string; pending: number;
}
export interface Forecast { from: string; horizon: number; today: Plan; slots: Slot[];
  /** every board, every day of the run (with full: true, every day of the horizon) */
  boards: BoardDay[];
  /** the day's plan for each day of the run, parts and all: what the boards were cut for */
  plans: Plan[] }

function simulate(projects: Project[], st: State, from: string, opts: PlanOpts, full = false) {
  const s: State = structuredClone(st), R = st.rules;
  const days_: Plan[] = [], first = new Map<string, { date: string; d: Decision }>(), boards: BoardDay[] = [];
  const sum = (row: StockRow, f: (on: string) => boolean) => row.arrivals.filter((a) => f(a.on)).reduce((n, a) => n + a.sheets, 0);
  for (let i = 0; i < R.buffer.horizon_days; i++) {
    const date = addDays(from, i);
    const opening = new Map(s.stock.map((r) => [r.board, { open: r.on_hand + sum(r, (on) => on <= date), arrived: sum(r, (on) => on === date) }]));
    const pl = plan(projects, s, date, { ...opts, from });
    days_.push(pl);
    for (const d of pl.decisions) if (d.status === 'chosen') { first.set(d.project, { date, d }); s.planned[d.project] = `forecast ${date}`; }
    for (const [board, n] of Object.entries(pl.drawn)) { const row = s.stock.find((r) => r.board === board); if (row) row.on_hand -= n; }
    for (const pr of pl.purchases) {
      let row = s.stock.find((r) => r.board === pr.board);
      if (!row) { row = { board: pr.board, sap: null, kind: 'jit', on_hand: 0, msl: 0, max: 0, lead_days: R.default_lead_days, arrivals: [] } as StockRow; s.stock.push(row); }
      row.arrivals.push({ sheets: pr.sheets, on: pr.arrives, ref: `forecast ${date}` });
    }
    for (const r of s.stock) {
      const o = opening.get(r.board) ?? { open: 0, arrived: 0 }, drawn = pl.drawn[r.board] ?? 0, pr = pl.purchases.find((x) => x.board === r.board);
      boards.push({ date, board: r.board, kind: r.kind, msl: r.msl, max: r.max, open: o.open, arrived: o.arrived, drawn, close: o.open - drawn, raised: pr?.sheets ?? 0, raised_kind: pr?.kind ?? '', pending: sum(r, (on) => on > date) });
    }
    if (!full && !pl.decisions.some((d) => d.status === 'deferred')) break;
  }
  return { days: days_, first, boards };
}

export function forecast(projects: Project[], st: State, from: string, o: { full?: boolean } = {}): Forecast {
  const R = st.rules, cache: NonNullable<PlanOpts['cache']> = new Map();
  const own = simulate(projects, st, from, { homeOnly: true, cache });
  const homeSlot = new Map(projects.map((p) => { const f = own.first.get(p.id); return [p.id, f ? { date: f.date, factory: f.d.factory! } : null] as const; }));
  const run = simulate(projects, st, from, { homeSlot, cache }, o.full);
  const today = run.days[0];
  const fname = (id: string) => st.factories.find((f) => f.id === id)?.name ?? id;
  const byId = new Map(projects.map((p) => [p.id, p]));

  const slots: Slot[] = today.decisions.map((d0) => {
    const p = byId.get(d0.project)!, got = run.first.get(d0.project);
    const base: Slot = { project: d0.project, city: p.city, status: 'slotted', home: d0.home, date: null, factory: null, moved: null, dispatch: null, handover: null, due: d0.due?.handover ?? null, binding: d0.due?.binding ?? null, slip: 0, cost: 0, home_slot: homeSlot.get(d0.project) ?? null, why: '' };
    const fixed: Record<string, Slot['status']> = { 'already planned': 'in a batch', 'in production': 'in production', 'not ready': 'not ready', 'on hold': 'on hold', 'no modular work': 'no modular work' };
    if (fixed[d0.status]) return { ...base, status: fixed[d0.status], why: d0.why.at(-1) ?? '' };
    if (!got) {
      const last = run.days.at(-1)!.decisions.find((x) => x.project === d0.project);
      return { ...base, status: 'no slot in the horizon', why: `No slot within ${R.buffer.horizon_days} days. ${last?.why.at(-1) ?? ''}`.trim() };
    }
    const d = got.d, f = st.factories.find((x) => x.id === d.factory)!, extra = reachOf(f, p.city) ?? 0;
    const dispatch = addDays(got.date, makeDays(f, R)), handover = addDays(dispatch, extra + R.site_days);
    const slip = base.due ? Math.max(0, days(base.due, handover)) : 0;
    return { ...base, date: got.date, factory: d.factory!, moved: d.moved ?? null, dispatch, handover, slip, cost: slip * R.late_cost_per_day,
      why: d.moved ? d.why.find((w) => w.startsWith('Moved from')) ?? '' : got.date === from ? 'Today, at its own factory.' : 'At its own factory, the first day it has room.' };
  });

  // what a project waiting today can expect
  for (const d of today.decisions.filter((x) => x.status === 'deferred')) {
    const s = slots.find((x) => x.project === d.project)!;
    d.why.push(s.date ? `Forecast: cut ${s.date} at ${fname(s.factory!)}${s.moved ? ' (moved)' : ''}, hands over ${s.handover}${s.slip ? `, ${s.slip} day${s.slip === 1 ? "" : "s"} after ${s.due} (₹${s.cost.toLocaleString('en-IN')})` : ` against ${s.due}`}.` : `Forecast: no slot within ${R.buffer.horizon_days} days.`);
  }
  return { from, horizon: R.buffer.horizon_days, today, slots, boards: run.boards, plans: run.days };
}

// Which projects go to production today, at which factory, through which route. Every project ready to produce (R2P)
// is placed on its programme (45, 55 or 75 days from All-Set-Go to handover, by its work mix, Timeline's SOP): its
// handover is due at the earliest of the programme's end, the date the customer was told and its move-in date less the
// buffer; from that, the day it must dispatch (less the days at site) and the last day it can start (less its factory's
// route). Scored by days late against that, urgency, open escalations in Homebook, waiting and a person's escalation,
// highest first, it goes to a factory that serves its city with room at every stage of its route (cutting tried by
// nesting the day with it; edge banding, drilling, assembly and packing by their day's capacity), as long as every
// board it needs is in stock (MSL) or has arrived (just in time). What can't go says why; a board it waits for becomes a
// purchase.
import { catalogue } from './catalogue.ts';
import { nestConfig, nestParts } from './nesting.ts';
import { partsOf, type NotCut, type Part, type Project, type Skipped } from './parts.ts';
import { dayCapacity, downOn, makeDays, reachOf, STAGE_UNIT, STAGES, typeOf, worksOn, type Factory, type Machine, type Purchase, type Stage, type State, type StockRow } from './store.ts';

export type Status = 'chosen' | 'deferred' | 'not ready' | 'on hold' | 'already planned' | 'in production' | 'no modular work';
export type DueState = 'late' | 'start now' | 'at risk' | 'on track';

/** Where a project stands on its programme. */
export interface Due {
  programme: number; programme_why: string;
  /** All-Set-Go (R2P), and how far into the programme today is */
  start: string; day: number;
  handover: string; binding: 'programme' | 'promise told' | 'move-in';
  dispatch_by: string; latest_start: string; make_days: number;
  /** extra days on the road from the factory it is reckoned through (0 at its own) */
  transit_days: number;
  /** days to spare before the latest start; below 0, it will hand over late by that many days if started today */
  slack: number; state: DueState; late_days: number;
}
export interface Decision {
  project: string; status: Status; score: number; why: string[];
  due: Due | null; late_cost: number;
  escalations: { level: string; about: string }[];
  factory?: string; nesting?: string; drilling?: string | null;
  panels: number; holes: number; modules: number; skipped: Skipped[];
  notCut: NotCut[]; assumed: string[];
  /** what it asks of each stage: sheets cut, panels banded, panels drilled, modules assembled and packed */
  demand: Record<Stage, number>;
  /** sheets it would take nested alone, by board */
  alone: Record<string, number>;
  /** boards it waits for: sheets short, sheets it needs of that board in all, the kind of board, when it can have them */
  short?: { board: string; sheets: number; need: number; kind: 'msl' | 'jit' | 'unknown'; earliest: string }[];
  /** its own factories: the one Homebook gave it, else every factory home to its city */
  home: string[];
  /** taken by a factory other than its own, under the buffer rules */
  moved?: { from: string[]; to: string; extra_days: number; gain_days: number | null; rule: string };
  /** it takes the reserve: late or escalated */
  urgent: boolean;
}
/** How a day is planned inside a run of days (the forecast): see schedule.ts. */
export interface PlanOpts {
  /** each project at its own factory only: the first pass, to find when its own factory has a slot */
  homeOnly?: boolean;
  /** each project's first slot at its own factory in the first pass (null: none within the horizon) */
  homeSlot?: Map<string, { date: string; factory: string } | null>;
  /** the day the run starts: waiting is counted from it */
  from?: string;
  /** a project's parts and its sheets alone, worked out once for a run of days */
  cache?: Map<string, { x: ReturnType<typeof partsOf>; alone: Record<string, number> }>;
}
export interface MachineLoad { factory: string; machine: string; name: string; format: string; cut: 'nest' | 'saw'; capacity: number;
  /** what is left for this plan: the day less the reserve, less what earlier batches the same day cut */
  usable: number; earlier: number; sheets: number; projects: string[];
  /** the day less what earlier batches cut, reserve and all: what an urgent project may use */
  all: number; working: boolean }
export interface StageLoad { factory: string; stage: Stage; unit: string; machines: string[]; capacity: number; usable: number; all: number; earlier: number; used: number; lead_days: number }
export interface Plan { date: string; decisions: Decision[]; loads: MachineLoad[]; stages: StageLoad[]; purchases: Purchase[]; parts: Record<string, Part[]>;
  /** sheets of each board the day takes from stock */
  drawn: Record<string, number> }

const DAY = 86400000;
export const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** The programme a project is on: a person's choice, else by its work mix (all modular: short; other trades: standard;
 *  many other lines: long). */
export function programmeOf(p: Project, st: State): { days: number; why: string } {
  const R = st.rules.programme, o = st.overrides[p.id]?.programme;
  if (o) return { days: o, why: `${o} days, set by ${st.overrides[p.id].by || 'a person'}` };
  const mods = catalogue().modules, other = p.lines.filter((l) => !mods[l.code]).length;
  if (!other) return { days: R.short, why: `${R.short} days: all modular` };
  if (other >= R.long_from_other_lines) return { days: R.long, why: `${R.long} days: ${other} lines beyond modular` };
  return { days: R.standard, why: `${R.standard} days: ${plural(other, 'line')} beyond modular` };
}

/** Where a project stands on its programme, through a factory's route (or the default days to make). */
export function dueOf(p: Project, st: State, date: string, f?: Factory | null, extra = 0): Due | null {
  if (!p.r2p) return null;
  const R = st.rules, pr = programmeOf(p, st);
  const cands: [string, Due['binding']][] = [[addDays(p.r2p, pr.days), 'programme']];
  if (p.promised) cands.push([p.promised, 'promise told']);
  if (p.moveIn) cands.push([addDays(p.moveIn, -R.move_in_buffer_days), 'move-in']);
  const [handover, binding] = cands.sort((a, b) => a[0].localeCompare(b[0]))[0];
  const make = makeDays(f, R), dispatch_by = addDays(handover, -R.site_days), latest_start = addDays(dispatch_by, -make - extra);
  const slack = days(date, latest_start);
  const state: DueState = slack < 0 ? 'late' : slack <= R.start_now_days ? 'start now' : slack <= R.at_risk_days ? 'at risk' : 'on track';
  return { programme: pr.days, programme_why: pr.why, start: p.r2p, day: days(p.r2p, date), handover, binding, dispatch_by, latest_start, make_days: make, transit_days: extra, slack, state, late_days: Math.max(0, -slack) };
}

/** The stock a plan can draw on today: on hand plus what has arrived by the day, by board. */
function available(stock: StockRow[], date: string) {
  const m = new Map<string, number>();
  for (const s of stock) m.set(s.board, s.on_hand + s.arrivals.filter((a) => a.on <= date).reduce((n, a) => n + a.sheets, 0));
  return m;
}

/** What a project's parts ask of each stage. A saw cuts no holes, so every drilled part goes to the drilling centre. */
function demandOf(parts: Part[], modules: number, cut: 'nest' | 'saw', sheets: number): Record<Stage, number> {
  return {
    cutting: sheets,
    'edge banding': parts.filter((p) => p.band.long + p.band.short > 0).length,
    drilling: parts.filter((p) => p.ops.some((o) => cut === 'saw' || o.side !== 'A')).length,
    assembly: modules, packing: modules,
  };
}

/** A project's own factories: the one Homebook gave it, else every active factory home to its city. */
export function homeOf(p: Project, st: State): Factory[] {
  const given = p.factory ? st.factories.find((f) => f.active && p.factory!.toLowerCase().includes(f.name.toLowerCase())) : null;
  return given ? [given] : st.factories.filter((f) => f.active && reachOf(f, p.city) === 0);
}
/** Late, escalated here or escalated in Homebook: the reserve opens to it. */
const isUrgent = (d: Pick<Decision, 'due' | 'escalations'>, st: State, id: string) => !!d.due?.late_days || st.overrides[id]?.priority === 'escalated' || d.escalations.length > 0;

export function plan(projects: Project[], st: State, date: string, opts: PlanOpts = {}): Plan {
  const R = st.rules, decisions: Decision[] = [], parts: Record<string, Part[]> = {};
  const stockOf = new Map(st.stock.map((s) => [s.board, s]));
  const zero = () => Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage, number>;
  const earlierOf = (key: string) => st.batches.filter((b) => b.date === date).reduce((n, b) => n + (b.loads?.[key] ?? 0), 0);
  const defaultFactory = st.factories.find((f) => f.active) ?? null;

  // 1. who may go at all, and how much each matters
  for (const p of projects) {
    const esc = p.escalations ?? [];
    const home = homeOf(p, st);
    const base: Decision = { project: p.id, status: 'deferred', score: 0, why: [], due: null, late_cost: 0, escalations: esc, panels: 0, holes: 0, modules: 0, skipped: [], notCut: [], assumed: [], demand: zero(), alone: {}, home: home.map((f) => f.id), urgent: false };
    const o = st.overrides[p.id];
    // the programme's dates through the factory it would most likely go to (its own in Homebook, else the first)
    const likely = home[0] ?? defaultFactory;
    base.due = dueOf(p, st, date, likely);
    if (st.planned[p.id]) { decisions.push({ ...base, status: 'already planned', why: [`In batch ${st.planned[p.id]}.`] }); continue; }
    if (p.started) { decisions.push({ ...base, status: 'in production', why: ['Production has started on it in Homebook.'] }); continue; }
    if (!p.r2p) { decisions.push({ ...base, status: 'not ready', why: ['Not ready to produce (R2P) in Homebook yet: its programme has not started.'] }); continue; }
    const cached = opts.cache?.get(p.id);
    const x = cached?.x ?? partsOf(p);
    const d: Decision = { ...base, panels: x.parts.length, holes: x.parts.reduce((n, q) => n + q.ops.length, 0), modules: x.modules, skipped: x.skipped, notCut: x.notCut, assumed: [...new Set(x.parts.filter((q) => q.assumed).map((q) => `${q.module} ${q.name}: ${q.assumed}`))] };
    if (!x.parts.length) { decisions.push({ ...d, status: 'no modular work', why: [x.skipped.length ? `None of its ${x.skipped.length} lines is a V2 module.` : 'No modular lines in its design.'] }); continue; }
    parts[p.id] = x.parts;
    if (cached) d.alone = { ...cached.alone };
    else for (const s of nestParts(x.parts, 1, nestConfig(st)).sheets) d.alone[s.board] = (d.alone[s.board] ?? 0) + 1;
    opts.cache?.set(p.id, { x, alone: d.alone });
    const u = d.due!;
    d.why.push(`Programme ${u.programme_why}, from All-Set-Go ${u.start}: day ${u.day} of ${u.programme}. Handover due ${u.handover}${u.binding === 'programme' ? '' : ` (${u.binding === 'promise told' ? 'the date the customer was told' : `move-in less ${R.move_in_buffer_days} days`}, before the programme's end)`}; dispatch by ${u.dispatch_by}; start by ${u.latest_start}.`);
    if (u.late_days) d.why.push(`Late: started today it hands over ${plural(u.late_days, 'day')} after ${u.handover} (₹${(u.late_days * R.late_cost_per_day).toLocaleString('en-IN')} at ₹${R.late_cost_per_day.toLocaleString('en-IN')} a day).`);
    else d.why.push(u.state === 'start now' ? `Start now: ${plural(u.slack, 'day')} to spare.` : `${plural(u.slack, 'day')} to spare.`);
    if (o?.priority === 'hold') { d.why.push(`Held by ${o.by}${o.note ? `: ${o.note}` : ''}.`); decisions.push({ ...d, status: 'on hold' }); continue; }
    d.late_cost = u.late_days * R.late_cost_per_day;
    const waiting = Math.max(0, days(p.r2p, date));
    const levels = esc.reduce((n, e) => n + (Number(e.level.replace(/\D/g, '')) || 1), 0);
    d.score = u.late_days * R.weights.late + Math.max(0, R.window_days - Math.max(u.slack, 0)) * R.weights.urgency + waiting * R.weights.waiting + levels * R.weights.escalation + (o?.priority === 'escalated' ? R.weights.escalated : 0);
    if (esc.length) d.why.push(`${plural(esc.length, 'open escalation')} in Homebook: ${esc.map((e) => `${e.level} ${e.about}`.trim()).join('; ')}.`);
    if (o?.priority === 'escalated') d.why.push(`Escalated here by ${o.by}${o.note ? `: ${o.note}` : ''}.`);
    d.score = Math.round(d.score);
    d.urgent = R.buffer.reserve_for_urgent && isUrgent(d, st, p.id);
    decisions.push(d);
  }

  // 2. the factories: each cutting machine, and every stage's day
  const cutters: { f: Factory; m: Machine; drill: Machine | null; load: MachineLoad; parts: Part[] }[] = [];
  const stages: StageLoad[] = [];
  for (const f of st.factories.filter((x) => x.active)) {
    const active = f.machines.filter((m) => m.active);
    const drill = active.find((m) => typeOf(st, m)?.stage === 'drilling') ?? null;
    for (const m of active.filter((x) => typeOf(st, x)?.stage === 'cutting')) {
      const t = typeOf(st, m)!, working = worksOn(f, date) && !downOn(m, date), cap = working ? dayCapacity(f, m) : 0, earlier = earlierOf(m.id);
      cutters.push({ f, m, drill, parts: [], load: { factory: f.id, machine: m.id, name: `${f.name}, ${m.name}`, format: t.cut === 'saw' ? 'ptx' : m.format ?? 'mpr', cut: t.cut ?? 'nest', capacity: cap, usable: Math.max(0, Math.floor(cap * (1 - R.reserve_pct / 100)) - earlier), all: Math.max(0, cap - earlier), earlier, sheets: 0, projects: [], working } });
    }
    for (const step of f.route.filter((s) => s.stage !== 'cutting')) {
      const ms = active.filter((m) => typeOf(st, m)?.stage === step.stage), cap = worksOn(f, date) ? ms.filter((m) => !downOn(m, date)).reduce((n, m) => n + dayCapacity(f, m), 0) : 0, earlier = earlierOf(`${f.id}|${step.stage}`);
      stages.push({ factory: f.id, stage: step.stage, unit: STAGE_UNIT[step.stage], machines: ms.map((m) => m.name), capacity: cap, usable: Math.max(0, Math.floor(cap * (1 - R.reserve_pct / 100)) - earlier), all: Math.max(0, cap - earlier), earlier, used: 0, lead_days: step.lead_days });
    }
  }
  const stageOf = (f: string, s: Stage) => stages.find((x) => x.factory === f && x.stage === s);

  // 3. highest first: a factory with room at every stage, and the boards to make it
  const avail = available(st.stock, date), purchases = new Map<string, Purchase>();
  /** the boards projects wait for: what they will need in all, and who */
  const waiting = new Map<string, { need: number; for: string[] }>();
  const byId = new Map(projects.map((p) => [p.id, p]));
  const queue = decisions.filter((d) => d.status === 'deferred').sort((a, b) => b.score - a.score || (a.due?.latest_start ?? '9').localeCompare(b.due?.latest_start ?? '9') || a.project.localeCompare(b.project));
  for (const d of queue) {
    const p = byId.get(d.project)!, mine = parts[p.id];
    const B = R.buffer, homeIds = new Set(d.home), homeRegion = st.factories.find((f) => homeIds.has(f.id))?.region ?? null;
    const reachable = cutters.filter((x) => reachOf(x.f, p.city) !== null);
    if (!reachable.length) { d.why.push(`No active factory with a cutting machine reaches ${p.city}.`); continue; }
    // its own factory's first slot (the first pass), and its handover there
    const hs = opts.homeSlot ? opts.homeSlot.get(p.id) ?? null : undefined;
    const homeF = hs ? st.factories.find((f) => f.id === hs.factory)! : null;
    const homeHandover = hs ? addDays(hs.date, makeDays(homeF, R) + R.site_days) : null;
    const lateAtHome = hs === null || (!!homeHandover && !!d.due && homeHandover > d.due.handover);
    const waitDays = hs ? days(opts.from ?? date, hs.date) : Infinity;
    const refused: string[] = [];
    const allowed = reachable.filter((x) => {
      if (!x.load.working) return false;
      if (homeIds.has(x.f.id) || !homeIds.size) return true;
      if (opts.homeOnly) return false;
      const extra = reachOf(x.f, p.city)!;
      if (extra > B.max_extra_days) { refused.push(`${x.f.name} is ${plural(extra, 'day')} further on the road (at most ${B.max_extra_days})`); return false; }
      if (homeRegion && x.f.region !== homeRegion && (B.cross_region === 'never' || (B.cross_region === 'late only' && !lateAtHome))) { refused.push(`${x.f.name} is in the ${x.f.region}: another region only ${B.cross_region === 'never' ? 'never' : 'for a project late at its own factory'}`); return false; }
      if (hs === undefined) return true;
      if (!lateAtHome && waitDays <= B.wait_days) { refused.push(`its own factory has a slot on ${hs!.date}, within the ${plural(B.wait_days, 'day')} it waits`); return false; }
      return true;
    });
    const full: string[] = [];
    const tries = allowed.map((x) => {
      const cfg = nestConfig(st, x.m), together = nestParts([...x.parts, ...mine], 1, cfg).sheets;
      const delta = new Map<string, number>();
      for (const s of together) delta.set(s.board, (delta.get(s.board) ?? 0) + 1);
      for (const s of nestParts(x.parts, 1, cfg).sheets) delta.set(s.board, (delta.get(s.board) ?? 0) - 1);
      const demand = demandOf(mine, d.modules, x.load.cut, together.length - x.load.sheets);
      // every later stage of this factory's route must have room for it too
      // the reserve opens to an urgent project
      const cap = (l: { usable: number; all: number }) => (d.urgent ? l.all : l.usable);
      const tight = x.f.route.filter((s) => s.stage !== 'cutting').map((s) => stageOf(x.f.id, s.stage)!).filter((s) => s.used + demand[s.stage] > cap(s));
      const own = homeIds.has(x.f.id), extra = reachOf(x.f, p.city)!;
      const room = cap(x.load) - together.length;
      if (room < 0) full.push(`${x.load.name} ${x.load.sheets} of ${cap(x.load)} sheets`);
      for (const s of tight) full.push(`${x.f.name} ${s.stage} ${s.used} of ${cap(s)} ${s.unit} (it needs ${demand[s.stage]})`);
      const due = dueOf(p, st, date, x.f, extra)!, handover = addDays(date, due.make_days + extra + R.site_days);
      // another factory only if it hands over sooner than waiting for its own, by enough
      const gain = !own && homeHandover ? days(handover, homeHandover) : null;
      if (!own && room >= 0 && !tight.length && gain !== null && gain < B.min_gain_days) { refused.push(`${x.f.name} would hand over ${handover}, ${gain >= 0 ? `only ${plural(gain, 'day')} sooner than` : `${plural(-gain, 'day')} later than`} waiting for its own factory (${homeHandover}; at least ${B.min_gain_days} sooner to move)`); return null; }
      return { x, sheets: together.length, delta, demand, own, room, extra, gain, ok: room >= 0 && !tight.length, due };
    }).filter((t): t is NonNullable<typeof t> => !!t && t.ok).sort((a, b) => Number(b.own) - Number(a.own) || b.due.slack - a.due.slack || b.room / (b.x.load.usable || 1) - a.room / (a.x.load.usable || 1));
    if (!tries.length) {
      const closed = reachable.filter((x) => !x.load.working).map((x) => downOn(x.m, date) ? `${x.load.name} is down` : `${x.f.name} does not work on ${date}`);
      d.why.push(`No room today: ${[...new Set(closed)].concat(full).join('; ') || 'no factory it may go to'}.`);
      if (refused.length) d.why.push(`Not moved: ${refused.join('; ')}.`);
      continue;
    }
    const t = tries[0];
    const short: NonNullable<Decision['short']> = [];
    for (const [board, n] of t.delta) {
      if (n <= 0) continue;
      const have = avail.get(board) ?? 0;
      if (have < n) {
        const row = stockOf.get(board), lead = row?.lead_days ?? R.default_lead_days;
        const next = row?.arrivals.filter((a) => a.on > date).sort((a, b) => a.on.localeCompare(b.on))[0];
        short.push({ board, sheets: n - have, need: n, kind: row?.kind ?? 'unknown', earliest: next && next.sheets >= n - have ? next.on : addDays(date, lead) });
      }
    }
    if (short.length) {
      d.short = short;
      const last = short.map((s) => s.earliest).sort().pop()!;
      const slip = Math.max(0, days(t.due.latest_start, last));
      d.why.push(`Waits for boards: ${short.map((s) => `${plural(s.sheets, 'sheet')} of ${s.board.replace(/\|/g, ', ')} mm (${s.kind === 'msl' ? 'MSL, below what it needs' : s.kind === 'jit' ? 'just in time, not arrived' : 'no stock row'}; earliest ${s.earliest})`).join('; ')}.${slip ? ` Started then, it hands over ${plural(slip, 'day')} late.` : ''}`);
      // what it will need of each board it waits for: ordered once for the day, after every project is placed
      for (const s of short) { const w = waiting.get(s.board) ?? { need: 0, for: [] }; w.need += t.delta.get(s.board) ?? s.sheets; w.for.push(p.id); waiting.set(s.board, w); }
      continue;
    }
    for (const [board, n] of t.delta) if (n > 0) avail.set(board, (avail.get(board) ?? 0) - n);
    t.x.parts.push(...mine);
    t.x.load.sheets = t.sheets;
    t.x.load.projects.push(p.id);
    for (const s of t.x.f.route.filter((r) => r.stage !== 'cutting')) stageOf(t.x.f.id, s.stage)!.used += t.demand[s.stage];
    d.demand = t.demand;
    // its dates through the route it actually takes
    if (d.due && t.due.make_days !== d.due.make_days) {
      d.why.push(`${t.x.f.name}'s route takes ${plural(t.due.make_days, 'day')} from cutting to dispatch${t.due.late_days ? `: it hands over ${plural(t.due.late_days, 'day')} late (₹${(t.due.late_days * R.late_cost_per_day).toLocaleString('en-IN')})` : `: ${plural(t.due.slack, 'day')} to spare`}.`);
    }
    d.late_cost = t.due.late_days * R.late_cost_per_day;
    d.due = t.due;
    Object.assign(d, { status: 'chosen' as const, factory: t.x.f.id, nesting: t.x.m.id, drilling: t.x.drill?.id ?? null });
    if (!t.own && homeIds.size) {
      const fromNames = d.home.map((id) => st.factories.find((f) => f.id === id)!.name).join(' or ');
      const rule = hs === null ? `its own factory has no slot within ${plural(B.horizon_days, 'day')}`
        : hs === undefined ? 'its own factory has no room today'
        : lateAtHome ? `waiting for its own factory (${hs.date}) hands over ${homeHandover}, after ${d.due!.handover}` : `its own factory's first slot is ${hs.date}, more than ${plural(B.wait_days, 'day')} away`;
      d.moved = { from: d.home, to: t.x.f.id, extra_days: t.extra, gain_days: t.gain, rule };
      d.why.push(`Moved from ${fromNames} to ${t.x.f.name}${t.x.f.region !== homeRegion && homeRegion ? ` (${t.x.f.region})` : ''}: ${rule}${t.gain !== null ? `; it hands over ${plural(t.gain, 'day')} sooner here` : ''}${t.extra ? `, with ${plural(t.extra, 'extra day')} on the road` : ''}.`);
    }
    if (d.urgent && (t.x.load.sheets > t.x.load.usable || t.x.f.route.some((r) => r.stage !== 'cutting' && stageOf(t.x.f.id, r.stage)!.used > stageOf(t.x.f.id, r.stage)!.usable))) d.why.push(`Uses the reserve: ${d.due?.late_days ? 'late' : 'escalated'}.`);
    d.why.push(`${t.x.f.name}${t.own ? (p.factory ? ' (its factory in Homebook)' : ' (home to its city)') : ''}: ${t.x.m.name} ${t.sheets} of ${t.x.load.usable} sheets with it; ${t.x.f.route.filter((r) => r.stage !== 'cutting').map((r) => `${r.stage} ${t.demand[r.stage]} ${STAGE_UNIT[r.stage]}`).join(', ')}. Dispatches by ${addDays(date, t.due.make_days)}${t.extra ? `, at site ${plural(t.extra, 'day')} later` : ''} against ${t.due.dispatch_by}.`);
  }

  // 4. what the waiting projects need, less what is left and what is already on order (PD, 12 Nov 2026: the scenarios
  //    found each waiting project counting the same stock, and orders ignoring a part delivery on its way). An MSL board
  //    is ordered so that, once they have taken theirs, it is back at its top-up level.
  for (const [board, w] of waiting) {
    const row = stockOf.get(board), left = Math.max(0, avail.get(board) ?? 0);
    const pending = row?.arrivals.filter((a) => a.on > date).reduce((n, a) => n + a.sheets, 0) ?? 0;
    const sheets = Math.max(w.need - left - pending, row?.kind === 'msl' ? w.need + row.max - left - pending : 0);
    if (sheets > 0) purchases.set(board, { board, sheets, for: w.for, raised: date, arrives: addDays(date, row?.lead_days ?? R.default_lead_days), kind: row?.kind === 'msl' ? 'msl top-up' : 'jit' });
  }
  // 5. an MSL board the day takes below its minimum is topped up
  for (const row of st.stock.filter((s) => s.kind === 'msl')) {
    const left = avail.get(row.board) ?? row.on_hand;
    if (left < row.msl && !purchases.has(row.board) && !row.arrivals.some((a) => a.on > date)) {
      purchases.set(row.board, { board: row.board, sheets: Math.max(row.max - left, 0), for: [], raised: date, arrives: addDays(date, row.lead_days), kind: 'msl top-up' });
    }
  }
  const drawn: Record<string, number> = {};
  for (const [board, n] of available(st.stock, date)) { const left = avail.get(board) ?? n; if (left < n) drawn[board] = n - left; }
  return { date, decisions, loads: cutters.map((x) => x.load), stages, purchases: [...purchases.values()], parts, drawn };
}

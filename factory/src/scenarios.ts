// Board counts under different stock: the test batch's ten projects (src/seed.ts) run through the platform's own planner and
// forecast (plan, schedule) under a set of stock and machine scenarios: MSL boards low or empty, a tighter MSL policy,
// just-in-time boards late, short or all in, demand doubled, saws down, a long lead time. Every board, every day: what was
// on hand, what came in, what the day cut, what is left, what was ordered.
//
// Each scenario is checked twice. Here, by code (checkLedger): stock carried day to day, never below zero, the day's cut
// recounted from that day's own nests, MSL rows topped up when they fall below their minimum, a project short of a board
// ordered for. Then by the verifier agent (verifier.ts, on Claude): given the inputs and the platform's numbers, it
// recomputes them on its own and says where it disagrees.
//
//   npm run scenarios                        all scenarios, both checks (Claude: about $0.10 to $0.40 a scenario)
//   npm run scenarios -- --no-claude         the code check only
//   npm run scenarios -- --only S3,S9        some of them
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, nestParts } from './nesting.ts';
import { STOCK_RULES } from './rules.ts';
import type { Project } from './parts.ts';
import { DATA } from './paths.ts';
import { addDays } from './planner.ts';
import { forecast, type BoardDay, type Forecast } from './schedule.ts';
import { TEST_PROJECTS, projectOf, testStock } from './seed.ts';
import { empty, type State, type StockRow } from './store.ts';
import { partsOf } from './parts.ts';

export interface Scenario { key: string; title: string; what: string; change: (st: State, ps: Project[], day: string) => Project[] }
const board = (st: State, re: RegExp) => st.stock.filter((r) => re.test(r.board));
const CARCASS = /Frosty White \(Prelam\)/;
const carcass18 = (st: State) => board(st, CARCASS).filter((r) => r.board.includes('|18|'));

export const SCENARIOS: Scenario[] = [
  { key: 'S1', title: 'As stocked', what: 'The test batch\'s stock: carcass prelam and Straight Pine MSL in stock, Cashmere Weave MSL just under its minimum, Jade Black arrived, Mud Ash tomorrow, Ash Grey and others not ordered.', change: (_st, ps) => ps },
  { key: 'S2', title: 'Carcass MSL low', what: 'The 18 mm carcass board (MSL, minimum 40, top up to 120) has 25 sheets on hand.', change: (st, ps) => { for (const r of carcass18(st)) r.on_hand = 25; return ps; } },
  { key: 'S3', title: 'Carcass MSL empty', what: 'No carcass board at all (MSL, 18 mm and 9 mm on hand 0); its lead time is 5 days.', change: (st, ps) => { for (const r of board(st, CARCASS)) r.on_hand = 0; return ps; } },
  { key: 'S4', title: 'JIT late and missing', what: 'Mud Ash arrives 6 days later than planned; the Jade Black delivery never came (none ordered).', change: (st, ps, day) => { for (const r of board(st, /Mud Ash/)) r.arrivals = r.arrivals.map((a) => ({ ...a, on: addDays(day, 7) })); for (const r of board(st, /Jade Black/)) r.arrivals = []; return ps; } },
  { key: 'S5', title: 'JIT all in', what: 'Every just-in-time board has 60 sheets arrived today.', change: (st, ps, day) => { for (const r of st.stock.filter((x) => x.kind === 'jit')) r.arrivals = [{ sheets: 60, on: day, ref: 'PO-SCN-ALL' }]; return ps; } },
  { key: 'S6', title: 'Demand doubled', what: 'Ten more projects, the same designs and dates as the ten, on the same stock.', change: (_st, ps, day) => [...ps, ...TEST_PROJECTS.map((t, i) => projectOf(t, 20 + i + 1, day))] },
  { key: 'S7', title: 'Tighter MSL policy', what: 'The 18 mm carcass board\'s minimum raised to 100 and its top-up to 160 (90 on hand).', change: (st, ps) => { for (const r of carcass18(st)) { r.msl = 100; r.max = 160; } return ps; } },
  { key: 'S8', title: 'Saws down', what: 'MA Interiors\' saw down today and the next two days; Avayukta\'s saw down today.', change: (st, ps, day) => { st.factories.find((f) => f.id === 'ma-interiors')!.machines.find((m) => m.type === 'beam-saw')!.down = [{ from: day, to: addDays(day, 2), note: 'scenario' }]; st.factories.find((f) => f.id === 'avayukta')!.machines.find((m) => m.type === 'beam-saw')!.down = [{ from: day, to: day, note: 'scenario' }]; return ps; } },
  { key: 'S9', title: 'JIT short', what: 'Mud Ash: only 3 sheets arrive tomorrow (the acrylic kitchen needs more).', change: (st, ps) => { for (const r of board(st, /Mud Ash/)) r.arrivals = r.arrivals.map((a) => ({ ...a, sheets: 3 })); return ps; } },
  { key: 'S10', title: 'Long MSL lead', what: 'Cashmere Weave (MSL) has 2 sheets on hand and a 20-day lead time.', change: (st, ps) => { for (const r of board(st, /Cashmere Weave/)) { r.on_hand = 2; r.lead_days = 20; } return ps; } },
];

/** The scenario's store and projects: the test batch on Homebook's demo day, the default factories (saws), its stock. */
export function setup(s: Scenario, day = '2026-09-12') {
  const st = empty();
  let ps = TEST_PROJECTS.map((t, i) => projectOf(t, i + 1, day));
  for (const [i, t] of TEST_PROJECTS.entries()) if (t.override) st.overrides[ps[i].id] = { priority: t.override, note: t.overrideNote ?? '', by: 'Scenario', at: `${day}T00:00:00Z` };
  st.stock = testStock(ps.flatMap((p) => partsOf(p).parts.map((x) => x.board)), day);
  ps = s.change(st, ps, day);
  for (const p of ps.slice(TEST_PROJECTS.length)) { const t = TEST_PROJECTS[(Number(p.id.slice(-2)) - 21) % TEST_PROJECTS.length]; if (t.override) st.overrides[p.id] = { priority: t.override, note: t.overrideNote ?? '', by: 'Scenario', at: `${day}T00:00:00Z` }; }
  const start = structuredClone(st.stock);
  return { st, ps, day, start };
}

export interface Check { rule: string; pass: boolean; detail: string }
/** The code check: the platform's own numbers against the rules they must keep. */
export function checkLedger(f: Forecast, start: StockRow[], st: State): Check[] {
  const out: Check[] = [], bad = (rule: string, detail: string) => out.push({ rule, pass: false, detail });
  const days = [...new Set(f.boards.map((b) => b.date))];
  const at = new Map(f.boards.map((b) => [`${b.date}|${b.board}`, b]));
  let n = 0;
  // 1. carried: a day's close is its open less what it cut; the next day opens on that plus what arrives
  for (const b of f.boards) {
    n++;
    if (b.close !== b.open - b.drawn) bad('carried', `${b.date} ${b.board}: close ${b.close}, open ${b.open} less cut ${b.drawn} is ${b.open - b.drawn}`);
    const next = at.get(`${days[days.indexOf(b.date) + 1]}|${b.board}`);
    if (next && next.open !== b.close + next.arrived) bad('carried', `${next.date} ${b.board}: opens ${next.open}, yesterday left ${b.close} and ${next.arrived} arrived`);
    if (b.close < 0) bad('never below zero', `${b.date} ${b.board}: ${b.close}`);
  }
  // the first day opens on the stock as entered
  for (const r of start) { const b = at.get(`${days[0]}|${r.board}`); const want = r.on_hand + r.arrivals.filter((a) => a.on <= days[0]).reduce((x, a) => x + a.sheets, 0); if (b && b.open !== want) bad('opening stock', `${r.board}: opens ${b.open}, entered ${want}`); }
  // 2. the day's cut, recounted from the day's own nests: each saw's projects nested together, sheets by board
  f.plans.forEach((pl, i) => {
    const count = new Map<string, number>();
    for (const l of pl.loads) for (const s of nestParts(l.projects.flatMap((p) => pl.parts[p]), 1, loadConfig(st, l)).sheets) count.set(s.board, (count.get(s.board) ?? 0) + 1);
    for (const [bd, k] of count) { const b = at.get(`${days[i]}|${bd}`); if ((b?.drawn ?? 0) !== k) bad('cut recounted', `${days[i]} ${bd}: ledger ${b?.drawn ?? 0}, the day's nests ${k}`); }
    for (const b of f.boards.filter((x) => x.date === days[i] && x.drawn)) if (!count.has(b.board)) bad('cut recounted', `${b.date} ${b.board}: ledger cut ${b.drawn}, no nest used it`);
  });
  // 3. MSL: a row left below its minimum is ordered for (unless already on order), and a top-up fills to the top-up level
  for (const b of f.boards.filter((x) => x.kind === 'msl')) {
    const before = b.pending - b.raised;
    if (b.close < b.msl && !b.raised && before <= 0) bad('MSL topped up', `${b.date} ${b.board}: ${b.close} left, minimum ${b.msl}, nothing on order`);
    if (b.raised && b.close + b.pending < b.max) bad('MSL topped up', `${b.date} ${b.board}: ${b.close} left + ${b.pending} on order (${b.raised} of it today) = ${b.close + b.pending}, under the top-up level ${b.max}`);
  }
  // 4. the projects waiting for a board have it, in all, between what is left and what is on order; a just-in-time board
  //    is not ordered beyond that
  f.plans.forEach((pl, i) => {
    const need = new Map<string, number>();
    for (const d of pl.decisions.filter((x) => x.short?.length)) for (const s of d.short!) need.set(s.board, (need.get(s.board) ?? 0) + s.need);
    for (const [bd, n] of need) {
      const b = at.get(`${days[i]}|${bd}`), have = (b?.close ?? 0) + (b?.pending ?? 0);
      if (have < n) bad('short boards ordered', `${days[i]} ${bd}: waiting projects need ${n}, ${b?.close ?? 0} left and ${b?.pending ?? 0} on order`);
      // a just-in-time order is exactly the gap: what they need, less what is left and what was already on its way
      if (b && b.kind === 'jit' && b.raised && b.raised !== n - b.close - (b.pending - b.raised)) bad('no over-ordering', `${days[i]} ${bd}: ordered ${b.raised}; they need ${n}, ${b.close} left, ${b.pending - b.raised} already on order`);
    }
  });
  // 5. a project goes only with its boards: no day cuts more than it had (the ledger above), and none is chosen while short
  f.plans.forEach((pl, i) => { for (const d of pl.decisions.filter((x) => x.status === 'chosen' && x.short?.length)) bad('boards before cutting', `${days[i]} ${d.project} chosen while short`); });
  // the rules are the rulebook's stock rules (rules.ts), the same ids the verifier agent is given; a check under any other
  // name is a fault in this code
  const rules = STOCK_RULES.map((r) => r.id);
  for (const x of out) if (!rules.includes(x.rule)) throw new Error(`checkLedger names a rule the rulebook has not: ${x.rule}`);
  return rules.map((rule) => { const f2 = out.filter((x) => x.rule === rule); return { rule, pass: !f2.length, detail: f2.length ? `${f2.length} wrong: ${f2.slice(0, 3).map((x) => x.detail).join('; ')}` : `${n} board-days held` }; });
}

/** The scenario's numbers in short: day one by board, then each board's count at the end of each day. */
export function summary(f: Forecast) {
  const days = [...new Set(f.boards.map((b) => b.date))];
  const first = f.boards.filter((b) => b.date === days[0]);
  const by = new Map<string, BoardDay[]>();
  for (const b of f.boards) by.set(b.board, [...(by.get(b.board) ?? []), b]);
  const chosen = f.plans.map((pl, i) => ({ date: days[i], projects: pl.decisions.filter((d) => d.status === 'chosen').map((d) => `${d.project.slice(-3)}@${d.factory}`) })).filter((x) => x.projects.length);
  return { days, first, by, chosen };
}

const short = (b: string) => b.replace(/\|/g, ' ').replace(/ \((Laminate|Prelam|Acrylic)\)/, '').replace('Plywood', 'Ply');

async function main() {
  const args = process.argv.slice(2), only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
  const claude = !args.includes('--no-claude');
  const out = path.join(DATA(), 'scenarios', new Date().toISOString().replace(/[:.]/g, '-'));
  fs.mkdirSync(out, { recursive: true });
  const verifier = claude ? await import('./verifier.ts') : null;
  const report: unknown[] = [];
  for (const s of SCENARIOS.filter((x) => !only || only.includes(x.key))) {
    const { st, ps, day, start } = setup(s);
    const f = forecast(ps, st, day, { full: true });
    const checks = checkLedger(f, start, st), sm = summary(f);
    console.log(`\n${s.key} ${s.title}: ${s.what}`);
    console.log(`  Day ${day}: ${f.today.decisions.filter((d) => d.status === 'chosen').length} projects cut, ${f.today.loads.reduce((a, l) => a + l.sheets, 0)} sheets.`);
    console.log(`  ${'board'.padEnd(34)} kind  open  in   cut  left  min  order  on order`);
    for (const b of sm.first.filter((x) => x.open || x.drawn || x.raised || x.pending)) console.log(`  ${short(b.board).slice(0, 34).padEnd(34)} ${b.kind.padEnd(4)} ${String(b.open).padStart(5)} ${String(b.arrived).padStart(4)} ${String(b.drawn).padStart(5)} ${String(b.close).padStart(5)} ${String(b.msl || '').padStart(4)} ${String(b.raised || '').padStart(6)} ${String(b.pending || '').padStart(9)}`);
    console.log(`  Left each day (${sm.days[0].slice(5)} to ${sm.days.at(-1)!.slice(5)}):`);
    for (const [bd, rows] of sm.by) if (rows.some((r) => r.drawn || r.raised || r.arrived)) console.log(`    ${short(bd).slice(0, 30).padEnd(30)} ${rows.map((r) => String(r.close).padStart(4)).join('')}`);
    console.log(`  Cut on: ${sm.chosen.map((c) => `${c.date.slice(5)} ${c.projects.join(' ')}`).join(' | ')}`);
    const late = f.slots.filter((x) => x.slip), none = f.slots.filter((x) => x.status === 'no slot in the horizon');
    console.log(`  Handovers: ${f.slots.filter((x) => x.status === 'slotted' && !x.slip).length} on time, ${late.length} late (₹${late.reduce((a, x) => a + x.cost, 0).toLocaleString('en-IN')}), ${none.length} with no slot in ${f.horizon} days.`);
    console.log(`  Code check: ${checks.every((c) => c.pass) ? 'all rules hold' : checks.filter((c) => !c.pass).map((c) => `${c.rule}: ${c.detail}`).join(' | ')}`);
    let agent: unknown = null;
    if (verifier) {
      const v = await verifier.verify({ scenario: s, day, start, forecast: f, rules: st.rules, st });
      agent = v;
      console.log(`  Verifier agent (${v.model}, $${v.usd.toFixed(3)}): ${v.result.verdict}${v.result.mismatches.length ? `; ${v.result.mismatches.length} mismatches: ${v.result.mismatches.slice(0, 3).map((m) => `${m.date} ${short(m.board)} ${m.field} platform ${m.platform} vs ${m.expected}`).join('; ')}` : ''}`);
      for (const c of v.result.checks.filter((c) => c.result === 'fail')) console.log(`    ${c.rule}: ${c.detail}`);
      for (const o of v.result.observations) console.log(`    Observed: ${o}`);
    }
    report.push({ scenario: s.key, title: s.title, what: s.what, day, start, boards: f.boards, chosen: sm.chosen, slots: f.slots, checks, agent });
  }
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
  console.log(`\nReport: ${path.join(out, 'report.json')}`);
}

if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });

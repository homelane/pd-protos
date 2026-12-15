// The verifier agent: Claude checks the platform's board counts for a scenario. It is given what the platform started
// from (the stock rows: on hand, MSL minimum and top-up level, lead time, deliveries), what each day cut by board (from
// that day's own nests) and what the projects left waiting needed, and the rules in plain words; it works the stock out
// day by day on its own and compares it with the platform's ledger, row by row. It answers in a fixed shape (structured
// output), so its verdict can be set beside the code check's.
//
// Its rules are the stock rules of the one rulebook (rules.ts), word for word and by the ids the code check names. Its
// calls go through claude.ts: the Claude key in ~/.protos/claude.env, every call logged and capped.
import { loadConfig, nestParts } from './nesting.ts';
import { ask, MODEL, spent } from './claude.ts';
import { rulesText, STOCK_RULES } from './rules.ts';
import type { Forecast } from './schedule.ts';
import type { Rules, State, StockRow } from './store.ts';

export { MODEL, spent };

/** The stock rules from the one rulebook, then how to answer. */
export const RULES = `You check a factory planner's board stock, day by day. Sheets of board are counted whole. The rules it must keep, each with its id:
${rulesText(STOCK_RULES)}
"On order" in the ledger is every delivery dated after that day, today's order included.
Work the ledger out yourself from the inputs, then compare it with the platform's, every row and field (open, arrived, cut, close, ordered, on order). Report each difference with your number and the platform's, and say why. In checks give one entry per rule, its rule field the rule's id exactly as written in brackets. Also say if anything in the numbers looks wrong for what the scenario describes, even where the rules hold. Be exact; do not round.`;

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['verdict', 'checks', 'mismatches', 'observations'],
  properties: {
    verdict: { type: 'string', enum: ['numbers agree', 'numbers disagree'] },
    checks: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['rule', 'result', 'detail'], properties: { rule: { type: 'string' }, result: { type: 'string', enum: ['pass', 'fail'] }, detail: { type: 'string' } } } },
    mismatches: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['date', 'board', 'field', 'platform', 'expected', 'why'], properties: { date: { type: 'string' }, board: { type: 'string' }, field: { type: 'string' }, platform: { type: 'number' }, expected: { type: 'number' }, why: { type: 'string' } } } },
    observations: { type: 'array', items: { type: 'string' } },
  },
} as const;
export interface Verdict { verdict: 'numbers agree' | 'numbers disagree'; checks: { rule: string; result: 'pass' | 'fail'; detail: string }[]; mismatches: { date: string; board: string; field: string; platform: number; expected: number; why: string }[]; observations: string[] }

/** The scenario as the verifier sees it: inputs apart from the platform's answer. */
export function packet(o: { scenario: { key: string; title: string; what: string }; day: string; start: StockRow[]; forecast: Forecast; st: Pick<State, 'factories' | 'sheetSizes'> }) {
  const f = o.forecast, days = [...new Set(f.boards.map((b) => b.date))];
  const lines: string[] = [`Scenario ${o.scenario.key}, ${o.scenario.title}: ${o.scenario.what}`, `Run: ${days.length} days from ${days[0]} to ${days.at(-1)}.`, '',
    'STOCK ROWS AS ENTERED (board; kind; on hand; MSL minimum; top-up level; lead days; deliveries date:sheets)'];
  for (const r of o.start) lines.push(`${r.board}; ${r.kind}; ${r.on_hand}; ${r.msl}; ${r.max}; ${r.lead_days}; ${r.arrivals.map((a) => `${a.on}:${a.sheets}`).join(' ') || '-'}`);
  const boards = new Set(o.start.map((r) => r.board));
  for (const b of f.boards) if (!boards.has(b.board)) { boards.add(b.board); lines.push(`${b.board}; jit; 0; 0; 0; 7; - (no row entered: the planner adds one when it first orders it, lead 7 days)`); }
  lines.push('', 'EACH DAY: SHEETS CUT BY BOARD (from that day\'s nests), AND WHAT WAITING PROJECTS NEED (board: sheets in all)');
  f.plans.forEach((pl, i) => {
    const cut = new Map<string, number>();
    for (const l of pl.loads) for (const s of nestParts(l.projects.flatMap((p) => pl.parts[p]), 1, loadConfig(o.st, l)).sheets) cut.set(s.board, (cut.get(s.board) ?? 0) + 1);
    const need = new Map<string, number>();
    for (const d of pl.decisions.filter((x) => x.short?.length)) for (const s of d.short!) need.set(s.board, (need.get(s.board) ?? 0) + s.need);
    lines.push(`${days[i]}: cut ${[...cut].map(([b, n]) => `${b}=${n}`).join(', ') || 'nothing'}; waiting need ${[...need].map(([b, n]) => `${b}=${n}`).join(', ') || 'none'}`);
  });
  lines.push('', "THE PLATFORM'S LEDGER (date; board; kind; open; arrived; cut; close; ordered; on order). Rows of a board with nothing at all are left out.");
  const active = new Set(f.boards.filter((b) => b.open || b.drawn || b.raised || b.pending || b.arrived).map((b) => b.board));
  for (const b of f.boards.filter((x) => active.has(x.board))) lines.push(`${b.date}; ${b.board}; ${b.kind}; ${b.open}; ${b.arrived}; ${b.drawn}; ${b.close}; ${b.raised}; ${b.pending}`);
  return lines.join('\n');
}

export async function verify(o: { scenario: { key: string; title: string; what: string }; day: string; start: StockRow[]; forecast: Forecast; rules: Rules; st: Pick<State, 'factories' | 'sheetSizes'> }) {
  const r = await ask<Verdict>({ agent: 'verifier', about: `scenario ${o.scenario.key}`, system: RULES, user: packet(o), schema: SCHEMA });
  return { model: r.model, usd: r.usd, tokens: r.tokens, result: r.result };
}

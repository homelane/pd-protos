// What V2's agents have really spent, in one ledger outside any store (.data/agent-spend.jsonl, or V2_SPEND): every call
// to Claude with V2's key adds a line, whichever store the run is on (the real one, or a test's copy that is thrown
// away). The caps people set (PD, 4 Nov 2026: $20 for phase 5) are checked against it, so a copy can't spend past them.
import fs from 'node:fs';
import path from 'node:path';

export const SPEND_FILE = process.env.V2_SPEND ?? path.resolve(import.meta.dirname, '../../../.data/agent-spend.jsonl');
export interface Spent { at: string; run: number; agent: string; model: string; cost: number; store: string }

export function record(e: Spent) {
  fs.mkdirSync(path.dirname(SPEND_FILE), { recursive: true });
  fs.appendFileSync(SPEND_FILE, `${JSON.stringify({ ...e, cost: +e.cost.toFixed(6) })}\n`);
}
export function spent(day = new Date().toISOString().slice(0, 10)) {
  if (!fs.existsSync(SPEND_FILE)) return { total: 0, today: 0, calls: 0 };
  let total = 0, today = 0, calls = 0;
  for (const line of fs.readFileSync(SPEND_FILE, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const e = JSON.parse(line) as Spent;
    total += e.cost; calls++;
    if (e.at.startsWith(day)) today += e.cost;
  }
  return { total, today, calls };
}
/** Whether another call may be made: null if so, else which cap it would pass. */
export function over(caps: { run_usd: number; day_usd: number; total_usd: number }, runCost: number, next: number): string | null {
  const s = spent();
  if (runCost + next > caps.run_usd) return `this run has spent $${runCost.toFixed(2)} of its $${caps.run_usd} cap`;
  if (s.today + next > caps.day_usd) return `V2's agents have spent $${s.today.toFixed(2)} today, of the $${caps.day_usd} a day cap`;
  if (s.total + next > caps.total_usd) return `V2's agents have spent $${s.total.toFixed(2)} in all, of the $${caps.total_usd} cap`;
  return null;
}

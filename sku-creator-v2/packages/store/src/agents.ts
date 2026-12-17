// Agents' runs (docs/v2-architecture.md, "The agents"): each run is a row with what it was asked, its model, every model
// call and tool call as a step, its tokens and what it cost, and what it made. Spend is capped per run, per day and in
// all; the caps are people's (PD, 4 Nov 2026: phase 5 may spend up to $20 in all), and a run stops at the first.
import type { Store } from './store.ts';

export interface AgentRun {
  id: number; agent: string; model: string; trigger: string; input: Record<string, unknown>;
  state: 'running' | 'done' | 'failed' | 'stopped'; started_at: string; ended_at: string | null; turns: number;
  tokens_in: number; tokens_out: number; cache_read: number; cache_write: number; cost_usd: number;
  result: Record<string, unknown> | null; error: string | null; by: string;
}
export interface AgentStep { id: number; run_id: number; n: number; at: string; kind: 'model' | 'tool'; name: string | null; input: unknown; output: unknown; ms: number; cost_usd: number }
export interface Caps { run_usd: number; day_usd: number; total_usd: number }

/** The caps in force: PD's $20 in all for phase 5, $2 a run, $10 a day, until people change them. */
export const DEFAULT_CAPS: Caps = { run_usd: 2, day_usd: 10, total_usd: 20 };
export async function caps(store: Store): Promise<Caps> { return { ...DEFAULT_CAPS, ...((await store.get<Partial<Caps>>('agent_caps')) ?? {}) }; }

export async function spend(store: Store) {
  const day = store.now().slice(0, 10);
  const r = await store.db.query<{ total: number; today: number; runs: number }>(
    `select coalesce(sum(cost_usd), 0)::float as total, coalesce(sum(cost_usd) filter (where started_at >= $1), 0)::float as today, count(*)::int as runs from agent_run`, [day]);
  return { ...r.rows[0], caps: await caps(store) };
}

/** Whether another model call may be made for this run: null if so, else why not. */
export async function overCap(store: Store, runCost: number, next = 0): Promise<string | null> {
  const s = await spend(store);
  if (runCost + next > s.caps.run_usd) return `this run has spent $${runCost.toFixed(2)} of its $${s.caps.run_usd} cap`;
  if (s.today + next > s.caps.day_usd) return `agents have spent $${s.today.toFixed(2)} today, of the $${s.caps.day_usd} a day cap`;
  if (s.total + next > s.caps.total_usd) return `agents have spent $${s.total.toFixed(2)} in all, of the $${s.caps.total_usd} cap`;
  return null;
}

export async function startRun(store: Store, r: { agent: string; model: string; trigger: string; input: Record<string, unknown> }): Promise<number> {
  const x = await store.db.query<{ id: number }>(
    `insert into agent_run (agent, model, trigger, input, state, started_at, by) values ($1,$2,$3,$4::jsonb,'running',$5,$6) returning id`,
    [r.agent, r.model, r.trigger, JSON.stringify(r.input), store.now(), `agent:${r.agent}`]);
  return x.rows[0].id;
}

/** One step of a run: a model call (with its tokens and cost) or a tool call (with what it was given and returned). */
export async function addStep(store: Store, runId: number, s: { kind: 'model' | 'tool'; name?: string; input?: unknown; output?: unknown; ms?: number; usage?: { in: number; out: number; cache_read: number; cache_write: number; cost: number } }) {
  const n = (await store.db.query<{ n: number }>(`select count(*)::int as n from agent_step where run_id = $1`, [runId])).rows[0].n + 1;
  await store.db.query(`insert into agent_step (run_id, n, at, kind, name, input, output, ms, cost_usd) values ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9)`,
    [runId, n, store.now(), s.kind, s.name ?? null, s.input === undefined ? null : JSON.stringify(s.input), s.output === undefined ? null : JSON.stringify(s.output), Math.round(s.ms ?? 0), s.usage?.cost ?? 0]);
  if (s.usage) await store.db.query(
    `update agent_run set turns = turns + 1, tokens_in = tokens_in + $2, tokens_out = tokens_out + $3, cache_read = cache_read + $4, cache_write = cache_write + $5, cost_usd = cost_usd + $6 where id = $1`,
    [runId, s.usage.in, s.usage.out, s.usage.cache_read, s.usage.cache_write, s.usage.cost]);
}

export async function finishRun(store: Store, runId: number, r: { state: 'done' | 'failed' | 'stopped'; result?: Record<string, unknown>; error?: string }) {
  await store.db.query(`update agent_run set state = $2, ended_at = $3, result = $4::jsonb, error = $5 where id = $1`,
    [runId, r.state, store.now(), r.result ? JSON.stringify(r.result) : null, r.error ?? null]);
  const run = await agentRun(store, runId);
  await store.log(store.db, {
    who: run.by, action: `agent.${r.state}`, subject: `run #${runId}`,
    after: { agent: run.agent, model: run.model, turns: run.turns, cost_usd: +run.cost_usd.toFixed(4), ...(r.result?.proposal ? { proposal: r.result.proposal } : {}) },
    reason: r.error ?? (r.result?.summary as string | undefined),
  });
}

export async function agentRun(store: Store, id: number): Promise<AgentRun> {
  const r = await store.db.query<AgentRun>(`select * from agent_run where id = $1`, [id]);
  if (!r.rows[0]) throw new Error(`no agent run ${id}`);
  return r.rows[0];
}
export async function agentRuns(store: Store, o: { limit?: number; agent?: string } = {}): Promise<AgentRun[]> {
  return (await store.db.query<AgentRun>(`select * from agent_run ${o.agent ? 'where agent = $1' : ''} order by id desc limit ${o.limit ?? 100}`, o.agent ? [o.agent] : [])).rows;
}
export async function agentSteps(store: Store, runId: number): Promise<AgentStep[]> {
  return (await store.db.query<AgentStep>(`select * from agent_step where run_id = $1 order by n`, [runId])).rows;
}

/** An agent never approves, publishes or undoes: those are a person's, and the approval policy that could let it finish
 *  low-risk work alone ships with every rule off (docs/v2-architecture.md, "Guardrails"). */
export function notAgent(who: { by: string }, what: string) {
  if (who.by.startsWith('agent:')) throw new Error(`${who.by} may not ${what}: that is a person's, and the approval policy has no rule on`);
}

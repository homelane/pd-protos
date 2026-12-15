// One step from projects to files (PD, 13 Nov 2026: "either the system picks it up, or we mention specifically which ones
// to pick. Then it optimises"). Given no projects, the planner picks the day's by priority, factory room and boards; given
// some, it plans only those, and says why any of them cannot go today. Then the batch: the day's sheets nested by the cut
// rules (and improved by the optimisation agent when the Rules say so), the saw and drilling files, the drawings, each
// project's new BOM; sent to Homebook if asked. The screen's Optimise button, POST /api/optimise and `npm run optimise`
// all come here.
import { agentNests, makeBatch, pushBatch, type Batch } from './batch.ts';
import type { Project } from './parts.ts';
import type { Plan } from './planner.ts';
import { forecast } from './schedule.ts';
import { save, type State } from './store.ts';

export interface Optimised {
  batch: Batch | null; plan: Plan;
  /** the projects asked for (or ready) that did not go, and why */
  left: { project: string; status: string; why: string }[];
}

const WAIT = /^(No room|Waits|Held|Not ready|Short|No active|No factory|In batch|Production has started|None of its)/;

export async function optimise(st: State, all: Project[], o: { date: string; only?: string[]; push?: boolean; ledger: string }): Promise<Optimised> {
  const only = o.only?.filter(Boolean);
  const unknown = (only ?? []).filter((id) => !all.some((p) => p.id === id));
  if (unknown.length) throw new Error(`Not in Homebook: ${unknown.join(', ')}`);
  const ps = only?.length ? all.filter((p) => only.includes(p.id)) : all;
  const plan = forecast(ps, st, o.date).today;
  const left = plan.decisions.filter((d) => d.status !== 'chosen' && (only?.length ? true : ['deferred', 'on hold'].includes(d.status)))
    .map((d) => ({ project: d.project, status: d.status, why: d.why.find((w) => WAIT.test(w)) ?? d.why.at(-1) ?? d.status }));
  if (!plan.decisions.some((d) => d.status === 'chosen')) return { batch: null, plan, left };
  const nested = st.rules.nest_by === 'agent' ? await agentNests(st, plan) : undefined;
  const batch = makeBatch(st, plan, ps, { ledger: o.ledger, nested });
  save(st);
  if (o.push) { await pushBatch(batch, ps, st, o.ledger); save(st); }
  return { batch, plan, left };
}

// The Category check queue with its pre-review, and PD's approval policy (PD, 21 Oct 2026: "You set the rules (for
// example, a price rise to the margin floor within 10% goes through), the agent sorts the rest by risk, and only
// exceptions reach you. The policy stays yours to set"). The logic is policy.ts; here, the database:
//   the queue      every version waiting for check, with its pre-review (worked out in the background and kept in
//                  version_review until the version or the SKU's live version changes), exceptions first
//   the policy     PD's rules (approval_policy_rule), each off until he switches it on; applying it is a dry run unless
//                  his click says how many it approves, and each one goes through the normal approval (the system check,
//                  maker-checker) under his name, the rules it matched in its review event (policy_approval keeps them)
//   undo           while a policy-approved version is still live (undo_policy_approval, migration 047)
//   an agent       Claude's one-line review of a few versions, when a checker asks for it: never on its own

import { PRESET_KEY, type VersionFull } from '@sku/core';
import { one, rows } from '../../db.js';
import { config } from '../../config.js';
import { apiErrorMessage, costUsd, requestOptions, streamFinal, usageOf } from '../ai.js';
import { assertApprover } from '../approvals.js';
import { closedToNew } from '../control/model.js';
import { statedPrice } from '../priceRule.js';
import { getBundle, HttpError, loadVersion, runWorkflow } from '../repo.js';
import { coveredBy, preReview, ruleWords, versionDiff, type Change, type PolicyRule, type ReviewFacts } from './policy.js';

interface Waiting { version_id: string; sku_id: string; code: string; name: string; status: string; kind: string; category_code: string; version_no: number; updated_at: string; current_version_id: string | null; submitted_at: string | null; generator_key: string | null }
interface Cached { version_id: string; live_version_id: string | null; version_updated: string; grade: 'low' | 'medium' | 'high'; reason: string; changes: Change[]; would_rules: string[]; facts: ReviewFacts; agent_review: string | null; agent_cost_usd: number | null; agent_at: string | null }

export async function policyRules(): Promise<(PolicyRule & { label: string; why: string; set_by: string | null; set_at: string | null; note: string | null })[]> {
  return rows(`select id, label, why, params, enabled, set_by, set_at, note from approval_policy_rule order by sort_order`);
}

/** A rule switched on or off, or its settings changed: the Category team only (PD's policy). */
export async function setPolicyRule(id: string, patch: { enabled?: boolean; params?: Record<string, unknown>; note?: string | null }, actor: string) {
  await assertApprover('sku.publish', actor);
  const r = await one<{ id: string; params: Record<string, unknown> }>(`select id, params from approval_policy_rule where id = $1`, [id]);
  if (!r) throw new HttpError(404, 'No such rule');
  const params = { ...r.params, ...(patch.params ?? {}) };
  if (id === 'price_to_rule') {
    const m = Number(params.max_rise_pct);
    if (!(m >= 0 && m <= 100)) throw new HttpError(400, 'The rise allowed is a percentage from 0 to 100.');
    params.max_rise_pct = m;
  }
  await one(`update approval_policy_rule set enabled = coalesce($2, enabled), params = $3, note = coalesce($4, note), set_by = $5, set_at = now() where id = $1 returning id`,
    [id, patch.enabled ?? null, JSON.stringify(params), patch.note ?? null, actor]);
  return policyRules();
}

async function waiting(versionIds?: string[]): Promise<Waiting[]> {
  return rows<Waiting>(`select v.id as version_id, v.sku_id, s.code, s.name, s.status, s.kind, c.code as category_code, v.version_no, v.updated_at, s.current_version_id, v.submitted_at, v.generator_key
                          from sku_version v join sku s on s.id = v.sku_id join category c on c.id = s.category_id
                         where v.state = 'in_review' ${versionIds ? 'and v.id = any($1)' : ''} order by s.code`, versionIds ? [versionIds] : []);
}
const stale = (w: Waiting, c: Cached | undefined) => !c || new Date(c.version_updated).getTime() !== new Date(w.updated_at).getTime() || (c.live_version_id ?? null) !== (w.current_version_id ?? null);

/** Work a version's pre-review out now and keep it. */
async function review(w: Waiting, closed: Set<string>, rules: PolicyRule[]): Promise<Cached> {
  const b = await getBundle(w.sku_id, w.version_id);
  const open = b.version as VersionFull;
  const live = w.current_version_id ? await loadVersion(w.current_version_id) : null;
  const errs = b.validation.filter((x) => x.level === 'error');
  const priceOf = (v: VersionFull) => { try { return statedPrice(v); } catch { return 0; } };
  const facts: ReviewFacts = {
    code: w.code, status: w.status, closed: closed.has(w.code), preset: w.generator_key === PRESET_KEY, has_live: !!live,
    errors: errs.length, warnings: b.validation.length - errs.length, live_price: live ? priceOf(live) : 0, price: priceOf(open),
    window: (b as { price_rule?: { window: ReviewFacts['window'] } | null }).price_rule?.window ?? null,
    error_messages: errs.slice(0, 3).map((x) => `${x.code}: ${x.message}`),
  };
  const changes = live ? versionDiff(live, open, w.code) : [{ kind: 'structure' as const, what: 'a new SKU' }];
  const r = preReview(changes, facts, rules);
  const row = await one<Cached>(`insert into version_review (version_id, live_version_id, version_updated, grade, reason, changes, would_rules, facts, computed_at)
      values ($1, $2, $3, $4, $5, $6, $7, $8, now())
      on conflict (version_id) do update set live_version_id = excluded.live_version_id, version_updated = excluded.version_updated, grade = excluded.grade,
        reason = excluded.reason, changes = excluded.changes, would_rules = excluded.would_rules, facts = excluded.facts, computed_at = now()
      returning *`, [w.version_id, w.current_version_id, w.updated_at, r.grade, r.reason, JSON.stringify(r.changes), r.would, JSON.stringify(facts)]);
  return row!;
}
// ---- the background job: pre-reviews brought up to date, or the policy applied
const job = { kind: null as 'refresh' | 'apply' | null, running: false, done: 0, total: 0, approved: 0, failed: [] as string[], started_at: null as string | null, finished_at: null as string | null, by: null as string | null };
export const reviewJob = () => ({ ...job });

/** Bring every waiting version's pre-review up to date, in the background (once at a time). */
export function refreshReviews(force = false) {
  if (job.running) return reviewJob();
  Object.assign(job, { kind: 'refresh', running: true, done: 0, total: 0, approved: 0, failed: [], started_at: new Date().toISOString(), finished_at: null, by: null });
  void (async () => {
    try {
      const [ws, cached, closed, rules] = await Promise.all([waiting(), cachedReviews(), closedToNew().then((x) => new Set(x.map((c) => c.code))), policyRules()]);
      const todo = ws.filter((w) => force || stale(w, cached.get(w.version_id)));
      job.total = todo.length;
      for (const w of todo) {
        try { await review(w, closed, rules); } catch (e) { job.failed.push(`${w.code}: ${(e as Error).message}`.slice(0, 200)); }
        job.done++;
      }
    } finally { Object.assign(job, { running: false, finished_at: new Date().toISOString() }); }
  })();
  return reviewJob();
}

async function cachedReviews(): Promise<Map<string, Cached>> {
  const rs = await rows<Cached>(`select r.* from version_review r join sku_version v on v.id = r.version_id where v.state = 'in_review'`);
  return new Map(rs.map((r) => [r.version_id, r]));
}

const GRADE = { high: 0, medium: 1, low: 2 } as const;

/** The queue, exceptions first: what PD's policy (as set now) would not let through, by risk; then what it would. */
export async function reviewQueue() {
  const [ws, cached, rules] = await Promise.all([waiting(), cachedReviews(), policyRules()]);
  const items = ws.map((w) => {
    const c = cached.get(w.version_id), fresh = !stale(w, c);
    const covered = c && fresh ? coveredBy(c.changes, c.facts, rules) : null;
    return { version_id: w.version_id, sku_id: w.sku_id, code: w.code, name: w.name, version_no: w.version_no, submitted_at: w.submitted_at,
      grade: c?.grade ?? null, reason: c?.reason ?? null, would: c?.would_rules ?? [], covered_by: covered, fresh,
      price: c?.facts.price ?? null, live_price: c?.facts.live_price ?? null, agent_review: c?.agent_review ?? null };
  }).sort((a, b) => Number(!!a.covered_by) - Number(!!b.covered_by) || (GRADE[a.grade ?? 'high'] - GRADE[b.grade ?? 'high']) || a.code.localeCompare(b.code));
  const count = (f: (x: (typeof items)[number]) => boolean) => items.filter(f).length;
  const byRule: Record<string, number> = {};
  for (const x of items) if (x.would.length) { const k = [...x.would].sort().join(' + '); byRule[k] = (byRule[k] ?? 0) + 1; }
  const stalled = count((x) => !x.fresh);
  if (stalled && !job.running) refreshReviews();
  return {
    total: items.length, stale: stalled, job: reviewJob(),
    grades: { high: count((x) => x.grade === 'high'), medium: count((x) => x.grade === 'medium'), low: count((x) => x.grade === 'low') },
    covered_now: count((x) => !!x.covered_by), would_by_rules: byRule,
    rules, items,
  };
}

/** What PD's policy, as he has set it, approves now: a dry run, or (his click, with the count he was shown) the approvals,
 *  in the background, each through the normal approval under his name. */
export async function applyPolicy(o: { dry_run?: boolean; expect?: number | null }, actor: string) {
  const q = await reviewQueue();
  if (q.stale) throw new HttpError(409, `The pre-review is still being worked out for ${q.stale} version${q.stale > 1 ? 's' : ''}; try again when it is done.`);
  const matches = q.items.filter((x) => x.covered_by).map((x) => ({ version_id: x.version_id, sku_id: x.sku_id, code: x.code, rules: x.covered_by! }));
  const byRule: Record<string, number> = {};
  for (const m of matches) { const k = m.rules.join(' + '); byRule[k] = (byRule[k] ?? 0) + 1; }
  const on = q.rules.filter((r) => r.enabled);
  if (o.dry_run !== false) return { dry_run: true, rules_on: on.map((r) => ruleWords(r.id, r.params)), count: matches.length, by_rules: byRule, sample: matches.slice(0, 50).map((m) => m.code) };
  await assertApprover('sku.publish', actor);
  if (!on.length) throw new HttpError(422, 'No rule of the approval policy is switched on.');
  if (o.expect !== matches.length) throw new HttpError(409, `The policy now covers ${matches.length}, not the ${o.expect ?? 0} you were shown: preview again.`);
  if (job.running) throw new HttpError(409, 'The queue is busy; try again in a moment.');
  Object.assign(job, { kind: 'apply', running: true, done: 0, total: matches.length, approved: 0, failed: [], started_at: new Date().toISOString(), finished_at: null, by: actor });
  void (async () => {
    try {
      const closed = new Set((await closedToNew()).map((c) => c.code));
      for (const m of matches) {
        try {
          // looked at again just before: it must still be what the policy lets through
          const [w] = await waiting([m.version_id]);
          if (!w) throw new Error('no longer waiting for check');
          const rules = await policyRules();
          const c = await review(w, closed, rules);
          const used = coveredBy(c.changes, c.facts, rules);
          if (!used) throw new Error('no longer covered by the policy');
          const words = used.map((id) => ruleWords(id, rules.find((r) => r.id === id)!.params)).join('; ');
          await runWorkflow('publish', w.version_id, actor, `Approved under PD's approval policy: ${words}`);
          await one(`insert into policy_approval (sku_id, version_id, previous_version_id, rules, params, reason, approved_by) values ($1, $2, $3, $4, $5, $6, $7) returning id`,
            [w.sku_id, w.version_id, w.current_version_id, used, JSON.stringify(Object.fromEntries(used.map((id) => [id, rules.find((r) => r.id === id)!.params]))), c.reason, actor]);
          job.approved++;
        } catch (e) { job.failed.push(`${m.code}: ${(e as Error).message}`.slice(0, 200)); }
        job.done++;
      }
    } finally { Object.assign(job, { running: false, finished_at: new Date().toISOString() }); }
  })();
  return { dry_run: false, started: matches.length, job: reviewJob() };
}

/** The approvals made under the policy, newest first, and whether each can still be undone. */
export async function policyApprovals(limit = 200) {
  return rows(`select a.id, s.code, s.name, v.version_no, a.rules, a.params, a.reason, a.approved_by, a.approved_at, a.undone_by, a.undone_at,
                      (a.undone_at is null and s.current_version_id = a.version_id
                       and not exists (select 1 from sku_version o where o.sku_id = a.sku_id and o.state in ('draft', 'in_review'))) as can_undo
                 from policy_approval a join sku s on s.id = a.sku_id join sku_version v on v.id = a.version_id
                order by a.approved_at desc, a.id desc limit $1`, [limit]);
}

/** Undo one: the SKU back to the version live before, the change back in the queue (migration 047). */
export async function undoPolicyApproval(id: number, actor: string) {
  await assertApprover('sku.publish', actor);
  const r = await one<{ r: { restored_version_id: string; requeued_version_id: string } }>(`select undo_policy_approval($1, $2) as r`, [id, actor]);
  return r!.r;
}

/** Claude's one-line review of a few versions, when a checker asks: each with its pre-review, its changes and its
 *  system check; kept on the version. Never automatic. */
export async function agentReview(versionIds: string[], actor: string) {
  await assertApprover('sku.publish', actor);
  if (!config.ai.enabled || config.ai.fake) throw new HttpError(422, `Claude is not available here: ${config.ai.reason}.`);
  const ids = [...new Set(versionIds)].slice(0, 25);
  const cached = await cachedReviews();
  const ws = await waiting(ids);
  const items = ws.map((w) => ({ w, c: cached.get(w.version_id) })).filter((x) => x.c && !stale(x.w, x.c));
  if (!items.length) throw new HttpError(422, 'None of these has an up-to-date pre-review yet.');
  const system = `You pre-review catalogue changes for HomeLane's Category team before they approve them into the live catalogue. For each
version you get its SKU, the rule-based risk grade and reason, what changed against the live version, its price against the
price rule's window (the margin floor and ceiling at the deepest discount), and its system check. Write one plain sentence each
(under 30 words): what a checker should look at, or why it is safe. Never invent a number; never approve or decide. No dashes.`;
  const payload = items.map(({ w, c }) => ({ version_id: w.version_id, code: w.code, name: w.name, grade: c!.grade, reason: c!.reason,
    changes: c!.changes.slice(0, 12), price: c!.facts.price, live_price: c!.facts.live_price, window: c!.facts.window, errors: c!.facts.error_messages ?? [], warnings: c!.facts.warnings }));
  const schema = { type: 'object', properties: { reviews: { type: 'array', items: { type: 'object', properties: { version_id: { type: 'string' }, review: { type: 'string' } }, required: ['version_id', 'review'], additionalProperties: false } } }, required: ['reviews'], additionalProperties: false };
  try {
    const msg = await streamFinal({ model: config.ai.model, max_tokens: 2000, system, messages: [{ role: 'user', content: JSON.stringify(payload) }], ...requestOptions(config.ai.model, 'low', { format: schema }) });
    const text = msg.content.filter((c) => c.type === 'text').map((c) => (c as { text: string }).text).join('');
    const out = (JSON.parse(text) as { reviews: { version_id: string; review: string }[] }).reviews.filter((r) => ids.includes(r.version_id));
    const cost = costUsd(msg.model, usageOf(msg.usage));
    for (const r of out) await one(`update version_review set agent_review = $2, agent_model = $3, agent_cost_usd = $4, agent_at = now() where version_id = $1 returning version_id`,
      [r.version_id, r.review.slice(0, 400), msg.model, Math.round((cost / Math.max(1, out.length)) * 10000) / 10000]);
    return { reviews: out, model: msg.model, cost_usd: Math.round(cost * 10000) / 10000 };
  } catch (err) {
    throw new HttpError(502, apiErrorMessage(err, 'the review') ?? (err as Error).message);
  }
}


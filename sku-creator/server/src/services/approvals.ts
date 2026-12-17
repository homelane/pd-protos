// The approval path (db/migrations/034; PD, 19 Oct 2026): which changes need an approval, who gives it and whether a
// checker may approve their own work, set on the platform. The version check runs in SQL (assert_checker); switches
// and catalogue releases ask here.

import { one, rows } from '../db.js';
import { HttpError } from './repo.js';

export type ApprovalAction = 'sku.publish' | 'switch.make' | 'release.publish' | 'price.publish';
export interface ApprovalStep { action: ApprovalAction; label: string; needs_approval: boolean; approvers: 'category_team' | 'price_owners'; own_work: 'never' | 'if_allowed' | 'always'; note: string | null; updated_by: string | null; updated_at: string }

export const approvalPath = () => rows<ApprovalStep>(`select action, label, needs_approval, approvers, own_work, note, updated_by, updated_at from approval_step order by sort_order, action`);

/** Refuses (403) when this actor may not take this step; `own` when they worked on what is approved. */
export async function assertApprover(action: ApprovalAction, actor: string, own = false) {
  const r = await one<{ why: string | null }>(`select approval_allowed($1, $2, $3) as why`, [action, actor, own]);
  if (r?.why) throw new HttpError(403, r.why);
}

/** Whether this actor may take this step now (for the UI). */
export async function mayApprove(action: ApprovalAction, actor: string) {
  const r = await one<{ why: string | null }>(`select approval_allowed($1, $2, false) as why`, [action, actor]);
  return { allowed: !r?.why, why: r?.why ?? null };
}

/** Change a step: only the Category team, or anyone while the team is empty. */
export async function setStep(action: ApprovalAction, patch: { needs_approval?: boolean; own_work?: ApprovalStep['own_work'] }, actor: string) {
  const team = await one<{ n: number }>(`select count(*)::int as n from category_checker`);
  if ((team?.n ?? 0) > 0 && !(await one<{ ok: boolean }>(`select is_category_checker($1) as ok`, [actor]))?.ok)
    throw new HttpError(403, 'Only someone on the Category team can change the approval path.');
  const cur = await one<ApprovalStep>(`select * from approval_step where action = $1`, [action]);
  if (!cur) throw new HttpError(404, 'No such step');
  await one(`update approval_step set needs_approval = $2, own_work = $3, updated_by = $4, updated_at = now() where action = $1 returning action`,
    [action, patch.needs_approval ?? cur.needs_approval, patch.own_work ?? cur.own_work, actor]);
  return approvalPath();
}

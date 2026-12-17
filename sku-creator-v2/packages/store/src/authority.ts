// The authority ladder and the quota rule in the store (discount system step 3, 10 Nov 2026): rows of the price
// version's `discount` layer (keys `ladder` and `quota`), changed in New like any policy row. The effective limit a
// person has on a quote reads Latest's ladder, their own caps and their quota left.
import type { StandardDiscount } from '@v2/engine';
import { cleanFlow, cleanLadder, cleanQuota, effectiveLimit, flowStart, type FlowRule, ladderProblems, ladderStart, quotaStart, type Ladder, type LadderProblem, type Limit, type QuotaRule } from '@v2/engine';
import { orgMember, orgMembers } from './org.ts';
import { balance, quotaRule } from './quota.ts';
import { simulate, type SimLineIn, type Simulated } from './discount.ts';
import type { OrgMember } from './org.ts';
import type { Store, Who } from './store.ts';

export interface AuthorityView {
  version: string;
  ladder: Ladder | null; quota: QuotaRule | null; flow: FlowRule | null;
  latest: { ladder: Ladder | null; quota: QuotaRule | null; flow: FlowRule | null };
  problems: LadderProblem[];
  start: { ladder: Ladder; quota: QuotaRule; flow: FlowRule };
}

export async function authorityOf(store: Store, version?: string): Promise<AuthorityView> {
  const latest = await store.latestId();
  const id = version ?? (await store.newId()) ?? latest;
  if (!id) throw new Error('no price version');
  const v = await store.version(id), was = latest && latest !== id ? (await store.version(latest)).policy.discount : v.policy.discount;
  const ladder = v.policy.discount?.ladder ?? null;
  return {
    version: id, ladder, quota: v.policy.discount?.quota ?? null, flow: v.policy.discount?.flow ?? null, latest: { ladder: was?.ladder ?? null, quota: was?.quota ?? null, flow: was?.flow ?? null },
    problems: ladder ? ladderProblems(ladder, await orgMembers(store)) : [], start: { ladder: ladderStart(), quota: quotaStart(), flow: flowStart() },
  };
}

/** The ladder and/or the quota rule set in a New version (the caller opens New). A ladder under a person's own cap is
 *  written, and the check names the person: it stops the publish until the cap or the ladder is fixed. */
export async function saveAuthority(store: Store, version: string, input: { ladder?: unknown; quota?: unknown; flow?: unknown }, who: Who & { source: string }) {
  if (input.ladder === undefined && input.quota === undefined && input.flow === undefined) throw new Error('give a ladder, a quota rule, a request flow rule, or any of them');
  const out: { version: string; ladder?: Ladder; quota?: QuotaRule; flow?: FlowRule; problems: LadderProblem[] } = { version, problems: [] };
  if (input.ladder !== undefined) { out.ladder = cleanLadder(input.ladder); await store.setPolicy(version, 'discount', 'ladder', out.ladder, who); }
  if (input.quota !== undefined) { out.quota = cleanQuota(input.quota); await store.setPolicy(version, 'discount', 'quota', out.quota, who); }
  if (input.flow !== undefined) { out.flow = cleanFlow(input.flow); await store.setPolicy(version, 'discount', 'flow', out.flow, who); }
  const ladder = (await store.version(version)).policy.discount?.ladder;
  if (ladder) out.problems = ladderProblems(ladder, await orgMembers(store));
  return out;
}

/** What a member may give alone on a quote already priced: the lowest of their level's cap, their own, the room before
 *  the floor and their quota left. A champ has no level cap: their quota and the floor only. */
export async function limitOnQuote(store: Store, m: OrgMember, quote: Simulated | StandardDiscount, ladder: Ladder, quotaOn: boolean): Promise<Limit & { member: string; level: number; quota_left: number | null }> {
  const left = quotaOn ? (await balance(store, m.id)).left : null;
  const lim = effectiveLimit({ ladder, level: m.level, person: m.level >= 2 ? { cap_pct: m.cap_pct, cap_rs: m.cap_rs } : null, quote, ...(left != null ? { quota_left: left } : {}), override: ladder.floor_override.includes(m.level) });
  return { ...lim, member: m.id, level: m.level, quota_left: left };
}

/** What a person may give alone on a quote: from Latest's ladder, their own caps and their quota left. */
export async function limitOf(store: Store, memberId: string, lines: SimLineIn[], o: { version?: string } = {}): Promise<Limit & { member: string; level: number; quota_left: number | null }> {
  const m = await orgMember(store, memberId);
  if (!m || m.state !== 'active') throw new Error(`no active member ${memberId}`);
  const latest = await store.latestId(), id = o.version ?? latest;
  if (!id) throw new Error('no price version');
  const v = await store.version(id), ladder = v.policy.discount?.ladder;
  if (!ladder) throw new Error(`${id} has no authority ladder: put one in New on Discounts, Authority`);
  const quote = await simulate(store, lines, { version: id });
  return limitOnQuote(store, m, quote, ladder, !!(await quotaRule(store)));
}

// The discount quota ledger (discount system step 3; PD, 10 Nov 2026). The rule that sets how much each level holds a
// period is a price-version row (the `quota` key of the `discount` layer, read from Latest); what a person holds and has
// used is state, here. A quota never goes below zero: use and transfers refuse what is not there, under a row lock, so
// two asks at once cannot both spend the last of it. A top-up is a recorded transfer from a manager's own pool to
// someone below them, never an edit of the number.
import { periodBefore, periodOf, type QuotaRule } from '@v2/engine';
import { orgMember, orgMembers, type OrgMember } from './org.ts';
import type { Store, Who } from './store.ts';

export interface QuotaBalance { member: string; name: string; level: number; period: string; allocated: number; used: number; left: number; /** no row yet: what the rule would give */ virtual: boolean }
export interface QuotaEntry { id: number; member_id: string; period: string; kind: string; amount: number; ref: string | null; counterpart: string | null; rule: string | null; who: string; at: string; note: string | null }

/** The quota rule in force: Latest's. Null until one is published. */
export async function quotaRule(store: Store): Promise<QuotaRule | null> {
  const id = await store.latestId();
  return id ? (await store.version(id)).policy.discount?.quota ?? null : null;
}

type Q = Parameters<Parameters<Store['db']['transaction']>[0]>[0];
const ACC = `member_id, period, allocated::float8 as allocated, used::float8 as used`;

async function mustMember(store: Store, id: string): Promise<OrgMember> {
  const m = await orgMember(store, id);
  if (!m) throw new Error(`no one in the organisation with id ${id}`);
  if (m.state !== 'active') throw new Error(`${m.name} is switched off`);
  return m;
}

/** The account for a period, made from the rule if it is not there yet (with the last period's unused, if the rule rolls
 *  over): inside a transaction, locked for update. */
async function open(tx: Q, store: Store, m: OrgMember, period: string, rule: QuotaRule) {
  const base = rule.per_level[String(m.level)] ?? 0;
  let carry = 0;
  if (rule.rollover) {
    const prev = (await tx.query<{ left: number }>(`select (allocated - used)::float8 as left from quota_account where member_id = $1 and period = $2`, [m.id, periodBefore(period, rule.period)])).rows[0];
    carry = prev?.left ?? 0;
  }
  const made = await tx.query(`insert into quota_account (member_id, period, allocated, used) values ($1,$2,$3,0) on conflict do nothing returning member_id`, [m.id, period, base + carry]);
  if (made.rows.length) {
    await tx.query(`insert into quota_entry (member_id, period, kind, amount, rule, who, at, note) values ($1,$2,'allocate',$3,$4,'system',$5,$6)`, [m.id, period, base, `quota rule: level ${m.level} holds ₹${base} a ${rule.period}`, store.now(), 'from the quota rule']);
    if (carry > 0) await tx.query(`insert into quota_entry (member_id, period, kind, amount, rule, who, at, note) values ($1,$2,'rollover',$3,$4,'system',$5,$6)`, [m.id, period, carry, 'quota rule: unused rolls over', store.now(), `from ${periodBefore(period, rule.period)}`]);
  }
  return (await tx.query<{ member_id: string; period: string; allocated: number; used: number }>(`select ${ACC} from quota_account where member_id = $1 and period = $2 for update`, [m.id, period])).rows[0];
}

/** What a person holds this period: their row, or what the rule would give them. */
export async function balance(store: Store, memberId: string, at = store.now()): Promise<QuotaBalance> {
  const rule = await quotaRule(store);
  if (!rule) throw new Error('no quota rule is published: put one in New on Discounts, Authority');
  const m = await mustMember(store, memberId), period = periodOf(at, rule.period);
  const row = (await store.db.query<{ allocated: number; used: number }>(`select allocated::float8 as allocated, used::float8 as used from quota_account where member_id = $1 and period = $2`, [m.id, period])).rows[0];
  const allocated = row ? row.allocated : rule.per_level[String(m.level)] ?? 0, used = row?.used ?? 0;
  return { member: m.id, name: m.name, level: m.level, period, allocated, used, left: allocated - used, virtual: !row };
}

/** Rupees of additional discount given under a person's own quota: refused when there is less left. The ref names what it
 *  was given on (a quote, a request). */
export async function useQuota(store: Store, memberId: string, amount: number, o: { ref: string; who: string; at?: string }): Promise<QuotaBalance> {
  if (!(amount > 0) || !Number.isFinite(amount)) throw new Error('an amount of quota is more than 0');
  if (!o.ref.trim()) throw new Error('say what it was given on');
  const rule = await quotaRule(store);
  if (!rule) throw new Error('no quota rule is published');
  const m = await mustMember(store, memberId), period = periodOf(o.at ?? store.now(), rule.period);
  await store.db.transaction(async (tx) => {
    const a = await open(tx, store, m, period, rule);
    if (a.used + amount > a.allocated + 1e-9) throw new Error(`${m.name} has ₹${Math.round(a.allocated - a.used)} of quota left in ${period}, not ₹${Math.round(amount)}`);
    await tx.query(`update quota_account set used = used + $3 where member_id = $1 and period = $2`, [m.id, period, amount]);
    await tx.query(`insert into quota_entry (member_id, period, kind, amount, ref, who, at) values ($1,$2,'use',$3,$4,$5,$6)`, [m.id, period, amount, o.ref, o.who, store.now()]);
  });
  return balance(store, memberId, o.at);
}

/** Quota given back (a grant that lapsed or was undone): never more than was used. */
export async function releaseQuota(store: Store, memberId: string, amount: number, o: { ref: string; who: string; at?: string }): Promise<QuotaBalance> {
  if (!(amount > 0) || !Number.isFinite(amount)) throw new Error('an amount of quota is more than 0');
  const rule = await quotaRule(store);
  if (!rule) throw new Error('no quota rule is published');
  const m = await mustMember(store, memberId), period = periodOf(o.at ?? store.now(), rule.period);
  await store.db.transaction(async (tx) => {
    const a = await open(tx, store, m, period, rule);
    if (amount > a.used + 1e-9) throw new Error(`${m.name} has used only ₹${Math.round(a.used)} in ${period}: ₹${Math.round(amount)} cannot be given back`);
    await tx.query(`update quota_account set used = used - $3 where member_id = $1 and period = $2`, [m.id, period, amount]);
    await tx.query(`insert into quota_entry (member_id, period, kind, amount, ref, who, at) values ($1,$2,'release',$3,$4,$5,$6)`, [m.id, period, amount, o.ref, o.who, store.now()]);
  });
  return balance(store, memberId, o.at);
}

/** Everyone below a member, at any depth. */
export async function subtreeOf(store: Store, id: string): Promise<Set<string>> {
  const all = await orgMembers(store), kids = new Map<string, string[]>();
  for (const m of all) if (m.reports_to) kids.set(m.reports_to, [...(kids.get(m.reports_to) ?? []), m.id]);
  const out = new Set<string>(), stack = [...(kids.get(id) ?? [])];
  while (stack.length) { const x = stack.pop()!; if (!out.has(x)) { out.add(x); stack.push(...(kids.get(x) ?? [])); } }
  return out;
}

/** A top-up: a manager moves part of what they have left to someone below them. Recorded on both sides; their own
 *  number is never edited. Refused if it is more than they have left, to themselves, or to someone not below them. */
export async function transferQuota(store: Store, t: { from: string; to: string; amount: number }, who: Who) {
  if (!(t.amount > 0) || !Number.isFinite(t.amount)) throw new Error('an amount to move is more than 0');
  if (t.from === t.to) throw new Error('a top-up goes to someone else');
  const rule = await quotaRule(store);
  if (!rule) throw new Error('no quota rule is published');
  const [from, to] = [await mustMember(store, t.from), await mustMember(store, t.to)];
  if (from.level < 2) throw new Error('a Sales Champ holds a quota but has no pool to give from');
  if (!(await subtreeOf(store, from.id)).has(to.id)) throw new Error(`${to.name} is not below ${from.name}: a top-up goes down their own team`);
  const period = periodOf(store.now(), rule.period);
  return store.db.transaction(async (tx) => {
    // locked in a fixed order, so two top-ups at once cannot wait on each other
    const [a, b] = [from, to].sort((x, y) => x.id.localeCompare(y.id));
    const ra = await open(tx, store, a, period, rule), rb = await open(tx, store, b, period, rule);
    const f = a.id === from.id ? ra : rb;
    if (t.amount > f.allocated - f.used + 1e-9) throw new Error(`${from.name} has ₹${Math.round(f.allocated - f.used)} left in ${period}, not ₹${Math.round(t.amount)} to give`);
    await tx.query(`update quota_account set allocated = allocated - $3 where member_id = $1 and period = $2`, [from.id, period, t.amount]);
    await tx.query(`update quota_account set allocated = allocated + $3 where member_id = $1 and period = $2`, [to.id, period, t.amount]);
    const now = store.now();
    await tx.query(`insert into quota_entry (member_id, period, kind, amount, counterpart, who, at, note) values ($1,$2,'transfer_out',$3,$4,$5,$6,$7)`, [from.id, period, t.amount, to.id, who.by, now, who.reason ?? null]);
    await tx.query(`insert into quota_entry (member_id, period, kind, amount, counterpart, who, at, note) values ($1,$2,'transfer_in',$3,$4,$5,$6,$7)`, [to.id, period, t.amount, from.id, who.by, now, who.reason ?? null]);
    const change = await store.log(tx, { who: who.by, action: 'quota.transfer', subject: `quota ${from.id} to ${to.id}`, after: { amount: t.amount, period, from: from.name, to: to.name }, reason: who.reason });
    return { change, period, amount: t.amount };
  });
}

/** Every active member's quota this period, with who each reports to (the screen filters by who may see what). */
export async function quotaBoard(store: Store, only?: Set<string>): Promise<(QuotaBalance & { reports_to: string | null })[]> {
  const rule = await quotaRule(store);
  if (!rule) return [];
  const out: (QuotaBalance & { reports_to: string | null })[] = [];
  for (const m of (await orgMembers(store)).filter((x) => x.state === 'active' && (!only || only.has(x.id)))) out.push({ ...(await balance(store, m.id)), reports_to: m.reports_to });
  return out;
}

/** The ledger rows of a member, newest first. */
export async function quotaEntries(store: Store, memberId: string, limit = 100): Promise<QuotaEntry[]> {
  return (await store.db.query<QuotaEntry>(`select id, member_id, period, kind, amount::float8 as amount, ref, counterpart, rule, who, at, note from quota_entry where member_id = $1 order by id desc limit $2`, [memberId, Math.min(500, Math.max(1, limit))])).rows;
}

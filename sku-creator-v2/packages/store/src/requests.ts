// The discount request flow (discount system step 4; PD, 10 Nov 2026, docs/discount-system.md part 4): a champ asks, in
// Homebook, for additional discount on a quote; V2 checks it, routes it to the lowest manager in their chain who may give
// it, who approves, declines or counters; an approval is a grant with an expiry, drawn from the approver's quota. Every
// step is a row in the ledger (discount_event): who, what, when and which rule decided. A request not decided in time
// goes up a level and is flagged. A Sales Champ never signs in: they ask through a script (Homebook) under the token.
//
// The rules (the ladder, the quota, the flow) are rows of the price version; the requests, grants and the ledger are
// state here. The quote a request was made on is kept as it was priced, so a decision is about that quote, and what it
// holds of cost (the floor's room) never leaves the server to someone who sees no costs.
import { floorRoom, flowStart, grantHolds, nextAbove, periodOf, routeRequest, type ChainMember, type FlowRule, type Ladder, type Limit, type QuotaRule, type StandardDiscount } from '@v2/engine';
import { limitOnQuote } from './authority.ts';
import { simulate, type SimLineIn, type Simulated } from './discount.ts';
import { orgMember, orgMembers, type OrgMember } from './org.ts';
import { quotaRule, releaseQuota, useQuota } from './quota.ts';
import type { Store, Who } from './store.ts';

export type RequestState = 'pending' | 'granted' | 'declined' | 'cancelled' | 'refused';
export interface RequestRow {
  id: number; quote: string; requester: string; requester_name: string; value: number; amount: number; pct: number;
  reason_code: string | null; reason_text: string | null; state: RequestState;
  approver: string | null; approver_name: string | null; approver_level: number | null; needed_level: number | null; due_at: string | null; escalations: number; flagged: boolean;
  decision: 'approved' | 'countered' | 'declined' | null; decided_by: string | null; decided_by_name: string | null; decided_at: string | null; decided_amount: number | null; decline_reason: string | null;
  refused_why: string | null; raised_by: string; raised_at: string;
}
export interface GrantRow {
  id: number; request_id: number; quote: string; member_id: string; member_name: string; amount: number; pct: number; quote_value: number;
  given_by: string; given_by_name: string; quota_member: string; quota_period: string; granted_at: string; expires_at: string;
  state: 'active' | 'applied' | 'expired' | 'void'; applied_ref: string | null; ended_at: string | null; ended_why: string | null;
}
export interface EventRow { id: number; request_id: number; kind: string; actor: string; at: string; note: string | null; rule: string | null; data: unknown }

type Q = Parameters<Parameters<Store['db']['transaction']>[0]>[0];
const REQ = `select r.id, r.quote, r.requester, rq.name as requester_name, r.value::float8 as value, r.amount::float8 as amount, r.pct::float8 as pct, r.reason_code, r.reason_text, r.state,
  r.approver, ap.name as approver_name, ap.level as approver_level, r.needed_level, r.due_at, r.escalations, r.flagged, r.decision, r.decided_by, db.name as decided_by_name, r.decided_at,
  r.decided_amount::float8 as decided_amount, r.decline_reason, r.refused_why, r.raised_by, r.raised_at
  from discount_request r join org_member rq on rq.id = r.requester left join org_member ap on ap.id = r.approver left join org_member db on db.id = r.decided_by`;
const GRANT = `select g.id, g.request_id, g.quote, g.member_id, m.name as member_name, g.amount::float8 as amount, g.pct::float8 as pct, g.quote_value::float8 as quote_value,
  g.given_by, gb.name as given_by_name, g.quota_member, g.quota_period, g.granted_at, g.expires_at, g.state, g.applied_ref, g.ended_at, g.ended_why
  from discount_grant g join org_member m on m.id = g.member_id join org_member gb on gb.id = g.given_by`;

const addHours = (iso: string, h: number) => new Date(Date.parse(iso) + h * 3600_000).toISOString();
const addDays = (iso: string, d: number) => addHours(iso, d * 24);
const rs = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export interface FlowInForce { flow: FlowRule; published: boolean }
/** The flow rule in force: Latest's, else the placeholders (the answer says which). */
export async function flowOf(store: Store): Promise<FlowInForce> {
  const id = await store.latestId();
  const f = id ? (await store.version(id)).policy.discount?.flow : undefined;
  return f ? { flow: f, published: true } : { flow: flowStart(), published: false };
}
async function ladderOf(store: Store): Promise<{ ladder: Ladder; version: string }> {
  const id = await store.latestId();
  const ladder = id ? (await store.version(id)).policy.discount?.ladder : undefined;
  if (!id || !ladder) throw new Error('no authority ladder is published: the master puts one in New on Discounts, Authority');
  return { ladder, version: id };
}

async function ev(tx: Q, store: Store, id: number, kind: string, actor: string, o: { note?: string | null; rule?: string | null; data?: unknown } = {}) {
  await tx.query(`insert into discount_event (request_id, kind, actor, at, note, rule, data) values ($1,$2,$3,$4,$5,$6,$7::jsonb)`, [id, kind, actor, store.now(), o.note ?? null, o.rule ?? null, o.data === undefined ? null : JSON.stringify(o.data)]);
}

/** The people above a member, nearest first: active managers only. */
async function above(store: Store, m: OrgMember): Promise<OrgMember[]> {
  const all = new Map((await orgMembers(store)).map((x) => [x.id, x])), out: OrgMember[] = [];
  for (let x = m.reports_to ? all.get(m.reports_to) : undefined, n = 0; x && n < 10; x = x.reports_to ? all.get(x.reports_to) : undefined, n++) if (x.state === 'active' && x.level >= 2) out.push(x);
  return out;
}

async function signable(store: Store, m: OrgMember): Promise<boolean> {
  if (!m.person_id) return false;
  return (await store.db.query(`select 1 from person where id = $1 and state = 'active' and kind = 'person'`, [m.person_id])).rows.length > 0;
}

async function chainFor(store: Store, requester: OrgMember, quote: StandardDiscount, ladder: Ladder, quotaOn: boolean): Promise<{ chain: ChainMember[]; limits: Map<string, Limit> }> {
  const chain: ChainMember[] = [], limits = new Map<string, Limit>();
  for (const m of await above(store, requester)) {
    const lim = await limitOnQuote(store, m, quote, ladder, quotaOn);
    limits.set(m.id, lim);
    chain.push({ id: m.id, name: m.name, level: m.level, can_sign: await signable(store, m), limit_rs: lim.rs });
  }
  return { chain, limits };
}

/** What a member's limit may be told to someone who sees no costs: the number only where it is not the margin floor's. */
export function shownLimit(l: Limit & { member?: string }, costs: boolean) {
  return { rs: costs || l.binding !== 'floor' ? l.rs : null, binding: l.binding, unchecked: l.unchecked, parts: costs ? l.parts : { ...l.parts, floor: null } };
}

export interface AskInput {
  /** the quote's own id (Homebook's) */
  quote: string;
  /** the org member who asks: a champ, or a manager asking above them */
  requester: string;
  lines: SimLineIn[];
  /** the additional discount wanted, in rupees off the quote, or as a percent of its MRP */
  rs?: number; pct?: number;
  reason_code: string; reason_text?: string;
}
export interface AskResult {
  id: number; state: RequestState; auto: boolean; amount: number; value: number;
  approver?: { id: string; name: string; level: number }; due_at?: string; needs_pass_up?: boolean;
  grant?: GrantRow; refused?: string; ceiling_rs?: number;
}

/** A request is made. Inside the requester's own quota and the floor it is granted at once; else it goes to the lowest
 *  manager in their chain who can sign in and may give it. What no one may give is refused, and the refusal is a row. */
export async function askRequest(store: Store, i: AskInput, who: Who): Promise<AskResult> {
  const quoteId = String(i.quote ?? '').trim();
  if (!quoteId) throw new Error('say which quote: its id');
  const requester = await orgMember(store, String(i.requester ?? ''));
  if (!requester || requester.state !== 'active') throw new Error(`no active member ${i.requester}`);
  const { ladder, version } = await ladderOf(store);
  const { flow } = await flowOf(store);
  if (!flow.reasons.includes(String(i.reason_code ?? ''))) throw new Error(`pick a reason: ${flow.reasons.join(', ')}`);
  if ((await store.db.query(`select 1 from discount_request where quote = $1 and requester = $2 and state = 'pending'`, [quoteId, requester.id])).rows.length) throw new Error(`a request on ${quoteId} is already waiting: cancel it or wait for its answer`);
  const quote: Simulated = await simulate(store, i.lines, { version });
  if (quote.unpriced.length) throw new Error(`these lines could not be priced: ${quote.unpriced.join('; ')}`);
  const amount = Math.round(i.rs != null && Number(i.rs) > 0 ? Number(i.rs) : i.pct != null ? (Number(i.pct) / 100) * quote.value : NaN);
  if (!(amount > 0)) throw new Error('say how much more: rs (rupees) or pct (percent of the quote)');
  if (amount > quote.value) throw new Error(`${rs(amount)} is more than the quote itself (${rs(quote.value)})`);
  const pct = quote.value > 0 ? +(amount / quote.value).toFixed(4) : 0;
  const quotaOn = !!(await quotaRule(store));
  const room = floorRoom(quote);

  const record = async (state: 'pending' | 'refused', o: { approver?: ChainMember; needed?: number; why?: string; due?: string; rule: string; data?: unknown }) => {
    return store.db.transaction(async (tx) => {
      const id = (await tx.query<{ id: number }>(`insert into discount_request (quote, requester, lines, quote_snap, value, amount, pct, reason_code, reason_text, state, approver, needed_level, due_at, refused_why, rule_version, raised_by, raised_at)
        values ($1,$2,$3::jsonb,$4::jsonb,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) returning id`,
        [quoteId, requester.id, JSON.stringify(i.lines), JSON.stringify(quote), quote.value, amount, pct, i.reason_code, i.reason_text?.trim() || null, state, o.approver?.id ?? null, o.needed ?? null, o.due ?? null, o.why ?? null, version, who.by, store.now()])).rows[0].id;
      await ev(tx, store, id, 'asked', who.by, { note: `${rs(amount)} more (${+(pct * 100).toFixed(2)}%) on ${quoteId}: ${i.reason_code}${i.reason_text?.trim() ? `, ${i.reason_text.trim()}` : ''}`, rule: o.rule });
      if (state === 'refused') await ev(tx, store, id, 'refused', 'system', { note: o.why, rule: o.rule, data: o.data });
      else await ev(tx, store, id, 'routed', 'system', { note: `to ${o.approver!.name}`, rule: o.rule, data: o.data });
      await store.log(tx, { who: who.by, action: 'discount.ask', subject: `discount request ${id}`, after: { quote: quoteId, requester: requester.name, amount, state }, reason: who.reason });
      return id;
    });
  };

  if (quote.lines.some((l) => l.headroom == null && l.mrp > 0)) {
    const why = 'a line on this quote has no known cost, so its margin floor can\'t be held: it is not given extra discount until it is costed';
    return { id: await record('refused', { why, rule: 'the floor is always held' }), state: 'refused', auto: false, amount, value: quote.value, refused: why };
  }

  const { chain, limits } = await chainFor(store, requester, quote, ladder, quotaOn);
  // a champ may give alone what their own quota and the floor allow; a manager's own request always goes up
  const own = requester.level === 1 && quotaOn ? (await limitOnQuote(store, requester, quote, ladder, true)).rs : 0;
  let routed = routeRequest({ amount, own_rs: own, chain, routing: flow.routing });
  if (routed.kind === 'auto') {
    try { await useQuota(store, requester.id, amount, { ref: `quote ${quoteId}`, who: who.by }); } catch { routed = routeRequest({ amount, own_rs: 0, chain, routing: flow.routing }); }
  }
  if (routed.kind === 'refused') {
    const past = amount > room.rs && !ladder.floor_override.length ? `${rs(amount)} is past the margin floor: this quote can give ${rs(room.rs)} more` : routed.why;
    return { id: await record('refused', { why: past, rule: `the ladder and the floor, routing ${flow.routing}`, data: { ceiling_rs: routed.ceiling_rs } }), state: 'refused', auto: false, amount, value: quote.value, refused: past, ceiling_rs: routed.ceiling_rs };
  }
  if (routed.kind === 'auto') {
    const period = await periodNow(store);
    const id = await store.db.transaction(async (tx) => {
      const rid = (await tx.query<{ id: number }>(`insert into discount_request (quote, requester, lines, quote_snap, value, amount, pct, reason_code, reason_text, state, decision, decided_by, decided_at, decided_amount, rule_version, raised_by, raised_at)
        values ($1,$2,$3::jsonb,$4::jsonb,$5,$6,$7,$8,$9,'granted','approved',$2,$10,$6,$11,$12,$10) returning id`,
        [quoteId, requester.id, JSON.stringify(i.lines), JSON.stringify(quote), quote.value, amount, pct, i.reason_code, i.reason_text?.trim() || null, store.now(), version, who.by])).rows[0].id;
      await ev(tx, store, rid, 'asked', who.by, { note: `${rs(amount)} more (${+(pct * 100).toFixed(2)}%) on ${quoteId}: ${i.reason_code}`, rule: 'inside their own quota and the floor' });
      await grantIn(tx, store, rid, { quote: quoteId, member: requester, amount, pct, value: quote.value, givenBy: requester, quotaMember: requester.id, quotaPeriod: period, flow, rule: 'inside their own quota: no approval' });
      await store.log(tx, { who: who.by, action: 'discount.ask', subject: `discount request ${rid}`, after: { quote: quoteId, requester: requester.name, amount, state: 'granted', auto: true }, reason: who.reason });
      return rid;
    });
    return { id, state: 'granted', auto: true, amount, value: quote.value, grant: (await grantsFor(store, { request: id }))[0] };
  }
  const to = routed.to, due = addHours(store.now(), flow.sla_hours);
  const id = await record('pending', { approver: to, needed: to.level, due, rule: `routing ${flow.routing}: ${to.name} may give ${rs(limits.get(to.id)!.rs)} here`, data: { limit_rs: to.limit_rs, needs_pass_up: routed.needs_pass_up } });
  return { id, state: 'pending', auto: false, amount, value: quote.value, approver: { id: to.id, name: to.name, level: to.level }, due_at: due, needs_pass_up: routed.needs_pass_up };
}

async function periodNow(store: Store): Promise<string> {
  const rule = (await quotaRule(store)) as QuotaRule;
  return periodOf(store.now(), rule.period);
}

/** A grant, in a transaction. The quota is drawn by the caller. */
async function grantIn(tx: Q, store: Store, requestId: number, g: { quote: string; member: OrgMember; amount: number; pct: number; value: number; givenBy: OrgMember; quotaMember: string; quotaPeriod: string; flow: FlowRule; rule: string }) {
  const at = store.now(), exp = addDays(at, g.flow.grant_days);
  const gid = (await tx.query<{ id: number }>(`insert into discount_grant (request_id, quote, member_id, amount, pct, quote_value, given_by, quota_member, quota_period, granted_at, expires_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
    [requestId, g.quote, g.member.id, g.amount, g.pct, g.value, g.givenBy.id, g.quotaMember, g.quotaPeriod, at, exp])).rows[0].id;
  await ev(tx, store, requestId, 'granted', g.givenBy.name, { note: `${rs(g.amount)} on ${g.quote}, until ${exp.slice(0, 10)}`, rule: g.rule, data: { grant: gid } });
  return gid;
}

async function rowOf(store: Store, id: number): Promise<RequestRow> {
  const r = (await store.db.query<RequestRow>(`${REQ} where r.id = $1`, [id])).rows[0];
  if (!r) throw new Error(`no request ${id}`);
  return r;
}
export const requestOf = rowOf;

export type Decision = { action: 'approve' } | { action: 'counter'; amount: number } | { action: 'decline'; reason: string };

/** An approver decides. Allowed to the one it is with, and to anyone above them in the requester's chain; never the
 *  requester. An approval is limited by what the approver may give alone on that quote, and drawn from their quota. */
export async function decideRequest(store: Store, id: number, by: OrgMember, d: Decision, who: Who): Promise<{ request: RequestRow; grant?: GrantRow }> {
  const req = await rowOf(store, id);
  if (req.state !== 'pending') throw new Error(`request ${id} is ${req.state}: it is not waiting for a decision`);
  const requester = (await orgMember(store, req.requester))!;
  if (by.id === requester.id) throw new Error('nobody decides their own request');
  const chain = await above(store, requester), pos = chain.findIndex((m) => m.id === by.id), at = chain.findIndex((m) => m.id === req.approver);
  if (pos < 0) throw new Error(`${by.name} is not above ${requester.name}: it is not theirs to decide`);
  if (at >= 0 && pos < at) throw new Error(`it is with ${req.approver_name}, above you: it is theirs to decide`);
  if (d.action === 'decline') {
    const reason = String(d.reason ?? '').trim();
    if (!reason) throw new Error('a decline needs a reason');
    await store.db.transaction(async (tx) => {
      const live = (await tx.query<{ state: string }>(`select state from discount_request where id = $1 for update`, [id])).rows[0];
      if (live.state !== 'pending') throw new Error(`request ${id} was decided meanwhile`);
      await tx.query(`update discount_request set state='declined', decision='declined', decided_by=$2, decided_at=$3, decline_reason=$4 where id=$1`, [id, by.id, store.now(), reason]);
      await ev(tx, store, id, 'declined', by.name, { note: reason, rule: 'a decline needs a reason' });
      await store.log(tx, { who: who.by, action: 'discount.decide', subject: `discount request ${id}`, after: { decision: 'declined', by: by.name, reason }, reason: who.reason });
    });
    return { request: await rowOf(store, id) };
  }
  const amount = d.action === 'approve' ? req.amount : Math.round(Number(d.amount));
  if (d.action === 'counter' && !(amount > 0 && amount < req.amount)) throw new Error(`a counter is lower than ${rs(req.amount)} and more than 0`);
  const { ladder } = await ladderOf(store), { flow } = await flowOf(store);
  const snap = (await store.db.query<{ quote_snap: StandardDiscount }>(`select quote_snap from discount_request where id = $1`, [id])).rows[0].quote_snap;
  const quotaOn = !!(await quotaRule(store));
  if (!quotaOn) throw new Error('no quota rule is published: an approval is drawn from the approver\'s quota');
  const lim = await limitOnQuote(store, by, snap, ladder, true);
  if (amount > lim.rs + 1e-9) throw new Error(lim.binding === 'floor' ? `${rs(amount)} is past what this quote can give` : `${rs(amount)} is more than you may give on this quote (${rs(lim.rs)}, set by your ${lim.binding.replace('_', ' ')}${lim.binding === 'quota' ? ' left' : ''}): counter lower or pass it up`);
  const period = await periodNow(store);
  // the quota is drawn first, under its lock; the request row is locked after, so a decision that finds the request
  // already decided gives the quota back
  await useQuota(store, by.id, amount, { ref: `discount request ${id}`, who: by.name });
  try {
    await store.db.transaction(async (tx) => {
      const live = (await tx.query<{ state: string }>(`select state from discount_request where id = $1 for update`, [id])).rows[0];
      if (live.state !== 'pending') throw new Error(`request ${id} was decided meanwhile`);
      const kind = d.action === 'approve' ? 'approved' : 'countered';
      await tx.query(`update discount_request set state='granted', decision=$2, decided_by=$3, decided_at=$4, decided_amount=$5 where id=$1`, [id, kind, by.id, store.now(), amount]);
      await ev(tx, store, id, kind, by.name, { note: d.action === 'approve' ? `${rs(amount)}` : `${rs(amount)} instead of ${rs(req.amount)}`, rule: `${by.name}'s limit here is ${rs(lim.rs)}` });
      await grantIn(tx, store, id, { quote: req.quote, member: requester, amount, pct: req.value > 0 ? +(amount / req.value).toFixed(4) : 0, value: req.value, givenBy: by, quotaMember: by.id, quotaPeriod: period, flow, rule: `approved by ${by.name}, from their quota` });
      await store.log(tx, { who: who.by, action: 'discount.decide', subject: `discount request ${id}`, after: { decision: kind, by: by.name, amount }, reason: who.reason });
    });
  } catch (e) {
    await releaseQuota(store, by.id, amount, { ref: `discount request ${id} not granted`, who: 'system' }).catch(() => {});
    throw e;
  }
  return { request: await rowOf(store, id), grant: (await grantsFor(store, { request: id }))[0] };
}

/** The approver passes it up to the next manager who can sign in and covers it. SLA: the same, flagged; none above covers
 *  it: it stays and is flagged. */
export async function escalateRequest(store: Store, id: number, o: { by: string; member?: OrgMember; sla?: boolean }): Promise<RequestRow> {
  const req = await rowOf(store, id);
  if (req.state !== 'pending') throw new Error(`request ${id} is ${req.state}`);
  const requester = (await orgMember(store, req.requester))!;
  const { ladder } = await ladderOf(store), { flow } = await flowOf(store);
  const snap = (await store.db.query<{ quote_snap: StandardDiscount }>(`select quote_snap from discount_request where id = $1`, [id])).rows[0].quote_snap;
  const { chain } = await chainFor(store, requester, snap, ladder, !!(await quotaRule(store)));
  if (o.member && o.member.id !== req.approver) throw new Error('only who it is with passes it up');
  const next = nextAbove(chain, req.approver ?? '', req.amount);
  const now = store.now();
  if (!next) {
    if (!o.sla) throw new Error('no one above can sign in and give this much');
    await store.db.transaction(async (tx) => {
      await tx.query(`update discount_request set flagged = true, due_at = $2 where id = $1`, [id, addHours(now, flow.sla_hours)]);
      await ev(tx, store, id, 'late', 'system', { note: `${req.approver_name} did not decide in ${flow.sla_hours} h, and no one above can sign in and give ${rs(req.amount)}: flagged`, rule: `the flow's ${flow.sla_hours} h` });
    });
    return rowOf(store, id);
  }
  await store.db.transaction(async (tx) => {
    await tx.query(`update discount_request set approver = $2, needed_level = $3, due_at = $4, escalations = escalations + 1, flagged = flagged or $5 where id = $1 and state = 'pending'`, [id, next.id, next.level, addHours(now, flow.sla_hours), !!o.sla]);
    await ev(tx, store, id, o.sla ? 'escalated_late' : 'escalated', o.by, { note: `from ${req.approver_name} to ${next.name}`, rule: o.sla ? `not decided in ${flow.sla_hours} h` : 'passed up by the approver' });
  });
  return rowOf(store, id);
}

/** Every request past its time goes up a level and is flagged. Run on reads and by the server's timer. */
export async function runSla(store: Store, at = store.now()): Promise<{ escalated: number[]; flagged: number[] }> {
  const due = (await store.db.query<{ id: number }>(`select id from discount_request where state = 'pending' and due_at is not null and due_at <= $1 order by id`, [at])).rows;
  const out = { escalated: [] as number[], flagged: [] as number[] };
  for (const { id } of due) {
    const before = await rowOf(store, id);
    const after = await escalateRequest(store, id, { by: 'system', sla: true });
    (after.approver !== before.approver ? out.escalated : out.flagged).push(id);
  }
  return out;
}

/** The requester (through Homebook) takes it back while it waits. */
export async function cancelRequest(store: Store, id: number, who: Who): Promise<RequestRow> {
  const req = await rowOf(store, id);
  if (req.state !== 'pending') throw new Error(`request ${id} is ${req.state}: only one that waits can be cancelled`);
  await store.db.transaction(async (tx) => {
    await tx.query(`update discount_request set state='cancelled' where id=$1 and state='pending'`, [id]);
    await ev(tx, store, id, 'cancelled', who.by, { note: who.reason ?? null, rule: 'taken back by the requester' });
    await store.log(tx, { who: who.by, action: 'discount.cancel', subject: `discount request ${id}`, reason: who.reason });
  });
  return rowOf(store, id);
}

/** Grants that ran out unapplied are ended and their quota given back to the period it was drawn from. */
export async function expireGrants(store: Store, at = store.now()): Promise<number[]> {
  const old = (await store.db.query<{ id: number; request_id: number; quota_member: string; amount: number; granted_at: string }>(`select id, request_id, quota_member, amount::float8 as amount, granted_at from discount_grant where state = 'active' and expires_at <= $1 order by id`, [at])).rows;
  const done: number[] = [];
  for (const g of old) {
    await releaseQuota(store, g.quota_member, g.amount, { ref: `grant ${g.id} expired`, who: 'system', at: g.granted_at });
    await store.db.transaction(async (tx) => {
      await tx.query(`update discount_grant set state='expired', ended_at=$2, ended_why='not used before it expired' where id=$1 and state='active'`, [g.id, store.now()]);
      await ev(tx, store, g.request_id, 'expired', 'system', { note: `grant ${g.id}: ${rs(g.amount)} given back to the quota`, rule: 'a grant lasts its days, unapplied' });
    });
    done.push(g.id);
  }
  return done;
}

/** The master ends a grant that has not been applied (a mistake, a quote that fell through): the quota is given back. */
export async function voidGrant(store: Store, id: number, who: Who): Promise<GrantRow> {
  const g = (await store.db.query<GrantRow>(`${GRANT} where g.id = $1`, [id])).rows[0];
  if (!g) throw new Error(`no grant ${id}`);
  if (g.state !== 'active') throw new Error(`grant ${id} is ${g.state}: only an unused grant is ended`);
  if (!who.reason?.trim()) throw new Error('say why it is ended');
  await releaseQuota(store, g.quota_member, g.amount, { ref: `grant ${id} ended`, who: who.by, at: g.granted_at });
  await store.db.transaction(async (tx) => {
    await tx.query(`update discount_grant set state='void', ended_at=$2, ended_why=$3 where id=$1 and state='active'`, [id, store.now(), who.reason]);
    await ev(tx, store, g.request_id, 'void', who.by, { note: who.reason ?? null, rule: 'ended by the master' });
    await store.log(tx, { who: who.by, action: 'discount.void', subject: `discount grant ${id}`, before: { state: 'active', amount: g.amount }, after: { state: 'void' }, reason: who.reason });
  });
  return (await store.db.query<GrantRow>(`${GRANT} where g.id = $1`, [id])).rows[0];
}

/** Whether a grant still holds against the quote as it is now (step 5 asks this when a quote changes). */
export async function checkGrant(store: Store, id: number, quoteValue: number, at = store.now()) {
  const g = (await store.db.query<GrantRow>(`${GRANT} where g.id = $1`, [id])).rows[0];
  if (!g) throw new Error(`no grant ${id}`);
  const { flow } = await flowOf(store), h = grantHolds(g.quote_value, quoteValue, flow.tolerance_pct);
  const expired = g.state === 'expired' || (g.state === 'active' && g.expires_at <= at);
  return { grant: g.id, state: g.state, expired, holds: g.state !== 'void' && !expired && h.holds, moved_pct: h.moved_pct, tolerance_pct: flow.tolerance_pct, check_again: !h.holds && g.state === 'active' };
}

export interface RequestFilter { state?: RequestState[]; approver?: string; /** requesters in this set, or whose request is with someone in it */ among?: Set<string>; quote?: string; limit?: number }
export async function requestsList(store: Store, f: RequestFilter = {}): Promise<RequestRow[]> {
  const w: string[] = [], p: unknown[] = [];
  if (f.state?.length) { p.push(f.state); w.push(`r.state = any($${p.length})`); }
  if (f.approver) { p.push(f.approver); w.push(`r.approver = $${p.length}`); }
  if (f.quote) { p.push(f.quote); w.push(`r.quote = $${p.length}`); }
  if (f.among) { p.push([...f.among]); w.push(`(r.requester = any($${p.length}) or r.approver = any($${p.length}))`); }
  p.push(Math.min(500, Math.max(1, f.limit ?? 200)));
  return (await store.db.query<RequestRow>(`${REQ} ${w.length ? `where ${w.join(' and ')}` : ''} order by (r.state = 'pending') desc, r.id desc limit $${p.length}`, p)).rows;
}
export async function grantsFor(store: Store, f: { quote?: string; request?: number; state?: GrantRow['state'][]; member?: string; limit?: number } = {}): Promise<GrantRow[]> {
  const w: string[] = [], p: unknown[] = [];
  if (f.quote) { p.push(f.quote); w.push(`g.quote = $${p.length}`); }
  if (f.request != null) { p.push(f.request); w.push(`g.request_id = $${p.length}`); }
  if (f.member) { p.push(f.member); w.push(`g.member_id = $${p.length}`); }
  if (f.state?.length) { p.push(f.state); w.push(`g.state = any($${p.length})`); }
  p.push(Math.min(500, Math.max(1, f.limit ?? 200)));
  return (await store.db.query<GrantRow>(`${GRANT} ${w.length ? `where ${w.join(' and ')}` : ''} order by g.id desc limit $${p.length}`, p)).rows;
}
export async function eventsOf(store: Store, requestId: number): Promise<EventRow[]> {
  return (await store.db.query<EventRow>(`select id, request_id, kind, actor, at, note, rule, data from discount_event where request_id = $1 order by id`, [requestId])).rows;
}
/** The ledger: every step of every request, newest first. */
export async function ledger(store: Store, f: { among?: Set<string>; kind?: string; limit?: number } = {}): Promise<(EventRow & { quote: string; requester_name: string })[]> {
  const w: string[] = [], p: unknown[] = [];
  if (f.kind) { p.push(f.kind); w.push(`e.kind = $${p.length}`); }
  if (f.among) { p.push([...f.among]); w.push(`(r.requester = any($${p.length}) or r.approver = any($${p.length}))`); }
  p.push(Math.min(500, Math.max(1, f.limit ?? 200)));
  return (await store.db.query<EventRow & { quote: string; requester_name: string }>(`select e.id, e.request_id, e.kind, e.actor, e.at, e.note, e.rule, e.data, r.quote, m.name as requester_name
    from discount_event e join discount_request r on r.id = e.request_id join org_member m on m.id = r.requester ${w.length ? `where ${w.join(' and ')}` : ''} order by e.id desc limit $${p.length}`, p)).rows;
}

/** What a champ (or a manager) may give on a quote, for Homebook and SpaceCraft to show (step 5). The standard discount
 *  is the schedule's; the most they may give alone is held to the floor, their level, their own cap and their quota left.
 *  Never a cost: the room before the floor is named only as "floor" when it is what binds. */
export async function entitlementFor(store: Store, memberId: string, lines: SimLineIn[], o: { quote?: string } = {}) {
  const m = await orgMember(store, memberId);
  if (!m || m.state !== 'active') throw new Error(`no active member ${memberId}`);
  const { ladder, version } = await ladderOf(store);
  const quote = await simulate(store, lines, { version });
  const unchecked = quote.unpriced.length > 0 || quote.lines.some((l) => l.uncosted);
  const lim = await limitOnQuote(store, m, quote, ladder, !!(await quotaRule(store)));
  const shown = shownLimit(lim, false);
  const held = o.quote ? await grantsFor(store, { quote: o.quote, state: ['active'] }) : [];
  return {
    member: m.id, name: m.name, level: m.level, version, value: quote.value,
    standard: { pct: quote.overall, rs: quote.off },
    may_give_alone: { rs: unchecked ? 0 : shown.rs, binding: shown.binding, unchecked: unchecked || shown.unchecked },
    quota_left: lim.quota_left,
    unpriced: quote.unpriced,
    grants: held.map((g) => ({ id: g.id, amount: g.amount, pct: g.pct, expires_at: g.expires_at, quote_value: g.quote_value })),
  };
}

/** A grant is used on the quote it was made for: it must be active, not past its expiry, on the same quote id and still hold
 *  against the quote's value (the tolerance). It then becomes applied, once, and keeps the reference of what used it. */
export async function applyGrant(store: Store, id: number, o: { quote: string; value: number; ref: string }, who: Who): Promise<{ grant: GrantRow; applied: boolean; why?: string }> {
  const g = (await store.db.query<GrantRow>(`${GRANT} where g.id = $1`, [id])).rows[0];
  if (!g) throw new Error(`no grant ${id}`);
  if (g.quote !== o.quote) throw new Error(`grant ${id} is for quote ${g.quote}, not ${o.quote}`);
  if (g.state === 'applied' && g.applied_ref === o.ref) return { grant: g, applied: true };
  if (g.state !== 'active') return { grant: g, applied: false, why: `the grant is ${g.state}` };
  const c = await checkGrant(store, id, Number(o.value));
  if (!c.holds) return { grant: g, applied: false, why: c.expired ? 'the grant has expired' : `the quote has moved ${c.moved_pct}% since it was granted (up to ${c.tolerance_pct}% holds): ask again` };
  const done = await store.db.transaction(async (tx) => {
    const r = await tx.query(`update discount_grant set state='applied', applied_ref=$2 where id=$1 and state='active' returning id`, [id, o.ref]);
    if (!r.rows.length) return false;
    await ev(tx, store, g.request_id, 'applied', who.by, { note: `grant ${id}: ${rs(g.amount)} used on ${o.quote} (${o.ref})`, rule: 'a grant is used once, on its own quote' });
    await store.log(tx, { who: who.by, action: 'discount.apply', subject: `discount grant ${id}`, before: { state: 'active' }, after: { state: 'applied', ref: o.ref }, reason: who.reason });
    return true;
  });
  const now = (await store.db.query<GrantRow>(`${GRANT} where g.id = $1`, [id])).rows[0];
  return done ? { grant: now, applied: true } : { grant: now, applied: false, why: `the grant is ${now.state}` };
}

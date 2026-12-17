// The approval policy (PD, 6 Nov 2026, "build 5": rules for low-risk changes to go live without a second person, every
// rule starting off). Each rule names a kind of change and how small it must be; someone who holds "Set the approval
// policy" switches it on. When work is checked (an item, a change set, a shade card, a master request, a SAP mapping),
// the policy looks at it: if a rule that is on covers it, the policy approves it (and publishes it, where that is the
// next step) under its own name, saying which rule and who switched it on. Anything a rule does not cover waits for a
// person, as before. Every rule change and everything the policy does is in Activity and undone like any change.
//   What is never the policy's: a new item a person makes (only an agent's, graded low risk by the Checker, if that rule
// is on), a retire, New's publish, anything whose check fails (even "no worse"), and roles or people.
import { configure } from '@v2/engine';
import { catalogue } from './check.ts';
import { approveErp, type ErpMapping } from './erp.ts';
import { approveProposal, liveOf, needsCheckin, proposal, publishProposal } from './items.ts';
import { decideMaster, masterRequest } from './access.ts';
import { approveSet, changeSet, publishSet } from './sets.ts';
import type { Store, Who } from './store.ts';

export interface RuleDef { label: string; what: string; params?: Record<string, { label: string; value: number; unit: string }> }
/** The rules there are. Each starts off; its numbers start at these values. */
export const APPROVAL_RULES: Record<string, RuleDef> = {
  'item.same-price': { label: 'An item edit that moves no price', what: "a change to a live item that passes its check and leaves its price at its own setting as it was: a name, a finish offered, a default shade in the same finish" },
  'item.price-within': { label: 'An item edit within a price band', what: 'a change to a live item that passes its check and moves its price at its own setting by no more than the band', params: { max_pct: { label: 'Band', value: 5, unit: '%' } } },
  'set.bulk-within': { label: 'A change over many items within a price band', what: 'a bulk change set every item of which passes its check, none left out, and no price moving by more than the band', params: { max_pct: { label: 'Band', value: 5, unit: '%' } } },
  'shades.new': { label: "New shades from a vendor's card", what: "a shade card's set every shade of which can be added (a live finish, a code free)" },
  'master.look': { label: "A shade's look", what: "a request that changes only a shade's colour, surface, roughness, metalness or texture: no price moves" },
  'agent.low-risk': { label: "An agent's new item graded low risk", what: "a new item the Engineer or the Librarian drafts, passing its check, that the Checker grades low risk: no warning, nothing assumed, priced within 30% of its family" },
  'erp.complete': { label: 'A SAP mapping complete with nothing assumed', what: 'every SAP field filled, none of them marked assumed' },
};
export interface ApprovalRule extends RuleDef { key: string; on: boolean; values: Record<string, number>; changed_by: string | null; changed_at: string | null }
export type PolicyTarget = { kind: 'proposal' | 'set' | 'request' | 'erp'; id: number };
export interface Verdict { rule: string | null; why: string }

export async function approvalRules(store: Store): Promise<ApprovalRule[]> {
  const rows = new Map((await store.db.query<{ key: string; enabled: boolean; params: Record<string, number>; changed_by: string | null; changed_at: string | null }>(`select * from approval_rule`)).rows.map((r) => [r.key, r]));
  return Object.entries(APPROVAL_RULES).map(([key, d]) => {
    const r = rows.get(key);
    return { key, ...d, on: r?.enabled ?? false, values: { ...Object.fromEntries(Object.entries(d.params ?? {}).map(([k, p]) => [k, p.value])), ...(r?.params ?? {}) }, changed_by: r?.changed_by ?? null, changed_at: r?.changed_at ?? null };
  });
}

/** A rule switched on or off, or its numbers changed: logged with what it was, so it is undone like any change. */
export async function setApprovalRule(store: Store, key: string, change: { on?: boolean; values?: Record<string, number> }, who: Who) {
  const def = APPROVAL_RULES[key];
  if (!def) throw new Error(`no approval rule ${key}: ${Object.keys(APPROVAL_RULES).join(', ')}`);
  const cur = (await approvalRules(store)).find((r) => r.key === key)!;
  const values = { ...cur.values };
  for (const [k, v] of Object.entries(change.values ?? {})) {
    if (!def.params?.[k]) throw new Error(`${def.label} has no number ${k}`);
    if (!(Number(v) >= 0 && Number(v) <= 100)) throw new Error(`${def.params[k].label} is from 0 to 100`);
    values[k] = Number(v);
  }
  const on = change.on ?? cur.on;
  if (on === cur.on && JSON.stringify(values) === JSON.stringify(cur.values)) throw new Error('nothing changed');
  return store.db.transaction(async (tx) => {
    await tx.query(`insert into approval_rule (key, enabled, params, changed_by, changed_at) values ($1,$2,$3::jsonb,$4,$5) on conflict (key) do update set enabled = excluded.enabled, params = excluded.params, changed_by = excluded.changed_by, changed_at = excluded.changed_at`,
      [key, on, JSON.stringify(values), who.by, store.now()]);
    return store.log(tx, { who: who.by, action: 'policy.rule', subject: `approval rule ${key}`, before: { on: cur.on, values: cur.values }, after: { on, values, label: def.label }, reason: who.reason, undoes: who.undoes });
  });
}

/** The undo of a rule change: the rule as it was. */
export async function undoApprovalRule(store: Store, c: { id: number; subject: string; before: unknown; after: unknown }, who: Who) {
  const key = c.subject.replace(/^approval rule /, '');
  const cur = (await approvalRules(store)).find((r) => r.key === key);
  const after = c.after as { on: boolean; values: Record<string, number> }, before = c.before as { on: boolean; values: Record<string, number> };
  if (!cur || cur.on !== after.on || JSON.stringify(cur.values) !== JSON.stringify(after.values)) throw new Error(`approval rule ${key} has changed since: undo the later change first`);
  await setApprovalRule(store, key, { on: before.on, values: before.values }, { ...who, undoes: c.id });
  return `${APPROVAL_RULES[key].label}: ${before.on ? 'on' : 'off'} again`;
}

const pct = (a: number | null, b: number | null) => (a == null || b == null ? null : a === 0 ? (b === 0 ? 0 : Infinity) : Math.abs((b - a) / a) * 100);
const LOOK = new Set(['hex', 'surface', 'roughness', 'metalness', 'texture']);

/** Which rule that is on covers this piece of work now, and why, or why none does. Writes nothing. */
export async function policyVerdict(store: Store, t: PolicyTarget, rules?: ApprovalRule[]): Promise<Verdict> {
  const on = new Map((rules ?? await approvalRules(store)).filter((r) => r.on).map((r) => [r.key, r]));
  const no = (why: string): Verdict => ({ rule: null, why });
  if (t.kind === 'proposal') {
    const p = await proposal(store, t.id);
    if (p.set_id) return no(`one item of change set #${p.set_id}`);
    if (p.state !== 'checked' || !p.check_result) return no(`it is ${p.state}`);
    if (!p.check_result.ok) return no('its check does not pass');
    if (p.check_result.against !== await store.latestId()) return no('it was checked against an older Latest');
    const live = await liveOf(store, p.sku_id);
    if (!live) {
      // a new item: only an agent's, graded low risk
      if (!p.made_by.startsWith('agent:')) return no("a new item a person makes is always a person's to approve");
      if ((p as { risk?: string | null }).risk !== 'low') return no(`the Checker grades it ${(p as { risk?: string | null }).risk ?? 'ungraded'}`);
      if (!p.checked_in_at && await needsCheckin(store, p)) return no("a new module waits for the core design team's check-in");
      return on.has('agent.low-risk') ? { rule: 'agent.low-risk', why: 'an agent\'s new item, graded low risk' } : no(`${APPROVAL_RULES['agent.low-risk'].label}: off`);
    }
    const cat = await catalogue(store), v = await store.version(p.check_result.against);
    const before = (await configure(live, {}, cat.ctx(v)).catch(() => null))?.boq.price ?? null;
    const after = p.check_result.prices[0]?.price ?? null;
    const moved = pct(before, after);
    if (moved == null) return no('its price at its own setting is unknown');
    if (moved === 0 && on.has('item.same-price')) return { rule: 'item.same-price', why: 'its price does not move' };
    const band = on.get('item.price-within');
    if (band && moved <= band.values.max_pct) return { rule: 'item.price-within', why: `its price moves ${moved.toFixed(1)}%, within ${band.values.max_pct}%` };
    return no(moved === 0 ? `${APPROVAL_RULES['item.same-price'].label}: off` : `its price moves ${moved.toFixed(1)}%${band ? `, more than ${band.values.max_pct}%` : `; ${APPROVAL_RULES['item.price-within'].label}: off`}`);
  }
  if (t.kind === 'set') {
    const s = await changeSet(store, t.id);
    if (s.state !== 'checked' || !s.check_result) return no(`it is ${s.state}`);
    if (s.kind === 'retire') return no("a retire is always a person's to approve");
    if (s.kind === 'masters') return no("masters from an import are always a person's to approve");
    if (s.check_result.fail.length) return no(`${s.check_result.fail.length} of it fail ${s.kind === 'shades' ? 'the check' : 'their check'}`);
    if (s.kind === 'shades') return on.has('shades.new') ? { rule: 'shades.new', why: `${s.check_result.pass} new shades, every one can be added` } : no(`${APPROVAL_RULES['shades.new'].label}: off`);
    if (s.check_result.against !== await store.latestId()) return no('it was checked against an older Latest');
    const band = on.get('set.bulk-within');
    if (!band) return no(`${APPROVAL_RULES['set.bulk-within'].label}: off`);
    const most = Math.max(0, ...s.spec.plan.map((i) => pct(i.price_before, i.price_after) ?? Infinity));
    return most <= band.values.max_pct ? { rule: 'set.bulk-within', why: `every item passes; no price moves more than ${most.toFixed(1)}%` } : no(`a price moves ${Number.isFinite(most) ? `${most.toFixed(1)}%` : 'from none'}, more than ${band.values.max_pct}%`);
  }
  if (t.kind === 'request') {
    const r = await masterRequest(store, t.id);
    if (r.state !== 'open') return no(`it is ${r.state}`);
    const keys = Object.keys(r.change.data ?? {});
    if (r.kind !== 'shade' || r.change.is_new || r.change.state || !keys.length || keys.some((k) => !LOOK.has(k))) return no("only a shade's look is the policy's");
    return on.has('master.look') ? { rule: 'master.look', why: `only its look: ${keys.join(', ')}` } : no(`${APPROVAL_RULES['master.look'].label}: off`);
  }
  const m = (await store.db.query<ErpMapping>(`select * from erp_mapping where id = $1`, [t.id])).rows[0];
  if (!m || m.state !== 'proposed') return no(`it is ${m?.state ?? 'gone'}`);
  const fs = Object.entries(m.fields);
  if (fs.some(([, f]) => f.value == null || f.value === '')) return no(`${fs.filter(([, f]) => f.value == null || f.value === '').length} fields empty`);
  if (fs.some(([, f]) => f.assumed)) return no(`${fs.filter(([, f]) => f.assumed).length} fields assumed`);
  return on.has('erp.complete') ? { rule: 'erp.complete', why: 'every field filled, none assumed' } : no(`${APPROVAL_RULES['erp.complete'].label}: off`);
}

/** The policy acts on this work if a rule that is on covers it: approved (and published, where that is next) under the
 *  policy's name, saying which rule and who switched it on. Nothing happens otherwise. */
export async function applyPolicy(store: Store, t: PolicyTarget): Promise<(Verdict & { done: string | null }) | null> {
  const rules = await approvalRules(store);
  if (!rules.some((r) => r.on)) return null;
  const v = await policyVerdict(store, t, rules);
  if (!v.rule) return { ...v, done: null };
  const r = rules.find((x) => x.key === v.rule)!;
  const who: Who = { by: 'policy', reason: `under the approval policy: ${r.label}${r.values.max_pct != null ? ` (${r.values.max_pct}%)` : ''}, switched on by ${r.changed_by ?? 'someone'}; ${v.why}` };
  if (t.kind === 'proposal') {
    await approveProposal(store, t.id, who);
    const pub = await publishProposal(store, t.id, who);
    return { ...v, done: `${pub.event.code} approved and published` };
  }
  if (t.kind === 'set') {
    await approveSet(store, t.id, who);
    const pub = await publishSet(store, t.id, who);
    return { ...v, done: `change set #${t.id} approved and published (${pub.items})` };
  }
  if (t.kind === 'request') { await decideMaster(store, t.id, 'approve', who); return { ...v, done: `request #${t.id} approved` }; }
  await approveErp(store, t.id, who);
  return { ...v, done: `SAP mapping #${t.id} approved` };
}

/** Everything waiting for a person now, with what the policy says of each: which rule would take it, or why none. */
export async function waitingUnderPolicy(store: Store) {
  const rules = await approvalRules(store);
  const props = (await store.db.query<{ id: number; code: string }>(`select id, code from proposal where state = 'checked' and set_id is null order by id`)).rows;
  const sets = (await store.db.query<{ id: number; title: string }>(`select id, title from change_set where state = 'checked' order by id`)).rows;
  const reqs = (await store.db.query<{ id: number; kind: string; code: string }>(`select id, kind, code from master_request where state = 'open' order by id`)).rows;
  const maps = (await store.db.query<{ id: number; code: string }>(`select id, code from erp_mapping where state = 'proposed' order by id`)).rows;
  const out: { target: PolicyTarget; label: string; rule: string | null; why: string }[] = [];
  for (const x of props) out.push({ target: { kind: 'proposal', id: x.id }, label: `${x.code} (proposal #${x.id})`, ...(await policyVerdict(store, { kind: 'proposal', id: x.id }, rules)) });
  for (const x of sets) out.push({ target: { kind: 'set', id: x.id }, label: `change set #${x.id}: ${x.title}`, ...(await policyVerdict(store, { kind: 'set', id: x.id }, rules)) });
  for (const x of reqs) out.push({ target: { kind: 'request', id: x.id }, label: `${x.kind} ${x.code} (request #${x.id})`, ...(await policyVerdict(store, { kind: 'request', id: x.id }, rules)) });
  for (const x of maps) out.push({ target: { kind: 'erp', id: x.id }, label: `${x.code}'s SAP mapping (#${x.id})`, ...(await policyVerdict(store, { kind: 'erp', id: x.id }, rules)) });
  return out;
}

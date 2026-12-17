// Undo (docs/v2-architecture.md, "People and agents together": every change can be undone from Activity, as a new
// change). An undo writes no row of its own where it can avoid it: it puts the row that was there before back in
// place, and its change points at the one it takes back. What it reaches decides where it lands:
//   - a cost, policy row or rule tier still in New: put back in New;
//   - one that was published: put back in New (made from Latest if none is open), to be checked and published as any
//     version is. A price version is never overwritten;
//   - a price version's publish: a New that puts back every row it changed, checked, waiting for the price owner;
//   - an item's publish: the version before goes live again (checked first), or a new item is withdrawn;
//   - a master: its pointer moved back to the row before;
//   - a role or a person: put back as it was (a person added is switched off: their changes keep their name);
//   - a change set's publish: every item's version before goes live again, and a retired master is put back, as one;
//     its proposal is withdrawn, its approval goes back to checked.
// An undo is refused when what it would put back has changed since: undo the later change first.
import { ENGINE_VERSION } from '@v2/engine';
import { checkVersion } from './check.ts';
import { restoreItem, withdrawItem } from './items.ts';
import { dropAlias } from './families.ts';
import { master, pointMaster, removeMaster, type MasterKind } from './masters.ts';
import { rowsDiff } from './publish.ts';
import { undoSetStep, unpublishSet } from './sets.ts';
import { undoApprovalRule } from './policy.ts';
import { undoMark } from './models3d.ts';
import { notAgent } from './agents.ts';
import { undoAccess } from './access.ts';
import { undoOrg } from './org.ts';
import { setCancelStage, setProjectStage, type Stage } from './projects.ts';
import type { Change, Layer, Store, Who } from './store.ts';

export interface UndoResult { undone: number; action: string; note: string; version?: string; check?: { ok: boolean; changed: number } }

const UNDOABLE = new Set([
  'cost.set', 'cost.remove', 'cost.bulk', 'policy.bulk', 'policy.set', 'policy.remove', 'rule.set', 'offer.set', 'version.cities', 'version.new', 'version.drop', 'version.publish',
  'item.publish', 'item.withdraw', 'item.propose', 'item.approve', 'item.refuse',
  'master.add', 'master.set', 'master.close', 'master.open', 'master.discontinue', 'master.remove',
  'role.add', 'role.set', 'role.remove', 'person.add', 'person.set', 'org.add', 'org.set',
  'set.propose', 'set.approve', 'set.publish', 'policy.rule', 'cancel.set', 'project.stage', 'model.mark',
]);
type Row = { row?: number | null; value?: unknown; layer?: Layer; key?: string; version_id?: string | null; proposal?: number; state?: string } | null;

/** Why a change can't be undone, or null when it can (the cheap part: whether it applies now is found when it runs). */
export function whyNot(c: Change): string | null {
  if (c.undone_by) return `undone by #${c.undone_by}`;
  if (c.action === 'master.request') return 'a request: withdrawn or refused on Approvals';
  if (c.action === 'master.approve') return `undo the change it made${(c.after as { change?: number } | null)?.change ? ` (#${(c.after as { change: number }).change})` : ''}`;
  if (c.action === 'person.passcode') return 'a passcode: set again, or cleared on Admin';
  if (!UNDOABLE.has(c.action)) return c.action === 'version.create' || /import/.test(c.action) || /^\d+ /.test(c.subject) ? 'an import: not undone one change at a time' : 'nothing to undo';
  if (c.action === 'item.publish' && !(c.after as Row)?.version_id) return 'an import: not undone one change at a time';
  if (c.action === 'version.publish' && !(c.before as { latest?: string | null } | null)?.latest) return 'the first version: nothing before it';
  return null;
}

/** Where a price-version change is undone: in its own version while that is New, else in New (made from Latest). */
async function target(store: Store, c: Change, who: Who): Promise<string> {
  const v = c.version_id;
  if (v) {
    const rec = await store.record(v).catch(() => null);
    if (!rec) throw new Error(`${v} was dropped: undo its drop first`);
    if (rec.state === 'new') return v;
  }
  const open = await store.newId();
  if (open) return open;
  const id = await store.nextNewId();
  await store.newFromLatest(id, { by: who.by, reason: `to undo change #${c.id} (${c.action} ${c.subject})` });
  return id;
}

async function costHeld(store: Store, version: string, key: string, city: string) {
  return (await store.db.query<{ id: number }>(`select c.id from cost_rate c join version_cost v on v.rate_id = c.id where v.version_id = $1 and c.key = $2 and c.city = $3`, [version, key, city])).rows[0]?.id ?? null;
}
async function policyHeld(store: Store, version: string, layer: string, key: string) {
  return (await store.db.query<{ id: number; value: unknown }>(`select p.id, p.value from policy_row p join version_policy v on v.row_id = p.id where v.version_id = $1 and p.layer = $2 and p.key = $3`, [version, layer, key])).rows[0] ?? null;
}
const changedSince = (what: string) => new Error(`${what} has changed since: undo the later change first`);

export async function undo(store: Store, id: number, who: Who): Promise<UndoResult> {
  notAgent(who, 'undo a change');
  const c = await store.change(id);
  const why = whyNot(c);
  if (why) throw new Error(`change #${id} can't be undone: ${why}`);
  const by: Who = { by: who.by, reason: who.reason ?? `undo of #${id}`, undoes: id };
  const before = c.before as Row, after = c.after as Row;

  switch (c.action) {
    case 'cost.set': case 'cost.remove': {
      const ref = (await store.db.query<{ key: string; city: string }>(`select key, city from cost_rate where id = $1`, [after?.row ?? before?.row])).rows[0];
      if (!ref) throw new Error(`change #${id} names no row`);
      const t = await target(store, c, who);
      if ((await costHeld(store, t, ref.key, ref.city)) !== (after?.row ?? null)) throw changedSince(`${ref.key} in ${t}`);
      await store.pointCost(t, ref.key, ref.city, before?.row ?? null, by);
      return { undone: id, action: c.action, version: t, note: `${ref.key}${ref.city === '*' ? '' : ` in ${ref.city}`} is back to ${before?.value ?? 'none'} in ${t}` };
    }
    case 'cost.bulk': {
      // many costs set as one: each put back to the row it replaced, or taken out of the version
      const rows = ((after as { rows?: { key: string; city: string; row: number; before: number | null; pointed?: boolean }[] } | null)?.rows ?? []);
      if (rows.some((r) => r.pointed)) throw new Error(`change #${id} is itself an undo: undo the change it undid again instead`);
      const t = await target(store, c, who);
      for (const r of rows) if ((await costHeld(store, t, r.key, r.city)) !== r.row) throw changedSince(`${r.key} in ${t}`);
      await store.pointCosts(t, rows.map((r) => ({ key: r.key, city: r.city, row: r.before })), { ...by, subject: `${rows.length} costs put back` });
      return { undone: id, action: c.action, version: t, note: `${rows.length} costs put back in ${t}` };
    }
    case 'policy.bulk': {
      // many policy rows of a layer set as one (Nucleus's pricing, N9): each put back to the row it replaced, or out of New
      const a = after as { layer: Layer; rows: { key: string; row: number | null; before: number | null; pointed?: boolean }[] } | null;
      const rows = a?.rows ?? [];
      if (rows.some((r) => r.pointed)) throw new Error(`change #${id} is itself an undo: undo the change it undid again instead`);
      const t = await target(store, c, who);
      const held = new Map((await store.db.query<{ id: number; key: string }>(`select p.id, p.key from policy_row p join version_policy v on v.row_id = p.id where v.version_id = $1 and p.layer = $2`, [t, a!.layer])).rows.map((r) => [r.key, r.id]));
      for (const r of rows) if ((held.get(r.key) ?? null) !== r.row) throw changedSince(`${a!.layer} ${r.key} in ${t}`);
      await store.pointPolicies(t, a!.layer, rows.map((r) => ({ key: r.key, row: r.before })), { ...by, subject: `${rows.length} ${a!.layer} rows put back` });
      return { undone: id, action: c.action, version: t, note: `${rows.length} ${a!.layer} rows put back in ${t}` };
    }
    case 'policy.set': case 'policy.remove': case 'rule.set': case 'offer.set': {
      const [layer, ...rest] = c.subject.split(' ');
      const key = after?.key ?? rest.join(' ');
      const t = await target(store, c, who);
      const held = await policyHeld(store, t, layer, key);
      if (after && 'row' in after) {
        // logged with its rows: put the row back
        if ((held?.id ?? null) !== (after.row ?? null)) throw changedSince(`${layer} ${key} in ${t}`);
        await store.pointPolicy(t, layer as Layer, key, before?.row ?? null, by);
      } else {
        // logged before phase 4, by value
        if (JSON.stringify(held?.value ?? null) !== JSON.stringify(c.after)) throw changedSince(`${layer} ${key} in ${t}`);
        if (c.before == null) await store.pointPolicy(t, layer as Layer, key, null, by);
        else await store.setPolicy(t, layer as Layer, key, c.before, { ...by, source: `undo of #${id}` });
      }
      return { undone: id, action: c.action, version: t, note: `${layer} ${key} is back as it was, in ${t}` };
    }
    case 'version.cities': {
      const t = await target(store, c, who);
      await store.setCities(t, c.before as string[], by);
      return { undone: id, action: c.action, version: t, note: `${t} prices in ${(c.before as string[]).join(', ')} again` };
    }
    case 'version.new': {
      const rec = await store.record(c.version_id!).catch(() => null);
      if (!rec) throw new Error(`${c.version_id} is already dropped`);
      if (rec.state !== 'new') throw new Error(`${c.version_id} was published: undo its publish instead`);
      await store.dropNew(rec.id, by);
      return { undone: id, action: c.action, note: `${rec.id} dropped` };
    }
    case 'version.drop': {
      const b = c.before as { parent: string | null; cities: string[]; reason: string; made_by: string; rates: number[]; policy: number[] } | null;
      if (!b?.rates) throw new Error(`change #${id} was logged before drops kept their rows`);
      const open = await store.newId();
      if (open) throw new Error(`${open} is New: publish or drop it first`);
      await store.db.transaction(async (tx) => {
        await tx.query(`insert into price_version (id, state, parent, cities, engine, reason, made_by, made_at) values ($1,'new',$2,$3::jsonb,$4,$5,$6,$7)`,
          [c.subject, b.parent, JSON.stringify(b.cities), ENGINE_VERSION, b.reason, b.made_by, store.now()]);
        for (const r of b.rates) await tx.query(`insert into version_cost values ($1, $2)`, [c.subject, r]);
        for (const r of b.policy) await tx.query(`insert into version_policy values ($1, $2)`, [c.subject, r]);
        await store.log(tx, { who: who.by, action: 'version.new', version: c.subject, subject: c.subject, before: { from: b.parent }, reason: by.reason, undoes: id });
      });
      return { undone: id, action: c.action, version: c.subject, note: `${c.subject} is New again, with the rows it had` };
    }
    case 'version.publish': {
      const open = await store.newId();
      if (open) throw new Error(`${open} is New: publish or drop it first, then undo this publish`);
      const rec = await store.record(c.version_id!);
      if (!rec.parent) throw new Error(`${rec.id} is the first version: nothing before it`);
      // what the publish changed: logged since phase 4; before that, worked out against its parent (the rows items
      // brought with them after it went live are not part of it)
      let diff = (c.after as { rows?: Awaited<ReturnType<typeof rowsDiff>> | null } | null)?.rows ?? null;
      if (!diff) {
        const d = await rowsDiff(store, rec.parent, rec.id);
        diff = { ...d, rates: d.rates.filter((r) => !(r.before == null && r.key.startsWith('item.'))) };
      }
      const t = await store.nextNewId();
      await store.newFromLatest(t, { by: who.by, reason: `undo of ${rec.id} (#${id}): its rows back as ${rec.parent} had them`, undoes: id });
      const skipped: string[] = [];
      let put = 0;
      for (const r of diff.rates) {
        if ((await costHeld(store, t, r.key, r.city)) !== r.after) { skipped.push(r.key); continue; }
        await store.pointCost(t, r.key, r.city, r.before, by); put++;
      }
      for (const p of diff.policy) {
        if (((await policyHeld(store, t, p.layer, p.key))?.id ?? null) !== p.after) { skipped.push(`${p.layer} ${p.key}`); continue; }
        await store.pointPolicy(t, p.layer as Layer, p.key, p.before, by); put++;
      }
      const res = await checkVersion(store, t);
      return {
        undone: id, action: c.action, version: t, check: { ok: res.ok, changed: res.summary.changed },
        note: `New ${t} puts ${put} rows back as ${rec.parent} had them${skipped.length ? `, ${skipped.length} changed since and left (${skipped.slice(0, 4).join(', ')})` : ''}; its check ${res.ok ? 'passes' : 'fails'}. Publish it on Versions.`,
      };
    }
    case 'item.publish': case 'item.withdraw': {
      const vid = (after?.version_id ?? before?.version_id)!;
      const sku = (await store.db.query<{ sku_id: string }>(`select sku_id from item where version_id = $1`, [vid])).rows[0]?.sku_id;
      if (!sku) throw new Error(`no item version ${vid}`);
      const live = (await store.db.query<{ version_id: string }>(`select version_id from publication where sku_id = $1`, [sku])).rows[0]?.version_id ?? null;
      if (live !== (after?.version_id ?? null)) throw changedSince(c.subject);
      if (before?.version_id) { await restoreItem(store, sku, before.version_id, by); await dropAlias(store, c.subject); }
      else await withdrawItem(store, sku, by);
      return { undone: id, action: c.action, note: before?.version_id ? `${c.subject}: the version before is live again` : `${c.subject} withdrawn: consumers no longer offer it` };
    }
    case 'item.propose': case 'item.approve': case 'item.refuse': {
      const pid = after!.proposal!;
      const p = (await store.db.query<{ state: string; check_result: unknown }>(`select state, check_result from proposal where id = $1`, [pid])).rows[0];
      const [from, to, action] = c.action === 'item.propose' ? [['draft', 'checked', 'approved'], 'refused', 'item.refuse']
        : c.action === 'item.approve' ? [['approved'], 'checked', 'item.unapprove'] : [['refused'], p?.check_result ? 'checked' : 'draft', 'item.reopen'];
      if (!p || !(from as string[]).includes(p.state)) throw new Error(`proposal ${pid} is ${p?.state ?? 'gone'}${p?.state === 'published' ? ': undo its publish instead' : ''}`);
      await store.db.transaction(async (tx) => {
        await tx.query(`update proposal set state = $2, refused_why = $3, approved_by = case when $2 = 'checked' then null else approved_by end where id = $1`,
          [pid, to, to === 'refused' ? `withdrawn (undo of #${id})` : null]);
        await store.log(tx, { who: who.by, action: action as string, subject: c.subject, before: { state: p.state }, after: { proposal: pid, state: to }, reason: by.reason, undoes: id });
      });
      return { undone: id, action: c.action, note: `proposal ${pid} is ${to}` };
    }
    case 'role.add': case 'role.set': case 'role.remove': case 'person.add': case 'person.set':
      return { undone: id, action: c.action, note: await undoAccess(store, c, by) };
    case 'org.add': case 'org.set':
      return { undone: id, action: c.action, note: await undoOrg(store, c, by) };
    case 'set.publish':
      return { undone: id, action: c.action, note: await unpublishSet(store, id, { ...by, undoes: id }) };
    case 'policy.rule':
      return { undone: id, action: c.action, note: await undoApprovalRule(store, c, by) };
    case 'model.mark':
      return { undone: id, action: c.action, note: await undoMark(store, c, by) };
    case 'cancel.set': {
      // the model's stage back as it was, if it is still as this change left it
      const b = c.before as { stage: string; cancelled: number; paid: number; refunded: number; cost_spent: number; basis: string; source: string }, a = c.after as typeof b;
      const now = (await store.db.query<typeof b>(`select stage, cancelled, paid, refunded, cost_spent from cancel_stage where stage = $1`, [b.stage])).rows[0];
      if (!now || (['cancelled', 'paid', 'refunded', 'cost_spent'] as const).some((k) => Number(now[k]) !== Number(a[k]))) throw changedSince(`the model's ${b.stage}`);
      await setCancelStage(store, b.stage, { cancelled: b.cancelled, paid: b.paid, refunded: b.refunded, cost_spent: b.cost_spent, basis: b.basis }, { ...by, source: b.source });
      return { undone: id, action: c.action, note: `the cancellation model's ${b.stage} is back as it was` };
    }
    case 'project.stage': {
      const b = c.before as { stage: Stage; cancelled: boolean }, pid = c.subject.replace(/^project /, '');
      await setProjectStage(store, pid, b.stage, b.cancelled, by);
      return { undone: id, action: c.action, note: `${pid} is back at ${b.stage}${b.cancelled ? ', cancelled' : ''}` };
    }
    case 'set.propose': case 'set.approve':
      return { undone: id, action: c.action, note: await undoSetStep(store, id, { ...by, undoes: id }) };
    case 'master.add': case 'master.set': case 'master.close': case 'master.open': case 'master.discontinue': case 'master.remove': {
      const [kind, code] = c.subject.split(' ') as [MasterKind, string];
      const cur = await master(store, kind, code);
      if (c.action === 'master.remove') {
        if (cur) throw changedSince(c.subject);
        await pointMaster(store, kind, code, before!.row!, by);
        return { undone: id, action: c.action, note: `${c.subject} is back` };
      }
      if ((cur?.id ?? null) !== (after?.row ?? null)) throw changedSince(c.subject);
      if (before?.row) await pointMaster(store, kind, code, before.row, by);
      // a master that was added: it goes, unless a live item uses it by now
      else await removeMaster(store, kind, code, by);
      return { undone: id, action: c.action, note: `${c.subject} is back as it was` };
    }
  }
  throw new Error(`change #${id}: nothing to undo`);
}

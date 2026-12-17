// Item publish (docs/v2-architecture.md, "Item publish"): a draft item version and its proposal, made by a person or
// an agent; its item check against Latest; a person's approval (the approval policy that lets agents finish alone is
// phase 5); then, in one transaction, its publication, its own cost rows joining Latest (keys Latest holds none of),
// Latest's new snapshot and the outbox event every consumer catches up from. Nothing else in Latest changes.
import crypto from 'node:crypto';
import { diffSnapshots, type RateRow, type Snapshot, type Vocab } from '@v2/engine';
import { getGenerator, type ParamValue, type VersionFull } from '@v2/geometry';
import { catalogue, ownOf } from './check.ts';
import { configure } from '@v2/engine';
import { againstLive, checkItem, goesLive, type ItemCheckResult } from './itemCheck.ts';
import { makeSnapshot, putSnapshot, rememberSnapshot, snapshotOf } from './publish.ts';
import { notAgent } from './agents.ts';
import { canonical, sha256, type Store, type StoredItem, type Who } from './store.ts';
import { applyAccessories, resolveEdit, type AccessoriesEdit, type ResolvedEdit } from './accessories.ts';

export interface Proposal {
  id: number; kind: 'item'; sku_id: string; version_id: string; code: string; from_code: string | null;
  state: 'draft' | 'checked' | 'approved' | 'published' | 'refused';
  made_by: string; made_at: string; reason: string | null;
  check_result: ItemCheckResult | null; checked_at: string | null; approved_by: string | null; approved_at: string | null; published_at: string | null; refused_why: string | null;
  /** the change set it is one item of: decided with the set, never on its own */
  set_id?: number | null;
  /** a new module's check-in by the core design team, or who sent it back (its why is refused_why) */
  checked_in_by?: string | null; checked_in_at?: string | null; sent_back_by?: string | null;
}
/** A proposal of a change set is approved, refused and published with its set. */
const notInSet = (p: Proposal, what: string) => { if (p.set_id) throw new Error(`proposal ${p.id} is one item of change set #${p.set_id}: ${what} the set on Approvals`); };

export async function proposal(store: Store, id: number): Promise<Proposal> {
  const r = await store.db.query<Proposal>(`select * from proposal where id = $1`, [id]);
  if (!r.rows[0]) throw new Error(`no proposal ${id}`);
  return r.rows[0];
}
/** Proposals, newest first: all, those in a state, or as asked (7 Nov 2026: 30,000 of them after the store's import, 37 MB
 *  with their check results; most readers want the open ones, or one SKU's, or none of the results). */
export async function proposals(store: Store, o: Proposal['state'] | {
  state?: Proposal['state']; states?: Proposal['state'][];
  /** waiting on a person: drafted, checked or approved, and not one item of a change set */
  open?: boolean; sku?: string; run?: number;
  /** without their check results */
  lean?: boolean; limit?: number;
} = {}): Promise<Proposal[]> {
  const f = typeof o === 'string' ? { state: o } : o, where: string[] = [], args: unknown[] = [];
  const arg = (x: unknown) => { args.push(x); return `$${args.length}`; };
  if (f.state) where.push(`state = ${arg(f.state)}`);
  if (f.states) where.push(`state = any(${arg(f.states)})`);
  if (f.open) where.push(`state in ('draft', 'checked', 'approved') and set_id is null`);
  if (f.sku) where.push(`sku_id = ${arg(f.sku)}`);
  if (f.run != null) where.push(`run_id = ${arg(f.run)}`);
  const cols = f.lean ? `id, kind, sku_id, version_id, code, from_code, state, made_by, made_at, reason, null as check_result, checked_at, approved_by, approved_at, published_at, refused_why, set_id, checked_in_by, checked_in_at, sent_back_by` : '*';
  return (await store.db.query<Proposal>(`select ${cols} from proposal ${where.length ? `where ${where.join(' and ')}` : ''} order by id desc ${f.limit ? `limit ${Math.max(1, Math.floor(f.limit))}` : ''}`, args)).rows;
}

/** The version of a SKU live now, if any. */
export async function liveOf(store: Store, sku_id: string): Promise<StoredItem | null> {
  const pub = (await store.db.query<{ version_id: string }>(`select version_id from publication where sku_id = $1`, [sku_id])).rows[0];
  return pub ? (await store.items()).get(`${sku_id}|${pub.version_id}`) ?? null : null;
}

async function itemOf(store: Store, p: Proposal): Promise<StoredItem> {
  const it = (await store.items()).get(`${p.sku_id}|${p.version_id}`);
  if (!it) throw new Error(`no item ${p.code} version ${p.version_id}`);
  return it;
}

/** A new item version as a draft, waiting for its check and a person. */
export async function proposeItem(store: Store, it: { sku_id: string; version_id: string; code: string; name: string; category_code: string; version: VersionFull }, who: Who & { reason?: string; from?: string }) {
  if ((await store.items()).has(`${it.sku_id}|${it.version_id}`)) throw new Error(`${it.code} version ${it.version_id} is already in the store`);
  return store.db.transaction(async (tx) => {
    await tx.query(`insert into item (sku_id, version_id, code, name, category_code, data, hash, source, at) values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9)`,
      [it.sku_id, it.version_id, it.code, it.name, it.category_code, JSON.stringify(it.version), sha256(it.version), who.by, store.now()]);
    const r = await tx.query<{ id: number }>(`insert into proposal (kind, sku_id, version_id, code, state, made_by, made_at, reason, from_code) values ('item',$1,$2,$3,'draft',$4,$5,$6,$7) returning id`,
      [it.sku_id, it.version_id, it.code, who.by, store.now(), who.reason ?? null, who.from ?? null]);
    await store.log(tx, { who: who.by, action: 'item.propose', subject: it.code, after: { proposal: r.rows[0].id, version_id: it.version_id }, reason: who.reason, evidence: who.evidence });
    return r.rows[0].id;
  });
}

/** The item check, written on the proposal. */
export async function checkProposal(store: Store, id: number, who: Who) {
  const p = await proposal(store, id);
  if (!['draft', 'checked'].includes(p.state)) throw new Error(`proposal ${id} is ${p.state}`);
  // a version that fails is held against its live version: no worse, and it may still go live (PD, 6 Nov 2026)
  const res = await againstLive(store, await checkItem(store, await itemOf(store, p)), await liveOf(store, p.sku_id));
  await store.db.transaction(async (tx) => {
    await tx.query(`update proposal set state = 'checked', check_result = $2::jsonb, checked_at = $3 where id = $1`, [id, JSON.stringify(res), store.now()]);
    await store.log(tx, { who: who.by, action: 'item.check', version: res.against, subject: p.code, after: { ok: res.ok, settings: res.settings, stops: res.stops.length, ms: res.ms } });
  });
  return res;
}

/** A new module waits for the core design team before an approver can pass it (PD, 7 Nov 2026, docs/app-structure.md):
 *  a new family the module generator draws, made by an agent or a person. Not a new version of a live item, and not one
 *  item of a change set (the ingest's new families are decided by rule, with their set). */
export async function needsCheckin(store: Store, p: Proposal): Promise<boolean> {
  if (p.set_id || p.kind !== 'item') return false;
  if (await liveOf(store, p.sku_id)) return false;
  return (await itemOf(store, p)).version.generator_key === 'nucleus.module@1';
}

/** The core design team's yes on a new module: checked, by someone who did not make it. */
export async function checkInProposal(store: Store, id: number, who: Who) {
  notAgent(who, 'check in a module');
  const p = await proposal(store, id);
  if (!(await needsCheckin(store, p))) throw new Error(`proposal ${id} is not a new module: it needs no check-in`);
  if (p.made_by === who.by) throw new Error(`${who.by} made proposal ${id}: someone else in the core design team checks it in`);
  if (p.state !== 'checked' || !p.check_result) throw new Error(`proposal ${id} is ${p.state}: check it first`);
  if (p.checked_in_at) throw new Error(`proposal ${id} was checked in by ${p.checked_in_by}`);
  await store.db.transaction(async (tx) => {
    await tx.query(`update proposal set checked_in_by = $2, checked_in_at = $3 where id = $1`, [id, who.by, store.now()]);
    await store.log(tx, { who: who.by, action: 'item.checkin', subject: p.code, after: { proposal: id }, reason: who.reason });
  });
}

/** Sent back by the core design team with a reason: the proposal ends there, and its maker (a person, or the
 *  conversation that drafted it) makes another from the reason. */
export async function sendBackProposal(store: Store, id: number, who: Who & { why: string }) {
  notAgent(who, 'send a module back');
  if (!who.why?.trim()) throw new Error('say why it goes back');
  const p = await proposal(store, id);
  if (!(await needsCheckin(store, p))) throw new Error(`proposal ${id} is not a new module waiting for check-in`);
  if (!['draft', 'checked'].includes(p.state)) throw new Error(`proposal ${id} is ${p.state}`);
  await store.db.transaction(async (tx) => {
    await tx.query(`update proposal set state = 'refused', refused_why = $2, sent_back_by = $3, checked_in_by = null, checked_in_at = null where id = $1`, [id, `sent back by the core design team: ${who.why}`, who.by]);
    await store.log(tx, { who: who.by, action: 'item.sendback', subject: p.code, after: { proposal: id }, reason: who.why });
  });
}

/** A person's yes: only on a passing check made against the Latest of now, and a new module only once it is checked in. */
export async function approveProposal(store: Store, id: number, who: Who) {
  notAgent(who, 'approve an item');
  const p = await proposal(store, id);
  notInSet(p, 'approve');
  if (p.made_by === who.by && p.made_by.startsWith('agent:')) throw new Error(`${who.by} made proposal ${id}: it can't approve its own`);
  if (p.state !== 'checked' || !p.check_result) throw new Error(`proposal ${id} is ${p.state}: check it first`);
  if (!goesLive(p.check_result)) throw new Error(`proposal ${id} fails its check${p.check_result.no_worse ? `, and is worse than the live version: ${p.check_result.no_worse.new.join('; ')}` : `: ${p.check_result.stops.join('; ')}`}`);
  if (p.check_result.against !== (await store.latestId())) throw new Error(`proposal ${id} was checked against ${p.check_result.against}, and Latest has changed: check it again`);
  if (!p.checked_in_at && await needsCheckin(store, p)) throw new Error(`${p.code} is a new module: it waits for the core design team's check-in before it is approved`);
  await store.db.transaction(async (tx) => {
    await tx.query(`update proposal set state = 'approved', approved_by = $2, approved_at = $3 where id = $1`, [id, who.by, store.now()]);
    await store.log(tx, { who: who.by, action: 'item.approve', subject: p.code, after: { proposal: id }, reason: who.reason });
  });
}

export async function refuseProposal(store: Store, id: number, who: Who & { why: string }) {
  const p = await proposal(store, id);
  if (who.by.startsWith('agent:') && p.made_by !== who.by) throw new Error(`${who.by} may withdraw only its own proposals`);
  if (['published', 'refused'].includes(p.state)) throw new Error(`proposal ${id} is ${p.state}`);
  notInSet(p, 'refuse or withdraw');
  await store.db.transaction(async (tx) => {
    await tx.query(`update proposal set state = 'refused', refused_why = $2 where id = $1`, [id, who.why]);
    await store.log(tx, { who: who.by, action: 'item.refuse', subject: p.code, after: { proposal: id }, reason: who.why });
  });
}

/** One item's live version moves (published, brought back, or withdrawn), with Latest's new snapshot and the event
 *  every consumer catches up from, in one transaction. A published item's own cost rows (a buying price, cost inputs)
 *  join Latest for keys it holds none of, and New too, so an open New does not lose the item's price. */
async function moveLive(store: Store, o: {
  sku_id: string; code: string; to: StoredItem | null; who: Who; reason?: string;
  /** what else the same transaction writes (the proposal marked published) */
  also?: (tx: Parameters<Parameters<Store['db']['transaction']>[0]>[0]) => Promise<void>;
}) {
  const latest = await store.latestId();
  if (!latest) throw new Error('no Latest');
  const rec = await store.record(latest);
  // Latest's snapshot with the change made, before anything is written; the feed sends the difference
  const before = await snapshotOf(store, rec.snapshot!);
  const after = await makeSnapshot(store, latest, o.to ? { live: [o.to] } : { drop: [o.sku_id] });
  const diff = diffSnapshots(before, after);
  let join: RateRow[] = [];
  if (o.to) {
    const cat = await catalogue(store, { live: [o.to] });
    const own = ownOf(await configure(o.to, {}, cat.ctx()));
    const had = new Set((await store.costRows(latest)).map((r) => r.key));
    join = own.filter((r) => !had.has(r.key));
  }
  const open = await store.newId();
  const inNew = open ? new Set((await store.costRows(open)).map((r) => r.key)) : new Set<string>();
  const prev = (await store.db.query<{ version_id: string }>(`select version_id from publication where sku_id = $1`, [o.sku_id])).rows[0]?.version_id ?? null;
  const done = await store.db.transaction(async (tx) => {
    await tx.query(`set local v2.additive = 'on'`);
    for (const r of join) {
      const x = await tx.query<{ id: number }>(`insert into cost_rate (key, unit, city, value, from_date, source, label, assumed, made_by, made_at) values ($1,$2,$3,$4,$5,$6,$7,false,$8,$9) returning id`,
        [r.key, r.unit, r.city, r.value, r.from, `${r.source} (${o.code})`, r.label ?? null, o.who.by, store.now()]);
      await tx.query(`insert into version_cost values ($1, $2)`, [latest, x.rows[0].id]);
      if (open && !inNew.has(r.key)) await tx.query(`insert into version_cost values ($1, $2)`, [open, x.rows[0].id]);
    }
    if (o.to) await tx.query(`insert into publication (sku_id, version_id, code, price_version, at, by) values ($1,$2,$3,$4,$5,$6)
      on conflict (sku_id) do update set version_id = excluded.version_id, code = excluded.code, price_version = excluded.price_version, at = excluded.at, by = excluded.by`,
      [o.to.sku_id, o.to.version_id, o.to.code, latest, store.now(), o.who.by]);
    else await tx.query(`delete from publication where sku_id = $1`, [o.sku_id]);
    await putSnapshot(store, tx, after, latest, { id: before.id, diff });
    await tx.query(`update price_version set snapshot = $2 where id = $1`, [latest, after.id]);
    await o.also?.(tx);
    const payload = { code: o.code, sku_id: o.sku_id, version_id: o.to?.version_id ?? null, replaces: prev, price_version: latest, snapshot: after.id, diff };
    const ev = await tx.query<{ id: number }>(`insert into outbox (at, kind, payload) values ($1, $2, $3::jsonb) returning id`, [store.now(), o.to ? 'item.published' : 'item.withdrawn', JSON.stringify(payload)]);
    await store.log(tx, {
      who: o.who.by, action: o.to ? 'item.publish' : 'item.withdraw', version: latest, subject: o.code,
      before: prev ? { version_id: prev } : null, after: o.to ? { version_id: o.to.version_id, snapshot: after.id, cost_rows: join.length, event: ev.rows[0].id } : { version_id: null, snapshot: after.id, event: ev.rows[0].id },
      reason: o.reason ?? o.who.reason, undoes: o.who.undoes,
    });
    return { id: ev.rows[0].id, ...payload, snapshotData: after as Snapshot };
  });
  rememberSnapshot(store, after);
  return done;
}

/** The approved item goes live from Latest, and every consumer is told, in one transaction. */
export async function publishProposal(store: Store, id: number, who: Who) {
  notAgent(who, 'publish an item');
  const p = await proposal(store, id);
  notInSet(p, 'publish');
  if (p.state !== 'approved') throw new Error(`proposal ${id} is ${p.state}: only an approved item is published`);
  const latest = (await store.latestId())!;
  if (p.check_result!.against !== latest) throw new Error(`Latest has changed since proposal ${id} was checked: check and approve it again`);
  const it = await itemOf(store, p);
  const { snapshotData, ...event } = await moveLive(store, {
    sku_id: it.sku_id, code: it.code, to: it, who,
    also: async (tx) => { await tx.query(`update proposal set state = 'published', published_at = $2 where id = $1`, [id, store.now()]); },
  });
  return { event, snapshot: snapshotData };
}

/** An item version that was live goes live again (an undo of a publish or a withdrawal): checked first against the
 *  Latest of now, as any item is. */
export async function restoreItem(store: Store, sku_id: string, version_id: string, who: Who) {
  notAgent(who, 'put an item version live');
  const it = (await store.items()).get(`${sku_id}|${version_id}`);
  if (!it) throw new Error(`no item ${sku_id} version ${version_id}`);
  // as any version going live: it passes, or it is no worse than the version live now
  const res = await againstLive(store, await checkItem(store, it), await liveOf(store, sku_id));
  if (!goesLive(res)) throw new Error(`${it.code} version ${it.version.version_no} no longer passes its check${res.no_worse ? ` and is worse than the version live now (${res.no_worse.new.slice(0, 3).join('; ')})` : `: ${res.stops.slice(0, 3).join('; ')}`}`);
  const { snapshotData: _s, ...event } = await moveLive(store, { sku_id, code: it.code, to: it, who });
  return event;
}

/** A live item taken back (an undo of a new item's publish): consumers stop offering it. Saved designs keep what they
 *  were priced on, and Latest's earlier snapshots stay readable. */
export async function withdrawItem(store: Store, sku_id: string, who: Who) {
  notAgent(who, 'withdraw an item');
  const pub = (await store.db.query<{ code: string }>(`select code from publication where sku_id = $1`, [sku_id])).rows[0];
  if (!pub) throw new Error(`${sku_id} is not live`);
  const { snapshotData: _s, ...event } = await moveLive(store, { sku_id, code: pub.code, to: null, who });
  return event;
}

/** What a person changes on an item's screen. Every edit is a new item version, proposed: it goes live only through
 *  its check and a person's yes. */
export interface ItemEdit {
  name?: string;
  params?: Record<string, { min_value?: number | null; max_value?: number | null; step?: number | null; default_value?: number | string | boolean }>;
  slots?: Record<string, { default_shade_code?: string | null; add?: { finish_code: string; shade_code?: string | null }[]; remove?: string[] }>;
  /** a library module's construction rows (Nucleus's, N4, 6 Nov 2026): its carcass, back and shelves are built from them; null takes them off */
  /** a library module's Nucleus definition: its construction rows (N4), its hardware kit and the product it is priced
   *  under by default (N9); null takes one out */
  module?: {
    /** the module's definition from a newer Nucleus dump (its fronts, flags, construction...), over what it has; the same
     *  Nucleus module only */
    spec?: Record<string, unknown>;
    panels?: Record<string, unknown>[] | null; kit?: Record<string, unknown>[] | null; drawers?: number[] | null; product?: number | null; build_rows?: boolean | null;
    /** a wardrobe's internal sets by section, and the ones it is offered (N11) */
    internals?: Record<string, unknown>[] | null; internal_options?: Record<string, unknown>[] | null;
  };
  /** its accessories by key (accessories.ts, PD 8 Nov 2026): a kit part, a drawer system or a hardware line removed, added
   *  or replaced; the same edit goes on many items at once */
  accessories?: AccessoriesEdit;
  /** a fixed item's design (PD, 9 Nov 2026: "we need to get to a place where we have the 3D available for all the
   *  non-parametric items"): the generator it is drawn by and the values it is drawn with (its design, its fabric, its
   *  colours), its size where it has none, and where the design comes from; null takes its drawing off. Never a module's:
   *  a module is built by its construction, not drawn to a photo. */
  design?: { generator: string; params?: Record<string, ParamValue>; dims?: { width_mm?: number; depth_mm?: number; height_mm?: number }; source: string } | null;
}
/** Whether an edit changed a version: its settings, slots, model or hardware, or its name. */
export const changed = (a: VersionFull, b: VersionFull) =>
  canonical(a.parameters) !== canonical(b.parameters) || canonical(a.slots) !== canonical(b.slots) || canonical(a.geometry) !== canonical(b.geometry) || canonical(a.hardware ?? []) !== canonical(b.hardware ?? [])
  || (a.generator_key ?? null) !== (b.generator_key ?? null) || ['width_mm', 'depth_mm', 'height_mm'].some((k) => (a[k as 'width_mm'] ?? null) !== (b[k as 'width_mm'] ?? null));
export async function editItem(store: Store, sku_id: string, edit: ItemEdit, who: Who & { reason?: string }) {
  const pub = (await store.db.query<{ version_id: string }>(`select version_id from publication where sku_id = $1`, [sku_id])).rows[0];
  if (!pub) throw new Error(`${sku_id} is not live: only a live item is edited`);
  const items = await store.items();
  const live = items.get(`${sku_id}|${pub.version_id}`)!;
  const v = nextVersion(live, items, store.now(), who.by);
  applyEdit(v, edit, await store.vocab(), live.code, { acc: edit.accessories ? await resolveEdit(store, edit.accessories) : undefined });
  const name = edit.name?.trim() || live.name;
  // a module's kit, drawer systems or hardware is a change too (not only its settings and slots)
  if (!changed(live.version as VersionFull, v) && name === live.name) throw new Error('nothing changed');
  return proposeItem(store, { sku_id, version_id: v.id, code: live.code, name, category_code: live.category_code, version: v }, { ...who, from: live.code });
}

/** A live item's next version, a draft copy of it: a new id and the next number. */
export function nextVersion(live: StoredItem, items: Map<string, StoredItem>, now: string, by: string): VersionFull {
  const v = structuredClone(live.version) as VersionFull;
  const nos = [...items.values()].filter((x) => x.sku_id === live.sku_id).map((x) => x.version.version_no ?? 0);
  v.id = `ver-${crypto.randomUUID()}`; v.version_no = Math.max(0, ...nos) + 1; v.state = 'draft' as VersionFull['state'];
  v.created_at = v.updated_at = now; v.created_by = by; v.edited_by = [];
  return v;
}

/** An edit made on a version in place: its settings' ranges and defaults, its slots' finishes and default shades. A
 *  setting or slot the item does not have is an error, or, for a change set over many items (lenient), passed over. */
export function applyEdit(v: VersionFull, edit: ItemEdit, vocab: Vocab, code: string, o: { lenient?: boolean; /** its accessories edit, its keys read (resolveEdit) */ acc?: ResolvedEdit } = {}) {
  if (edit.design !== undefined) applyDesign(v, edit.design, code);
  if (edit.accessories) {
    if (!o.acc) throw new Error(`${code}: an accessories edit is read (resolveEdit) before it is made`);
    applyAccessories(v, o.acc, code, { lenient: o.lenient });
  }
  if (edit.module && (['spec', 'panels', 'kit', 'drawers', 'product', 'build_rows', 'internals', 'internal_options'] as const).some((k) => edit.module![k] !== undefined)) {
    const g = v.geometry as { module?: Record<string, unknown> } | null;
    if (v.generator_key !== 'nucleus.module@1' || !g?.module) { if (!o.lenient) throw new Error(`${code} is not a library module: it has no construction rows`); }
    else {
      const rows = edit.module.panels;
      if (rows) for (const r of rows) if (!r.name || ['w', 'h', 'd', 'x', 'y', 'z'].some((k) => typeof r[k] !== 'string')) throw new Error(`${code}: a construction row needs its name and its six formulas`);
      const kit = edit.module.kit;
      if (kit) for (const k of kit) if (!Number.isFinite(Number(k.part)) || !k.name || !(Number(k.qty) >= 0)) throw new Error(`${code}: a kit part needs its Nucleus part, its name and its quantity`);
      if (edit.module.product != null && !Number.isInteger(edit.module.product)) throw new Error(`${code}: a product is Nucleus's product id`);
      const sp = edit.module.spec;
      if (sp && (sp.source !== 'nucleus' || Number(sp.id) !== Number(g.module.id) || !Array.isArray(sp.fronts))) throw new Error(`${code}: a module's definition comes from the same Nucleus module (${g.module.id}), with its fronts`);
      const next: Record<string, unknown> = { ...g.module, ...(sp ?? {}) };
      if (edit.module.drawers && edit.module.drawers.some((d) => !Number.isInteger(d))) throw new Error(`${code}: a drawer system is Nucleus's accessory id`);
      const ins = edit.module.internals;
      if (ins) for (const i of ins) if (!i.section || !Number.isFinite(Number(i.set)) || !Array.isArray(i.rows)) throw new Error(`${code}: an internal set needs its section, its Nucleus set and its rows`);
      for (const [k, x] of [['panels', rows], ['kit', kit], ['drawers', edit.module.drawers], ['product', edit.module.product], ['build_rows', edit.module.build_rows], ['internals', ins], ['internal_options', edit.module.internal_options]] as const) {
        if (x === undefined) continue;
        if (x === null) delete next[k]; else next[k] = x;
      }
      g.module = next;
    }
  }
  if (edit.params && Object.keys(edit.params).length && !v.parameters.length) v.parameters = structuredClone(getGenerator(v.generator_key ?? '')?.params ?? []);
  for (const [key, ch] of Object.entries(edit.params ?? {})) {
    const p = v.parameters.find((x) => x.key === key);
    if (!p) { if (o.lenient) continue; throw new Error(`${code} has no setting ${key}`); }
    for (const f of ['min_value', 'max_value', 'step'] as const) if (ch[f] !== undefined) p[f] = ch[f] == null ? null : Number(ch[f]);
    if (ch.default_value !== undefined) p.default_value = ch.default_value as never;
    if (p.min_value != null && p.max_value != null && p.min_value > p.max_value) throw new Error(`${code}, ${p.label}: the least is more than the most`);
  }
  const shades = new Map(vocab.shades.map((x) => [x.code, x])), finishes = new Set(vocab.finishes.map((x) => x.code));
  for (const [key, ch] of Object.entries(edit.slots ?? {})) {
    const sl = v.slots.find((x) => x.slot_key === key);
    if (!sl) { if (o.lenient) continue; throw new Error(`${code} has no slot ${key}`); }
    for (const f of ch.remove ?? []) sl.options = sl.options.filter((x) => x.finish_code !== f);
    for (const x of ch.add ?? []) {
      if (!finishes.has(x.finish_code)) throw new Error(`no finish ${x.finish_code}`);
      if (x.shade_code && shades.get(x.shade_code)?.finish_code !== x.finish_code) throw new Error(`shade ${x.shade_code} is not a ${x.finish_code} shade`);
      if (!sl.options.some((y) => y.finish_code === x.finish_code && (y.shade_code ?? null) === (x.shade_code ?? null))) sl.options.push({ finish_code: x.finish_code, shade_code: x.shade_code ?? null });
    }
    if (ch.default_shade_code !== undefined) {
      if (ch.default_shade_code && !shades.has(ch.default_shade_code)) throw new Error(`no shade ${ch.default_shade_code}`);
      sl.default_shade_code = ch.default_shade_code;
    }
  }
  return v;
}

/** A fixed item drawn by a generator (or its drawing taken off): its generator's settings with the values given as their
 *  defaults, its size where given, and the design's source kept as its evidence. */
function applyDesign(v: VersionFull, d: NonNullable<ItemEdit['design']> | null, code: string) {
  const built = v.generator_key === 'nucleus.module@1' || /^(modular|internal)\./.test(v.generator_key ?? '');
  if (built) throw new Error(`${code} is a module: it is built by its construction, not drawn to a design`);
  v.evidence = (v.evidence ?? []).filter((e) => e.field_path !== 'design');
  if (d === null) { v.generator_key = null; v.parameters = []; return; }
  const g = getGenerator(d.generator);
  if (!g) throw new Error(`no generator ${d.generator}`);
  if (!g.kinds.includes('fixed')) throw new Error(`${d.generator} draws a made-to-measure unit, not a fixed item`);
  if (!d.source?.trim()) throw new Error(`${code}: say where its design comes from`);
  const params = structuredClone(g.params);
  for (const [k, x] of Object.entries(d.params ?? {})) {
    const p = params.find((y) => y.key === k);
    if (!p) throw new Error(`${d.generator} has no setting ${k}`);
    if (p.type === 'enum' && p.options && !p.options.some((op) => op.value === x)) throw new Error(`${d.generator}: ${k} is one of ${p.options.map((op) => op.value).join(', ')}, not ${String(x)}`);
    p.default_value = x as never;
  }
  // a fixed item is what it is (PD, 9 Nov 2026: "it can't be configured, but I should be able to see whatever details
  // of it are visible"): every choice and number its design takes is pinned to its value, so none is offered as a setting
  for (const p of params) {
    if (p.type === 'enum' && p.options) p.options = p.options.filter((op) => op.value === p.default_value);
    if (p.type === 'number') { p.min_value = Number(p.default_value); p.max_value = Number(p.default_value); }
  }
  v.generator_key = d.generator;
  v.parameters = params;
  for (const [k, x] of Object.entries(d.dims ?? {})) if (typeof x === 'number' && x > 0) v[k as 'width_mm'] = Math.round(x);
  v.evidence.push({ field_path: 'design', value: `${d.generator}${d.params?.design ? ` ${String(d.params.design)}` : ''}`, method: 'derived', locator: d.source.trim(), confidence: 'medium' } as VersionFull['evidence'][number]);
}

/** Many items' live versions move at once (a change set, or its undo): one snapshot of Latest with all of them (and the
 *  vocabulary a master's change leaves, when one goes with them), their own cost rows joining Latest and New as one
 *  item's do, the publication rows, and what else the same transaction writes: its change and its one event. */
export async function moveMany(store: Store, o: {
  moves: { sku_id: string; code: string; to: StoredItem }[]; vocab?: Vocab; who: Who;
  /** items withdrawn in the same move (the undo of a set that added them) */
  drops?: { sku_id: string; code: string }[];
  write: (tx: Parameters<Parameters<Store['db']['transaction']>[0]>[0], x: { latest: string; snapshot: string; diff: ReturnType<typeof diffSnapshots>; prev: Map<string, string | null> }) => Promise<void>;
}) {
  const latest = await store.latestId();
  if (!latest) throw new Error('no Latest');
  const rec = await store.record(latest);
  const before = await snapshotOf(store, rec.snapshot!);
  const live = o.moves.map((m) => m.to);
  const after = await makeSnapshot(store, latest, { live, ...(o.drops?.length ? { drop: o.drops.map((d) => d.sku_id) } : {}), ...(o.vocab ? { vocab: o.vocab } : {}) });
  const diff = diffSnapshots(before, after);
  const cat = await catalogue(store, { live });
  const had = new Set((await store.costRows(latest)).map((r) => r.key));
  const join = new Map<string, RateRow & { code: string }>();
  for (const it of live) for (const r of ownOf(await configure(it, {}, cat.ctx()))) if (!had.has(r.key) && !join.has(r.key)) join.set(r.key, { ...r, code: it.code });
  const open = await store.newId();
  const inNew = open ? new Set((await store.costRows(open)).map((r) => r.key)) : new Set<string>();
  const prev = new Map((await store.db.query<{ sku_id: string; version_id: string }>(`select sku_id, version_id from publication where sku_id = any($1)`, [[...o.moves, ...(o.drops ?? [])].map((m) => m.sku_id)])).rows.map((r) => [r.sku_id, r.version_id]));
  const done = await store.db.transaction(async (tx) => {
    await tx.query(`set local v2.additive = 'on'`);
    for (const r of join.values()) {
      const x = await tx.query<{ id: number }>(`insert into cost_rate (key, unit, city, value, from_date, source, label, assumed, made_by, made_at) values ($1,$2,$3,$4,$5,$6,$7,false,$8,$9) returning id`,
        [r.key, r.unit, r.city, r.value, r.from, `${r.source} (${r.code})`, r.label ?? null, o.who.by, store.now()]);
      await tx.query(`insert into version_cost values ($1, $2)`, [latest, x.rows[0].id]);
      if (open && !inNew.has(r.key)) await tx.query(`insert into version_cost values ($1, $2)`, [open, x.rows[0].id]);
    }
    for (const m of o.moves) await tx.query(`insert into publication (sku_id, version_id, code, price_version, at, by) values ($1,$2,$3,$4,$5,$6)
      on conflict (sku_id) do update set version_id = excluded.version_id, code = excluded.code, price_version = excluded.price_version, at = excluded.at, by = excluded.by`,
      [m.to.sku_id, m.to.version_id, m.to.code, latest, store.now(), o.who.by]);
    for (const d of o.drops ?? []) await tx.query(`delete from publication where sku_id = $1`, [d.sku_id]);
    await putSnapshot(store, tx, after, latest, { id: before.id, diff });
    await tx.query(`update price_version set snapshot = $2 where id = $1`, [latest, after.id]);
    await o.write(tx, { latest, snapshot: after.id, diff, prev: new Map([...o.moves, ...(o.drops ?? [])].map((m) => [m.sku_id, prev.get(m.sku_id) ?? null])) });
    return { latest, snapshot: after.id, cost_rows: join.size };
  });
  rememberSnapshot(store, after);
  return done;
}

/** What a consumer has not seen: every event after its cursor, oldest first. */
export async function feed(store: Store, after: number, limit = 100) {
  const r = await store.db.query<{ id: number; at: string; kind: string; payload: Record<string, unknown> }>(`select * from outbox where id > $1 order by id limit $2`, [after, limit]);
  return r.rows;
}
/** A consumer's cursor: where it has read to. */
export async function ack(store: Store, consumer: string, last: number) {
  await store.db.query(`insert into consumer_cursor (consumer, last_id, at) values ($1,$2,$3) on conflict (consumer) do update set last_id = greatest(consumer_cursor.last_id, excluded.last_id), at = excluded.at`, [consumer, last, store.now()]);
}
export async function cursors(store: Store) {
  return (await store.db.query<{ consumer: string; last_id: number; at: string }>(`select * from consumer_cursor order by consumer`)).rows;
}

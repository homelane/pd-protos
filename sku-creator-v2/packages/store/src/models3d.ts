// The 3D platform's store (docs/3d-platform.md, PD 14 Nov 2026: 3D models and thumbnails as an activity of their own,
// called by the Configurator rather than living in it, one route for modular items and one for the rest). Three things
// are kept here; the files themselves are in .data/models, by the model's hash:
//   - item_model: each model made, keyed by what makes it (the item version, its setting, its generator and the
//     geometry code's revision), with its check report and its files. A cost change never makes a new one: costs are not
//     in the item version. A model is made again from the item, never edited;
//   - model_job: the queue. A job says which item version, at which setting, and why: a preview (a person waiting on the
//     Configurator), a publish (a change went live), a repair (a check failed), a batch (a person asked for a group) or a
//     rebuild (the geometry code changed). Taken in that order;
//   - model_mark: what people set. A category or an item marked as needing no model (a service, a charge), or an item
//     marked as needing one after all; and a person's yes to a drawn model of a non-modular item, for that version.
// Each mark is a change in Activity, undone as any is.
import { sha256, type Store, type Who } from './store.ts';

/** How an item gets its model: made by code from the geometry that makes its cut list (modular), a design type set from
 *  its photos and size (designed), a shape at its size until it has one (stand-in), or none at all. */
export type Route = 'modular' | 'designed' | 'stand-in' | 'none';
/** An item's 3D status (docs/3d-platform.md, section 3). */
export type Status3D = 'none' | 'not-needed' | 'stand-in' | 'drawn' | 'checked' | 'approved';
export const STATUSES: Status3D[] = ['none', 'not-needed', 'stand-in', 'drawn', 'checked', 'approved'];
export type JobWhy = 'preview' | 'publish' | 'repair' | 'batch' | 'rebuild';
const ORDER: Record<JobWhy, number> = { preview: 0, publish: 1, repair: 2, batch: 3, rebuild: 4 };

/** The route a generator puts an item on. Nucleus's modules and V2's own carcass units, wardrobe bays and run items are
 *  drawn from the same geometry as their cut list; a proxy is a shape at the item's size, standing in (its own words,
 *  generators/proxies.ts: "until a real model ... is uploaded"). */
export function routeOf(generator_key: string | null | undefined): Route {
  const k = generator_key ?? '';
  if (!k) return 'none';
  if (k.startsWith('proxy.')) return 'stand-in';
  if (k === 'nucleus.module@1' || /^(modular|internal|run)\./.test(k)) return 'modular';
  return 'designed';
}

/** a setting's hash: the item's own setting ({}) is always the same one */
export const settingHash = (setting: Record<string, unknown> = {}) => sha256({ setting });
export const DEFAULT_SETTING = settingHash({});

export interface ModelReport {
  ok: boolean;
  /** each check, passed or not, with what it found */
  checks: { id: string; ok: boolean; what: string }[];
  bounds_mm: { w: number; d: number; h: number };
  /** the sizes it states: its size setting's, and its own overall */
  expected_mm: { param: { w: number | null; d: number | null; h: number | null }; stated: { w: number | null; d: number | null; h: number | null } };
  parts: number; triangles: number;
  /** what the model was made from */
  from: { generator: string; setting: Record<string, unknown>; nucleus_layer?: string | null };
  /** what any Claude call cost (none on the modular route) */
  spend_usd: number;
}
export interface KeptModel {
  hash: string; sku_id: string; version_id: string; setting_hash: string; generator_key: string; rev: string; route: Route;
  ok: boolean; report: ModelReport; files: Record<string, string>; made_by: string; made_at: string; ms: number;
}

export async function keepModel(store: Store, m: KeptModel) {
  await store.db.query(`insert into item_model (hash, sku_id, version_id, setting_hash, generator_key, rev, route, ok, report, files, made_by, made_at, ms)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,$12,$13)
    on conflict (hash) do update set ok = excluded.ok, report = excluded.report, files = excluded.files, made_by = excluded.made_by, made_at = excluded.made_at, ms = excluded.ms`,
  [m.hash, m.sku_id, m.version_id, m.setting_hash, m.generator_key, m.rev, m.route, m.ok, JSON.stringify(m.report), JSON.stringify(m.files), m.made_by, m.made_at, Math.round(m.ms)]);
}
export async function keptByHash(store: Store, hash: string): Promise<KeptModel | null> {
  return (await store.db.query<KeptModel>(`select * from item_model where hash = $1`, [hash])).rows[0] ?? null;
}
/** Each version's model at its own setting, the newest made (on any revision of the code: an older one is still the
 *  model shown until the rebuild reaches it). */
export async function keptDefaults(store: Store): Promise<Map<string, KeptModel>> {
  const r = await store.db.query<KeptModel>(`select distinct on (version_id) * from item_model where setting_hash = $1 order by version_id, made_at desc`, [DEFAULT_SETTING]);
  return new Map(r.rows.map((m) => [m.version_id, m]));
}
export async function keptOf(store: Store, sku: string): Promise<KeptModel[]> {
  return (await store.db.query<KeptModel>(`select * from item_model where sku_id = $1 order by made_at desc limit 50`, [sku])).rows;
}

/** An uploaded model kept (PD, 23 Nov 2026): its files are already in .data/models under its hash (the file's own),
 *  its report says who made it and what its checks found. Kept apart from the platform's own (setting UPLOAD_SETTING);
 *  it is the item's model only while an upload mark points at it. */
export async function keepUpload(store: Store, m: { hash: string; sku_id: string; version_id: string; source: string; ok: boolean; report: ModelReport; files: Record<string, string>; by: string }) {
  await keepModel(store, { hash: m.hash, sku_id: m.sku_id, version_id: m.version_id, setting_hash: UPLOAD_SETTING, generator_key: `upload:${m.source}`.slice(0, 80), rev: 'upload',
    route: 'designed', ok: m.ok, report: m.report, files: m.files, made_by: m.by, made_at: store.now(), ms: 0 });
}
/** The uploaded model each item version shows, by version: its kept row, where an upload mark points at it for that version. */
export async function uploadsShown(store: Store): Promise<Map<string, KeptModel>> {
  const r = await store.db.query<KeptModel>(`select m.* from model_mark k join item_model m on m.hash = k.value
    where k.scope = 'item' and k.kind = 'upload' and m.version_id = k.version_id and m.sku_id = k.key`);
  return new Map(r.rows.map((x) => [x.version_id, x]));
}

export interface Job {
  id: number; sku_id: string; version_id: string; code: string; setting: Record<string, unknown>; setting_hash: string; target: string | null;
  why: JobWhy; state: 'queued' | 'running' | 'done' | 'failed' | 'skipped'; by: string; at: string;
  started_at: string | null; done_at: string | null; ms: number | null; error: string | null; model: string | null; batch: string | null;
}
export interface JobIn { sku_id: string; version_id: string; code: string; setting?: Record<string, unknown>; /** the model's hash, when the caller knows it */ target?: string | null }

/** Jobs into the queue. One already kept, or already waiting or running for the same model, is not asked for again;
 *  a waiting job asked for again for a more pressing reason (a preview of one in a batch) moves up. */
export async function enqueue(store: Store, jobs: JobIn[], o: { why: JobWhy; by: string; batch?: string }): Promise<{ queued: number; skipped: number; ids: number[] }> {
  let queued = 0, skipped = 0;
  const ids: number[] = [];
  await store.db.transaction(async (tx) => {
    for (const j of jobs) {
      const sh = settingHash(j.setting ?? {});
      if (j.target && (await tx.query(`select 1 from item_model where hash = $1 and ok`, [j.target])).rows.length && o.why !== 'repair') { skipped++; continue; }
      const open = (await tx.query<{ id: number; why: JobWhy }>(`select id, why from model_job where version_id = $1 and setting_hash = $2 and state in ('queued', 'running') ${j.target ? 'and (target = $3 or target is null)' : ''} limit 1`,
        j.target ? [j.version_id, sh, j.target] : [j.version_id, sh])).rows[0];
      if (open) {
        if (ORDER[o.why] < ORDER[open.why]) await tx.query(`update model_job set why = $2 where id = $1 and state = 'queued'`, [open.id, o.why]);
        skipped++; continue;
      }
      const r = await tx.query<{ id: number }>(`insert into model_job (sku_id, version_id, code, setting, setting_hash, target, why, state, by, at, batch) values ($1,$2,$3,$4::jsonb,$5,$6,$7,'queued',$8,$9,$10) returning id`,
        [j.sku_id, j.version_id, j.code, JSON.stringify(j.setting ?? {}), sh, j.target ?? null, o.why, o.by, store.now(), o.batch ?? null]);
      ids.push(r.rows[0].id); queued++;
    }
  });
  return { queued, skipped, ids };
}

/** The next job, taken: a preview first, then publish, repair, batch and rebuild, oldest first within each. */
export async function takeJob(store: Store): Promise<Job | null> {
  const r = await store.db.query<Job>(`update model_job set state = 'running', started_at = $1 where id = (
      select id from model_job where state = 'queued'
      order by case why when 'preview' then 0 when 'publish' then 1 when 'repair' then 2 when 'batch' then 3 else 4 end, id limit 1)
    and state = 'queued' returning *`, [store.now()]);
  return r.rows[0] ?? null;
}
export async function endJob(store: Store, id: number, o: { state: 'done' | 'failed' | 'skipped'; ms: number; model?: string | null; error?: string | null }) {
  await store.db.query(`update model_job set state = $2, done_at = $3, ms = $4, model = $5, error = $6 where id = $1`, [id, o.state, store.now(), Math.round(o.ms), o.model ?? null, o.error ?? null]);
}
/** a server stopped mid-job leaves it running: on start it waits again */
export async function requeueRunning(store: Store) {
  return (await store.db.query(`update model_job set state = 'queued', started_at = null where state = 'running' returning id`)).rows.length;
}
export async function job(store: Store, id: number): Promise<Job | null> {
  return (await store.db.query<Job>(`select * from model_job where id = $1`, [id])).rows[0] ?? null;
}
export async function jobs(store: Store, o: { state?: string; sku?: string; batch?: string; limit?: number } = {}): Promise<Job[]> {
  const where: string[] = [], args: unknown[] = [];
  if (o.state) { args.push(o.state); where.push(`state = $${args.length}`); }
  if (o.sku) { args.push(o.sku); where.push(`sku_id = $${args.length}`); }
  if (o.batch) { args.push(o.batch); where.push(`batch = $${args.length}`); }
  args.push(Math.min(o.limit ?? 100, 1000));
  return (await store.db.query<Job>(`select * from model_job ${where.length ? `where ${where.join(' and ')}` : ''} order by id desc limit $${args.length}`, args)).rows;
}
/** what the queue holds and how fast it goes: waiting by reason, and the time a job has taken of late */
export async function queueSummary(store: Store) {
  const by = (await store.db.query<{ state: string; why: string; n: number }>(`select state, why, count(*)::int as n from model_job group by state, why`)).rows;
  const recent = (await store.db.query<{ ms: number }>(`select ms from model_job where state = 'done' and ms is not null order by id desc limit 50`)).rows.map((x) => x.ms);
  const waiting: Record<string, number> = {}, states: Record<string, number> = {};
  for (const x of by) { states[x.state] = (states[x.state] ?? 0) + x.n; if (x.state === 'queued') waiting[x.why] = x.n; }
  return { states, waiting, ms_per_job: recent.length ? Math.round(recent.reduce((a, b) => a + b, 0) / recent.length) : null };
}

export type MarkKind = 'need' | 'approval' | 'upload';
export interface Mark { scope: 'category' | 'item'; key: string; kind: MarkKind; value: string; version_id: string | null; by: string; at: string; reason: string | null }
export async function marks(store: Store): Promise<Mark[]> {
  return (await store.db.query<Mark>(`select * from model_mark order by scope, key, kind`)).rows;
}
const MARK_VALUES = { need: ['not-needed', 'needed'], approval: ['approved'] } as const;
/** the setting an uploaded model is kept under: never the item's own, so the platform's made model and its rebuilds stay as they are */
export const UPLOAD_SETTING = 'upload';

/** A person's mark, or its clearing (value null): a category or an item that needs no model (or an item that needs one
 *  after all), or their yes to an item version's drawn model. A change in Activity, undone as any is. */
export async function setMark(store: Store, m: { scope: 'category' | 'item'; key: string; kind: MarkKind; value: string | null; version_id?: string | null }, who: Who & { subject?: string }) {
  if (m.scope !== 'category' && m.scope !== 'item') throw new Error('a mark is on a category or an item');
  if (m.kind !== 'need' && m.kind !== 'approval' && m.kind !== 'upload') throw new Error('a mark says whether a model is needed, that one is agreed, or which uploaded model an item shows');
  if (m.kind === 'upload') {
    if (m.scope !== 'item') throw new Error('a model is uploaded item by item');
    if (m.value != null) {
      if (!m.version_id) throw new Error('say which version of the item the uploaded model is of');
      const k = (await store.db.query<{ sku_id: string; version_id: string; setting_hash: string }>(`select sku_id, version_id, setting_hash from item_model where hash = $1`, [m.value])).rows[0];
      if (!k || k.setting_hash !== UPLOAD_SETTING || k.sku_id !== m.key || k.version_id !== m.version_id) throw new Error('no uploaded model of that item version is kept under that hash');
    }
  } else if (m.value != null && !(MARK_VALUES[m.kind] as readonly string[]).includes(m.value)) throw new Error(`a ${m.kind} mark is ${MARK_VALUES[m.kind].join(' or ')}`);
  if (m.kind === 'approval' && m.scope !== 'item') throw new Error('a model is agreed item by item');
  if (m.kind === 'approval' && m.value && !m.version_id) throw new Error('say which version of the item the model agreed is of');
  if (!m.key) throw new Error('say which category or item');
  return store.db.transaction(async (tx) => {
    const before = (await tx.query<Mark>(`select * from model_mark where scope = $1 and key = $2 and kind = $3`, [m.scope, m.key, m.kind])).rows[0] ?? null;
    if (m.value == null) await tx.query(`delete from model_mark where scope = $1 and key = $2 and kind = $3`, [m.scope, m.key, m.kind]);
    else await tx.query(`insert into model_mark (scope, key, kind, value, version_id, by, at, reason) values ($1,$2,$3,$4,$5,$6,$7,$8)
      on conflict (scope, key, kind) do update set value = excluded.value, version_id = excluded.version_id, by = excluded.by, at = excluded.at, reason = excluded.reason`,
    [m.scope, m.key, m.kind, m.value, m.version_id ?? null, who.by, store.now(), who.reason ?? null]);
    const after = m.value == null ? null : { scope: m.scope, key: m.key, kind: m.kind, value: m.value, version_id: m.version_id ?? null };
    const strip = (x: Mark | null) => (x ? { scope: x.scope, key: x.key, kind: x.kind, value: x.value, version_id: x.version_id, by: x.by, at: x.at, reason: x.reason } : null);
    return store.log(tx, { who: who.by, action: 'model.mark', subject: who.subject ?? `3D ${m.scope} ${m.key}`, before: { scope: m.scope, key: m.key, kind: m.kind, mark: strip(before) }, after, reason: who.reason, undoes: who.undoes });
  });
}
/** An undo of a mark: the one before put back, if the mark is still what the change made it. */
export async function undoMark(store: Store, c: { id: number; subject: string; before: unknown; after: unknown }, who: Who) {
  const b = c.before as { scope: 'category' | 'item'; key: string; kind: MarkKind; mark: Mark | null };
  const a = c.after as { value: string; version_id: string | null } | null;
  const cur = (await store.db.query<Mark>(`select * from model_mark where scope = $1 and key = $2 and kind = $3`, [b.scope, b.key, b.kind])).rows[0] ?? null;
  if ((cur?.value ?? null) !== (a?.value ?? null) || (cur?.version_id ?? null) !== (a?.version_id ?? null)) throw new Error(`3D ${b.scope} ${b.key} has changed since: undo the later change first`);
  await setMark(store, { scope: b.scope, key: b.key, kind: b.kind, value: b.mark?.value ?? null, version_id: b.mark?.version_id ?? null }, { ...who, undoes: c.id, subject: c.subject });
  return `3D ${b.scope} ${b.key}: ${b.mark ? `${b.mark.value} again` : 'no mark again'}`;
}

/** Whether an item needs a model, by its own mark or its category's (the longest category matched: a mark on
 *  "services" holds for "services.painting" unless "services.painting" has its own). */
export function needOf(ms: Mark[], sku: string, category: string): { need: 'not-needed' | 'needed' | null; by: string | null } {
  const own = ms.find((x) => x.scope === 'item' && x.kind === 'need' && x.key === sku);
  if (own) return { need: own.value as 'not-needed' | 'needed', by: `item, ${own.by}` };
  let best: Mark | null = null;
  for (const x of ms) if (x.scope === 'category' && x.kind === 'need' && (category === x.key || category.startsWith(`${x.key}.`)) && (!best || x.key.length > best.key.length)) best = x;
  return best ? { need: best.value as 'not-needed' | 'needed', by: `category ${best.key}, ${best.by}` } : { need: null, by: null };
}

export interface Item3D { sku_id: string; version_id: string; code: string; name: string; category_code: string; generator_key: string | null }
export interface Row3D extends Item3D { route: Route; status: Status3D; why: string; model: string | null; ok: boolean | null; stale: boolean; made_at: string | null; failed: string[] }

/** Each live item's 3D status (docs/3d-platform.md, section 3), from its route, its kept model and the marks. A modular
 *  model that passes its checks is checked, and that is final (it is the cut list); a designed one stops at checked until
 *  a person agrees it for that version. */
export function statusOf(it: Item3D, kept: KeptModel | undefined, ms: Mark[], rev: string): Row3D {
  const route = routeOf(it.generator_key), need = needOf(ms, it.sku_id, it.category_code);
  const base = { ...it, route, model: kept?.hash ?? null, ok: kept ? kept.ok : null, stale: !!kept && kept.rev !== rev && kept.rev !== 'upload', made_at: kept?.made_at ?? null, failed: kept ? kept.report.checks.filter((c) => !c.ok).map((c) => c.id) : [] };
  if (need.need === 'not-needed') return { ...base, status: 'not-needed', why: `marked as needing no model (${need.by})` };
  if (route === 'none') return { ...base, status: 'none', why: 'no design type draws it' };
  if (route === 'stand-in') return { ...base, status: 'stand-in', why: `a ${it.generator_key} shape at its size, until it has a model of its own` };
  const agreed = ms.find((x) => x.scope === 'item' && x.kind === 'approval' && x.key === it.sku_id);
  if (route === 'designed' && agreed && agreed.version_id === it.version_id) return { ...base, status: 'approved', why: `agreed by ${agreed.by}` };
  if (!kept) return { ...base, status: 'drawn', why: 'drawn on request; not yet kept or checked' };
  if (!kept.ok) return { ...base, status: 'drawn', why: `checks not passed: ${base.failed.join(', ')}` };
  return { ...base, status: 'checked', why: route === 'modular' ? 'every check passed; drawn from the geometry that makes its cut list' : 'every check passed; waits for a person to agree it' };
}

/** Every live item's 3D status, and the count of each by category. */
export async function board3d(store: Store, live: Item3D[], rev: string) {
  // an item showing an uploaded model is judged by that model (PD, 23 Nov 2026), not the one the platform made
  const kept = await keptDefaults(store), up = await uploadsShown(store), ms = await marks(store);
  const rows = live.map((it) => statusOf(it, up.get(it.version_id) ?? kept.get(it.version_id), ms, rev));
  const by: Record<string, Record<Status3D, number> & { total: number; stale: number }> = {};
  const blank = () => ({ ...Object.fromEntries(STATUSES.map((s) => [s, 0])), total: 0, stale: 0 }) as Record<Status3D, number> & { total: number; stale: number };
  const totals = blank();
  for (const r of rows) {
    const c = (by[r.category_code] ??= blank());
    c[r.status]++; c.total++; totals[r.status]++; totals.total++;
    if (r.stale) { c.stale++; totals.stale++; }
  }
  return { rows, by, totals, marks: ms };
}

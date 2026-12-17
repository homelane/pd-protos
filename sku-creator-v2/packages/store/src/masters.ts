// Masters (docs/v2-architecture.md, "The data model", layer 1): every board material, finish, shade and hardware make,
// with its evidence, ERP code, vendor and, for a shade, its look (colour, surface, how glossy, a texture). Each change
// writes a new row and moves the current pointer, so undo moves it back. A shade's look or a name moves no price, so
// masters are versioned on their own, as items are; a change is told to consumers on the feed.
import { diffSnapshots } from '@v2/engine';
import { makeSnapshot, noDiff, putSnapshot, rememberSnapshot, snapshotOf } from './publish.ts';
import { canonical, vocabOf, type Store, type Who } from './store.ts';

export type MasterKind = 'material' | 'finish' | 'shade' | 'hardware';
export type MasterState = 'live' | 'closed' | 'discontinued';
export interface MasterData {
  name: string;
  /** a shade's finish */
  finish_code?: string;
  /** a shade's look: its colour, the surface the sheet names, and the 3D material's roughness and metalness when set */
  hex?: string | null; surface?: string | null; roughness?: number | null; metalness?: number | null;
  /** a texture image, kept in the store's media folder */
  texture?: string | null;
  erp_code?: string | null; hl_code?: string | null; vendor?: string | null; family?: string | null;
  use_on?: string[]; availability?: string | null;
  [k: string]: unknown;
}
export interface Master { id: number; kind: MasterKind; code: string; data: MasterData; state: MasterState; source: string; made_by: string; made_at: string; replaces: number | null }

const KINDS: MasterKind[] = ['material', 'finish', 'shade', 'hardware'];
const assertKind = (k: string): MasterKind => { if (!KINDS.includes(k as MasterKind)) throw new Error(`no master kind ${k}: ${KINDS.join(', ')}`); return k as MasterKind; };

/** The current row of every master (of one kind). */
export async function masters(store: Store, kind?: MasterKind): Promise<Master[]> {
  const r = await store.db.query<Master>(
    `select r.* from master_current c join master_row r on r.id = c.row_id ${kind ? 'where c.kind = $1' : ''} order by r.kind, r.code`, kind ? [kind] : []);
  return r.rows;
}
export async function master(store: Store, kind: MasterKind, code: string): Promise<Master | null> {
  const r = await store.db.query<Master>(`select r.* from master_current c join master_row r on r.id = c.row_id where c.kind = $1 and c.code = $2`, [kind, code]);
  return r.rows[0] ?? null;
}
/** Every row a master has had, newest first. */
export async function masterHistory(store: Store, kind: MasterKind, code: string): Promise<Master[]> {
  return (await store.db.query<Master>(`select * from master_row where kind = $1 and code = $2 order by id desc`, [kind, code])).rows;
}

/** The first rows, from the copy of v1: once, into an empty table. */
export async function seedMasters(store: Store, rows: { kind: MasterKind; code: string; data: MasterData; state: MasterState; source: string }[], who: Who) {
  const had = await store.db.query<{ n: number }>(`select count(*)::int as n from master_current`);
  if (had.rows[0].n) throw new Error(`the store already holds ${had.rows[0].n} masters`);
  await store.db.transaction(async (tx) => {
    for (const m of rows) {
      const x = await tx.query<{ id: number }>(`insert into master_row (kind, code, data, state, source, made_by, made_at) values ($1,$2,$3::jsonb,$4,$5,$6,$7) returning id`,
        [assertKind(m.kind), m.code, JSON.stringify(m.data), m.state, m.source, who.by, store.now()]);
      await tx.query(`insert into master_current (kind, code, row_id) values ($1,$2,$3)`, [m.kind, m.code, x.rows[0].id]);
    }
    await store.log(tx, { who: who.by, action: 'master.import', subject: `${rows.length} masters`, after: Object.fromEntries(KINDS.map((k) => [k, rows.filter((r) => r.kind === k).length])), reason: who.reason, evidence: who.evidence });
  });
}

/** The live items that use a master: a shade as a slot's default or an option, a finish as an option's finish, a
 *  material as a slot's board. Closing or discontinuing a master any of them uses is refused. */
export async function usesOfMaster(store: Store, kind: MasterKind, code: string): Promise<string[]> {
  if (kind === 'hardware') return [];
  const r = await store.db.query<{ code: string; slots: { default_shade_code?: string | null; material_code?: string | null; options?: { finish_code?: string; shade_code?: string | null }[] }[] | null }>(
    `select p.code, i.data->'slots' as slots from publication p join item i on i.sku_id = p.sku_id and i.version_id = p.version_id order by p.code`);
  const uses = (s: NonNullable<(typeof r.rows)[0]['slots']>[0]) =>
    kind === 'shade' ? s.default_shade_code === code || (s.options ?? []).some((o) => o.shade_code === code)
      : kind === 'finish' ? (s.options ?? []).some((o) => o.finish_code === code)
        : s.material_code === code;
  return r.rows.filter((x) => (x.slots ?? []).some(uses)).map((x) => x.code);
}

type Tx = Parameters<Parameters<Store['db']['transaction']>[0]>[0];
/** A master's change, all or nothing: the rows and pointer it writes, and, when it changes the vocabulary items are
 *  configured with (a shade added, renamed, discontinued), Latest's new snapshot and the difference on the feed. A look
 *  alone (a colour, a texture) moves no snapshot; consumers are still told. */
async function commit(store: Store, next: { kind: MasterKind; code: string; row: { data: MasterData; state: MasterState } | null }, write: (tx: Tx) => Promise<number>) {
  const all = await masters(store);
  const was = vocabOf(all);
  const rows = all.filter((m) => !(m.kind === next.kind && m.code === next.code));
  if (next.row) rows.push({ ...next.row, kind: next.kind, code: next.code } as Master);
  const vocab = vocabOf(rows);
  const latest = await store.latestId();
  let snap: { id: string; after: Awaited<ReturnType<typeof makeSnapshot>>; from: string; diff: ReturnType<typeof diffSnapshots> } | null = null;
  if (latest && canonical(was) !== canonical(vocab)) {
    const rec = await store.record(latest);
    const before = await snapshotOf(store, rec.snapshot!);
    const after = await makeSnapshot(store, latest, { vocab });
    if (after.id !== before.id) { const diff = diffSnapshots(before, after); if (!noDiff(diff)) snap = { id: after.id, after, from: before.id, diff }; }
  }
  const change = await store.db.transaction(async (tx) => {
    const change = await write(tx);
    if (snap) {
      await putSnapshot(store, tx, snap.after, latest!, { id: snap.from, diff: snap.diff });
      await tx.query(`update price_version set snapshot = $2 where id = $1`, [latest, snap.id]);
    }
    await tx.query(`insert into outbox (at, kind, payload) values ($1, 'master.changed', $2::jsonb)`, [store.now(), JSON.stringify({
      kind: next.kind, code: next.code, state: next.row?.state ?? 'removed', name: next.row?.data.name ?? null, change,
      ...(snap ? { price_version: latest, snapshot: snap.id, diff: snap.diff } : {}),
    })]);
    return change;
  });
  if (snap) rememberSnapshot(store, snap.after);
  return change;
}

/** A master added or changed: a new row, the pointer moved, the change logged and told on the feed. */
export async function setMaster(store: Store, kind: MasterKind, code: string, change: { data?: Partial<MasterData>; state?: MasterState }, who: Who & { source: string }) {
  assertKind(kind);
  if (!/^[a-z0-9][a-z0-9._-]{0,79}$/.test(code)) throw new Error(`a master's code is lower case letters, digits, dots and dashes: ${code}`);
  const cur = await master(store, kind, code);
  const data = { ...(cur?.data ?? {}), ...(change.data ?? {}) } as MasterData;
  if (!data.name?.trim()) throw new Error(`${kind} ${code} needs a name`);
  if (kind === 'shade' && !data.finish_code) throw new Error(`shade ${code} needs its finish`);
  if (data.hex != null && !/^#[0-9a-f]{6}$/i.test(String(data.hex))) throw new Error(`a colour is #rrggbb, not ${data.hex}`);
  for (const k of ['roughness', 'metalness'] as const) if (data[k] != null && !(Number(data[k]) >= 0 && Number(data[k]) <= 1)) throw new Error(`${k} is from 0 to 1`);
  const state = change.state ?? cur?.state ?? 'live';
  if (cur && state !== 'live' && cur.state === 'live') {
    // closing or discontinuing: nothing a live item uses (PD, 17 Oct 2026: nothing goes while a project uses it)
    const used = await usesOfMaster(store, kind, code);
    if (used.length) throw new Error(`${used.length} live item${used.length > 1 ? 's use' : ' uses'} ${kind} ${code} (${used.slice(0, 5).join(', ')}${used.length > 5 ? ', ...' : ''}): change them first`);
  }
  if (cur && state === cur.state && JSON.stringify(data) === JSON.stringify(cur.data)) throw new Error('nothing changed');
  let row = 0;
  const changeId = await commit(store, { kind, code, row: { data, state } }, async (tx) => {
    const w = await writeMaster(store, tx, { kind, code, cur, data, state }, who);
    row = w.row;
    return w.change;
  });
  return { row, change: changeId };
}

/** A master's new row and its pointer, with its change logged, inside a transaction someone else holds (setMaster's, or
 *  a change set's publish, which closes a master with the items that stop using it). */
export async function writeMaster(store: Store, tx: Tx, m: { kind: MasterKind; code: string; cur: Master | null; data: MasterData; state: MasterState }, who: Who & { source: string }) {
  const { kind, code, cur, data, state } = m;
  const x = await tx.query<{ id: number }>(`insert into master_row (kind, code, data, state, source, made_by, made_at, replaces) values ($1,$2,$3::jsonb,$4,$5,$6,$7,$8) returning id`,
    [kind, code, JSON.stringify(data), state, who.source, who.by, store.now(), cur?.id ?? null]);
  const row = x.rows[0].id;
  await tx.query(`insert into master_current (kind, code, row_id) values ($1,$2,$3) on conflict (kind, code) do update set row_id = excluded.row_id`, [kind, code, row]);
  const changed = cur ? Object.keys(data).filter((k) => JSON.stringify(data[k]) !== JSON.stringify(cur.data[k])) : Object.keys(data);
  const action = !cur ? 'master.add' : state !== cur.state ? `master.${state === 'live' ? 'open' : state === 'closed' ? 'close' : 'discontinue'}` : 'master.set';
  const change = await store.log(tx, {
    who: who.by, action, subject: `${kind} ${code}`,
    before: cur ? { row: cur.id, state: cur.state, ...Object.fromEntries(changed.map((k) => [k, cur.data[k] ?? null])) } : null,
    after: { row, state, ...Object.fromEntries(changed.map((k) => [k, data[k] ?? null])) }, evidence: who.evidence ?? who.source, reason: who.reason, undoes: who.undoes,
  });
  return { row, change };
}

/** The vocabulary items are configured with, were one master's row this one (null: taken out). */
export async function vocabWith(store: Store, kind: MasterKind, code: string, row: { data: MasterData; state: MasterState } | null) {
  const rows = (await masters(store)).filter((m) => !(m.kind === kind && m.code === code));
  if (row) rows.push({ ...row, kind, code } as Master);
  return vocabOf(rows);
}

/** Move a master's pointer back to a row it had (an undo): no new row is written. */
export async function pointMaster(store: Store, kind: MasterKind, code: string, rowId: number, who: Who) {
  const cur = await master(store, kind, code);
  const r = (await store.db.query<Master>(`select * from master_row where id = $1`, [rowId])).rows[0];
  if (!r || r.kind !== kind || r.code !== code) throw new Error(`row ${rowId} is not ${kind} ${code}`);
  if (cur && r.state !== 'live' && cur.state === 'live') {
    const used = await usesOfMaster(store, kind, code);
    if (used.length) throw new Error(`${used.length} live items use ${kind} ${code} now (${used.slice(0, 5).join(', ')}): it can't be closed again`);
  }
  return commit(store, { kind, code, row: r }, async (tx) => {
    await tx.query(`insert into master_current (kind, code, row_id) values ($1,$2,$3) on conflict (kind, code) do update set row_id = excluded.row_id`, [kind, code, rowId]);
    return store.log(tx, {
      who: who.by, action: !cur ? 'master.add' : r.state !== cur.state ? `master.${r.state === 'live' ? 'open' : r.state === 'closed' ? 'close' : 'discontinue'}` : 'master.set', subject: `${kind} ${code}`,
      before: cur ? { row: cur.id, state: cur.state, name: cur.data.name } : null, after: { row: r.id, state: r.state, name: r.data.name }, reason: who.reason, undoes: who.undoes,
    });
  });
}

/** A master taken out (the undo of one added): its rows stay, nothing points at them. Refused while a live item uses it. */
export async function removeMaster(store: Store, kind: MasterKind, code: string, who: Who) {
  const cur = await master(store, kind, code);
  if (!cur) throw new Error(`no ${kind} ${code}`);
  const used = await usesOfMaster(store, kind, code);
  if (used.length) throw new Error(`${used.length} live items use ${kind} ${code} (${used.slice(0, 5).join(', ')})`);
  return commit(store, { kind, code, row: null }, async (tx) => {
    await tx.query(`delete from master_current where kind = $1 and code = $2`, [kind, code]);
    return store.log(tx, { who: who.by, action: 'master.remove', subject: `${kind} ${code}`, before: { row: cur.id, state: cur.state, name: cur.data.name }, after: null, reason: who.reason, undoes: who.undoes });
  });
}

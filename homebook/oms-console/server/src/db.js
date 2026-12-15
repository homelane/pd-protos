// The ledger's store: PGlite, Postgres in‑process, one data folder. Two tables matter.
// `events` holds every live event appended through the service: by a person through the edit
// layer, by a mini‑app, or by the sync adapter mirroring the core. The seed book (the generated
// baseline) is not stored: it is deterministic and rebuilt at start, exactly as the browser does.
// `core_rows` is the stub of the OrderWise core: every write there is a new row, never an overwrite,
// which is the rule agreed with the OrderWise team. `sync_state` keeps the adapter's watermark.
import { PGlite } from '@electric-sql/pglite'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'

const here = path.dirname(fileURLToPath(import.meta.url))
export const SANDBOX_MODE = process.env.ROSTER_MODE === 'sandbox'
// the sandbox keeps its own store, so the development ledger is never touched by a demo
export const DATA_DIR =
  process.env.ROSTER_DATA || (SANDBOX_MODE ? path.join(here, '..', 'data', 'sandbox', 'pg') : path.join(here, '..', 'data', 'pg'))

export async function openDb() {
  fs.mkdirSync(path.dirname(DATA_DIR), { recursive: true })
  const db = new PGlite(DATA_DIR)
  await db.exec(`
    create table if not exists events (
      seq bigserial primary key,
      id text unique not null,
      order_id text not null,
      at timestamptz not null,
      type text not null,
      actor jsonb not null,
      data jsonb not null default '{}',
      reason text,
      source text not null,
      received_at timestamptz not null default now()
    );
    create index if not exists events_order on events(order_id, seq);
    create table if not exists core_rows (
      seq bigserial primary key,
      order_id text not null,
      table_name text not null,
      row jsonb not null,
      written_by text,
      written_at timestamptz not null default now()
    );
    create index if not exists core_rows_order on core_rows(order_id, seq);
    create table if not exists sync_state (key text primary key, value jsonb not null);
  `)
  return db
}

export async function insertEvent(db, e, orderId, source) {
  const r = await db.query(
    `insert into events (id, order_id, at, type, actor, data, reason, source) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (id) do nothing returning seq`,
    [
      e.id,
      orderId,
      e.at instanceof Date ? e.at.toISOString() : e.at,
      e.type,
      JSON.stringify(e.actor),
      JSON.stringify(e.data || {}),
      e.reason || null,
      source,
    ]
  )
  return r.rows[0] ? Number(r.rows[0].seq) : null
}
export async function liveEvents(db, since = 0, orderId = null) {
  const r = orderId
    ? await db.query(
        `select seq, id, order_id, at, type, actor, data, reason, source from events where seq > $1 and order_id = $2 order by seq`,
        [since, orderId]
      )
    : await db.query(`select seq, id, order_id, at, type, actor, data, reason, source from events where seq > $1 order by seq`, [since])
  return r.rows.map((x) => ({ ...x, seq: Number(x.seq) }))
}
export async function countEvents(db) {
  const r = await db.query('select count(*)::int as n, coalesce(max(seq),0)::int as seq from events')
  return r.rows[0]
}
export async function insertCoreRow(db, orderId, table, row, by) {
  const r = await db.query(`insert into core_rows (order_id, table_name, row, written_by) values ($1,$2,$3,$4) returning seq, written_at`, [
    orderId,
    table,
    JSON.stringify(row),
    by || null,
  ])
  return { seq: Number(r.rows[0].seq), writtenAt: r.rows[0].written_at }
}
export async function coreRows(db, orderId = null, since = 0) {
  const r = orderId
    ? await db.query(
        `select seq, order_id, table_name, row, written_by, written_at from core_rows where order_id = $1 and seq > $2 order by seq`,
        [orderId, since]
      )
    : await db.query(`select seq, order_id, table_name, row, written_by, written_at from core_rows where seq > $1 order by seq`, [since])
  return r.rows.map((x) => ({ ...x, seq: Number(x.seq) }))
}
export async function getState(db, key, fallback) {
  const r = await db.query('select value from sync_state where key = $1', [key])
  return r.rows[0] ? r.rows[0].value : fallback
}
export async function setState(db, key, value) {
  await db.query('insert into sync_state (key, value) values ($1,$2) on conflict (key) do update set value = excluded.value', [
    key,
    JSON.stringify(value),
  ])
}

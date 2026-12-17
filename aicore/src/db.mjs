// AICore's database: PGlite (Postgres in-process, no server to install), one folder on disk. The SQL is plain Postgres,
// so the same schema runs on a real Postgres later. Migrations are the numbered files in schema/, applied once each,
// in order, each in its own transaction.
import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const PROTOS = path.resolve(ROOT, '..')
export const DATA_DIR = process.env.AICORE_DATA || path.join(ROOT, '.data', 'aicore')
const SCHEMA_DIR = path.join(ROOT, 'schema')

export async function open(dir = DATA_DIR, { migrate: run = true } = {}) {
  if (dir !== 'memory://') { mkdirSync(dir, { recursive: true }); lock(dir) }
  const db = new PGlite(dir === 'memory://' ? undefined : dir)
  await db.waitReady
  if (run) await migrate(db)
  if (dir !== 'memory://') { const close = db.close.bind(db); db.close = async () => { try { await close() } finally { unlock(dir) } } }
  return db
}

// PGlite is one process's database: a second process opening the same folder can hang or corrupt it. The store is
// locked while open (a file beside it with the process id); a lock left by a process that has ended is taken over.
const lockFile = (dir) => dir.replace(/\/+$/, '') + '.lock'
/** The process holding the store open, if any. */
export function inUse(dir = DATA_DIR) {
  const f = lockFile(dir); if (!existsSync(f)) return null
  const pid = Number(readFileSync(f, 'utf8').trim())
  try { if (pid && pid !== process.pid) { process.kill(pid, 0); return pid } } catch (e) { if (e.code === 'EPERM') return pid }
  return null
}
function lock(dir) {
  const f = lockFile(dir), pid = inUse(dir)
  if (pid) throw new Error(`AICore's store is open in another process (pid ${pid}, perhaps npm run watch). Stop it first, or wait for it to finish.`)
  writeFileSync(f, String(process.pid))
  process.once('exit', () => unlock(dir))
}
function unlock(dir) { try { const f = lockFile(dir); if (existsSync(f) && Number(readFileSync(f, 'utf8').trim()) === process.pid) rmSync(f) } catch (e) {} }

/** Applies every schema/NNN_*.sql not yet applied. Returns the names applied this time. */
export async function migrate(db) {
  await db.exec(`create table if not exists schema_migration (name text primary key, applied_at timestamptz not null default now())`)
  const done = new Set((await db.query('select name from schema_migration')).rows.map((r) => r.name))
  const files = readdirSync(SCHEMA_DIR).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort()
  const applied = []
  for (const f of files) {
    if (done.has(f)) continue
    const sql = readFileSync(path.join(SCHEMA_DIR, f), 'utf8')
    await db.transaction(async (tx) => {
      await tx.exec(sql)
      await tx.query('insert into schema_migration (name) values ($1)', [f])
    })
    applied.push(f)
  }
  return applied
}

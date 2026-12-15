// Writing into AICore: every row is upserted by its id. A row whose content hash is unchanged is left alone, so a
// re-run is cheap and its stats say what really changed. Version rows (brief_version, design_version, quote, bom) are
// written once: a later run that finds different content for the same version id records an issue and keeps the first.
import { createHash } from 'node:crypto'

/** JSON with sorted keys, so the same content always hashes the same. */
export function stable(v) {
  if (v === undefined) return 'null'
  if (v === null || typeof v !== 'object') return JSON.stringify(v)
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']'
  return '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'
}
export const hash = (v) => createHash('sha256').update(typeof v === 'string' ? v : stable(v)).digest('hex').slice(0, 20)

/** An id from parts: lower case, spaces and odd characters to '-', joined by ':'. */
export const idOf = (...parts) => parts.filter((p) => p !== null && p !== undefined && p !== '').map((p) => String(p).trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')).join(':')

const asParam = (v, json) => (v === undefined || v === null ? null : json ? JSON.stringify(v) : typeof v === 'object' && !(v instanceof Date) ? JSON.stringify(v) : v)

export class Loader {
  constructor(db, runId, source) { this.db = db; this.runId = runId; this.source = source; this.stats = new Map(); this.jsonCols = new Map() }
  /** The json and jsonb columns of a table: every value bound to one is JSON-encoded, a plain string included. */
  async jsonOf(tbl) {
    if (!this.jsonCols.has(tbl)) this.jsonCols.set(tbl, new Set((await this.db.query(`select column_name from information_schema.columns where table_name = $1 and data_type in ('json','jsonb')`, [tbl])).rows.map((r) => r.column_name)))
    return this.jsonCols.get(tbl)
  }
  stat(tbl, k, n = 1, src = this.source) { const key = `${src}|${tbl}`, s = this.stats.get(key) || { inserted: 0, updated: 0, unchanged: 0, skipped: 0, notes: new Set() }; s[k] += n; this.stats.set(key, s); return s }

  /**
   * Upserts one row by its id. row: plain columns; src_ref and raw are expected; src_hash is computed from the whole row
   * unless given. opts.immutable: a version row, written once. Returns 'inserted' | 'updated' | 'unchanged' | 'kept'.
   */
  async upsert(tbl, row, opts = {}) {
    const r = { ...row, src_system: row.src_system || this.source, run_id: this.runId }
    r.src_hash = row.src_hash || hash(row)                     // the whole row as the source gave it (raw included), not the run
    const prev = (await this.db.query(`select src_hash from ${tbl} where id = $1`, [r.id])).rows[0]
    if (prev && prev.src_hash === r.src_hash) { this.stat(tbl, 'unchanged', 1, r.src_system); return 'unchanged' }
    if (prev && opts.immutable) {
      this.stat(tbl, 'skipped', 1, r.src_system).notes.add('a version already loaded with other content was kept')
      await this.issue('warn', `${tbl} ${r.id}: the source now has different content for a version already loaded; the first is kept`, r.src_ref)
      return 'kept'
    }
    const J = await this.jsonOf(tbl), cols = Object.keys(r), vals = cols.map((c) => asParam(r[c], J.has(c)))
    const ph = cols.map((_, i) => `$${i + 1}`).join(', ')
    const set = cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ')
    await this.db.query(`insert into ${tbl} (${cols.join(', ')}) values (${ph}) on conflict (id) do update set ${set}`, vals)
    this.stat(tbl, prev ? 'updated' : 'inserted', 1, r.src_system)
    return prev ? 'updated' : 'inserted'
  }

  /** Replaces the child rows of one parent (the units of a design version, the lines of a quote) in one go. */
  async replaceChildren(tbl, parentCol, parentId, rows) {
    await this.db.query(`delete from ${tbl} where ${parentCol} = $1`, [parentId])
    const J = await this.jsonOf(tbl)
    for (const row of rows) {
      const r = { ...row, src_system: row.src_system || this.source, run_id: this.runId }
      const cols = Object.keys(r), vals = cols.map((c) => asParam(r[c], J.has(c)))
      await this.db.query(`insert into ${tbl} (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')})`, vals)
    }
    const bySrc = {}; for (const row of rows) { const s = row.src_system || this.source; bySrc[s] = (bySrc[s] || 0) + 1 }
    for (const [s, n] of Object.entries(bySrc)) this.stat(tbl, 'inserted', n, s)
  }

  /** Records that an AICore entity is known by another id in some system. */
  async ref(entity, entityId, system, kind, externalId) {
    if (externalId === null || externalId === undefined || externalId === '') return
    await this.db.query(`insert into external_ref (entity, entity_id, system, kind, external_id) values ($1,$2,$3,$4,$5)
      on conflict (system, kind, external_id) do update set entity = excluded.entity, entity_id = excluded.entity_id`, [entity, entityId, system, kind, String(externalId)])
  }

  /** Looks an entity up by an id it has elsewhere. */
  async find(system, kind, externalId) {
    const r = (await this.db.query('select entity_id from external_ref where system = $1 and kind = $2 and external_id = $3', [system, kind, String(externalId)])).rows[0]
    return r ? r.entity_id : null
  }

  async issue(level, message, srcRef = null) {
    await this.db.query('insert into ingest_issue (run_id, source, src_ref, level, message) values ($1,$2,$3,$4,$5)', [this.runId, this.source, srcRef, level, message])
  }

  async flush() {
    for (const [key, s] of this.stats) {
      const [src, tbl] = key.split('|')
      await this.db.query(`insert into ingest_stat (run_id, source, tbl, inserted, updated, unchanged, skipped, note) values ($1,$2,$3,$4,$5,$6,$7,$8)
        on conflict (run_id, source, tbl) do update set inserted = ingest_stat.inserted + excluded.inserted, updated = ingest_stat.updated + excluded.updated,
        unchanged = ingest_stat.unchanged + excluded.unchanged, skipped = ingest_stat.skipped + excluded.skipped, note = excluded.note`,
        [this.runId, src, tbl, s.inserted, s.updated, s.unchanged, s.skipped, [...s.notes].join('; ') || null])
    }
    this.stats.clear()
  }
}

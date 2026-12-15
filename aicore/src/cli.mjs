// AICore from the command line (run from AICore/):
//   npm run migrate                 apply new schema/ files
//   npm run ingest [-- <source>…]   read the apps into AICore (all sources, or the ones named); safe to run again
//   npm run rebuild                 start from an empty store, then ingest everything
//   npm run sync                    catch up with Homebook: re-read only the homes whose events changed (a reset's take-backs included)
//   npm run watch                   stay on Homebook's push stream and sync as events land (holds the store until Ctrl+C)
//   npm run status                  what is in the store, the last runs and their issues
//   npm run sql -- "select …"       a read-only query, printed as a table
//   npm run describe [-- <table>]   the schema with its comments (what an AI query reads to write SQL)
//   npm run record -- brief <customer code>             a customer's brief as an aicore.brief.v1 record (JSON)
//   npm run ask -- "which homes are over budget?"   a question in plain words: Claude writes read-only SQL, AICore runs it
//   npm run reprice [-- <₹ threshold>]   saved designs whose price moved on today's catalogue release (default ₹1,000)
//   npm run record -- design <design_version id|home code>   a design version as an aicore.design.v1 record (a home code: its latest)
import { rmSync } from 'node:fs'
import { open, DATA_DIR, inUse } from './db.mjs'
import { SOURCES, ingest } from './pipeline.mjs'
import { briefRecord, designRecord } from './records.mjs'
import { ask } from './ask.mjs'
import { syncOnce, watch } from './sync.mjs'

const [cmd = 'status', ...args] = process.argv.slice(2)

function table(rows, max = 60) {
  if (!rows.length) return '(no rows)'
  const cols = Object.keys(rows[0])
  const cell = (v) => { const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return s.length > max ? s.slice(0, max - 1) + '…' : s }
  const w = cols.map((c) => Math.max(c.length, ...rows.map((r) => cell(r[c]).length)))
  const line = (vals) => vals.map((v, i) => v.padEnd(w[i])).join('  ')
  return [line(cols), line(w.map((n) => '-'.repeat(n))), ...rows.map((r) => line(cols.map((c) => cell(r[c]))))].join('\n')
}

async function describe(db, only) {
  const t = await db.query(`select c.relname as tbl, case c.relkind when 'v' then 'view' else 'table' end as kind, obj_description(c.oid) as about
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r','v') and c.relname <> 'schema_migration'
    ${only ? 'and c.relname = $1' : ''} order by c.relkind, c.relname`, only ? [only] : [])
  for (const r of t.rows) {
    console.log(`\n${r.kind} ${r.tbl}${r.about ? ': ' + r.about : ''}`)
    const cols = await db.query(`select a.attname as col, format_type(a.atttypid, a.atttypmod) as type, col_description(a.attrelid, a.attnum) as about
      from pg_attribute a where a.attrelid = $1::regclass and a.attnum > 0 and not a.attisdropped order by a.attnum`, [r.tbl])
    for (const c of cols.rows) console.log(`  ${c.col.padEnd(22)} ${c.type.padEnd(26)} ${c.about || ''}`)
  }
}

async function status(db) {
  const counts = await db.query(`select relname as tbl, n_live_tup::int as rows from pg_stat_user_tables order by relname`)
  const exact = []
  for (const r of counts.rows) { if (r.tbl === 'schema_migration') continue; exact.push({ tbl: r.tbl, rows: (await db.query(`select count(*)::int as n from ${r.tbl}`)).rows[0].n }) }
  console.log(`AICore store: ${DATA_DIR}\n`)
  console.log(table(exact.filter((r) => r.rows > 0)))
  const runs = await db.query(`select id, status, to_char(started_at, 'DD Mon HH24:MI') as started, sources, error from ingest_run order by id desc limit 5`)
  console.log('\nLast runs\n' + table(runs.rows, 80))
  const last = runs.rows[0]
  if (last) {
    const st = await db.query(`select source, tbl, inserted, updated, unchanged, skipped from ingest_stat where run_id = $1 order by source, tbl`, [last.id])
    console.log(`\nRun ${last.id}, what changed\n` + table(st.rows))
    const iss = await db.query(`select level, source, count(*)::int as n, min(message) as example from ingest_issue where run_id = $1 group by level, source order by level, source`, [last.id])
    if (iss.rows.length) console.log('\nIssues\n' + table(iss.rows, 110))
  }
}

async function main() {
  if (cmd === 'rebuild') { const pid = inUse(); if (pid) throw new Error(`AICore's store is open in another process (pid ${pid}): stop it before a rebuild.`); rmSync(DATA_DIR, { recursive: true, force: true }); console.log(`Emptied ${DATA_DIR}`) }
  const db = await open()
  try {
    if (cmd === 'migrate') { console.log('Schema up to date.'); return }
    if (cmd === 'ingest' || cmd === 'rebuild') {
      const names = args.length ? args : Object.keys(SOURCES)
      const bad = names.filter((n) => !SOURCES[n]); if (bad.length) throw new Error(`No source ${bad.join(', ')}. Sources: ${Object.keys(SOURCES).join(', ')}`)
      const r = await ingest(db, names, { log: (s) => console.log(s) })
      console.log(`\nRun ${r.runId} ${r.status}.`); await status(db); return
    }
    if (cmd === 'status') return await status(db)
    if (cmd === 'sync') {
      const r = await syncOnce(db, { log: (s) => console.log(s) })
      console.log(r.homes.length ? `Synced: ${r.added} new event${r.added === 1 ? '' : 's'}, ${r.removed} taken back, ${r.changed} changed, ${r.homes.length} home${r.homes.length === 1 ? '' : 's'} re-read. Homebook event ${r.lastSeq}.` : `Up to date with Homebook (event ${r.lastSeq}).`)
      return
    }
    if (cmd === 'watch') {
      const stop = new AbortController(); process.once('SIGINT', () => { console.log('\nStopped watching.'); stop.abort() })
      await watch(db, { log: (s) => console.log(s), signal: stop.signal }); return
    }
    if (cmd === 'describe') return await describe(db, args[0])
    if (cmd === 'ask') {
      const q = args.join(' ').trim(); if (!q) throw new Error('npm run ask -- "a question about the homes, designs, briefs, catalogue…"')
      const r = await ask(db, q, { log: (s) => console.log(s) })
      console.log('\n' + r.answer); return
    }
    if (cmd === 'reprice') {
      const min = Number(args[0] || 1000)
      const r = await db.query(`select home_code, library, option_code as opt, kind, saved_release as saved_rel, current_release as now_rel, saved_payable_inr as saved, current_payable_inr as now, delta_inr as moved, delta_pct as pct, basis
        from v_reprice where abs(coalesce(delta_inr, 0)) >= $1 order by abs(delta_inr) desc`, [min])
      console.log(`Saved designs whose price moved by ₹${min.toLocaleString('en-IN')} or more on today's catalogue release (held: a locked quotation keeps its price; this is what a new one would cost)\n`)
      console.log(table(r.rows)); console.log(`(${r.rows.length} design version${r.rows.length === 1 ? '' : 's'})`); return
    }
    if (cmd === 'record') {
      const [kind, key] = args
      if (kind === 'brief' && key) return console.log(JSON.stringify(await briefRecord(db, key), null, 2))
      if (kind === 'design' && key) {
        let id = key
        if (!/^dv:/.test(key)) {   // a home code: its latest design version, the active option first
          const r = (await db.query(`select v.id from v_design_latest v join home h on h.id = v.home_id where lower(h.code) = lower($1) or h.id in (select entity_id from external_ref where entity = 'home' and lower(external_id) = lower($1)) order by v.is_active desc nulls last, v.saved_at desc nulls last limit 1`, [key])).rows[0]
          if (!r) throw new Error(`No design for ${key}`); id = r.id
        }
        return console.log(JSON.stringify(await designRecord(db, id), null, 2))
      }
      throw new Error('npm run record -- brief <customer code> | design <design_version id or home code>')
    }
    if (cmd === 'sql') {
      const q = args.join(' ').trim(); if (!q) throw new Error('npm run sql -- "select …"')
      if (!/^\s*(select|with|explain|table)\b/i.test(q)) throw new Error('Only read queries here (select, with, explain).')
      const r = await db.transaction(async (tx) => { await tx.exec('set transaction read only'); return tx.query(q) })
      console.log(table(r.rows)); console.log(`(${r.rows.length} row${r.rows.length === 1 ? '' : 's'})`); return
    }
    throw new Error(`Unknown command ${cmd}`)
  } finally { await db.close() }
}
main().catch((e) => { console.error(e.message || e); process.exit(1) })

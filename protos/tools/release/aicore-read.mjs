// The release gate's look into a throwaway AICore store (AICORE_DATA, never AICore's own): for each home code given, its
// Homebook quotes and the design engine's price of each design version, as JSON. Read-only.
//   AICORE_DATA=<dir> node tools/release/aicore-read.mjs Ben-T-3020000001 release-check-01 ...   (home codes, SpaceCraft home files)
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
if (!process.env.AICORE_DATA) { console.error('AICORE_DATA must name a throwaway store'); process.exit(2) }
const { open } = await import(pathToFileURL(path.join(ROOT, 'AICore/src/db.mjs')).href)
const db = await open(process.env.AICORE_DATA, { migrate: false })
try {
  const codes = process.argv.slice(2)
  const quotes = (await db.query(`select h.code, q.version_no, q.payable_inr, q.is_used from quote q join home h on h.id = q.home_id where h.code = any($1) order by h.code, q.version_no`, [codes])).rows
  // the engine's price of each SpaceCraft design version, by home code or SpaceCraft home file
  const priced = (await db.query(`select h.code, d.home_key, dv.kind, dv.version_no, dv.payable_inr as saved_inr, e.payable_inr from engine_price e join design_version dv on dv.id = e.design_version_id join design d on d.id = dv.design_id join home h on h.id = d.home_id where h.code = any($1) or d.home_key = any($1) order by d.home_key, dv.version_no`, [codes])).rows
  const issues = (await db.query(`select source, level, message from ingest_issue order by id`)).rows
  console.log(JSON.stringify({ quotes, priced, issues }))
} finally { await db.close() }

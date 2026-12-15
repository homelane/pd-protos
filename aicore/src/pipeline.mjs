// The pipeline: each source reads one app and writes AICore rows through a Loader. Sources run in this order, because
// later ones point at earlier ones (a design names its home, brief, plan and the SKUs of a catalogue release).
import { Loader } from './load.mjs'
import catalogue from './sources/catalogue.mjs'
import samples from './sources/samples.mjs'
import homebook from './sources/homebook.mjs'
import plans from './sources/plans.mjs'
import homes from './sources/homes.mjs'
import engine from './sources/engine.mjs'
import timeline from './sources/timeline.mjs'
import website from './sources/website.mjs'
import skucreator from './sources/skucreator.mjs'
import { consolidateBriefs } from './consolidate.mjs'

export const SOURCES = {
  catalogue,   // the SKU Creator release SpaceCraft runs on: SKUs, styles and their shades
  homebook,    // our order ledger: customers, homes, every event, the briefs and designs it holds (first: it owns its customers)
  samples,     // SpaceCraft's sample briefs (data/personas.js)
  plans,       // SpaceCraft's confirmed floor plans (v3 and v4 libraries): rooms and what each plan learned
  homes,       // SpaceCraft's saved homes (v3 and v4): designs, options, units, quotes
  engine,      // every SpaceCraft design priced by the single design engine on today's catalogue, with its BOM size
  timeline,    // Timeline's saved plans (its plan of record is a Homebook event)
  website,     // the website's lead steps and page events (no phone numbers)
  skucreator,  // SKU Creator over its API: versions and approval states, evidence, the approval trail, releases, the rate card
}

export async function ingest(db, names, { log = () => {}, only = {} } = {}) {
  const order = Object.keys(SOURCES).filter((n) => names.includes(n))
  const run = (await db.query(`insert into ingest_run (sources) values ($1) returning id`, [JSON.stringify(order)])).rows[0].id
  // worked out from what the sources wrote: the current brief per customer
  const briefs = async () => {
    const L = new Loader(db, run, 'aicore')
    const note = await db.transaction(async (tx) => { L.db = tx; const n = await consolidateBriefs(L); await L.flush(); return n })
    log(`  ${'briefs'.padEnd(10)} ${note}`)
  }
  try {
    for (const name of order) {
      // the engine opens each design with its customer's current brief: worked out before it runs, so a rebuild prices
      // as a later ingest does (21 Oct 2026: on a rebuild it had none yet, and priced designs without their customer)
      if (name === 'engine') await briefs()
      const src = SOURCES[name], t0 = Date.now()
      const L = new Loader(db, run, src.system)
      const note = await db.transaction(async (tx) => { L.db = tx; const n = await src.run(L, { log, only: only[name] || null }); await L.flush(); return n })
      log(`  ${name.padEnd(10)} ${note || 'done'} (${((Date.now() - t0) / 1000).toFixed(1)}s)`)
    }
    await briefs()                                                       // again, with what the later sources wrote
    await db.query(`update ingest_run set status = 'done', finished_at = now() where id = $1`, [run])
    return { runId: run, status: 'done' }
  } catch (e) {
    await db.query(`update ingest_run set status = 'failed', finished_at = now(), error = $2 where id = $1`, [run, String(e.stack || e).slice(0, 2000)])
    throw e
  }
}

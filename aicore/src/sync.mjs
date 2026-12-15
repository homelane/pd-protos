// Keeping AICore up with Homebook as it happens (16 Oct 2026), instead of a full read every time.
//   syncOnce: Homebook's live feed (every event, with its order of arrival) against what AICore holds: the homes with
//             a new event, an event Homebook took back (a journey reset, a restored save point), or an event whose
//             content changed under the same id (a save point from another day of the story) are re-read; then the
//             current briefs. A few seconds; nothing when nothing changed.
//   watch:    stays on Homebook's push stream (/api/stream) and syncs a moment after events land. It holds the store
//             open: other AICore commands wait until it stops (Ctrl+C).
import { ingest } from './pipeline.mjs'
import { HOMEBOOK_URL, redact, dropEvents, eventRef } from './sources/homebook.mjs'
import { stable } from './load.mjs'

async function live() {
  const r = await fetch(`${HOMEBOOK_URL}/api/events/live?since=0`, { signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`Homebook's live feed: ${r.status}`)
  return (await r.json()).events || []
}

/** One catch-up. Returns { homes, added, removed, lastSeq } (homes: the customer ids re-read). */
export async function syncOnce(db, { log = () => {} } = {}) {
  let feed
  try { feed = await live() } catch (e) { throw new Error(`Homebook is not answering at ${HOMEBOOK_URL} (${e.message})`) }
  const rows = (await db.query(`select id, customer_code, type, at, data from ledger_event where src_system = 'homebook'`)).rows
  const have = new Map(rows.map((r) => [r.id, r]))
  // what an event says, as AICore stores it (personal fields removed), so a stored event and a live one compare
  const sig = (type, at, data) => stable([type, new Date(at).toISOString(), redact(data || {})])
  const onBook = new Set(feed.map((e) => e.id)), homes = new Set(), stale = []
  let added = 0, removed = 0, changed = 0
  for (const e of feed) {
    const h = have.get(e.id)
    if (!h) { homes.add(e.order_id); added++ }
    else if (sig(e.type, e.at, e.data) !== sig(h.type, h.at, h.data)) { homes.add(e.order_id); stale.push(eventRef(h.customer_code, e.id)); changed++ }
  }
  for (const [id, r] of have) if (!onBook.has(id)) { homes.add(r.customer_code); removed++ }
  if (stale.length) await dropEvents(db, stale)                         // read again as Homebook has them now (versions are written once)
  const lastSeq = feed.reduce((m, e) => Math.max(m, Number(e.seq) || 0), 0)
  if (homes.size) {
    log(`  ${added} new event${added === 1 ? '' : 's'}, ${removed} taken back, ${changed} changed: re-reading ${[...homes].join(', ')}`)
    await ingest(db, ['homebook'], { log, only: { homebook: [...homes] } })
  }
  await db.query(`insert into sync_state (source, last_seq, last_at, events, note) values ('homebook', $1, now(), $2, $3)
    on conflict (source) do update set last_seq = excluded.last_seq, last_at = excluded.last_at, events = excluded.events, note = excluded.note`,
    [lastSeq, feed.length, homes.size ? `re-read ${homes.size} home${homes.size === 1 ? '' : 's'}` : 'up to date'])
  return { homes: [...homes], added, removed, changed, lastSeq }
}

/** Stays on Homebook's push stream; syncs a moment after each burst of events. Resolves when stopped. */
export async function watch(db, { log = () => {}, settleMs = 1500, signal } = {}) {
  let timer = null, running = false, again = false
  const run = async () => {
    if (running) { again = true; return }
    running = true
    try { const r = await syncOnce(db, { log }); if (r.homes.length) log(`${new Date().toLocaleTimeString('en-IN')}  synced ${r.homes.join(', ')} (Homebook event ${r.lastSeq})`) }
    catch (e) { log(`  sync failed: ${e.message}`) }
    running = false
    if (again) { again = false; run() }
  }
  const soon = () => { clearTimeout(timer); timer = setTimeout(run, settleMs) }
  await run()                                                            // catch up first
  for (;;) {
    if (signal && signal.aborted) return
    try {
      const r = await fetch(`${HOMEBOOK_URL}/api/stream`, { signal })
      if (!r.ok || !r.body) throw new Error(`stream ${r.status}`)
      log(`Watching Homebook at ${HOMEBOOK_URL} (Ctrl+C to stop)`)
      const dec = new TextDecoder(); let buf = ''
      for await (const chunk of r.body) {
        buf += dec.decode(chunk, { stream: true })
        let i
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2)
          const line = block.split('\n').find((l) => l.startsWith('data: ')); if (!line) continue
          let m; try { m = JSON.parse(line.slice(6)) } catch (e) { continue }
          if (m.kind === 'event' || m.kind === 'reset') soon()
        }
      }
    } catch (e) {
      if (signal && signal.aborted) return
      log(`  Homebook's stream dropped (${e.message}); trying again in 5 s`)
    }
    await new Promise((res) => setTimeout(res, 5000)); await run()     // anything missed while away
  }
}

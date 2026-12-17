// Roster's ledger service. One process: the book, the store, the core stub, the sync adapter, the API.
import { openDb } from './db.js'
import { DB, loadLive } from './book.js'
import { reconcile } from './core.js'
import { buildApp } from './app.js'

const SANDBOX = process.env.ROSTER_MODE === 'sandbox'
const PORT = Number(process.env.PORT || (SANDBOX ? 5280 : 5180))
const POLL_FAST_MS = Number(process.env.ROSTER_POLL_FAST || 2 * 60 * 1000)
const POLL_SLOW_MS = Number(process.env.ROSTER_POLL_SLOW || 60 * 60 * 1000)

const db = await openDb()
const t0 = Date.now()
const replay = await loadLive(db)
console.log(
  `book: ${DB.book.orders.length} homes · live events replayed: ${replay.replayed} on ${replay.homes} homes · ${((Date.now() - t0) / 1000).toFixed(1)}s`
)

const app = await buildApp(db)

setInterval(() => reconcile(db).catch((e) => console.warn('reconcile', e.message)), POLL_FAST_MS).unref()
setInterval(() => reconcile(db).catch((e) => console.warn('reconcile', e.message)), POLL_SLOW_MS).unref()

await app.listen({ port: PORT, host: '127.0.0.1' })
console.log(
  `Roster ledger on http://127.0.0.1:${PORT} · api: /api/health /api/events/live /api/events /api/orders · core: /core/orders /core/orders/:id/rows /core/push`
)

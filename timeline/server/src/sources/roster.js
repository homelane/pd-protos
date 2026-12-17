// The Roster quote source: customers and the quotes SpaceCraft published to Roster's ledger, with
// each home's real progress (actual dates, the quote booked, the move‑in that matters). Merged over
// another source (the mock store and uploads) so nothing Timeline did before goes away. Timeline's
// routes read synchronously, so this keeps a cache that refreshes before each request when stale.
import { actualsFromRoster, replacementFromRoster } from '../roster/map.js'

export function createRosterSource(url, fallback, { maxAgeMs = 5000 } = {}) {
  const customers = new Map() // lower(customerId) → record
  const quotes = new Map() // quoteUuid → quote
  let fetchedAt = 0
  let online = false
  let context = null // the context file Roster has adopted: its guidance, for the plan
  let today = null // Roster's own day: the sandbox clock, which only the launcher moves
  const get = (p) => fetch(`${url}${p}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${p} ${r.status}`))))

  async function refresh(force = false) {
    if (!force && Date.now() - fetchedAt < maxAgeMs) return online
    fetchedAt = Date.now()
    try {
      const list = (await get('/api/quotes')).quotes || []
      const ids = [...new Set(list.map((q) => q.customerId))]
      const next = new Map()
      for (const id of ids) {
        const s = await get(`/api/orders/${encodeURIComponent(id)}?full=1`)
        const mine = list.filter((q) => q.customerId === id)
        for (const m of mine) if (!quotes.has(m.quoteUuid)) quotes.set(m.quoteUuid, await get(`/api/quotes/${encodeURIComponent(m.quoteUuid)}`))
        const booked = s.quoteUsed ? mine.find((q) => q.version === s.quoteUsed) : null
        next.set(id.toLowerCase(), {
          customerId: id,
          name: s.customer && s.customer.name,
          property: { name: s.site.project, config: s.site.config, city: s.site.city },
          stage: s.status,
          stageLabel: `${s.statusLabel} · from Roster`,
          moveInDate: s.dateDriver && s.dateDriver.by ? String(s.dateDriver.by).slice(0, 10) : null,
          moveInReason: s.dateDriver ? s.dateDriver.label || s.dateDriver.kind : null,
          bookedQuoteUuid: booked ? booked.quoteUuid : null,
          actuals: actualsFromRoster(s),
          replacement: replacementFromRoster(s),
          comparisonOpen: !(s.tasks && s.tasks.ready_to_produce && s.tasks.ready_to_produce.actual),
          quotes: mine.map((q) => ({ quoteUuid: q.quoteUuid, versionLabel: q.versionLabel, createdAt: q.createdAt, source: 'roster', finalQuoteValue: q.finalQuoteValue, priceVersion: 'HL 2026.10', validTill: null, rooms: (quotes.get(q.quoteUuid) || { rooms: [] }).rooms.length, booked: booked ? booked.quoteUuid === q.quoteUuid : false })),
          roster: true,
        })
      }
      try {
        const c = await get('/api/context')
        context = c.adopted ? { version: c.adopted.version, guidance: c.adopted.guidance, decidedAt: c.adopted.decidedAt } : null
      } catch (e) {
        context = null
      }
      try {
        const h = await get('/api/health')
        today = h && h.today ? String(h.today).slice(0, 10) : null
      } catch (e) {
        today = null
      }
      customers.clear()
      for (const [k, v] of next) customers.set(k, v)
      online = true
    } catch (e) {
      online = false
    }
    return online
  }

  return {
    refresh,
    get online() { return online },
    context() { return online ? context : null },
    today() { return online ? today : null },
    url,
    searchCustomers(query = '') {
      const s = String(query).trim().toLowerCase()
      const mine = [...customers.values()].filter((c) => !s || c.customerId.toLowerCase().includes(s) || (c.name || '').toLowerCase().includes(s) || (c.property.name || '').toLowerCase().includes(s)).map(({ actuals, quotes: qs, ...rest }) => ({ ...rest, quoteCount: qs.length }))
      return [...mine, ...fallback.searchCustomers(query).filter((c) => !customers.has(c.customerId.toLowerCase()))]
    },
    getCustomer(customerId) { return customers.get(String(customerId).toLowerCase()) || fallback.getCustomer(customerId) },
    getQuote(quoteUuid) { return quotes.get(quoteUuid) || fallback.getQuote(quoteUuid) },
    addUpload: (...a) => fallback.addUpload(...a),
  }
}

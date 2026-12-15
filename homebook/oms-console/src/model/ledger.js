// The event ledger. Append only. Everything else is derived from it.
// Event: { id, at: Date, orderId, actor: { kind, ref, name }, type, data, reason }
// Authored events use 'YYYY-MM-DD' strings and actor shorthands like
// 'sys:salesforce', 'role:project_manager', 'customer'; normalise() fixes both.
export function normaliseEvent(raw, orderId, seq) {
  const at = raw.at instanceof Date ? raw.at : new Date(raw.at + (raw.at.length === 10 ? 'T09:00:00' : ''))
  let actor = raw.actor
  if (typeof actor === 'string') {
    if (actor === 'customer') actor = { kind: 'customer', ref: 'customer' }
    else if (actor.startsWith('sys:')) actor = { kind: 'system', ref: actor.slice(4) }
    else if (actor.startsWith('role:')) actor = { kind: 'person', ref: actor.slice(5) }
    else actor = { kind: 'person', ref: actor }
  }
  return {
    // an event that arrives with an id keeps it: the service stores live events by id and replays them
    id: typeof raw.id === 'string' && raw.id ? raw.id : `${orderId}-${String(seq).padStart(4, '0')}`,
    at,
    orderId,
    actor,
    type: raw.type,
    data: raw.data || {},
    reason: raw.reason || null,
  }
}

export function createLedger() {
  const events = []
  const byOrder = new Map() // orderId -> { list, sorted }: the index that keeps a 1,300‑home book linear, not quadratic
  return {
    append(raw, orderId) {
      const e = normaliseEvent(raw, orderId, events.length + 1)
      events.push(e)
      let b = byOrder.get(orderId)
      if (!b) {
        b = { list: [], sorted: true }
        byOrder.set(orderId, b)
      }
      if (b.list.length && b.list[b.list.length - 1].at > e.at) b.sorted = false
      b.list.push(e)
      return e
    },
    appendAll(list, orderId) {
      list.forEach((r) => this.append(r, orderId))
    },
    all() {
      return events.slice().sort((a, b) => a.at - b.at)
    },
    forOrder(orderId) {
      const b = byOrder.get(orderId)
      if (!b) return []
      if (!b.sorted) {
        b.list.sort((a, c) => a.at - c.at)
        b.sorted = true
      }
      return b.list.slice()
    },
    asOf(orderId, date) {
      return this.forOrder(orderId).filter((e) => e.at <= date)
    },
    orderIds() {
      return [...byOrder.keys()]
    },
  }
}

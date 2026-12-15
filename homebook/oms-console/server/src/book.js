// The book in the service: the same model the browser runs, built once at start from the seed and
// the live events, then kept current as events arrive. Everything the API serves reads from here.
// Every event carries the app that wrote it (actor.app), and an id; an id already on the ledger is
// never applied twice. After each append the rules engine looks at what arrived and may respond.
import { EventEmitter } from 'node:events'
import { initDb, appendEvent as appendChecked, scopedStates, getOrderSync, listOrders, rederive, clockToday } from '../../src/lib/api.js'
import { EVENT_TYPES } from '../../src/model/vocab.js'
import { appForSource } from '../../src/lib/apps.js'
import { scopeFor } from '../../src/lib/scope.js'
import { liveEvents, insertEvent } from './db.js'

export const DB = initDb()
// Every stored event is pushed here as it lands; the stream route sends it to every open screen.
export const BUS = new EventEmitter()
BUS.setMaxListeners(100)
const pushRow = (stored, orderId, source, seq) =>
  BUS.emit('push', {
    kind: 'event',
    row: {
      seq,
      id: stored.id,
      order_id: orderId,
      at: stored.at,
      type: stored.type,
      actor: stored.actor,
      data: stored.data,
      reason: stored.reason || null,
      source,
    },
  })
// 'role:planner', 'sys:spacecraft', 'customer' or an object: the ledger's actor shape either way
export function actorOf(a, source) {
  if (!a) return { kind: 'system', ref: source }
  if (typeof a !== 'string') return a
  if (a === 'customer') return { kind: 'customer', ref: 'customer' }
  if (a.startsWith('sys:')) return { kind: 'system', ref: a.slice(4) }
  if (a.startsWith('role:')) return { kind: 'person', ref: a.slice(5) }
  return { kind: 'person', ref: a }
}
let reactor = null
export const setReactor = (fn) => (reactor = fn)
const pad = (n) => String(n).padStart(2, '0')
export const modelNow = () => {
  const n = new Date()
  return new Date(`${clockToday()}T${pad(n.getHours())}:${pad(n.getMinutes())}:${pad(n.getSeconds())}`)
}
// The model day's time for a home's next event: never before its last one that day. The sandbox keeps a fixed day across
// sessions, so a morning's event would otherwise sort before last night's (the pages stamp theirs the same way).
const modelNowFor = (orderId) => {
  const now = modelNow()
  const list = orderId && DB.ledger ? DB.ledger.forOrder(orderId) : []
  const last = list.length ? list[list.length - 1].at : null
  if (!last || last < now) return now
  const next = new Date(last.getTime() + 1000)
  const sameDay = (x) => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}` === clockToday()
  return sameDay(last) && sameDay(next) ? next : now
}

// Replay every live event from the store onto the seed, then rederive the homes they touched.
export async function loadLive(db) {
  const rows = await liveEvents(db, 0)
  const touched = new Set()
  for (const r of rows) {
    if (DB.seen.has(r.id)) continue
    const raw = {
      id: r.id,
      at: new Date(r.at),
      type: r.type,
      actor: { ...r.actor, app: r.actor.app || appForSource(r.source) },
      data: r.data,
      reason: r.reason,
    }
    try {
      const e = DB.ledger.append(raw, r.order_id)
      DB.seen.add(e.id)
      touched.add(r.order_id)
    } catch (e) {
      console.warn('replay skipped', r.id, e.message)
    }
  }
  for (const id of touched) rederive(id)
  return { replayed: rows.length, homes: touched.size }
}

// A person's action, through the edit layer: who may, in which phase, what it needs. Persisted on success.
// `at` is honoured for history being imported; a live action happens now.
export async function appendAction(db, { orderId, actionId, params, actor, source = 'api', id = null, at = null }) {
  if (id && DB.seen.has(id)) return { ok: true, duplicate: true }
  if (!DB.book.byId[orderId]) return { ok: false, reason: 'no such home' }
  const r = appendChecked(orderId, actionId, params || {}, actor, {
    id: id || undefined,
    fromService: true,
    at: at || undefined,
    app: appForSource(source),
  })
  if (!r.ok) return r
  const seq = await insertEvent(db, r.event, orderId, source)
  pushRow(r.event, orderId, source, seq)
  if (reactor) await reactor(db, orderId, r.event)
  return { ok: true, seq, event: r.event, changed: r.changed }
}
// A system's fact: a mini‑app or the sync adapter writing an event it is the source for. Type must be in the vocabulary.
export async function appendRaw(db, { orderId, event, source }) {
  if (!EVENT_TYPES[event.type]) return { ok: false, reason: `unknown event type ${event.type}` }
  if (event.id && DB.seen.has(event.id)) return { ok: true, duplicate: true }
  if (!DB.book.byId[orderId] && event.type !== 'order.created')
    return { ok: false, reason: 'no such home; a home starts with order.created' }
  const actor = { ...actorOf(event.actor, source), app: appForSource(source) }
  const raw = { ...event, at: event.at ? new Date(event.at) : modelNowFor(orderId), actor }
  const stored = DB.ledger.append(raw, orderId)
  DB.seen.add(stored.id)
  const seq = await insertEvent(db, stored, orderId, source)
  const state = rederive(orderId)
  pushRow(stored, orderId, source, seq)
  if (reactor) await reactor(db, orderId, stored)
  return { ok: true, seq, event: stored, state }
}
export const scope = (persona = 'leadership', brand = 'homelane') => scopeFor(persona, brand)
export { scopedStates, getOrderSync, listOrders, rederive }

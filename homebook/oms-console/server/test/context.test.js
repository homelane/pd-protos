// The context file on a throwaway store: nothing to learn from an empty ledger; a version learnt from the
// homes on it; adoption needs a person; the adopted file is written out and changes the rules; a home that
// books afterwards gets the lessons that apply to it on its trail; learning again proposes the next version.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const dir = mkdtempSync(path.join(tmpdir(), 'roster-context-'))
process.env.ROSTER_DATA = path.join(dir, 'pg')
process.env.ROSTER_CONTEXT = path.join(dir, 'context')
const { openDb } = await import('../src/db.js')
const { loadLive } = await import('../src/book.js')
const { buildApp } = await import('../src/app.js')
const { GUIDANCE } = await import('../../src/model/planning.js')
const db = await openDb()
await loadLive(db)
const app = await buildApp(db)
const post = (url, payload) => app.inject({ method: 'POST', url, payload }).then((r) => ({ status: r.statusCode, ...r.json() }))
const get = (url) => app.inject({ method: 'GET', url }).then((r) => r.json())

const MATERIALS =
  'Carcass: BWR Plywood, Frosty White · Fronts: Chalk Board (Laminate) · Soft-close concealed hinge with plate x4, Minifix cam + bolt 15 mm, Wooden dowel 8 x 30 mm x16, Shelf support pin 5 mm x4'
const LOFT =
  'Carcass: BWR Plywood, Frosty White · Fronts: Chalk Board (Laminate) · Soft-close concealed hinge with plate x4, Minifix cam + bolt 15 mm, Bar handle up to 160 mm x2'
async function bookHome(id, day) {
  const sys = (type, at, data, source) => post('/api/events', { orderId: id, source, event: { type, at, actor: `sys:${source}`, data } })
  await sys(
    'order.created',
    `${day}T10:00:00`,
    {
      customerId: id,
      orderId: `8${id.slice(-10)}`,
      brand: 'homelane',
      customer: { name: id },
      site: { project: 'Test site', city: 'Bengaluru', config: '2 BHK' },
      lead: { source: 'Website' },
    },
    'salesforce'
  )
  const modules = [
    {
      code: 'B2S-800',
      label: 'Base Cabinet 2 Shutter, 800 wide',
      group: 'Base',
      w: 800,
      h: 820,
      d: 603,
      qty: 2,
      price: 32900,
      materials: MATERIALS,
    },
    {
      code: 'LF-750',
      label: 'Loft Frame and Shutter-2S, 750 wide',
      group: 'Loft',
      w: 750,
      h: 660,
      d: 373,
      qty: 2,
      price: 6293,
      materials: LOFT,
    },
  ]
  await sys('design.version', `${day}T11:00:00`, { version: 1, rooms: [{ room: 'Kitchen', modules }] }, 'spacecraft')
  const list = 32900 * 2 + 6293 * 2
  const cat = (l, d) => ({ list: l, payable: Math.round(l * (1 - d)), discountPct: d })
  await sys(
    'quote.version',
    `${day}T12:00:00`,
    {
      version: 1,
      value: Math.round(list * 0.75),
      status: 'emailed',
      quote: {
        quoteUuid: `q-${id}`,
        summary: {
          categories: {
            modules: cat(list, 0.25),
            appliances: cat(0, 0),
            services: cat(0, 0),
            furniture: cat(0, 0),
            designFee: cat(7000, 0),
          },
        },
      },
    },
    'spacecraft'
  )
  return sys('order.booked', `${day}T15:00:00`, { value: Math.round(list * 0.75) }, 'salesforce')
}

test('nothing to learn from an empty ledger', async () => {
  const r = await post('/api/context/learn', { by: 'Test' })
  assert.equal(r.status, 422)
})

test('a version is learnt from the homes on the ledger and waits for a person', async () => {
  await bookHome('Ben-T-3029990011', '2026-08-01')
  await bookHome('Ben-T-3029990012', '2026-08-03')
  const r = await post('/api/context/learn', { by: 'Test' })
  assert.equal(r.ok, true)
  assert.equal(r.version, 1)
  const st = await get('/api/context')
  assert.equal(st.adopted, null)
  assert.equal(st.latest.status, 'proposed')
  assert.deepEqual(st.latest.basis.homes, ['Ben-T-3029990011', 'Ben-T-3029990012'])
  const loft = st.latest.body.lessons.find((l) => l.id === 'margin.small_modules')
  assert.ok(loft, 'the loft that loses money in both homes is a lesson')
  assert.deepEqual(loft.evidence, ['Ben-T-3029990011', 'Ben-T-3029990012'])
})

test('adoption needs a person; the adopted file is written out and the rules read it', async () => {
  const no = await post('/api/context/adopt', { version: 1 })
  assert.equal(no.status, 422)
  const r = await post('/api/context/adopt', { version: 1, by: 'Leadership (test)', lessons: ['margin.small_modules', 'margin.headroom'] })
  assert.equal(r.ok, true)
  assert.equal(GUIDANCE.version, 1)
  assert.ok(GUIDANCE.priceReview.some((x) => x.label === 'Loft Frame and Shutter-2S'))
  const file = path.join(process.env.ROSTER_CONTEXT, 'ROSTER-CONTEXT.md')
  assert.ok(existsSync(file))
  assert.match(readFileSync(file, 'utf8'), /Version 1 adopted .* by Leadership \(test\)/)
})

test('a home that books afterwards gets the lessons that apply to it, once', async () => {
  await bookHome('Ben-T-3029990013', '2026-08-05')
  const ev = (await get('/api/orders/Ben-T-3029990013/events')).events
  const applied = ev.filter((e) => e.type === 'context.applied')
  assert.equal(applied.length, 1)
  assert.equal(applied[0].data.version, 1)
  assert.ok(applied[0].data.items.some((x) => /Under price review in this design: Loft Frame and Shutter-2S/.test(x.text)))
  const before = (await get('/api/orders/Ben-T-3029990011/events')).events
  assert.equal(before.filter((e) => e.type === 'context.applied').length, 0, 'homes booked before adoption are not rewritten')
})

test('learning again proposes the next version; the adopted one stays until a person decides', async () => {
  const r = await post('/api/context/learn', { by: 'Test' })
  assert.equal(r.version, 2)
  const st = await get('/api/context')
  assert.equal(st.adopted.version, 1)
  assert.equal(st.latest.version, 2)
  assert.equal(st.latest.basis.homes.length, 3)
  assert.equal(st.history.length, 2)
})

test('a wrong entry on a trail is corrected by a new row that names it, once', async () => {
  const ID = 'Ben-T-3029990013'
  const first = (await get(`/api/orders/${ID}/events`)).events.find((e) => e.type === 'context.applied')
  const none = await post('/api/context/recheck', { by: 'Test' })
  assert.deepEqual(none.corrected, [], 'nothing to correct while the trail matches the adopted version')
  const wrong = await post('/api/events', {
    orderId: ID,
    source: 'rules',
    event: { type: 'context.applied', actor: 'sys:rules', data: { version: 1, items: [...first.data.items, { lesson: 'plan.installation', text: 'Timeline float of 2 days before installation' }] } },
  })
  assert.equal(wrong.ok, true)
  const r = await post('/api/context/recheck', { by: 'Test' })
  assert.equal(r.corrected.length, 1)
  assert.equal(r.corrected[0].corrects, wrong.event.id)
  assert.deepEqual(r.corrected[0].dropped, ['Timeline float of 2 days before installation'])
  const ev = (await get(`/api/orders/${ID}/events`)).events.filter((e) => e.type === 'context.applied')
  assert.equal(ev.length, 3, 'nothing edited: the first entry, the wrong one and the correction')
  assert.equal(ev[2].data.corrects, wrong.event.id)
  const again = await post('/api/context/recheck', { by: 'Test' })
  assert.deepEqual(again.corrected, [])
})

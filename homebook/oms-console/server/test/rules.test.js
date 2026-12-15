// The rules engine on a throwaway store: the facts that trigger a decision raise the proposal; the
// team's decision makes the core record the assignment and the next proposal follow; the wrong team
// is refused; a vendor decision assigns the service.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const dir = mkdtempSync(path.join(tmpdir(), 'roster-rules-'))
process.env.ROSTER_DATA = dir
process.env.ROSTER_FILES = path.join(path.dirname(dir), `${path.basename(dir)}-files`)
const { openDb } = await import('../src/db.js')
const { loadLive } = await import('../src/book.js')
const { buildApp } = await import('../src/app.js')
const db = await openDb()
await loadLive(db)
const app = await buildApp(db)
const post = (url, payload) => app.inject({ method: 'POST', url, payload }).then((r) => ({ status: r.statusCode, ...r.json() }))
const home = (id) => app.inject({ method: 'GET', url: `/api/orders/${id}?full=1` }).then((r) => r.json())
const ID = 'Ben-T-3029990001'
const sys = (type, at, data, source) => post('/api/events', { orderId: ID, source, event: { type, at, actor: `sys:${source}`, data } })

test('a new home, booked, reaches R2P: the rules propose the factory', async () => {
  await sys(
    'order.created',
    '2026-08-01T10:00:00',
    {
      customerId: ID,
      orderId: '86299990001',
      brand: 'homelane',
      customer: { name: 'Test Home' },
      site: { project: 'Test Towers', city: 'Bengaluru', config: '2 BHK' },
      lead: { source: 'Website' },
    },
    'salesforce'
  )
  await sys('order.booked', '2026-08-02T10:00:00', { value: 800000 }, 'salesforce')
  await sys('plan.set', '2026-08-02T11:00:00', { by: 'timeline', tasks: [['ready_to_produce', '2026-09-10'], ['factory_assigned', '2026-09-11'], ['received_files', '2026-09-12'], ['reviewed_files', '2026-09-14'], ['production_start', '2026-09-17'], ['produced', '2026-10-01'], ['dispatch', '2026-10-03'], ['deliver_at_site', '2026-10-05'], ['installation', '2026-10-15'], ['handover', '2026-10-24']].map(([id, planned]) => ({ id, planned })) }, 'timeline')
  const r = await post('/core/push', {
    orderId: ID,
    table: 'plan',
    row: { task: 'ready_to_produce', actual: '2026-09-10', at: '2026-09-10T11:00:00' },
    by: 'design qc',
  })
  assert.equal(r.ok, true)
  const p = (await home(ID)).proposals.find((x) => x.id === 'PR-0001-F')
  assert.ok(p, 'factory proposal raised')
  assert.equal(p.status, 'pending')
  assert.equal(p.team, 'control_tower')
  assert.equal(p.label, 'Bommasandra Unit')
})

test('only the owning team decides; its decision assigns the factory and proposes the slot', async () => {
  const no = await post('/api/events', {
    orderId: ID,
    actionId: 'confirm_proposal',
    params: { id: 'PR-0001-F' },
    actor: { persona: 'hds', role: 'hds', name: 'HDS' },
  })
  assert.equal(no.status, 422)
  const ok = await post('/api/events', {
    orderId: ID,
    actionId: 'confirm_proposal',
    params: { id: 'PR-0001-F' },
    actor: { persona: 'control_tower', role: 'control_tower', name: 'Control Tower' },
    source: 'planning',
  })
  assert.equal(ok.ok, true)
  const s = await home(ID)
  assert.equal(s.factory.primary, 'Bommasandra Unit')
  assert.ok(s.tasks.factory_assigned.actual, 'factory_assigned recorded by the core')
  const slot = s.proposals.find((x) => x.id === 'PR-0001-S')
  assert.ok(slot && slot.status === 'pending', 'slot proposed after the factory decision')
})

test('a changed slot becomes the expected production start, with the reason', async () => {
  const r = await post('/api/events', {
    orderId: ID,
    actionId: 'change_proposal',
    params: { id: 'PR-0001-S', value: '2026-09-22', reason: 'Edge band shade short that week' },
    actor: { persona: 'control_tower', role: 'control_tower', name: 'Control Tower' },
    source: 'planning',
  })
  assert.equal(r.ok, true)
  const s = await home(ID)
  const d = new Date(s.tasks.production_start.expected)
  const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  assert.equal(local, '2026-09-22')
  assert.equal(s.proposals.find((x) => x.id === 'PR-0001-S').changeReason, 'Edge band shade short that week')
})

test('a locked quote sends the booking link; the customer pays 10% and the home is booked, with its design team', async () => {
  const B = 'Ben-T-3020000099'
  const ev = (type, at, data, source, extra = {}) =>
    post('/api/events', { orderId: B, source, event: { type, at, actor: `sys:${source}`, data }, ...extra })
  await ev('order.created', '2026-09-01T10:00:00', { customerId: B, orderId: '86299990099', brand: 'homelane', customer: { name: B }, site: { project: 'Test site', city: 'Bengaluru', config: '3 BHK' }, lead: { source: 'Website' } }, 'salesforce')
  await ev('appointment.booked', '2026-09-01T11:00:00', { at: '2026-09-03T11:00:00', with: 'V. Sen' }, 'salesforce')
  // SpaceCraft's quote: 1,000,000 ex GST, modular 80% of it
  await ev('quote.version', '2026-09-05T10:00:00', { version: 1, designVersion: 1, value: 1000000, status: 'emailed', quote: { woodwork: { payable: 944000 }, summary: { payable: 1180000 } } }, 'spacecraft')
  await ev('quote.used', '2026-09-05T10:00:00', { version: 1 }, 'spacecraft')
  let s = await home(B)
  assert.deepEqual(s.milestones.map((m) => m.id), ['booking', 'a2', 'pre_production', 'balance'])
  const due = Object.fromEntries(s.milestones.map((m) => [m.id, m.amountDue]))
  assert.deepEqual(due, { booking: 100000, a2: 100000, pre_production: 400000, balance: 400000 }, 'modular 10/20/50/100, services 10/20/100/100')
  const ask = s.customerActions.find((a) => a.kind === 'pay')
  assert.ok(ask && ask.milestoneId === 'booking' && ask.amount === 100000, 'the customer is asked to book')
  const paid = await post('/api/events', {
    orderId: B,
    actionId: 'customer_pay',
    params: { milestoneId: 'booking', amount: '100000', method: 'UPI' },
    actor: { persona: 'customer', role: 'customer', name: B },
    source: 'customer',
  })
  assert.equal(paid.ok, true, paid.reason)
  s = await home(B)
  assert.ok(s.bookedAt, 'booked')
  assert.equal(s.value, 1000000)
  assert.equal(s.stakeholders.designer_1.name, 'V. Sen')
  assert.equal(s.stakeholders.community_manager.name, 'P. Naidu')
  assert.ok(!s.gates.site_measurement || s.gates.site_measurement.cleared, 'the booking covers measurement')
})

test('a service ordered gets a vendor proposal; HDS decides; the service is assigned', async () => {
  await sys(
    'service.ordered',
    '2026-09-10T12:00:00',
    { id: 'SVC', kind: 'false_ceiling', label: 'False ceiling', when: 'before_install' },
    'orderwise'
  )
  let s = await home(ID)
  const p = s.proposals.find((x) => x.id === 'PR-0001-V1')
  assert.ok(p && p.team === 'hds')
  const ok = await post('/api/events', {
    orderId: ID,
    actionId: 'change_proposal',
    params: { id: 'PR-0001-V1', value: 'Nova Ceilings', reason: 'Customer’s society knows them' },
    actor: { persona: 'hds', role: 'hds', name: 'HDS' },
    source: 'planning',
  })
  assert.equal(ok.ok, true)
  s = await home(ID)
  assert.equal(s.services.find((x) => x.id === 'SVC').vendor, 'Nova Ceilings')
  await app.close()
  await db.close()
  rmSync(dir, { recursive: true, force: true })
})

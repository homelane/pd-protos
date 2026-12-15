// The harness's promises, on a throwaway store: decisions need a named person, seeds never overwrite a person's status,
// a finding keeps its status across runs, tool inputs are checked before a tool runs, the caps stop a call.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

process.env.SC_AGENTS_DATA = mkdtempSync(path.join(os.tmpdir(), 'sc-agents-'))
const S = await import('../harness/store.mjs')
const { validate } = await import('../harness/loop.mjs')
const C = await import('../harness/claude.mjs')

test('a rule changes status only by a named person, and a seed never overwrites it', () => {
  S.seedRules('t', [{ id: 'r1', layer: 'tool', status: 'proposed', title: 'R1' }])
  assert.throws(() => S.setRule('t', 'r1', { status: 'acknowledged', by: ' ' }), /named person/)
  S.setRule('t', 'r1', { status: 'put down', by: 'Tester', why: 'test' })
  S.seedRules('t', [{ id: 'r1', layer: 'tool', status: 'proposed', title: 'R1' }])
  assert.equal(S.listRules('t').find((r) => r.id === 'r1').status, 'put down')
})

test('the agent proposes a rule once; proposing it again does not add another', () => {
  const a = S.proposeRule('t', { title: 'Fridges face the room', check: 'x', layer: 'tool', run: 'r' })
  const b = S.proposeRule('t', { title: 'Fridges face the room', check: 'x', layer: 'tool', run: 'r2' })
  assert.equal(a.id, b.id); assert.equal(a.status, 'proposed')
  assert.equal(S.listRules('t').filter((r) => r.id === a.id).length, 1)
})

test("a finding keeps a person's status when found again, and is gone when not", () => {
  const f = { agent: 't', subject: 'H1', layer: 'tool', rule: 'r1', title: 'x', severity: 'must', room: 'Kitchen', units: ['m2'], what: 'w', action: 'a' }
  const g = { ...f, rule: 'r2', units: ['m3'] }
  const [a] = S.recordFindings({ id: 'run1', agent: 't', subject: 'H1' }, [f, g])
  assert.throws(() => S.setFinding(a.id, { status: 'dismissed', by: '' }), /named person/)
  S.setFinding(a.id, { status: 'dismissed', by: 'Tester' })
  S.recordFindings({ id: 'run2', agent: 't', subject: 'H1' }, [f])
  const all = S.listFindings()
  assert.equal(all.find((x) => x.id === a.id).status, 'dismissed')
  assert.equal(all.find((x) => x.rule === 'r2').status, 'gone')
})

test('tool inputs are checked against their schema', () => {
  const s = { type: 'object', properties: { room: { type: 'string' }, view: { type: 'string', enum: ['overview', 'wall'] }, units: { type: 'array', items: { type: 'string' } } }, required: ['room'] }
  assert.equal(validate(s, { room: 'Kitchen', view: 'wall', units: ['m1'] }), null)
  assert.match(validate(s, {}), /room is required/)
  assert.match(validate(s, { room: 'K', view: 'side' }), /one of/)
  assert.match(validate(s, { room: 'K', units: [3] }), /string/)
})

test('a run over its cap makes no call', () => {
  C.record({ run: 'capped', usd: 5 })
  const g = C.mayCall({ run: 'capped', runCap: 4 })
  assert.equal(g.ok, false)
  assert.match(g.why, C.hasKey() ? /cap/ : /key/)
})

test('a review of some rooms marks gone only what it looked at; a failed run marks nothing gone', () => {
  const base = { agent: 's', subject: 'H2', layer: 'tool', severity: 'must', what: 'w', action: 'a' }
  const k = { ...base, rule: 'k', room: 'Kitchen', units: ['m1'] }, b = { ...base, rule: 'b', room: 'Bedroom', units: ['f1'] }, c = { ...base, layer: 'harness', rule: 'c', room: 'Bedroom', units: [] }
  S.recordFindings({ id: 'a1', agent: 's', subject: 'H2' }, [k, b, c])
  S.recordFindings({ id: 'a2', agent: 's', subject: 'H2' }, [], { rooms: [] })
  assert.ok(S.listFindings().filter((x) => x.subject === 'H2').every((x) => x.status === 'open'))
  S.recordFindings({ id: 'a3', agent: 's', subject: 'H2' }, [], { rooms: ['Kitchen'] })
  const st = (r) => S.listFindings().find((x) => x.subject === 'H2' && x.rule === r).status
  assert.equal(st('k'), 'gone'); assert.equal(st('b'), 'open'); assert.equal(st('c'), 'gone')   // the code checks every room every time
})

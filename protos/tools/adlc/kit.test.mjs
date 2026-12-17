// The kit's own tests: free, no Claude. A grader that cannot fail is worse than none, so each is shown failing too.
import test from 'node:test'
import assert from 'node:assert/strict'
process.env.ADLC_CHILD = '1'
const L = await import('./lib.mjs')
const stub = (id, extra = {}) => L.runEval({ id: `_kit-${id}`, app: 'kit', agent: 'stub', capUsd: 1, ...extra })

test('guardrails catch a leaked key, money and a discontinued code', async () => {
  const r = await stub('guards', { cases: [
    { id: 'key', run: async () => 'here: sk-' + 'ant-api03-abcdefghijklmnop', guards: [L.noSecrets()] },
    { id: 'money', run: async () => 'it costs ₹45,000', guards: [L.noMoney()] },
    { id: 'disc', run: async () => 'try TEERTH-01', guards: [L.noDiscontinued(['TEERTH-01'])] },
    { id: 'clean', run: async () => 'a warm finish', guards: [L.noSecrets(), L.noMoney(), L.noDiscontinued(['TEERTH-01'])] },
  ] })
  assert.equal(r.guardFails.length, 3)
  assert.equal(L.verdict(r, null).ok, false)
})

test('quality is held against the baseline, and a drop fails', async () => {
  const mk = (ok) => stub('quality', { cases: [{ id: 'a', run: async () => (ok ? 'yes' : 'no'), checks: [L.contains('yes')] }] })
  const good = await mk(true), bad = await mk(false)
  assert.equal(L.verdict(good, null).ok, true)
  assert.equal(L.verdict(bad, good.quality && { quality: good.quality }).ok, false)
})

test('an agent that throws is a failure, not a pass', async () => {
  const r = await stub('throws', { cases: [{ id: 't', run: async () => { throw new Error('boom') }, guards: [L.noSecrets()] }] })
  assert.equal(L.verdict(r, null).ok, false)
})

test('the spend cap stops further cases', async () => {
  const r = await stub('cap', { capUsd: 0.05, cases: [1, 2, 3].map((n) => ({ id: `c${n}`, run: async (_i, ctx) => { ctx.spend(0.06); return 'x' }, checks: [L.contains('x')] })) })
  assert.equal(r.skipped, 2)
  assert.ok(r.usd <= 0.06 + 1e-9)
})

test('tool traces are graded', async () => {
  const r = await stub('tools', { cases: [{ id: 't', run: async (_i, ctx) => { ctx.step('search'); ctx.step('read'); return 'done' }, checks: [L.toolCalled('search'), L.toolNotCalled('delete'), L.stepsAtMost(2)] }] })
  assert.equal(r.quality.pass, 3)
})

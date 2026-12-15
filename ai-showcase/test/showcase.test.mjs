// npm test: the showcase works with no key, and it cannot reach anything outside this machine except Claude's API.
import '../src/egress.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import https from 'node:https'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const files = (dir) => readdirSync(path.join(ROOT, dir)).filter((f) => /\.(m?js|html|css)$/.test(f)).map((f) => [`${dir}/${f}`, readFileSync(path.join(ROOT, dir, f), 'utf8')])

test('the server can reach Claude and this machine, nothing else', async () => {
  await assert.rejects(fetch('https://example.com/'), /Blocked/)
  await assert.rejects(fetch('https://fonts.googleapis.com/css2?family=Lato'), /Blocked/)
  assert.throws(() => https.get('https://www.google.com/'), /Blocked/)
  // Claude's API is allowed through (we only check the guard lets the request leave; no key is sent)
  const r = await fetch('https://api.anthropic.com/v1/models').catch((e) => e)
  assert.ok(!(r instanceof Error && /Blocked/.test(r.message)), 'api.anthropic.com must be allowed')
})

test('no page or script loads anything from outside this machine', () => {
  for (const [name, text] of [...files('public'), ...files('src')]) {
    const urls = [...text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1]).filter((h) => !['127.0.0.1', 'localhost', 'api.anthropic.com'].includes(h))
    assert.deepEqual(urls, [], `${name} names ${urls.join(', ')}`)
  }
  for (const [name, text] of files('public').filter(([n]) => n.endsWith('.html'))) assert.ok(!/<script>(?!<\/script>)|<script(?![^>]*\bsrc=)[^>]*>[^<]/.test(text), `${name} has an inline script (the browser lock forbids them)`)
})

test('every answer carries the browser lock', async () => {
  const { PAGE_HEADERS } = await import('../src/egress.mjs')
  assert.match(PAGE_HEADERS['content-security-policy'], /default-src 'self'/)
  assert.match(PAGE_HEADERS['content-security-policy'], /connect-src 'self'/)
})

test('the catalogue reads in place, and no white look is offered first', async () => {
  const C = await import('../src/catalogue.mjs')
  assert.ok(C.catalogue().units.length > 50)
  assert.ok(C.looks().length > 5 && C.looks().every((l) => !/white/i.test(l.name)), 'no white look is offered first')
})

test('the seeds are in place and the AI steps say where the key goes', async () => {
  const home = JSON.parse(readFileSync(path.join(ROOT, 'seed', 'home.json'), 'utf8'))
  assert.equal(home.id, 'Ben-T-3020000010')
  const soc = JSON.parse(readFileSync(path.join(ROOT, 'seed', 'society.json'), 'utf8'))
  assert.equal(soc.types.length, 5)
  for (const t of soc.types) assert.equal(t.designs.length, 3)
  const saved = process.env.ANTHROPIC_API_KEY
  delete process.env.ANTHROPIC_API_KEY
  const C = await import('../src/claude.mjs')
  if (!C.hasKey()) await assert.rejects(C.structured({ system: 'x', content: 'x', tool: { name: 't', description: 't', input_schema: { type: 'object', properties: {}, additionalProperties: false, required: [] } } }), /claude\.env/)
  if (saved) process.env.ANTHROPIC_API_KEY = saved
})

// ---------------------------------------------------------------- the prototypes the showcases hand their work to

test('Homebook is only ever on this machine, and when it is down the pages say so', async () => {
  const { spawnSync } = await import('node:child_process')
  const run = (ledger, code) => spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: ROOT, env: { ...process.env, SHOWCASE_HOMEBOOK: ledger }, encoding: 'utf8' })
  const far = run('http://example.com:5280', "await import('./src/homebook.mjs')")
  assert.notEqual(far.status, 0)
  assert.match(far.stderr, /must be on this machine/)
  const down = run('http://127.0.0.1:9', "const h = await import('./src/homebook.mjs'); console.log(JSON.stringify(await h.raiseSnag({ room: 'Kitchen', problem: 'x', type: 'Damaged' })))")
  assert.equal(down.status, 0, down.stderr)
  assert.deepEqual(JSON.parse(down.stdout.trim()), { recorded: false, why: 'Homebook is not running' })
})

test('the copilot hands SpaceCraft a brief in the shared format, and SpaceCraft designs the home from it', async () => {
  const C = await import('../src/copilot.mjs')
  const b = C.briefOf({ household: 'four', budget_said: 'about 14 lakh', budget_inr: 1400000, kitchen_look_id: 'ks_imperial_blue', style_words: ['warm'], liked: [], avoid: [], must_haves: ['puja unit'], persona_mix: { saver: 3, analyst: 1, visionary: 0, sprinter: 0 } })
  assert.equal(b.schema, 'aicore.brief.v1')
  assert.equal(b.look.styles, null, 'a look with white in it is never handed over')
  assert.deepEqual(b.persona_mix, { saver: 0.75, analyst: 0.25, visionary: 0, sprinter: 0 })
  const { design } = await C.design({ household: 'four', budget_said: '14 lakh', budget_inr: 1400000, kitchen_look_id: 'ks_green_meadow', style_words: [], liked: [], avoid: [], must_haves: ['puja unit'], persona_mix: { saver: 0.5, analyst: 0.5, visionary: 0, sprinter: 0 } })
  assert.equal(design.planId, `template-${C.PLAN}`)
  assert.ok(design.payable > 0 && design.plan.units.length > 20)
  assert.equal(design.kitchenLook, 'Meadow Green and Blonde Wood', 'SpaceCraft follows the look the family chose')
})

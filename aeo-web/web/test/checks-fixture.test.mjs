// The build's own guardrail (scripts/check.mjs) must be able to fail. Each case copies check.mjs into a temp folder
// (so its report is written there, not into reports/), points it at a tiny fake built site and expects the right refusal.
// "No customer page leaks source or approval notes" is proven here by feeding it pages that do.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, symlinkSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { WEB, readJson } from './helpers.mjs'

const root = mkdtempSync(path.join(tmpdir(), 'aeo-check-'))
process.on('exit', () => rmSync(root, { recursive: true, force: true }))
mkdirSync(path.join(root, 'scripts'))
copyFileSync(path.join(WEB, 'scripts/check.mjs'), path.join(root, 'scripts/check.mjs'))
symlinkSync(path.join(WEB, 'src'), path.join(root, 'src'))

const desc = 'A page about interiors that is long enough to pass the fifty character description check.'
const page = ({ body = '<p>Plain customer text.</p>', h1 = '<h1>Hello</h1>', ld = '{"@type":"WebPage"}', head = '' } = {}) =>
  `<!doctype html><html><head><meta name="description" content="${desc}">${head}<script type="application/ld+json">${ld}</script></head><body>${h1}${body}</body></html>`

let n = 0
function run(files, env = {}) {
  const dist = path.join(root, `dist${++n}`)
  for (const [f, content] of Object.entries(files)) { mkdirSync(path.dirname(path.join(dist, f)), { recursive: true }); writeFileSync(path.join(dist, f), content) }
  const r = spawnSync('node', [path.join(root, 'scripts/check.mjs')], { encoding: 'utf8', env: { ...process.env, CHECK_DIST: dist, BRAND: 'homelane', ...env } })
  return { code: r.status, out: r.stdout + r.stderr }
}
const errorsOf = (out) => out.split('## Errors')[1]?.split('## Warnings')[0] ?? out

test('a clean page passes (so the failures below are the guard, not noise)', () => {
  const r = run({ 'index.html': page() })
  assert.equal(r.code, 0, errorsOf(r.out))
  assert.match(r.out, /\*\*0 errors/)
})

// The public copy carries an empty placeholder for designs.json, so this case skips there.
const NO_DATA = readJson('src/server/gated/designs.json').designs.length === 0 && 'gated data is not in the public copy'
test('a gated price in public output fails the build, as a plain number, and as Indian grouping', { skip: NO_DATA }, () => {
  const kitchen = readJson('src/server/gated/designs.json').designs[0].perUnit.kitchen
  for (const shown of [String(kitchen), kitchen.toLocaleString('en-IN')]) {
    const r = run({ 'index.html': page({ body: `<p>Kitchens from ₹${shown} here.</p>` }) })
    assert.equal(r.code, 1, shown)
    assert.match(errorsOf(r.out), /Gated value/)
  }
  const r = run({ 'assets/app.js': `var x=${kitchen};`, 'index.html': page() })
  assert.equal(r.code, 1, 'also in a script file')
  assert.match(errorsOf(r.out), /app\.js/)
})

test('a copy of the gated data file in public output fails the build', () => {
  const r = run({ 'index.html': page(), 'data.json': '{"_about": "GATED. Server-only"}' })
  assert.equal(r.code, 1)
  assert.match(errorsOf(r.out), /Gated data file contents/)
})

test('a published range may sit on a page (it is public by decision) but is not mistaken for a leak', () => {
  const facts = readJson('src/content/data/facts.json').filter((f) => f.status === 'approved' && f.group === 'Published prices')
  const r = run({ 'index.html': page({ body: `<p>${facts[0].display}</p>` }) })
  assert.equal(r.code, 0, errorsOf(r.out))
})

test('internal notes on a customer page fail the build: sources, approval state, PD, prototype wording', () => {
  for (const leak of ['Sources: homelane.com FAQ', 'awaiting PD approval', "PD's decision of 11 Oct", 'This prototype shows', 'Timeline Alterego says', 'see /facts for details', 'to be confirmed', 'placeholder rate']) {
    const r = run({ 'index.html': page({ body: `<p>${leak}</p>` }) })
    assert.equal(r.code, 1, leak)
    assert.match(errorsOf(r.out), /internal notes on a customer page/, leak)
  }
  const r = run({ 'index.html': page({ body: '<div data-status="awaiting">x</div>' }) })
  assert.equal(r.code, 1, 'a data-status attribute is an approval note too')
})

test('page structure: exactly one H1, JSON-LD must parse, an FAQ answer in JSON-LD must be visible', () => {
  assert.match(errorsOf(run({ 'index.html': page({ h1: '' }) }).out), /0 H1 elements/)
  assert.match(errorsOf(run({ 'index.html': page({ h1: '<h1>a</h1><h1>b</h1>' }) }).out), /2 H1 elements/)
  assert.match(errorsOf(run({ 'index.html': page({ ld: '{not json' }) }).out), /JSON-LD does not parse/)
  const faq = JSON.stringify({ '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: 'q', acceptedAnswer: { '@type': 'Answer', text: 'A hidden answer that the page never shows to visitors at all.' } }] })
  const r = run({ 'index.html': page({ ld: faq }) })
  assert.equal(r.code, 1); assert.match(errorsOf(r.out), /FAQ answer in JSON-LD not visible/)
  const ok = run({ 'index.html': page({ ld: faq, body: '<p>A hidden answer that the page never shows to visitors at all.</p>' }) })
  assert.equal(ok.code, 0, errorsOf(ok.out))
})

test('speed budget: React before use, over 16KB of script up front, and remote full-size photos fail', () => {
  assert.match(errorsOf(run({ 'index.html': page({ body: '<astro-island client="load"></astro-island>' }) }).out), /React loads before anyone uses it/)
  assert.match(errorsOf(run({ 'index.html': page({ body: `<script>${'x'.repeat(17 * 1024)}</script>` }) }).out), /of script up front/)
  assert.match(errorsOf(run({ 'index.html': page({ body: '<img src="https://cdn.example.com/a.jpg" width="1" height="1">' }) }).out), /remote photo/)
})

test('machine-readable output never names the other brand, a placeholder reviewer', () => {
  const people = readJson('src/content/data/people.json')
  const notReal = people.find((p) => !(p.status === 'approved' && !p.placeholder))
  const r1 = run({ 'index.html': page(), 'llms.txt': '# HomeLane\nSee DesignCafe for more.' })
  assert.equal(r1.code, 1); assert.match(errorsOf(r1.out), /names DesignCafe in HomeLane's machine-readable output/)
  if (notReal) {
    const r2 = run({ 'index.html': page(), 'answers.json': JSON.stringify({ reviewedBy: notReal.name }) })
    assert.equal(r2.code, 1); assert.match(errorsOf(r2.out), /placeholder reviewer/)
  }
  // and the DesignCafe build refuses HomeLane's name
  const r3 = run({ 'index.html': page(), 'llms.txt': '# DesignCafe\nHomeLane is mentioned.' }, { BRAND: 'designcafe' })
  assert.equal(r3.code, 1); assert.match(errorsOf(r3.out), /names HomeLane in DesignCafe's machine-readable output/)
})

test('made-up content cannot go online: a DEPLOY=1 build fails while placeholders exist', () => {
  const people = readJson('src/content/data/people.json')
  const r = run({ 'index.html': page() }, { DEPLOY: '1' })
  if (people.some((p) => p.placeholder) ) { assert.equal(r.code, 1); assert.match(errorsOf(r.out), /Made-up content can't go online/) }
  else assert.equal(r.code, 0)
})

test('copy lint runs on the real content: no em or en dashes and no unsourced superlatives in either brand\'s source', () => {
  // the clean-page run above reads the real content folders; zero errors there is the lint result
  for (const brand of ['homelane', 'designcafe']) {
    const r = run({ 'index.html': page() }, { BRAND: brand })
    assert.equal(r.code, 0, `${brand}: ${errorsOf(r.out)}`)
  }
})

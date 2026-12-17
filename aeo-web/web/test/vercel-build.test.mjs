// scripts/vercel-build.mjs: the build that may go to Vercel. Tested on a temp fixture only, never by deploying:
// the script is copied into a temp project, `npx astro build` is replaced by a fake npx on PATH that writes a tiny
// .vercel/output (plus whatever forbidden file a case asks for), and the leak check is a stub that records its call.
// Rule (Protos CLAUDE.md, PD 4 Nov 2026): a Vercel build stops if a Claude key, .env, test leads or raw price files are in it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync, existsSync, readFileSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { WEB } from './helpers.mjs'

const base = mkdtempSync(path.join(tmpdir(), 'aeo-vercel-'))
process.on('exit', () => rmSync(base, { recursive: true, force: true }))

const FAKE_NPX = `#!/bin/sh
O=.vercel/output
mkdir -p $O/static $O/functions/_render.func/node_modules/pkg
echo '{"version":3,"routes":[]}' > $O/config.json
echo '<h1>site</h1>' > $O/static/index.html
echo '{}' > $O/functions/_render.func/.vc-config.json
echo 'export default 1' > $O/functions/_render.func/index.mjs
echo 'brand='$BRAND' target='$DEPLOY_TARGET > .npx-called
case "$FIXTURE" in
  env) echo 'KEY=1' > $O/static/.env ;;
  envvariant) echo 'KEY=1' > $O/static/.env.production ;;
  leads) echo '[]' > $O/static/leads.json ;;
  events) echo '' > $O/static/events.jsonl ;;
  decisions) echo '{}' > $O/functions/_render.func/node_modules/pkg/decisions.json ;;
  rates) echo '{}' > $O/functions/_render.func/node_modules/pkg/rates.json ;;
  raw) echo '{}' > $O/static/spacecraft-projects.raw.json ;;
  key) echo 'var k="sk-''ant-api03-FAKEFAKE";' > $O/static/app.js ;;
  keyfn) echo 'const k="sk-''ant-api03-FAKEFAKE";' > $O/functions/_render.func/node_modules/pkg/index.mjs ;;
  data) mkdir -p $O/static/.data && echo x > $O/static/.data/x.txt ;;
  datadc) mkdir -p $O/static/.data-dc && echo x > $O/static/.data-dc/x.txt ;;
  toplevel) echo 'KEY=1' > $O/functions/_render.func/.env; echo '[]' > $O/functions/_render.func/leads.json; mkdir -p $O/functions/_render.func/src; echo s > $O/functions/_render.func/src/a.ts ;;
esac
exit 0
`

function project() {
  const root = mkdtempSync(path.join(base, 'p-'))
  mkdirSync(path.join(root, 'scripts')); mkdirSync(path.join(root, 'src')); mkdirSync(path.join(root, 'bin'))
  copyFileSync(process.env.VERCEL_BUILD_SCRIPT || path.join(WEB, 'scripts/vercel-build.mjs'), path.join(root, 'scripts/vercel-build.mjs')) // VERCEL_BUILD_SCRIPT: a broken temp copy, to prove the tests can fail
  copyFileSync(path.join(WEB, 'src/brand.ts'), path.join(root, 'src/brand.ts'))
  writeFileSync(path.join(root, 'scripts/check.mjs'), `import { writeFileSync } from 'node:fs'; writeFileSync(new URL('../.check-called', import.meta.url), process.env.CHECK_DIST + '|' + process.env.BRAND)\n`)
  writeFileSync(path.join(root, 'bin/npx'), FAKE_NPX); chmodSync(path.join(root, 'bin/npx'), 0o755)
  return root
}
function build(root, brand, fixture = '') {
  const r = spawnSync('node', [path.join(root, 'scripts/vercel-build.mjs'), brand], { cwd: root, encoding: 'utf8', env: { ...process.env, PATH: `${path.join(root, 'bin')}:${process.env.PATH}`, FIXTURE: fixture } })
  return { code: r.status, out: r.stdout + r.stderr }
}

test('an unknown brand is refused before anything is built', () => {
  const root = project()
  for (const arg of ['', 'other']) { const r = build(root, arg); assert.equal(r.code, 1); assert.match(r.out, /Usage: node scripts\/vercel-build\.mjs homelane\|designcafe/) }
  assert.ok(!existsSync(path.join(root, '.npx-called')), 'no build ran')
})

test('clean output: builds with the Vercel target, runs the leak check on the static files, and lands in .vercel-deploy/<brand>', () => {
  for (const brand of ['homelane', 'designcafe']) {
    const root = project()
    const r = build(root, brand)
    assert.equal(r.code, 0, r.out)
    assert.equal(readFileSync(path.join(root, '.npx-called'), 'utf8').trim(), `brand=${brand} target=vercel`)
    const called = readFileSync(path.join(root, '.check-called'), 'utf8')
    assert.ok(called.endsWith(`.vercel/output/static|${brand}`), called)
    assert.ok(existsSync(path.join(root, `.vercel-deploy/${brand}/.vercel/output/config.json`)))
    assert.ok(!existsSync(path.join(root, '.vercel/output')), 'the working output folder is cleared')
  }
})

for (const [fixture, what] of [
  ['env', '.env'], ['envvariant', '.env.production'], ['leads', 'test leads (leads.json)'], ['events', 'events.jsonl'], ['decisions', 'decisions.json'],
  ['rates', 'the raw rate card (rates.json)'], ['raw', 'raw SpaceCraft price files'], ['key', 'a Claude key in a public script'], ['keyfn', 'a Claude key in the server function'],
  ['data', '.data'], ['datadc', '.data-dc'],
]) {
  test(`refuses to produce a deploy folder when the output holds ${what}`, () => {
    const root = project()
    const r = build(root, 'homelane', fixture)
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /Stopped: these must not leave this Mac/)
    assert.ok(!existsSync(path.join(root, '.vercel-deploy')), 'nothing was staged for upload')
    assert.ok(!existsSync(path.join(root, '.check-called')), 'refused before the leak check even ran')
    if (fixture === 'key' || fixture === 'keyfn') assert.match(r.out, /holds a Claude key/)
  })
}

test('the server function keeps only its code and packages: stray .env, leads and sources inside it are removed, not shipped', () => {
  const root = project()
  const r = build(root, 'designcafe', 'toplevel')
  assert.equal(r.code, 0, r.out)
  const fn = path.join(root, '.vercel-deploy/designcafe/.vercel/output/functions/_render.func')
  assert.ok(!existsSync(path.join(fn, '.env')) && !existsSync(path.join(fn, 'leads.json')) && !existsSync(path.join(fn, 'src')))
  assert.ok(existsSync(path.join(fn, 'node_modules')) && existsSync(path.join(fn, '.vc-config.json')))
})

// ---- the password gate the build writes ----
async function gateFor(brand) {
  const root = project()
  assert.equal(build(root, brand).code, 0)
  const src = readFileSync(path.join(root, `.vercel-deploy/${brand}/.vercel/output/functions/_gate.func/index.js`), 'utf8')
  const f = path.join(root, `gate-${brand}.mjs`); writeFileSync(f, src)
  const cfg = JSON.parse(readFileSync(path.join(root, `.vercel-deploy/${brand}/.vercel/output/config.json`), 'utf8'))
  return { mod: await import(pathToFileURL(f).href), cfg, fn: path.join(root, `.vercel-deploy/${brand}/.vercel/output/functions/_gate.func`) }
}
const req = (url, init = {}) => new Request(`https://site.test${url}`, init)

test('the gate is in front of every request and nothing is offered to search engines', async () => {
  const { cfg, fn } = await gateFor('homelane')
  assert.equal(cfg.routes[0].middlewarePath, '_gate'); assert.equal(cfg.routes[0].src, '/(.*)')
  assert.match(JSON.stringify(cfg.routes[1].headers), /noindex, nofollow/)
  assert.equal(JSON.parse(readFileSync(path.join(fn, '.vc-config.json'), 'utf8')).runtime, 'edge')
})

test('gate: no SITE_PASSWORD means closed for everyone (503), never open', async () => {
  const { mod } = await gateFor('homelane')
  delete process.env.SITE_PASSWORD
  const r = await mod.default(req('/'))
  assert.equal(r.status, 503)
  assert.match(await r.text(), /Not ready yet/)
})

test('gate: pages answer 401 with a sign-in form, APIs answer 401 JSON, only /brand and the favicon are open', async () => {
  const { mod } = await gateFor('homelane')
  process.env.SITE_PASSWORD = 'correct horse'
  try {
    const page = await mod.default(req('/cost/home-interiors?x=1'))
    assert.equal(page.status, 401)
    const html = await page.text()
    assert.match(html, /<form method="post" action="\/login">/)
    assert.match(html, /value="\/cost\/home-interiors\?x=1"/)
    assert.equal(page.headers.get('x-robots-tag'), 'noindex, nofollow')
    const api = await mod.default(req('/api/estimate', { method: 'POST' }))
    assert.equal(api.status, 401); assert.deepEqual(await api.json(), { error: 'Sign in first.' })
    for (const open of ['/brand/logo.svg', '/favicon.svg', '/favicon.ico']) assert.equal((await mod.default(req(open))).headers.get('x-middleware-next'), '1', open)
    for (const shut of ['/answers.json', '/spacecraft/a.jpg', '/llms.txt', '/_astro/x.js']) assert.equal((await mod.default(req(shut))).status, 401, shut)
  } finally { delete process.env.SITE_PASSWORD }
})

test('gate: a wrong password is refused; the right one sets a secure cookie that opens the site; a forged cookie does not', async () => {
  const { mod } = await gateFor('homelane')
  process.env.SITE_PASSWORD = 'correct horse'
  const post = (pw, next = '/answers.json') => mod.default(req('/login', { method: 'POST', body: new URLSearchParams({ password: pw, next }) }))
  try {
    const bad = await post('wrong')
    assert.equal(bad.status, 401); assert.match(await bad.text(), /That password didn&#39;t work|didn.t work/)
    assert.equal(bad.headers.get('set-cookie'), null)
    const ok = await post('correct horse')
    assert.equal(ok.status, 303); assert.equal(ok.headers.get('location'), '/answers.json')
    const set = ok.headers.get('set-cookie')
    assert.match(set, /HttpOnly/); assert.match(set, /Secure/); assert.match(set, /SameSite=Lax/)
    const cookie = set.split(';')[0]
    assert.equal((await mod.default(req('/answers.json', { headers: { cookie } }))).headers.get('x-middleware-next'), '1')
    assert.equal((await mod.default(req('/answers.json', { headers: { cookie: 'aeo_site=' + 'a'.repeat(64) } }))).status, 401)
    assert.equal((await mod.default(req('/answers.json', { headers: { cookie: 'aeo_site=' } }))).status, 401, 'an empty cookie is not a session')
    // changing the password signs everyone out
    process.env.SITE_PASSWORD = 'new password'
    assert.equal((await mod.default(req('/answers.json', { headers: { cookie } }))).status, 401)
  } finally { delete process.env.SITE_PASSWORD }
})

test('gate: after sign-in the redirect goes only to a path on this site, never another address', async () => {
  const { mod } = await gateFor('designcafe')
  process.env.SITE_PASSWORD = 'pw'
  try {
    for (const next of ['//evil.example', 'https://evil.example', '/\\evil.example', 'javascript:alert(1)']) {
      const r = await mod.default(req('/login', { method: 'POST', body: new URLSearchParams({ password: 'pw', next }) }))
      assert.equal(r.status, 303); assert.equal(r.headers.get('location'), '/', next)
    }
    // HTML in the next value is escaped on the sign-in form
    const r = await mod.default(req('/login?next=' + encodeURIComponent('/"><script>x</script>')))
    assert.ok(!(await r.text()).includes('<script>x</script>'))
  } finally { delete process.env.SITE_PASSWORD }
})

test('gate: each brand\'s sign-in page speaks in its own name and look', async () => {
  process.env.SITE_PASSWORD = 'pw'
  try {
    const hl = await (await (await gateFor('homelane')).mod.default(req('/'))).text()
    const dc = await (await (await gateFor('designcafe')).mod.default(req('/'))).text()
    assert.match(hl, /Sign in to see the site/); assert.match(hl, /HomeLane/); assert.ok(!/DesignCafe/.test(hl))
    assert.match(dc, /This preview is private/); assert.match(dc, /DesignCafe/); assert.ok(!/HomeLane/.test(dc))
  } finally { delete process.env.SITE_PASSWORD }
})

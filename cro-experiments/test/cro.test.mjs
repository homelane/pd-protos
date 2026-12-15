// CRO Experiments: deterministic regression suite (static pages; no Claude, no network).
// Static checks on all three pages, then homepage.html in this Mac's headless Chrome with its script copied to a temp file
// that also exposes the estimator's internals (the original is never touched).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { launch, hasChrome } from '../../tools/release/chrome.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const dirCro = process.env.CRO_DIR || path.join(root, 'ai-cro')
const read = (f) => readFileSync(path.join(dirCro, f), 'utf8')
const pages = readdirSync(dirCro).filter((f) => f.endsWith('.html'))
const readme = readFileSync(path.join(root, 'README.md'), 'utf8')
const home = read('homepage.html')
const script = home.slice(home.lastIndexOf('<script>') + 8, home.lastIndexOf('</script>'))

test('the three pages in the README exist', () => {
  for (const f of ['homepage.html']) assert.ok(pages.includes(f), f) // the brief and rationale pages are not in the public copy
})

test('no page sends anything anywhere: no fetch, XHR, beacon, socket or form action', () => {
  for (const f of pages) {
    const h = read(f)
    for (const api of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'EventSource', 'localStorage', 'sessionStorage', 'document.cookie'])
      assert.ok(!h.includes(api), `${f} uses ${api}`)
    assert.ok(!/<form[^>]+action=/i.test(h), `${f}: a form with an action`)
    assert.ok(!/<script[^>]+src=/i.test(h), `${f}: external script`)
  }
})

test('outside hosts are limited to Google Fonts and plain links in the brief and architecture notes', () => {
  for (const f of pages) {
    const h = read(f)
    // things the browser loads on its own: link/script/img/iframe sources
    for (const m of h.matchAll(/<(?:link|img|iframe|script|source|video|audio)\b[^>]*(?:href|src)="(https?:[^"]+)"/gi))
      assert.ok(/^https:\/\/fonts\.(googleapis|gstatic)\.com/.test(m[1]), `${f} loads ${m[1]}`)
    assert.ok(!/url\(\s*['"]?https?:/i.test(h.replace(/https:\/\/fonts\.g[a-z]+\.com[^)'"]*/g, '')), `${f}: css pulls an outside url`)
  }
})

test('local links and assets point at files that exist; in-page anchors have targets', () => {
  for (const f of pages) {
    const h = read(f)
    for (const m of h.matchAll(/\b(?:href|src)="([^"]*)"/g)) {
      const u = m[1]
      if (!u || /^(https?:|mailto:|tel:|data:|javascript:)/i.test(u)) continue
      if (u.startsWith('#')) { if (u.length > 1) assert.ok(new RegExp(`id="${u.slice(1)}"`).test(h), `${f}: anchor ${u} has no target`); continue }
      assert.ok(existsSync(path.join(dirCro, u.split(/[?#]/)[0])), `${f}: missing local file ${u}`)
    }
  }
})

test('placeholders are flagged where the README says they are (RATES and the invented STUDIO list)', () => {
  assert.match(readme, /RATES/); assert.match(readme, /STUDIO/)
  assert.match(script, /RATE CARD\s*·\s*PLACEHOLDER\. Replace before any test/)
  assert.match(script, /STUDIOS\s*·\s*INVENTED FOR THE DEMO/)
  // the studio block sits right under its banner and the rate card under its own
  assert.ok(script.indexOf('INVENTED FOR THE DEMO') < script.indexOf('var STUDIO=') && script.indexOf('var STUDIO=') - script.indexOf('INVENTED FOR THE DEMO') < 120)
  assert.ok(script.indexOf('PLACEHOLDER. Replace') < script.indexOf('var RATES=') && script.indexOf('var RATES=') - script.indexOf('PLACEHOLDER. Replace') < 120)
})

let page, dir
const skip = !hasChrome() && 'Google Chrome not installed'
const ev = async (expr) => JSON.parse(await page.eval(`JSON.stringify((function(t){return ${expr}})(window.__t))`))
before(async () => {
  if (skip) return
  dir = mkdtempSync(path.join(tmpdir(), 'cro-test-'))
  const marker = 'drawMeter();sync();opening();'
  assert.ok(home.includes(marker), 'script tail changed: update the test hook')
  const expose = 'window.__t={S:S,RATES:RATES,SIZE:SIZE,CITY:CITY,STUDIO:STUDIO,REG:REG,ORD:ORD,BUDGETS:BUDGETS,est:est,costOf:costOf,totalFor:totalFor,ballpark:ballpark,band:band,known:known,inr:inr,grp:grp,sync:sync,scopeArr:scopeArr,parse:parse,regFromAmt:regFromAmt,capture:capture,CORE:CORE,ALL:ALL,HOTLINE:HOTLINE,BASE:BASE,STEP:STEP,FLOOR:FLOOR};'
  writeFileSync(path.join(dir, 'homepage.html'), home.replace(marker, expose + marker))
  page = await launch({ profile: path.join(dir, 'profile'), width: 1280, height: 900 })
  await page.go(pathToFileURL(path.join(dir, 'homepage.html')).href)
  assert.ok(await page.until('!!window.__t'), 'hook loaded')
})
after(async () => { if (page) await page.close(); if (dir) rmSync(dir, { recursive: true, force: true }) })

test('rate card: four finish levels per item, rising; per-bed items scale with bedrooms; scale items with size', { skip }, async () => {
  const R = await ev('t.RATES')
  assert.equal(Object.keys(R).length, 8)
  for (const [k, r] of Object.entries(R)) {
    assert.equal(r.cost.length, 4, k)
    for (let i = 1; i < 4; i++) assert.ok(r.cost[i] > r.cost[i - 1], `${k} rises with finish level`)
    assert.ok(['home', 'bed', 'scale'].includes(r.per), k)
  }
  // exact maths, written out here from the rate card values, not read from costOf
  assert.equal(await ev(`t.costOf('wardrobe',1,3,'Bengaluru')`), 135000 * 3)
  assert.equal(await ev(`t.costOf('wardrobe',1,2,'Bengaluru')`), 135000 * 2)
  assert.equal(await ev(`t.costOf('kitchen',0,3,'Bengaluru')`), 180000, 'per home: bedrooms do not matter')
  assert.equal(await ev(`t.costOf('kitchen',0,1,'Bengaluru')`), 180000)
  assert.equal(await ev(`t.costOf('paint',2,3,'Bengaluru')`), 68000 * 1.4)
  assert.equal(await ev(`t.costOf('paint',2,1,'Bengaluru')`), 68000 * 0.7)
})

test('city factor multiplies every line; Bengaluru is the 1.00 base; unknown city counts as 1', { skip }, async () => {
  assert.equal(await ev(`t.CITY['Bengaluru']`), 1)
  const base = await ev(`t.totalFor(t.CORE,1,3,'Bengaluru')`)
  const mum = await ev(`t.totalFor(t.CORE,1,3,'Mumbai')`)
  assert.ok(Math.abs(mum - base * 1.12) < 1e-6)
  assert.equal(await ev(`t.costOf('tv',0,3,'Atlantis')`), 55000)
  assert.equal(await ev(`Object.keys(t.CITY).sort().join()`), await ev(`Object.keys(t.STUDIO).sort().join()`), 'every city has a studio and a factor')
})

test('estimate band: wide at first, narrows 3 points per fact the visitor gives, never below 5%', { skip }, async () => {
  const reset = (o) => page.eval(`(()=>{const S=window.__t.S;Object.assign(S,{bhk:null,city:null,scope:null,reg:null,possession:null},${JSON.stringify(o)});return 1})()`)
  await reset({}); assert.equal(await ev('t.band()'), 0.18)
  await reset({ bhk: 3 }); assert.ok(Math.abs(await ev('t.band()') - 0.15) < 1e-9)
  await reset({ bhk: 3, city: 'Pune', scope: 'core', reg: 1, possession: 'x' }); assert.ok(Math.abs(await ev('t.band()') - 0.05) < 1e-9, 'five facts: 18 - 15 = 3, floored to 5')
  await reset({ bhk: 3, city: 'Pune', scope: 'core', reg: 0, possession: 'x' }); assert.equal(await ev('t.known()'), 5, 'reg 0 (budget) counts as known')
  assert.ok(await ev('t.band()') >= 0.05)
  // est: total sits inside lo/hi symmetric about it
  const e = await ev('t.est()')
  assert.ok(e.lo < e.total && e.total < e.hi)
  assert.ok(Math.abs((e.hi - e.total) - (e.total - e.lo)) < 1e-6)
})

test('estimate: scope decides the items; default finish is Balanced; ballpark spans cheapest kitchen to everything finest', { skip }, async () => {
  await page.eval(`Object.assign(window.__t.S,{bhk:3,city:'Bengaluru',scope:'one',reg:null,possession:null})`)
  assert.deepEqual(await ev('t.scopeArr()'), ['kitchen'])
  const e = await ev('t.est()')
  assert.equal(e.reg, 1, 'unknown finish level shown as Balanced')
  assert.equal(e.total, 290000)
  await page.eval(`window.__t.S.scope='core'`)
  assert.deepEqual(await ev('t.scopeArr()'), ['kitchen', 'wardrobe', 'tv', 'paint'])
  assert.equal((await ev('t.est()')).total, 290000 + 135000 * 3 + 95000 + 52000 * 1.4)
  await page.eval(`window.__t.S.scope='all'`)
  assert.equal(await ev('t.scopeArr().length'), 8)
  const bp = await ev(`t.ballpark(3,'Bengaluru')`)
  assert.equal(bp.lo, 180000)
  assert.equal(bp.hi, 720000 + 340000 * 3 + 250000 + 195000 + 235000 + 185000 + 210000 * 1.4 + 95000 * 1.4)
  // every possible estimate sits inside the ballpark once the band is ignored
  for (const sc of ['one', 'core', 'all']) for (const reg of [0, 1, 2, 3]) {
    await page.eval(`Object.assign(window.__t.S,{scope:'${sc}',reg:${reg}})`)
    const t = (await ev('t.est()')).total
    assert.ok(t >= bp.lo && t <= bp.hi, `${sc}/${reg}`)
  }
})

test('rupee formatting: Indian grouping, L and Cr', { skip }, async () => {
  assert.equal(await ev(`t.grp(1234567)`), '12,34,567')
  assert.equal(await ev(`t.grp(950)`), '950')
  assert.equal(await ev(`t.inr(500000)`), '₹5L')
  assert.equal(await ev(`t.inr(1250000)`), '₹12.5L')
  assert.equal(await ev(`t.inr(25000000)`), '₹2.5Cr')
  assert.equal(await ev(`t.inr(40000)`), '₹40,000')
})

test('free-text parsing: home size, city, scope, finish, budget and possession', { skip }, async () => {
  const p = await ev(`t.parse('3BHK in Mumbai, kitchen and wardrobes, premium, 15 lakh budget, possession in 4 months')`)
  assert.equal(p.bhk, 3); assert.equal(p.city, 'Mumbai'); assert.equal(p.scope, 'core'); assert.equal(p.reg, 2)
  assert.equal(p.amount, 1500000); assert.equal(p.poss, '4 to 6 months'); assert.equal(p.ask, true)
  assert.equal((await ev(`t.parse('just the kitchen please')`)).scope, 'one')
  assert.equal((await ev(`t.parse('full home')`)).scope, 'all')
  assert.equal((await ev(`t.parse('9 BHK')`)).bhk, 5, 'capped at 5')
  assert.equal((await ev(`t.parse('villa')`)).bhk, 4)
  assert.equal((await ev(`t.parse('2 cr')`)).amount, 2e7)
  assert.equal((await ev(`t.parse('hello')`)).bhk, null)
  // budget amount to finish level follows the four bands in the rate bands: <5L, 5-12L, 12-22L, 22L+
  for (const [a, r] of [[300000, 0], [800000, 1], [1500000, 2], [3000000, 3]]) assert.equal(await ev(`t.regFromAmt(${a})`), r, `${a}`)
})

test('typing the whole brief fills the estimate and takes the page to the estimate stage', { skip }, async () => {
  await page.go(pathToFileURL(path.join(dir, 'homepage.html')).href)
  await page.until('!!window.__t')
  await page.eval(`(()=>{const i=document.getElementById('say');i.value='3BHK in Mumbai, kitchen and wardrobes, premium, 4 months';document.getElementById('form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));return 1})()`)
  const S = await ev('t.S')
  assert.equal(S.bhk, 3); assert.equal(S.city, 'Mumbai'); assert.equal(S.scope, 'core'); assert.equal(S.reg, 2); assert.equal(S.possession, '4 to 6 months')
  assert.deepEqual(S.typed, ['3BHK in Mumbai, kitchen and wardrobes, premium, 4 months'])
  assert.ok(await page.until('window.__t.S.stage>=2', { timeoutMs: 30000 }), 'reached the estimate stage')
  const e = await ev('t.est()')
  const total = (450000 + 210000 * 3 + 155000 + 68000 * 1.4) * 1.12
  assert.ok(Math.abs(e.total - total) < 1e-6)
  assert.ok(await page.until(`document.getElementById('mini').textContent.includes('₹')`, { timeoutMs: 10000 }), 'the mini estimate shows')
})

test('below-fold sections reorder with the stage; every stage orders all five sections once', { skip }, async () => {
  const ORD = await ev('t.ORD')
  assert.deepEqual(Object.keys(ORD).map(Number), [0, 1, 2, 3, 4, 5])
  const secs = await page.eval(`JSON.stringify([...document.querySelectorAll('#below [data-sec]')].map(s=>s.dataset.sec).sort())`)
  for (const [st, cfg] of Object.entries(ORD)) {
    assert.equal(JSON.stringify([...cfg.o].sort()), secs, `stage ${st} orders exactly the sections on the page`)
    assert.ok(cfg.w[0] && cfg.w[1], 'each stage has a heading and line')
  }
  // behaviour: the on-page CSS order follows the stage's list
  for (const st of [0, 2, 3, 5]) {
    await page.eval(`(()=>{window.__t.S.stage=${st};window.__t.sync();return 1})()`)
    const got = await page.eval(`JSON.stringify([...document.querySelectorAll('#below [data-sec]')].sort((a,b)=>a.style.order-b.style.order).map(s=>s.dataset.sec))`)
    assert.deepEqual(JSON.parse(got), ORD[st].o, `stage ${st}`)
    assert.equal(await page.eval(`document.getElementById('wt').textContent`), ORD[st].w[0])
  }
  // the page's thesis: once the visitor wants to see it in person, the studio comes first and the price band last
  for (const st of [3, 4]) assert.equal(ORD[st].o[0], 'xp')
  assert.equal(ORD[0].o[0], 'cost', 'before a number, the page explains cost first')
  assert.notEqual(ORD[2].o[0], 'cost', 'with a number in hand, the page moves on to what else is paid')
})

test('the nav button follows the stage and the number can be booked: bad phone is refused, good phone is kept in the page only', { skip }, async () => {
  await page.eval(`(()=>{const t=window.__t;t.S.stage=3;t.S.mode='xp';t.sync();window.__calls=[];['fetch','XMLHttpRequest'].forEach(n=>{const o=window[n];window[n]=function(){window.__calls.push(n);return o&&o.apply(this,arguments)}});navigator.sendBeacon=function(){window.__calls.push('beacon');return true};t.capture();return 1})()`)
  assert.equal(await page.eval(`document.getElementById('navcta').textContent`), 'Book a visit')
  assert.ok(await page.until(`!!document.getElementById('cp')`, { timeoutMs: 15000 }), 'form drawn')
  await page.eval(`(()=>{document.getElementById('cn').value='Test Person';document.getElementById('cp').value='12345';document.querySelector('form.md').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));return 1})()`)
  assert.equal(await ev('t.S.captured'), false)
  assert.match(await page.eval(`document.getElementById('ph').textContent`), /10 digits/)
  await page.eval(`(()=>{document.getElementById('cp').value='98450 12345';document.querySelector('form.md').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));return 1})()`)
  assert.equal(await ev('t.S.captured'), true)
  assert.equal(await ev('t.S.phone'), '9845012345')
  assert.ok(await page.until(`document.querySelector('.cue')`, { timeoutMs: 20000 }), 'cue card drawn')
  await page.eval(`window.__t.sync()`)
  assert.equal(await page.eval(`document.getElementById('navcta').textContent`), 'Team is calling you')
  assert.deepEqual(JSON.parse(await page.eval('JSON.stringify(window.__calls)')), [], 'nothing typed or entered was sent')
  const hosts = JSON.parse(await page.eval(`JSON.stringify(performance.getEntriesByType('resource').map(r=>new URL(r.name).host).filter(h=>h&&!/^fonts\\./.test(h)))`))
  assert.deepEqual(hosts, [], 'the page fetched nothing but fonts')
})

test('studios: every city has a studio and a named person; all are the invented placeholders', { skip }, async () => {
  const S = await ev('t.STUDIO')
  for (const [c, s] of Object.entries(S)) { assert.ok(s.n && s.a && s.who, c) }
  assert.match(S['Other city'].n, /nearest Experience Centre/)
  assert.equal(await ev('t.HOTLINE'), '1800-102-4663')
})

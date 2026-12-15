// Shape and sanity of the gated data (rates.json, designs.json), the published price facts, and parity between the
// two brands the codebase builds (HomeLane and DesignCafe). Reads source files only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import path from 'node:path'
import { loadBrand, readJson, WEB, SRC } from './helpers.mjs'

const rates = readJson('src/server/gated/rates.json')
const designs = readJson('src/server/gated/designs.json')
const { BRANDS } = await loadBrand()
const TIERS = ['essential', 'comfort', 'luxury']
const ROOMS = ['kitchen', 'wardrobe', 'living', 'vanity']
const band = (bhk) => (bhk <= 2 ? 'small' : 'large')
// The public copy carries empty placeholders for the gated files, so the tests that read their values skip.
const NO_DATA = designs.designs.length === 0 && 'gated data is not in the public copy'

// ---------- gated data ----------
test('rates.json and designs.json are marked GATED (the build check keys on that marker) and say where they came from', () => {
  for (const [name, f] of [['rates', rates], ['designs', designs]]) {
    assert.match(f._about, /^GATED\./, name)
    assert.match(f._about, /Never import from a page or island/)
    assert.ok(f.source && f.checked, `${name} has a source and a checked date`)
    assert.match(f.checked, /^\d{4}-\d{2}-\d{2}$/)
    assert.ok(['awaiting', 'approved', 'needs-fix'].includes(f.status))
  }
  // the marker text is literally what scripts/check.mjs searches public output for
  assert.match(readFileSync(path.join(WEB, 'scripts/check.mjs'), 'utf8'), /"_about":\\s\*"GATED/)
})

test('gated files are not in public/ or any content folder', () => {
  const walk = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : [])
  const bad = [...walk(path.join(WEB, 'public')), ...walk(path.join(SRC, 'content'))].filter((f) => /(^|\/)(rates|designs|spacecraft-projects\.raw)\.json$/.test(f))
  assert.deepEqual(bad, [])
})

test('rates.json: four rooms, small and large home bands, three tiers; each range is [lo,hi] whole rupees with lo <= hi', { skip: NO_DATA }, () => {
  assert.deepEqual(Object.keys(rates.rooms).sort(), [...ROOMS].sort())
  for (const r of ROOMS) {
    assert.ok(rates.rooms[r].label)
    for (const b of ['small', 'large']) for (const t of TIERS) {
      const v = rates.rooms[r][b][t]
      if (v === null) continue
      assert.equal(v.length, 2, `${r}/${b}/${t}`)
      assert.ok(v.every(Number.isInteger) && v[0] > 0 && v[0] <= v[1], `${r}/${b}/${t} ${v}`)
    }
  }
})

test('rates.json: luxury costs more than comfort for every room and band that has both', { skip: NO_DATA }, () => {
  for (const r of ROOMS) for (const b of ['small', 'large']) {
    const { comfort, luxury } = rates.rooms[r][b]
    if (comfort && luxury) { assert.ok(luxury[0] >= comfort[0], `${r}/${b} lo`); assert.ok(luxury[1] >= comfort[1], `${r}/${b} hi`) }
  }
})

test('designs.json: a real tier and size, full >= units > 0, positive room values, a photo that exists', { skip: NO_DATA }, () => {
  assert.ok(designs.designs.length >= 10)
  for (const d of designs.designs) {
    assert.ok(TIERS.includes(d.tier), d.id)
    assert.ok([1, 2, 3, 4].includes(d.bhk), d.id)
    assert.ok(d.units > 0 && d.full >= d.units, `${d.id}: full ${d.full} >= units ${d.units}`)
    assert.ok(d.unitCount > 0)
    assert.ok(d.brief && Array.isArray(d.rooms) && d.rooms.length > 0)
    for (const [k, v] of Object.entries(d.perUnit)) { assert.ok(ROOMS.includes(k), k); assert.ok(v === null || v > 0, `${d.id}.${k}`) }
    assert.ok(existsSync(path.join(WEB, 'public', d.image)), `${d.id}: image ${d.image} missing`)
  }
})

test('designs.json: every design has its own id (cards, images and logs key on it)', {
  todo: 'BUG in data: designs.json repeats ids: lakeside-3bhk-luxe, type-b3-luxe, open-kitchen-3bhk-luxe and compact-2bhk-luxe each appear 3 times (the three Signature briefs) with different totals but one image; a card or event keyed on id cannot tell them apart. Regenerate with spacecraft-estimates.mjs and give each brief its own id.',
}, () => {
  const seen = new Set()
  for (const d of designs.designs) { assert.ok(!seen.has(d.id), `duplicate ${d.id}`); seen.add(d.id) }
})

test('every design card can show a home area (its line carries sq.ft)', {
  todo: 'MISMATCH: designs.json lines without an area (e.g. "3 BHK · open kitchen and dining") make estimate() return sqft 0 on the card.',
}, () => {
  for (const d of designs.designs) assert.match(d.line, /sq\.?\s?ft/, d.id)
})

test('rates.json agrees with designs.json: every design\'s room value sits inside its band and tier range (to rounding)', { skip: NO_DATA }, () => {
  for (const d of designs.designs) for (const [k, v] of Object.entries(d.perUnit)) {
    if (!v) continue
    const range = rates.rooms[k][band(d.bhk)][d.tier]
    assert.ok(range, `${d.id}: no ${k} range for ${band(d.bhk)}/${d.tier}`)
    assert.ok(v >= range[0] - 2500 && v <= range[1] + 2500, `${d.id}.${k} ${v} outside ${range}`)
  }
})


// ---------- published prices and payments ----------
const money = (s) => { const m = s.match(/₹([\d.,]+)(L|Cr)?/); return m ? Number(m[1].replace(/,/g, '')) * (m[2] === 'Cr' ? 1e7 : m[2] === 'L' ? 1e5 : 1) : null }
for (const [brand, dir] of [['homelane', 'src/content/data'], ['designcafe', 'src/content/designcafe/data']]) {
  const facts = readJson(`${dir}/facts.json`)

  test(`${brand} facts: unique ids, every fact has a label, display, source, check date and valid status`, () => {
    const ids = new Set()
    for (const f of facts) {
      assert.ok(!ids.has(f.id), `duplicate ${f.id}`); ids.add(f.id)
      for (const k of ['group', 'label', 'display', 'source', 'checked']) assert.ok(f[k], `${f.id}.${k}`)
      assert.ok(['awaiting', 'approved', 'needs-fix'].includes(f.status), f.id)
      if (f.status === 'approved') assert.ok(f.approvedBy && f.approvedOn, `${f.id}: approved facts say who and when`)
    }
  })

  test(`${brand} published price ranges: display matches value, lo < hi, bigger homes cost more`, () => {
    const prices = facts.filter((f) => f.group === 'Published prices' && /^\d+-\d+$/.test(String(f.value)))
    assert.ok(prices.length >= 3)
    for (const f of prices) {
      const [lo, hi] = f.value.split('-').map(Number)
      assert.ok(lo < hi, f.id)
      const shown = [...f.display.matchAll(/₹[\d.,]+(?:L|Cr)?/g)].map((m) => money(m[0]))
      assert.deepEqual(shown, [lo, hi], `${f.id}: "${f.display}" vs ${f.value}`)
    }
    const get = (id) => prices.find((f) => f.id === id)?.value.split('-').map(Number)
    const [a, b, c] = ['price_home_1bhk_blr', 'price_home_2bhk_blr', 'price_home_3bhk_blr'].map(get)
    assert.ok(a && b && c)
    assert.ok(a[0] < b[0] && b[0] < c[0] && a[1] < b[1] && b[1] < c[1], 'range rises with size')
  })

  test(`${brand} payment milestones add to 100% of woodwork${brand === 'homelane' ? ' and are 10, 10, 30, 50 (T&C)' : ''}`, () => {
    const v = (id) => Number(facts.find((f) => f.id === id)?.value)
    const shares = [v('pay_book'), v('pay_design'), v('pay_factory'), v('pay_dispatch')]
    assert.equal(shares.reduce((a, b) => a + b, 0), 100)
    if (brand === 'homelane') assert.deepEqual(shares, [10, 10, 30, 50])
  })

  test(`${brand}: no fact flagged needs-fix is used in page copy`, () => {
    const flagged = facts.filter((f) => f.status === 'needs-fix').map((f) => f.id)
    const dir2 = brand === 'homelane' ? 'src/content/pages' : 'src/content/designcafe/pages'
    const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))
    for (const f of walk(path.join(WEB, dir2)).filter((x) => x.endsWith('.yaml'))) { const s = readFileSync(f, 'utf8'); for (const id of flagged) assert.ok(!s.includes(`{fact:${id}}`), `${f} uses ${id}`) }
  })
}

test('facts used in page copy exist in that brand\'s facts file ({fact:id} never dangles)', () => {
  for (const [brand, pages, dataDir] of [['homelane', 'src/content/pages', 'src/content/data'], ['designcafe', 'src/content/designcafe/pages', 'src/content/designcafe/data']]) {
    const ids = new Set(readJson(`${dataDir}/facts.json`).map((f) => f.id))
    const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))
    for (const f of walk(path.join(WEB, pages)).filter((x) => x.endsWith('.yaml')))
      for (const m of readFileSync(f, 'utf8').matchAll(/\{fact:([a-z0-9_]+)\}/g)) assert.ok(ids.has(m[1]), `${brand}: ${path.relative(WEB, f)} uses unknown fact ${m[1]}`)
  }
})

// ---------- brand parity ----------
test('both brands define the same fields and every logo, icon and network file they name exists', () => {
  const hl = BRANDS.homelane, dc = BRANDS.designcafe
  assert.deepEqual(Object.keys(hl).sort(), Object.keys(dc).sort())
  for (const b of [hl, dc]) {
    assert.ok(existsSync(path.join(WEB, 'public', b.logo.src)), b.logo.src)
    assert.ok(existsSync(path.join(WEB, 'public', b.icon)), b.icon)
    assert.ok(existsSync(path.join(WEB, 'public', b.favicon)), b.favicon)
    assert.ok(existsSync(path.join(SRC, 'data', b.network)), b.network)
    assert.ok(existsSync(path.join(WEB, b.contentDir, 'data/facts.json')) && existsSync(path.join(WEB, b.contentDir, 'pages')), b.contentDir)
    assert.ok(b.nav.length >= 5 && b.nav.every((n) => n.href.startsWith('/')))
    assert.ok(b.sameAs.every((u) => u.startsWith('https://')))
    assert.equal(b.cta.href, '/estimate'); assert.equal(b.cta.flow, 'estimate')
    assert.match(b.themeColor, /^#[0-9A-Fa-f]{6}$/)
    assert.ok(b.fonts.startsWith('https://fonts.googleapis.com/'))
  }
  assert.notEqual(hl.name, dc.name)
  assert.ok(hl.site.includes('homelane.com') && dc.site.includes('designcafe.com'))
  assert.equal(hl.estimates, true); assert.equal(dc.estimates, false, 'DesignCafe has no rate card')
  assert.equal(hl.payments && dc.payments, true)
})

test('DesignCafe\'s register: its CTA and nav never use words its creative standards ban', () => {
  const DC_BANNED = /\b(free|easy|quick|fastest|lowest|save|discount|package|deal|emi|affordable|hurry|don't miss|made easy|best price|limited time|get a quote|get an estimate|book now)\b/i
  const dc = BRANDS.designcafe
  assert.ok(!DC_BANNED.test(dc.cta.label), dc.cta.label)
  for (const n of dc.nav) assert.ok(!DC_BANNED.test(n.label), n.label)
  assert.ok(!DC_BANNED.test(dc.assistant.costStart))
})

const pagesOf = (dir) => {
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))
  return walk(path.join(WEB, dir)).filter((f) => f.endsWith('.yaml')).map((f) => ({ file: path.relative(path.join(WEB, dir), f), src: readFileSync(f, 'utf8') }))
}
const pageMeta = (src) => ({ path: src.match(/^path:\s*(\S+)/m)?.[1], reviewedBy: src.match(/^reviewedBy:\s*(\S+)/m)?.[1], title: src.match(/^title:\s*(.+)$/m)?.[1] })

test('every page of each brand has a path matching its file, a title and a reviewer who exists', () => {
  for (const [brand, dir, people] of [['homelane', 'src/content/pages', 'src/content/data/people.json'], ['designcafe', 'src/content/designcafe/pages', 'src/content/designcafe/data/people.json']]) {
    const ids = new Set(readJson(people).map((p) => p.id))
    const seen = new Set()
    for (const { file, src } of pagesOf(dir)) {
      const m = pageMeta(src)
      assert.ok(m.path && m.title, `${brand}/${file}`)
      assert.ok(!seen.has(m.path), `${brand}: duplicate path ${m.path}`); seen.add(m.path)
      if (!file.includes('/') && file !== 'home.yaml') assert.equal(m.path, '/' + file.replace(/\.yaml$/, ''), `${brand}/${file}`)
      if (m.reviewedBy) assert.ok(ids.has(m.reviewedBy), `${brand}/${file}: reviewer ${m.reviewedBy} unknown`)
    }
  }
})

test('DesignCafe pages are a subset of HomeLane\'s paths, and the core journey pages exist in both', () => {
  const hl = new Set(pagesOf('src/content/pages').map((p) => pageMeta(p.src).path))
  const dc = pagesOf('src/content/designcafe/pages').map((p) => pageMeta(p.src).path)
  for (const p of dc) assert.ok(hl.has(p), `DesignCafe has ${p} but HomeLane does not`)
  for (const core of ['/', '/estimate', '/how-it-works', '/plan-your-move-in', '/studio-visit', '/modular-kitchen', '/is-my-home-ready', '/cost/home-interiors'])
    assert.ok(hl.has(core) && dc.includes(core), `core page ${core} must exist in both brands`)
})

test('neither brand\'s copy names the other brand', () => {
  for (const { file, src } of pagesOf('src/content/designcafe/pages')) assert.ok(!/HomeLane|Homevista/i.test(src), `designcafe/${file} names HomeLane`)
  for (const { file, src } of pagesOf('src/content/pages')) assert.ok(!/DesignCafe|Design Cafe/i.test(src), `homelane/${file} names DesignCafe`)
  for (const f of ['src/content/designcafe/data/facts.json', 'src/content/designcafe/data/people.json', 'src/content/designcafe/data/studios.json'])
    assert.ok(!/HomeLane/i.test(readFileSync(path.join(WEB, f), 'utf8').replace(/homelane\.com/gi, '')), `${f} names HomeLane`)
})

test('made-up people are marked placeholders and are never an approved real reviewer', () => {
  for (const f of ['src/content/data/people.json', 'src/content/designcafe/data/people.json']) {
    for (const p of readJson(f)) { assert.ok(p.id && p.name && p.role, p.id); if (p.placeholder) assert.notEqual(p.status, 'approved', `${p.id}: a placeholder cannot be approved`) }
  }
})

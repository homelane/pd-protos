// Gated estimate maths (src/server/estimate.ts) and the phone gate (src/server/gate.ts).
// Rule under test (CLAUDE.md / brand.ts): price values leave the server only after a phone number is confirmed;
// the estimate is a range from SpaceCraft designs of the same size band and tier; no building names leave the server.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { loadEstimate, loadGate, loadBrand, readJson, SRC, WEB } from './helpers.mjs'

const EST = await loadEstimate()
const G = await loadGate()
const { BRANDS } = await loadBrand()
const designs = readJson('src/server/gated/designs.json').designs
// The public copy carries an empty placeholder for designs.json, so the tests that price from it skip.
const NO_DATA = designs.length === 0 && 'gated data is not in the public copy'
const ROOMS_ALL = { kitchen: true, wardrobes: 2, living: true, vanities: 2 }

// --- sanitise ---
test('sanitise: clamps size to 1-4 and counts to 0-6, defaults the tier, and refuses an empty request', () => {
  assert.deepEqual(EST.sanitise({ bhk: 9, rooms: { wardrobes: 99, vanities: -3 }, tier: 'platinum' }), { bhk: 4, rooms: { kitchen: false, wardrobes: 6, living: false, vanities: 0 }, tier: 'comfort' })
  assert.equal(EST.sanitise({ bhk: 2, rooms: {} }), null, 'no rooms')
  assert.equal(EST.sanitise(null), null)
  assert.equal(EST.sanitise({ bhk: '3', rooms: { kitchen: 1 }, tier: 'luxury' }).tier, 'luxury')
  assert.deepEqual(EST.TIERS, ['essential', 'comfort', 'luxury'])
})

test('sanitise: a request with no home size is refused', {
  todo: 'MISMATCH: sanitise() clamps with Math.max(1, ...) before its `!bhk` guard, so a missing or zero bhk becomes a 1BHK instead of being refused; the guard is dead code.',
}, () => {
  assert.equal(EST.sanitise({ rooms: { kitchen: true } }), null)
  assert.equal(EST.sanitise({ bhk: 0, rooms: { kitchen: true } }), null)
})

// --- estimate ---
test('estimate: the chosen tier\'s range is lo <= hi, in 5,000 steps, inside the designs it came from', { skip: NO_DATA }, () => {
  for (const tier of ['comfort', 'luxury']) for (const bhk of [2, 3]) {
    const o = EST.estimate({ bhk, rooms: ROOMS_ALL, tier })
    const r = o.byTier[tier]
    assert.ok(Number.isFinite(r.lo) && Number.isFinite(r.hi) && r.lo <= r.hi, `${tier}/${bhk}`)
    assert.equal(r.lo % 5000, 0); assert.equal(r.hi % 5000, 0)
    assert.ok(o.basis > 0, 'at least one SpaceCraft design behind it')
  }
  const c = EST.estimate({ bhk: 3, rooms: ROOMS_ALL, tier: 'comfort' }).byTier
  assert.ok(c.luxury.lo > c.comfort.lo && c.luxury.hi > c.comfort.hi, 'luxury costs more than comfort')
})

test('estimate: more rooms never cost less; a request for nothing extra costs nothing extra', { skip: NO_DATA }, () => {
  const one = EST.estimate({ bhk: 3, rooms: { kitchen: true, wardrobes: 0, living: false, vanities: 0 }, tier: 'comfort' }).byTier.comfort
  const two = EST.estimate({ bhk: 3, rooms: { kitchen: true, wardrobes: 2, living: false, vanities: 0 }, tier: 'comfort' }).byTier.comfort
  const all = EST.estimate({ bhk: 3, rooms: ROOMS_ALL, tier: 'comfort' }).byTier.comfort
  assert.ok(two.lo > one.lo && all.lo > two.lo)
  assert.ok(two.hi > one.hi && all.hi > two.hi)
})

test('estimate: a room line multiplies by quantity and the split names only the rooms asked for', { skip: NO_DATA }, () => {
  const o = EST.estimate({ bhk: 3, rooms: { kitchen: false, wardrobes: 3, living: false, vanities: 0 }, tier: 'comfort' })
  assert.equal(o.split.length, 1)
  assert.equal(o.split[0].qty, 3)
  assert.match(o.split[0].room, /Wardrobe/)
  const single = EST.estimate({ bhk: 3, rooms: { kitchen: false, wardrobes: 1, living: false, vanities: 0 }, tier: 'comfort' }).split[0]
  assert.ok(o.split[0].lo > single.lo * 2.5 && o.split[0].lo < single.lo * 3.5)
})

test('estimate: a minimum 15% spread is kept so a one-design pool is never a single number', { skip: NO_DATA }, () => {
  const o = EST.estimate({ bhk: 3, rooms: { kitchen: false, wardrobes: 0, living: false, vanities: 1 }, tier: 'comfort' })
  for (const s of o.split) assert.ok(s.hi > s.lo, 'a range, not a point')
})

test('estimate: payment schedule uses the published shares and adds up to the middle of the range (to the nearest 5,000)', { skip: NO_DATA }, () => {
  const o = EST.estimate({ bhk: 3, rooms: ROOMS_ALL, tier: 'comfort' })
  const facts = readJson('src/content/data/facts.json')
  const pct = (id) => Number(facts.find((f) => f.id === id).value)
  assert.deepEqual(o.schedule.map((s) => s.share), [pct('pay_book'), pct('pay_design'), pct('pay_factory'), pct('pay_dispatch')])
  assert.equal(o.schedule.reduce((s, x) => s + x.share, 0), 100, 'woodwork shares add to 100%')
  const mid = (o.byTier.comfort.lo + o.byTier.comfort.hi) / 2
  const sum = o.schedule.reduce((s, x) => s + x.amount, 0)
  assert.ok(Math.abs(sum - mid) <= 4 * 2500, `schedule ${sum} vs mid ${mid}`)
  assert.equal(o.gst, Number(facts.find((f) => f.id === 'gst').value))
})

test('estimate: similar cards leave only what the card shows: no template, building or home names', { skip: NO_DATA }, () => {
  const o = EST.estimate({ bhk: 3, rooms: ROOMS_ALL, tier: 'comfort' })
  assert.ok(o.similar.length >= 1 && o.similar.length <= 2)
  const allowed = ['id', 'bhk', 'sqft', 'tier', 'brief', 'rooms', 'unitCount', 'units', 'full', 'image'].sort()
  for (const s of o.similar) assert.deepEqual(Object.keys(s).sort(), allowed)
  const text = JSON.stringify(o)
  for (const d of designs) { assert.ok(!text.includes(d.home), `home name ${d.home} leaked`); assert.ok(!text.includes(d.line), 'the building line leaked') }
  assert.ok(!/Prestige|Lakeside|Eaton|Aspen/i.test(text.replace(/"(id|image)":"[^"]*"/g, '')), 'no building names in the copy')
  if (o.similar.length === 2) assert.notEqual(o.similar[0].id, o.similar[1].id)
  assert.ok(o.similar.every((s) => s.sqft > 0), 'sqft parsed from the design line')
})

test('estimate: similar cards\' ids and image paths carry no template or building slug', {
  todo: 'MISMATCH: estimate.ts says "no template or building names leave the server", but each card\'s id and image are the design id (e.g. lakeside-3bhk-luxe), which starts with the template (building) slug.',
}, () => {
  const o = EST.estimate({ bhk: 3, rooms: ROOMS_ALL, tier: 'comfort' })
  const templates = [...new Set(designs.map((d) => d.template.split('-')[0]))]
  for (const s of o.similar) for (const t of templates) { assert.ok(!s.id.includes(t) && !s.image.includes(t), `${s.id} / ${s.image} names ${t}`) }
})

test('estimate: compact homes with no living storage use the median of same-tier homes that have it', { skip: NO_DATA }, () => {
  const small = EST.estimate({ bhk: 2, rooms: { kitchen: false, wardrobes: 0, living: true, vanities: 0 }, tier: 'comfort' })
  const sc = designs.filter((d) => d.bhk <= 2 && d.tier === 'comfort')
  assert.ok(sc.length > 0)
  assert.ok(small.byTier.comfort.hi > 0, 'priced, not zero')
})

// A real gap: the rate card has no 'essential' designs, yet the site's own ladder offers an essential tier.
test('estimate: an essential-tier request returns a real range or an honest "no estimate", never null prices', {
  todo: 'BUG: designs.json holds no essential-tier SpaceCraft design, so estimate({tier:"essential"}) returns lo/hi Infinity (null in JSON), basis 0 and null schedule amounts; the gate then shows nothing. Needs a fallback or a 404-style honest answer.',
}, () => {
  const o = EST.estimate({ bhk: 3, rooms: ROOMS_ALL, tier: 'essential' })
  assert.ok(o.basis > 0 && Number.isFinite(o.byTier.essential.lo), 'essential has a basis')
})

test('estimate: a non-modular brand gets no personal numbers (DesignCafe has no rate card)', () => {
  assert.equal(BRANDS.homelane.estimates, true)
  assert.equal(BRANDS.designcafe.estimates, false)
  const api = readFileSync(path.join(SRC, 'pages/api/estimate.ts'), 'utf8')
  assert.match(api, /if \(!BRAND\.estimates\)[^\n]*404/)
})

// --- gating ---
test('the estimate endpoint refuses before it reads anything: no cookie, no numbers', () => {
  const api = readFileSync(path.join(SRC, 'pages/api/estimate.ts'), 'utf8')
  const iAccess = api.indexOf('hasAccess(cookies)')
  const iLocked = api.indexOf('401')
  const iEstimate = api.indexOf('estimate(input)')
  assert.ok(iAccess > 0 && iLocked > iAccess && iEstimate > iLocked, 'access is checked, 401 returned, and only then estimate() is called')
  assert.match(api, /no-store/)
})

test('only server code imports the gated files (never a page, island or lib)', () => {
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))
  const hits = walk(SRC).filter((f) => /\.(ts|tsx|astro|mjs|js)$/.test(f) && /gated\/(designs|rates|spacecraft-projects\.raw)/.test(readFileSync(f, 'utf8'))).map((f) => path.relative(SRC, f))
  assert.ok(hits.includes('server/estimate.ts'), 'the estimate does use the gated designs')
  for (const f of hits) assert.ok(f.startsWith('server/') || f.startsWith('pages/api/') || f.startsWith('pages/internal'), `${f} imports a gated file but is not server code or the dev-only internal page`)
})

// --- phone gate ---
const jar = () => { const m = new Map(); return { set: (k, v) => m.set(k, { value: v }), get: (k) => m.get(k), _m: m } }

test('normalisePhone: 10-digit Indian mobiles starting 6-9, with +91/91/0 prefixes dropped', () => {
  assert.equal(G.normalisePhone('+91 98450 12345'), '9845012345')
  assert.equal(G.normalisePhone('919845012345'), '9845012345')
  assert.equal(G.normalisePhone('09845012345'), '9845012345')
  assert.equal(G.normalisePhone('98450-12345'), '9845012345')
  for (const bad of ['12345', '5123456789', '98450123456', '', null, undefined, 'abcdefghij']) assert.equal(G.normalisePhone(bad), null, String(bad))
})

test('OTP: dummy code 1234 per PD, a real pending code works once, wrong codes fail, the outbox masks the number', () => {
  assert.equal(G.DUMMY_CODE, '1234')
  const code = G.startOtp('9845012345')
  assert.match(code, /^\d{4}$/)
  assert.equal(G.outbox[0].code, code)
  assert.ok(!G.outbox[0].to.includes('98450'), 'outbox shows only the last 4 digits')
  assert.match(G.outbox[0].to, /2345$/)
  assert.equal(G.checkOtp('9845012345', '0000' === code ? '1111' : '0000'), false)
  assert.equal(G.checkOtp('9845012345', code), true)
  assert.equal(G.checkOtp('9845012345', code), false, 'a used code is gone')
  G.startOtp('9123456780'); assert.equal(G.checkOtp('9123456780', ' 1234 '), true, 'the dummy code works for any number after Send code')
  assert.equal(G.checkOtp('9000000000', 'zzzz'), false, 'nothing pending')
  assert.equal(G.checkOtp('9000000000', '1234'), false, 'dummy code needs a pending send off Vercel')
})

test('grant / hasAccess: a signed cookie opens the gate; tampering, a bad shape or expiry does not; only the last 4 digits are stored', () => {
  const c = jar()
  assert.equal(G.hasAccess(c), null, 'no cookie, no access')
  G.grant(c, '9845012345', 'HOME-1')
  const raw = c.get(G.COOKIE).value
  assert.deepEqual(G.hasAccess(c), { last4: '2345', homeId: 'HOME-1' })
  assert.ok(!Buffer.from(raw.split('.')[0], 'base64url').toString().includes('98450'), 'full number is not in the cookie')
  const [payload, sig] = raw.split('.')
  const forged = Buffer.from(JSON.stringify({ p: '0000', t: Date.now(), h: null })).toString('base64url')
  for (const bad of [`${forged}.${sig}`, `${payload}.x${sig.slice(1)}`, payload, `.${sig}`, 'junk']) { const j = jar(); j.set(G.COOKIE, bad); assert.equal(G.hasAccess(j), null, bad.slice(0, 20)) }
  // expired: a payload 31 days old, correctly signed by the module's own grant at a faked clock
  const realNow = Date.now
  Date.now = () => realNow() - 31 * 86_400_000
  const old = jar(); G.grant(old, '9845012345'); Date.now = realNow
  assert.equal(G.hasAccess(old), null, 'a 31-day-old grant has expired')
  const fresh = jar(); G.grant(fresh, '9845012345'); assert.equal(G.hasAccess(fresh).homeId, null)
  const setOpts = []; G.grant({ set: (k, v, o) => setOpts.push(o) }, '9845012345')
  assert.equal(setOpts[0].httpOnly, true); assert.equal(setOpts[0].sameSite, 'lax'); assert.equal(setOpts[0].maxAge, 30 * 86400)
})

test('the gate\'s default secret is only a prototype fallback: GATE_SECRET must be set where it is deployed', () => {
  const src = readFileSync(path.join(SRC, 'server/gate.ts'), 'utf8')
  assert.match(src, /process\.env\.GATE_SECRET \?\? 'prototype-only-secret/)
})

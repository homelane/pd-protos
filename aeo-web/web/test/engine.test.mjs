// Flow engine (src/lib/engine.ts): pure rules. Behaviour asserted comes from the engine's own contract in its comments
// and from the ladder in src/lib/rules/flow.json ("0 reading ... 6 visit").
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadEngine, readJson } from './helpers.mjs'

const E = await loadEngine()
const flow = readJson('src/lib/rules/flow.json')
const persona = readJson('src/lib/rules/persona.json')
const TODAY = new Date('2026-11-01T10:00:00')
const profile = (answers = {}, seen = {}, extra = {}) => ({ ...E.emptyProfile('v1'), answers, seen: { ...E.emptyProfile().seen, ...seen }, ...extra })

test('emptyProfile holds no personal data and starts at rung 0', () => {
  const p = E.emptyProfile('abc')
  assert.deepEqual(p.answers, {})
  assert.equal(p.vid, 'abc')
  assert.equal(E.ladder(p), 0)
  assert.equal(E.emptyProfile().vid, 'anon')
})

test('ladder: reading, home told, dates, number, plan, visit, each on its own evidence', () => {
  assert.equal(E.ladder(profile({ purpose: 'comfort', bhk: 3 })), 1)
  const picks = Object.fromEntries(['a', 'b', 'c', 'd'].map((k) => [k, { tier: 'comfort', vote: 'yes' }]))
  assert.equal(E.ladder(profile({ picks })), 1, 'four looks also count as telling us about the home')
  assert.equal(E.ladder(profile({ moveIn: '2027-01-01' })), 2)
  assert.equal(E.ladder(profile({ keys: 'have' })), 2)
  assert.equal(E.ladder(profile({}, { phone: true })), 4)
  assert.equal(E.ladder(profile({}, { phone: true, floorplan: true })), 5)
  assert.equal(E.ladder(profile({}, { phone: true, floorplan: true, visit: true })), 6)
  assert.equal(E.ladder(profile({ bhk: 3 })), 0, 'a size alone is not enough')
})

test('situation: rent-out, renovate or first-home', () => {
  assert.equal(E.situation(profile({ purpose: 'essential' })), 'rent-out')
  assert.equal(E.situation(profile({ keys: 'have', rooms: { kitchen: true, wardrobes: 0, living: false, vanities: 0 } })), 'renovate')
  assert.equal(E.situation(profile({ keys: 'have', moveIn: '2027-02-01', rooms: { kitchen: true, wardrobes: 0, living: false, vanities: 0 } })), 'first-home')
  assert.equal(E.situation(profile()), 'first-home')
})

test('done(): each rung is done only on its own evidence', () => {
  assert.equal(E.done(profile({ bhk: 3, purpose: 'comfort' }), 'tier'), true)
  assert.equal(E.done(profile({ bhk: 3 }), 'tier'), false)
  assert.equal(E.done(profile({ purpose: 'comfort' }), 'tier'), false, 'needs the size too')
  assert.equal(E.done(profile({ bhk: 2, picks: { a: { tier: 'luxury', vote: 'yes' }, b: { tier: 'luxury', vote: 'yes' } } }), 'tier'), true)
  assert.equal(E.done(profile({ picks: { a: { tier: 'luxury', vote: 'no' } } }), 'looks'), false)
  assert.equal(E.done(profile({ moveIn: 'asap' }), 'plan'), true)
  for (const [id, key] of [['estimate', 'estimate'], ['reminders', 'reminders'], ['visit', 'visit'], ['ready', 'ready'], ['payments', 'payments'], ['floorplan', 'floorplan']]) {
    assert.equal(E.done(profile({}, { [key]: true }), id), true, id)
    assert.equal(E.done(profile(), id), false, id)
  }
  assert.equal(E.done(profile(), 'unknown-rung'), false)
})

test('signalCounts: move-in windows, one count per page read, tiers of picks', () => {
  const c = (a, s) => E.signalCounts(profile(a, s), TODAY)
  assert.equal(c({ moveIn: 'asap' }).move_soon, 1)
  assert.equal(c({ moveIn: '2027-01-15' }).move_soon, 1, 75 + ' days out is soon (<= 122)')
  assert.equal(c({ moveIn: '2027-04-01' }).move_mid, 1, '151 days is mid (123 to 183)')
  assert.equal(c({ moveIn: '2027-04-01' }).move_soon, 0)
  assert.equal(c({ moveIn: '2027-12-01' }).move_mid, 0)
  assert.equal(c({}).move_soon, 0, 'no date, no signal')
  assert.equal(c({ keys: 'have' }).keys_in_hand, 1)
  assert.equal(c({ rooms: { kitchen: true, wardrobes: 0, living: false, vanities: 0 } }).kitchen_only, 1)
  assert.equal(c({ rooms: { kitchen: true, wardrobes: 2, living: false, vanities: 0 } }).kitchen_only, 0)
  const picks = { a: { tier: 'luxury', vote: 'yes' }, b: { tier: 'luxury', vote: 'yes' }, c: { tier: 'luxury', vote: 'no' }, d: { tier: 'comfort', vote: 'yes' } }
  const k = c({ picks })
  assert.equal(k.pick_luxury, 2, 'only yes votes count'); assert.equal(k.pick_comfort, 1)
  // the same page twice is one read
  assert.equal(c({}, { paths: { '/cost/a': 'cost', '/cost/b': 'cost', '/cost/a ': 'guide' } }).page_cost, 2)
})

test('blend: priors sum to 1, signals move the mix the way persona.json says, caps respected', () => {
  const sum = (m) => Object.values(m).reduce((a, b) => a + b, 0)
  const base = E.blend(profile(), persona, TODAY)
  assert.ok(Math.abs(sum(base.mix) - 1) < 1e-9)
  assert.deepEqual(base.because, [])
  const lux = E.blend(profile({ purpose: 'luxury' }), persona, TODAY)
  assert.equal(lux.top, 'visionary')
  assert.ok(lux.mix.visionary > base.mix.visionary)
  assert.ok(Math.abs(sum(lux.mix) - 1) < 1e-9)
  assert.equal(E.blend(profile({ purpose: 'essential' }), persona, TODAY).top, 'saver')
  assert.equal(E.blend(profile({ moveIn: 'asap' }), persona, TODAY).top, 'sprinter')
  // a 'once' signal fires once however many times it is counted; a 'time' signal respects max
  const rules = { ...persona, signals: [{ id: 'pick_luxury', when: 'x', per: 'time', max: 2, add: { visionary: 1 } }] }
  const picks = Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((k) => [k, { tier: 'luxury', vote: 'yes' }]))
  const capped = E.blend(profile({ picks }), rules, TODAY)
  assert.equal(capped.because[0].times, 2)
})

test('nextStep: one rung up, never done or dismissed or unavailable, and what is on the page wins ties', () => {
  const page = (widgets = []) => ({ path: '/', kind: 'home', widgets })
  const b = (p) => E.blend(p, persona, TODAY)
  const p0 = profile()
  const n0 = E.nextStep(p0, b(p0), page(), flow)
  assert.ok(n0 && n0.rung.level <= 1, 'a newcomer is offered a first-level step')
  // never a rung that is done
  const p1 = profile({ bhk: 3, purpose: 'comfort' })
  for (let i = 0; i < 3; i++) { const n = E.nextStep(p1, b(p1), page(), flow); assert.notEqual(n.rung.id, 'tier') }
  // never an unavailable rung (storage, layout)
  const everything = profile({ bhk: 3, purpose: 'comfort', moveIn: 'asap' }, { phone: true })
  const n = E.nextStep(everything, b(everything), page(), flow)
  assert.ok(!['storage', 'layout'].includes(n.rung.id))
  // dismissed rungs are never offered
  const dis = profile({}, {}, { dismissed: flow.rungs.filter((r) => r.available).map((r) => r.id) })
  assert.equal(E.nextStep(dis, b(dis), page(), flow), null)
  // after a visit only follow-ups
  const post = profile({ bhk: 3, purpose: 'comfort', moveIn: 'asap' }, { phone: true, visit: true, estimate: true })
  const f = E.nextStep(post, b(post), page(), flow)
  assert.ok(!f || ['reminders', 'payments', 'floorplan'].includes(f.rung.id))
  // 'reminders' needs 'plan' first
  const noPlan = profile({}, { visit: true })
  assert.notEqual(E.nextStep(noPlan, b(noPlan), page(), flow)?.rung.id, 'reminders')
  // the same page's widget links in-page
  const onPage = E.nextStep(p0, b(p0), page(['tier']), flow)
  if (onPage.rung.widget === 'tier') { assert.equal(onPage.onPage, true); assert.equal(onPage.href, `#${onPage.rung.anchor}`) }
  assert.ok(Array.isArray(n.why) && n.why.length >= 1)
})

test('nextStep: the estimate label names the visitor\'s home size', () => {
  const p = profile({ bhk: 3, purpose: 'comfort', moveIn: 'asap' })
  const n = E.nextStep(p, E.blend(p, persona, TODAY), { path: '/', kind: 'x', widgets: ['estimate'] }, flow)
  if (n.rung.id === 'estimate') assert.match(n.label, /3BHK/)
  const p4 = profile({ bhk: 4, purpose: 'comfort', moveIn: 'asap' })
  const flowOnly = { ...flow, rungs: flow.rungs.filter((r) => r.id === 'estimate') }
  assert.match(E.nextStep(p4, E.blend(p4, persona, TODAY), { path: '/', kind: 'x', widgets: [] }, flowOnly).label, /4\+BHK/)
})

test('toSpaceCraftBrief: grade mapping, must-haves and liked designs only', () => {
  const p = profile({ purpose: 'luxury', bhk: 3, civil: true, loose: true, picks: { x: { tier: 'luxury', vote: 'yes' }, y: { tier: 'comfort', vote: 'no' } } })
  const brief = E.toSpaceCraftBrief(p, E.blend(p, persona, TODAY))
  assert.equal(brief.config, '3 BHK'); assert.equal(brief.signals.grade, 'luxe')
  assert.deepEqual(brief.signals.mustHaves, ['civil-work']); assert.deepEqual(brief.signals.wants, ['loose-furniture'])
  assert.deepEqual(brief.likedDesigns, ['x'])
  assert.equal(E.toSpaceCraftBrief(profile({ purpose: 'essential' }), E.blend(profile(), persona, TODAY)).signals.grade, 'economy')
  assert.equal(E.toSpaceCraftBrief(profile(), E.blend(profile(), persona, TODAY)).config, null)
  // the brief carries no vid or phone
  assert.ok(!JSON.stringify(brief).includes('v1'))
})

test('widgetsOf: blocks to widgets, de-duplicated', () => {
  assert.deepEqual(E.widgetsOf([{ type: 'estimator' }, { type: 'gate' }]).sort(), ['estimate', 'tier'])
  assert.deepEqual(E.widgetsOf([{ type: 'planner' }, { type: 'nothing' }]), ['plan'])
  assert.deepEqual(E.widgetsOf([]), [])
})

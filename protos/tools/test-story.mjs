// npm run test:story: the hand-offs between the apps, end to end, on throwaway copies.
// It starts its own Roster sandbox, Timeline and website on spare ports with temporary data, walks one home from
// the website to a published plan through each app's real interface, checks Roster's trail, then removes it all.
// Nothing it does reaches the shared sandbox, SpaceCraft's libraries, Timeline's plans or the website's .data.
//   npm run test:story              run and clean up
//   npm run test:story -- --keep    leave the copies running to look at; Ctrl-C ends them
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import vm from 'node:vm'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { P, SHARED_LEDGER, bold, dim, freePort, loadCatalogue, mark, probe, run, start, stop, waitFor } from './lib.mjs'

const KEEP = process.argv.includes('--keep')
const MARK = 'protos-story-test' // written into everything this test sends, so a leak would be found
const PHONE = '9990001234'
const tmp = mkdtempSync(path.join(tmpdir(), 'protos-story-'))
const BUILD = P('AEO Web Alterego/web/node_modules/.cache/protos-story')
const children = []
const t0 = Date.now()
let failed = false
let passed = 0
const ctx = {}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const plus = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
function expect(cond, msg) { if (!cond) throw new Error(msg) }
async function http(method, url, body, headers = {}) {
  const r = await fetch(url, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await r.text()
  let json = null
  try { json = JSON.parse(text) } catch {}
  return { status: r.status, ok: r.ok, json, text, headers: r.headers }
}
/** Retry fn until it returns a truthy value or time runs out (Timeline caches Roster for 5 s). */
async function eventually(fn, ms = 12000) {
  const end = Date.now() + ms
  let last
  while (Date.now() < end) {
    last = await fn()
    if (last && last.done) return last
    await sleep(700)
  }
  return last
}
async function step(title, fn) {
  if (failed) { console.log(`  ${mark.skip} ${dim(title)}`); return }
  const s = Date.now()
  try {
    const detail = await fn()
    passed++
    console.log(`  ${mark.pass} ${title} ${dim(`· ${detail} · ${((Date.now() - s) / 1000).toFixed(1)}s`)}`)
  } catch (e) {
    failed = true
    console.log(`  ${mark.fail} ${bold(title)}\n      ${e.message.split('\n').join('\n      ')}`)
  }
}
const quietStart = (label, cmd, opts) => { const c = start(label, cmd, { ...opts, quiet: true }); children.push(c); return c }
async function upOrTail(child, url, opts) {
  const exited = new Promise((res) => child.once('exit', () => res('exited')))
  const r = await Promise.race([waitFor(url, opts), exited])
  if (!r || r === 'exited') throw new Error(`${r === 'exited' ? 'it stopped' : 'no answer'} at ${url}\n${child.tail()}`)
  return r
}

// What the shared world looks like before; the test must leave no trace in it.
const sharedBefore = await probe(`${SHARED_LEDGER}/api/health`)
const OUTSIDE = ['AEO Web Alterego/web/.data/leads.json', 'AEO Web Alterego/web/.data/events.jsonl', 'Timeline Alterego/server/data/plans.json']

async function cleanup() {
  await Promise.all(children.map((c) => stop(c)))
  rmSync(tmp, { recursive: true, force: true })
  rmSync(BUILD, { recursive: true, force: true })
}
let ending = false
process.on('SIGINT', async () => {
  if (ending) return // npm passes Ctrl-C on as well: stop once
  ending = true
  console.log(dim('\nStopping the copies…'))
  await cleanup()
  process.exit(failed ? 1 : 130)
})

const [SBP, TLP, WSP] = [await freePort(), await freePort(), await freePort()]
const SB = `http://127.0.0.1:${SBP}`, TL = `http://127.0.0.1:${TLP}`, WS = `http://127.0.0.1:${WSP}`
console.log(bold('Protos story test') + dim(` · throwaway sandbox :${SBP} · Timeline :${TLP} · website :${WSP}`))

await step('SpaceCraft catalogue (from SKU Creator) loads', async () => {
  const cat = loadCatalogue()
  const items = cat.items || []
  expect(items.length > 0, 'hl_catalogue.js holds no SKUs')
  const want = ['hl_b2s_800', 'hl_sb2s_v1_1000', 'hl_h3dr_900', 'hl_w2s_900', 'hl_w1s_600', 'hl_hw_2s_1000']
  let picked = want.map((id) => items.find((i) => i.id === id)).filter(Boolean)
  if (picked.length < 3) picked = items.filter((i) => i.price > 0).slice(0, 6)
  const sku = (x) => ({ kind: 'module', code: x.code, sku: x.sku_id, name: x.name, group: x.group, w: x.w_mm, d: x.d_mm, h: x.h_mm, qty: 1, price: x.price, materials: x.materials })
  const kitchen = picked.filter((x) => x.id !== 'hl_hw_2s_1000').map(sku)
  const wardrobe = picked.filter((x) => x.id === 'hl_hw_2s_1000').map(sku)
  ctx.rooms = [{ room: 'Kitchen', items: kitchen }, ...(wardrobe.length ? [{ room: 'M. Bedroom', items: wardrobe }] : [])]
  return `${items.length} SKUs; the test design uses ${picked.length} of them`
})

await step('Roster sandbox starts and seeds journeys 2–4 (with SpaceCraft and Timeline code)', async () => {
  const sb = quietStart('sandbox', 'node src/index.js', {
    cwd: P('OMS Alterego/oms-console/server'),
    env: { ROSTER_MODE: 'sandbox', PORT: String(SBP), ROSTER_DATA: path.join(tmp, 'pg'), ROSTER_CONTEXT: path.join(tmp, 'context'), ROSTER_SAVEPOINTS: path.join(tmp, 'savepoints'), ROSTER_POLL_FAST: '3600000' },
  })
  await upOrTail(sb, `${SB}/api/health`, { ms: 90000 })
  const b = await run('node scripts/sandbox-baseline.js', { cwd: P('OMS Alterego/oms-console/server'), env: { ROSTER_SANDBOX_LEDGER: SB } })
  expect(b.code === 0, `sandbox:baseline failed:\n${b.out.split('\n').slice(-12).join('\n')}`)
  const h = (await probe(`${SB}/api/health`)).json
  expect(h.sandbox && h.homes === 3, `expected the 3 seeded homes, found ${h.homes}`)
  ctx.day = h.today
  return `day ${h.today}, ${h.homes} homes, ${h.live.n} events, context adopted`
})

// npm run journey works on its own copies of the apps' files here, never the real ones
const J = { root: path.join(tmp, 'files'), snaps: path.join(tmp, 'journeys') }
const jEnv = { JOURNEY_LEDGER: SB, JOURNEY_FILES_ROOT: J.root, JOURNEY_SNAP_DIR: J.snaps, JOURNEY_SAVEPOINTS: path.join(tmp, 'savepoints') }
const jHomes = path.join(J.root, 'SpaceCraft Alterego/spacecraft-homes')
const jDrawings = path.join(J.root, 'SpaceCraft Alterego/spacecraft-drawings')   // a home's 2D drawings, by the same id
const jPlan = path.join(J.root, 'SpaceCraft Alterego/spacecraft-plans/template-test-2bhk-1180.json')
const jTl = path.join(J.root, 'Timeline Alterego/server/data/plans.json')
const journey = (cmd) => run(`node tools/journey.mjs ${cmd} --yes`, { cwd: P(), env: jEnv })

await step('Journeys: a save point of Roster and the apps\' files', async () => {
  mkdirSync(jHomes, { recursive: true })
  mkdirSync(path.dirname(jPlan), { recursive: true })
  mkdirSync(path.dirname(jTl), { recursive: true })
  // a confirmed plan another (non-journey) home has already taught something
  writeFileSync(jPlan, JSON.stringify({ id: 'template-test-2bhk-1180', name: 'Test 2 BHK', version: 2, plan: { rooms: [] }, homes: ['tmp-other'], learned: { Kitchen: { at: '2026-10-01', home: 'tmp-other' } } }))
  writeFileSync(jTl, '[]\n')
  const r = await run('node tools/journey.mjs save story-start', { cwd: P(), env: jEnv })
  expect(r.code === 0, `journey save failed:\n${r.out.split('\n').slice(-8).join('\n')}`)
  expect(existsSync(path.join(J.snaps, 'story-start/meta.json')), 'no snapshot of the apps\' files was written')
  return 'save point "story-start" taken'
})

await step('Timeline starts on the sandbox and lists its homes', async () => {
  const data = path.join(tmp, 'timeline-data')
  cpSync(P('Timeline Alterego/server/data'), data, { recursive: true, filter: (f) => !/plans\.json$|assumptions\.local\.json$/.test(f) })
  writeFileSync(path.join(data, 'plans.json'), '[]\n')
  const tl = quietStart('timeline', 'node src/index.js', { cwd: P('Timeline Alterego/server'), env: { PORT: String(TLP), DATA_DIR: data, ROSTER_LEDGER: SB } })
  await upOrTail(tl, `${TL}/api/health`, { ms: 30000 })
  const r = await http('GET', `${TL}/api/customers?q=Ben-T`)
  const roster = (r.json?.customers || []).filter((c) => c.roster)
  expect(roster.length === 3, `expected Timeline to list the sandbox's 3 homes, got ${roster.length}`)
  return roster.map((c) => c.customerId.slice(-2)).join(', ') + ' from Roster'
})

await step('Website builds and starts on the sandbox day', async () => {
  const b = await run(`npx astro build --outDir "${BUILD}"`, { cwd: P('AEO Web Alterego/web') })
  expect(b.code === 0 && existsSync(path.join(BUILD, 'server/entry.mjs')), `astro build failed:\n${b.out.split('\n').slice(-15).join('\n')}`)
  const ws = quietStart('website', `node "${path.join(BUILD, 'server/entry.mjs')}"`, {
    cwd: P('AEO Web Alterego/web'),
    env: { HOST: '127.0.0.1', PORT: String(WSP), ROSTER_LEDGER: SB, SITE_DATA_DIR: path.join(tmp, 'site-data'), GATE_SECRET: `story-${Date.now()}` },
  })
  const r = await upOrTail(ws, `${WS}/api/clock`, { ms: 30000, until: (x) => x && x.ok && x.json && x.json.today })
  expect(r.json.today === ctx.day, `website shows ${r.json.today}, sandbox is on ${ctx.day}`)
  return `/api/clock says ${r.json.today}`
})

await step('Website: a confirmed phone number becomes a new Roster home', async () => {
  const head = { origin: WS }
  const s = await http('POST', `${WS}/api/gate/start`, { phone: PHONE, consent: true, whatsapp: true, page: `/${MARK}`, referrer: '', brief: { source: MARK, bhk: 2, rooms: ['kitchen', 'wardrobes'], tier: 'comfort' } }, head)
  expect(s.ok, `gate/start: ${s.status} ${s.text}`)
  const v = await http('POST', `${WS}/api/gate/verify`, { phone: PHONE, code: '1234', page: `/${MARK}` }, head)
  expect(v.ok, `gate/verify with code 1234: ${v.status} ${v.text}`)
  const cookie = (v.headers.getSetCookie?.() || []).find((c) => c.startsWith('hl_gate='))
  expect(cookie, 'no hl_gate cookie came back')
  ctx.cookie = cookie.split(';')[0]
  const payload = JSON.parse(Buffer.from(ctx.cookie.slice('hl_gate='.length).split('.')[0], 'base64url').toString())
  ctx.id = payload.h
  expect(/^Ben-T-30200000\d\d$/.test(ctx.id || ''), `the cookie carries no test home ID (got ${ctx.id})`)
  const o = await http('GET', `${SB}/api/orders/${ctx.id}/events`)
  const types = (o.json?.events || []).map((e) => e.type)
  expect(types.includes('order.created'), `Roster has no order.created for ${ctx.id}: ${types.join(', ')}`)
  return `${ctx.id} created (${types.join(', ')})`
})

await step('Website: the estimate seen and the studio visit reach Roster', async () => {
  const head = { origin: WS, cookie: ctx.cookie }
  const e = await http('POST', `${WS}/api/estimate`, { bhk: 2, rooms: { kitchen: true, wardrobes: 2, living: true, vanities: 0 }, tier: 'comfort' }, head)
  expect(e.ok && e.json?.byTier, `estimate: ${e.status} ${e.text.slice(0, 200)}`)
  const visit = plus(ctx.day, 3)
  const b = await http('POST', `${WS}/api/book`, { mode: 'studio', day: visit, studio: 'bengaluru-hsr-layout', page: `/${MARK}`, context: { time: '11:00', tier: 'comfort' } }, head)
  expect(b.ok, `book: ${b.status} ${b.text}`)
  const ev = (await http('GET', `${SB}/api/orders/${ctx.id}/events`)).json.events
  const est = ev.find((x) => x.type === 'lead.estimate')
  const appt = ev.find((x) => x.type === 'appointment.booked')
  expect(est, 'no lead.estimate on the home')
  expect(appt, 'no appointment.booked on the home')
  const c = e.json.byTier.comfort
  return `estimate ₹${(c.lo / 1e5).toFixed(1)}–${(c.hi / 1e5).toFixed(1)}L, visit on ${visit}`
})

await step('SpaceCraft: design, quote, quote used and BOM sent to Roster', async () => {
  const require = createRequire(import.meta.url)
  const RosterLink = require(P('SpaceCraft Alterego/prototype-3/js/roster_link.js'))
  RosterLink.url = SB
  const version = await RosterLink.nextVersion(ctx.id)
  const input = { customerId: ctx.id, customerName: ctx.id, property: { name: 'Test site', config: '2 BHK', city: 'Bengaluru' }, designer: 'V. Sen', version, rooms: ctx.rooms, note: MARK }
  const events = RosterLink.eventsFor(input)
  events.push({ type: 'quote.used', data: { version, note: MARK } })
  events.push(RosterLink.bomEvent({ version, designVersion: version, rooms: ctx.rooms }))
  const out = await RosterLink.post(ctx.id, events)
  const bad = out.find((x) => !x.ok)
  expect(!bad && out.length === events.length, `Roster refused ${bad ? JSON.stringify(bad).slice(0, 300) : 'part of the send'}`)
  const q = (await http('GET', `${SB}/api/quotes?customerId=${encodeURIComponent(ctx.id)}`)).json?.quotes || []
  expect(q.length === 1 && q[0].version === version, `Roster holds ${q.length} quote(s) for the home`)
  ctx.quote = q[0]
  return `v${version}, ${ctx.rooms.reduce((n, r) => n + r.items.length, 0)} modules, ₹${(q[0].finalQuoteValue / 1e5).toFixed(2)}L`
})

await step('Timeline: sees the quote and plans it on the sandbox day', async () => {
  const r = await eventually(async () => {
    const p = await http('POST', `${TL}/api/plan`, { quoteUuid: ctx.quote.quoteUuid })
    return { done: p.ok, p }
  })
  expect(r?.done, `Timeline could not plan ${ctx.quote.quoteUuid}: ${r?.p.status} ${r?.p.text.slice(0, 200)}`)
  const plan = r.p.json.plan
  expect(plan.today === ctx.day, `Timeline planned as of ${plan.today}, the sandbox is on ${ctx.day}`)
  return `as of ${plan.today}: ${plan.verdict?.headline || plan.verdict?.status}`
})

await step('Roster: the home books (Salesforce stand-in) and Timeline publishes the plan of record', async () => {
  const b = await http('POST', `${SB}/api/events`, { orderId: ctx.id, source: 'salesforce', event: { type: 'order.booked', data: { value: ctx.quote.finalQuoteValue } } })
  expect(b.ok && b.json?.ok, `Roster refused order.booked: ${b.text.slice(0, 200)}`)
  const r = await eventually(async () => {
    const p = await http('POST', `${TL}/api/roster/publish`, { quoteUuid: ctx.quote.quoteUuid })
    return { done: p.ok, p }
  })
  expect(r?.done, `publish: ${r?.p.status} ${r?.p.text.slice(0, 200)}`)
  const ev = (await http('GET', `${SB}/api/orders/${ctx.id}/events`)).json.events
  const plan = ev.find((x) => x.type === 'plan.set')
  expect(plan, 'Roster has no plan.set for the home')
  return `plan.set from ${plan.app || plan.actor?.app}`
})

await step('One clock: a day moved in Roster moves the website and Timeline', async () => {
  const c = await http('POST', `${SB}/api/clock`, { advanceDays: 7 })
  const to = plus(ctx.day, 7)
  expect(c.ok && c.json?.today === to, `the sandbox clock did not move to ${to}: ${c.text}`)
  const w = await http('GET', `${WS}/api/clock`)
  expect(w.json?.today === to, `website still shows ${w.json?.today}`)
  const r = await eventually(async () => {
    const p = await http('POST', `${TL}/api/plan`, { quoteUuid: ctx.quote.quoteUuid })
    return { done: p.json?.plan?.today === to, p }
  })
  expect(r?.done, `Timeline still plans as of ${r?.p.json?.plan?.today}`)
  return `${ctx.day} → ${to} on all three`
})

await step("Roster: the home's trail holds every hand-off, in order", async () => {
  const ev = (await http('GET', `${SB}/api/orders/${ctx.id}/events`)).json.events
  const types = ev.map((e) => e.type)
  const want = ['order.created', 'lead.estimate', 'appointment.booked', 'design.version', 'quote.version', 'quote.used', 'bom.version', 'order.booked', 'plan.set']
  const idx = want.map((t) => types.indexOf(t))
  const missing = want.filter((t, i) => idx[i] < 0)
  expect(!missing.length, `missing from the trail: ${missing.join(', ')}`)
  const disorder = want.slice(1).filter((t, i) => idx[i + 1] < idx[i])
  expect(!disorder.length, `out of order: ${disorder.join(', ')} (trail: ${types.join(', ')})`)
  const apps = [...new Set(ev.map((e) => e.app))]
  return `${want.length} hand-offs from ${apps.join(', ')}`
})

await step('Journeys: reset journey 1 to the save point; journey 2, other homes\' lessons and the clock stay', async () => {
  // what SpaceCraft and Timeline would have written for journey 1 during the walk
  const hid = `roster-${ctx.id.toLowerCase()}`
  writeFileSync(path.join(jHomes, `${hid}.json`), JSON.stringify({ id: hid, project: { rosterId: ctx.id, source: 'roster' }, planId: 'template-test-2bhk-1180' }))
  mkdirSync(jDrawings, { recursive: true })
  writeFileSync(path.join(jDrawings, `${hid}.json`), JSON.stringify({ id: hid, set: { rooms: [] }, site: { walls: { 'K|0|T': { len: 3000 } } } }))
  const plan = JSON.parse(readFileSync(jPlan, 'utf8'))
  plan.homes.push(hid)
  plan.learned.Living = { at: '2026-10-11', home: hid }
  writeFileSync(jPlan, JSON.stringify(plan))
  writeFileSync(jTl, JSON.stringify([{ id: 'p1', customerId: ctx.id }, { id: 'p2', customerId: 'Ben-T-3020000002' }]))
  // journey 2 moves on after the save point; that must survive
  const e2 = await http('POST', `${SB}/api/events`, { orderId: 'Ben-T-3020000002', source: 'website', event: { type: 'lead.estimate', data: { config: '3 BHK', tier: 'essential', rooms: ['kitchen'], note: MARK } } })
  expect(e2.ok, `could not add to journey 2: ${e2.text}`)
  const n2 = (await http('GET', `${SB}/api/orders/Ben-T-3020000002/events`)).json.events.length
  ctx.n1 = (await http('GET', `${SB}/api/orders/${ctx.id}/events`)).json.events.length
  const day = (await probe(`${SB}/api/health`)).json.today

  const r = await journey(`reset ${ctx.id.slice(-2)} --to story-start`)
  expect(r.code === 0, `journey reset failed:\n${r.out.split('\n').slice(-10).join('\n')}`)
  const after1 = await http('GET', `${SB}/api/orders/${ctx.id}/events`)
  const n1 = after1.ok ? (after1.json.events || []).length : 0
  expect(n1 === 0, `${ctx.id} still has ${n1} events`)
  expect((await http('GET', `${SB}/api/orders/Ben-T-3020000002/events`)).json.events.length === n2, 'journey 2 lost events')
  expect((await probe(`${SB}/api/health`)).json.today === day, 'the clock moved')
  expect(!existsSync(path.join(jHomes, `${hid}.json`)), "journey 1's SpaceCraft home is still there")
  expect(!existsSync(path.join(jDrawings, `${hid}.json`)), "journey 1's 2D drawings are still there")
  const p = JSON.parse(readFileSync(jPlan, 'utf8'))
  expect(!p.learned.Living && p.learned.Kitchen && JSON.stringify(p.homes) === '["tmp-other"]', `the plan was not put back right: ${JSON.stringify({ learned: Object.keys(p.learned), homes: p.homes })}`)
  const tl = JSON.parse(readFileSync(jTl, 'utf8'))
  expect(tl.length === 1 && tl[0].id === 'p2', `Timeline plans: ${JSON.stringify(tl)}`)
  return `${ctx.n1} events, its SpaceCraft home and drawings, its plan lesson and its Timeline plan gone; journey 2 (${n2} events), the other lesson and day ${day} kept`
})

await step('Journeys: undo puts journey 1 back', async () => {
  const r = await journey('undo')
  expect(r.code === 0, `journey undo failed:\n${r.out.split('\n').slice(-10).join('\n')}`)
  const n1 = (await http('GET', `${SB}/api/orders/${ctx.id}/events`)).json.events.length
  expect(n1 === ctx.n1, `${ctx.id} has ${n1} events, expected ${ctx.n1}`)
  expect(existsSync(path.join(jHomes, `roster-${ctx.id.toLowerCase()}.json`)), 'its SpaceCraft home did not come back')
  expect(existsSync(path.join(jDrawings, `roster-${ctx.id.toLowerCase()}.json`)), 'its 2D drawings did not come back')
  const p = JSON.parse(readFileSync(jPlan, 'utf8'))
  expect(p.learned.Living && p.learned.Kitchen, 'the plan lesson did not come back')
  const tl = JSON.parse(readFileSync(jTl, 'utf8'))
  expect(tl.length === 2, `Timeline plans: ${JSON.stringify(tl)}`)
  return `${n1} events, its home and drawings, lesson and Timeline plan back`
})

await step('Journeys: reset all puts every journey, the clock and the files back to the save point', async () => {
  // a home pinned to a journey in SpaceCraft's roster_ids.js (PD's real design), its link lost, and a lesson it taught
  const w = {}
  vm.runInNewContext(readFileSync(P('SpaceCraft Alterego/prototype-3/data/roster_ids.js'), 'utf8'), { window: w })
  const [pinJourney, pinHome] = Object.entries(w.ROSTER_HOMES || {})[0] || []
  if (pinHome) {
    writeFileSync(path.join(jHomes, `${pinHome}.json`), JSON.stringify({ id: pinHome, project: { rosterId: null, source: 'temp' } }))
    const pl = JSON.parse(readFileSync(jPlan, 'utf8'))
    pl.learned.Foyer = { at: '2026-10-11', home: pinHome }
    writeFileSync(jPlan, JSON.stringify(pl))
  }
  const r = await journey('reset all --to story-start')
  expect(r.code === 0, `journey reset all failed:\n${r.out.split('\n').slice(-10).join('\n')}`)
  if (pinHome) {
    expect(existsSync(path.join(jHomes, `${pinHome}.json`)), `the pinned home ${pinHome} (${pinJourney}) was removed`)
    expect(JSON.parse(readFileSync(jPlan, 'utf8')).learned.Foyer, `what the pinned home ${pinHome} taught was forgotten`)
  }
  const h = (await probe(`${SB}/api/health`)).json
  expect(h.homes === 3 && h.today === ctx.day, `sandbox: ${h.homes} homes on ${h.today}, expected 3 on ${ctx.day}`)
  expect(!existsSync(path.join(jHomes, `roster-${ctx.id.toLowerCase()}.json`)), "journey 1's SpaceCraft home is still there")
  const p = JSON.parse(readFileSync(jPlan, 'utf8'))
  expect(!p.learned.Living && p.learned.Kitchen && p.version === 2, 'the plan was not put back right, or its version changed')
  expect(JSON.parse(readFileSync(jTl, 'utf8')).length === 0, 'Timeline plans not put back')
  return `3 homes on ${h.today}; journey 1, its files and journey 2's later event gone; the confirmed plan${pinHome ? ` and the pinned ${pinHome} with its lesson` : ''} kept`
})

await step('Nothing outside the throwaway copies changed', async () => {
  const leaks = OUTSIDE.filter((f) => existsSync(P(f)) && readFileSync(P(f), 'utf8').includes(MARK))
  if (sharedBefore && sharedBefore.ok) {
    const live = await probe(`${SHARED_LEDGER}/api/events/live?since=${sharedBefore.json.live.seq}`, 3000)
    if (live && live.text.includes(MARK)) leaks.push(`the shared sandbox (${SHARED_LEDGER})`)
    if (live && live.text.includes(PHONE)) leaks.push(`the shared sandbox holds the test phone number`)
  }
  expect(!leaks.length, `the test reached: ${leaks.join(', ')}`)
  return sharedBefore && sharedBefore.ok ? 'shared sandbox, website .data and Timeline plans untouched' : 'website .data and Timeline plans untouched (shared sandbox not running)'
})

const secs = ((Date.now() - t0) / 1000).toFixed(0)
console.log(`\n  ${failed ? mark.fail : mark.pass} ${passed} passed${failed ? ', stopped at the first failure' : ''} · ${secs}s`)
if (KEEP && !failed) {
  console.log(`\n  The copies are still running: sandbox launcher ${SB}/ · website ${WS}/ · Timeline API ${TL}/api/customers · test home ${ctx.id}`)
  console.log(dim('  Ctrl-C stops them and removes their data.'))
  await new Promise(() => {})
}
await cleanup()
process.exit(failed ? 1 : 0)

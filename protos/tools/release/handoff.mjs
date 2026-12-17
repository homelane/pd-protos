// The release gate's hand-off check: each test journey's home, designed by SpaceCraft's one design engine from its brief on
// its own plan, sent to a throwaway Homebook sandbox exactly as SpaceCraft's Send sends a locked quotation (js/lock.js
// send: the design, the quote with SpaceCraft's overview, quote.used, the BOM and cut list), then read back where the
// journey reads it:
//   Homebook       its own derivation of the home (GET /api/orders/:id?full=1): the design version, every module found in
//                  its one catalogue, the quote as the one used at SpaceCraft's price, the BOM
//   customer app   the customer app's projection (OMS src/model/customer.js customerView) over that derivation: the quote
//                  the customer sees is SpaceCraft's, and nothing the customer must never see is in it
//   Timeline       plans the quote on the sandbox's day; for the first home, the home books and Timeline publishes the plan
// Runs as its own process (tools/release.mjs starts it) so SC_ENGINE_SCRIPTS can point the engine at another copy of the
// canvas. Env: RELEASE_SANDBOX, RELEASE_TIMELINE (URLs of the throwaway apps; never the shared sandbox). Prints one
// JSON line per step: { step, ok, detail } and exits 1 when one fails.
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..', '..')
const SB = process.env.RELEASE_SANDBOX, TL = process.env.RELEASE_TIMELINE
if (!SB || /:5280\b/.test(SB)) { console.log(JSON.stringify({ step: 'setup', ok: false, detail: 'RELEASE_SANDBOX must be a throwaway sandbox, never the shared one' })); process.exit(1) }
const P3 = process.env.SC_ENGINE_SCRIPTS || path.join(ROOT, 'SpaceCraft Alterego/prototype-3')
let failed = false
const say = (step, ok, detail, more = {}) => { if (!ok) failed = true; console.log(JSON.stringify({ step, ok, detail, ...more })) }
const http = async (method, url, body) => {
  const r = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await r.text(); let json = null; try { json = JSON.parse(text) } catch {}
  return { status: r.status, ok: r.ok, json, text }
}
const inr = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`
// every key anywhere in a value (the customer's payload is checked whole)
const keysOf = (v, out = new Set()) => { if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (!Array.isArray(v)) out.add(k); keysOf(x, out) } return out }

const { createEngine } = await import(pathToFileURL(path.join(ROOT, 'SpaceCraft Alterego/engine/index.mjs')).href)
const E = await createEngine()
// SpaceCraft's Homebook code as the browser runs it, posting from Node (its fetch reaches the throwaway sandbox)
const RosterLink = createRequire(import.meta.url)(path.join(P3, 'js/roster_link.js'))
RosterLink.url = SB
// the customer app's own code: the home derived from its events as the page derives it, then its projection
const OMS = (f) => import(pathToFileURL(path.join(ROOT, 'OMS Alterego/oms-console/src', f)).href)
const { customerView, customerEventsOf, CUSTOMER_FORBIDDEN } = await OMS('model/customer.js')
const { deriveOrder } = await OMS('model/derive.js')

const day = (await http('GET', `${SB}/api/health`)).json.today
// the journeys' briefs (data/roster_ids.js): 01 starts on the website, 02 to 04 are seeded by the baseline
const ids = E.run('JSON.parse(JSON.stringify(window.ROSTER_IDS || {}))')
const homes = Object.entries(ids).map(([brief, id]) => ({ brief, id })).sort((a, b) => a.id.localeCompare(b.id))
let published = false
for (const h of homes) {
  const tag = `${h.id.slice(-2)} (${h.brief})`
  try {
    // a home that isn't in the sandbox yet starts as the website starts it: a confirmed phone number, the next free ID
    if (!(await http('GET', `${SB}/api/orders/${h.id}/events`)).json?.events?.length) {
      const r = await http('POST', `${SB}/api/homes`, { source: 'website', phone: `99900${h.id.slice(-5)}`, whatsapp: false, page: '/release-check', brief: { config: null, signals: {} } })
      if (!r.json?.ok || r.json.id !== h.id) { say(`${tag}: a new home from the website`, false, `the sandbox gave ${r.json?.id || r.text.slice(0, 120)}, not ${h.id}`); continue }
    }
    const d = await E.designFromBrief({ brief: h.brief })
    const version = await RosterLink.nextVersion(h.id)
    // SCLock.send, headless: the canvas's own fromCanvas, eventsFor (with its overview), the BOM and cut list
    const sent = E.run(`(a => { const { rooms, totals } = RosterLink.fromCanvas(), bom = SCBom.compute(SCHomes.snapshot());
      const events = RosterLink.eventsFor(Object.assign({}, a, { rooms, totals, overview: RosterLink.overview ? RosterLink.overview() : undefined }));
      events.push({ type: 'quote.used', data: { version: a.version, note: 'Locked in SpaceCraft (release check)' } });
      events.push({ type: 'bom.version', data: Object.assign({ version: String(a.version), designVersion: a.version, source: 'spacecraft', fileStatus: 'accepted', lockedVersion: 1 }, SCBom.forRoster(bom)) });
      return { events, payable: totals.payable, panels: bom.summary.panels, units: bom.summary.units }; })`)({ customerId: h.id, customerName: h.id, property: { name: 'Release check', config: null, city: 'Bengaluru' }, designer: 'Release check', version, note: 'Release check, final: locked quotation in SpaceCraft' })
    // the design as a SpaceCraft saved home in the throwaway library, so AICore reads and prices it (RELEASE_LIBRARY)
    const key = `release-check-${h.id.slice(-2)}`
    if (process.env.RELEASE_LIBRARY) writeFileSync(path.join(process.env.RELEASE_LIBRARY, 'spacecraft-homes', `${key}.json`), JSON.stringify({ ...E.snapshot(), id: key }))
    const out = await RosterLink.post(h.id, sent.events), bad = out.find((x) => !x.ok)
    if (bad || out.length !== sent.events.length) { say(`${tag}: Send to Homebook`, false, `Homebook refused ${JSON.stringify(bad || out).slice(0, 300)}`); continue }
    say(`${tag}: Send to Homebook`, true, `v${version}: ${d.units} units, ${sent.panels} panels, ${inr(sent.payable)}`, { home: h.id, key, version, payable: sent.payable })

    // Homebook's own view of the home
    const s = (await http('GET', `${SB}/api/orders/${h.id}?full=1`)).json
    const problems = []
    if (!s || !s.design || s.design.version !== version) problems.push(`its design is v${s && s.design && s.design.version}, not v${version}`)
    const mods = ((s && s.design && s.design.rooms) || []).flatMap((r) => (r.modules || []).map((m) => ({ ...m, room: r.room || r.name })))
    const unknown = [...new Set(mods.filter((m) => m.catalogueState === 'not in the catalogue').map((m) => m.code || m.module))]
    if (unknown.length) problems.push(`${unknown.length} module code(s) "not in the catalogue": ${unknown.slice(0, 6).join(', ')}`)
    const quotes = (s && s.artefacts && s.artefacts.quotes) || [], q = quotes.find((x) => x.version === version)
    const qPay = q && (q.payable ?? q.finalQuoteValue ?? (q.summary && q.summary.payable))
    if (!q) problems.push(`no quote v${version} among its quotes`)
    else if (qPay != null && Math.round(qPay) !== Math.round(sent.payable)) problems.push(`its quote v${version} is ${inr(qPay)}, SpaceCraft sent ${inr(sent.payable)}`)
    if (s && s.quoteUsed !== version) problems.push(`the quote used is v${s.quoteUsed}, not v${version}`)
    const boms = (s && s.artefacts && s.artefacts.boms) || []
    if (!boms.some((b) => String(b.version) === String(version))) problems.push(`no BOM v${version}`)
    say(`${tag}: Homebook reads it`, !problems.length, problems.length ? problems.join('; ') : `design v${version}, ${mods.length} modules all in its catalogue, quote ${inr(qPay ?? sent.payable)} used, BOM in`)

    // the customer app's projection of that home (CustomerApp.jsx caView: customerOrderOf, then customerView)
    const evs = (await http('GET', `${SB}/api/orders/${h.id}/events`)).json.events
    const cv = customerView(deriveOrder(customerEventsOf(h.id, evs), new Date(`${day}T12:00:00`)))
    const forbidden = [...keysOf(cv)].filter((k) => CUSTOMER_FORBIDDEN.includes(k))
    const cprob = []
    if (forbidden.length) cprob.push(`the customer's payload carries ${forbidden.join(', ')}`)
    // the quote the customer looks at (customer.js shownDesign): SpaceCraft's version and price, its room cards adding up
    const cq = cv && cv.quote, cpay = cq && cq.payable
    // (a booked home shows the booked quote, by design: the new version must then be among the customer's designs)
    const listed = ((cv && cv.designs) || []).find((d) => d.version === version || (d.quote && d.quote.version === version))
    if (!cq) cprob.push('the customer sees no quote')
    else if (cq.version !== version) { if (!(cq.booked && listed)) cprob.push(`the customer sees quote v${cq.version}${cq.booked ? ' (booked)' : ''}, and v${version} is ${listed ? 'listed but not shown' : 'not among their designs'}`) }
    else if (Math.round(cpay) !== Math.round(sent.payable)) cprob.push(`the customer sees ${inr(cpay)}, SpaceCraft sent ${inr(sent.payable)}`)
    else {
      const cards = (cq.rooms || []).reduce((a, r) => a + (r.price || 0), 0) + (cq.designFee || 0)
      if (Math.abs(cards - cpay) > 1) cprob.push(`the customer's room cards and design fee come to ${inr(cards)}, the total says ${inr(cpay)}`)
    }
    say(`${tag}: the customer app's view`, !cprob.length, cprob.length ? cprob.join('; ') : cq.version === version ? `quote v${version} at ${inr(cpay)}, ${(cq.rooms || []).length} room cards adding up; nothing the customer must not see` : `booked on v${cq.version} (shown, its cards adding up); v${version} listed among their designs; nothing the customer must not see`)

    // Timeline plans it on the sandbox's day
    if (TL) {
      const uuid = (q && (q.quoteUuid || q.uuid)) || RosterLink.uuid(h.id, version)
      let p = null
      for (let i = 0; i < 20; i++) { p = await http('POST', `${TL}/api/plan`, { quoteUuid: uuid }); if (p.ok) break; await new Promise((r) => setTimeout(r, 700)) }
      const plan = p && p.json && p.json.plan
      say(`${tag}: Timeline plans it`, !!(plan && plan.today === day), plan ? `as of ${plan.today}: ${(plan.verdict && (plan.verdict.headline || plan.verdict.status)) || 'planned'}` : `${p && p.status} ${p && p.text.slice(0, 160)}`)
      // one home books and Timeline publishes its plan of record
      if (plan && !published) {
        published = true
        const b = await http('POST', `${SB}/api/events`, { orderId: h.id, source: 'salesforce', event: { type: 'order.booked', data: { value: sent.payable } } })
        let pub = null
        for (let i = 0; i < 20 && b.ok; i++) { pub = await http('POST', `${TL}/api/roster/publish`, { quoteUuid: uuid }); if (pub.ok) break; await new Promise((r) => setTimeout(r, 700)) }
        const set = ((await http('GET', `${SB}/api/orders/${h.id}/events`)).json.events || []).some((e) => e.type === 'plan.set')
        say(`${tag}: booked, and Timeline publishes the plan of record`, !!(b.ok && pub && pub.ok && set), set ? 'plan.set on the home' : `booking ${b.status}, publish ${pub && pub.status} ${pub && pub.text.slice(0, 120)}`)
      }
    }
  } catch (e) {
    say(`${tag}`, false, String((e && e.stack) || e).split('\n').slice(0, 3).join(' | '))
  }
}
process.exit(failed ? 1 : 0)

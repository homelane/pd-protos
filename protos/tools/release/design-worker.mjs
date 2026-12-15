// One process of the release gate's design check (tools/release/designs.mjs runs several side by side): SpaceCraft's
// design engine, headless, makes each first design it is given (a sample brief on a plan), and reads off it what the
// customer journey depends on:
//   the canvas    tools/release/design-check.js, run in the canvas's own context (living room, bedrooms, wardrobes...)
//   the quote     the payable, the budget rule (at most min(₹50,000, 5%) over, or the fit says what the leanest is),
//                 the margin floor on the woodwork
//   the hand-off  the events SpaceCraft's Send makes (RosterLink.fromCanvas, eventsFor), each module read through
//                 Homebook's own catalogue code (OMS src/data/catalogue.js itemOf): a code Homebook doesn't know shows
//                 there as "not in the catalogue"
//   the 3D        every piece placed has its model file on disk (data/models)
// Read-only: nothing is saved. Input: a JSON array of jobs [{ brief, plan }] as argv[2]; output: one JSON line per job.
//   SC_ENGINE_SCRIPTS             another copy of prototype-3 (a candidate catalogue, the deployed build)
//   RELEASE_HOMEBOOK_CATALOGUE    another hl-catalogue.js for Homebook (a candidate release's)
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..', '..')
const P3 = process.env.SC_ENGINE_SCRIPTS || path.join(ROOT, 'SpaceCraft Alterego/prototype-3')
const jobs = JSON.parse(process.argv[2] || '[]')
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n')

// Homebook's catalogue code, on the catalogue it would have (a candidate release's when given)
let homebook
{
  const src = path.join(ROOT, 'OMS Alterego/oms-console/src/data')
  let dir = src, tmp = null
  if (process.env.RELEASE_HOMEBOOK_CATALOGUE) {
    tmp = mkdtempSync(path.join(tmpdir(), 'release-hb-'))
    copyFileSync(path.join(src, 'catalogue.js'), path.join(tmp, 'catalogue.js'))
    copyFileSync(process.env.RELEASE_HOMEBOOK_CATALOGUE, path.join(tmp, 'hl-catalogue.js'))
    // V2's units join it (OMS src/data/hl-catalogue-v2.js, written by SKU Creator V2's spacecraft:export)
    if (existsSync(path.join(src, 'hl-catalogue-v2.js'))) copyFileSync(path.join(src, 'hl-catalogue-v2.js'), path.join(tmp, 'hl-catalogue-v2.js'))
    dir = tmp
  }
  const mod = await import(pathToFileURL(path.join(dir, 'catalogue.js')).href)
  homebook = { itemOf: mod.itemOf, policy: (await import(pathToFileURL(path.join(dir, 'hl-catalogue.js')).href)).CATALOGUE_POLICY }
  if (tmp) process.on('exit', () => rmSync(tmp, { recursive: true, force: true }))
}

const { createEngine } = await import(pathToFileURL(path.join(ROOT, 'SpaceCraft Alterego/engine/index.mjs')).href)
const E = await createEngine()
E.run(readFileSync(path.join(HERE, 'design-check.js'), 'utf8'))
const release = E.run('((HL_CATALOGUE || {}).release || {}).id || null')
// each design as a fresh engine makes it, whatever ran before it in this process: the customers go back as loaded before
// every job (a baseline customer's budget once carried from one plan to the next, 21 Oct 2026; fixed at the root in
// editor.js selectCustomer, and kept here so the gate's results never depend on the order it designs in)
const pristine = E.run('JSON.stringify({ c: CUSTOMERS, o: CUSTOMER_ORDER })')
const restore = E.run(`(s => { const x = JSON.parse(s); Object.keys(CUSTOMERS).forEach(k => delete CUSTOMERS[k]); Object.assign(CUSTOMERS, x.c); CUSTOMER_ORDER.splice(0, CUSTOMER_ORDER.length, ...x.o); })`)

for (const job of jobs) {
  const t0 = Date.now()
  try {
    restore(pristine)
    const d = await E.designFromBrief({ brief: job.brief, plan: job.plan })
    const chk = E.run('SC_RELEASE_CHECK()')
    const problems = chk.problems
    const q = E.quote()
    // the budget rule (PD, 15 Oct 2026): at most min(₹50,000, 5%) over the budget, or the fit says it could not
    const budget = Number(E.run(`document.getElementById('budgetInput').value`)) || q.budget || null
    const unmet = E.run('!!(window.SCBudgetFit && SCBudgetFit.last && SCBudgetFit.last.met === false)')
    if (!(q.payable > 0)) problems.push({ rule: 'priced', room: null, what: `the design is priced at ${q.payable}` })
    // measured on the woodwork after its discount (PD, 6 Dec 2026: "Measure the budget against woodwork only, both ways"),
    // as js/budget_fit.js fits it; the whole order (appliances, services, curtains, design fee) is on top
    const wood = E.run(`window.SCBudgetFit && SCBudgetFit.woodPays ? SCBudgetFit.woodPays() : quoteTotals().payable`)
    if (budget && wood > budget + Math.min(50000, Math.round(budget * 0.05)) && !unmet)
      problems.push({ rule: 'budget', room: null, what: `woodwork ₹${Math.round(wood).toLocaleString('en-IN')} is more than min(₹50,000, 5%) over the ₹${budget.toLocaleString('en-IN')} budget, and the fit did not say it could not get there` })
    // the margin floor on the woodwork (PD, 13 Oct 2026), unit by unit as the quote holds it: SpaceCraft never discounts a
    // unit below its floor (a failure); a unit whose list price is under the floor before any discount is the
    // catalogue's price (SKU Creator's price rule), so it is named as a warning
    const floor = E.run('((window.HL_POLICY || {}).margin || {}).floor || null')
    if (floor) {
      const m = E.run(`(f => { const G = window.GST_PCT || 0.18, t = quoteTotals(), out = { under: [], below: [] }; let i = 0;
        layer.find('.modular').forEach(g => { const d = MODULES[g.getAttr('modType')] || {}, d2 = d.d2;
          if (d2 === 'hob' || d2 === 'sink' || d2 === 'chimney' || d2 === 'hlcurtain' || (d.hl || {}).price_class === 'services') return;
          const c = window.moduleCost ? moduleCost(g) : null, p = Number(g.getAttr('price')), disc = (t.unitDisc || [])[i++] || 0, code = (d.hl || {}).code || g.getAttr('modType');
          if (!c || !(c.full > 0) || !(p > 0)) return;
          const at = (x) => 1 - c.full * (1 + G) / (p * (1 - x));
          if (at(0) < f - 1e-6) out.under.push(code); else if (at(disc) < f - 1e-6) out.below.push(code + ' at ' + Math.round(disc * 100) + '% off'); });
        return out; })`)(floor)
      if (m.below.length) problems.push({ rule: 'margin', room: null, what: `${m.below.length} unit(s) discounted below the ${Math.round(floor * 100)}% floor: ${[...new Set(m.below)].slice(0, 6).join(', ')}` })
      if (m.under.length) problems.push({ rule: 'margin-list', level: 'warn', room: null, what: `${m.under.length} unit(s) priced under the ${Math.round(floor * 100)}% floor before any discount (so none is given; the woodwork comes to ${(q.marginMod * 100).toFixed(1)}%): ${[...new Set(m.under)].slice(0, 8).join(', ')}` })
    }
    // the hand-off: what Send gives Homebook, read through Homebook's catalogue
    const fc = E.run('RosterLink.fromCanvas()')
    const events = E.run('(a => RosterLink.eventsFor(a))')({ customerId: 'Ben-T-3020000099', customerName: 'Release check', property: { name: 'Release check', config: null, city: 'Bengaluru' }, designer: 'Release check', version: 1, rooms: fc.rooms, totals: fc.totals, note: 'release check' })
    const dv = events.find((e) => e.type === 'design.version'), qv = events.find((e) => e.type === 'quote.version')
    const modules = (dv ? dv.data.rooms : []).flatMap((r) => r.modules.map((m) => ({ ...m, room: r.room })))
    const unknown = [...new Set(modules.filter((m) => !homebook.itemOf(m)).map((m) => m.code || m.module))]
    if (unknown.length) problems.push({ rule: 'homebook-catalogue', room: null, what: `${unknown.length} unit code(s) Send gives Homebook that its catalogue doesn't know: ${unknown.slice(0, 8).join(', ')}${unknown.length > 8 ? ' ...' : ''}` })
    const sent = qv && qv.data && qv.data.quote && qv.data.quote.summary ? qv.data.quote.summary.payable : null
    if (sent !== q.payable) problems.push({ rule: 'quote-sent', room: null, what: `Send gives Homebook ₹${sent} for a design SpaceCraft prices at ₹${q.payable}` })
    // the 3D: each piece's model file is there to load
    const urls = E.run(`[...new Set(layer.find('.sku').map(n => ((SKU_META[n.getAttr('skuId')] || {}).hl || {}).glb_url).filter(Boolean))]`)
    const missing = urls.filter((u) => !existsSync(path.join(P3, u.split('?')[0])))
    if (missing.length) problems.push({ rule: 'piece-model', room: null, what: `${missing.length} model file(s) missing: ${missing.slice(0, 5).join(', ')}` })
    out({ ...job, ok: true, release, units: d.units, pieces: d.pieces, rooms: d.rooms, plan: d.plan, payable: q.payable, wood, budget, unmet, margin: q.marginMod, facts: chk.facts, problems, secs: (Date.now() - t0) / 1000 })
  } catch (e) {
    out({ ...job, ok: false, error: String((e && e.stack) || e).split('\n').slice(0, 4).join(' | '), secs: (Date.now() - t0) / 1000 })
  }
}
process.exit(0)

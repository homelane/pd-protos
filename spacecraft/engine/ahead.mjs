// SpaceCraft's designs made ahead (PD, 21 Oct 2026: "We need a great idea to make designs ahead of time. If a brief is
// available, you make a design for that. If not, make a generic line"). Each plan a designer opens from the start (the
// test plans, prototype-3/data/test_plans.js; the temporary homes' plans, data/temp_homes.js) is designed ahead by the
// one design engine, for its sample briefs, its temporary homes and the baseline (no brief: js/brain.js
// HL_BASELINE_BRIEF), as a fresh home lays it. Each is kept in prototype-3/data/ahead/ with what makes it hold (js/ahead.js:
// the scripts and rule set; the plan as it stands; the brief), and the canvas lays it as it was made when all three still
// match and every unit in it is still live and open, instead of designing it then and there. It is laid at the prices it
// was made with, on a later catalogue release too (PD, 22 Oct 2026: "The customer should get the older price"), so a
// release doesn't make it stale: they are made again only by hand, with this script.
//   node "SpaceCraft Alterego/engine/ahead.mjs"           design them ahead and write data/ahead/ (generated: never edit it)
//   node "SpaceCraft Alterego/engine/ahead.mjs" --check   exits 1 when what is kept is not what these scripts make now (on
//                                                         the release it was made on: on a later one it keeps its prices)
// Read-only otherwise: nothing is saved to a home, a plan or a ledger.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createEngine } from './index.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const P3 = process.env.SC_ENGINE_SCRIPTS || path.join(HERE, '..', 'prototype-3'), OUT = path.join(P3, 'data', 'ahead')
const check = process.argv.includes('--check'), J = JSON.stringify
const E = await createEngine(), run = E.run
// the stamp js/ahead.js reads off the page: the scripts editor.html loads, with their versions
const srcs = [...fs.readFileSync(path.join(P3, 'editor.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)].map((m) => m[1])
const stamp = run(`SCAhead.stampOf(${J(srcs)})`)
const cat = run('({ release:(HL_CATALOGUE.release||{}).id||null, rules:(HL_CATALOGUE.rules||{}).version||null })')

// the plans: every test plan not retired, and each temporary home's plan, with the briefs that go with them
const plans = new Map()
const planOf = (id, kind) => { if (!plans.has(id)) plans.set(id, { id, kind, briefs: new Set(), temps: [] }); return plans.get(id) }
for (const p of run(`(window.TEST_PLANS||[]).filter(p=>p.id && p.kind!=='drawing' && p.status!=='retired').map(p=>({ id:p.id, kind:p.kind, briefs:p.briefs||[] }))`))
  p.briefs.forEach((b) => planOf(p.id, p.kind === 'template' ? 'template' : 'library').briefs.add(b))
for (const t of run(`(window.TEMP_HOMES||[]).map(t=>JSON.parse(JSON.stringify(t)))`))
  planOf(t.plan.id, t.plan.kind === 'template' ? 'template' : 'library').temps.push(t)
// a test plan with no temporary home of its own opens as one made for it (js/homes.js tempFor), so it is designed ahead too
for (const p of plans.values()) if (!p.temps.length) p.temps.push(run(`(p => JSON.parse(JSON.stringify(SCHomes.tempFor(p))))`)({ id: p.id, kind: p.kind, name: run(`((window.TEST_PLANS||[]).find(t=>t.id===${J(p.id)})||{}).name||null`) }))

// one design, as a fresh home lays it: the plan, the customer picked, the signatures js/ahead.js compares, the design
async function design(plan, entry) {
  run(`Object.assign(SC_PROJECT, { source:${J(entry.from === 'temp' ? 'temp' : 'none')}, key:null, rosterId:null, tempId:null, libraryId:null, first:null })`)
  if (plan.kind === 'template') await run(`SCTemplates.loadPlan(${J(plan.id)}, { design:false })`); else await run(`PlanLib.use(${J(plan.id)})`)
  E.settle()
  // the customer: a sample brief as it is; a temporary home's (js/homes.js tempCustomer); the baseline, a customer with no brief
  const key = entry.from === 'brief' ? entry.key
    : run(`(c => { CUSTOMERS[c.__key] = c; if (!CUSTOMER_ORDER.includes(c.__key)) CUSTOMER_ORDER.unshift(c.__key); return c.__key; })`)(
      entry.from === 'temp' ? Object.assign(run(`(t => SCHomes.tempCustomer(t))`)(entry.temp), { __key: entry.temp.id.toLowerCase(), __made: true })
        : { id: 'ahead-baseline', __key: 'ahead-baseline', __made: true, name: 'A home with no brief yet', salesforce: { config: '', intent: '' } })
  // a sample customer that stands for a Homebook test home has its own plan: held off, as engine.designFromBrief does
  const own = entry.from === 'brief' ? run(`(k => { const c = CUSTOMERS[k], rid = rosterIdOf(c) || (c.roster && c.roster.id) || null; return (rid && window.ROSTER_PLANS && ROSTER_PLANS[rid]) || null; })`)(key) : null
  const sigs = run(`((k, own) => { clearDesign(); const was = window.SC_PLAN_ID; if (own) window.SC_PLAN_ID = own; selectCustomer(k); window.SC_PLAN_ID = was;
    const s = { briefSig:SCAhead.briefSig(currentCustomer), planSig:SCAhead.planSig(), budget:(currentCustomer.signals||{}).budgetPeak||null };
    buildDesign(); return s; })`)(key, own)
  E.settle()
  const rec = E.snapshot()
  // its rooms' paint, wallpaper and services by name, so a design laid from here keeps them (PD, 12 Nov 2026: paint in every
  // design; js/homes.js rebuildDesign puts them back on the rooms of the same name)
  const roomDecor = run(`layer.find('.room').map(r => ({ label:r.getAttr('roomLabel'), services:r.getAttr('services')||null, optServices:r.getAttr('optServices')||null,
    paint:r.getAttr('paint')||null, hlPaint:r.getAttr('hlPaint')||null, accent:r.getAttr('accent')||null }))`)
  return { key: entry.key, label: entry.label, from: entry.from, ...sigs, units: (rec.design.modules || []).length, payable: Math.round((rec.quote || {}).payable || 0),
    design: Object.assign({}, rec.design, { roomDecor }), notes: rec.notes || [] }
}

const made = { at: new Date().toISOString().slice(0, 19), release: cat.release, rules: cat.rules }
const index = { v: 1, stamp, made, plans: {}, designs: {} }, out = [], stale = [], older = new Set()
for (const plan of plans.values()) {
  const entries = [...plan.briefs].filter((k) => run(`!!CUSTOMERS[${J(k)}]`)).map((k) => ({ key: k, label: run(`String(CUSTOMERS[${J(k)}].name||${J(k)}).replace(/\\s*\\(.*$/,'')`), from: 'brief' }))
    .concat(plan.temps.map((t) => ({ key: 'temp:' + t.id, label: `${t.id}, a ${t.bhk || ''} temporary home`, from: 'temp', temp: t })))
    .concat([{ key: 'baseline', label: 'No brief yet: the baseline', from: 'baseline' }])
  const designs = []
  for (const e of entries) {
    try { designs.push(await design(plan, e)) } catch (err) { console.log(`  ${plan.id} / ${e.key}: ${String(err && err.message || err).slice(0, 200)}`) }
  }
  const file = { v: 1, plan: { id: plan.id, kind: plan.kind }, stamp, made, designs }
  index.plans[plan.id] = plan.id + '.json'
  index.designs[plan.id] = designs.map((d) => ({ key: d.key, label: d.label, from: d.from, units: d.units, payable: d.payable }))
  out.push(file)
  console.log(`${plan.id.padEnd(50)} ${designs.map((d) => `${d.key} ${d.units}u ₹${(d.payable / 1e5).toFixed(1)}L`).join(', ')}`)
  if (check) {
    const was = (() => { try { return JSON.parse(fs.readFileSync(path.join(OUT, plan.id + '.json'), 'utf8')) } catch { return null } })()
    const same = !!was && (was.made || {}).release === cat.release
    if (was && !same) older.add((was.made || {}).release)
    if (!was || was.stamp !== stamp) stale.push(`${plan.id}: ${was ? 'made by other scripts or rules' : 'not made ahead'}`)
    else designs.forEach((d) => { const w = (was.designs || []).find((x) => x.key === d.key)
      const lost = w ? run(`(d => SCAhead.gone(d))`)(w.design) : []
      if (lost.length) stale.push(`${plan.id} / ${d.key}: ${lost.join(', ')} no longer in the catalogue or closed to new designs`)
      // on the release it was made on, it is what these scripts make now; on a later one it keeps its prices, so only
      // the plan and the brief it was made for are compared
      else if (!w || w.briefSig !== d.briefSig || w.planSig !== d.planSig || (same && (w.units !== d.units || w.payable !== d.payable)))
        stale.push(`${plan.id} / ${d.key}: ${w ? `${w.units} units ₹${w.payable} kept, ${d.units} units ₹${d.payable} now` : 'not kept'}`) })
  }
}
if (check) {
  if (older.size) console.log(`\nMade on catalogue release ${[...older].join(', ')}, laid at those prices on release ${cat.release}; made again only by hand (this script)`)
  console.log(stale.length ? `\n${stale.length} design${stale.length > 1 ? 's' : ''} made ahead no longer hold (the canvas designs them then and there): run node "SpaceCraft Alterego/engine/ahead.mjs"\n  ${stale.join('\n  ')}` : '\nEvery design made ahead holds.')
  process.exit(stale.length ? 1 : 0)
}
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true })
for (const f of out) fs.writeFileSync(path.join(OUT, f.plan.id + '.json'), JSON.stringify(f))
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 1) + '\n')
const n = out.reduce((t, f) => t + f.designs.length, 0), kb = Math.round(out.reduce((t, f) => t + JSON.stringify(f).length, 0) / 1024)
console.log(`\n${n} designs made ahead on ${out.length} plans (${kb} KB) · ${path.relative(process.cwd(), OUT)}`)

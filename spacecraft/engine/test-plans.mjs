// SpaceCraft's test plans, checked (PD, 21 Oct 2026: "have the test plans and their versions of the SC plan created and
// checked"). Each plan in prototype-3/data/test_plans.js with a SpaceCraft version is opened by the one design engine: the
// drawn-plan rules (js/planstage.js PlanStage.checks) and, for each brief that fits it, a first design through the design
// check (js/design_check.js). What it finds is written to prototype-3/test-plans/checked.json.
//   node "SpaceCraft Alterego/engine/test-plans.mjs"            check them; exits 1 when a 'checked' plan breaks a plan rule
//                                                               or lays no design
//   node "SpaceCraft Alterego/engine/test-plans.mjs" --quick    the first brief of each plan only
// Read-only: nothing is saved to a home, a plan or a ledger.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createEngine } from './index.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, '..', 'prototype-3', 'test-plans', 'checked.json')
const quick = process.argv.includes('--quick')
const E = await createEngine()
const plans = E.run('(window.TEST_PLANS || []).map(p => Object.assign({}, p))')
const cat = E.run('({ release: (HL_CATALOGUE.release || {}).id || null, rules: (HL_CATALOGUE.rules || {}).version || null })')
const strip = (t) => String(t).replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
const out = []
let broken = 0
for (const p of plans) {
  const r = { id: p.id, name: p.name, status: p.status, practice: !!p.practice }
  if (!p.id || p.kind === 'drawing') { out.push({ ...r, checked: false, note: p.fault || 'no SpaceCraft version' }); console.log(`${(p.name || '').padEnd(42)} ${p.status}`); continue }
  try {
    if (p.kind === 'template') await E.run(`SCTemplates.loadPlan(${JSON.stringify(p.id)}, { design:false })`)
    else await E.run(`PlanLib.use(${JSON.stringify(p.id)})`)
    Object.assign(r, E.run(`(()=>{ const R=layer.find('.room'), c=(window.PlanStage && PlanStage.checks) ? PlanStage.checks() : [];
      return { rooms:R.length, bedrooms:R.filter(x=>x.getAttr('rtype')==='bed').length, kitchens:R.filter(x=>x.getAttr('rtype')==='kitchen').length,
        errors:c.filter(x=>x.lvl==='err').map(x=>x.text), warnings:c.filter(x=>x.lvl==='warn').map(x=>x.text) }; })()`))
    r.errors = r.errors.map(strip); r.warnings = r.warnings.map(strip)
    r.designs = []
    for (const b of (quick ? p.briefs.slice(0, 1) : p.briefs)) {
      await E.designFromBrief({ brief: b, plan: p.id })
      r.designs.push({ brief: b, ...E.run(`(()=>{ const c=SCCheck.run(); return { units:layer.find('.modular').length, pieces:layer.find('.sku').filter(n=>!n.getAttr('prop')).length,
        must:c.must, good:c.good, rules:[...new Set(c.issues.filter(i=>i.kind==='must-have').map(i=>i.rule))] }; })()`), payable: E.quote().payable })
    }
    // a fault in the plan itself: a plan rule broken, no kitchen, no design laid, or what the design check finds of the plan
    // (plan.*, e.g. a room typed a bedroom too small for a bed)
    r.ok = !r.errors.length && r.kitchens > 0 && r.designs.every((d) => d.units > 0 && !d.rules.some((x) => /^plan\./.test(x)))
  } catch (e) { r.ok = false; r.error = String((e && e.message) || e).slice(0, 300) }
  if (p.status === 'checked' && !r.ok) broken++
  out.push(r)
  const d = (r.designs || []).map((x) => `${x.brief} ${x.units}u ${x.must}m`).join(', ')
  console.log(`${(p.name || '').padEnd(42)} ${p.status.padEnd(9)} ${r.ok ? 'ok ' : 'BAD'} ${String(r.rooms || 0).padStart(2)} rooms, ${(r.errors || []).length} errors, ${(r.warnings || []).length} warnings · ${d}${r.error ? ' · ' + r.error : ''}`)
}
fs.writeFileSync(OUT, `${JSON.stringify({ checked_at: new Date().toISOString(), catalogue: cat, plans: out }, null, 1)}\n`)
console.log(`\n${out.filter((x) => x.ok).length} of ${out.filter((x) => x.id).length} plans pass; ${broken ? `${broken} marked checked broke` : 'every one marked checked passes'} · ${path.relative(process.cwd(), OUT)}`)
process.exit(broken ? 1 : 0)

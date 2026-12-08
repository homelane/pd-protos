// SpaceCraft's reference designs (PD, 20 Oct 2026: a set of reference cases runs before any rule change). Each sample
// brief (data/personas.js) is designed on the same template plan by the one design engine, and what it makes is kept
// in reference-designs.json: its units by code and grade, the quote, the boards and sheets it cuts. A change to the
// rules, the catalogue or the engine that changes a design shows here before it goes out.
//   node "SpaceCraft Alterego/engine/reference.mjs"            compare with the reference; exits 1 when a design changed
//   node "SpaceCraft Alterego/engine/reference.mjs" --save     keep the designs now as the reference, once reviewed
//   node "SpaceCraft Alterego/engine/reference.mjs" --report   compare, always exiting 0
// Read-only: nothing is saved to a home or a ledger.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createEngine } from './index.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url)), FILE = path.join(HERE, 'reference-designs.json')
const PLAN = 'lakeside-3bhk'
const args = process.argv.slice(2), save = args.includes('--save'), report = args.includes('--report')

const E = await createEngine()
const briefs = E.run('Object.keys(CUSTOMERS)')
const cat = E.run('({ release: (HL_CATALOGUE.release || {}).id || null, rules: (HL_CATALOGUE.rules || {}).version || null })')
const tally = (xs) => Object.fromEntries(Object.entries(xs.reduce((a, x) => ((a[x] = (a[x] || 0) + 1), a), {})).sort(([a], [b]) => a.localeCompare(b)))
const designs = {}
for (const k of briefs) {
  await E.designFromBrief({ brief: k, plan: PLAN })
  const q = E.quote(), u = E.units(), b = E.bom()
  const code = (m) => E.run(`(id => ((MODULES[id] || {}).hl || {}).code || id)`)(m.module_id)
  // sheets by board and thickness, every shade added up (a board in two shades is two groups in the BOM: keeping only the
  // last one counted BWR plywood as 1 sheet where Reddy cuts 13, 22 Oct 2026)
  const sum = {}; for (const g of b.boards || []) { const key = `${g.material} ${g.t} mm`; sum[key] = (sum[key] || 0) + g.sheets }
  const boards = Object.fromEntries(Object.entries(sum).sort(([a], [c]) => a.localeCompare(c)))
  designs[k] = { units: u.length, codes: tally(u.map(code)), grades: tally(u.map((m) => m.grade || 'premium')), payable: q.payable, list: q.listCore, discount_modular: Math.round(q.dMod * 1e4) / 1e4, boards }
  console.log(`${k.padEnd(8)} ${String(u.length).padStart(4)} units  ₹${q.payable.toLocaleString('en-IN').padStart(11)}  ${Object.values(boards).reduce((a, n) => a + n, 0)} sheets`)
}
const now = { saved_at: new Date().toISOString(), plan: PLAN, catalogue: cat, designs }

if (save) { fs.writeFileSync(FILE, `${JSON.stringify(now, null, 1)}\n`); console.log(`Reference saved: ${briefs.length} designs on ${PLAN}, release ${cat.release}${cat.rules ? `, rules ${cat.rules}` : ''}`); process.exit(0) }
if (!fs.existsSync(FILE)) { console.error('No reference yet: node "SpaceCraft Alterego/engine/reference.mjs" --save'); process.exit(2) }
const base = JSON.parse(fs.readFileSync(FILE, 'utf8'))
console.log(`\nAgainst the reference of ${base.saved_at.slice(0, 10)} (release ${base.catalogue.release}${base.catalogue.rules ? `, rules ${base.catalogue.rules}` : ''}); now release ${cat.release}${cat.rules ? `, rules ${cat.rules}` : ''}`)
const diff = (a = {}, b = {}) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => (a[k] || 0) !== (b[k] || 0)).map((k) => `${k} ${a[k] || 0} -> ${b[k] || 0}`)
let changed = 0
for (const k of [...new Set([...Object.keys(base.designs), ...Object.keys(designs)])]) {
  const a = base.designs[k], b = designs[k]
  if (!a || !b) { changed++; console.log(`${k}: ${a ? 'no longer a sample brief' : 'a new sample brief'}`); continue }
  const lines = [
    ...(Math.abs(a.payable - b.payable) > 1 ? [`payable ₹${a.payable.toLocaleString('en-IN')} -> ₹${b.payable.toLocaleString('en-IN')}`] : []),
    ...(a.units !== b.units ? [`units ${a.units} -> ${b.units}`] : []),
    ...diff(a.codes, b.codes).map((x) => `unit ${x}`), ...diff(a.grades, b.grades).map((x) => `grade ${x}`), ...diff(a.boards, b.boards).map((x) => `sheets of ${x}`),
  ]
  if (!lines.length) continue
  changed++
  console.log(`\n${k}:`); for (const l of lines.slice(0, 14)) console.log(`   ${l}`); if (lines.length > 14) console.log(`   ... ${lines.length - 14} more`)
}
console.log(changed ? `\n${changed} of ${briefs.length} designs changed. When the changes are right: node "SpaceCraft Alterego/engine/reference.mjs" --save` : `\nAll ${briefs.length} designs as at the reference.`)
if (changed && !report) process.exit(1)

// npm run predesign: design every unit type of a (made-up) society at three tiers with SpaceCraft's design engine,
// and keep the result in seed/society.json, so the showcase serves it without running the engine. About 2 minutes.
// The plans are SpaceCraft's own templates; builders' brochure plans are never used here (plan-corpus README).
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT } from '../src/paths.mjs'
import { ENGINE, READ, summarise } from '../src/sc-engine.mjs'

const { createEngine } = await import(pathToFileURL(ENGINE).href)
const E = await createEngine()

const SOCIETY = { name: 'Neelambari Greens', place: 'Sarjapur Road, Bengaluru', towers: 6, homes: 640, handover: 'March 2027', note: 'A made-up society for the showcase. The unit plans are SpaceCraft templates.' }
const TYPES = [
  { id: 'test-1bhk-640', name: 'Type A', bhk: '1 BHK', area: '640 sq ft carpet', brief: 'mehta', who: 'A young couple or a first home to rent out' },
  { id: 'compact-2bhk', name: 'Type B', bhk: '2 BHK', area: '530 sq ft carpet (RERA)', brief: 'mehta', who: 'A young family making every foot count' },
  { id: 'test-2bhk-1180', name: 'Type C', bhk: '2 BHK', area: '1,180 sq ft super built-up', brief: 'mehta', who: 'A family with one child and a work-from-home corner' },
  { id: 'type-b3', name: 'Type D', bhk: '3 BHK', area: '1,498 sq ft super built-up', brief: 'kapoor', who: 'A family with grandparents and a puja corner' },
  { id: 'open-kitchen-3bhk', name: 'Type E', bhk: '3 BHK', area: 'open kitchen and dining', brief: 'kapoor', who: 'A family that cooks and hosts together' },
]
const TIERS = [{ id: 'essential', grade: 'economy', label: 'Essential' }, { id: 'comfort', grade: 'premium', label: 'Comfort' }, { id: 'luxury', grade: 'luxe', label: 'Luxury' }]

const read = () => E.run(READ)

const out = { society: SOCIETY, generatedAt: new Date().toISOString(), catalogue: (E.catalogue().release || {}).id, types: [] }
for (const t of TYPES) {
  const designs = []
  for (const tier of TIERS) {
    await E.designFromBrief({ brief: t.brief, plan: t.id })
    E.run(`setAllGrade(${JSON.stringify(tier.grade)}); updateSummary();`)
    designs.push({ tier: tier.id, label: tier.label, grade: tier.grade, ...summarise(JSON.parse(JSON.stringify(read()))) })
    process.stdout.write('.')
  }
  out.types.push({ ...t, designs })
}
writeFileSync(path.join(ROOT, 'seed', 'society.json'), JSON.stringify(out) + '\n')
console.log(`\nseed/society.json: ${out.types.length} unit types × 3 tiers, catalogue release ${out.catalogue}`)
for (const t of out.types) console.log(`  ${t.name} ${t.bhk}: ${t.designs.map((d) => `${d.label} ₹${(d.payable / 1e5).toFixed(1)}L (${d.plan.units.length} units)`).join(' · ')}`)

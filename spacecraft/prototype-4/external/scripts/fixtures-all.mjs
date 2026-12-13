// A society's washrooms read off their sheets by Claude: each traced layout's WC (which wall, inset or standalone), basin
// and counter, and shower area (server/firstcut.mjs fixturesPass), saved on its trace and its plan made again with them
// (societies.mjs setFixtures). The rooms, doors and status stay as they are; a person checks the fixtures in the plan lab
// as the rest (PD, 8 Nov 2026: "a Claude pass, checked in the lab", one society first). Real Claude, so it costs money
// (about 3 cents a washroom).
//   node scripts/fixtures-all.mjs <society-slug> [--only id,id] [--again]
// prints a line a layout: each washroom's WC (its wall, inset or standalone), basin and shower, and the tokens
import * as Soc from '../server/societies.mjs'
import { fixturesPass } from '../server/firstcut.mjs'

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null }
const slug = process.argv[2]; if (!slug) { console.error('Which society? Its slug.'); process.exit(1) }
const only = arg('--only') ? new Set(arg('--only').split(',')) : null, again = process.argv.includes('--again')
const s = Soc.list().find((x) => x.slug === slug); if (!s) { console.error(`No society ${slug} here.`); process.exit(1) }
const todo = Soc.get(slug).layouts.filter((l) => l.trace && (!only || only.has(l.id)) && (again || !Array.isArray(l.trace.fixtures)))
let tin = 0, tout = 0
async function one(l) {
  try {
    const r = await fixturesPass(l, l.trace); tin += r.usage.input_tokens; tout += r.usage.output_tokens
    const saved = Soc.setFixtures(slug, l.id, r.fixtures, 'claude')
    const by = {}; r.fixtures.forEach((f) => { (by[f.room] = by[f.room] || []).push(f.kind === 'wc' ? `WC ${f.wall || '?'}${f.inset ? ' inset' : f.unsure ? ' unsure' : ' standalone'}` : f.kind === 'wet' ? `taps on ${f.wall}` : f.kind) })
    const rooms = l.trace.rooms.map((rm, i) => (rm.type === 'bathroom' ? `${rm.label || 'R' + i}: ${(by[i] || ['nothing read']).join(', ')}` : null)).filter(Boolean)
    console.log(`  ${l.id.padEnd(10)} ${r.washrooms} washroom(s), ${saved.planned} fixture(s) on the plan${saved.changed ? ' (the plan made again differs from the one kept: check)' : ''} | ${rooms.join(' | ')}`)
    if (r.notes) console.log(`             ${r.notes.slice(0, 400)}`)
  } catch (e) { console.log(`x ${l.id.padEnd(10)} failed: ${String(e.message || e).slice(0, 300)}`) }
}
console.log(`${s.name}: ${todo.length} layout(s) to read`)
for (let i = 0; i < todo.length; i += 3) await Promise.all(todo.slice(i, i + 3).map(one))
// Claude Opus 5.5: $4 a million tokens in, $20 out
console.log(`\n${tin} tokens in, ${tout} out: about $${((tin * 4 + tout * 20) / 1e6).toFixed(2)}`)

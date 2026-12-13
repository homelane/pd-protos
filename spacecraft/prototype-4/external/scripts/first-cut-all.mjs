// A society's layouts traced by Claude in one go, as the admin page does one at a time: the society imported from the
// plan corpus when it isn't here yet, then each layout not yet traced given Claude's first cut and a second pass on its
// doors and windows read again enlarged (server/firstcut.mjs), its facts read off the sheet, the cut kept as it came, and
// the trace saved as a draft. Nothing goes public: a person (or Claude's own review, saying so) checks each against its
// sheet first. Real Claude, so it costs money (about 20 cents a layout).
//   node scripts/first-cut-all.mjs <society-slug | corpus project> [--only id,id] [--again]
// prints a line a layout: rooms and openings, the area against the printed carpet, the bedrooms against the BHK, rooms
// no one can walk to, a villa's staircase, where the flats are, and the tokens
import * as Soc from '../server/societies.mjs'
import { firstCut, openingsPass } from '../server/firstcut.mjs'

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null }
const name = process.argv[2]; if (!name) { console.error('Which society? A slug here, or a project in the plan corpus.'); process.exit(1) }
const only = arg('--only') ? new Set(arg('--only').split(',')) : null, again = process.argv.includes('--again')
let s = Soc.list().find((x) => x.slug === name)
if (!s) { s = Soc.importProject(name); console.log(`imported ${s.name}: ${s.layouts.length} layouts`) }
const todo = Soc.get(s.slug).layouts.filter((l) => (!only || only.has(l.id)) && l.status !== 'checked' && (again || !l.trace))
let tin = 0, tout = 0
async function one(l) {
  const t0 = Date.now()
  try {
    const r = await firstCut(l)
    const o = await openingsPass(l, r.trace); r.trace = o.trace
    const used = { in: r.usage.input_tokens + o.usage.input_tokens, out: r.usage.output_tokens + o.usage.output_tokens }; tin += used.in; tout += used.out
    Soc.applyFacts(s.slug, l.id, r.facts, r.labels, r.notes)
    Soc.keepFirstCut(s.slug, l.id, r.trace, { model: r.model, notes: r.notes })
    const saved = Soc.setTrace(s.slug, l.id, r.trace, 'claude'), c = Soc.checkOf(saved) || {}
    const bhk = saved.bhk, flags = [
      c.byCarpet != null && Math.abs(c.byCarpet) > 12 ? `area ${c.byCarpet > 0 ? '+' : ''}${c.byCarpet}% of carpet` : null,
      bhk && Math.floor(bhk) !== c.bedrooms ? `${c.bedrooms} bedrooms for ${bhk} BHK` : null,
      c.noWayIn?.length ? `no way in: ${c.noWayIn.join(', ')}` : null, c.noStairs?.length ? `no staircase: ${c.noStairs.join(', ')}` : null,
      !c.kitchens ? 'no kitchen' : null, !c.windows ? 'no windows' : null].filter(Boolean)
    console.log(`${flags.length ? '!' : ' '} ${l.id.padEnd(10)} ${String(saved.name || '').padEnd(22)} ${saved.bhk ?? '?'} BHK, carpet ${saved.carpetSqft ?? '?'} | rooms ${saved.trace.rooms.length}, ${c.doors} doors, ${c.windows} windows${c.floors > 1 ? `, ${c.floors} floors` : ''} | ${c.bedrooms} bed ${c.bathrooms} bath | ${Math.round((Date.now() - t0) / 1000)} s, ${used.in}/${used.out} tokens${flags.length ? `\n    ${flags.join('; ')}` : ''}${(saved.flats || []).length ? `\n    flats: ${JSON.stringify(saved.flats)}` : ''}`)
  } catch (e) { console.log(`x ${l.id.padEnd(10)} failed: ${String(e.message || e).slice(0, 200)}`) }
}
console.log(`${s.name}: ${todo.length} layout(s) to trace`)
for (let i = 0; i < todo.length; i += 3) await Promise.all(todo.slice(i, i + 3).map(one))
// Claude Opus 5.5: $4 a million tokens in, $20 out
console.log(`\n${tin} tokens in, ${tout} out: about $${((tin * 4 + tout * 20) / 1e6).toFixed(2)}`)

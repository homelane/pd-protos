// node scripts/openings-pass.mjs <society> [layout ids]: each floor's doors, windows and openings read again by Claude from
// its panel of the sheet, enlarged (server/firstcut.mjs openingsPass), and saved on the layout as a draft trace (by
// Claude). What it was before is kept in the layout's versions. Calls Claude: one call a floor, at once.
import * as Soc from '../server/societies.mjs'
import { openingsPass, MODEL } from '../server/firstcut.mjs'

const [slug, ...only] = process.argv.slice(2)
if (!slug) { console.log('node scripts/openings-pass.mjs <society> [layout ids]'); process.exit(1) }
const s = Soc.get(slug)
for (const l of s.layouts.filter((x) => x.trace && (!only.length || only.includes(x.id)))) {
  const before = l.trace.openings.length
  const r = await openingsPass(l, l.trace)
  Soc.setTrace(slug, l.id, { ...r.trace, status: 'draft' }, 'claude')
  console.log(`${l.id}: ${before} -> ${r.openings} doors, windows and openings on ${r.floors} floor(s) (${MODEL}, ${r.usage.input_tokens + r.usage.output_tokens} tokens). ${r.notes.slice(0, 300)}`)
}

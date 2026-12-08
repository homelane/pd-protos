// npm run trace:score [-- <layout ids>] [-- --save]: Claude's first cut made again, now, of every sheet a person has
// corrected, and measured against that person's plan (server/compare.mjs): rooms changed, hinges, doors moved, kinds,
// doors taken out or added. Nothing is saved on the layouts; --save adds the run to plan-corpus/<corpus>/corrections/
// scores.jsonl. SC4X_TRACE_LESSONS=1 makes the cut with the door lessons corrections taught, to see what they are worth.
// Calls Claude: about 45 seconds and 10,000 tokens a sheet.
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import * as Soc from '../server/societies.mjs'
import { compareTraces } from '../server/compare.mjs'
import { firstCut, MODEL, LESSONS_ON } from '../server/firstcut.mjs'

const args = process.argv.slice(2), only = args.filter((a) => !a.startsWith('--')), save = args.includes('--save')
const list = Soc.corrections().filter(({ layout: l }) => !only.length || only.includes(l.id))
if (!list.length) { console.log('No corrected layout to score against.'); process.exit(0) }
const out = path.join(tmpdir(), LESSONS_ON ? 'sc4x-trace-score-lessons' : 'sc4x-trace-score')
const keys = ['roomsChanged', 'hinges', 'doorsMoved', 'kinds', 'openingsRemoved', 'openingsAdded']
const rows = await Promise.all(list.map(async ({ society: s, layout: l }) => {
  const kept = compareTraces(l.firstCut.trace, l.trace).counts
  const r = await firstCut(l)
  const cut = Soc.cleanTrace(r.trace, l.sheet.size), diff = compareTraces(cut, l.trace), now = diff.counts
  // the cut and what a person would still change, to read (not kept with the layout)
  mkdirSync(out, { recursive: true })
  writeFileSync(path.join(out, `${s.slug}--${l.id}.json`), JSON.stringify({ cut, changes: diff }, null, 1))
  return { society: s.slug, layout: l.id, corpus: l.sheet.corpus || 'prestige', lessons: LESSONS_ON, kept, now, tokens: r.usage.input_tokens + r.usage.output_tokens }
}))
console.log(`\nFirst cut ${LESSONS_ON ? 'with' : 'without'} the lessons from corrections\n${''.padEnd(22)}${['rooms', 'hinge', 'moved', 'kind', 'out', 'added'].map((h) => h.padStart(6)).join('')}`)
for (const r of rows) {
  console.log(`${`${r.layout} first cut kept`.padEnd(22)}${keys.map((k) => String(r.kept[k]).padStart(6)).join('')}`)
  console.log(`${`${r.layout} first cut now`.padEnd(22)}${keys.map((k) => String(r.now[k]).padStart(6)).join('')}   (${r.tokens} tokens)`)
}
const total = (w) => keys.reduce((t, k) => t + rows.reduce((s, r) => s + r[w][k], 0), 0)
console.log(`\nChanges a person would still make: ${total('now')} now, against ${total('kept')} on the first cuts they corrected (lower is better). Each new cut and its changes: ${out}`)
if (save) for (const r of rows) appendFileSync(path.join(Soc.CORPUS, r.corpus, 'corrections', 'scores.jsonl'), JSON.stringify({ at: new Date().toISOString(), model: MODEL, ...r }) + '\n')

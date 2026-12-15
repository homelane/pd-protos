// Run by src/sc-engine.mjs: a brief (aicore.brief.v1) and a SpaceCraft plan on stdin; SpaceCraft's design engine lays out
// the first design (its kitchen styles, the plan's lessons and the budget fit included); one line of JSON on stdout.
import '../src/egress.mjs'
import { pathToFileURL } from 'node:url'
import { ENGINE, READ, summarise } from '../src/sc-engine.mjs'

let input = ''
for await (const c of process.stdin) input += c
try {
  const { brief, plan } = JSON.parse(input)
  const log = console.log
  console.log = () => {}   // the canvas talks; stdout carries only the answer
  const { createEngine } = await import(pathToFileURL(ENGINE).href)
  const E = await createEngine()
  const made = await E.designFromBrief({ brief, plan })
  const r = JSON.parse(JSON.stringify(E.run(READ)))
  console.log = log
  console.log(JSON.stringify({ planId: made.plan || plan, catalogue: (E.catalogue().release || {}).id || null, ...summarise(r) }))
  process.exit(0)
} catch (e) {
  process.stdout.write('\n' + JSON.stringify({ error: e.message }) + '\n')
  process.exit(1)
}

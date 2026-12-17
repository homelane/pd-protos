// node cli.mjs <home id>      reviews one saved home with the design review agent and prints what it found
// node cli.mjs --homes        lists the saved homes
import { listHomes } from './harness/canvas.mjs'
import { newRun, listFindings } from './harness/store.mjs'
import { spent, TOTAL_CAP } from './harness/claude.mjs'
import { review, NAME } from './design-review/agent.mjs'

const arg = process.argv[2]
if (!arg || arg === '--homes') {
  for (const h of (await listHomes()).slice(0, 30)) console.log(`${h.id.padEnd(22)} ${String(h.rooms).padStart(2)} rooms ${String(h.units).padStart(3)} units  ${h.name}`)
  process.exit(0)
}
const run = newRun(NAME, arg)
console.log(`Run ${run.id} on ${arg}`)
await review(run, arg, (e) => {
  if (e.kind === 'note') console.log(e.thinking ? `  … ${e.text.slice(0, 200)}` : `\n${e.text}\n`)
  else if (e.kind === 'tool') console.log(`  ${e.error ? '✗' : '→'} ${e.name} ${e.error || JSON.stringify(e.input || {}).slice(0, 120)}`)
  else if (e.kind === 'finding') console.log(`  ● ${e.severity} [${e.layer}] ${e.title}`)
  else if (e.kind === 'rule') console.log(`  + proposed rule: ${e.title}`)
  else if (e.kind === 'turn') process.stdout.write(`  (turn ${e.turn}, $${e.usd.toFixed(2)})\n`)
})
const mine = listFindings().filter((f) => run.findings.includes(f.id))
console.log(`\n${run.status}${run.why ? ': ' + run.why : ''}. ${mine.length} findings (harness ${run.layers.harness}, tool ${run.layers.tool}, free ${run.layers.free}), ${run.turns} turns, $${run.usd.toFixed(2)}; all agents $${spent().toFixed(2)} of $${TOTAL_CAP}`)

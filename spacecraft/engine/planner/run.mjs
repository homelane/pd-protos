// Runs the space planner on one home, headless, on a copy: nothing is saved to SpaceCraft's homes.
//   node run.mjs --home <home.json> --out <dir>                 a saved home record (its id is changed for the run)
//   node run.mjs --brief <key> --plan <plan id> --out <dir>     a first design laid from a brief on a plan
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createEngine } from '../index.mjs'
import { planLiving } from './planner.mjs'

const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : null }
const out = path.resolve(arg('out') || fs.mkdtempSync(path.join(os.tmpdir(), 'sc-planner-out-')))
const homesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-planner-homes-'))
const engine = await createEngine({ homesDir })
let title
if (arg('home')) { const rec = JSON.parse(fs.readFileSync(arg('home'), 'utf8')); title = (rec.summary && rec.summary.name) || rec.id; rec.id = 'planner-' + String(rec.id).replace(/^practice-/, ''); await engine.open(rec) }
else { await engine.designFromBrief({ brief: arg('brief'), plan: arg('plan') }); title = `${arg('brief')} on ${arg('plan')}` }
const report = await planLiving(engine, { out, title, goal: arg('goal') || '', log: (s) => console.log(s) })
fs.writeFileSync(path.join(out, 'home-after.json'), JSON.stringify(engine.snapshot()))
fs.rmSync(homesDir, { recursive: true, force: true })
const fails = (c) => c.filter((x) => x.ok === false).map((x) => x.id)
console.log(JSON.stringify({ out, moves: report.moves.length, refused: report.moves.filter((m) => !m.ok).length, suggestions: report.suggestions, failsBefore: fails(report.checksBefore), failsAfter: fails(report.checksAfter), usage: report.usage }, null, 1))
process.exit(0)

// What `npm run test:dev` runs.
//  Tier 1: deterministic suites (no Claude). Keep in step with tools/test-all.mjs; the ones below it are the suites that
//          test-all did not carry before (SKU Creator V2, Factory) plus gap-fill suites.
//  Tier 2: agent evals, discovered, never listed by hand: any file `<project>/evals/<name>.eval.mjs|ts` whose first line is
//          `// adlc {"id":"v2-ask","app":"SKU Creator V2","agent":"Ask","capUsd":1}` is run live (see lib.mjs).
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from './lib.mjs'
import { LOCAL } from '../lib.mjs'

const V2TSX = path.join(ROOT, 'SKU Creator V2/node_modules/tsx/dist/loader.mjs')

export const SUITES = [
  { key: 'adlc-kit', name: 'ADLC kit itself (graders, caps, baselines)', dir: 'tools/adlc', cmd: 'node --test kit.test.mjs' },
  { key: 'doctor', name: 'Doctor (cross-folder checks)', dir: '.', cmd: 'node tools/doctor.mjs' },
  { key: 'roster-model', name: 'Homebook model assertions', dir: 'OMS Alterego/oms-console', cmd: 'npm test' },
  { key: 'roster-ledger', name: 'Homebook ledger service', dir: 'OMS Alterego/oms-console/server', cmd: 'npm test' },
  { key: 'timeline', name: 'Timeline', dir: 'Timeline Alterego', cmd: 'npm test', env: { ROSTER_LEDGER: 'off' } },
  { key: 'sku', name: 'SKU Creator (v1)', dir: 'SKU Creator Alterego', cmd: 'npm test' },
  { key: 'sku-v2', name: 'SKU Creator V2 (engine, store, server, agents)', dir: 'SKU Creator V2', cmd: 'npm test' },
  { key: 'factory', name: 'Factory planner (rules, saw, flow)', dir: 'Factory Alterego', cmd: 'npm test' },
  { key: 'aicore', name: 'AICore', dir: 'AICore', cmd: 'npm test' },
  { key: 'engine', name: 'SpaceCraft design engine', dir: 'SpaceCraft Alterego/engine', cmd: 'node --test test/engine.test.mjs' },
  { key: 'spacecraft5', name: 'SpaceCraft v5 plan lab', dir: 'SpaceCraft Alterego/prototype-5', cmd: 'node --test test/lab.test.mjs' },
  { key: 'spacecraft4ext', name: 'SpaceCraft v4 for visitors', dir: 'SpaceCraft Alterego/prototype-4/external', cmd: 'node --test test/external.test.mjs' },
  { key: 'website', name: 'AEO website (build, checks, journeys)', dir: 'AEO Web Alterego/web', cmd: 'npm run verify' },
  { key: 'showcase', name: 'AI Showcase', dir: 'AI Showcase Alterego', cmd: 'npm test' },
  ...(LOCAL.suites || []),
]

// gap-fill suites register themselves here as they are written (key, name, dir, cmd)
export const GAP_SUITES = JSON.parse(fs.existsSync(path.join(ROOT, 'tools/adlc/gap-suites.json')) ? fs.readFileSync(path.join(ROOT, 'tools/adlc/gap-suites.json'), 'utf8') : '[]')
SUITES.push(...GAP_SUITES)

function* walk(dir, depth = 0) {
  if (depth > 5) return
  let ents = []
  try { ents = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
  for (const e of ents) {
    if (e.name === 'node_modules' || e.name.startsWith('.') || e.name === 'dist' || e.name === 'HomelaneStore-production') continue
    const p = path.join(dir, e.name)
    if (e.isDirectory()) { if (e.name === 'evals') { for (const f of fs.readdirSync(p)) if (/\.eval\.(mjs|ts)$/.test(f)) yield path.join(p, f) } else yield* walk(p, depth + 1) }
  }
}

export const EVALS = []
for (const file of walk(ROOT)) {
  const m = fs.readFileSync(file, 'utf8').split('\n', 1)[0].match(/^\/\/ adlc (\{.*\})\s*$/)
  if (!m) continue
  const meta = JSON.parse(m[1]), dir = path.relative(ROOT, path.dirname(path.dirname(file)))
  const ts = file.endsWith('.ts')
  EVALS.push({ ...meta, dir, file, cmd: ts ? `node --import "${V2TSX}" "${file}"` : `node "${file}"` })
}

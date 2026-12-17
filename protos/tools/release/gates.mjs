// The release gate's map: which kind of change a file is, and which checks each kind runs, so a change is tested
// wherever it reaches in the customer journey (PD, 21 Oct 2026: "whenever we make a change to either SpaceCraft, the SKU
// Creator, the customer app, or whichever version we're talking about, the end-to-end repercussions to the system are
// tested. Our entire system is tested wherever it is connected in the journey").

// The order checks run in: what builds or chooses the copy to test first, the throwaway world's checks after the
// projects' own, the browser last.
import { LOCAL } from '../lib.mjs'

export const ORDER = ['doctor', 'candidate', 'live', 'rules', 'sku', 'coverage', 'pages', 'engine', 'designs', 'reference', 'cases', 'ahead', 'homebook', 'ledger', 'timeline', 'aicore',
  'v4', 'v5', 'v4ext', 'v4ext-3d', 'v4rooms', 'showcase', ...(LOCAL.order || []), 'website', 'handoff', 'design-sync', 'aicore-ingest', 'deploy-build', 'browser-deploy', 'story', 'browser']
// the fast tier (the commit hook): no throwaway world, one brief per plan, each check seconds
export const QUICK = ['doctor', 'designs', 'homebook', 'sku', 'timeline', 'showcase', ...(LOCAL.quick || [])]

export const GATES = {
  spacecraft: {
    what: 'SpaceCraft v3: the canvas (prototype-3), its one design engine, the confirmed plans, its server',
    reaches: 'v4 and v5 (one engine), Homebook (Send: design, quote, BOM), the customer app, Timeline, AICore, the deployed build, the AI showcase',
    checks: ['doctor', 'engine', 'designs', 'reference', 'cases', 'ahead', 'v5', 'v4ext', 'v4ext-3d', 'v4rooms', 'showcase', 'pages', 'handoff', 'design-sync', 'aicore-ingest', 'deploy-build', 'browser-deploy', 'story', 'browser'],
  },
  catalogue: {
    what: 'a catalogue release: SKU Creator\'s rules, costing, export, or the catalogue files it writes into SpaceCraft and Homebook',
    reaches: 'SpaceCraft (every design, price and 3D model), Homebook (its one catalogue, margins), the customer app, the deployed build (its catalogue without costs), v5',
    checks: ['doctor', 'sku', 'rules', 'coverage', 'engine', 'designs', 'reference', 'cases', 'ahead', 'homebook', 'v5', 'v4ext', 'v4ext-3d', 'v4rooms', 'pages', 'handoff', 'design-sync', 'deploy-build', 'browser-deploy', 'browser'],
  },
  homebook: {
    what: 'Homebook: the ledger, its model and console (OMS Alterego)',
    reaches: 'every app that writes to the sandbox or reads it: SpaceCraft\'s Send, design sync, Timeline, the website, AICore, the customer app',
    checks: ['doctor', 'homebook', 'ledger', 'pages', 'handoff', 'design-sync', 'aicore-ingest', 'story', 'browser'],
  },
  customer: {
    what: 'the customer app (OMS src/customer, its styles and build)',
    reaches: 'what the customer sees of SpaceCraft\'s design and quote, Timeline\'s dates and Homebook\'s record',
    checks: ['doctor', 'homebook', 'pages', 'handoff', 'design-sync', 'browser'],
  },
  timeline: {
    what: 'Timeline: its planner, rulebook and Homebook link',
    reaches: 'Homebook (plan of record), the customer app (its planner is bundled in), the story',
    checks: ['doctor', 'timeline', 'homebook', 'pages', 'handoff', 'story'],
  },
  website: { what: 'the AEO website', reaches: 'Homebook (leads, estimates, visits), the sandbox day', checks: ['doctor', 'website', 'story'] },
  v4: { what: 'SpaceCraft v4\'s own agent', reaches: 'v3\'s engine, through its tools', checks: ['doctor', 'v4', 'engine'] },
  v5: { what: 'SpaceCraft v5: the plan lab and the public flow modules (its customer interface removed 15 Nov 2026)', reaches: 'the AI showcase (reads the catalogue through it), v4 for visitors (runs its public flow modules and plan lab)', checks: ['doctor', 'v5', 'v4ext', 'v4ext-3d', 'v4rooms', 'showcase'] },
  v4ext: { what: 'SpaceCraft v4 for visitors (prototype-4/external) and the societies it offers', reaches: 'its visitors: society, flat, the home designed by v5\'s public flow and drawn in 3D by v3, talking with Claude', checks: ['doctor', 'v4ext', 'v4ext-3d', 'v4rooms'] },
  deploy: { what: 'SpaceCraft\'s deployable build (SpaceCraft Alterego/deploy)', reaches: 'the live site colleagues use (after mac:restart)', checks: ['doctor', 'deploy-build', 'browser-deploy'] },
  live: { what: 'the live site\'s next copy: deploy/dist as mac:start, mac:install or mac:restart will stage it', reaches: 'up to 15 colleagues on SpaceCraft for HomeLane', checks: ['live', 'designs', 'cases', 'ahead', 'browser-deploy'] },
  aicore: { what: 'AICore', reaches: 'the one store every app is read into', checks: ['doctor', 'aicore', 'handoff', 'aicore-ingest'] },
  sku: { what: 'SKU Creator\'s app (not its export or rules)', reaches: 'its own screens; a catalogue release is its own gate', checks: ['doctor', 'sku'] },
  showcase: { what: 'the AI showcase', reaches: 'journey 10 in the sandbox (its own tests stub it)', checks: ['doctor', 'showcase'] },
  tools: { what: 'Protos\' own tools (tools/)', reaches: 'the journeys, design sync, the doctor', checks: ['doctor', 'story'] },
  docs: { what: 'docs, specs and indexes', reaches: 'nothing at runtime', checks: ['doctor'] },
  ...(LOCAL.gates || {}),
}

// a file's kind: the first rule that matches (catalogue files before the SpaceCraft and SKU Creator folders they sit in)
const KINDS = [
  [/(^|\/)(README|CLAUDE|AGENTS)\.md$|SPECS?\.html$|^ER\.html$|\.md$|^docs\//, 'docs'],
  [/^SpaceCraft Alterego\/prototype-3\/data\/(hl_catalogue\.js|hl_catalogue_release\.json|catalogue_impact\.json|models\/|thumbs\/|finishes\/)/, 'catalogue'],
  [/^OMS Alterego\/oms-console\/src\/data\/hl-catalogue\.js$/, 'catalogue'],
  [/^SKU Creator Alterego\/(catalogues\/|packages\/core\/|server\/src\/scripts\/(export-spacecraft|homebook-catalogue)\.ts$|server\/src\/services\/(catalogue|catalogueImpact|priceRule|rulebook|standards|costing|rates)\.ts$)/, 'catalogue'],
  [/^SKU Creator Alterego\//, 'sku'],
  [/^SpaceCraft Alterego\/deploy\//, 'deploy'],
  [/^SpaceCraft Alterego\/prototype-4\/agent\//, 'v4'],
  [/^SpaceCraft Alterego\/(prototype-4\/external\/|societies\/)/, 'v4ext'],
  [/^SpaceCraft Alterego\/prototype-4\//, 'spacecraft'],
  [/^SpaceCraft Alterego\/prototype-5\//, 'v5'],
  [/^SpaceCraft Alterego\/(prototype-3\/|engine\/|serve-spacecraft\.py$|spacecraft-plans\/)/, 'spacecraft'],
  [/^OMS Alterego\/oms-console\/(src\/customer\/|src\/styles\/customer|scripts\/make-)/, 'customer'],
  [/^OMS Alterego\//, 'homebook'],
  [/^Timeline Alterego\//, 'timeline'],
  [/^AEO Web Alterego\//, 'website'],
  [/^AICore\//, 'aicore'],
  [/^AI Showcase Alterego\//, 'showcase'],
  ...(LOCAL.kinds || []).map(([re, k]) => [new RegExp(re), k]),
  [/^(tools\/|package\.json$|\.claude\/|\.gitignore$)/, 'tools'],
]
export const kindOf = (file) => (KINDS.find(([re]) => re.test(file)) || [null, 'docs'])[1]

/** The checks for a set of kinds, in run order; quick keeps only the fast tier. */
export function checksFor(kinds, { quick = false } = {}) {
  const want = new Set(kinds.flatMap((k) => (GATES[k] || { checks: [] }).checks))
  return ORDER.filter((c) => want.has(c) && (!quick || QUICK.includes(c)))
}

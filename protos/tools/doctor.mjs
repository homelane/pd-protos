// npm run doctor: checks across folders that nothing in one project has drifted from another.
// Reads files only; starts nothing. Exits 1 if any check fails.
import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { APPS, LOCAL, OTHER_PORTS, P, SHARED_LEDGER, bold, dim, hasModules, ledgerDefaults, loadCatalogue, mark, read } from './lib.mjs'
import { buildSpecs } from './specs.mjs'

const checks = []
const check = (label, fn) => {
  try {
    const r = fn()
    checks.push({ label, ...r })
  } catch (e) {
    checks.push({ label, level: 'fail', detail: e.message })
  }
}
const pass = (detail, more = []) => ({ level: 'pass', detail, more })
const warn = (detail, more = []) => ({ level: 'warn', detail, more })
const fail = (detail, more = []) => ({ level: 'fail', detail, more })
const num = (rel, re) => { const m = read(rel).match(re); return m ? Number(m[1]) : null }

// 1. Every app talks to the same Homebook ledger
check('One ledger', () => {
  const rows = ledgerDefaults()
  const off = rows.filter((r) => r.url !== SHARED_LEDGER)
  return off.length
    ? fail(`${off.length} app(s) default to another ledger`, off.map((r) => `${r.app}: ${r.url ?? 'not found'} (${r.file})`))
    : pass(`website, Timeline, SpaceCraft, SKU Creator and the AI showcase all default to ${SHARED_LEDGER}`)
})

// 2. Each app's own config agrees with the registry, no two share a port, and launch.json agrees
check('Ports', () => {
  const found = {
    sandbox: [num('OMS Alterego/oms-console/server/src/index.js', /SANDBOX \? (\d+) :/)],
    'roster-dev': [num('OMS Alterego/oms-console/server/src/index.js', /SANDBOX \? \d+ : (\d+)/)],
    // one config, a port per brand: server: { port: DC ? 5202 : 5201 }
    website: [num('AEO Web Alterego/web/astro.config.mjs', /server:\s*\{\s*port:\s*DC \? \d+ : (\d+)/)],
    'website-dc': [num('AEO Web Alterego/web/astro.config.mjs', /server:\s*\{\s*port:\s*DC \? (\d+) :/)],
    spacecraft: [num('SpaceCraft Alterego/serve-spacecraft.py', /else (\d+)/)],
    spacecraft4: [num('SpaceCraft Alterego/prototype-4/serve.py', /else (\d+)/)],
    spacecraft4agent: [num('SpaceCraft Alterego/prototype-4/agent/server/server.mjs', /PORT \|\| (\d+)/)],
    spacecraft4ext: [num('SpaceCraft Alterego/prototype-4/external/server/server.mjs', /PORT \|\| (\d+)/)],
    spacecraft5: [num('SpaceCraft Alterego/prototype-5/server/server.mjs', /PORT \|\| (\d+)/)],
    showroom: [num('SpaceCraft Alterego/showroom/serve.mjs', /PORT \|\| (\d+)/)],
    scagents: [num('SpaceCraft Alterego/agents/server.mjs', /SC_AGENTS_PORT \|\| (\d+)/)],
    timeline: [num('Timeline Alterego/server/src/index.js', /PORT \|\| (\d+)/), num('Timeline Alterego/web/vite.config.js', /port:\s*(\d+)/)],
    sku: [num('SKU Creator Alterego/server/src/config.ts', /PORT \?\? (\d+)/), num('SKU Creator Alterego/web/vite.config.ts', /port:\s*(\d+)/)],
    storefront: [num('SKU Creator Alterego/storefront/serve.mjs', /STOREFRONT_PORT \?\? (\d+)/)],
    c360: [num('Customer 360 Alterego/src/server.mjs', /C360_PORT \|\| (\d+)/)],
    showcase: [num('AI Showcase Alterego/src/server.mjs', /SHOWCASE_PORT \|\| (\d+)/)],
    factory: [num('Factory Alterego/src/paths.ts', /FACTORY_PORT \?\? (\d+)/)],
    studio3d: [num('3D Studio Alterego/src/server.ts', /STUDIO_PORT \?\? (\d+)/)],
    v3: [num('SKU Creator V3/src/server.mjs', /V3_PORT \?\? (\d+)/)],
    modules: [num('Module Analytics Alterego/src/server.mjs', /MA_PORT \?\? (\d+)/)],
    pricing: [num('Nucleus Pricing Alterego/src/server.mjs', /NP_PORT \?\? (\d+)/)],
    consolidation: [num('Catalogue Consolidation Alterego/src/server.mjs', /CC_PORT \?\? (\d+)/)],
    atomsimple: [num('Atom Simple Alterego/src/server.mjs', /SIMPLE_PORT \?\? (\d+)/)],
    baseunitlab: [num('Base Unit Lab Alterego/src/server.mjs', /LAB_PORT \?\? (\d+)/)],
    restyle: [num('Restyle Alterego/server/paths.mjs', /PORT \|\| (\d+)/)],
    'restyle-web': [num('Restyle Alterego/web/package.json', /-p (\d+)/)],
    ...Object.fromEntries(Object.entries(LOCAL.ports || {}).map(([k, xs]) => [k, xs.map(([f, re]) => num(f, new RegExp(re)))])),
  }
  const bad = APPS.filter((a) => JSON.stringify(found[a.key]) !== JSON.stringify(a.ports)).map((a) => `${a.name}: config says ${found[a.key].join(', ')}, registry says ${a.ports.join(', ')}`)
  const owners = {}
  for (const a of APPS) for (const p of a.ports) (owners[p] ||= []).push(a.name)
  for (const [p, name] of Object.entries(OTHER_PORTS)) (owners[p] ||= []).push(name)
  const clashes = Object.entries(owners).filter(([, v]) => v.length > 1).map(([p, v]) => `port ${p}: ${v.join(' and ')}`)
  const launch = JSON.parse(read('.claude/launch.json')).configurations
  const want = { timeline: 5191, 'sku-creator': 5195, spacecraft: 5199, 'spacecraft-v4': 5210, 'spacecraft-v4-agent': 5211, 'spacecraft-v4-external': 5212, 'spacecraft-v5': 5220, 'aeo-web': 5201, 'roster-ledger': 5180, 'roster-sandbox': 5280, storefront: 5260, factory: 5270, 'customer-360': 5230 }
  const lbad = Object.entries(want).filter(([n, p]) => !launch.some((c) => c.name === n && Number(new URL(c.url).port) === p)).map(([n, p]) => `.claude/launch.json "${n}" should open port ${p}`)
  const all = [...bad, ...clashes, ...lbad]
  return all.length ? fail(`${all.length} port problem(s)`, all) : pass(`${Object.keys(owners).length} ports, one owner each; app configs and .claude/launch.json agree`)
})

// 3. The test homes are written twice by hand: Homebook's test set and SpaceCraft's map
check('Test IDs', () => {
  const ids = (rel) => [...new Set(read(rel).match(/Ben-T-30200000\d\d/g) || [])].sort()
  const roster = ids('OMS Alterego/oms-console/src/data/testset.js')
  const sc = ids('SpaceCraft Alterego/prototype-3/data/roster_ids.js')
  return JSON.stringify(roster) === JSON.stringify(sc)
    ? pass(`Homebook's test set and SpaceCraft's map both hold ${roster.join(', ')}`)
    : fail('Homebook and SpaceCraft list different test homes', [`Homebook (src/data/testset.js): ${roster.join(', ')}`, `SpaceCraft (data/roster_ids.js): ${sc.join(', ')}`])
})

// 4. One demo code across the story
check('Demo codes', () => {
  const site = read('AEO Web Alterego/web/src/server/gate.ts').match(/GATE_DUMMY_CODE \?\? '(\d+)'/)?.[1]
  const rec = read('Conversation Recorder/ConversationRecorder-prototype.html').match(/DEMO_OTP = '(\d+)'/)?.[1]
  return site && site === rec ? pass(`website and Recorder both use ${site}`) : fail('the website and the Recorder use different demo codes', [`website: ${site}`, `Recorder: ${rec}`])
})

// 5. Files one project reads straight out of another
check('Cross-folder files', () => {
  const need = []
  const showcase = read('OMS Alterego/oms-console/server/scripts/showcase.js')
  const roots = { SC: 'SpaceCraft Alterego/prototype-3', TL: 'Timeline Alterego/server' }
  for (const m of showcase.matchAll(/path\.join\((SC|TL),\s*((?:'[^']+'\s*,?\s*)+)\)/g)) {
    const parts = [...m[2].matchAll(/'([^']+)'/g)].map((x) => x[1])
    need.push({ file: [roots[m[1]], ...parts].join('/'), by: 'OMS showcase.js' })
  }
  // The customer app bundles Timeline's planner at build time (oms-console/scripts/timeline-planner.mjs)
  const plannerEntry = 'OMS Alterego/oms-console/scripts/timeline-planner.mjs'
  for (const m of read(plannerEntry).matchAll(/from '\.\.\/\.\.\/\.\.\/([^']+)'/g)) need.push({ file: m[1], by: 'customer app (Timeline planner)' })
  need.push({ file: 'Conversation Recorder/ConversationRecorder-prototype.html', by: 'Homebook sandbox /recorder' })
  need.push({ file: 'SpaceCraft Alterego/prototype-3/data', by: 'SKU Creator export:spacecraft' })
  need.push({ file: 'SpaceCraft Alterego/prototype-3/editor.html', by: 'SKU Creator catalogue release (its data/hl_catalogue.js?v= token)' })
  need.push({ file: 'SpaceCraft Alterego/spacecraft-homes', by: 'SKU Creator catalogue release (homes that use a discontinued SKU)' })
  need.push({ file: 'OMS Alterego/oms-console/src/data/hl-catalogue.js', by: "SKU Creator catalogue release (Homebook's one catalogue: every live SKU, its parts and finishes, each unit's cost; Homebook's designs, BOM and margin read it)" })
  need.push({ file: 'SpaceCraft Alterego/serve-spacecraft.py', by: 'AEO capture refresh' })
  // the release gate: SKU Creator's export runs it before a catalogue release, SpaceCraft's deploy before the live copy
  need.push({ file: 'tools/release.mjs', by: "SKU Creator's export:spacecraft and SpaceCraft deploy/mac/stage.sh (the release gate)" })
  // The AI showcase reads the catalogue through v5's catalogue reader, runs SpaceCraft's design
  // engine for the copilot and the society, and its seed scripts read journey 10 and the renders
  need.push({ file: 'SpaceCraft Alterego/prototype-5/server/catalogue.mjs', by: 'AI showcase (the catalogue and its looks)' })
  for (const f of ['SpaceCraft Alterego/engine/index.mjs', 'SpaceCraft Alterego/prototype-3/data/hl_catalogue.js']) need.push({ file: f, by: 'AI showcase (studio copilot, npm run predesign)' })
  for (const f of ['OMS Alterego/oms-console/server/scripts/fixtures/files/ben-t-3020000010/designs.json', 'OMS Alterego/oms-console/server/scripts/fixtures/files/ben-t-3020000010/transcripts/2026-06-27-ec_visit.txt', 'SpaceCraft Alterego/prototype-3/assets/renders']) need.push({ file: f, by: 'AI showcase npm run seed' })
  // The website's 3D view exports these confirmed plans and their images (AEO web/scripts/spacecraft-plans.mjs)
  const plansScript = read('AEO Web Alterego/web/scripts/spacecraft-plans.mjs')
  for (const m of plansScript.matchAll(/\{ id: '([^']+)', tag: '[^']+', image: '([^']+)'/g)) {
    need.push({ file: `SpaceCraft Alterego/spacecraft-plans/${m[1]}.json`, by: 'AEO See your home in 3D' })
    need.push({ file: `SpaceCraft Alterego/prototype-3/test-plans/${m[2]}`, by: 'AEO See your home in 3D' })
  }
  // SpaceCraft v5's catalogue reader (v4 for visitors and the showcase use it) and its plan lab's tracing bench
  need.push({ file: 'SpaceCraft Alterego/prototype-3/data/hl_catalogue.js', by: 'SpaceCraft v5 catalogue reader' })
  need.push({ file: 'SpaceCraft Alterego/prototype-3/js/plantrace.js', by: 'SpaceCraft v5 tracing bench' })
  // SpaceCraft v4 for visitors (prototype-4/external) runs v5's public home flow modules and serves v5's 3D view and plan
  // lab pages in place; it reads the societies, the plan corpus's sheets, v3's 3D engine and the Claude key
  for (const f of ['catalogue.mjs', 'key.mjs', 'public/plan.mjs', 'public/designer.mjs', 'public/worker.mjs', 'public/looks.mjs', 'public/view.mjs', 'public/layouts.mjs']) need.push({ file: `SpaceCraft Alterego/prototype-5/server/${f}`, by: 'SpaceCraft v4 for visitors' })
  for (const f of ['lab.html', 'lab.js', 'tracedplan.mjs', 'assets/HomeLane_Gem_FullColor.svg']) need.push({ file: `SpaceCraft Alterego/prototype-5/web/${f}`, by: 'SpaceCraft v4 for visitors (the plan lab on /lab)' })
  for (const f of ['SpaceCraft Alterego/societies', 'SpaceCraft Alterego/plan-corpus/prestige/plans.json', 'SpaceCraft Alterego/plan-corpus/prestige/reading-rules.json']) need.push({ file: f, by: "SpaceCraft v4 for visitors (societies, Claude's first cut)" })
  const missing = need.filter((n) => !existsSync(P(n.file)))
  return missing.length ? fail(`${missing.length} file(s) another project needs are missing`, missing.map((n) => `${n.file} (needed by ${n.by})`)) : pass(`${need.length} files other projects read are all in place`)
})

// 5b. SpaceCraft's Homebook mapping still loads in Node the way OMS loads it (a "type": "module" above SpaceCraft breaks it)
check('Shared code loads', () => {
  const require = createRequire(import.meta.url)
  const R = require(P('SpaceCraft Alterego/prototype-3/js/roster_link.js'))
  const want = ['designEvent', 'quoteEvent', 'bomEvent', 'eventsFor', 'nextVersion', 'post']
  const missing = want.filter((f) => typeof R[f] !== 'function')
  return missing.length ? fail("SpaceCraft's roster_link.js does not load in Node as OMS needs it", [`missing: ${missing.join(', ')}`, 'check for a package.json with "type": "module" above SpaceCraft Alterego']) : pass("SpaceCraft's roster_link.js loads in Node with all six functions OMS and the story test use")
})

// 6. SpaceCraft's catalogue from SKU Creator loads and is complete
check('SpaceCraft catalogue', () => {
  const cat = loadCatalogue()
  const items = cat.items || []
  const unpriced = items.filter((i) => !(i.price > 0))
  const head = read('SpaceCraft Alterego/prototype-3/data/hl_catalogue.js').slice(0, 2000)
  const when = (cat.generatedAt || cat.generated || head.match(/20\d\d-\d\d-\d\dT[\d:.]+Z/)?.[0] || '').slice(0, 10)
  if (!items.length) return fail('hl_catalogue.js has no SKUs')
  return unpriced.length ? warn(`${items.length} SKUs, ${unpriced.length} without a price`, unpriced.slice(0, 5).map((i) => i.id)) : pass(`${items.length} SKUs, all priced${when ? `, exported ${when}` : ''}`)
})

// 6a. SpaceCraft's room budgets follow Atom's latest model of delivered homes (PD, 6 Dec 2026: "completely dynamic"):
//     a model rebuilt in Atom and not yet carried into SpaceCraft is said here (engine/room-budgets.mjs --check)
check('Room budgets', () => {
  if (!existsSync(P('Catalogue Consolidation Alterego/.data/export/room-budget-model.json'))) return pass('no room budget model on this Mac: SpaceCraft splits by the old 40 and 45%')
  try {
    const out = execFileSync('node', [P('SpaceCraft Alterego/engine/room-budgets.mjs'), '--check'], { encoding: 'utf8' }).trim()
    return pass(out.replace(/^room budgets: /, ''))
  } catch (e) { return warn(String(e.stdout || e.message).trim().replace(/^room budgets: /, '') + ' (npm run room-budgets)') }
})
// 6b. Every live SKU in SKU Creator reaches SpaceCraft (PD, 17 Oct 2026): the coverage list the export writes into the
//     catalogue (every live SKU, and why one did not go out). What a first design places: npm run coverage (2 minutes)
check('Catalogue coverage', () => {
  const cov = loadCatalogue().coverage
  if (!cov || !cov.live) return warn('the catalogue has no coverage list yet: re-export it from SKU Creator (npm run export:spacecraft -w server)')
  const out = cov.not_sent || []
  return out.length ? warn(`${out.length} of ${cov.live.length} live SKUs not in SpaceCraft (npm run coverage for the list)`, out.slice(0, 5).map((x) => `${x.code}: ${x.why}`))
    : pass(`all ${cov.live.length} live SKUs reach SpaceCraft${cov.closed && cov.closed.length ? ` (${cov.closed.length} closed to new designs)` : ''}`)
})

// 7. Things that must be installed or built before the apps start
check('Installed and built', () => {
  const missing = [...new Set(APPS.flatMap((a) => a.needs))].filter((d) => !hasModules(d)).map((d) => `npm install in ${d}`)
  for (const f of ['sandbox-roster.html', 'sandbox-insitepro.html', 'sandbox-vendor.html', 'sandbox-customer.html']) if (!existsSync(P('OMS Alterego/oms-console/preview', f))) missing.push(`npm run bundles in OMS Alterego/oms-console (${f} missing)`)
  if (!existsSync(P('Timeline Alterego/server/data/seed/quotes')) || !readdirSync(P('Timeline Alterego/server/data/seed/quotes')).length) missing.push('npm run setup in Timeline Alterego (seed quotes missing)')
  return missing.length ? warn(`${missing.length} step(s) to run first`, missing) : pass('every app installed; sandbox pages built; Timeline seeded')
})

// 8. Keys stay out of git (once Protos is a git repo)
check('Keys out of git', () => {
  if (!existsSync(P('.git'))) return warn('Protos is not a git repo yet')
  const keys = ['SpaceCraft Alterego/spacecraft-claude-key.js', 'SKU Creator Alterego/server/.env']
  const exposed = keys.filter((k) => existsSync(P(k))).filter((k) => { try { execFileSync('git', ['check-ignore', '-q', k], { cwd: P() }); return false } catch { return true } })
  let tracked = []
  // a real key's shape, not the bare prefix (the hook and these docs name the prefix)
  try { tracked = execFileSync('git', ['grep', '-l', '-I', '-E', 'sk-ant-[A-Za-z0-9_-]{20,}'], { cwd: P(), encoding: 'utf8' }).trim().split('\n').filter(Boolean) } catch {}
  let hooks = ''
  try { hooks = execFileSync('git', ['config', 'core.hooksPath'], { cwd: P(), encoding: 'utf8' }).trim() } catch {}
  const all = [...exposed.map((k) => `${k} is not ignored`), ...tracked.map((f) => `${f} is tracked and holds an Anthropic key`)]
  if (all.length) return fail('a key could be committed', all)
  return hooks === 'tools/git-hooks' ? pass('key files are ignored, no tracked file holds a key, the pre-commit guard is on') : warn('the pre-commit guard is off', ['git config core.hooksPath tools/git-hooks'])
})

// 9a. SpaceCraft v4 runs v3's engine: its scripts and data are links into prototype-3, not copies that drift (15 Oct 2026)
check('One SpaceCraft engine', () => {
  const OWN = new Set(['agent.js', 'agent_tools.js', 'rules.js'])          // v4's own: the design agent
  const v3 = P('SpaceCraft Alterego/prototype-3'), engine = P('SpaceCraft Alterego/engine'), bad = []
  for (const sub of ['js', 'data']) {
    const dir = P('SpaceCraft Alterego/prototype-4/app', sub)
    if (!existsSync(dir)) continue
    for (const f of readdirSync(dir)) {
      if (sub === 'js' && OWN.has(f)) continue
      const full = path.join(dir, f), st = lstatSync(full)
      if (!st.isSymbolicLink()) { bad.push(`prototype-4/app/${sub}/${f} is a copy: link it to prototype-3/${sub}/${f} (put a v4-only change in agent.js, agent_tools.js or rules.js, or into the shared file)`); continue }
      const to = realpathSync(full)
      if (!to.startsWith(v3) && !to.startsWith(engine)) bad.push(`prototype-4/app/${sub}/${f} links outside prototype-3 and the engine`)
    }
  }
  return bad.length ? fail(`${bad.length} v4 file(s) are not v3's engine`, bad) : pass("SpaceCraft v4 runs v3's engine files (only its agent is its own)")
})

// 9a2. What v3 loads, v4 loads (PD, 12 Nov 2026: "whatever we are pushing to V3 is also being applied to V4"): every
// script v3's editor.html loads is loaded by v4's too, unless listed here as v3's alone, with why. A new v3 script shows
// here until v4 loads it (a link in prototype-4/app/js and a line in prototype-4/app/editor.html) or it is listed.
check('v3 and v4 load the same canvas', () => {
  const V3_ONLY = { 'js/catalogue_menu.js': "the Catalogue menu (V1 or V2) is v3's top bar on this Mac (PD, 8 Nov 2026)" }
  const list = (f) => new Set([...readFileSync(P(f), 'utf8').matchAll(/<script src="(js\/[^"?]+)/g)].map((m) => m[1]))
  const v3 = list('SpaceCraft Alterego/prototype-3/editor.html'), v4 = list('SpaceCraft Alterego/prototype-4/app/editor.html')
  const gap = [...v3].filter((f) => !v4.has(f) && !V3_ONLY[f])
  return gap.length ? warn(`${gap.length} script(s) v3 loads and v4 doesn't: link each into prototype-4/app/js and load it in v4's editor.html, or list it in V3_ONLY with why`, gap)
    : pass(`v4 loads every v3 canvas script (${Object.keys(V3_ONLY).length} v3's alone, listed)`)
})

// 9b. The single design engine still loads headless: SpaceCraft's canvas scripts run in Node for AICore and v5, so a
// canvas change that breaks that shows here (15 Oct 2026)
let engineL = null
check('Design engine', () => {
  let L; try { L = createRequire(import.meta.url)(P('SpaceCraft Alterego/engine/canvas.cjs')).load({ search: '?ui=classic' }) } catch (e) { return fail('SpaceCraft Alterego/engine does not load', [e.message]) }
  if (L.failed.length) return fail(`${L.failed.length} canvas script(s) no longer load headless`, L.failed.map((f) => `${f.rel}: ${f.error}`))
  engineL = L
  const C = L.run('HL_CATALOGUE'), item = (C.items || []).find((i) => i.price && /^B2S-/.test(i.code || '')) || (C.items || [])[0]
  const price = item && L.run(`(code) => { const id = Object.keys(MODULES).find(k => MODULES[k].hl && MODULES[k].hl.code === code), d = MODULES[id]; return d ? unitPrice(d, d.wFt, d.heightFt, d.depthFt, 'premium', {}, 'oak') : null }`)(item.code)
  if (!item || price !== item.price) return fail('the engine does not price a catalogue unit at its list price', [`${item && item.code}: catalogue ${item && item.price}, engine ${price}`])
  return pass(`the engine runs SpaceCraft's whole canvas headless (${L.loaded.length} scripts) on release ${(C.release || {}).id} (${item.code} at ₹${item.price.toLocaleString('en-IN')})`)
})

// 8a. SpaceCraft's designs made ahead (engine/ahead.mjs; PD, 21 Oct 2026) were made by these scripts and rules: the canvas
// lays them only then, and designs those plans then and there otherwise (slower, never wrong). On a later catalogue
// release they are laid at the prices they were made with (PD, 22 Oct 2026), and made again only by hand
check('Designs made ahead', () => {
  const rel = 'SpaceCraft Alterego/prototype-3/data/ahead/index.json'
  if (!existsSync(P(rel))) return warn('no designs made ahead: node "SpaceCraft Alterego/engine/ahead.mjs"')
  if (!engineL) return warn('the design engine did not load, so the designs made ahead were not checked')
  const idx = JSON.parse(read(rel)), srcs = [...read('SpaceCraft Alterego/prototype-3/editor.html').matchAll(/<script src="([^"]+)"/g)].map((m) => m[1])
  const n = Object.values(idx.designs || {}).reduce((t, l) => t + l.length, 0)
  const made = (idx.made || {}).release, now = engineL.run('(HL_CATALOGUE.release||{}).id||null')
  return engineL.run(`SCAhead.stampOf(${JSON.stringify(srcs)})`) === idx.stamp
    ? pass(`${n} designs on ${Object.keys(idx.plans || {}).length} plans, made for these scripts on catalogue release ${made}${made !== now ? `: laid at release ${made}'s prices on release ${now}, made again only by hand` : ''}`)
    : warn(`made for other scripts or rules (on release ${made}): the canvas designs those plans then and there until node "SpaceCraft Alterego/engine/ahead.mjs" makes them again`)
})

// 9. The index lists every project
check('Index', () => {
  const readme = read('README.md')
  const projects = readdirSync(P()).filter((d) => / Alterego$|^AICore$|^CRO Experiments$|^Conversation Recorder$|^SKU Creator V2$/.test(d))
  const missing = projects.filter((d) => !readme.includes(`**${d}**`) && !readme.includes(`**${d.replace(' Alterego', '')}`))
  return missing.length ? warn('README.md does not list every project', missing) : pass(`README.md lists all ${projects.length} projects`)
})

// 10. Every project has a product spec, and no spec is older than its project's code
check('Specs', () => {
  const specs = buildSpecs({ write: false })
  const missing = specs.filter((s) => s.missing).map((s) => `${s.dir}: no SPEC.html (copy tools/spec/template.html)`)
  const stale = specs.filter((s) => s.stale).map((s) => `${s.dir}/SPEC.html checked ${s.updated}, code changed ${s.code}: update its tracker and build log`)
  if (missing.length) return warn(`${missing.length} project(s) without a spec`, [...missing, ...stale])
  if (stale.length) return warn(`${stale.length} spec(s) older than their code`, [...stale, 'then npm run specs'])
  const parts = specs.filter((s) => s.parent).length
  return pass(`all ${specs.length - parts} projects${parts ? ` and ${parts} of their parts` : ''} have a spec checked since their last change`)
})

console.log(bold('Protos doctor') + dim('  (reads files only)'))
for (const c of checks) {
  console.log(`  ${mark[c.level]} ${bold(c.label)}: ${c.detail}`)
  for (const m of c.more || []) console.log(`      ${dim('·')} ${m}`)
}
const fails = checks.filter((c) => c.level === 'fail').length
const warns = checks.filter((c) => c.level === 'warn').length
console.log(`\n  ${checks.length - fails - warns} passed, ${warns} to look at, ${fails} failed`)
process.exit(fails ? 1 : 0)

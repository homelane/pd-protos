// Every check the release gate can run. Each says which seam of the customer journey it proves, and runs on throwaway
// copies: its own sandbox, Timeline and SpaceCraft library (tools/release/world.mjs), its own build folders, never the
// shared sandbox, SpaceCraft's libraries, the live deployed build or anyone's open tabs.
// A check resolves { ok, detail, items: [{ level: 'fail' | 'warn', key, text }], tail }:
//   items   problems one by one; a fail item whose key is in tools/release/known.json counts as known, not as new
//   tail    the last lines of a command that failed, to show
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { createHash } from 'node:crypto'
import { LOCAL, P, ROOT, run } from '../lib.mjs'
import { matrix, runDesigns, summarise } from './designs.mjs'

const tailOf = (out, n = 18) => out.trim().split('\n').filter((l) => l.trim()).slice(-n).map((l) => l.replace(/\x1b\[[0-9;]*m/g, '')).join('\n')
const noDigits = (s) => String(s).replace(/₹[\d,]+|\d+(\.\d+)?/g, '#')
// a node --test run's counts
const counted = (out) => { const t = out.match(/ℹ tests (\d+)[\s\S]*?ℹ pass (\d+)[\s\S]*?ℹ fail (\d+)/); return t ? `${t[2]} of ${t[1]} tests` : null }

/** A command's exit code as the check: its last lines when it fails. */
function command(cmd, dir, { env = {}, summary = counted, okCodes = [0] } = {}) {
  return async (ctx) => {
    const r = await run(cmd, { cwd: P(dir), env: { ...env, ...(typeof ctx.env === 'function' ? ctx.env() : {}) } })
    ctx.log(r.out)
    const ok = okCodes.includes(r.code)
    return { ok, detail: (ok ? summary(r.out) : null) || (ok ? 'passed' : `exit ${r.code}`), tail: ok ? '' : tailOf(r.out), items: [] }
  }
}
// the copy of prototype-3 a check designs on: the candidate catalogue's or the deployed build's, when the gate made one
const scriptsEnv = (ctx) => ({ ...(ctx.scripts ? { SC_ENGINE_SCRIPTS: ctx.scripts } : {}), ...(ctx.homebookCatalogue ? { RELEASE_HOMEBOOK_CATALOGUE: ctx.homebookCatalogue } : {}) })

// V2's catalogue files for a candidate V1 release (above): each of data/v2's catalogue files with V1's parts replaced
const FROM_V1 = ['rules', 'pricing_policy', 'boards', 'surfaces', 'appliances', 'fixtures', 'wiring', 'furnishings', 'internals', 'ceilings', 'kitchen_styles', 'wardrobe_styles', 'tv_styles', 'finish_library', 'props', 'media', 'calibration']
function mergeV2(v1File, outDir) {
  const live = P('SpaceCraft Alterego/prototype-3/data/v2'); if (!existsSync(live)) return 'no V2 catalogue here: the candidate is V1 alone'
  const load = (file) => { const box = { window: {} }; vm.runInNewContext(readFileSync(file, 'utf8'), box); return box.window.HL_CATALOGUE }
  const v1 = load(v1File); mkdirSync(outDir, { recursive: true }); const made = []
  for (const name of ['hl_catalogue.js', 'hl_catalogue.engine.js']) {
    const file = path.join(live, name); if (!existsSync(file)) continue
    const cat = load(file); for (const k of FROM_V1) if (k in v1) cat[k] = v1[k]
    writeFileSync(path.join(outDir, name), `/* SpaceCraft's V2 catalogue with a candidate V1 release's parts (the release gate's throwaway copy). */\nwindow.HL_CATALOGUE = ${JSON.stringify(cat)};\n`); made.push(name) }
  // its models, thumbnails and finishes as they are (linked, not copied: hundreds of MB)
  for (const d of readdirSync(live)) { const from = path.join(live, d), to = path.join(outDir, d); if (!existsSync(to) && statSync(from).isDirectory()) symlinkSync(from, to) }
  return `V2's catalogue with this release's V1 parts: ${made.join(', ')}`
}

export const CHECKS = {
  doctor: {
    name: 'Doctor: the files and settings the apps share',
    seam: 'every project: one ledger, ports, test IDs, cross-folder files, the catalogue in SpaceCraft, v4 on v3\'s engine',
    run: async (ctx) => {
      const r = await run('node tools/doctor.mjs', { cwd: ROOT }); ctx.log(r.out)
      const m = r.out.match(/(\d+) passed, (\d+) to look at, (\d+) failed/)
      const warns = r.out.split('\n').filter((l) => /^\s+! /.test(l.replace(/\x1b\[[0-9;]*m/g, ''))).map((l) => l.replace(/\x1b\[[0-9;]*m/g, '').trim().replace(/^! /, ''))
      return { ok: r.code === 0, detail: m ? `${m[1]} passed, ${m[2]} to look at, ${m[3]} failed` : `exit ${r.code}`, tail: r.code ? tailOf(r.out) : '', items: warns.map((w) => ({ level: 'warn', key: `doctor|${noDigits(w)}`, text: w })) }
    },
  },
  // ---- a candidate catalogue: what a release would send, before it is sent
  candidate: {
    name: 'Candidate catalogue: SKU Creator\'s export as a release would send it (dry run)',
    seam: 'SKU Creator → SpaceCraft and Homebook: the catalogue files written into a throwaway copy of SpaceCraft',
    run: async (ctx) => {
      const api = process.env.SKU_API || 'http://127.0.0.1:4100'
      const up = await fetch(`${api}/api/health`).then((r) => r.ok).catch(() => false)
      if (!up) return { ok: false, detail: `SKU Creator's API is not answering at ${api}: a catalogue release reads through it (start SKU Creator)`, items: [] }
      const p3 = path.join(ctx.tmp, 'candidate', 'prototype-3'), hb = path.join(ctx.tmp, 'candidate', 'hl-catalogue.js')
      mkdirSync(p3, { recursive: true })
      const copy = await run(`rsync -aL --exclude data/models --exclude data/thumbs --exclude data/finishes --exclude test-plans --exclude docs --exclude data/v2 --exclude data/hl_catalogue.js "${P('SpaceCraft Alterego/prototype-3')}/" "${p3}/"`, { cwd: ROOT })
      if (copy.code) return { ok: false, detail: 'could not copy SpaceCraft', tail: tailOf(copy.out), items: [] }
      const exp = await run(`node --import tsx src/scripts/export-spacecraft.ts ../catalogues/starter.json "${path.join(p3, 'data', 'hl_catalogue.js')}"`, { cwd: P('SKU Creator Alterego/server'), env: { EXPORT_DRY_RUN: '1', HOMEBOOK_CATALOGUE_OUT: hb, RELEASE_GATE: 'inside' } })
      ctx.log(exp.out)
      if (exp.code || !existsSync(path.join(p3, 'data', 'hl_catalogue.js'))) return { ok: false, detail: 'the dry-run export failed', tail: tailOf(exp.out), items: [] }
      // SpaceCraft runs SKU Creator V2's catalogue over V1's (since 16 Nov 2026: data/v2, the engine its lean file): the candidate
      // carries V2's files with the parts V2 takes from V1's release (its rules, price policy, styles, finishes...) taken from
      // this one, as V2's export would make them. Left out, a V1 release was designed on a V1-only SpaceCraft nobody runs
      // (23 Nov 2026: the engine's brief check and 13 designs failed on it alone). V1's SKUs inside V2's file stay as they are
      const v2 = mergeV2(path.join(p3, 'data', 'hl_catalogue.js'), path.join(p3, 'data', 'v2'))
      ctx.log(v2)
      ctx.scripts = p3
      if (existsSync(hb)) ctx.homebookCatalogue = hb
      const n = (exp.out.match(/dry run: (\d+) entries/) || [])[1], ruled = (exp.out.match(/Dry run: (the rules[^;]+); a release would be refused/) || [])[1]
      return { ok: true, detail: `${n ? `${n} entries ` : ''}written to a throwaway copy of SpaceCraft${existsSync(hb) ? ' and of Homebook\'s catalogue' : ''}; the checks below design, price and send on it`,
        items: ruled ? [{ level: 'warn', key: 'candidate|rules baseline', text: `${ruled}: SKU Creator refuses the release itself until npm run check:rules -w server -- --save` }] : [] }
    },
  },
  rules: {
    name: 'SKU Creator rules against their baseline',
    seam: 'SKU Creator\'s register: no new must-have finding, no module that stops building',
    run: async (ctx) => {
      const api = process.env.SKU_API || 'http://127.0.0.1:4100'
      if (!(await fetch(`${api}/api/health`).then((r) => r.ok).catch(() => false))) return { ok: false, detail: `SKU Creator's API is not answering at ${api}`, items: [] }
      return command('npm run check:rules -w server', 'SKU Creator Alterego', { summary: (o) => (o.match(/No change since the baseline\.|Nothing blocking\.|\d+ new blocking finding/) || [''])[0] || 'checked' })(ctx)
    },
  },
  sku: { name: 'SKU Creator\'s own tests', seam: 'SKU Creator: costing, rules, export pieces', run: command('npm test', 'SKU Creator Alterego') },
  coverage: {
    name: 'Every live SKU reaches SpaceCraft (sent, priced, drawable)',
    seam: 'SKU Creator → SpaceCraft: PD\'s rule that every live SKU is usable in SpaceCraft',
    run: async (ctx) => {
      const file = ctx.scripts ? path.join(ctx.scripts, 'data', 'hl_catalogue.js') : null
      const r = await run(`node tools/catalogue-coverage.mjs --fast --json${file ? ` --catalogue "${file}"` : ''}`, { cwd: ROOT }); ctx.log(r.out)
      let j = null; try { j = JSON.parse(r.out.slice(r.out.indexOf('{'))) } catch {}
      if (!j) return { ok: r.code === 0, detail: r.code ? `exit ${r.code}` : 'checked', tail: r.code ? tailOf(r.out) : '', items: [] }
      // each live SKU: sent to SpaceCraft, and usable there (priced, drawable); what is missing is its gaps
      const rows = j.rows || [], out = rows.filter((x) => !x.sent || !x.usable)
      return { ok: true, detail: `${rows.length} live SKUs: ${rows.filter((x) => x.sent).length} sent, ${rows.filter((x) => x.usable).length} usable in SpaceCraft`, items: out.slice(0, 40).map((x) => ({ level: 'warn', key: `coverage|${x.code}`, text: `${x.code} (${x.name}): ${x.sent ? '' : 'not sent; '}${(x.gaps || []).join(', ') || 'not usable'}` })) }
    },
  },
  // ---- SpaceCraft's design engine and its first designs
  engine: {
    name: 'SpaceCraft design engine: the canvas headless, every saved home opens, quotes, fits and cuts',
    seam: 'SpaceCraft v3 = v4 = v5 = AICore = the website\'s estimates: one engine',
    run: (ctx) => command('node --test test/engine.test.mjs test/boards.test.mjs test/sent-rules.test.mjs', 'SpaceCraft Alterego/engine', { env: scriptsEnv(ctx) })(ctx),
  },
  designs: {
    name: 'First designs: every sample brief on every template plan, and each journey\'s on its own',
    seam: 'SpaceCraft rules → the design a customer sees: sofa and TV, beds, lofts, the way in, the quote, Send\'s codes in Homebook\'s catalogue, 3D models',
    run: async (ctx) => {
      const jobs = matrix({ quick: ctx.quick, scripts: ctx.scripts })
      const results = await runDesigns(jobs, { env: scriptsEnv(ctx) })
      ctx.log(results.map((r) => JSON.stringify(r)).join('\n'))
      const { fails, warns } = summarise(results)
      // a problem is known by its design, rule and room, and how many of them there are: which chair stands in front of
      // a wardrobe changes as SpaceCraft's catalogue and rules do, the break does not. Homebook's unknown codes keep their
      // words (a new code is a new problem)
      const item = (level) => (x) => ({ level, key: `designs|${x.where}|${x.rule}|${x.room || ''}|${x.rule === 'homebook-catalogue' ? noDigits(x.what) : `#${x.n}`}`, text: `${x.where}${x.room ? `, ${x.room}` : ''}: ${x.rule}: ${x.what}` })
      const nth = (xs) => { const seen = {}; return xs.map((x) => { const g = `${x.where}|${x.rule}|${x.room || ''}`; seen[g] = (seen[g] || 0) + 1; return { ...x, n: seen[g] } }) }
      const ok = results.filter((r) => r.ok)
      return { ok: true, detail: `${results.length} designs (${ok.length} made), ${[...new Set(results.map((r) => r.brief))].length} briefs on ${[...new Set(results.map((r) => r.plan || r.journey))].length} plans`, items: [...nth(fails).map(item('fail')), ...nth(warns).map(item('warn'))], results }
    },
  },
  reference: {
    name: 'SpaceCraft reference designs unchanged, or reviewed and saved',
    seam: 'SpaceCraft rules and catalogue → the eight reference designs (engine/reference.mjs, PD 20 Oct 2026)',
    run: async (ctx) => {
      const r = await run('node "SpaceCraft Alterego/engine/reference.mjs"', { cwd: ROOT, env: scriptsEnv(ctx) }); ctx.log(r.out)
      if (r.code === 0) return { ok: true, detail: (r.out.match(/All \d+ designs as at the reference\./) || ['as at the reference'])[0], items: [] }
      if (r.code !== 1) return { ok: false, detail: `the reference designs did not run (exit ${r.code})`, tail: tailOf(r.out), items: [] }
      const head = (r.out.match(/Against the reference of [^\n]+/) || [''])[0], changed = (r.out.match(/(\d+) of (\d+) designs changed/) || [])[0]
      return { ok: false, detail: `${changed || 'designs changed'} (${head.replace('Against the reference of ', 'reference ')}). Review them, then node "SpaceCraft Alterego/engine/reference.mjs" --save`, tail: tailOf(r.out.split(/\nAgainst the reference/)[1] || r.out, 30), items: [] }
    },
  },
  cases: {
    name: 'SpaceCraft\'s design cases still hold',
    seam: 'SpaceCraft rules and canvas → what PD saw go wrong on a design, each kept as a case so it cannot come back (engine/cases.mjs, design-cases.json, prototype-3/docs/22_design_cases.md, PD 26 Oct 2026)',
    run: async (ctx) => {
      const r = await run('node "SpaceCraft Alterego/engine/cases.mjs"', { cwd: ROOT, env: scriptsEnv(ctx) }); ctx.log(r.out)
      if (r.code !== 0 && r.code !== 1) return { ok: false, detail: `the design cases did not run (exit ${r.code})`, tail: tailOf(r.out), items: [] }
      // a case is known by its case, customer and expectation, not by what was found (that changes with the design)
      const items = r.out.split('\n').filter((l) => /^  FAILS  /.test(l)).map((l) => l.replace(/^  FAILS  /, '')).map((l) => ({ level: 'fail', key: `cases|${l.split('; found ')[0]}`, text: l }))
      const n = (r.out.match(/All (\d+) expectations hold\./) || r.out.match(/of (\d+) expectations no longer hold/) || [])[1] || '?'
      return { ok: true, detail: items.length ? `${items.length} of ${n} expectations no longer hold` : `all ${n} expectations hold`, items }
    },
  },
  ahead: {
    name: 'SpaceCraft\'s designs made ahead still what its scripts make',
    seam: 'SpaceCraft rules and catalogue → the first design a fresh home opens with (engine/ahead.mjs, data/ahead/, js/ahead.js)',
    run: async (ctx) => {
      const r = await run('node "SpaceCraft Alterego/engine/ahead.mjs" --check', { cwd: ROOT, env: scriptsEnv(ctx) }); ctx.log(r.out)
      if (r.code !== 0 && r.code !== 1) return { ok: false, detail: `the designs made ahead did not run (exit ${r.code})`, tail: tailOf(r.out), items: [] }
      const [made, after = ''] = r.out.split(/\n\d+ designs? made ahead no longer hold[^\n]*/)
      const n = (made.match(/ \S+ \d+u ₹/g) || []).length, plans = made.split('\n').filter((l) => / \d+u ₹/.test(l)).length
      // a design kept for these scripts, rules, plan and brief that they no longer make is laid as it was: a fail. One made by
      // other scripts or rules, one with a unit no longer live or open, or one not made, is designed then and there (slower,
      // still right): a warning. One made on an earlier catalogue release keeps that release's prices (PD, 22 Oct 2026: "The
      // customer should get the older price"), so ahead.mjs compares prices on the release it was made on only
      const items = [
        ...made.split('\n').filter((l) => /^  \S+ \/ \S+: /.test(l)).map((l) => l.trim()).map((l) => ({ level: 'fail', key: `ahead|${l.split(':')[0]}|failed`, text: `${l}: could not be designed ahead` })),
        ...after.split('\n').filter((l) => /^  \S/.test(l)).map((l) => l.trim()).map((l) => / kept, .* now$/.test(l)
          ? { level: 'fail', key: `ahead|${l.split(':')[0]}|changed`, text: `${l}: the canvas lays the design kept, not what it makes now; remake them: node "SpaceCraft Alterego/engine/ahead.mjs"` }
          : { level: 'warn', key: `ahead|${l.split(':')[0]}|${noDigits(l.split(': ').slice(1).join(': '))}`, text: `${l}: designed when opened instead; remake them: node "SpaceCraft Alterego/engine/ahead.mjs"` }),
      ]
      const older = (r.out.match(/Made on catalogue release (.+?), laid at those prices on release (\S+);/) || []).slice(1)
      const at = older.length ? ` (made on release ${older[0]}, at its prices on ${older[1]})` : ''
      return { ok: true, detail: r.code === 0 ? `${n} designs on ${plans} plans hold${at}` : `${n} designs on ${plans} plans${at}: ${items.length} no longer hold`, items }
    },
  },
  v5: { name: 'SpaceCraft v5: the plan lab and the public flow modules v4 for visitors runs', seam: 'builders\' sheets → corrected plans; v5\'s server/public modules → v4 for visitors', run: command('node --test test/lab.test.mjs', 'SpaceCraft Alterego/prototype-5') },
  v4ext: { name: 'SpaceCraft v4 for visitors: societies, the home designed, talking (no key, no network)', seam: 'v5\'s public flow and plan lab, the societies → v4 for visitors (one ballpark, no codes, no builder\'s sheet)', run: command('node --test test/external.test.mjs', 'SpaceCraft Alterego/prototype-4/external') },
  'v4ext-3d': { name: 'SpaceCraft v4 for visitors in 3D: a home drawn by v3 in Chrome, and what a browser gets of it', seam: 'v3\'s canvas, 3D and catalogue → the visitor\'s 3D scene (no name, code, price, model file or canvas room name)', run: command('node --test test/scene.test.mjs', 'SpaceCraft Alterego/prototype-4/external') },
  // every public home a visitor can open, each room judged by what the builder's sheet calls it (PD, 7 Nov 2026: "This is
  // the customer-facing version, so it cannot have any space for error ... spaces that we're leaving blank, like the sofa")
  v4rooms: {
    name: 'SpaceCraft v4 for visitors: every public home\'s rooms furnished',
    seam: 'v3\'s design engine and catalogue → each society home a visitor opens: a living room\'s sofa, a dining room\'s table, a bedroom\'s bed, a kitchen\'s units, in the rooms the builder named (prototype-4/external/scripts/rooms.mjs)',
    run: async (ctx) => {
      const r = await run('node scripts/rooms.mjs', { cwd: P('SpaceCraft Alterego/prototype-4/external'), env: scriptsEnv(ctx) }); ctx.log(r.out)
      if (r.code !== 0 && r.code !== 1) return { ok: false, detail: `the room check did not run (exit ${r.code})`, tail: tailOf(r.out), items: [] }
      // a problem is known by its home, room and what is missing, the home's id whole (its digits tell Eden Park's A1 from A5)
      const items = r.out.split('\n').filter((l) => /^  (FAILS|WARNS)  /.test(l)).map((l) => { const text = l.slice(9); return { level: l.startsWith('  FAILS') ? 'fail' : 'warn', key: `v4rooms|${text}`, text } })
      return { ok: true, detail: (r.out.match(/\d+ of \d+ public homes designed[^\n]*/) || ['designed'])[0].replace(/\.$/, ''), items }
    },
  },
  v4: { name: 'SpaceCraft v4\'s first standalone agent (:5211, superseded by agent mode on :5210)', seam: 'SpaceCraft\'s catalogue → v4\'s old agent tools', run: command('node --test test/v4.test.mjs', 'SpaceCraft Alterego/prototype-4/agent') },
  showcase: { name: 'AI showcase: no outside calls, the copilot\'s home designed by the engine', seam: 'SpaceCraft\'s catalogue and design engine → the AI showcase', run: command('npm test', 'AI Showcase Alterego') },
  // ---- Homebook, the customer app, Timeline
  homebook: { name: 'Homebook model assertions (the console\'s and the customer app\'s derivation)', seam: 'Homebook\'s model on its one catalogue, with Timeline\'s planner', run: command('npm test', 'OMS Alterego/oms-console', { summary: (o) => (o.match(/\d+ of \d+ assertions pass[^\n]*/) || [''])[0] }) },
  ledger: { name: 'Homebook ledger service', seam: 'the ledger every app writes to', run: command('npm test', 'OMS Alterego/oms-console/server') },
  timeline: { name: 'Timeline', seam: 'Timeline\'s planner (also bundled into the customer app)', run: command('npm test', 'Timeline Alterego', { env: { ROSTER_LEDGER: 'off' } }) },
  aicore: { name: 'AICore (schema, pipeline, briefs)', seam: 'AICore\'s reading of every app', run: command('npm test', 'AICore') },
  website: { name: 'AEO website: build, checks, journeys', seam: 'the website on its facts, and its lead hand-off code', run: command('npm run verify', 'AEO Web Alterego/web', { summary: (o) => (o.match(/\*\*\d+ errors?, \d+ warnings?\.\*\*/) || [''])[0].replace(/\*/g, '') }) },
  pages: {
    name: 'Homebook\'s sandbox pages build (console, InsitePro, vendor app, customer app)',
    seam: 'Homebook\'s model, Timeline\'s planner and the catalogue → the pages; served by the throwaway sandbox below',
    run: async (ctx) => {
      const dir = path.join(ctx.tmp, 'pages')
      const r = await run('bash scripts/make-sandbox.sh', { cwd: P('OMS Alterego/oms-console'), env: { PREVIEW_DIR: dir } }); ctx.log(r.out)
      if (r.code) return { ok: false, detail: 'a sandbox page did not build', tail: tailOf(r.out), items: [] }
      ctx.pagesDir = dir
      return { ok: true, detail: `${readdirSync(dir).filter((f) => f.endsWith('.html')).length} pages built fresh into a throwaway folder`, items: [] }
    },
  },
  handoff: {
    name: 'Hand-off: SpaceCraft\'s Send → Homebook → the customer app → Timeline, for every test journey',
    seam: 'SpaceCraft → Homebook (design, quote, quote used, BOM) → the customer app\'s view → Timeline\'s plan and its publish',
    world: true,
    run: async (ctx) => {
      const sb = await ctx.world.startSandbox(), tl = await ctx.world.startTimeline()
      const r = await run('node tools/release/handoff.mjs', { cwd: ROOT, env: { RELEASE_SANDBOX: sb, RELEASE_TIMELINE: tl, RELEASE_LIBRARY: ctx.world.makeLibrary(), ...scriptsEnv(ctx) } }); ctx.log(r.out)
      const steps = r.out.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l))
      if (!steps.length) return { ok: false, detail: `it did not run (exit ${r.code})`, tail: tailOf(r.out), items: [] }
      const bad = steps.filter((s) => !s.ok)
      ctx.handedOff = steps.filter((s) => s.home)   // { home, version, payable }: what AICore should then hold
      return { ok: true, detail: `${steps.length - bad.length} of ${steps.length} steps through Homebook, the customer app and Timeline`, items: bad.map((s) => ({ level: 'fail', key: `handoff|${s.step}|${noDigits(s.detail)}`, text: `${s.step}: ${s.detail}` })), steps }
    },
  },
  'design-sync': {
    name: 'Design sync: journey 02\'s options → Homebook → the customer app',
    seam: 'SpaceCraft\'s saved home (tmp-open-kitchen) → design and quote versions with SpaceCraft\'s presentation, quotation and summary → the customer app',
    world: true,
    run: async (ctx) => {
      const sb = await ctx.world.startSandbox()
      const src = P('SpaceCraft Alterego/spacecraft-homes/tmp-open-kitchen.json')
      if (!existsSync(src)) return { ok: true, detail: 'no tmp-open-kitchen home on this Mac: nothing to sync', items: [{ level: 'warn', key: 'design-sync|no home', text: 'SpaceCraft has no tmp-open-kitchen home here' }] }
      // a copy, unlocked, so every option goes (a locked quotation goes by SpaceCraft's Send, which the hand-off check covers)
      const rec = JSON.parse(readFileSync(src, 'utf8')); delete rec.locks
      const copy = path.join(ctx.tmp, 'design-sync', 'tmp-open-kitchen.json'); mkdirSync(path.dirname(copy), { recursive: true }); writeFileSync(copy, JSON.stringify(rec))
      // only what design sync sends counts: the versions after the newest one Homebook has now (the hand-off may have sent one)
      const before = await fetch(`${sb}/api/orders/Ben-T-3020000002/events`).then((x) => x.json()).then((j) => Math.max(0, ...(j.events || []).filter((e) => e.type === 'design.version').map((e) => e.data.version))).catch(() => 0)
      const r = await run(`node tools/design-sync.mjs --once --resend --from "${copy}"`, { cwd: ROOT, env: { DESIGN_SYNC_LEDGER: sb, DESIGN_SYNC_STATE: path.join(ctx.tmp, 'design-sync', 'state'), ...scriptsEnv(ctx) } }); ctx.log(r.out)
      const sent = (r.out.match(/✓[^\n]*/g) || []).length
      const evs = await fetch(`${sb}/api/orders/Ben-T-3020000002/events`).then((x) => x.json()).then((j) => j.events || []).catch(() => [])
      const mine = evs.filter((e) => e.type === 'design.version' && e.data.version > before && /in SpaceCraft$/.test(String(e.data.note || '')))
      const versions = new Set(mine.map((e) => e.data.version))
      const papers = await fetch(`${sb}/api/events/live?since=0`).then((x) => x.json()).then((j) => (j.events || []).filter((e) => e.order_id === 'Ben-T-3020000002' && e.type === 'file.stored' && versions.has(e.data.about && e.data.about.version)).map((e) => e.data.kind)).catch(() => [])
      const quotes = evs.filter((e) => e.type === 'quote.version' && versions.has(e.data.version))
      const items = []
      if (r.code) items.push({ level: 'fail', key: 'design-sync|exit', text: `design-sync stopped: ${tailOf(r.out, 3)}` })
      if ((rec.options || []).length && !mine.length) items.push({ level: 'fail', key: 'design-sync|nothing', text: `${(rec.options || []).length} option(s) in the home, no design version reached Homebook` })
      const noOverview = quotes.filter((e) => !e.data.overview).map((e) => e.data.version)
      if (noOverview.length) items.push({ level: 'fail', key: 'design-sync|overview', text: `quote v${noOverview.join(', v')} went without SpaceCraft's summary (overview), which the customer app leads with` })
      for (const k of ['presentation', 'quote']) if (mine.length && papers.filter((x) => x === k).length < mine.length) items.push({ level: 'fail', key: `design-sync|${k}`, text: `${mine.length} version(s) sent, ${papers.filter((x) => x === k).length} with SpaceCraft's ${k === 'quote' ? 'quotation' : k}` })
      return { ok: true, detail: `${mine.length} option version(s) to Homebook (${sent} sent), each with its presentation, quotation and summary`, items }
    },
  },
  'aicore-ingest': {
    name: 'AICore reads what was handed off',
    seam: 'Homebook (the hand-off\'s designs and quotes) and SpaceCraft\'s library → AICore\'s one store, priced by the engine',
    world: true,
    after: ['handoff'],
    run: async (ctx) => {
      const sb = await ctx.world.startSandbox(), lib = ctx.world.makeLibrary(), data = path.join(ctx.tmp, 'aicore')
      const empty = path.join(ctx.tmp, 'aicore-empty'); mkdirSync(empty, { recursive: true })
      const env = { AICORE_DATA: data, HOMEBOOK_URL: sb, AICORE_SC3_LIBRARY: lib, AICORE_SC4_LIBRARY: empty, WEBSITE_DATA: empty, TIMELINE_DATA: empty, SKU_CREATOR_URL: 'http://127.0.0.1:9', ...(ctx.scripts ? { AICORE_CATALOGUE: path.join(ctx.scripts, 'data', 'hl_catalogue.js'), SC_ENGINE_SCRIPTS: ctx.scripts } : {}) }
      const r = await run('node src/cli.mjs rebuild', { cwd: P('AICore'), env }); ctx.log(r.out)
      if (r.code) return { ok: false, detail: 'AICore\'s rebuild failed', tail: tailOf(r.out), items: [] }
      // what AICore holds of each home the hand-off sent: Homebook's quote at SpaceCraft's price, and the design engine's
      // price of that design version (AICore opens Homebook's design in the engine: the same price, or a warning)
      const sent = ctx.handedOff || []
      const q = await run(`node tools/release/aicore-read.mjs ${sent.flatMap((x) => [x.home, x.key]).join(' ')}`, { cwd: ROOT, env: { AICORE_DATA: data } }); ctx.log(q.out)
      let got = null; try { got = JSON.parse(q.out.trim().split('\n').pop()) } catch {}
      if (!got) return { ok: false, detail: 'AICore\'s store could not be read', tail: tailOf(q.out), items: [] }
      const items = []
      for (const x of sent) {
        const qq = got.quotes.find((y) => y.code === x.home && y.version_no === x.version)
        if (!qq) items.push({ level: 'fail', key: `aicore-ingest|${x.home}|no quote`, text: `${x.home}: AICore has no quote v${x.version} from Homebook` })
        else if (Math.round(Number(qq.payable_inr)) !== Math.round(x.payable)) items.push({ level: 'fail', key: `aicore-ingest|${x.home}|quote price`, text: `${x.home}: AICore holds quote v${x.version} at ₹${Number(qq.payable_inr).toLocaleString('en-IN')}, SpaceCraft sent ₹${Math.round(x.payable).toLocaleString('en-IN')}` })
        // the same design saved as a SpaceCraft home: AICore opens it in the engine and must price it as SpaceCraft did
        const pr = got.priced.find((y) => y.home_key === x.key)
        if (!pr) items.push({ level: 'fail', key: `aicore-ingest|${x.key}|not priced`, text: `${x.key} (${x.home}'s design as a SpaceCraft home): AICore has no engine price for it` })
        else if (Math.abs(Number(pr.payable_inr) - x.payable) > 1) items.push({ level: 'fail', key: `aicore-ingest|${x.key}|engine price`, text: `${x.home}'s design: AICore's engine prices it at ₹${Number(pr.payable_inr).toLocaleString('en-IN')}, SpaceCraft at ₹${Math.round(x.payable).toLocaleString('en-IN')}` })
      }
      const errs = got.issues.filter((i) => i.level === 'error' && !/sku.?creator/i.test(i.source))
      for (const e of errs.slice(0, 5)) items.push({ level: 'warn', key: `aicore-ingest|issue|${e.source}|${noDigits(e.message).slice(0, 100)}`, text: `AICore's rebuild: ${e.source}: ${e.message}` })
      return { ok: true, detail: `rebuilt from the throwaway sandbox and library: ${sent.length} handed-off homes, their quotes and the engine's price of their designs checked against SpaceCraft's`, items }
    },
  },
  story: { name: 'The story: website → Homebook → SpaceCraft\'s Homebook code → Timeline → journeys, on throwaway copies', seam: 'website lead → Homebook home → estimate and visit → design, quote, BOM → Timeline → booking → publish → one clock → journey save, reset and undo', run: command('node tools/test-story.mjs', '.', { summary: (o) => (o.match(/\d+ passed[^\n]*/) || [''])[0].replace(/\x1b\[[0-9;]*m/g, '') }) },
  // ---- the deployed build
  'deploy-build': {
    name: 'SpaceCraft\'s deployed build, made into a throwaway folder and tested',
    seam: 'prototype-3 → the deployed SpaceCraft: no cost or margin in the page, every saved home and first design priced to the rupee, the server (sign-in, libraries, the edit guard, Send for production)',
    run: async (ctx) => {
      const dist = path.join(ctx.tmp, 'deploy-dist')
      // false: no fresh build, so the deployed browser run below says it had none rather than open deploy/dist
      ctx.deployDist = false
      const b = await run('node build.mjs', { cwd: P('SpaceCraft Alterego/deploy'), env: { DEPLOY_DIST: dist } }); ctx.log(b.out)
      if (b.code) return { ok: false, detail: 'the build failed', tail: tailOf(b.out), items: [] }
      const t = await run('node --test test/*.test.mjs', { cwd: P('SpaceCraft Alterego/deploy'), env: { DEPLOY_DIST: dist } }); ctx.log(t.out)
      if (t.code) return { ok: false, detail: `the build's tests failed (${counted(t.out) || `exit ${t.code}`})`, tail: tailOf(t.out), items: [] }
      ctx.deployDist = dist
      return { ok: true, detail: `built (${tailOf(b.out, 1).slice(0, 90)}); ${counted(t.out) || 'tests pass'}`, items: [] }
    },
  },
  live: {
    name: 'The live copy-to-be: SpaceCraft\'s deploy dist/ as it will go out',
    seam: 'deploy/dist → ~/.protos/spacecraft/live (mac:start, mac:install, mac:restart): its tests and its first designs on its own scripts (older than prototype-3 is a warning)',
    run: async (ctx) => {
      const D = P('SpaceCraft Alterego/deploy/dist'), app = path.join(D, 'app'), p3 = P('SpaceCraft Alterego/prototype-3')
      if (!existsSync(path.join(app, 'editor.html'))) return { ok: false, detail: 'no build in deploy/dist: npm run build there first', items: [] }
      // built from prototype-3 as it stands: every script and data file the same (the catalogue and pages are transformed by the build)
      const sum = (f) => createHash('sha1').update(readFileSync(f)).digest('hex')
      const stale = []
      for (const sub of ['js', 'data']) for (const f of readdirSync(path.join(p3, sub), { recursive: true })) {
        const rel = path.join(sub, String(f)), a = path.join(p3, rel), b = path.join(app, rel)
        if (/^data\/(hl_catalogue\.js|catalogue_impact\.json)$/.test(rel) || /\.(md|DS_Store)$/.test(rel) || !statSync(a).isFile()) continue
        if (!existsSync(b) || sum(a) !== sum(b)) stale.push(rel)
      }
      // older than prototype-3 is not wrong in itself (a good build kept on purpose): what goes live is dist, tested below
      const items = stale.length ? [{ level: 'warn', key: 'live|stale', text: `dist is older than prototype-3: ${stale.length} file(s) differ (${stale.slice(0, 4).join(', ')}${stale.length > 4 ? ' ...' : ''}): npm run build in SpaceCraft Alterego/deploy takes them live` }] : []
      const t = await run('node --test test/*.test.mjs', { cwd: P('SpaceCraft Alterego/deploy') }); ctx.log(t.out)
      if (t.code) return { ok: false, detail: `its tests failed (${counted(t.out) || `exit ${t.code}`})`, tail: tailOf(t.out), items }
      ctx.scripts = app   // the design check below designs on the build itself
      let built = {}; try { built = JSON.parse(readFileSync(path.join(D, 'BUILD.json'), 'utf8')) } catch {}
      return { ok: true, detail: `built ${String(built.builtAt || '').slice(0, 16).replace('T', ' ')} from ${built.commit || 'this folder'}, catalogue release ${built.catalogue}${stale.length ? '' : ', the same as prototype-3'}; ${counted(t.out) || 'tests pass'}`, items }
    },
  },
}
// local-only checks (tools/local.json)
for (const [k, x] of Object.entries(LOCAL.checks || {})) CHECKS[k] = { name: x.name, seam: x.seam, run: command(x.cmd, x.dir) }

// ---- the browser runs (tools/release/browser.mjs): only the screens prove these seams
CHECKS.browser = {
  name: 'In the browser: a home designed in SpaceCraft v3, its 3D, locked and sent; the customer app shows it',
  seam: 'SpaceCraft v3\'s screens (reveal, 3D, lock, Send with its plan and 3D views) → Homebook → the customer app\'s screens',
  run: async (ctx) => (await import('./browser.mjs')).browserCheck(ctx),
}
CHECKS['browser-deploy'] = {
  name: 'In the browser, the deployed build: a new home designed, locked and sent for production',
  seam: 'the deployed SpaceCraft colleagues use (window.SC_DEPLOY): a new customer ID, a library plan, reveal, lock, Send for production → the Production queue with its BOM, cut list, order list and plan',
  run: async (ctx) => (await import('./browser.mjs')).browserDeployCheck(ctx),
}


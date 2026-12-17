#!/usr/bin/env node
// Daily publish of PD's committed work to his public fork, one PR per product (PD, 16 Dec 2026: "merge at 10:30 pm
// every day ... separate PRs for separate products"). Runs from launchd at 22:30 (tools/publish/README.md).
//
// Per product it takes only what was committed since its last publish, and for each file:
//   - deleted locally: deleted in the public copy;
//   - already public: the local change merged onto the public copy (git merge-file), so redactions made there before
//     are kept; a clash is held back;
//   - left out of the public copy before (a file, or a whole folder): stays out;
//   - new: never-publish paths stay out, binaries and pricing-named files are held for a person to look at;
// then every file going up is scanned (keys, customer IDs, work emails, phone numbers, ₹ figures, usage counts,
// margins and markups, the local-only prototype's name); a hit holds that file back. Held files are retried every
// run until published or cleared (`--clear <product>`); the report says what and why.
//
//   node tools/publish/publish.mjs            publish (push, PR, merge)
//   node tools/publish/publish.mjs --dry      say what would go up, push nothing
//   node tools/publish/publish.mjs --only SpaceCraft
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir, tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CFG = JSON.parse(readFileSync(join(ROOT, 'tools/publish/products.json'), 'utf8'))
const HOME = join(homedir(), '.protos/publish'), STATE_F = join(HOME, 'state.json'), REPO = join(HOME, 'repo')
const args = process.argv.slice(2), DRY = args.includes('--dry')
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1] : null
const CLEAR = args.includes('--clear') ? args[args.indexOf('--clear') + 1] : null
mkdirSync(join(HOME, 'reports'), { recursive: true })

const sh = (cmd, a, o = {}) => execFileSync(cmd, a, { encoding: 'utf8', maxBuffer: 1 << 28, ...o })
const git = (a, cwd = ROOT) => sh('git', a, { cwd })
const gitBuf = (a, cwd = ROOT) => execFileSync('git', a, { cwd, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] })
const show = (rev, p) => { try { return gitBuf(['show', `${rev}:${p}`]) } catch { return null } }
const today = new Date().toLocaleDateString('en-CA'), HEAD = git(['rev-parse', '--short', 'HEAD']).trim()

const state = existsSync(STATE_F) ? JSON.parse(readFileSync(STATE_F, 'utf8')) : { base: {}, held: {} }
const saveState = () => { if (!DRY) writeFileSync(STATE_F, JSON.stringify(state, null, 1)) }
if (CLEAR) { delete state.held[CLEAR]; saveState(); console.log(`held files of ${CLEAR} cleared`); process.exit(0) }

// the local-only prototypes' names, from the local-only list (tools/local.json, never in git), so this file never
// spells them out itself; their folders, and any file that names them, never go up (CLAUDE.local.md)
const PRIVATE = (() => { try { return (JSON.parse(readFileSync(join(ROOT, 'tools/local.json'), 'utf8')).privateDirs || [])
  .map(d => d.replace(/ Alterego$/, '')).filter(Boolean) } catch { return [] } })()
const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const PRIVATE_RE = PRIVATE.length ? new RegExp(PRIVATE.map(esc).join('|'), 'gi') : null
// paths that never go up, whatever the product (CLAUDE.md: keys, runtime stores, customer homes, the local-only prototype)
const NEVER = /(^|\/)(\.env|\.data|node_modules|access\.txt|deploy\.env|service-token|spacecraft-claude-key\.js|spacecraft-homes|spacecraft-drawings|spacecraft-plans|dist|\.work|renders)(\/|$)|(^|\/)CLAUDE(\.local)?\.md$|tools\/local\.json$|\.(zip|xlsx?|pem|key)$/i
const BINARY = /\.(glb|gltf|bin|png|jpe?g|webp|gif|pdf|dxf|stp|step|igs|iges|brep|mp4|mov|wav|mp3|ttf|woff2?)$/i
const PRICEY = /(pric|cost|margin|markup|quote|rate[-_]?card|nucleus|snowflake|sap[-_])/i

function scan(text) {
  const hits = []
  const add = (k, re, keep = () => true) => { for (const m of text.matchAll(re)) if (keep(m)) hits.push(`${k}: ${m[0].trim().slice(0, 60)}`) }
  add('key', /sk-ant-[A-Za-z0-9_-]{12,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/g)
  add('customer ID', /Ben-P-\d{6,}/g)
  add('work email', /[\w.+-]+@(homelane|designcafe)\.com/gi, m => !/^(care|design|support|hello|info)@/i.test(m[0]))
  add('phone', /(?<![\d.\w])(?:\+91[\s-]?)?[6-9]\d{9}(?![\d.])/g)
  add('₹ figure', /₹\s?\d[\d,]*(?:\.\d+)?\s?(?:L|lakh|k|Cr)?/g, m => {
    const v = m[0].replace(/\s/g, ''); if (v === '₹50,000' || v === '₹50,000,') return false
    return !/budget|ballpark/i.test(text.slice(Math.max(0, m.index - 60), m.index + 40)) })
  add('usage count', /\b\d{1,3}(?:,\d{3})+\s+(?:homes|pieces|quotes|orders)\b|\b\d{2,}\s+(?:homes|pieces|quotes)\s+(?:last year|chose|bought|ordered)/gi)
  add('margin/markup', /\b(?:gross margin|markup|cost to mrp|margin floor)\b[^\n]{0,30}?\d+(?:\.\d+)?\s?(?:%|x\b)|\bx\s?\d\.\d{2}\b/gi)
  if (PRIVATE_RE) add('local-only prototype', new RegExp(PRIVATE_RE.source, 'gi'))
  return hits
}
// a doc or spec page whose local change clashes with its public redactions: the local page with ₹ figures and usage
// counts taken out as before (budgets and the min(₹50,000, 5%) rule kept), then scanned like any other
const DOC = /\.(html|md)$/i
function autoRedact(t) {
  return t.replace(/₹\s?\d[\d,]*(?:\.\d+)?\s?(?:L|lakh|k|Cr)?/g, (m, i) => {
    const v = m.replace(/\s/g, ''); if (v === '₹50,000' || /budget|ballpark/i.test(t.slice(Math.max(0, i - 60), i + 40))) return m
    return '₹…' })
    .replace(/\b\d{1,3}(?:,\d{3})+\s+(homes|pieces|quotes|orders)\b/gi, 'many $1')
    .replace(/\b\d{2,}\s+(homes|pieces|quotes)\s+(last year|chose|bought|ordered)/gi, 'many $1 $2')
}
const newHits = (cand, pub) => { const old = new Set(pub ? scan(pub) : []); return scan(cand).filter(h => !old.has(h)) }

function ensureRepo() {
  if (!existsSync(join(REPO, '.git'))) sh('gh', ['repo', 'clone', CFG.repo, REPO])
  git(['fetch', '-q', 'origin'], REPO); git(['checkout', '-q', '-f', 'main'], REPO); git(['reset', '-q', '--hard', 'origin/main'], REPO); git(['clean', '-qfd'], REPO)
}

function changedFiles(prod, base) {
  const scope = prod.local ? [prod.local] : prod.paths
  const out = git(['diff', '--name-status', '--no-renames', `${base}..HEAD`, '--', ...scope]).trim()
  return out ? out.split('\n').map(l => { const [st, p] = l.split('\t'); return { st: st[0], path: p, base } }) : []
}
const pubPath = (prod, p) => join(prod.public, prod.local ? p.slice(prod.local.length + 1) : p)

function merge3(oldB, newB, pubB) {   // the local change, merged onto the public copy (its redactions kept)
  const d = join(tmpdir(), `pub-merge-${process.pid}`); mkdirSync(d, { recursive: true })
  writeFileSync(join(d, 'new'), newB); writeFileSync(join(d, 'old'), oldB); writeFileSync(join(d, 'pub'), pubB)
  try { return { ok: true, out: gitBuf(['merge-file', '-p', join(d, 'new'), join(d, 'old'), join(d, 'pub')], d) } }
  catch (e) { return { ok: false } } finally { rmSync(d, { recursive: true, force: true }) }
}

function plan(prod) {
  const base = state.base[prod.title] || CFG.start[prod.title] || CFG.start.default
  const held = state.held[prod.title] || {}
  const files = changedFiles(prod, base)
  // a held file is judged from where it was held (a new file held stays new, never 'left out before')
  for (const [p, b] of Object.entries(held)) { const f = files.find(x => x.path === p); if (f) f.base = b; else files.push({ st: show('HEAD', p) ? 'M' : 'D', path: p, base: b }) }
  const put = [], del = [], hold = {}, out = []
  for (const f of files) {
    const pp = pubPath(prod, f.path), inPub = existsSync(join(REPO, pp))
    if (NEVER.test(f.path) || (PRIVATE_RE && new RegExp(PRIVATE_RE.source, 'i').test(f.path))) { out.push(f.path); continue }
    if (f.st === 'D') { if (inPub) del.push(pp); continue }
    const nb = show('HEAD', f.path); if (!nb) continue
    const ob = show(f.base, f.path)
    if (ob && !inPub) {                                     // left out of the public copy before: stays out
      out.push(f.path); continue }
    if (!ob) {                                              // new since the last publish
      const dir = dirname(f.path)
      const hadDir = git(['ls-tree', '-r', '--name-only', f.base, '--', dir + '/']).trim()
      if (hadDir && !existsSync(join(REPO, dirname(pp)))) { out.push(f.path); continue }   // a folder left out
      if (BINARY.test(f.path)) { hold[f.path] = [f.base, 'new binary (3D model, picture or drawing): a person checks it may be republished']; continue }
      if (PRICEY.test(f.path.split('/').pop())) { hold[f.path] = [f.base, 'new file named for pricing or source data']; continue }
    }
    let cand = nb, pubB = inPub ? readFileSync(join(REPO, pp)) : null
    if (inPub && ob && !ob.equals(pubB)) {                  // the public copy was redacted: keep its redactions
      const m = merge3(ob, nb, pubB)
      if (m.ok) cand = m.out
      else if (DOC.test(f.path)) cand = Buffer.from(autoRedact(nb.toString('utf8')))
      else { hold[f.path] = [f.base, 'clashes with the redactions in the public copy']; continue } }
    if (!BINARY.test(f.path)) {
      let hits = newHits(cand.toString('utf8'), pubB && pubB.toString('utf8'))
      if (hits.length && DOC.test(f.path) && hits.every(h => /^(₹ figure|usage count):/.test(h))) {   // a doc page: figures out, as by hand
        cand = Buffer.from(autoRedact(cand.toString('utf8'))); hits = newHits(cand.toString('utf8'), pubB && pubB.toString('utf8')) }
      if (hits.length) { hold[f.path] = [f.base, 'scan: ' + [...new Set(hits)].slice(0, 4).join('; ')]; continue }
    }
    put.push({ pp, buf: cand, path: f.path })
  }
  return { base, put, del, hold, out }
}

const report = [`# Publish to ${CFG.repo}, ${today} (local ${HEAD})${DRY ? ' — dry run' : ''}`, '']
let uncommitted = ''
try { uncommitted = git(['status', '--porcelain', '--', ...CFG.products.map(p => p.local).filter(Boolean)]).trim() } catch {}
ensureRepo()
let merged = 0, opened = 0
for (const prod of CFG.products) {
  if (ONLY && prod.title !== ONLY) continue
  const { put, del, hold, out } = plan(prod)
  const heldNow = Object.keys(hold).length
  if (!put.length && !del.length && !heldNow) continue
  report.push(`## ${prod.title}`, `- ${put.length} file(s) up, ${del.length} deleted, ${heldNow} held back, ${out.length} left out as before`)
  for (const [p, [, why]] of Object.entries(hold)) report.push(`  - held: \`${p}\`: ${why}`)
  const branch = `${prod.public}-${today}`
  if (put.length || del.length) {
    if (DRY) { put.slice(0, 15).forEach(x => report.push(`  - up: ${x.pp}`)); if (put.length > 15) report.push(`  - … and ${put.length - 15} more`) }
    else {
      git(['checkout', '-q', '-B', branch, 'origin/main'], REPO)
      for (const x of put) { mkdirSync(dirname(join(REPO, x.pp)), { recursive: true }); writeFileSync(join(REPO, x.pp), x.buf) }
      for (const p of del) rmSync(join(REPO, p), { force: true })
      git(['add', '-A', prod.public], REPO)
      if (git(['diff', '--cached', '--name-only'], REPO).trim()) {
        const subjects = git(['log', '--format=- %s', `${state.base[prod.title] || CFG.start[prod.title] || CFG.start.default}..HEAD`, '--', ...(prod.local ? [prod.local] : prod.paths)]).trim().split('\n').slice(0, 20).join('\n')
          || git(['log', '-3', '--format=- %s', 'HEAD', '--', ...put.map(x => x.path)]).trim()   // held files only: their own commits
        // the title says what changed, from the local commits' own subjects (PD, 16 Dec 2026: name the PR by what it
        // carries, with its product, so it reads from the PR itself)
        const subs = [...new Set(subjects.split('\n').map(l => l.replace(/^- /, '').replace(/^(\[[^\]]*\]\s*)+/, '').trim()).filter(Boolean))]
        let what = subs[0] || `Changes to ${today}`
        if (what.length > 90) what = what.slice(0, 87).replace(/[\s,;:]+\S*$/, '') + '…'
        const title = `[${prod.title}] ${what}${subs.length > 1 ? ` (+${subs.length - 1} more)` : ''}`
        git(['commit', '-q', '-m', `${title}\n\nFrom local commit ${HEAD}, cleaned for public view.\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`], REPO)
        git(['push', '-q', '-f', 'origin', branch], REPO)
        const body = `${prod.title}'s committed work since its last publish, from local commit ${HEAD}, cleaned for public view (tools/publish).\n\n${subjects}\n\n${heldNow ? `${heldNow} file(s) held back for a person to look at.\n\n` : ''}🤖 Generated with [Claude Code](https://claude.com/claude-code)`
        let url = ''
        try { url = sh('gh', ['pr', 'create', '--repo', CFG.repo, '--base', 'main', '--head', branch, '--title', title, '--body', body]).trim() }
        catch { url = sh('gh', ['pr', 'view', branch, '--repo', CFG.repo, '--json', 'url', '--jq', '.url']).trim() }
        opened++
        try { sh('gh', ['pr', 'merge', url, '--merge', '--delete-branch']); merged++; report.push(`- merged: ${url}`) }
        catch (e) { report.push(`- opened, not merged: ${url} (${String(e.stderr || e.message).split('\n')[0]})`) }
        git(['fetch', '-q', 'origin'], REPO); git(['checkout', '-q', '-f', 'main'], REPO); git(['reset', '-q', '--hard', 'origin/main'], REPO)
      }
    }
  }
  if (!DRY) { state.base[prod.title] = HEAD; state.held[prod.title] = Object.fromEntries(Object.entries(hold).map(([p, [b]]) => [p, b])); if (!heldNow) delete state.held[prod.title] }
  saveState()
}
if (report.length === 2) report.push('Nothing new committed since the last publish.')
if (uncommitted) report.push('', `Not published: ${uncommitted.split('\n').length} uncommitted change(s) in the products. Only committed work goes up.`)
const rf = join(HOME, 'reports', `${today}.md`)
writeFileSync(rf, report.join('\n') + '\n'); console.log(report.join('\n'))
if (!DRY) {
  const held = Object.values(state.held).reduce((n, h) => n + Object.keys(h).length, 0)
  const msg = `${merged} PR(s) merged${opened > merged ? `, ${opened - merged} left open` : ''}${held ? `, ${held} file(s) held` : ''}`
  try { sh('osascript', ['-e', `display notification "${msg}" with title "Protos publish"`]) } catch {}
}

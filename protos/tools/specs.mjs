// npm run specs: one product spec per project (<project>/SPEC.html), rolled up into SPECS.html at the root. A project
// whose parts serve different people (SpaceCraft v3, v4, v5) also has a spec in each part's folder, one level down.
// It copies tools/spec/spec.css and spec.js into every spec, reads each spec's feature states and dates, and flags a
// spec that is older than the code it describes (last commit or uncommitted edit in that folder, SPEC.html aside).
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { LOCAL, P, bold, dim, mark, pad, yellow } from './lib.mjs'
import { GATES } from './release/gates.mjs'

const STATES = ['built', 'partial', 'planned', 'dropped']
export const projectDirs = () => readdirSync(P()).filter((d) => / Alterego$|^AICore$|^CRO Experiments$|^Conversation Recorder$|^SKU Creator V2$|^SKU Creator V3$/.test(d) && !(LOCAL.privateDirs || []).includes(d)).sort()
/** Folders one level inside a project that have their own SPEC.html (e.g. SpaceCraft Alterego/prototype-3). */
const subSpecDirs = (dir) => { try { return readdirSync(P(dir), { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(P(dir, e.name, 'SPEC.html'))).map((e) => `${dir}/${e.name}`).sort() } catch { return [] } }
/** Every spec: each project, then its parts' specs right after it. */
export const specDirs = () => projectDirs().flatMap((d) => [{ dir: d, parent: null, subs: subSpecDirs(d) }, ...subSpecDirs(d).map((s) => ({ dir: s, parent: d, subs: [] }))])
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const text = (html) => String(html || '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim()
const meta = (html, name) => (html.match(new RegExp(`<meta\\s+name="${name}"\\s+content="([^"]*)"`, 'i')) || [])[1] || ''
const day = (iso) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')

/** The newest change to a project's code: its last commit, or an uncommitted edit (by file date), SPEC.html aside.
    Parts with their own spec are left to that spec. */
function lastCodeChange(dir, subs = []) {
  let last = ''
  try { last = execFileSync('git', ['log', '-1', '--format=%cs', '--', dir, `:(exclude)${dir}/SPEC.html`, ...subs.map((x) => `:(exclude)${x}`)], { cwd: P(), encoding: 'utf8' }).trim() } catch {}
  try {
    const dirty = execFileSync('git', ['status', '--porcelain', '--', dir], { cwd: P(), encoding: 'utf8' }).split('\n').map((l) => l.slice(3).replace(/^"|"$/g, '')).filter((f) => f && !f.endsWith('/SPEC.html') && !subs.some((x) => f.startsWith(`${x}/`)))
    for (const f of dirty) { try { const d = statSync(P(f)).mtime.toISOString().slice(0, 10); if (d > last) last = d } catch {} }
  } catch {}
  return last
}

export function readSpec(dir, { parent = null, subs = [] } = {}) {
  const file = P(dir, 'SPEC.html')
  if (!existsSync(file)) return { dir, parent, missing: true }
  const html = readFileSync(file, 'utf8')
  const count = Object.fromEntries(STATES.map((s) => [s, 0]))
  const open = []
  for (const m of html.matchAll(/<tr\b[^>]*\bdata-status="(built|partial|planned|dropped)"[^>]*>([\s\S]*?)<\/tr>/g)) {
    count[m[1]]++
    if (m[1] === 'partial' || m[1] === 'planned') {
      const cells = [...m[2].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((c) => text(c[1]))
      open.push({ state: m[1], area: cells[0] || '', feature: cells[1] || '' })
    }
  }
  const log = [...html.matchAll(/<li\b[^>]*\bdata-date="(\d{4}-\d{2}-\d{2})"[^>]*>([\s\S]*?)<\/li>/g)].map((m) => {
    const parts = [...m[2].matchAll(/<span\b[^>]*>([\s\S]*?)<\/span>/g)].map((s) => text(s[1]))
    return { date: m[1], what: parts.length > 1 ? parts.slice(1).join(' ') : text(m[2]) }
  })
  const updated = meta(html, 'spec-updated')
  const code = lastCodeChange(dir, subs)
  return {
    dir, parent, file, html, count, open, log, updated, code,
    title: meta(html, 'spec-project') || dir,
    state: meta(html, 'spec-state') || 'active',
    description: meta(html, 'description'),
    stale: Boolean(code && updated && code > updated),
  }
}

/** Put the shared look and behaviour into a spec; returns true if the file changed. */
function stamp(spec, css, js) {
  let out = spec.html
    .replace(/<style id="spec-css">[\s\S]*?<\/style>/, () => `<style id="spec-css">\n${css}</style>`)
    .replace(/<script id="spec-js">[\s\S]*?<\/script>/, () => `<script id="spec-js">\n${js}</script>`)
  if (out === spec.html) return false
  writeFileSync(spec.file, out)
  spec.html = out
  return true
}

function bar(c) {
  const live = c.built + c.partial + c.planned
  const w = (n) => (live ? (100 * n) / live : 0).toFixed(1)
  return `<div class="progress" title="${c.built} built, ${c.partial} partial, ${c.planned} planned"><span class="p-built" style="width:${w(c.built)}%"></span><span class="p-partial" style="width:${w(c.partial)}%"></span><span class="p-planned" style="width:${w(c.planned)}%"></span></div>`
}

function index(specs, css) {
  const have = specs.filter((s) => !s.missing)
  const tot = Object.fromEntries(STATES.map((st) => [st, have.reduce((n, s) => n + s.count[st], 0)]))
  const n = new Date(), today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}` // local day, not UTC
  const cards = specs.map((s) => s.missing
    ? `<article class="project"><h3>${esc(s.dir)}</h3><p class="stale">No SPEC.html yet</p></article>`
    : `<article class="project">
  <div class="chips"><span class="chip state-${esc(s.state)}"><b>${esc(s.state[0].toUpperCase() + s.state.slice(1))}</b></span>${s.stale ? `<span class="chip"><span class="stale">Code changed ${esc(day(s.code))}, after this spec</span></span>` : ''}</div>
  <h3><a href="${encodeURI(s.dir)}/SPEC.html">${esc(s.title)}</a></h3>${s.parent ? `\n  <div class="counts">Part of <a href="${encodeURI(s.parent)}/SPEC.html">${esc(s.parent)}</a></div>` : ''}
  <p>${esc(s.description)}</p>
  ${bar(s.count)}
  <div class="counts">${s.count.built} built · ${s.count.partial} partial · ${s.count.planned} planned${s.count.dropped ? ` · ${s.count.dropped} dropped` : ''}</div>
  <div class="counts">Spec checked ${esc(day(s.updated))}${s.log[0] ? ` · last built ${esc(day(s.log.map((l) => l.date).sort().pop()))}` : ''}</div>
</article>`).join('\n')
  const recent = have.flatMap((s) => s.log.map((l) => ({ ...l, project: s.title, dir: s.dir }))).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 40)
  const open = have.flatMap((s) => s.open.map((o) => ({ ...o, project: s.title, dir: s.dir })))
  const order = { partial: 0, planned: 1 }
  open.sort((a, b) => a.project.localeCompare(b.project) || order[a.state] - order[b.state])
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Protos · What we've built</title>
<meta name="description" content="Every Protos project's product spec, with what is built, in progress and planned. Generated by npm run specs.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Lato:wght@400;700;900&display=swap" rel="stylesheet">
<style id="spec-css">
${css}</style>
</head>
<body>
<div class="page" style="grid-template-columns:minmax(0,1fr)">
<main>
<header class="spec">
  <div class="kicker">Protos · Product specs</div>
  <h1>What we've built</h1>
  <p class="lede">One product spec per project: what it is for, how its workflows run, and every feature with its state and the day it got there. Open a project for its spec.</p>
  <div class="chips"><span class="chip">Generated <b>${esc(day(today))}</b></span><span class="chip">Refresh <code>npm run specs</code></span></div>
</header>
<section id="totals">
  <div class="cards">
    <div class="card"><div class="n">${have.filter((s) => !s.parent).length}</div><div class="l">projects with a spec${have.some((s) => s.parent) ? ` (${have.filter((s) => s.parent).length} more for their parts)` : ''}</div></div>
    <div class="card"><div class="n">${tot.built}</div><div class="l">features built</div></div>
    <div class="card"><div class="n">${tot.partial}</div><div class="l">partly built</div></div>
    <div class="card"><div class="n">${tot.planned}</div><div class="l">planned</div></div>
  </div>
  ${bar(tot)}
  <p class="small">Green: built. Amber: partly built. Blue: planned. A spec flagged "code changed" is older than its project's last change: check it.</p>
</section>
<section id="projects"><h2>Projects</h2><div class="grid-projects">
${cards}
</div></section>
<section id="recent"><h2>Recently built</h2>
<ul class="log">
${recent.map((r) => `<li data-date="${r.date}"><span class="d">${esc(day(r.date))}</span><span><a href="${encodeURI(r.dir)}/SPEC.html#log">${esc(r.project)}</a>: ${esc(r.what)}</span></li>`).join('\n')}
</ul></section>
<section id="gates"><h2>Release gates</h2>
<p class="small">A change is tested wherever it reaches in the customer journey, end to end on throwaway copies, not only by its own project's tests (PD, 21 Oct 2026). <code>npm run release</code> works out the gates from what changed; <code>npm run release -- --plan</code> says what would run. SKU Creator's release and SpaceCraft's live restart refuse to go out red; the commit hook runs the quick tier. How to use it: README.md, "The release gate".</p>
<div class="tablewrap"><table>
<thead><tr><th>Gate</th><th>A change to</th><th>Reaches</th><th>Checks</th></tr></thead>
<tbody>
${Object.entries(GATES).filter(([k]) => !(k in (LOCAL.gates || {}))).map(([k, g]) => `<tr><td class="nowrap"><code>${esc(k)}</code></td><td>${esc(g.what)}</td><td>${esc(g.reaches)}</td><td>${esc(g.checks.join(', '))}</td></tr>`).join('\n')}
</tbody></table></div></section>
<section id="open"><h2>In progress and planned</h2>
<div class="tablewrap"><table>
<thead><tr><th>Project</th><th>Area</th><th>Feature</th><th>State</th></tr></thead>
<tbody>
${open.map((o) => `<tr data-status-open="${o.state}"><td class="nowrap"><a href="${encodeURI(o.dir)}/SPEC.html#tracker">${esc(o.project)}</a></td><td>${esc(o.area)}</td><td>${esc(o.feature)}</td><td><span class="status ${o.state}">${o.state === 'partial' ? 'Partial' : 'Planned'}</span></td></tr>`).join('\n')}
</tbody></table></div></section>
<footer class="spec">Generated from each project's SPEC.html by <code>npm run specs</code> (tools/specs.mjs). Edit a project's spec, not this page.</footer>
</main>
</div>
</body>
</html>
`
}

export function buildSpecs({ write = true } = {}) {
  const css = readFileSync(P('tools/spec/spec.css'), 'utf8')
  const js = readFileSync(P('tools/spec/spec.js'), 'utf8')
  const specs = specDirs().map((d) => readSpec(d.dir, d))
  if (write) {
    for (const s of specs) if (!s.missing) stamp(s, css, js)
    writeFileSync(P('SPECS.html'), index(specs, css))
  }
  return specs
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const specs = buildSpecs()
  console.log(bold('Protos specs') + dim('  → SPECS.html'))
  for (const s of specs) {
    if (s.missing) { console.log(`  ${mark.fail} ${pad(s.dir, 24)} no SPEC.html`); continue }
    const c = s.count
    console.log(`  ${s.stale ? mark.warn : mark.pass} ${pad((s.parent ? '  ' : '') + s.title, 24)} ${pad(`${c.built} built · ${c.partial} partial · ${c.planned} planned`, 40)} checked ${s.updated}${s.stale ? yellow(`  code changed ${s.code}`) : ''}`)
  }
}

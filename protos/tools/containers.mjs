// npm run containers -- <check | build [service…] | up <profile|service…> | down>
// Protos in containers (containers/README.md): one container per product, built from this folder, all on this Mac.
//   check   what can be checked without Docker: every file an image copies exists and is not left out by
//           .dockerignore; no key or real customer data can reach an image; every port is published on 127.0.0.1
//           only, passed by the gateway, and is an app's port in tools/lib.mjs; images have local-only names.
//   build   the images in order: the base (as the gateway), SpaceCraft (three images build on it), then the rest.
//   up      start a profile (core, spacecraft, catalogue, all) or named services, with the gateway, in the background.
//   down    stop them all (volumes are kept).
// Nothing here pushes anything anywhere.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { APPS, OTHER_PORTS, P, ROOT, mark, bold, dim } from './lib.mjs'

const COMPOSE = P('containers', 'compose.yaml')
const [cmd = 'check', ...rest] = process.argv.slice(2)

// .dockerignore as Docker reads it: the last pattern that matches a path or one of its folders decides
const ignoreRules = readFileSync(P('.dockerignore'), 'utf8').split('\n').map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'))
  .map((l) => (l.startsWith('!') ? { keep: true, glob: l.slice(1) } : { keep: false, glob: l }))
function ignored(rel) {
  const parts = rel.split('/')
  let out = false
  for (let i = 1; i <= parts.length; i++) {
    const prefix = parts.slice(0, i).join('/')
    for (const r of ignoreRules) if (path.matchesGlob(prefix, r.glob)) out = !r.keep
    if (out && i < parts.length) return true // a left-out folder takes everything in it
  }
  return out
}

function check() {
  let fails = 0, warns = 0
  const fail = (m) => { fails++; console.log(`  ${mark.fail} ${m}`) }
  const warn = (m) => { warns++; console.log(`  ${mark.warn} ${m}`) }
  const pass = (m) => console.log(`  ${mark.pass} ${m}`)

  // 1. every Dockerfile: its sources exist and reach the build, its base is official or local
  console.log(bold('Images'))
  const dirs = readdirSync(P('containers'), { withFileTypes: true }).filter((d) => d.isDirectory())
  for (const d of dirs) {
    const file = P('containers', d.name, 'Dockerfile')
    if (!existsSync(file)) continue
    const text = readFileSync(file, 'utf8')
    const problems = []
    for (const m of text.matchAll(/^COPY\b[^\n[]*\[\s*"([^"]+)"/gm)) {
      const src = m[1]
      if (!existsSync(P(src))) problems.push(`copies ${src}, which is not there`)
      else if (ignored(src)) problems.push(`copies ${src}, which .dockerignore leaves out`)
    }
    for (const m of text.matchAll(/^FROM\s+(\S+)/gm)) {
      const from = m[1]
      const stages = [...text.matchAll(/^FROM\s+\S+\s+AS\s+(\S+)/gim)].map((s) => s[1])
      if (!(from.startsWith('node:') || from.startsWith('localhost/protos/') || stages.includes(from))) problems.push(`starts from ${from}: only node's official image or a local Protos image`)
    }
    if (/\bpush\b/i.test(text.replace(/^#.*$/gm, ''))) problems.push('mentions push')
    problems.length ? problems.forEach((p) => fail(`containers/${d.name}: ${p}`)) : pass(`containers/${d.name}`)
  }

  // 2. keys and real customer data never reach an image
  console.log(bold('Kept out of every image'))
  const mustLeaveOut = [
    'SpaceCraft Alterego/spacecraft-claude-key.js', 'SKU Creator Alterego/server/.env', 'SKU Creator Alterego/server/.data/service-token',
    'SKU Creator V2/.data/pg.url', 'SKU Creator V2/.data/token', 'AEO Web Alterego/web/.env', 'AICore/.env',
    'SpaceCraft Alterego/spacecraft-homes/x.json', 'SpaceCraft Alterego/spacecraft-drawings/x.json',
    'Timeline Alterego/server/data/seed/quotes/x.json', 'OMS Alterego/oms-console/server/scripts/fixtures/site-photos/x.jpg',
    'Factory Alterego/Homag Test 5 Projects file.csv', 'Factory Alterego/Test 5 Projects BESSIE File.xml',
    'Nucleus Config Database Dump/x.sql', 'Nucleus Pricing Database Dump/x.sql', 'DC_Nucleus Price dump/x.xlsx', 'DC Nucleus Price dump.zip', 'HomelaneStore-production/auth.json',
    'OMS Alterego/oms-console/server/data/sandbox/pg/x', 'SKU Creator Alterego/server/.data/pglite/x',
  ]
  for (const f of mustLeaveOut) (ignored(f) ? pass : fail)(`${f}${ignored(f) ? '' : ' could reach an image: add it to .dockerignore'}`)
  // every key file on disk inside Protos, by name
  const keyLike = execFileSync('git', ['ls-files', '--others', '--ignored', '--exclude-standard', '--directory'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n').filter((f) => /(^|\/)\.env(\.|$)|claude-key|service-token|pg\.url/.test(f) && !f.endsWith('.env.example'))
  const leaks = keyLike.filter((f) => !ignored(f.replace(/\/$/, '')))
  leaks.length ? leaks.forEach((f) => fail(`${f} is a key and could reach an image`)) : pass(`${keyLike.length} key files on disk, all left out`)

  // 3. ports: published on 127.0.0.1 only, passed by the gateway, and each an app's port
  console.log(bold('Ports'))
  const compose = readFileSync(COMPOSE, 'utf8')
  const published = [...compose.matchAll(/^\s*-\s*"([^"]*):(\d+):(\d+)"/gm)]
  const passed = (compose.match(/PROTOS_PORTS:\s*"([^"]+)"/) || [, ''])[1].split(/\s+/).filter(Boolean).map(Number)
  const shift = Number((compose.match(/PROTOS_PORT_SHIFT:\s*"(\d+)"/) || [, 20000])[1])
  const appPorts = new Set([...APPS.flatMap((a) => a.ports), ...Object.keys(OTHER_PORTS).map(Number)])
  const before = fails
  for (const [, host, outer, inner] of published) {
    const p = Number(outer)
    const problems = []
    if (host !== '127.0.0.1') problems.push(`published on ${host || 'every address'}, not 127.0.0.1`)
    if (Number(inner) !== p + shift) problems.push(`goes to the gateway's ${inner}, not ${p + shift} (the port + ${shift})`)
    if (!passed.includes(p)) problems.push('not in the gateway\'s PROTOS_PORTS')
    if (!appPorts.has(p)) problems.push('not a port tools/lib.mjs lists')
    problems.length ? fail(`${p}: ${problems.join('; ')}`) : null
  }
  const pubSet = new Set(published.map((m) => Number(m[2])))
  for (const p of passed) if (!pubSet.has(p)) fail(`${p} is passed by the gateway but not published`)
  if (/^\s*ports:/m.test(compose.split(/^  homebook:/m)[1] || '')) fail('only the gateway publishes ports')
  if (fails === before) pass(`${published.length} ports, each on 127.0.0.1 only and passed by the gateway`)
  const notContained = APPS.filter((a) => !a.ports.some((p) => pubSet.has(p))).map((a) => a.key)
  if (notContained.length) warn(`apps in tools/lib.mjs with no container: ${notContained.join(', ')} (see containers/README.md)`)

  // 4. keys mounted read-only, images named locally
  console.log(bold('Compose'))
  for (const anchor of ['spacecraft-key', 'claude-env', 'v2-env']) {
    const block = (compose.split(`&${anchor}`)[1] || '').split(/\n\S|\nx-/)[0]
    ;/read_only:\s*true/.test(block) ? pass(`${anchor} mounted read-only`) : fail(`${anchor} is not mounted read-only`)
  }
  const images = [...compose.matchAll(/^\s+image:\s*(\S+)/gm)].map((m) => m[1])
  const bad = images.filter((i) => !i.startsWith('localhost/protos/'))
  bad.length ? fail(`images not named localhost/protos/…: ${bad.join(', ')}`) : pass(`${images.length} services, every image a local name (never pulled from a registry)`)

  console.log(`\n${fails ? mark.fail : mark.pass} ${fails} failed, ${warns} warnings ${dim('(nothing was built: this check needs no Docker)')}`)
  process.exit(fails ? 1 : 0)
}

function docker(args) {
  const r = spawnSync('docker', args, { cwd: ROOT, stdio: 'inherit' })
  if (r.error?.code === 'ENOENT') { console.log(`${mark.fail} Docker is not installed on this Mac (containers/README.md says what it needs)`); process.exit(1) }
  if (r.status) process.exit(r.status)
}
const compose = (...args) => docker(['compose', '-f', COMPOSE, ...args])

if (cmd === 'check') check()
else if (cmd === 'build') {
  if (rest.length) compose('build', ...rest)
  else { compose('build', 'gateway'); compose('build', 'spacecraft'); compose('--profile', 'all', '--profile', 'aicore', 'build') }
} else if (cmd === 'up') {
  if (!rest.length) { console.log('Say what to start: a profile (core, spacecraft, catalogue, all) or a service'); process.exit(1) }
  const profiles = new Set(['core', 'spacecraft', 'catalogue', 'website', 'all'])
  const args = rest.flatMap((r) => (profiles.has(r) ? ['--profile', r] : []))
  const services = rest.filter((r) => !profiles.has(r))
  compose(...args, ...services.flatMap((s) => ['--profile', s]), 'up', '-d', ...services)
} else if (cmd === 'down') compose('--profile', 'all', '--profile', 'aicore', 'down')
else { console.log('npm run containers -- <check | build [service…] | up <profile|service…> | down>'); process.exit(1) }

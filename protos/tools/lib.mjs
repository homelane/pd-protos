// What every Protos command shares: where each app lives, how it starts, which ports it owns, how to tell it is up.
// Change a port or add an app here first; `npm run doctor` then checks the apps' own config files agree.
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const P = (...parts) => path.join(ROOT, ...parts)
export const read = (rel) => readFileSync(P(rel), 'utf8')

// Local-only additions (tools/local.json, ignored by git): apps, checks and docs that stay on this Mac and never go to
// GitHub. Each list below takes its entries from here too.
export const LOCAL = (() => { try { return JSON.parse(readFileSync(P('tools/local.json'), 'utf8')) } catch { return {} } })()

// The one ledger every app uses: Homebook's sandbox, the test journeys only.
export const SHARED_LEDGER = 'http://127.0.0.1:5280'

// core: started by `npm run up` with no names. needs: folders that must hold node_modules first.
export const APPS = [
  { key: 'sandbox', name: 'Homebook sandbox ledger', dir: 'OMS Alterego/oms-console/server', cmd: 'npm run sandbox', ports: [5280], health: 'http://127.0.0.1:5280/api/health', open: 'http://127.0.0.1:5280/', core: true, needs: ['OMS Alterego/oms-console/server', 'OMS Alterego/oms-console'] },
  { key: 'website', name: 'AEO website', dir: 'AEO Web Alterego/web', cmd: 'npm run dev', ports: [5201], health: 'http://localhost:5201/robots.txt', open: 'http://localhost:5201/', core: true, needs: ['AEO Web Alterego/web'], ledgerEnv: 'ROSTER_LEDGER' },
  // The same website built for DesignCafe (src/brand.ts); its dev server starts from AEO Web Alterego/web-dc. No Homebook hand-off yet.
  { key: 'website-dc', name: 'AEO website, DesignCafe', dir: 'AEO Web Alterego/web', cmd: 'npm run dev:dc', ports: [5202], health: 'http://localhost:5202/robots.txt', open: 'http://localhost:5202/', core: true, needs: ['AEO Web Alterego/web'] },
  { key: 'spacecraft', name: 'SpaceCraft', dir: 'SpaceCraft Alterego', cmd: 'python3 serve-spacecraft.py', ports: [5199], health: 'http://127.0.0.1:5199/api/homes', open: 'http://localhost:5199/editor.html', core: true, needs: [] },
  { key: 'spacecraft4', name: 'SpaceCraft v4 (fork of v3)', dir: 'SpaceCraft Alterego/prototype-4', cmd: 'python3 serve.py', ports: [5210], health: 'http://127.0.0.1:5210/api/homes', open: 'http://localhost:5210/editor.html', core: false, needs: [] },
  { key: 'spacecraft4agent', name: 'SpaceCraft v4 agent (chat, voice, images)', dir: 'SpaceCraft Alterego/prototype-4/agent', cmd: 'node server/server.mjs', ports: [5211], health: 'http://127.0.0.1:5211/api/health', open: 'http://localhost:5211/', core: false, needs: [] },
  // v4 for visitors (PD, 1 Nov 2026): pick your society and flat, see it designed, change it by talking; /admin traces the societies' layouts
  { key: 'spacecraft4ext', name: 'SpaceCraft v4 for visitors (societies, talk)', dir: 'SpaceCraft Alterego/prototype-4/external', cmd: 'node server/server.mjs', ports: [5212], health: 'http://127.0.0.1:5212/api/health', open: 'http://localhost:5212/', core: false, needs: ['SpaceCraft Alterego/prototype-4/external'] },
  { key: 'showroom', name: 'SpaceCraft Showroom (each room in a few finished looks, rendered ahead)', dir: 'SpaceCraft Alterego/showroom', cmd: 'node serve.mjs', ports: [5214], health: 'http://127.0.0.1:5214/api/health', open: 'http://127.0.0.1:5214/', core: false, needs: ['SpaceCraft Alterego/showroom'] },
  { key: 'spacecraft5', name: 'SpaceCraft v5 plan lab (builders\' sheets traced and corrected; its customer interface removed 15 Nov 2026)', dir: 'SpaceCraft Alterego/prototype-5', cmd: 'node server/server.mjs', ports: [5220], health: 'http://127.0.0.1:5220/api/health', open: 'http://localhost:5220/lab', core: false, needs: [] },
  { key: 'timeline', name: 'Timeline', dir: 'Timeline Alterego', cmd: 'npm run dev', ports: [5190, 5191], health: 'http://127.0.0.1:5190/api/health', open: 'http://localhost:5191/', core: true, needs: ['Timeline Alterego/server', 'Timeline Alterego/web'], ledgerEnv: 'ROSTER_LEDGER' },
  { key: 'sku', name: 'SKU Creator', dir: 'SKU Creator Alterego', cmd: 'npm run dev', ports: [4100, 5195], health: 'http://127.0.0.1:4100/api/health', open: 'http://localhost:5195/', core: true, needs: ['SKU Creator Alterego'] },
  { key: 'storefront', name: 'Catalogue storefront alone (also SKU Creator /shop)', dir: 'SKU Creator Alterego', cmd: 'npm run storefront:serve', ports: [5260], health: 'http://127.0.0.1:5260/api/health', open: 'http://127.0.0.1:5260/', core: false, needs: ['SKU Creator Alterego'] },
  { key: 'roster-dev', name: 'Homebook dev ledger (1,300 homes)', dir: 'OMS Alterego/oms-console/server', cmd: 'npm start', ports: [5180], health: 'http://127.0.0.1:5180/api/health', open: 'http://127.0.0.1:5180/', core: false, needs: ['OMS Alterego/oms-console/server'] },
  // stands alone: its own synthetic book, Claude's API the only outside call (PD, 17 Nov 2026)
  { key: 'c360', name: 'Customer 360 (conversations, memory and persona, seen by role)', dir: 'Customer 360 Alterego', cmd: 'npm start', ports: [5230], health: 'http://127.0.0.1:5230/api/health', open: 'http://127.0.0.1:5230/', core: false, needs: [] },
  // reaches nothing outside this machine except Claude's API (PD, 17 Oct 2026); runs SpaceCraft's catalogue and design engine in
  // place, and writes journey 10's snags, photos and item requests to the sandbox
  { key: 'showcase', name: 'AI showcase (AI that does the work)', dir: 'AI Showcase Alterego', cmd: 'npm start', ports: [5250], health: 'http://127.0.0.1:5250/api/health', open: 'http://127.0.0.1:5250/', core: false, needs: ['AI Showcase Alterego'] },
  // modular production planning (PD, 12 Nov 2026): reads V2's catalogue (its geometry run in process, on V2's tsx) and the
  // sandbox's projects; writes new BOM versions back to the sandbox only when a person sends a batch
  { key: 'factory', name: 'Factory planner (modular production)', dir: 'Factory Alterego', cmd: 'npm start', ports: [5270], health: 'http://127.0.0.1:5270/api/health', open: 'http://127.0.0.1:5270/', core: false, needs: ['SKU Creator V2'], ledgerEnv: 'FACTORY_LEDGER' },
  // HomeLane items in 3D, made more real (PD, 18 Nov 2026): forked from V2's 3D, V2 untouched; reads V2 over its API, its
  // own copy of the geometry, Claude on V2's key; modular units are always V2's own model
  { key: 'studio3d', name: '3D Studio (items in 3D, made more real)', dir: '3D Studio Alterego', cmd: 'npm start', ports: [5285], health: 'http://127.0.0.1:5285/api/health', open: 'http://127.0.0.1:5285/', core: false, needs: ['SKU Creator V2'] },
  // the catalogue built from the ground up (PD, 9 Dec 2026), one unit at a time in loops; reads SKU Creator V2 read-only
  { key: 'v3', name: 'SKU Creator V3 (catalogue from the ground up)', dir: 'SKU Creator V3', cmd: 'npm start', ports: [5293], health: 'http://127.0.0.1:5293/api/health', open: 'http://127.0.0.1:5293/', core: false, needs: ['SKU Creator V2'] },
  { key: 'scagents', name: 'SpaceCraft agents (the design review agent; this Mac only)', dir: 'SpaceCraft Alterego/agents', cmd: 'npm start', ports: [5294], health: 'http://127.0.0.1:5294/api/health', open: 'http://127.0.0.1:5294/', core: false, needs: ['SpaceCraft Alterego/agents'] },
  // every HomeLane and DesignCafe module in the Nucleus dump, in text and numbers (PD, 25 Nov 2026); reads the dump as V2
  // staged it, read-only; stands apart from V2's server
  { key: 'modules', name: 'Module Analytics (Nucleus modules, HomeLane and DesignCafe)', dir: 'Module Analytics Alterego', cmd: 'npm start', ports: [5286], health: 'http://127.0.0.1:5286/api/health', open: 'http://127.0.0.1:5286/', core: false, needs: [] },
  { key: 'pricing', name: 'Nucleus Pricing (price versions, input prices, markups; this Mac only)', dir: 'Nucleus Pricing Alterego', cmd: 'npm start', ports: [5287], health: 'http://127.0.0.1:5287/api/health', open: 'http://127.0.0.1:5287/', core: false, needs: [] },
  { key: 'consolidation', name: 'Catalogue Consolidation (keep or discontinue, and why; this Mac only)', dir: 'Catalogue Consolidation Alterego', cmd: 'npm start', ports: [5288], health: 'http://127.0.0.1:5288/api/health', open: 'http://127.0.0.1:5288/', core: false, needs: [] },
  // a simpler Atom beside it (PD, 2 Dec 2026): utilisation, the confirmed catalogue, modules in 3D; reads Atom's data only
  { key: 'atomsimple', name: 'Atom Simple (utilisation, confirmed catalogue, modules in 3D; this Mac only)', dir: 'Atom Simple Alterego', cmd: 'npm start', ports: [5289], health: 'http://127.0.0.1:5289/api/health', open: 'http://127.0.0.1:5289/', core: false, needs: ['SKU Creator V2'] },
  { key: 'baseunitlab', name: 'Base Unit Lab (the standard kitchen base unit in 3D and its rules; this Mac only)', dir: 'Base Unit Lab Alterego', cmd: 'npm start', ports: [5290], health: 'http://127.0.0.1:5290/api/health', open: 'http://127.0.0.1:5290/', core: false, needs: ['SKU Creator V2'] },
  // a photo of a room restyled in a HomeLane look (PD, 6 Dec 2026): reads SpaceCraft read-only; web on 5292, its API on 5291
  { key: 'restyle', name: 'Restyle API (a photo of a room in a HomeLane look)', dir: 'Restyle Alterego', cmd: 'npm start', ports: [5291], health: 'http://127.0.0.1:5291/api/health', open: 'http://127.0.0.1:5292/', core: false, needs: ['Restyle Alterego'] },
  { key: 'restyle-web', name: 'Restyle web app (Next.js)', dir: 'Restyle Alterego', cmd: 'npm run web', ports: [5292], health: 'http://127.0.0.1:5292/', open: 'http://127.0.0.1:5292/', core: false, needs: ['Restyle Alterego', 'Restyle Alterego/web'] },
  ...(LOCAL.apps || []),
]

// The other ports in use, so nothing new lands on them.
export const OTHER_PORTS = { 4191: "SKU Creator V2, phase 0: v1's server code on a copy of v1 (npm run phase0:clone in SKU Creator V2)", 4192: "SKU Creator V2's server and screens: its store, every layer's screen, its agents, the feed and SpaceCraft's ?catalogue=v2 patch (npm run serve:pg in SKU Creator V2, on its Postgres)", 4196: "SKU Creator V2's Postgres 17, its store since 7 Nov 2026 (npm run pg in SKU Creator V2; data in .data/pg)", 5296: 'SpaceCraft for HomeLane from this Mac, through Tailscale Funnel (npm run mac:start in SpaceCraft Alterego/deploy)', 5298: "SpaceCraft's deployable build, tried on this Mac (npm run try in SpaceCraft Alterego/deploy)", 5297: "SKU Creator, look only, run by SpaceCraft's live server for /catalogue (127.0.0.1 only)", 5299: 'SKU Creator, look only, tried on this Mac (behind npm run try with CATALOGUE_URL)', 5173: 'Homebook console (vite dev)', 4173: 'vite preview', 8767: 'Homebook single-file previews', 8770: 'Homebook Ask proxy' }

// ---- terminal output
const tty = process.stdout.isTTY
const c = (code) => (s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : String(s))
export const dim = c(2), bold = c(1), red = c(31), green = c(32), yellow = c(33), blue = c(34), magenta = c(35), cyan = c(36)
export const mark = { pass: green('✓'), warn: yellow('!'), fail: red('✗'), skip: dim('–') }
export const pad = (s, n) => { const t = String(s); const len = t.replace(/\x1b\[[0-9;]*m/g, '').length; return t + ' '.repeat(Math.max(0, n - len)) }

// ---- network
/** GET a URL with a timeout; resolves { ok, status, json } or null when nothing answers. */
export async function probe(url, ms = 1500) {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), ms)
  try {
    const r = await fetch(url, { signal: ctl.signal })
    const text = await r.text()
    let json = null
    try { json = JSON.parse(text) } catch {}
    return { ok: r.ok, status: r.status, json, text }
  } catch {
    return null
  } finally {
    clearTimeout(t)
  }
}

/** True when something accepts connections on the port (IPv4 or IPv6 loopback). */
export function portBusy(port) {
  const tryHost = (host) => new Promise((res) => {
    const s = net.connect({ port, host })
    s.once('connect', () => { s.destroy(); res(true) })
    s.once('error', () => res(false))
    s.setTimeout(800, () => { s.destroy(); res(false) })
  })
  return tryHost('127.0.0.1').then((v4) => v4 || tryHost('::1'))
}

/** A free TCP port on 127.0.0.1, picked by the OS. */
export function freePort() {
  return new Promise((res, rej) => {
    const s = net.createServer()
    s.unref()
    s.once('error', rej)
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)) })
  })
}

export async function waitFor(url, { ms = 60000, every = 500, until = (r) => r && r.ok } = {}) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const r = await probe(url, 1500)
    if (until(r)) return r
    await new Promise((s) => setTimeout(s, every))
  }
  return null
}

/** The pid listening on a port, and the ROSTER_LEDGER it was started with (macOS: lsof + ps). */
export function listener(port) {
  try {
    const pid = execFileSync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'], { encoding: 'utf8' }).trim().split('\n')[0]
    if (!pid) return null
    let env = ''
    try { env = execFileSync('ps', ['eww', '-o', 'command=', '-p', pid], { encoding: 'utf8' }) } catch {}
    const m = env.match(/\bROSTER_LEDGER=(\S+)/)
    return { pid: Number(pid), ledger: m ? m[1] : null }
  } catch {
    return null
  }
}

// ---- processes
/** Start a shell command in its own process group, with each output line prefixed. */
export function start(label, cmd, { cwd, env = {}, colour = cyan, quiet = false, onLine } = {}) {
  const child = spawn('/bin/sh', ['-c', cmd], { cwd, env: { ...process.env, FORCE_COLOR: '0', ...env }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
  const tag = colour(pad(`[${label}]`, 14))
  const out = []
  const each = (buf) => {
    for (const line of buf.toString().split('\n')) {
      if (!line.trim()) continue
      out.push(line)
      if (out.length > 200) out.shift()
      if (onLine) onLine(line)
      if (!quiet) process.stdout.write(`${tag} ${line}\n`)
    }
  }
  child.stdout.on('data', each)
  child.stderr.on('data', each)
  child.tail = () => out.slice(-30).join('\n')
  return child
}

/** Stop a process group started by start(): SIGTERM, then SIGKILL if it hangs on. */
export async function stop(child, ms = 5000) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  const gone = new Promise((res) => child.once('exit', res))
  try { process.kill(-child.pid, 'SIGTERM') } catch {}
  const t = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL') } catch {} }, ms)
  await gone
  clearTimeout(t)
}

/** Run a command to the end; resolves { code, out }. */
export function run(cmd, { cwd = ROOT, env = {}, quiet = true, label = 'run' } = {}) {
  return new Promise((res) => {
    const child = start(label, cmd, { cwd, env, quiet })
    const chunks = []
    child.stdout.on('data', (d) => chunks.push(d))
    child.stderr.on('data', (d) => chunks.push(d))
    child.on('exit', (code) => res({ code, out: Buffer.concat(chunks).toString() }))
  })
}

// ---- what the code says (shared by doctor and status)
const grab = (rel, re) => { try { const m = read(rel).match(re); return m ? m[1] : null } catch { return null } }
/** The ledger each app talks to when nothing overrides it, read from its own source. */
export const ledgerDefaults = () => [
  { app: 'AEO website', file: 'AEO Web Alterego/web/src/server/roster.ts', url: grab('AEO Web Alterego/web/src/server/roster.ts', /ROSTER_LEDGER\s*\?\?[^\n]*?'(https?:[^']+)'/) },   // on this Mac (a Vercel build has it off, PD 4 Nov 2026)
  { app: 'Timeline', file: 'Timeline Alterego/server/src/index.js', url: grab('Timeline Alterego/server/src/index.js', /ROSTER_LEDGER\s*\|\|\s*'([^']+)'/) },
  { app: 'SpaceCraft (homes.js)', file: 'SpaceCraft Alterego/prototype-3/js/homes.js', url: grab('SpaceCraft Alterego/prototype-3/js/homes.js', /ROSTER\s*=\s*[^;]*?'(https?:\/\/[^']+)'/) },
  { app: 'SpaceCraft (roster_link.js)', file: 'SpaceCraft Alterego/prototype-3/js/roster_link.js', url: grab('SpaceCraft Alterego/prototype-3/js/roster_link.js', /url:\s*[^,\n]*?'(https?:\/\/[^']+)'/) },
  { app: 'SKU Creator (catalogue asks)', file: 'SKU Creator Alterego/server/src/services/catalogueImpact.ts', url: grab('SKU Creator Alterego/server/src/services/catalogueImpact.ts', /ROSTER_LEDGER\s*\?\?\s*'([^']+)'/) },
  { app: 'AI Showcase (journey 10)', file: 'AI Showcase Alterego/src/homebook.mjs', url: grab('AI Showcase Alterego/src/homebook.mjs', /SHOWCASE_HOMEBOOK\s*\|\|\s*'([^']+)'/) },
]

/** SpaceCraft's catalogue, exported by SKU Creator, loaded the way the page loads it. */
export function loadCatalogue() {
  const win = {}
  vm.runInNewContext(read('SpaceCraft Alterego/prototype-3/data/hl_catalogue.js'), { window: win })
  return win.HL_CATALOGUE
}

export const hasModules = (rel) => existsSync(P(rel, 'node_modules'))

// The release gate's throwaway world: the apps the journey runs through, started on spare ports with temporary data, so
// a check can send, plan and look without touching the shared sandbox (:5280), SpaceCraft's libraries, Timeline's plans or
// anyone's open tabs. Started once per gate run, on first use, and stopped at the end.
//   sandbox     Homebook's ledger (ROSTER_MODE=sandbox), seeded as sandbox:baseline seeds it (journeys 02 to 04), serving
//               the sandbox pages from a fresh build when the gate made one (ROSTER_PAGES_DIR)
//   timeline    Timeline's server on that sandbox, with a copy of its data and no saved plans
//   library     a SpaceCraft library root (SC_LIBRARY_ROOT): a copy of the confirmed plans, no homes, no drawings
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { P, freePort, run, start, stop, waitFor } from '../lib.mjs'

export async function makeWorld({ pagesDir = null, log = () => {} } = {}) {
  const tmp = mkdtempSync(path.join(tmpdir(), 'protos-release-'))
  const children = []
  const quiet = (label, cmd, opts) => { const c = start(label, cmd, { ...opts, quiet: true }); children.push(c); return c }
  const up = async (child, url, ms) => {
    const exited = new Promise((res) => child.once('exit', () => res('exited')))
    const r = await Promise.race([waitFor(url, { ms }), exited])
    if (!r || r === 'exited') throw new Error(`${r === 'exited' ? 'it stopped' : 'no answer'} at ${url}\n${child.tail()}`)
  }
  const world = { tmp, sandbox: null, timeline: null, library: null, async stop() { await Promise.all(children.map((c) => stop(c))); rmSync(tmp, { recursive: true, force: true }) } }

  world.startSandbox = async () => {
    if (world.sandbox) return world.sandbox
    const port = await freePort(), url = `http://127.0.0.1:${port}`
    const env = { ROSTER_MODE: 'sandbox', PORT: String(port), ROSTER_DATA: path.join(tmp, 'pg'), ROSTER_CONTEXT: path.join(tmp, 'context'), ROSTER_SAVEPOINTS: path.join(tmp, 'savepoints'), ROSTER_POLL_FAST: '3600000', ...(pagesDir ? { ROSTER_PAGES_DIR: pagesDir } : {}) }
    const sb = quiet('sandbox', 'node src/index.js', { cwd: P('OMS Alterego/oms-console/server'), env })
    await up(sb, `${url}/api/health`, 90000)
    const b = await run('node scripts/sandbox-baseline.js', { cwd: P('OMS Alterego/oms-console/server'), env: { ROSTER_SANDBOX_LEDGER: url } })
    if (b.code !== 0) throw new Error(`sandbox:baseline failed:\n${b.out.split('\n').slice(-12).join('\n')}`)
    log(`throwaway sandbox ${url}`)
    return (world.sandbox = url)
  }

  world.startTimeline = async () => {
    if (world.timeline) return world.timeline
    const sb = await world.startSandbox()
    const port = await freePort(), url = `http://127.0.0.1:${port}`, data = path.join(tmp, 'timeline-data')
    cpSync(P('Timeline Alterego/server/data'), data, { recursive: true, filter: (f) => !/plans\.json$|assumptions\.local\.json$/.test(f) })
    writeFileSync(path.join(data, 'plans.json'), '[]\n')
    const tl = quiet('timeline', 'node src/index.js', { cwd: P('Timeline Alterego/server'), env: { PORT: String(port), DATA_DIR: data, ROSTER_LEDGER: sb } })
    await up(tl, `${url}/api/health`, 30000)
    log(`throwaway Timeline ${url}`)
    return (world.timeline = url)
  }

  world.makeLibrary = () => {
    if (world.library) return world.library
    const root = path.join(tmp, 'spacecraft')
    cpSync(P('SpaceCraft Alterego/spacecraft-plans'), path.join(root, 'spacecraft-plans'), { recursive: true })
    for (const d of ['spacecraft-homes', 'spacecraft-drawings']) mkdirSync(path.join(root, d), { recursive: true })
    return (world.library = root)
  }

  // a SpaceCraft server on the throwaway library (serve-spacecraft.py: SC_LIBRARY_ROOT, its own port)
  // appRoot: another copy of prototype-3 to serve (a candidate catalogue's)
  world.startSpaceCraft = async ({ appRoot = null } = {}) => {
    if (world.spacecraft) return world.spacecraft
    const root = world.makeLibrary(), port = await freePort(), url = `http://127.0.0.1:${port}`
    const sc = quiet('spacecraft', `python3 serve-spacecraft.py ${port}`, { cwd: P('SpaceCraft Alterego'), env: { SC_LIBRARY_ROOT: root, ...(appRoot ? { SC_APP_ROOT: appRoot } : {}) } })
    await up(sc, `${url}/api/homes`, 20000)
    log(`throwaway SpaceCraft ${url} (library ${root})`)
    return (world.spacecraft = url)
  }

  return world
}

/** JSON over HTTP: { status, ok, json, text } */
export async function http(method, url, body) {
  const r = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await r.text()
  let json = null
  try { json = JSON.parse(text) } catch {}
  return { status: r.status, ok: r.ok, json, text }
}

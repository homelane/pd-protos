// npm run play: play a test home's journey one step at a time, across the apps, and take it back.
//   npm run play                             the journeys with a script, and where each one stands
//   npm run play -- 02                       its steps: done, next, to come
//   npm run play -- 02 next                  the next step, played for you through the doors its app uses
//   npm run play -- 02 next --live           the next step, done by you in its app; the player waits until it lands
//   npm run play -- 02 to <step>             every step up to and including <step>
//   npm run play -- 02 back                  take the last step back, in every app
//   npm run play -- 02 reset                 back to before the first step
// A journey's script is tools/journeys/<NN>.mjs. Each step names who does it and in which app, how to do it live, what
// the record shows once it is done, and how to play it. Before each step the player saves every journey (npm run
// journey -- save play-NN-<step>), so back and reset are the journey tool's reset: the home's Roster events, its
// SpaceCraft homes and what they taught plans, and Timeline's plans go back, and nothing else moves.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { P, SHARED_LEDGER, bold, dim, green, mark, yellow } from './lib.mjs'

const LEDGER = process.env.JOURNEY_LEDGER || SHARED_LEDGER
const args = process.argv.slice(2)
const flag = (f) => args.includes(f)
const words = args.filter((a) => !a.startsWith('--'))
const fail = (msg) => {
  console.log(`${mark.fail} ${msg}`)
  process.exit(1)
}
const nn = (s) => (/^\d{1,2}$/.test(s) ? String(s).padStart(2, '0') : /^Ben-T-30200000(\d\d)$/.test(s) ? s.slice(-2) : null)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function api(method, p, body) {
  let r
  try {
    r = await fetch(`${LEDGER}${p}`, body === undefined ? { method } : { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  } catch {
    fail(`Roster's sandbox is not answering at ${LEDGER}. Start it: npm run up -- sandbox`)
  }
  return { status: r.status, ok: r.ok, json: await r.json().catch(() => ({})) }
}
const journeyTool = (...a) => execFileSync(process.execPath, [P('tools/journey.mjs'), ...a, '--yes'], { encoding: 'utf8', env: process.env })

// what a step's code gets: the home, the sandbox's day, and the doors the apps use
function context(script) {
  const id = script.id
  const ctx = {
    id,
    api,
    async home() {
      const r = await api('GET', `/api/orders/${encodeURIComponent(id)}?full=1`)
      return r.status === 200 && r.json && r.json.id ? r.json : null
    },
    async today() {
      return (await api('GET', '/api/clock')).json.today
    },
    /** move the sandbox's day forward to `iso` (never back) */
    async dayTo(iso) {
      const t = await ctx.today()
      if (iso > t) await api('POST', '/api/clock', { today: iso })
      return ctx.today()
    },
    async daysOn(n) {
      const t = new Date(`${await ctx.today()}T12:00:00Z`)
      t.setUTCDate(t.getUTCDate() + n)
      return ctx.dayTo(t.toISOString().slice(0, 10))
    },
    /** an event as an app writes it; `at` is a time on the sandbox's day ("11:30") or a full timestamp */
    async event(type, data, { source, actor, at, id: eid } = {}) {
      const day = await ctx.today()
      const when = !at ? undefined : /^\d\d:\d\d$/.test(at) ? `${day}T${at}:00` : at
      const r = await api('POST', '/api/events', { orderId: id, source, event: { ...(eid ? { id: eid } : {}), type, ...(when ? { at: when } : {}), actor: actor || `sys:${source}`, data } })
      if (!r.json.ok) fail(`${type} was refused: ${r.json.reason || r.status}`)
      return r.json
    },
    /** a person's edit through Roster's door (the same one its screens use) */
    async edit(actionId, params, actor, source) {
      const r = await api('POST', '/api/events', { orderId: id, actionId, params, actor, source })
      if (!r.json.ok) fail(`${actionId} was refused: ${r.json.reason || r.status}`)
      return r.json
    },
    /** a file filed by an app (bytes from disk) */
    async file(fromPath, meta) {
      const data = readFileSync(fromPath).toString('base64')
      const r = await api('POST', '/api/files', { orderId: id, data, ...meta })
      if (!r.json.ok) fail(`${meta.name} was refused: ${r.json.reason || r.status}`)
      return r.json
    },
    fixture: (rel) => path.join(P('tools/journeys'), rel),
    has: (rel) => existsSync(path.join(P('tools/journeys'), rel)),
  }
  return ctx
}

async function load(n) {
  const f = P(`tools/journeys/${n}.mjs`)
  if (!existsSync(f)) fail(`No script for journey ${n} (tools/journeys/${n}.mjs).`)
  return (await import(pathToFileURL(f).href)).default
}
async function where(script, ctx) {
  const s = await ctx.home()
  const done = []
  for (const st of script.steps) done.push(s ? !!(await st.done(s, ctx)) : false)
  // a step counts as done only when every step before it is done too
  let next = done.findIndex((d) => !d)
  if (next < 0) next = script.steps.length
  return { s, next }
}
function show(script, next) {
  console.log(`\n${bold(script.id)} · ${script.title}\n`)
  let act = null
  script.steps.forEach((st, i) => {
    if (st.act !== act) {
      act = st.act
      console.log(`  ${bold(act)}`)
    }
    const m = i < next ? green('✓') : i === next ? yellow('▶') : dim('·')
    const ready = st.ready === false ? dim(' (not ready yet)') : ''
    console.log(`  ${m} ${String(i + 1).padStart(2)}. ${i < next ? st.title : i === next ? bold(st.title) : dim(st.title)}  ${dim(`${st.who}, ${st.app}`)}${ready}`)
  })
  if (next < script.steps.length) {
    const st = script.steps[next]
    console.log(`\n  Next: ${bold(st.title)}`)
    if (st.live) console.log(`  Live: ${st.live.how}${st.live.url ? `\n        ${st.live.url}` : ''}`)
    console.log(`  Or:   npm run play -- ${script.n} next`)
  } else console.log(`\n  ${green('Every step is done.')}`)
  console.log('')
}

async function playStep(script, ctx, i, live) {
  const st = script.steps[i]
  if (st.ready === false) fail(`"${st.title}" is not ready yet: ${st.why || 'its content is still being made'}.`)
  journeyTool('save', `play-${script.n}-${String(i + 1).padStart(2, '0')}-${st.id}`)
  console.log(`${mark.pass} Saved: play-${script.n}-${String(i + 1).padStart(2, '0')}-${st.id} (back comes here)`)
  if (live) {
    console.log(`\n  ${bold(st.title)} · ${st.who} in ${st.app}\n  ${st.live ? st.live.how : 'Do it in the app.'}${st.live && st.live.url ? `\n  ${st.live.url}` : ''}\n  Waiting for it to land on the record (Ctrl-C to stop)…`)
    for (;;) {
      const s = await ctx.home()
      if (s && (await st.done(s, ctx))) break
      await sleep(2000)
    }
  } else {
    try {
      await st.play(ctx)
    } catch (e) {
      fail(`"${st.title}" could not be played: ${e.message}. Back takes it back: npm run play -- ${script.n} back`)
    }
    await sleep(600)
    const s = await ctx.home()
    if (!s || !(await st.done(s, ctx))) fail(`"${st.title}" was played but the record doesn't show it yet.`)
  }
  console.log(`${mark.pass} ${st.title}`)
}

async function main() {
  const [first, cmd, arg] = words
  if (!first) {
    const files = (await import('node:fs')).readdirSync(P('tools/journeys')).filter((f) => /^\d\d\.mjs$/.test(f))
    for (const f of files) {
      const n = f.slice(0, 2)
      const script = { ...(await load(n)), n }
      const { next } = await where(script, context(script))
      console.log(`${bold(script.id)} · ${script.title} · ${next}/${script.steps.length} steps done${next < script.steps.length ? ` · next: ${script.steps[next].title}` : ''}`)
    }
    return
  }
  const n = nn(first)
  if (!n) fail(`Name a journey: 02 or Ben-T-3020000002.`)
  const script = { ...(await load(n)), n }
  const ctx = context(script)
  const at = await where(script, ctx)
  if (!cmd) return show(script, at.next)
  if (cmd === 'next') {
    if (at.next >= script.steps.length) return show(script, at.next)
    await playStep(script, ctx, at.next, flag('--live'))
    return show(script, (await where(script, ctx)).next)
  }
  if (cmd === 'to') {
    const target = script.steps.findIndex((st) => st.id === arg || String(script.steps.indexOf(st) + 1) === arg)
    if (target < 0) fail(`No step "${arg}". Steps: ${script.steps.map((s) => s.id).join(', ')}`)
    for (let i = at.next; i <= target; i++) await playStep(script, ctx, i, false)
    return show(script, (await where(script, ctx)).next)
  }
  if (cmd === 'back' || cmd === 'reset') {
    const i = cmd === 'reset' ? 0 : at.next - 1
    if (i < 0) return show(script, at.next)
    const name = `play-${n}-${String(i + 1).padStart(2, '0')}-${script.steps[i].id}`
    const points = (await api('GET', '/api/savepoints')).json.savepoints || []
    if (!points.some((p) => p.name === name)) fail(`No save point ${name}: that step wasn't played by the player, so it can't be taken back here. npm run journey lists the save points.`)
    console.log(journeyTool('reset', n, '--to', name).trim())
    return show(script, (await where(script, ctx)).next)
  }
  fail(`Unknown: ${cmd}. Use next, next --live, to <step>, back or reset.`)
}
main()

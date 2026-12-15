// What journey scripts share: a conversation filed the way the Recorder files it. The meeting goes on the ledger as
// meeting.transcribed, then its whole transcript as a file about that meeting, laid out as
// OMS Alterego/oms-console/server/scripts/attach-files.js lays them out: a header from the ledger, then every turn
// with the time it starts, spread through the meeting.
import { readFileSync } from 'node:fs'

const TITLE = {
  first_call: 'First call',
  design_session: 'Design session',
  alignment: 'Alignment session',
  measurement: 'Site measurement',
  masking: 'Masking',
  sign_off: 'Design sign-off',
  kom: 'Kick-off at site',
  check_in: 'Check-in',
}
const ROLE = {
  customer: 'the customer',
  inside_sales: 'inside sales',
  designer_1: 'the designer',
  community_manager: 'the community manager',
  project_manager: 'the project manager',
  installation_manager: 'the installation manager',
  measurement_executive: 'the measurement executive',
}
const MODE = { call: 'phone call', in_person: 'in person', video: 'video call' }
const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const longDay = (d) =>
  new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })

/** a meeting and its whole transcript, as the Recorder (or InsitePro, for site people) files them */
export async function conversation(ctx, { kind, file, at, mode, minutes, participants, excerpt, themes = [], mood = 'engaged', linkedTask }) {
  const text = readFileSync(ctx.fixture(file), 'utf8')
  const turns = text
    .split(/\n\s*\n/)
    .map((t) => t.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  const words = turns.map((t) => t.split(' ').length)
  const total = words.reduce((a, b) => a + b, 0)
  const mins = minutes || Math.max(3, Math.round(total / (mode === 'call' ? 140 : 125)))
  const m = await ctx.event(
    'meeting.transcribed',
    { kind, mode, mood, themes, excerpt, durationMin: mins, participants, ...(linkedTask ? { linkedTask } : {}) },
    { source: 'recorder', actor: 'sys:asr', at }
  )
  let pos = 0
  const lines = turns.map((t, i) => {
    const line = `[${mmss((pos / total) * mins * 60)}] ${t}`
    pos += words[i]
    return line
  })
  const day = String(m.event.at).slice(0, 10)
  const head = [
    `${TITLE[kind] || kind} · ${ctx.id}`,
    `${longDay(m.event.at)} · ${MODE[mode] || mode} · ${mins} minutes`,
    `Who: ${participants.map((r) => ROLE[r] || r.replace(/_/g, ' ')).join(', ')}`,
    'The whole conversation, turn by turn. Synthetic: written for the test home; no real customer.',
  ]
  const site = participants.some((r) => r === 'project_manager' || r === 'installation_manager' || r === 'measurement_executive')
  const r = await ctx.api('POST', '/api/files', {
    orderId: ctx.id,
    name: `${ctx.id} · ${TITLE[kind] || kind}, ${day} (transcript).txt`,
    kind: 'transcript',
    mime: 'text/plain',
    source: site ? 'insitepro' : 'recorder',
    at: new Date(new Date(m.event.at).getTime() + 60000).toISOString(),
    about: { type: 'meeting', eid: m.event.id },
    note: `${mins} minutes, ${total.toLocaleString('en-IN')} words`,
    data: Buffer.from(`${head.join('\n')}\n\n${lines.join('\n\n')}\n`, 'utf8').toString('base64'),
  })
  if (!r.json.ok) throw new Error(`the transcript was refused: ${r.json.reason || r.status}`)
  return m.event
}

// ---- SpaceCraft's steps: queued on its server (serve-spacecraft.py, /api/journey/*) and carried out on screen by the
// open SpaceCraft tab (js/journey.js), so even a played step happens where people can see it.
const SPACECRAFT = process.env.SPACECRAFT_URL || 'http://127.0.0.1:5199'
const pause = (ms) => new Promise((r) => setTimeout(r, ms))
export async function spacecraft(step, args = {}, { timeoutMs = 240000 } = {}) {
  const q = await fetch(`${SPACECRAFT}/api/journey/do`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ step, args, mode: 'auto' }) })
    .then((x) => x.json())
    .catch(() => null)
  if (!q || !q.ok) throw new Error(`SpaceCraft isn't answering at ${SPACECRAFT}: start it with npm run up`)
  const t0 = Date.now()
  for (;;) {
    await pause(800)
    const s = await fetch(`${SPACECRAFT}/api/journey/result?id=${q.id}`)
      .then((x) => x.json())
      .catch(() => null)
    if (s && s.status === 'no-tab') throw new Error('open SpaceCraft in a browser tab (http://localhost:5199/editor.html); it carries out the step on screen')
    if (s && s.status === 'done') {
      if (!s.ok) throw new Error(`SpaceCraft refused "${step}": ${s.error || 'no reason given'}`)
      return s.result || {}
    }
    if (Date.now() - t0 > timeoutMs) throw new Error(`SpaceCraft took more than ${Math.round(timeoutMs / 60000)} minutes over "${step}"`)
  }
}

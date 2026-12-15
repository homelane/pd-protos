// The sandbox: Roster's ledger run on the test journeys alone (ROSTER_MODE=sandbox, port 5280, its own
// store). What it adds to the ledger service:
//   the clock      one day for every app; moving it re-derives every home and tells every screen
//   live push      every event sent to every open screen as it lands (server-sent events)
//   a front door   the website creates a new home under the next free test ID
//   save points    the whole store saved under a name and restored, so a demo can be rewound
//   the launcher   the presenter's page, and the sandbox builds of Roster, InsitePro, the vendor app and the customer page;
//                  the site flow (/siteflow) plays a home's site work with InsitePro and the vendor app side by side
// Within a run the ledger stays append-only. Restoring a save point is a sandbox feature, never a production one.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DB, BUS, appendRaw, loadLive } from './book.js'
import { loadAdopted } from './context.js'
import { SANDBOX, clockToday, setClock, resetDb } from '../../src/lib/api.js'
import { TESTSET, isTestHome, nextTestId } from '../../src/data/testset.js'
import { TASKS, ROLE_BY_ID } from '../../src/model/vocab.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const SAVE_DIR = process.env.ROSTER_SAVEPOINTS || path.join(here, '..', 'data', 'sandbox', 'savepoints')
// ROSTER_PAGES_DIR: the sandbox pages from another build (Protos' release gate builds them fresh into a throwaway folder)
const BUILT = process.env.ROSTER_PAGES_DIR || path.join(here, '..', '..', 'preview')
const PAGES = {
  '/': path.join(here, '..', 'sandbox', 'launcher.html'),
  '/roster': path.join(BUILT, 'sandbox-roster.html'),
  '/insitepro': path.join(BUILT, 'sandbox-insitepro.html'),
  '/vendor': path.join(BUILT, 'sandbox-vendor.html'),
  '/siteflow': path.join(here, '..', 'sandbox', 'siteflow.html'),
  '/customer': path.join(BUILT, 'sandbox-customer.html'),
  '/recorder': path.join(here, '..', '..', '..', '..', 'Conversation Recorder', 'ConversationRecorder-prototype.html'),
}
const TABLES = ['events', 'core_rows', 'context_versions', 'sync_state']
const ISO = /^\d{4}-\d{2}-\d{2}$/
const plusDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

async function saveClock(db) {
  await db.query(`insert into sync_state (key, value) values ('clock', $1) on conflict (key) do update set value = excluded.value`, [
    JSON.stringify({ today: clockToday() }),
  ])
}
async function loadClock(db) {
  const r = (await db.query(`select value from sync_state where key = 'clock'`)).rows[0]
  if (r && r.value && r.value.today) setClock(r.value.today)
}
async function liveHomeIds(db) {
  return (await db.query('select distinct order_id from events')).rows.map((x) => x.order_id)
}
// The next thing to happen on a home: the first open task after the furthest one done, with the role that owns it.
function nextStep(s) {
  let last = -1
  TASKS.forEach((x, i) => {
    if (s.tasks[x.id] && s.tasks[x.id].actual) last = i
  })
  const t = TASKS.slice(last + 1).find((x) => s.tasks[x.id] && !s.tasks[x.id].actual)
  if (!t) return null
  const x = s.tasks[t.id]
  const due = x.expected || x.planned || null
  return { task: t.id, label: t.label, role: t.owner, roleLabel: (ROLE_BY_ID[t.owner] || { label: t.owner }).label, due }
}
// What a home is worth: the booked value, or before booking the latest quote, ex GST.
const worth = (s) => {
  if (s.value) return { value: s.value, basis: 'booked' }
  const q = (s.artefacts && s.artefacts.quotes) || []
  return q.length ? { value: q[q.length - 1].value || null, basis: `quote v${q[q.length - 1].version}` } : { value: null, basis: null }
}

export async function registerSandbox(app, db) {
  if (SANDBOX) await loadClock(db)

  // ---- live push: one stream per open screen
  app.get('/api/stream', (req, reply) => {
    reply.hijack()
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*',
    })
    const send = (x) => reply.raw.write(`data: ${JSON.stringify(x)}\n\n`)
    send({ kind: 'hello', today: clockToday(), sandbox: SANDBOX })
    BUS.on('push', send)
    const beat = setInterval(() => reply.raw.write(': beat\n\n'), 25000)
    req.raw.on('close', () => {
      clearInterval(beat)
      BUS.off('push', send)
    })
  })

  // ---- the clock
  app.get('/api/clock', async () => ({ today: clockToday(), sandbox: SANDBOX }))
  app.post('/api/clock', async (req, reply) => {
    if (!SANDBOX) return reply.code(409).send({ ok: false, reason: 'The clock moves only in the sandbox.' })
    const b = req.body || {}
    const to = b.today ? String(b.today) : Number.isFinite(Number(b.advanceDays)) ? plusDays(clockToday(), Number(b.advanceDays)) : null
    if (!to || !ISO.test(to)) return reply.code(422).send({ ok: false, reason: 'Send today as YYYY-MM-DD, or advanceDays.' })
    if (to < clockToday() && !b.backwards)
      return reply.code(422).send({ ok: false, reason: 'The clock moves forward; restore a save point to go back.' })
    setClock(to)
    await saveClock(db)
    BUS.emit('push', { kind: 'clock', today: to })
    return { ok: true, today: to }
  })

  // ---- the front door: a website lead becomes a home under the next free test ID
  app.post('/api/homes', async (req, reply) => {
    const b = req.body || {}
    const taken = (await liveHomeIds(db)).filter(isTestHome)
    const id = nextTestId(taken)
    if (!id) return reply.code(409).send({ ok: false, reason: 'The test series is full.' })
    const brief = b.brief && typeof b.brief === 'object' ? b.brief : {}
    const city = b.city || 'Bengaluru'
    const created = await appendRaw(db, {
      orderId: id,
      source: b.source || 'website',
      event: {
        id: `${id}-web-lead`,
        type: 'order.created',
        actor: 'sys:website',
        data: {
          customerId: id,
          orderId: `8629${id.slice(-7)}`,
          brand: 'homelane',
          customer: { name: id, phone: b.phone || null, email: `${id.toLowerCase()}@example.com`, whatsapp: !!b.whatsapp },
          site: {
            project: 'Test site',
            address: `Test site, ${city}`,
            city,
            pincode: '',
            propertyType: b.homeType || 'Apartment',
            config: brief.config || null,
            sqft: b.sqft || null,
          },
          obShowroom: b.studio || 'HomeLane HSR Layout',
          installShowroom: b.studio || 'HomeLane HSR Layout',
          lead: {
            source: 'Website',
            signUpSource: 'Estimate Flow',
            enquiryAt: clockToday(),
            page: b.page || null,
            aiReferral: b.ai || null,
          },
          spacecraft: { option: true, type: 'Pro' },
          customerType: 'Homelane Customer',
          orderType: 'New',
        },
      },
    })
    if (!created.ok) return reply.code(422).send(created)
    if (Object.keys(brief).length)
      await appendRaw(db, {
        orderId: id,
        source: b.source || 'website',
        event: {
          id: `${id}-web-brief`,
          type: 'customer.persona_updated',
          actor: 'sys:website',
          data: {
            from: 'website',
            grade: brief.signals && brief.signals.grade,
            mustHave: (brief.signals && brief.signals.mustHaves) || [],
            wants: (brief.signals && brief.signals.wants) || [],
            mix: brief.persona || null,
            situation: brief.situation || null,
            moveIn: brief.moveIn || null,
            keys: brief.keys || null,
            likedDesigns: brief.likedDesigns || [],
          },
        },
      })
    return { ok: true, id }
  })

  // ---- the journeys, as the launcher shows them
  app.get('/api/sandbox/journeys', async () => {
    const live = (await liveHomeIds(db)).filter(isTestHome)
    const ids = [...new Set([...TESTSET.map((t) => t.id), ...live])].sort()
    return {
      today: clockToday(),
      sandbox: SANDBOX,
      journeys: ids.map((id) => {
        const t = TESTSET.find((x) => x.id === id) || { id, journey: 'A new home', home: null, tier: null }
        const s = DB.book.byId[id]
        if (!s) return { ...t, exists: false }
        return {
          ...t,
          exists: true,
          status: s.statusLabel,
          config: s.site.config,
          sqft: s.site.sqft || null,
          value: worth(s).value,
          valueBasis: worth(s).basis,
          bookedAt: s.bookedAt || null,
          next: nextStep(s),
          events: DB.ledger.forOrder(id).length,
        }
      }),
    }
  })

  // ---- save points
  app.get('/api/savepoints', async () => {
    fs.mkdirSync(SAVE_DIR, { recursive: true })
    return {
      perHome: true, // restore takes { orderId } to put one test home back (npm run journey relies on this)
      savepoints: fs
        .readdirSync(SAVE_DIR)
        .filter((f) => f.endsWith('.json'))
        .map((f) => {
          const st = fs.statSync(path.join(SAVE_DIR, f))
          return { name: f.replace(/\.json$/, ''), savedAt: st.mtime, bytes: st.size }
        })
        .sort((a, b) => b.savedAt - a.savedAt),
    }
  })
  app.post('/api/savepoints', async (req, reply) => {
    if (!SANDBOX) return reply.code(409).send({ ok: false, reason: 'Save points are a sandbox feature.' })
    const name = String((req.body && req.body.name) || '')
      .trim()
      .replace(/[^\w\- ]+/g, '')
      .slice(0, 60)
    if (!name) return reply.code(422).send({ ok: false, reason: 'Name the save point.' })
    const data = { name, today: clockToday(), savedAt: new Date().toISOString(), tables: {} }
    for (const t of TABLES) data.tables[t] = (await db.query(`select * from ${t}`)).rows
    fs.mkdirSync(SAVE_DIR, { recursive: true })
    fs.writeFileSync(path.join(SAVE_DIR, `${name}.json`), JSON.stringify(data))
    return { ok: true, name, events: data.tables.events.length, today: data.today }
  })
  app.post('/api/savepoints/:name/restore', async (req, reply) => {
    if (!SANDBOX) return reply.code(409).send({ ok: false, reason: 'Save points are a sandbox feature.' })
    const file = path.join(SAVE_DIR, `${String(req.params.name).replace(/[^\w\- ]+/g, '')}.json`)
    if (!fs.existsSync(file)) return reply.code(404).send({ ok: false, reason: 'No such save point.' })
    const data = JSON.parse(fs.readFileSync(file, 'utf8'))
    const insert = async (tx, t, row) => {
      const cols = Object.keys(row)
      const vals = cols.map((c) => (row[c] !== null && typeof row[c] === 'object' ? JSON.stringify(row[c]) : row[c]))
      await tx.query(`insert into ${t} (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')})`, vals)
    }
    // One home only ({ orderId }): its events and core rows go back to the save point (none, if it came later).
    // Every other home, the clock and the adopted context stay as they are now.
    const orderId = req.body && req.body.orderId ? String(req.body.orderId) : null
    if (orderId) {
      if (!isTestHome(orderId)) return reply.code(422).send({ ok: false, reason: 'Only a test home (Ben-T-30200000NN) is restored on its own.' })
      const mine = (t) => (data.tables[t] || []).filter((r) => r.order_id === orderId)
      const day = clockToday()
      try {
        await db.transaction(async (tx) => {
          for (const t of ['events', 'core_rows']) {
            await tx.query(`delete from ${t} where order_id = $1`, [orderId])
            for (const row of mine(t)) await insert(tx, t, row)
          }
        })
      } catch (e) {
        return reply.code(409).send({ ok: false, reason: `Could not put ${orderId} back to "${data.name}": ${e.message}` })
      }
      resetDb()
      setClock(day)
      await loadLive(db)
      await loadClock(db)
      await loadAdopted(db)
      BUS.emit('push', { kind: 'reset', savepoint: data.name, orderId, today: clockToday() })
      return { ok: true, name: data.name, orderId, today: clockToday(), events: mine('events').length, homes: DB.book.orders.length }
    }
    await db.transaction(async (tx) => {
      for (const t of TABLES) await tx.query(`delete from ${t}`)
      for (const t of TABLES) for (const row of data.tables[t] || []) await insert(tx, t, row)
      await tx.query(`select setval(pg_get_serial_sequence('events', 'seq'), coalesce((select max(seq) from events), 0) + 1, false)`)
      await tx.query(`select setval(pg_get_serial_sequence('core_rows', 'seq'), coalesce((select max(seq) from core_rows), 0) + 1, false)`)
    })
    resetDb()
    setClock(data.today)
    await loadLive(db)
    await loadClock(db)
    await saveClock(db) // the restored day survives a restart
    await loadAdopted(db)
    BUS.emit('push', { kind: 'reset', savepoint: data.name, today: clockToday() })
    return { ok: true, name: data.name, today: clockToday(), homes: DB.book.orders.length }
  })

  // ---- the pages the sandbox serves
  for (const [route, file] of Object.entries(PAGES))
    app.get(route, async (req, reply) => {
      if (!fs.existsSync(file))
        return reply
          .code(404)
          .type('text/plain')
          .send(`Not built yet: ${path.basename(file)}. Run npm run bundles in oms-console.`)
      reply.type('text/html; charset=utf-8')
      return fs.readFileSync(file, 'utf8')
    })
}

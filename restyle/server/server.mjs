// Restyle's API on this Mac (127.0.0.1 only). The web app (web/, Next.js on :5292) reaches it through its /api rewrite.
//   npm start            (PORT, default 5291; needs .data/looks.json from `npm run looks`)
//
// GET  /api/health
// GET  /api/rooms                 rooms and their styles: id, name, words, sample pictures (no prompt, no catalogue data)
// GET  /api/sample/:room          a sample room photo to try without a photo of your own
// POST /api/restyle               { room, style, photo: base64 JPEG/PNG, device } -> { job }
// GET  /api/jobs/:id              { status: queued|working|done|failed, result, look, matches, mock }
// GET  /api/files/:kind/:name     result images, style samples and catalogue thumbnails, by opaque name only
//
// Uploads and results live in .data/ and are deleted after RESTYLE_KEEP_HOURS (24). Each device gets RESTYLE_DAILY_CAP
// restyles a day (20). Matches leave as { ref, kind, thumb } only: never a name, code or price.
import Fastify from 'fastify'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { SC, DATA, FLAT, PORT } from './paths.mjs'
import { provider } from './providers/index.mjs'

const KEEP_HOURS = +(process.env.RESTYLE_KEEP_HOURS || 24)
const DAILY_CAP = +(process.env.RESTYLE_DAILY_CAP || 20)
const MAX_BYTES = 10 * 1024 * 1024

export function build({ looksFile = path.join(DATA, 'looks.json'), logger = false } = {}) {
  if (!fs.existsSync(looksFile)) throw new Error(`No ${looksFile}: run \`npm run looks\` first.`)
  const looks = JSON.parse(fs.readFileSync(looksFile, 'utf8'))
  const styles = new Map(looks.rooms.flatMap((r) => r.styles.map((s) => [`${r.key}/${s.id}`, { ...s, room: r }])))
  const thumbs = new Map(looks.rooms.flatMap((r) => r.styles.flatMap((s) => s.matches.map((m) => [m.ref, path.join(SC, m.thumb)]))))
  const flatDir = path.join(SC, 'showroom/renders', looks.flat || FLAT)
  const dirs = { uploads: path.join(DATA, 'uploads'), results: path.join(DATA, 'results') }
  Object.values(dirs).forEach((d) => fs.mkdirSync(d, { recursive: true }))

  const jobs = new Map()
  const used = new Map() // device -> { day, n }
  const queue = []
  let running = 0
  const img = provider()

  const sampleUrl = (im) => `/api/files/look/${Buffer.from(im).toString('base64url')}`
  const publicStyle = (s) => ({ id: s.id, name: s.name, words: s.words, samples: s.samples.map(sampleUrl) })

  function sweep() {
    const cut = Date.now() - KEEP_HOURS * 3600e3
    for (const d of Object.values(dirs)) for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f)
      if (fs.statSync(p).mtimeMs < cut) fs.rmSync(p, { force: true })
    }
    for (const [id, j] of jobs) if (j.at < cut) jobs.delete(id)
  }
  sweep()
  const sweeper = setInterval(sweep, 3600e3)
  sweeper.unref()

  async function pump() {
    while (running < 2 && queue.length) {
      const job = queue.shift()
      running++
      job.status = 'working'
      ;(async () => {
        try {
          const photo = fs.readFileSync(path.join(dirs.uploads, job.id))
          const out = await img.restyle({ photo, style: job.style, room: job.style.room.name })
          fs.writeFileSync(path.join(dirs.results, `${job.id}.jpg`), out.image)
          Object.assign(job, { status: 'done', mock: out.mock })
        } catch (e) {
          Object.assign(job, { status: 'failed', error: 'We could not restyle this photo. Try another one.' })
          app.log.error(e)
        } finally {
          running--
          pump()
        }
      })()
    }
  }

  const app = Fastify({ logger, bodyLimit: Math.ceil(MAX_BYTES * 1.4) })

  app.get('/api/health', async () => ({ ok: true, provider: img.name, styles: styles.size, built: looks.built }))

  app.get('/api/rooms', async () => looks.rooms.map((r) => ({ key: r.key, name: r.name, styles: r.styles.map(publicStyle) })))

  app.get('/api/sample/:room', async (req, reply) => {
    const r = looks.rooms.find((x) => x.key === req.params.room)
    // the room drawn in another of its looks than the first one offered, so the change shows
    const s = r && r.styles[r.styles.length - 1]
    if (!s) return reply.code(404).send({ error: 'No such room.' })
    return reply.type('image/jpeg').send(fs.createReadStream(path.join(flatDir, s.samples[0])))
  })

  app.post('/api/restyle', async (req, reply) => {
    const { room, style, photo, device } = req.body || {}
    const s = styles.get(`${room}/${style}`)
    if (!s) return reply.code(400).send({ error: 'Pick a room and a style.' })
    if (typeof photo !== 'string' || !photo) return reply.code(400).send({ error: 'Add a photo of your room.' })
    const buf = Buffer.from(photo.replace(/^data:image\/\w+;base64,/, ''), 'base64')
    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8, isPng = buf.subarray(1, 4).toString() === 'PNG'
    if (!isJpeg && !isPng) return reply.code(400).send({ error: 'The photo must be a JPEG or PNG.' })
    if (buf.length > MAX_BYTES) return reply.code(413).send({ error: 'The photo is larger than 10 MB.' })
    const dev = String(device || req.ip).slice(0, 64), day = new Date().toISOString().slice(0, 10)
    const u = used.get(dev)?.day === day ? used.get(dev) : { day, n: 0 }
    if (u.n >= DAILY_CAP) return reply.code(429).send({ error: `That is ${DAILY_CAP} restyles today. Come back tomorrow.` })
    used.set(dev, { day, n: u.n + 1 })
    const id = crypto.randomUUID()
    fs.writeFileSync(path.join(dirs.uploads, id), buf)
    const job = { id, status: 'queued', style: s, at: Date.now() }
    jobs.set(id, job)
    queue.push(job)
    pump()
    return { job: id, left: DAILY_CAP - u.n - 1 }
  })

  app.get('/api/jobs/:id', async (req, reply) => {
    const j = jobs.get(req.params.id)
    if (!j) return reply.code(404).send({ error: 'Not found, or older than a day.' })
    const out = { status: j.status, style: publicStyle(j.style) }
    if (j.status === 'failed') out.error = j.error
    if (j.status === 'done') Object.assign(out, {
      result: `/api/files/result/${j.id}.jpg`,
      mock: j.mock,
      matches: j.style.matches.map((m) => ({ ref: m.ref, kind: m.kind, thumb: `/api/files/thumb/${m.ref}` })),
    })
    return out
  })

  app.get('/api/files/:kind/:name', async (req, reply) => {
    const { kind, name } = req.params
    let file = null
    if (kind === 'result' && /^[0-9a-f-]{36}\.jpg$/.test(name)) file = path.join(dirs.results, name)
    if (kind === 'thumb') file = thumbs.get(name) || null
    if (kind === 'look') {
      const rel = Buffer.from(name, 'base64url').toString()
      const ok = looks.rooms.some((r) => r.styles.some((s) => s.samples.includes(rel)))
      if (ok) file = path.join(flatDir, rel)
    }
    if (!file || !fs.existsSync(file)) return reply.code(404).send({ error: 'Not here.' })
    const type = file.endsWith('.png') ? 'image/png' : file.endsWith('.svg') ? 'image/svg+xml' : 'image/jpeg'
    return reply.type(type).header('cache-control', kind === 'result' ? 'private, max-age=3600' : 'public, max-age=86400').send(fs.createReadStream(file))
  })

  app.addHook('onClose', async () => clearInterval(sweeper))
  return app
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = build({ logger: { level: 'info' } })
  app.listen({ port: PORT, host: '127.0.0.1' }).then(() => console.log(`restyle api on http://127.0.0.1:${PORT}`))
}

// The file store: the files kept with a home (a recording, a quote, a drawing, a cut list). The bytes sit in a
// folder under their SHA-256, so the same file is stored once and is never overwritten or deleted; the ledger holds
// a file.stored event per file, which is what lists it, names it and lets it be fetched. Restoring a save point
// takes the events back; the bytes stay where they are.
//   POST /api/files      { orderId, name, kind, mime, data (base64), source, about, note, at, id }
//   GET  /api/files/:sha  the bytes, by a file.stored event that names them (?download=1 to save)
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { DB, appendRaw } from './book.js'
import { DATA_DIR } from './db.js'

export const FILES_DIR = process.env.ROSTER_FILES || path.join(path.dirname(DATA_DIR), 'files')
const SHA = /^[0-9a-f]{64}$/
const EXT = {
  'application/pdf': '.pdf',
  'audio/mp4': '.m4a',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'text/csv': '.csv',
  'text/plain': '.txt',
  'text/html': '.html',
  'image/svg+xml': '.svg',
}
const blobPath = (sha, mime) => path.join(FILES_DIR, sha + (EXT[mime] || ''))

export function storeBytes(buf, mime) {
  const sha = crypto.createHash('sha256').update(buf).digest('hex')
  const p = blobPath(sha, mime)
  if (!fs.existsSync(p)) {
    fs.mkdirSync(FILES_DIR, { recursive: true })
    fs.writeFileSync(p, buf)
  }
  return sha
}

// the event that names a stored file: the latest one, on any home
function fileEvent(sha) {
  let hit = null
  for (const id of Object.keys(DB.book.byId))
    for (const e of DB.ledger.forOrder(id)) if (e.type === 'file.stored' && e.data && e.data.sha256 === sha) hit = e
  return hit
}

export function registerFiles(app, db) {
  app.post('/api/files', async (req, reply) => {
    const b = req.body || {}
    if (!b.orderId || !b.name || !b.mime || !b.data)
      return reply.code(422).send({ ok: false, reason: 'Send orderId, name, mime and data (base64).' })
    if (!DB.book.byId[b.orderId]) return reply.code(422).send({ ok: false, reason: 'no such home; a home starts with order.created' })
    const buf = Buffer.from(String(b.data), 'base64')
    if (!buf.length) return reply.code(422).send({ ok: false, reason: 'The file is empty.' })
    const sha = storeBytes(buf, b.mime)
    const r = await appendRaw(db, {
      orderId: b.orderId,
      source: b.source || 'app',
      event: {
        id: b.id || `${b.orderId}-file-${sha.slice(0, 12)}`,
        type: 'file.stored',
        at: b.at || undefined,
        actor: b.actor || undefined,
        data: {
          name: b.name,
          kind: b.kind || 'other',
          mime: b.mime,
          bytes: buf.length,
          sha256: sha,
          about: b.about || null,
          note: b.note || null,
        },
      },
    })
    if (!r.ok) return reply.code(422).send(r)
    return { ok: true, sha256: sha, bytes: buf.length, duplicate: r.duplicate || false, seq: r.seq || null, url: `/api/files/${sha}` }
  })

  app.get('/api/files/:sha', async (req, reply) => {
    const sha = String(req.params.sha)
    if (!SHA.test(sha)) return reply.code(404).send({ ok: false, reason: 'No such file.' })
    const e = fileEvent(sha)
    if (!e) return reply.code(404).send({ ok: false, reason: 'No file on the ledger has that ID.' })
    const p = blobPath(sha, e.data.mime)
    if (!fs.existsSync(p))
      return reply.code(404).send({ ok: false, reason: 'The ledger names this file, but its bytes are not in this store.' })
    const name = String(e.data.name)
    const ascii = name.replace(/[^\x20-\x7e]+/g, '-').replace(/["\\]/g, '')
    reply.header('Content-Type', e.data.mime)
    reply.header(
      'Content-Disposition',
      `${req.query.download ? 'attachment' : 'inline'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`
    )
    reply.header('Cache-Control', 'private, max-age=31536000, immutable')
    // a page or a drawing opens on its own, with no script and no reach into the ledger's origin
    if (/^(text\/html|image\/svg\+xml)/.test(e.data.mime))
      reply.header('Content-Security-Policy', "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'")
    return reply.send(fs.createReadStream(p))
  })
}

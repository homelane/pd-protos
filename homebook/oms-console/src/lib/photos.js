// Photo storage, local to this device. The ledger carries only photo ids; the bytes live in the
// browser's IndexedDB, compressed on capture. In production this is the same shape with an object
// store behind it: capture, compress, upload, keep the id on the event. Everything here is guarded so
// the model layer still runs in Node, where there is no camera and no database.
const DB_NAME = 'roster-photos',
  STORE = 'photos',
  MAX_EDGE = 1280,
  QUALITY = 0.82
const hasIdb = () => typeof indexedDB !== 'undefined'
let dbp = null
function db() {
  if (!hasIdb()) return Promise.reject(new Error('no storage'))
  if (dbp) return dbp
  dbp = new Promise((res, rej) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const s = req.result.createObjectStore(STORE, { keyPath: 'id' })
      s.createIndex('order', 'orderId')
    }
    req.onsuccess = () => res(req.result)
    req.onerror = () => rej(req.error)
  })
  return dbp
}
const tx = (mode, fn) =>
  db().then(
    (d) =>
      new Promise((res, rej) => {
        const t = d.transaction(STORE, mode)
        const r = fn(t.objectStore(STORE))
        t.oncomplete = () => res(r && 'result' in r ? r.result : r)
        t.onerror = () => rej(t.error)
      })
  )

// Shrink a capture to a phone‑friendly JPEG before it is stored or sent.
export async function compressImage(file) {
  if (typeof createImageBitmap === 'undefined' || typeof document === 'undefined') return { blob: file, w: null, h: null }
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * k),
    h = Math.round(bmp.height * k)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d').drawImage(bmp, 0, 0, w, h)
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', QUALITY))
  return { blob: blob || file, w, h }
}
const newId = () => `ph_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`

// Save one capture for a home: returns the id the event will carry.
export async function savePhoto(file, meta) {
  const { blob, w, h } = await compressImage(file)
  const rec = {
    id: newId(),
    orderId: meta.orderId,
    kind: meta.kind || null,
    at: new Date().toISOString(),
    by: meta.by || null,
    size: blob.size,
    w,
    h,
    type: blob.type || file.type,
    blob,
  }
  await tx('readwrite', (s) => s.put(rec))
  return rec
}
const urls = new Map()
export async function photoUrl(id) {
  if (urls.has(id)) return urls.get(id)
  const rec = await tx('readonly', (s) => s.get(id)).catch(() => null)
  if (!rec) return null
  const u = URL.createObjectURL(rec.blob)
  urls.set(id, u)
  return u
}
export async function photoMeta(id) {
  return tx('readonly', (s) => s.get(id))
    .then((r) => (r ? { id: r.id, at: r.at, size: r.size, w: r.w, h: r.h, kind: r.kind } : null))
    .catch(() => null)
}
export async function photosForOrder(orderId) {
  return tx('readonly', (s) => s.index('order').getAll(orderId))
    .then((l) => (l || []).map((r) => ({ id: r.id, at: r.at, size: r.size, kind: r.kind })))
    .catch(() => [])
}
export async function photoStats() {
  return tx('readonly', (s) => s.getAll())
    .then((l) => ({ count: (l || []).length, bytes: (l || []).reduce((a, r) => a + (r.size || 0), 0) }))
    .catch(() => ({ count: 0, bytes: 0 }))
}
export async function clearPhotos() {
  for (const u of urls.values()) URL.revokeObjectURL(u)
  urls.clear()
  return tx('readwrite', (s) => s.clear()).catch(() => null)
}
export const fmtBytes = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`)

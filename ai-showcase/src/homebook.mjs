// Homebook, the order ledger the other prototypes share: its sandbox on this machine (:5280, test journeys only). The
// showcase writes to one home there, journey 10 (Ben-T-3020000010, a synthetic family): the snag the family sends on
// WhatsApp, and a photo check's photo with the items it found missing or damaged. Homebook stamps each on its own day.
// Only this machine: a ledger anywhere else is refused here, and the outbound guard would refuse it too.
const LEDGER = (process.env.SHOWCASE_HOMEBOOK || 'http://127.0.0.1:5280').replace(/\/$/, '')
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(LEDGER)) throw new Error(`SHOWCASE_HOMEBOOK must be on this machine, not ${LEDGER}`)
export const HOME_ID = 'Ben-T-3020000010'
const id = encodeURIComponent(HOME_ID)

async function hb(p, body, ms = body ? 8000 : 2500) {
  const r = await fetch(LEDGER + p, { ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(ms) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || j.ok === false) throw new Error(j.reason || j.error || `Homebook answered ${r.status}`)
  return j
}
const home = () => hb(`/api/orders/${id}?full=1`)
const down = (e) => ({ recorded: false, why: /fetch failed|ECONNREFUSED|abort|timeout/i.test(e.message) ? 'Homebook is not running' : e.message })

/** Where to see the home in Homebook's own screens. */
export function links(pm) {
  return {
    homebook: `${LEDGER}/roster?brand=homelane&as=order_desk#/orders/${id}`,
    customer: `${LEDGER}/customer#/${id}`,
    insitepro: `${LEDGER}/insitepro?as=project_manager:${encodeURIComponent(pm || 'D. Pillai')}#/orders/${id}`,
    siteflow: `${LEDGER}/siteflow?home=${id}`,
  }
}

/** Is Homebook up, on which day, and where journey 10 stands. */
export async function status() {
  try {
    const [h, s] = await Promise.all([hb('/api/health'), home()])
    const pm = s.stakeholders?.project_manager?.name || null
    return { up: true, ledger: LEDGER, today: h.today, home: { id: HOME_ID, stage: s.statusLabel, snags: s.snags.length, items: s.itemRequests.length, pm }, links: links(pm) }
  } catch (e) { return { up: false, ledger: LEDGER, ...down(e), links: links() } }
}

const dataUrl = (u) => { const m = String(u || '').match(/^data:(image\/[a-z+.-]+);base64,(.+)$/); return m ? { mime: m[1], data: m[2] } : null }
const ext = (mime) => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }[mime] || 'img')

async function photo({ image, name, source, actor, about, note }) {
  const p = dataUrl(image)
  if (!p) return null
  const f = await hb('/api/files', { orderId: HOME_ID, name: `${HOME_ID} · ${name}.${ext(p.mime)}`, kind: 'photo', mime: p.mime, data: p.data, source, actor, about, note }, 15000)
  return f.sha256
}

// Homebook's snag types (OMS src/model/vocab.js SNAG_TYPES)
export const SNAG_TYPES = ['Damaged', 'Alignment', 'Not installed', 'Cleaning', 'Silicone application uneven or missing']

/** The family's snag, as the customer raised it on WhatsApp: a snag.raised event and the photo they sent. */
export async function raiseSnag({ room, unit, problem, type, image }) {
  try {
    const s = await home()
    const snagId = `S${s.snags.length + 1}`
    const r = await hb('/api/events', { orderId: HOME_ID, source: 'customer', event: {
      id: `${HOME_ID}-showcase-${snagId}-${Date.now()}`, type: 'snag.raised', actor: 'customer',
      data: { snagId, module: 'M0', product: unit || 'Not named yet', type: SNAG_TYPES.includes(type) ? type : 'Damaged', room, note: `${problem} (sent on WhatsApp with a photo; raised by the concierge)` },
    } })
    const sha = image ? await photo({ image, name: `${snagId} photo from WhatsApp`, source: 'customer', actor: 'customer', about: { eid: r.event.id, type: 'event', eventType: 'snag.raised' }, note: problem }) : null
    return { recorded: true, home: HOME_ID, snagId, day: String(r.event.at).slice(0, 10), photo: !!sha, links: links(s.stakeholders?.project_manager?.name) }
  } catch (e) { return down(e) }
}

/** A photo check from site or dispatch, as the project manager's InsitePro would send it: the photo, what it shows, and
 * an item request for each thing missing or damaged. */
export async function siteReport({ mode, room, image, result }) {
  try {
    const s = await home()
    const pm = s.stakeholders?.project_manager?.name || null
    const actor = 'role:project_manager'
    const what = mode === 'dispatch' ? 'Dispatch check' : 'Site check'
    const note = [`${what}, ${room}:`, result.for_the_customer || result.next_step, result.progress_pct != null ? `About ${result.progress_pct}% done.` : ''].filter(Boolean).join(' ')
    const sha = await photo({ image, name: `${what} photo (${room})`, source: 'insitepro', actor, about: { room, by: 'photo check' }, note })
    const ev = await hb('/api/events', { orderId: HOME_ID, source: 'insitepro', event: {
      id: `${HOME_ID}-showcase-photos-${Date.now()}`, type: 'photos.uploaded', actor,
      data: { kind: mode === 'dispatch' ? 'delivery' : 'installation', count: 1, photoIds: sha ? [sha] : [], note },
    } })
    const items = []
    const asks = [...(result.missing || []).map((t) => ({ type: 'missing', t })), ...(result.damaged || []).map((t) => ({ type: 'defective', t }))]
    let n = s.itemRequests.length
    for (const a of asks.slice(0, 6)) {
      const itemId = `IR-${++n}`
      await hb('/api/events', { orderId: HOME_ID, source: 'insitepro', event: {
        id: `${HOME_ID}-showcase-${itemId}-${Date.now()}`, type: 'items.requested', actor,
        data: { id: itemId, type: a.type, moduleId: room, part: a.t.slice(0, 80), qty: 1, note: `${a.t} (${what.toLowerCase()} from a photo, ${room})` },
      } })
      items.push({ id: itemId, type: a.type, part: a.t })
    }
    return { recorded: true, home: HOME_ID, day: String(ev.event.at).slice(0, 10), photo: !!sha, items, links: links(pm) }
  } catch (e) { return down(e) }
}

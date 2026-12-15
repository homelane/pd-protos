// npm run design-sync: keep the customer app in step with SpaceCraft. When a test home's design is saved in SpaceCraft
// and the edits settle, each of its options goes to Homebook the way SpaceCraft's own Send makes it (design and quote
// versions from the canvas's own code, run headless by the design engine), with the presentation and the quotation
// SpaceCraft builds (its buildDeckHTML and buildQuoteHTML), so the customer app shows what the designer has now.
// Journey 02 only for now (PD, 18 Oct 2026).
//   npm run design-sync                watch: sync now, then each time a saved design settles (Ctrl-C to stop)
//   npm run design-sync -- --once      sync once and stop
//   npm run design-sync -- --dry       say what it would send, send nothing
//   npm run design-sync -- --resend    send each unlocked option again as a new version, once: for when SpaceCraft
//                                      changes what a version carries (as when curtains became furnishings, 18 Oct)
//   npm run design-sync -- --from <file>   sync once from a saved copy of the home (say a journey save's), when
//                                      SpaceCraft's own file is mid-change; that file is only read, never written
//   DESIGN_SYNC_QUIET_S=20 npm run design-sync   settle sooner (default: a minute without a save)
//
// What it sends, per option:
//   changed since it was last sent      a new design and quote version, with its presentation and quotation
//   unchanged, but missing its papers   the presentation and quotation for the version already there
//   locked in SpaceCraft                nothing: a locked quotation goes by SpaceCraft's Send, with its BOM
// The 3D views can't be taken headless: the papers use the option's newest views on Homebook, and SpaceCraft's Send
// (or the next one) brings fresh ones and the plan. What was sent is kept in tools/.design-sync/<id>.json.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, statSync, watch, writeFileSync } from 'node:fs'
import { P, SHARED_LEDGER, bold, dim, green, mark, red, yellow } from './lib.mjs'

const LEDGER = process.env.DESIGN_SYNC_LEDGER || SHARED_LEDGER
const HOMES_DIR = P('SpaceCraft Alterego/spacecraft-homes')
// DESIGN_SYNC_STATE: where what was sent is kept (the release gate's throwaway run keeps it in its own folder)
const STATE_DIR = process.env.DESIGN_SYNC_STATE || P('tools/.design-sync')
// which SpaceCraft home is which Homebook test home (SpaceCraft's data/roster_ids.js pins 02 to tmp-open-kitchen)
const HOMES = [{ id: 'Ben-T-3020000002', home: 'tmp-open-kitchen' }]
// a saved design settles when SpaceCraft hasn't saved it again for this long: a designer's change, not every click
const QUIET_MS = (Number(process.env.DESIGN_SYNC_QUIET_S) || 60) * 1000
const ONCE = process.argv.includes('--once')
const DRY = process.argv.includes('--dry')
const RESEND = process.argv.includes('--resend')
const FROM = process.argv.includes('--from') ? process.argv[process.argv.indexOf('--from') + 1] : null

const say = (...a) => console.log(`${dim(new Date().toLocaleTimeString('en-IN', { hour12: false }))}`, ...a)
const inr = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`
const sha = (x) => createHash('sha1').update(JSON.stringify(x)).digest('hex').slice(0, 16)
const homeFile = (h) => FROM || `${HOMES_DIR}/${h.home}.json`
const stateFile = (h) => `${STATE_DIR}/${h.id}.json`
const readState = (h) => (existsSync(stateFile(h)) ? JSON.parse(readFileSync(stateFile(h), 'utf8')) : { options: {} })
const writeState = (h, s) => {
  mkdirSync(STATE_DIR, { recursive: true })
  writeFileSync(stateFile(h), JSON.stringify(s, null, 2))
}
const api = async (method, path, body) => {
  const r = await fetch(`${LEDGER}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  return r.headers.get('content-type')?.includes('json') ? r.json() : r.arrayBuffer()
}

// an option as SpaceCraft saved it: what it is and what it costs (a lock or a save alone doesn't change it)
// what makes a design: not params.briefStyles, which only records the brief it was styled from (SpaceCraft sets it when
// a brief changes, so that opening the home doesn't restyle it)
// nor each line's price (a saved design carries them since 22 Oct 2026, SpaceCraft js/kept_prices.js): the quote's list and
// payable say what it costs
const plainDesign = (d) => d && { ...d, priced: undefined, modules: (d.modules || []).map(({ price, ...m }) => m), skus: (d.skus || []).map(({ price, ...s }) => s) }
const sigOf = (o) => {
  const { briefStyles, ...params } = o.params || {}
  return sha([o.name, plainDesign(o.design), o.decor, params, (o.quote || {}).list, (o.quote || {}).payable])
}
const lockedOption = (rec) => {
  const L = (rec.locks || [])[(rec.locks || []).length - 1]
  return L && !L.unlockedAt && L.option ? L.option.id : null
}

// Homebook's side: each option's newest version (SpaceCraft's Send notes it "<option name> in SpaceCraft"), its quote
// as sent, and whether it has its presentation and quotation
async function homebookOf(id) {
  const evs = (await api('GET', '/api/events/live?since=0')).events.filter((e) => e.order_id === id)
  const quotes = evs.filter((e) => e.type === 'quote.version')
  const files = evs.filter((e) => e.type === 'file.stored').map((e) => e.data)
  const versionOf = (o) => {
    const d = evs.filter((e) => e.type === 'design.version' && String(e.data.note || '').startsWith(o.name)).pop()
    if (!d) return null
    const v = d.data.version
    const q = quotes.filter((e) => e.data.version === v).pop()
    const has = (kind, type) => files.some((f) => f.kind === kind && f.about && f.about.type === type && f.about.version === v)
    const views = files.filter((f) => f.kind === 'render' && f.about && f.about.version === v)
    const filed = { presentation: has('presentation', 'design'), quote: has('quote', 'quote') }
    return { version: v, payable: q && q.data.quote && q.data.quote.summary ? q.data.quote.summary.payable : null, papers: filed.presentation && filed.quote, filed, views: views.length }
  }
  // the newest 3D views of an option: its own version's, else the newest earlier version of the same option that has them
  const viewsOf = (o, upTo) => {
    const mine = evs.filter((e) => e.type === 'design.version' && String(e.data.note || '').startsWith(o.name) && e.data.version <= upTo).map((e) => e.data.version)
    for (const v of mine.sort((a, b) => b - a)) {
      const vs = files.filter((f) => f.kind === 'render' && f.about && f.about.version === v)
      if (vs.length) return { version: v, views: vs }
    }
    return { version: null, views: [] }
  }
  const next = Math.max(0, ...quotes.map((e) => e.data.version), ...evs.filter((e) => e.type === 'design.version').map((e) => e.data.version)) + 1
  return { versionOf, viewsOf, next }
}

// the 3D views as SpaceCraft's papers take them: { hero, <room key>: data URL, __rooms: [{ key, cap }] }
async function rendersOf(views) {
  const R = { __rooms: [] }
  for (const f of views) {
    const bytes = Buffer.from(await api('GET', `/api/files/${f.sha256}`))
    const key = f.about.view || 'hero'
    R[key] = `data:${f.mime};base64,${bytes.toString('base64')}`
    if (key !== 'hero') R.__rooms.push({ key, cap: f.about.cap || key })
  }
  return R
}

let engine = null
async function engineFor() {
  if (engine) return engine
  const { createEngine } = await import(P('SpaceCraft Alterego/engine/index.mjs'))
  engine = await createEngine()
  // the quotation at two levels (js/quote_summary.js: what the customer pays for, then every item), which the engine
  // leaves out headless: without it SpaceCraft's papers fall back to the detailed list alone
  if (engine.run('typeof SCQuote') === 'undefined') engine.run(readFileSync(P('SpaceCraft Alterego/prototype-3/js/quote_summary.js'), 'utf8'))
  return engine
}

// the designer the papers name: SpaceCraft's own customer, else Homebook's designer for the home (a home started as a
// temporary one has none saved). What the customer told us is SpaceCraft's: since 18 Oct its homes.js gives a temporary
// home with a Homebook ID that customer's own purpose, in the browser and headless alike.
async function customerOf(id) {
  const s = await api('GET', `/api/orders/${encodeURIComponent(id)}?full=1`)
  return { designer: (s.stakeholders && s.stakeholders.designer_1 && s.stakeholders.designer_1.name) || null }
}

// one option on the canvas, headless: the events SpaceCraft's Send makes, and its two papers
async function build(E, h, o, version, R, who0) {
  E.run(`(id => { if (SCOptions.active().id !== id) SCOptions.switchTo(id) })`)(o.id)
  // never another option's design under this one's name
  const on = E.run('SCOptions.active().id')
  if (on !== o.id) throw new Error(`SpaceCraft kept Option ${on} on the canvas instead of ${o.name}; nothing sent`)
  E.run(`(w => { const c = currentCustomer; if (c && w.designer && !c.designer) c.designer = w.designer })`)(who0 || {})
  const fc = E.run('RosterLink.fromCanvas()')
  const who = E.run(`(() => { const c = currentCustomer || {}, sf = c.salesforce || {}, site = (c.roster || {}).site || {};
    return { name: c.name || null, designer: c.designer || null, property: { name: sf.project || site.project || null, config: sf.config || site.config || null, city: sf.city || (c.roster || {}).city || 'Bengaluru' } } })()`)
  const events = E.run('(a => RosterLink.eventsFor(a))')({
    customerId: h.id,
    customerName: who.name,
    property: who.property,
    designer: who.designer,
    version,
    rooms: fc.rooms,
    totals: fc.totals,
    note: `${o.name} in SpaceCraft`,
  })
  // SpaceCraft's own summary, room by room (SCQuote.rooms(): each thing the customer gets as one line, its size, its list
  // price and what it is made of), with the quote: the customer app reads it first, the detail second
  const overview = E.run(`(() => (SCQuote.rooms() || []).map(r => ({ room: r.key, type: r.type || null, total: Math.round(r.total),
    lines: r.lines.map(L => ({ title: L.title, size: L.size || null, price: Math.round(L.price),
      parts: (L.parts || []).map(p => ({ name: p.n, count: p.counted ? p.count : null, price: Math.round(p.price) })) })) })))()`)
  // and the home decor services, which SCQuote.rooms() leaves out and the quote to Homebook files under one room: each
  // service once (quoteTotals().servicesBreakdown, engine/quote.js), how much of it, and the rooms it is in
  const svc = E.run(`(() => { const t = quoteTotals(), SV = window.SERVICES || {}, by = {}
    for (const x of ((t.servicesBreakdown || {}).items || [])) {
      const c = (by[x.cat] = by[x.cat] || { name: (SV[x.cat] || {}).n || x.cat, unit: x.unit || '', qty: 0, price: 0, rooms: {} })
      c.price += x.v; if (x.qty != null && (x.unit || '') === c.unit) c.qty += x.qty; c.rooms[x.lbl] = (c.rooms[x.lbl] || 0) + x.v }
    return Object.values(by) })()`)
  const services = svc
    .filter((c) => c.price > 0)
    .sort((a, b) => b.price - a.price)
    .map((c) => {
      const [, title = c.name, how = ''] = c.name.match(/^([^(]+?)\s*\((.+)\)$/) || []
      const rooms = Object.keys(c.rooms)
      const much = c.qty ? `${Math.round(c.qty).toLocaleString('en-IN')} ${c.unit}${c.unit === 'point' && Math.round(c.qty) !== 1 ? 's' : ''}` : ''
      return {
        title: title.replace(/ & /g, ' and '),
        size: [how, much].filter(Boolean).join(' · ') || null,
        how: how || null, // what it is made of, and how much of it: the customer app puts the rooms between, counted
        much: much || null, // in its own names (a traced plan's "Bedroom 2" and "Bedroom-2" are one room to the customer)
        price: Math.round(c.price),
        parts: rooms.map((n) => ({ name: n, count: null, price: Math.round(c.rooms[n]) })),
      }
    })
  const total = services.reduce((a, s) => a + s.price, 0)
  // SpaceCraft's own, when it has one (SCQuote.overview(): the same, so its Send and this sync say the same thing)
  const own = E.run(`(() => (window.SCQuote && typeof SCQuote.overview === 'function' ? SCQuote.overview() : null))()`)
  for (const ev of events)
    if (ev.type === 'quote.version') ev.data.overview = own || { basis: 'list', from: 'spacecraft', rooms: overview, services: total ? { total, lines: services } : null }
  return { events, totals: fc.totals, overview, deck: E.run('(R => buildDeckHTML(R))')(R), quote: E.run('(R => buildQuoteHTML(null, R))')(R) }
}

// SpaceCraft's deck is a slide show its own script steps through. The customer app opens papers without scripts, so the
// customer's copy is laid out as the deck prints: every slide, one under another, 16:9 at the phone's width.
const READER = `<style>/* the customer app's copy: every slide, one under another */
html,body{height:auto;overflow:visible;background:#0e1013}
.slide{display:flex !important;position:relative;inset:auto;width:100%;height:auto;aspect-ratio:16/9;margin:0 0 6px}
.nav{display:none !important}</style>`
// and every size the deck sets in pixels becomes a share of the width, as drawn at 1200 px: on a laptop it is the deck
// as SpaceCraft draws it, on a phone each slide scales down whole, like a page, logo and labels with it
const toWidth = (css) => css.replace(/(-?\d+(?:\.\d+)?)px/g, (_, n) => `${(+n / 12).toFixed(3)}vw`)
const scaled = (html) =>
  html.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (_, a, css, b) => a + toWidth(css) + b).replace(/style="([^"]*)"/g, (_, css) => `style="${toWidth(css)}"`)
// SpaceCraft's papers point at its own files (src="assets/…"; its logo is embedded since 18 Oct): put any in the paper
const ASSETS = P('SpaceCraft Alterego/prototype-3')
const MIME = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' }
const whole = (html) =>
  html.replace(/src="(assets\/[^"]+)"/g, (m, rel) => {
    const f = `${ASSETS}/${rel}`, ext = rel.split('.').pop().toLowerCase()
    return existsSync(f) && MIME[ext] ? `src="data:${MIME[ext]};base64,${readFileSync(f).toString('base64')}"` : m
  })
const readable = (html) => {
  const h = scaled(html)
  return h.includes('</head>') ? h.replace('</head>', `${READER}</head>`) : READER + h
}

async function filePapers(id, o, version, papers, from, filed = {}) {
  const label = o.name
  // a paper per version: Homebook names a file by its bytes, so the same deck for a new version (the design unchanged,
  // the quote format changed) would otherwise count as filed already and the version go without its presentation
  const put = (name, kind, type, html, note) =>
    api('POST', '/api/files', {
      orderId: id,
      id: `${id}-file-v${version}-${kind}-${sha(html)}`,
      name,
      kind,
      mime: 'text/html',
      source: 'spacecraft',
      about: { type, version },
      note,
      data: Buffer.from(html, 'utf8').toString('base64'),
    })
  const views = from ? `, with the 3D views of v${from}` : ''
  // only what the version is missing: a quotation already filed for it stays the one
  const done = { ok: true }
  const a = filed.presentation ? done : await put(`${id} · Design v${version}, ${label} (presentation).html`, 'presentation', 'design', whole(readable(papers.deck)), `SpaceCraft's presentation of ${label}${views}`)
  const b = filed.quote ? done : await put(`${id} · Quote v${version}, ${label}.html`, 'quote', 'quote', whole(papers.quote), `SpaceCraft's quotation for ${label}: ${inr(papers.totals.payable)} incl GST`)
  if (!a.ok || !b.ok) throw new Error(`Homebook refused a paper: ${a.reason || b.reason}`)
}

async function syncHome(h) {
  if (!existsSync(homeFile(h))) return say(mark.warn, `${h.id}: no SpaceCraft home ${h.home}`)
  const rec = JSON.parse(readFileSync(homeFile(h), 'utf8'))
  const health = await api('GET', '/api/health').catch(() => null)
  if (!health || !health.ok) return say(mark.warn, `Homebook isn't running at ${LEDGER}: nothing sent (start it with npm run up)`)
  const state = readState(h)
  const hb = await homebookOf(h.id)
  const locked = lockedOption(rec)
  let E = null
  let sent = 0
  // an option sent before that SpaceCraft no longer has: say so; Homebook keeps what it was sent (nothing is taken back)
  for (const id of Object.keys(state.options)) {
    if (!(rec.options || []).some((o) => o.id === id)) say(mark.warn, yellow(`${h.id}: option ${id} is no longer in SpaceCraft's saved home; Homebook keeps v${state.options[id].version}`))
  }
  for (const o of rec.options || []) {
    const sig = sigOf(o)
    // never an empty design: an option with no units, or no price, is a save in progress or a fault, not a design
    const units = ((o.design || {}).modules || []).length
    if (!units || !(o.quote || {}).payable) {
      say(mark.warn, yellow(`${h.id} ${o.name}: saved with ${units} units and ${(o.quote || {}).payable ? inr(o.quote.payable) : 'no price'}; not sent`))
      continue
    }
    const have = hb.versionOf(o)
    const known = state.options[o.id]
    // in step: what was last sent is what SpaceCraft has. With no record yet, or when SpaceCraft's own Send has put a newer
    // version there since, the price Homebook holds for it is SpaceCraft's.
    const priced = !!(have && have.payable === (o.quote || {}).payable)
    let same = known && !(have && have.version > known.version) ? known.sig === sig && !!have : priced
    if (RESEND) same = false
    if (locked === o.id) {
      say(mark.skip, `${h.id} ${o.name}: locked in SpaceCraft; its Send takes it to Homebook, with the BOM`)
      continue
    }
    // SpaceCraft won't put another option on the canvas while a quotation is locked (options.js switchTo)
    if (locked) {
      say(mark.skip, `${h.id} ${o.name}: Option ${locked} is locked, so SpaceCraft keeps it on the canvas; this one waits until it is unlocked`)
      continue
    }
    if (same && have.papers) {
      if (!known) state.options[o.id] = { sig, version: have.version, at: new Date().toISOString() }
      continue
    }
    let version = same ? have.version : hb.next + sent
    const shots = hb.viewsOf(o, version)
    const what = () => (same ? `v${version}: its presentation and quotation` : `new version v${version}${have ? ` (was v${have.version})` : ''}, with its presentation and quotation`)
    if (DRY) {
      say(dim('dry'), `${h.id} ${o.name}: ${what()}${shots.version ? `; 3D views of v${shots.version}` : '; no 3D views yet'}`)
      continue
    }
    E = E || (await engineFor())
    if (!E.__opened) {
      await E.open(rec)
      E.__opened = true
    }
    const R = await rendersOf(shots.views)
    const who0 = await customerOf(h.id)
    let b = await build(E, h, o, version, R, who0)
    if (!b.totals || !(b.totals.payable > 0)) {
      say(mark.warn, yellow(`${h.id} ${o.name}: SpaceCraft's engine prices it at ₹0; not sent`))
      continue
    }
    // papers must match their version: if SpaceCraft prices it differently today, it goes as a new version with its
    // papers. A saved option keeps the prices it was quoted at (PD, 22 Oct 2026), so a release alone doesn't move it; a
    // home saved before then is priced once on the release it opens on
    if (same && have.payable != null && b.totals.payable !== have.payable) {
      say(dim(`${h.id} ${o.name}: SpaceCraft prices it at ${inr(b.totals.payable)} today, v${version} says ${inr(have.payable)}: a new version`))
      same = false
      version = hb.next + sent
      b = await build(E, h, o, version, R, who0)
    }
    if (!same) {
      for (const ev of b.events) {
        const r = await api('POST', '/api/events', { orderId: h.id, event: ev, source: 'spacecraft' })
        if (!r.ok) throw new Error(`Homebook refused ${ev.type}: ${r.reason}`)
      }
      sent++
    }
    await filePapers(h.id, o, version, b, shots.version && shots.version !== version ? shots.version : null, same && have ? have.filed : {})
    state.options[o.id] = { sig, version, at: new Date().toISOString() }
    say(mark.pass, `${h.id} ${bold(o.name)}: ${what()}, ${inr(b.totals.payable)} all in`)
  }
  if (E) E.__opened = false
  if (!DRY) writeState(h, state)
  if (!sent && !E && !DRY) say(dim(`${h.id}: in step with SpaceCraft`))
}

// ---- run: once, or watch each home's saved file and sync when it settles
let busy = false
let again = false
let failed = false
async function syncAll() {
  if (busy) return (again = true)
  busy = true
  try {
    for (const h of HOMES) await syncHome(h)
  } catch (e) {
    failed = true
    say(mark.fail, red(e.message))
  } finally {
    busy = false
    if (again) {
      again = false
      await syncAll()
    }
  }
}

console.log(bold('Design sync: SpaceCraft → Homebook → the customer app'), dim(`(${HOMES.map((h) => `${h.id} ← ${FROM ? `${h.home}, from ${FROM}` : h.home}`).join(', ')})`))
if (FROM && (HOMES.length !== 1 || !existsSync(FROM))) {
  console.log(mark.fail, red(`--from needs one home and a file that exists: ${FROM}`))
  process.exit(1)
}
await syncAll()
if (ONCE || DRY || FROM || RESEND) process.exit(failed ? 1 : 0)
const seen = Object.fromEntries(HOMES.map((h) => [h.home, existsSync(homeFile(h)) ? statSync(homeFile(h)).mtimeMs : 0]))
let timer = null
const changed = (h) => {
  const m = existsSync(homeFile(h)) ? statSync(homeFile(h)).mtimeMs : 0
  if (m === seen[h.home]) return
  seen[h.home] = m
  clearTimeout(timer)
  timer = setTimeout(syncAll, QUIET_MS)
  say(dim(`${h.home} saved in SpaceCraft; sending when it settles (${QUIET_MS / 1000} s)`))
}
watch(HOMES_DIR, (_, f) => HOMES.filter((h) => f === `${h.home}.json`).forEach(changed))
setInterval(() => HOMES.forEach(changed), 5000) // in case the folder watcher misses a save
say(green('Watching.'), dim('Ctrl-C to stop.'))

// Catalogue coverage: is every live SKU in SKU Creator usable in SpaceCraft? (PD, 17 Oct 2026: "make sure that all of
// these items are actually going through, because this is what really makes the entire design complete")
//
//   npm run coverage              each live SKU: sent to SpaceCraft, priced, drawable, and placed by a first design
//   npm run coverage -- --fast    without the design run (seconds)
//   npm run coverage -- --json    the same as JSON
//
// Live SKUs come from SKU Creator's API (:4100) when it is running, else from the coverage list the export writes into
// SpaceCraft's catalogue (HL_CATALOGUE.coverage). "Placed" designs every sample brief on every template plan with the
// design engine (headless; its writes go nowhere), so it reads what a fresh design uses, not what a designer could add.
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SC = path.join(ROOT, 'SpaceCraft Alterego')
const P3 = path.join(SC, 'prototype-3')
const API = process.env.SKU_API || 'http://127.0.0.1:4100'
const args = new Set(process.argv.slice(2))
const FAST = args.has('--fast'), JSON_OUT = args.has('--json')
const argv = process.argv.slice(2), CAT_FILE = argv.includes('--catalogue') ? path.resolve(argv[argv.indexOf('--catalogue') + 1]) : null   // a dry run's file

// every list in the export that carries SKUs, and what kind of thing each is to SpaceCraft
export const LISTS = { items: 'unit', furniture: 'piece', props: 'prop', appliances: 'appliance', surfaces: 'surface',
  site_work: 'site work', furnishings: 'furnishing', internals: 'internal', ceilings: 'ceiling', fixtures: 'fixture', wiring: 'wiring' }   // fixtures, wiring: the AC, fans, wall lights and their points (17 Oct 2026)

export function readCatalogue(file = path.join(P3, 'data', 'hl_catalogue.js')) {
  const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync(file, 'utf8'), ctx); return ctx.window.HL_CATALOGUE
}

async function liveFromApi() {
  try {
    const r = await fetch(`${API}/api/skus`, { signal: AbortSignal.timeout(4000) }); if (!r.ok) return null
    return (await r.json()).filter((s) => s.status === 'current' && s.live_version_no != null)
      .map((s) => ({ id: s.id, code: s.code, name: s.name, kind: s.kind, category: s.category_code }))
  } catch { return null }
}

// the area a SKU belongs to, from its category (for the summary)
const AREA = [[/^kitchen|^loft/, 'Kitchen units'], [/^bedroom-wardrobe\.wardrobe-internals/, 'Wardrobe internals'], [/^bedroom-wardrobe/, 'Wardrobes'],
  [/^storage-other-modules|^presets/, 'Living and storage units'], [/^vanity/, 'Bathroom'], [/^furniture\.decor/, 'Decor and furnishings'],
  [/^furniture|^miscellaneous-hardware\.hl-beds/, 'Furniture'], [/^appliances/, 'Appliances'], [/^surfaces/, 'Paint and wallpaper'],
  [/^site-work|^miscellaneous-hardware|^ceiling\.wall-panelling/, 'Site and wall work'], [/^ceiling/, 'Ceilings']]
const areaOf = (cat) => (AREA.find(([re]) => re.test(cat || '')) || [null, 'Other'])[1]

// usable once sent: a price SpaceCraft can quote and something to draw
function usable(list, it, P) {
  const why = []
  const priced = list === 'props' ? true : list === 'surfaces' ? (it.rate_per_sqft > 0 || (it.shades || []).length > 0)
    : (it.price > 0 || it.rate > 0 || it.rate_per_sqft > 0 || it.rate_per_rft > 0 || it.price_basis === 'in the host')
  if (!priced) why.push('no price')
  if (list === 'items' && !it.glb) why.push('no model')
  if ((list === 'furniture' || list === 'props' || list === 'fixtures') && !it.glb) { const u = (it.glb_url || '').split('?')[0]; if (!u || !fs.existsSync(path.join(P, u))) why.push('no model file') }
  if (it.live === false) why.push('not live (draft)')
  return why
}

async function placedByDesigns() {
  const { createEngine } = await import(pathToFileURL(path.join(SC, 'engine', 'index.mjs')).href)
  const E = await createEngine()
  const plans = E.run(`(typeof HOME_TEMPLATES!=='undefined' ? HOME_TEMPLATES : []).map(t => t.id)`)
  const briefs = E.run(`(window.CUSTOMER_ORDER || Object.keys(CUSTOMERS)).filter(k => CUSTOMERS[k])`)
  // what a placed unit or piece is, as a SKU: a unit by its module id (a loft's closure names the loft and its source),
  // a piece by its catalogue code (a role id such as w_bed carries a HomeLane piece)
  const skuOfModule = E.run(`(() => { const o = {}; Object.keys(MODULES).forEach(id => { const d = MODULES[id]; if (d.hl && d.hl.sku_id) o[id] = d.hl.sku_id; }); return o; })()`)
  const skuOfPiece = E.run(`(() => { const o = {}; Object.keys(SKU_META).forEach(k => { const h = (SKU_META[k] || {}).hl || {}; const S = SKUS[k]; const real = S && S.id && SKU_META[S.id] ? SKU_META[S.id].hl || h : h; if (real.sku_id) o[k] = real.sku_id; }); return o; })()`)
  const extra = () => E.run(`(window.HL_PLACED_EXTRA ? HL_PLACED_EXTRA() : [])`)   // site work, furnishings, internals, ceilings a design applied to its rooms
  const count = new Map(), seen = new Map(), errors = []
  for (const plan of plans) for (const brief of briefs) {
    try {
      await E.designFromBrief({ brief, plan })
      const s = new Set()
      E.units().forEach((u) => String(u.module_id).split('@').forEach((m) => { const id = skuOfModule[m]; if (id) s.add(id) }))
      ;((E.snapshot().design || {}).skus || []).forEach((p) => { const id = skuOfPiece[p.id]; if (id) s.add(id) })
      ;(extra() || []).forEach((id) => s.add(id))
      s.forEach((id) => { count.set(id, (count.get(id) || 0) + 1); if (!seen.has(id)) seen.set(id, `${brief} on ${plan}`) })
    } catch (e) { errors.push(`${brief} on ${plan}: ${e.message}`) }
  }
  return { count, seen, runs: plans.length * briefs.length, plans, briefs, errors }
}

export async function coverage({ fast = FAST } = {}) {
  const C = readCatalogue(CAT_FILE || undefined)
  const sent = new Map()   // sku id -> { list, it }
  for (const [list] of Object.entries(LISTS)) for (const it of C[list] || []) if (it.sku_id && !sent.has(it.sku_id)) sent.set(it.sku_id, { list, it })
  let live = await liveFromApi(), source = 'SKU Creator (live)'
  if (!live && C.coverage && C.coverage.live) { live = C.coverage.live; source = `the export of ${C.generated} (SKU Creator not running)` }
  if (!live) { live = [...sent.entries()].map(([id, { it }]) => ({ id, code: it.code, name: it.name, kind: '?', category: it.category || '' })); source = 'the export only (SKU Creator not running, no coverage list)' }
  const notSentWhy = new Map(((C.coverage && C.coverage.not_sent) || []).map((x) => [x.sku_id, x.why]))
  const designs = fast ? null : await placedByDesigns()
  const rows = live.map((s) => {
    const x = sent.get(s.id), area = areaOf(s.category)
    if (!x) return { ...s, area, sent: false, why: notSentWhy.get(s.id) || 'not in the export', usable: false, placed: null }
    const gaps = usable(x.list, x.it, P3)
    return { ...s, area, sent: true, list: x.list, usable: gaps.length === 0, gaps, placed: designs ? (designs.count.get(s.id) || 0) : null, example: designs ? designs.seen.get(s.id) || null : null }
  })
  const draftsSent = [...sent.entries()].filter(([id, { list, it }]) => list !== 'props' && it.live === false && !it.closed && !live.some((s) => s.id === id)).map(([, { it }]) => it.code)
  return { source, generated: C.generated, release: C.release && (C.release.id ?? C.release.no), rows, draftsSent, designs: designs && { runs: designs.runs, plans: designs.plans, briefs: designs.briefs, errors: designs.errors } }
}

function report(r) {
  const by = new Map()
  r.rows.forEach((x) => { const a = by.get(x.area) || { live: 0, sent: 0, usable: 0, placed: 0 }; a.live++; if (x.sent) a.sent++; if (x.usable) a.usable++; if (x.placed) a.placed++; by.set(x.area, a) })
  const T = r.rows.reduce((t, x) => ({ live: t.live + 1, sent: t.sent + (x.sent ? 1 : 0), usable: t.usable + (x.usable ? 1 : 0), placed: t.placed + (x.placed ? 1 : 0) }), { live: 0, sent: 0, usable: 0, placed: 0 })
  const pad = (s, n) => String(s).padEnd(n), num = (n) => String(n).padStart(6)
  const out = [`Catalogue coverage  (live SKUs from ${r.source}; SpaceCraft release ${r.release ?? '?'})`]
  if (r.designs) out.push(`Placed: in ${r.designs.runs} first designs (${r.designs.briefs.length} sample briefs on ${r.designs.plans.length} template plans)${r.designs.errors.length ? `, ${r.designs.errors.length} failed` : ''}`)
  out.push('', `  ${pad('Area', 28)}${num('live')}${num('sent')}${num('usable')}${r.designs ? num('placed') : ''}`)
  ;[...by.entries()].sort((a, b) => b[1].live - a[1].live).forEach(([k, a]) => out.push(`  ${pad(k, 28)}${num(a.live)}${num(a.sent)}${num(a.usable)}${r.designs ? num(a.placed) : ''}`))
  out.push(`  ${pad('All', 28)}${num(T.live)}${num(T.sent)}${num(T.usable)}${r.designs ? num(T.placed) : ''}`)
  const notSent = r.rows.filter((x) => !x.sent), unusable = r.rows.filter((x) => x.sent && !x.usable)
  if (notSent.length) { out.push('', `Not sent to SpaceCraft (${notSent.length}):`); notSent.forEach((x) => out.push(`  ${pad(x.code, 30)} ${pad(x.area, 26)} ${x.why}`)) }
  if (unusable.length) { out.push('', `Sent but not usable (${unusable.length}):`); unusable.forEach((x) => out.push(`  ${pad(x.code, 30)} ${pad(x.area, 26)} ${x.gaps.join(', ')}`)) }
  if (r.draftsSent.length) out.push('', `Drafts sent as if live (${r.draftsSent.length}): ${r.draftsSent.join(', ')}`)
  if (r.designs) {
    const never = r.rows.filter((x) => x.sent && x.usable && !x.placed), byA = new Map()
    never.forEach((x) => byA.set(x.area, (byA.get(x.area) || []).concat(x.code)))
    if (never.length) { out.push('', `Usable, but no first design places it (${never.length}): added by hand only`); [...byA.entries()].forEach(([a, l]) => out.push(`  ${pad(a + ` (${l.length})`, 30)} ${l.slice(0, 12).join(', ')}${l.length > 12 ? ', …' : ''}`)) }
    if (r.designs.errors.length) { out.push('', 'Designs that failed:'); r.designs.errors.forEach((e) => out.push('  ' + e)) }
  }
  return out.join('\n')
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await coverage()
  // exit once stdout has drained: piped, an exit straight after a write cut the JSON off at 64 KB
  process.stdout.write(`${JSON_OUT ? JSON.stringify(r, null, 2) : report(r)}\n`, () => process.exit(0))
}

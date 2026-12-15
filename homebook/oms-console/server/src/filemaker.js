// The files that follow from the flow. When an event lands that a document follows from, the document is made from
// what the ledger holds up to that event and kept in the file store (files.js) under a file.stored event, by the
// app whose step it is. Nobody places these files: running the flow makes them, and running it again changes
// nothing (each file's id is its event's id and its name).
//   payment.received                     a receipt
//   works contract signed                the works contract: the chosen design's scope, the value, the payments
//   drawing.version                      the drawing set (a placeholder sheet: rooms and units of the design)
//   bom.version                          the BOM and the cut list, from the design it names (the chosen one at R2P);
//                                        SpaceCraft's own cut list when the event carries it, else Roster's
//   dispatch                             the packing list, one box line per unit of the chosen design
//   items.requested (InsitePro)          the items raised from site
//   photos.uploaded (InsitePro)          the photos, as placeholders until real ones are taken
//   installation QC, handover            the QC report, the handover certificate
// Recordings, quotations and presentations are not made here: the Recorder and SpaceCraft make those.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DB, appendRaw } from './book.js'
import { storeBytes } from './files.js'
import { bomFor, optimisedFor, hardwareLabel } from '../../src/data/bom.js'
import { optimiseCut } from '../../src/data/optimise.js'

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const inr = (n) => (n == null ? '·' : '₹' + Math.round(n).toLocaleString('en-IN'))
const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })
const t = (d) => new Date(d).getTime()
const slug = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
const csv = (rows) =>
  '﻿' +
  rows
    .map((r) => r.map((x) => (/[",\n]/.test(String(x ?? '')) ? `"${String(x).replace(/"/g, '""')}"` : String(x ?? ''))).join(','))
    .join('\n') +
  '\n'
const TASK_LABEL = {
  works_contract_sign_off: 'Works contract signed',
  dispatch: 'Dispatched',
  installation_quality_check: 'Installation quality check',
  handover: 'Handover',
}

// ---- what the ledger held when the event landed
const upTo = (orderId, e) => DB.ledger.forOrder(orderId).filter((x) => t(x.at) <= t(e.at))
const last = (evs, type, test = () => true) => [...evs].reverse().find((x) => x.type === type && test(x)) || null
function chosenDesign(evs, version) {
  let v = version
  if (!v) {
    const used = last(evs, 'quote.used')
    const q = used && last(evs, 'quote.version', (x) => x.data.version === used.data.version)
    v = q ? q.data.designVersion || q.data.version : null
  }
  const d = (v && last(evs, 'design.version', (x) => x.data.version === v)) || last(evs, 'design.version')
  return d ? { version: d.data.version, rooms: d.data.rooms || [], note: d.data.note || null } : null
}
const valueOf = (evs) => {
  const v = last(evs, 'order.value_set') || last(evs, 'order.booked')
  return v ? v.data.value : null
}
const site = (s) =>
  [s.site && s.site.config, s.site && s.site.sqft ? `${s.site.sqft.toLocaleString('en-IN')} sq ft` : null, s.site && s.site.address]
    .filter(Boolean)
    .join(' · ')

// ---- the paper: one plain, printable page per document
function page(s, title, sub, body, { placeholder = false, at } = {}) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · ${esc(s.id)}</title><style>
:root{--ink:#1d2330;--muted:#5f6675;--line:#e3e5ea;--brand:#284180;--bg:#fff;--warn-bg:#fff4d6;--warn:#7a5200}
@media (prefers-color-scheme:dark){:root{--ink:#e7e9ef;--muted:#a1a7b4;--line:#343a46;--brand:#a9bdff;--bg:#14171d;--warn-bg:#3b2f12;--warn:#f3d27a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 -apple-system,"Segoe UI",Inter,Arial,sans-serif}
main{max-width:780px;margin:0 auto;padding:32px 16px 48px}
.mast{display:flex;justify-content:space-between;align-items:baseline;gap:12px;border-bottom:2px solid var(--brand);padding-bottom:10px;margin-bottom:22px}
.mast b{color:var(--brand);font-size:18px}.mast span{color:var(--muted);font-size:13px;text-align:right}
h1{font-size:24px;line-height:1.25;margin:0 0 4px;text-wrap:balance}h2{font-size:16px;margin:26px 0 6px}.sub{color:var(--muted);margin:0 0 18px}
.wrap{overflow-x:auto}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;margin:8px 0}
th,td{text-align:left;padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:top}th{font-size:11px;color:var(--muted);font-weight:600;text-transform:uppercase;letter-spacing:.05em}
.r{text-align:right}dl.kv{display:grid;grid-template-columns:minmax(120px,190px) 1fr;gap:6px 16px;margin:10px 0}dl.kv dt{color:var(--muted)}dl.kv dd{margin:0}
.big{font-size:28px;font-weight:700;color:var(--brand);font-variant-numeric:tabular-nums}
.ph{background:var(--warn-bg);color:var(--warn);border-radius:8px;padding:8px 12px;font-size:13px;margin-bottom:18px}
.foot{border-top:1px solid var(--line);margin-top:30px;padding-top:10px;color:var(--muted);font-size:12px}
@media print{body{background:#fff;color:#000}main{padding:0}}
</style></head><body><main>
<div class="mast"><b>HomeLane</b><span>${esc(s.id)} · ${esc(site(s))}<br>${esc(day(at))}</span></div>
${placeholder ? '<div class="ph">Placeholder: stands in for the real document until the app that makes it is wired to the ledger.</div>' : ''}
<h1>${esc(title)}</h1><p class="sub">${esc(sub)}</p>
${body}
<div class="foot">Made by Roster from the ledger for test home ${esc(s.id)}. Synthetic: no real customer, site or money.</div>
</main></body></html>`
}
const table = (head, rows, right = []) =>
  `<div class="wrap"><table><thead><tr>${head.map((h, i) => `<th${right.includes(i) ? ' class="r"' : ''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c, i) => `<td${right.includes(i) ? ' class="r"' : ''}>${c}</td>`).join('')}</tr>`)
    .join('')}</tbody></table></div>`
const scheduleOf = (evs) => (last(evs, 'milestones.set') || { data: { schedule: [] } }).data.schedule || []

// a BOM and a cut list, from one design version
function bomOf(s, design) {
  if (!design) return null
  return bomFor({ ...s, design: { version: design.version, rooms: design.rooms } })
}

// ---- the makers: each returns the files an event calls for
function receipt(s, e, evs) {
  const sch = scheduleOf(evs)
  const m = sch.find((x) => x.id === e.data.milestoneId) || { label: e.data.milestoneId }
  const value = valueOf(evs)
  const paid = evs.filter((x) => x.type === 'payment.received').reduce((a, x) => a + (x.data.amount || 0), 0)
  const body = `<p class="big">${inr(e.data.amount)}</p>
<dl class="kv"><dt>Received for</dt><dd>${esc(m.label)}</dd><dt>Paid by</dt><dd>${esc(e.data.method || 'not stated')}</dd>
<dt>Receipt</dt><dd>RCT-${esc(s.id.slice(-4))}-${esc(e.data.milestoneId)}</dd><dt>Order value</dt><dd>${inr(value)} ex GST</dd>
<dt>Paid so far</dt><dd>${inr(paid)}${value ? ` (${Math.round((paid / value) * 100)}% of the order)` : ''}</dd></dl>`
  return [
    {
      name: `Receipt, ${m.label}.html`,
      kind: 'receipt',
      mime: 'text/html',
      source: 'roster',
      note: `${inr(e.data.amount)} for ${m.label}`,
      body: page(s, 'Payment receipt', `${m.label}, received ${day(e.at)}`, body, { at: e.at }),
    },
  ]
}

function contract(s, e, evs) {
  const d = chosenDesign(evs)
  const value = valueOf(evs)
  const sch = scheduleOf(evs)
  const promise = last(evs, 'promise.made')
  const rooms = d ? d.rooms.filter((r) => (r.modules || []).length) : []
  const scope = rooms.map((r) => [
    esc(r.room),
    esc((r.modules || []).map((m) => `${m.label || m.code}${m.qty > 1 ? ` × ${m.qty}` : ''}`).join('; ')),
  ])
  const pay = sch.map((x) => [esc(x.label), `${x.tranchePct}%`, value ? inr((value * x.tranchePct) / 100) : '·'])
  const body = `<dl class="kv"><dt>Design</dt><dd>Version ${esc(d ? d.version : '·')}, the design of the quote the customer chose</dd>
<dt>Order value</dt><dd>${inr(value)} ex GST</dd>${promise ? `<dt>Handover promised</dt><dd>${esc(day(promise.data.handover))}</dd>` : ''}
<dt>Signed</dt><dd>By the customer with a one-time password, ${esc(day(e.at))}</dd></dl>
<h2>Scope of work</h2>${table(['Room', 'Units'], scope)}
<h2>Payments</h2>${table(['Milestone', 'Share', 'Amount'], pay, [1, 2])}`
  return [
    {
      name: 'Works contract (signed).html',
      kind: 'contract',
      mime: 'text/html',
      source: 'roster',
      note: `Design v${d ? d.version : '·'}, ${inr(value)} ex GST`,
      body: page(s, 'Works contract', 'What will be made and fitted, for what, paid when', body, { at: e.at }),
    },
  ]
}

function drawings(s, e, evs) {
  const d = chosenDesign(evs, null)
  const set = e.data.set === 'first_cut_2d' ? 'First-cut 2D drawings' : 'Final 2D drawings'
  const rooms = d ? d.rooms.filter((r) => (r.modules || []).length) : []
  const W = 1190,
    cols = 3,
    cw = (W - 80) / cols
  const boxes = rooms.map((r, i) => {
    const x = 40 + (i % cols) * cw,
      y = 150 + Math.floor(i / cols) * 230
    const lines = (r.modules || [])
      .slice(0, 7)
      .map(
        (m, j) =>
          `<text x="${x + 16}" y="${y + 52 + j * 22}" class="m">${esc(`${m.code || m.label} · ${m.w || '?'}×${m.h || '?'}×${m.d || '?'}`)}</text>`
      )
      .join('')
    return `<rect x="${x}" y="${y}" width="${cw - 20}" height="210" rx="6" class="room"/><text x="${x + 16}" y="${y + 28}" class="rt">${esc(r.room)}</text>${lines}`
  })
  const H = 150 + Math.ceil(Math.max(1, rooms.length) / cols) * 230 + 40
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><style>.t{font:700 26px Arial,sans-serif;fill:#284180}.s{font:15px Arial,sans-serif;fill:#5f6675}.ph{font:700 13px Arial,sans-serif;fill:#7a5200}.room{fill:#f7f8fb;stroke:#284180;stroke-width:1.5}.rt{font:700 16px Arial,sans-serif;fill:#1d2330}.m{font:13px Arial,sans-serif;fill:#3a4150}</style>
<rect width="${W}" height="${H}" fill="#ffffff"/><rect x="20" y="20" width="${W - 40}" height="${H - 40}" fill="none" stroke="#1d2330" stroke-width="2"/>
<text x="40" y="70" class="t">${esc(set)} v${esc(e.data.version)}</text><text x="40" y="98" class="s">${esc(s.id)} · design v${esc(d ? d.version : '·')} · ${esc(day(e.at))}</text>
<rect x="${W - 420}" y="46" width="380" height="30" rx="6" fill="#fff4d6"/><text x="${W - 404}" y="66" class="ph">PLACEHOLDER: rooms and units, not drawings</text>
${boxes.join('')}</svg>`
  return [
    {
      name: `${set} v${e.data.version} (placeholder).svg`,
      kind: 'drawing',
      mime: 'image/svg+xml',
      source: 'spacecraft',
      note: `Placeholder sheet: ${rooms.length} rooms of design v${d ? d.version : '·'}`,
      body: svg,
    },
  ]
}

// SpaceCraft's own cut list (its bom.version at a locked quotation) as units and panels the optimiser can cut
const BOARD_KEY = (board, T) =>
  /glass/i.test(board)
    ? 'glass_alu'
    : Number(T) <= 6
      ? 'back_6mm'
      : Number(T) <= 8
        ? 'hdhmr_8'
        : /particle/i.test(board)
          ? 'pb_prelam_18'
          : /bwr|ply/i.test(board)
            ? 'bwr_ply_18'
            : /hdhmr/i.test(board)
              ? 'hdhmr_18'
              : /clear/i.test(board)
                ? 'mdf_prelam_clear_18'
                : 'mdf_prelam_mr_18'
function fromSpaceCraft(lines) {
  const units = {}
  const panels = lines.map((c) => {
    const face = c.face && !/liner|plain/i.test(c.face) ? c.face : null
    const u = (units[c.unit] = units[c.unit] || { id: c.unit, room: c.room, materials: '' })
    if (face) u.materials = `Fronts: ${face}`
    return {
      part: c.part,
      L: Math.max(c.L, c.W),
      W: Math.min(c.L, c.W),
      mat: BOARD_KEY(c.board || '', c.T),
      edge: face ? 'front' : 'carcass',
      n: c.qty || 1,
      unit: c.unit,
    }
  })
  return { units: Object.values(units), panels }
}

// SpaceCraft's own cut plan (js/cutopt.js, sent on bom.version as cutPlan): Roster files it as it is, without nesting
function fromPlan(p) {
  const size = p.stock || [2440, 1220]
  const groups = p.groups.map((g) => ({
    label: `${g.board}${g.thickness ? `, ${g.thickness} mm` : ''}`,
    shade: g.shade || 'as designed',
    grain: !!g.grain,
    pieces: g.pieces,
    sheets: g.sheets,
    generic: { sheets: null },
    yieldPct: g.yieldPct,
    method: g.method,
    stock: [{ size: `${size[0]} × ${size[1]}`, n: g.sheets }],
    layouts: (g.layouts || []).map((l) => ({
      size,
      placed: (l.placed || []).map(([label, x, y, w, h, rot, joined]) => ({
        x,
        y,
        w,
        h,
        rot: !!rot,
        part: `${label}${joined ? ' (joined)' : ''}`,
        unit: String(label).split(' ')[0],
        room: '',
        L: Math.max(w, h),
        W: Math.min(w, h),
      })),
    })),
  }))
  return {
    groups,
    sheets: p.sheets,
    genericSheets: p.genericSheets,
    cost: null,
    genericCost: null,
    saved: null,
    advice: p.advice || [],
    kerf: p.kerf || 4,
    trim: p.trim || 10,
    marginPct: null,
    source: 'spacecraft',
  }
}

// one sheet of the plan, drawn to scale
function sheetSvg(g, l, n) {
  const k = 0.18,
    [L, W] = l.size,
    w = Math.round(L * k),
    h = Math.round(W * k)
  const rects = l.placed
    .map((p) => {
      const x = Math.round(p.x * k),
        y = Math.round(p.y * k),
        pw = Math.max(1, Math.round(p.w * k)),
        ph = Math.max(1, Math.round(p.h * k))
      const label =
        pw > 46 && ph > 14
          ? `<text x="${x + 3}" y="${y + 12}" font-size="9" fill="#1d2330">${esc(`${p.unit} ${p.part}`.slice(0, Math.floor(pw / 5)))}</text>`
          : ''
      return `<rect x="${x}" y="${y}" width="${pw}" height="${ph}" fill="${p.oversize ? '#f6d7d7' : '#dfe7f7'}" stroke="#284180" stroke-width="0.6"/>${label}`
    })
    .join('')
  return `<figure><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#ffffff" stroke="#1d2330"/>${rects}</svg><figcaption>Sheet ${n} · ${L} × ${W} · ${l.placed.length} pieces</figcaption></figure>`
}

function bomFiles(s, e, evs) {
  const d = chosenDesign(evs, e.data.designVersion || null)
  const b = bomOf(s, d)
  const v = e.data.version
  const out = []
  const sc = Array.isArray(e.data.cutList) && e.data.cutList.length
  const units = b ? b.perModule : []
  // the cut for this home: SpaceCraft's panels when its send carries them, else Roster's from the design
  let o = null
  const plan = e.data.cutPlan && Array.isArray(e.data.cutPlan.groups) ? e.data.cutPlan : null
  if (plan) o = fromPlan(plan)
  else if (sc) {
    const x = fromSpaceCraft(e.data.cutList)
    o = optimiseCut(x.units, x.panels)
  } else if (b) o = optimisedFor({ ...s, design: { version: d.version, rooms: d.rooms } })
  const dv = d ? d.version : e.data.designVersion || '·'
  if (b) {
    const rows = [['Type', 'Room', 'Unit', 'Code', 'Description', 'W mm', 'H mm', 'D mm', 'Qty', 'Unit of measure']]
    for (const u of units) rows.push(['Module', u.room, u.id, u.code || '', u.label || '', u.w, u.h, u.d, u.qty, 'nos'])
    if (o)
      for (const g of o.groups)
        for (const st of g.stock) rows.push(['Board', '', '', g.mat, `${g.label}, ${g.shade}, ${st.size}`, '', '', '', st.n, 'sheets'])
    else for (const x of b.boards) rows.push(['Board', '', '', x.key, x.label, '', '', '', x.sheets, 'sheets'])
    for (const x of b.laminate || []) rows.push(['Laminate', '', '', x.key, x.label, '', '', '', x.sheets, 'sheets'])
    if (b.edgeBand)
      rows.push(
        ['Edge band', '', '', 'front_2mm', 'Front edge band, 2 mm', '', '', '', b.edgeBand.frontMetres, 'm'],
        ['Edge band', '', '', 'carcass_08mm', 'Carcass edge band, 0.8 mm', '', '', '', b.edgeBand.carcassMetres, 'm']
      )
    for (const [k, n] of Object.entries(b.hardwareItems || {})) rows.push(['Hardware', '', '', k, hardwareLabel(k), '', '', '', n, 'nos'])
    out.push({
      name: `BOM ${v}, design v${dv}.csv`,
      kind: 'bom',
      mime: 'text/csv',
      source: 'spacecraft',
      note: `From design v${dv}, the chosen one: ${b.modules} units${o ? `, ${o.sheets} sheets cut for this home` : ''}`,
      body: csv(rows),
    })
  }
  if (o && o.groups.length) {
    const rows = [
      ['Sheet', 'Board', 'Shade', 'Stock mm', 'Unit', 'Room', 'Part', 'Length mm', 'Width mm', 'X mm', 'Y mm', 'Turned', 'Grain'],
    ]
    let n = 0
    for (const g of o.groups)
      for (const l of g.layouts) {
        n++
        for (const p of l.placed)
          rows.push([
            n,
            g.label,
            g.shade,
            `${l.size[0]} × ${l.size[1]}`,
            p.unit,
            p.room,
            p.part,
            p.L,
            p.W,
            Math.round(p.x),
            Math.round(p.y),
            p.rot ? 'yes' : 'no',
            g.grain ? 'keep' : '',
          ])
      }
    out.push({
      name: `Cut list ${v}, design v${dv}.csv`,
      kind: 'cut_list',
      mime: 'text/csv',
      source: 'spacecraft',
      note:
        o.source === 'spacecraft'
          ? `SpaceCraft's cut plan: ${o.sheets} sheets of 8 × 6 against ${o.genericSheets} for a plain nest`
          : `${sc ? "SpaceCraft's panels" : `Design v${dv}'s panels`}, cut for this home: ${o.sheets} sheets against ${o.genericSheets} for a plain nest, ${inr(o.saved)} saved`,
      body: csv(rows),
    })
    let k = 0
    const groups = o.groups
      .map(
        (g) =>
          `<h2>${esc(g.label)} · ${esc(g.shade)}${g.grain ? ' · grain kept' : ''}</h2><p class="sub">${g.pieces} pieces · ${g.sheets} sheets (${esc(g.stock.map((x) => `${x.n} × ${x.size}`).join(' + '))}) ${g.generic.sheets != null ? `against ${g.generic.sheets} for a plain nest ` : ''}· ${g.yieldPct}% of the board used</p><div class="sheets">${g.layouts.map((l) => sheetSvg(g, l, ++k)).join('')}</div>`
      )
      .join('')
    const margin = o.marginPct != null ? `<dt>Gross margin</dt><dd>${o.marginPctBefore}% → ${o.marginPct}%, from the boards alone</dd>` : ''
    const body = `<dl class="kv"><dt>Plain nest</dt><dd>${o.genericSheets} sheets${o.genericCost != null ? `, ${inr(o.genericCost)}` : ''}: the same 8 × 6 sheets, one way of nesting</dd><dt>Cut for this home</dt><dd>${o.sheets} sheets${o.cost != null ? `, ${inr(o.cost)}` : ''}${o.source === 'spacecraft' ? ', planned in SpaceCraft' : ''}</dd><dt>Saved</dt><dd>${o.genericSheets - o.sheets} sheets${o.saved != null ? `, ${inr(o.saved)}` : ''}</dd>${margin}</dl>
<style>.sheets{display:flex;flex-wrap:wrap;gap:14px}.sheets figure{margin:0}.sheets figcaption{font-size:12px;color:var(--muted);margin-top:4px}.sheets svg{max-width:100%;height:auto}</style>${groups}
${o.advice && o.advice.length ? `<h2>Worth a look</h2><ul>${o.advice.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
<p class="sub">Kerf ${o.kerf} mm, trim ${o.trim} mm. Shades cannot share a sheet; wood-grain fronts keep their grain along their length; pieces longer than a sheet are cut in two and joined. Every sheet is 8 × 6; sheet prices are assumed until procurement sets them.</p>`
    out.push({
      name: `Cutting plan ${v}, design v${dv}.html`,
      kind: 'cutting_plan',
      mime: 'text/html',
      source: 'spacecraft',
      note: `Every sheet laid out: ${o.sheets} sheets`,
      body: page(s, 'Cutting plan', `Design v${dv}'s panels, nested for this home`, body, { at: e.at }),
    })
  }
  return out
}

function packingList(s, e, evs) {
  const bomEv = last(evs, 'bom.version')
  const d = chosenDesign(evs, bomEv ? bomEv.data.designVersion : null)
  const b = bomOf(s, d)
  if (!b) return []
  let box = 0
  const rows = [['Box', 'Unit', 'Room', 'Code', 'Description', 'Piece', 'Panels', 'Contents']]
  for (const u of b.perModule)
    for (let k = 1; k <= (u.qty || 1); k++)
      rows.push([
        `B${String(++box).padStart(2, '0')}`,
        u.id,
        u.room,
        u.code || '',
        u.label || '',
        `${k} of ${u.qty || 1}`,
        Math.round(u.panels / (u.qty || 1)),
        'Carcass, shutters, hardware pack',
      ])
  return [
    {
      name: `Packing list, design v${d.version}.csv`,
      kind: 'packing_list',
      mime: 'text/csv',
      source: 'roster',
      note: `${box} boxes, one per piece of design v${d.version}`,
      body: csv(rows),
    },
  ]
}

function itemsRaised(s, e, evs) {
  const short = last(evs, 'delivery.shortfall', (x) => new Date(x.at).toDateString() === new Date(e.at).toDateString())
  const body = `<dl class="kv"><dt>Raised</dt><dd>${esc(day(e.at))}, from site</dd><dt>Type</dt><dd>${esc(e.data.type)}</dd>
<dt>Unit</dt><dd>${esc(e.data.moduleId)}</dd><dt>Part</dt><dd>${esc(e.data.part)} × ${esc(e.data.qty)}</dd><dt>Note</dt><dd>${esc(e.data.note || '·')}</dd></dl>
${short ? `<h2>The delivery it came from</h2><p>${esc(short.data.note || '')}</p><ul>${(short.data.items || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`
  return [
    {
      name: `Items raised ${e.data.id}.html`,
      kind: 'items',
      mime: 'text/html',
      source: 'insitepro',
      note: `${e.data.qty} × ${e.data.part} on ${e.data.moduleId}, ${e.data.type}`,
      body: page(
        s,
        `Items raised from site · ${e.data.id}`,
        `${e.data.type === 'missing' ? 'Missing' : 'Defective'}: ${e.data.part} on ${e.data.moduleId}`,
        body,
        { at: e.at }
      ),
    },
  ]
}

const STAGE = {
  segregation: 'Segregation',
  carcass: 'Carcass assembly',
  shutter: 'Shutter assembly',
  installation: 'Installation',
  qc: 'Quality check',
  handover: 'Handover',
  measurement: 'Measurement',
  masking: 'Masking',
}
// the stand-in photos: screenshots of Roster and InsitePro's R2P screens (scripts/fixtures/stage-images), each
// captioned as a stand-in for a site photo, with its stage, the home and the day
const IMAGES_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'fixtures', 'stage-images')
let IMAGES = null
function stageImages() {
  if (IMAGES) return IMAGES
  try {
    const m = JSON.parse(fs.readFileSync(path.join(IMAGES_DIR, 'manifest.json'), 'utf8'))
    const size = (buf) => {
      for (let k = 2; k < buf.length - 9;) {
        if (buf[k] !== 0xff) return null
        const t = buf[k + 1],
          len = buf.readUInt16BE(k + 2)
        if (t >= 0xc0 && t <= 0xc3) return [buf.readUInt16BE(k + 7), buf.readUInt16BE(k + 5)]
        k += 2 + len
      }
      return null
    }
    const files = {}
    for (const f of Object.keys(m.screens)) {
      const buf = fs.readFileSync(path.join(IMAGES_DIR, f))
      const wh = size(buf)
      if (wh) files[f] = { b64: buf.toString('base64'), w: wh[0], h: wh[1], screen: m.screens[f] }
    }
    IMAGES = { files, byKind: m.byKind }
  } catch {
    IMAGES = { files: {}, byKind: {} }
  }
  return IMAGES
}
const STAGE_PHOTO = {
  ...STAGE,
  receive_delivery: 'Delivery received',
  install_visit: 'Installation visit',
  service_check: 'Vendor work checked',
}
function standIn(s, e, what, i, n, kind) {
  const { files, byKind } = stageImages()
  const list = (byKind[kind] || byKind.default || []).filter((f) => files[f])
  if (!list.length) return null
  const f = files[list[i % list.length]]
  const W = f.w,
    H = f.h,
    band = Math.round(Math.max(64, W * 0.06)),
    fs1 = Math.round(band * 0.34),
    fs2 = Math.round(band * 0.24)
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H + band}" viewBox="0 0 ${W} ${H + band}"><rect width="${W}" height="${H + band}" fill="#1d2330"/><image x="0" y="0" width="${W}" height="${H}" href="data:image/jpeg;base64,${f.b64}"/>
<text x="${Math.round(band * 0.3)}" y="${H + Math.round(band * 0.45)}" font-family="Arial,sans-serif" font-size="${fs1}" font-weight="700" fill="#ffd77a">Stand-in for a site photo · ${esc(what)}, ${i + 1} of ${n}</text>
<text x="${Math.round(band * 0.3)}" y="${H + Math.round(band * 0.82)}" font-family="Arial,sans-serif" font-size="${fs2}" fill="#e7e9ef">${esc(s.id)} · ${esc(day(e.at))} · screenshot of ${esc(f.screen)}</text></svg>`
}
function photos(s, e) {
  const kind = e.type === 'site.visit' ? e.data.purpose || e.data.stage || 'site' : e.data.kind
  const count = e.type === 'site.visit' ? e.data.photos || 0 : e.data.count || 1
  if (!count) return []
  const n = Math.max(1, Math.min(4, count))
  const what = STAGE_PHOTO[kind] || (kind ? String(kind).replace(/_/g, ' ') : 'Site')
  return Array.from({ length: n }, (_, i) => {
    const pic = standIn(s, e, what, i, n, kind)
    return {
      name: `${what} photo ${i + 1} of ${n}${pic ? '' : ' (placeholder)'}.svg`,
      kind: 'photo',
      mime: 'image/svg+xml',
      source: 'insitepro',
      note: pic
        ? `A stand-in: a screenshot of the R2P workflow until a real photo is taken${count > n ? ` (${count} taken, ${n} kept here)` : ''}`
        : 'Placeholder until a real photo is taken on site',
      body:
        pic ||
        `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900"><rect width="1200" height="900" fill="#e9ecf2"/><text x="600" y="460" text-anchor="middle" font-family="Arial,sans-serif" font-size="44" font-weight="700" fill="#3a4150">${esc(what)}, photo ${i + 1} of ${n}</text><text x="600" y="520" text-anchor="middle" font-family="Arial,sans-serif" font-size="26" fill="#5f6675">${esc(s.id)} · ${esc(day(e.at))} · placeholder</text></svg>`,
    }
  })
}

function qcReport(s, e, evs) {
  const items = evs.filter((x) => x.type === 'items.requested')
  const body = `<dl class="kv"><dt>Checked</dt><dd>${esc(day(e.at))}</dd><dt>Items raised from site</dt><dd>${items.length}</dd></dl>
${
  items.length
    ? table(
        ['Item', 'Unit', 'Part', 'Qty', 'Type'],
        items.map((x) => [esc(x.data.id), esc(x.data.moduleId), esc(x.data.part), esc(x.data.qty), esc(x.data.type)]),
        [3]
      )
    : ''
}`
  return [
    {
      name: 'Installation QC report.html',
      kind: 'qc_report',
      mime: 'text/html',
      source: 'insitepro',
      note: `${items.length} items raised before the check`,
      body: page(s, 'Installation quality check', 'What was checked at site, and what was open', body, { at: e.at, placeholder: true }),
    },
  ]
}

function certificate(s, e, evs) {
  const d = chosenDesign(evs)
  const body = `<dl class="kv"><dt>Handed over</dt><dd>${esc(day(e.at))}</dd><dt>Design</dt><dd>Version ${esc(d ? d.version : '·')}</dd>
<dt>Confirmed by</dt><dd>The customer, with a one-time password</dd><dt>Warranty</dt><dd>10 years on the modular build, from this date</dd></dl>`
  return [
    {
      name: 'Handover certificate.html',
      kind: 'certificate',
      mime: 'text/html',
      source: 'insitepro',
      note: 'Signed with a one-time password',
      body: page(s, 'Handover certificate', 'The home is handed over', body, { at: e.at }),
    },
  ]
}

function makersFor(e) {
  if (e.type === 'payment.received') return receipt
  if (e.type === 'drawing.version') return drawings
  if (e.type === 'bom.version') return bomFiles
  if (e.type === 'items.requested') return itemsRaised
  if (e.type === 'photos.uploaded' || (e.type === 'site.visit' && e.data && e.data.photos)) return photos
  if (e.type === 'task.done') {
    const k = e.data && e.data.taskId
    if (k === 'works_contract_sign_off') return contract
    if (k === 'dispatch') return packingList
    if (k === 'installation_quality_check') return qcReport
    if (k === 'handover') return certificate
  }
  return null
}

// one event: the files it calls for, stored and put on the ledger after it
export async function makeFiles(db, orderId, e) {
  if (!e || e.type === 'file.stored') return 0
  const maker = makersFor(e)
  const s = DB.book.byId[orderId]
  if (!maker || !s) return 0
  let files = []
  try {
    files = maker(s, e, upTo(orderId, e)) || []
  } catch (err) {
    console.warn(`files for ${e.id}: ${err.message}`)
    return 0
  }
  let n = 0
  for (const f of files) {
    const buf = Buffer.from(f.body, 'utf8')
    const sha = storeBytes(buf, f.mime)
    const actor = f.source === 'insitepro' && e.actor && e.actor.kind === 'person' ? `role:${e.actor.ref}` : undefined
    const r = await appendRaw(db, {
      orderId,
      source: f.source,
      event: {
        id: `${e.id}~${slug(f.name)}`,
        type: 'file.stored',
        at: e.at,
        actor,
        data: {
          name: `${orderId} · ${f.name}`,
          kind: f.kind,
          mime: f.mime,
          bytes: buf.length,
          sha256: sha,
          about: { type: 'event', eid: e.id, eventType: e.type },
          note: f.note || null,
          made: 'roster',
        },
      },
    })
    if (r.ok && !r.duplicate) n++
  }
  return n
}

// every event of a home, in order: the files its flow calls for that are not on the ledger yet
export async function makeFilesFor(db, orderId) {
  let n = 0
  for (const e of [...DB.ledger.forOrder(orderId)]) n += await makeFiles(db, orderId, e)
  return n
}

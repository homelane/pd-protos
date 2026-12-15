// The quote as the customer reads it: room by room, each thing they get as one line (a wardrobe with its loft, the
// kitchen's base units with the counter top, a vanity with its mirror cabinet), its size, and its price at what they
// pay, all in. Built from the normalised quote SpaceCraft sends Roster (quote.version), the way SpaceCraft's own
// quotation opens (quote_summary.js). List prices are brought to the price paid by each category's own saving, so the
// rooms and the design fee add up to the total. The detailed lines (every module, its code and size) stay in the
// quotation PDF. Rooms with the same things in them (five bathrooms with one vanity each) are one card.

// each section of a room and the category whose saving it gets; curtains and blinds are furnishings (since 18 Oct)
const QV_SECTION = { fitted: 'modules', appliances: 'appliances', loose: 'furniture', furnishings: 'furnishings', services: 'services' }
// the room, in the customer's words: SpaceCraft keeps the names on the traced plan ("Kitchen-1", "M.. Bedroom")
const QV_NAMES = [
  [/kitchen/i, (m, n) => (/\d/.test(n) && !/-1$/.test(n) ? n.replace(/-/, ' ') : 'Kitchen'), 'kitchen'],
  [/^m\b|^m\.|master/i, () => 'Master bedroom', 'bed'],
  [/bed\s*room[-\s]*(\d)/i, (m) => `Bedroom ${m[1]}`, 'bed'],
  [/bed/i, () => 'Bedroom', 'bed'],
  [/living|dining/i, (m, n) => (/living/i.test(n) && /dining/i.test(n) ? 'Living and dining' : /living/i.test(n) ? 'Living room' : 'Dining'), 'living'],
  [/dress|walk/i, () => 'Dressing room', 'dress'],
  [/pow/i, () => 'Powder room', 'bath'],
  [/toilet|bath|wash/i, (m, n) => (/(\d)/.test(n) ? `Bathroom ${n.match(/(\d)/)[1]}` : 'Bathroom'), 'bath'],
  [/foyer|entrance|vestibule/i, () => 'Foyer', 'foyer'],
  [/utility/i, () => 'Utility', 'utility'],
  [/ser\.?\s*room|servant|service/i, () => 'Service room', 'other'],
  [/study|office/i, () => 'Study', 'study'],
  [/puja|pooja|mandir/i, () => 'Puja room', 'other'],
]
export function qvRoom(name) {
  const n = String(name || '').trim()
  for (const [re, label, kind] of QV_NAMES) {
    const m = n.match(re)
    if (m) return { name: label(m, n), kind }
  }
  return { name: n.replace(/\.+/g, '.').replace(/-/g, ' '), kind: 'other' }
}
const QV_ORDER = ['kitchen', 'living', 'foyer', 'bed', 'dress', 'study', 'bath', 'utility', 'other', 'services']
// what a part only finishes or tops: it rides on the line it belongs to
const QV_PART = /filler|side panel|skirting|plinth|counter ?top|loft/i
const qvWidth = (items, skip) =>
  items.filter((i) => !QV_PART.test(i.name) && !(skip && skip.test(i.name))).reduce((a, i) => a + (Number((String(i.name).match(/(\d{3,4}) wide/) || [])[1]) || 0) * (i.qty || 1), 0)
const qvMetres = (mm) => `${(mm / 1000).toFixed(1).replace(/\.0$/, '')} m`
const qvCount = (items) => items.reduce((a, i) => a + (i.qty || 1), 0)
const qvList = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

// one line of the room: what it is, its size, from the group SpaceCraft filed it under
function qvLine(g, kind) {
  const n = g.name || ''
  const items = g.items || []
  const names = items.map((i) => i.name).join(' · ')
  const w = (skip) => {
    const mm = qvWidth(items, skip)
    return mm ? qvMetres(mm) : null
  }
  if (g.section === 'appliances' || /appliance/i.test(n)) {
    const kinds = [...new Set(items.map((i) => String(i.name).replace(/^cooktop\s*\/\s*/i, '').toLowerCase()))]
    return { title: 'Appliances', detail: kinds.length ? `${qvList(kinds)}`.replace(/^./, (c) => c.toUpperCase()) : null }
  }
  // a group of lofts only (a service room's storage) is its lofts, at their width
  if (items.length && items.every((i) => /^loft/i.test(i.name))) {
    const mm = items.reduce((a, i) => a + (Number((String(i.name).match(/(\d{3,4}) wide/) || [])[1]) || 0) * (i.qty || 1), 0)
    return { title: 'Lofts', detail: mm ? `${qvMetres(mm)} wide` : null }
  }
  if (/^base$/i.test(n) && kind !== 'kitchen' && /sink/i.test(names)) return { title: 'Sink unit', detail: w() && `${w()} wide` }
  if (/^base$/i.test(n)) return { title: kind === 'kitchen' ? 'Base units, with the counter top' : 'Base units', detail: w() && `${w()} run` }
  if (/^wall$/i.test(n)) return { title: 'Wall units', detail: w() && `${w()} run` }
  if (/^tall$/i.test(n)) return { title: 'Tall units', detail: w() && `${w()} wide` }
  if (/wardrobe/i.test(n))
    return /dresser/i.test(names) && !/hinged wardrobe with|sliding/i.test(names)
      ? { title: 'Dresser', detail: w() && `${w()} wide` }
      : { title: /sliding/i.test(names) ? 'Sliding wardrobe' : 'Wardrobe', detail: w() && `${w()} wide` }
  if (/bedside/i.test(n)) return { title: 'Bedside tables', detail: `${qvCount(items)} tables` }
  if (/study/i.test(n)) return { title: qvCount(items) > 1 ? 'Study tables' : 'Study table', detail: w() && `${w()} wide` }
  if (/tv/i.test(n)) return { title: 'TV unit', detail: w() && `${w()} wide` }
  if (/display/i.test(n)) return { title: 'Display shelves', detail: `${qvCount(items)} open shelves` }
  if (/crockery/i.test(n)) return { title: 'Crockery unit', detail: w() && `${w()} wide` }
  if (/vanity/i.test(n))
    return { title: /wall|mirror/i.test(names) ? 'Vanity, with the mirror cabinet' : 'Vanity', detail: w(/wall|mirror/i) && `${w(/wall|mirror/i)} wide` }
  if (/foyer|shoe/i.test(n) || /shoe/i.test(names)) return { title: /shoe/i.test(names) ? 'Shoe rack' : 'Foyer unit', detail: w() && `${w()} wide` }
  if (/puja|pooja|mandir/i.test(n)) return { title: 'Puja unit', detail: w() && `${w()} wide` }
  if (/loft/i.test(n) || /^loft/i.test(names)) return { title: 'Lofts', detail: w() && `${w()} wide` }
  return { title: /^modules$/i.test(n) ? 'Storage units' : n, detail: null }
}

// SpaceCraft's lines at what the customer pays: the price shared in the proportion of their list prices, the pennies
// of rounding on the biggest line
function qvAtPrice(lines, listTotal, price, name = (n) => n) {
  const k = price / listTotal
  const out = lines.map((L) => ({
    title: L.title,
    size: L.size || null,
    price: Math.round(L.price * k),
    parts: (L.parts || []).map((x) => ({ name: name(x.name), count: x.count, price: Math.round(x.price * k) })),
  }))
  const off = price - out.reduce((a, l) => a + l.price, 0)
  if (off && out.length) out.reduce((a, l) => (l.price > a.price ? l : a)).price += off
  return out
}

// SpaceCraft's summary in one shape, however it came: SpaceCraft's Send attaches SCQuote.rooms() as it is ([{ key,
// lines: [{ title, size, price, parts: [{ n, count, counted }] }] }]); the design sync sends { rooms, services }
function qvOverview(o) {
  const rooms = Array.isArray(o) ? o : o && o.rooms
  if (!Array.isArray(rooms)) return null
  return {
    rooms: rooms.map((r) => ({
      room: r.room || r.key,
      total: r.total,
      lines: (r.lines || []).map((L) => ({
        title: L.title,
        size: L.size || null,
        price: L.price,
        parts: (L.parts || []).map((x) => ({ name: x.name || x.n, count: x.name ? x.count : x.counted ? x.count : null, price: x.price })),
      })),
    })),
    services: (!Array.isArray(o) && o.services) || null,
  }
}

// overview: SpaceCraft's own summary of the same quote ({ rooms: [{ room, total, lines: [{ title, size, price, parts }] }],
// services: { total, lines } }, list prices), when the design came with it: each room then reads in SpaceCraft's lines,
// priced at what the customer pays, the detailed lines kept with the room for "more detail"; and the home decor services
// (false ceilings, paint, lights), which the quote files under one room, are one card, service by service
export function quoteForCustomer(q, sent = null) {
  if (!q || !Array.isArray(q.rooms) || !q.rooms.length) return null
  const overview = qvOverview(sent)
  const S = q.summary || {}
  const C = S.categories || {}
  const fee = C.designFee ? C.designFee.payable : 0
  const target = (S.payable || S.finalQuoteValue || 0) - fee
  const atCat = (k) => (C[k] && C[k].list ? C[k].payable / C[k].list : 1)
  const raw = q.rooms.reduce((a, r) => a + (r.sections || []).reduce((b, s) => b + (s.groups || []).reduce((c, g) => c + (g.total || 0) * atCat(QV_SECTION[s.kind] || 'modules'), 0), 0), 0)
  // quotes sent before 18 Oct filed curtains as woodwork with no category of their own, so the categories' savings came
  // short of the price paid: the rooms share the difference in proportion, so they and the design fee add up
  const fit = target > 0 && raw > 0 && Math.abs(target / raw - 1) < 0.05 ? target / raw : 1
  const ratio = (k) => atCat(k) * fit
  const rooms = q.rooms
    .map((r) => {
      const { name, kind } = qvRoom(r.name)
      const groups = (r.sections || []).flatMap((s) =>
        (s.groups || []).map((g) => ({ ...g, section: s.kind, pay: Math.round((g.total || 0) * ratio(QV_SECTION[s.kind] || 'modules')) }))
      )
      // the panels, lofts and tops that finish a unit ride on the line they belong to
      const parts = groups.filter((g) => /^(modules|lofts?|fillers?|panels?)$/i.test(g.name || '') && g.section === 'fitted')
      const main = groups.filter((g) => !parts.includes(g))
      const lines = main.map((g) => ({ ...qvLine(g, kind), price: g.pay }))
      if (parts.length) {
        const pay = parts.reduce((a, g) => a + g.pay, 0)
        const names = parts.flatMap((g) => g.items || []).map((i) => i.name).join(' · ')
        const host =
          (kind === 'kitchen' && lines.find((l) => /^Base/.test(l.title))) ||
          lines.filter((l) => l.title !== 'Appliances').sort((a, b) => b.price - a.price)[0]
        if (host) {
          host.price += pay
          if (/loft/i.test(names) && /wardrobe/i.test(host.title) && !/loft/.test(host.title)) host.title += ', with the loft'
        } else lines.push({ ...qvLine({ name: 'Modules', items: parts.flatMap((g) => g.items || []) }, kind), price: pay })
      }
      lines.sort((a, b) => b.price - a.price)
      const price = lines.reduce((a, l) => a + l.price, 0)
      const ov = overview && Array.isArray(overview.rooms) ? overview.rooms.find((x) => x.room === r.name) : null
      if (ov && ov.total > 0 && ov.lines && ov.lines.length)
        return { key: r.name, keys: [r.name], name, kind, count: 1, price, lines: qvAtPrice(ov.lines, ov.total, price), detail: lines, from: 'spacecraft' }
      if (groups.length && groups.every((g) => g.section === 'services')) return { key: r.name, keys: [r.name], name, kind, count: 1, price, lines, services: true }
      return { key: r.name, keys: [r.name], name, kind, count: 1, price, lines }
    })
    .filter((r) => r.price > 0)
  const sv = overview && overview.services
  const decor = rooms.filter((r) => r.services)
  if (sv && sv.total > 0 && sv.lines && sv.lines.length && decor.length) {
    const price = decor.reduce((a, r) => a + r.price, 0)
    // a room's share of a service, in the customer's words: "Bedroom 2" and "Bedroom-2" on a traced plan are one room
    const lines = qvAtPrice(sv.lines, sv.total, price, (n) => qvRoom(n).name).map((l) => {
      const by = {}
      for (const x of l.parts) (by[x.name] = by[x.name] || { name: x.name, count: null, price: 0 }).price += x.price
      const parts = Object.values(by).sort((a, b) => b.price - a.price)
      const L = sv.lines.find((x) => x.title === l.title) || {}
      const where = parts.length > 1 ? `${parts.length} rooms` : parts.length ? parts[0].name : null
      return { ...l, size: L.how !== undefined || L.much !== undefined ? [L.how, where, L.much].filter(Boolean).join(' · ') : l.size, parts }
    })
    rooms.splice(rooms.indexOf(decor[0]), 0, { key: 'services', keys: decor.map((r) => r.key), name: 'Home decor services', kind: 'services', count: 1, price, lines, detail: decor.flatMap((r) => r.lines), from: 'spacecraft' })
    for (const r of decor) rooms.splice(rooms.indexOf(r), 1)
  }
  for (const r of rooms) delete r.services
  // the rupees of rounding go on the biggest room's biggest line, so the cards add up to the total exactly
  const off = target > 0 ? target - rooms.reduce((a, r) => a + r.price, 0) : 0
  if (off && Math.abs(off) <= rooms.length * 4 + 4 && rooms.length) {
    const big = rooms.reduce((a, r) => (r.price > a.price ? r : a))
    for (const ls of [big.lines, big.detail].filter((x) => x && x.length)) ls.reduce((a, l) => (l.price > a.price ? l : a)).price += off
    big.price += off
  }
  // rooms with the same things at the same price are one card: "5 bathrooms, a vanity in each"
  const out = []
  for (const r of rooms) {
    const sig = `${r.kind}|${r.lines.map((l) => `${l.title}:${l.price}`).join('|')}`
    const same = out.find((x) => x.sig === sig)
    if (same) {
      same.keys.push(r.key)
      same.names.push(r.name)
      same.count++
    } else out.push({ ...r, sig, names: [r.name] })
  }
  for (const r of out) {
    if (r.count > 1) {
      // "4 bathrooms and the powder room", the names in order
      const powder = r.names.filter((n) => /powder/i.test(n)).length
      const baths = r.count - powder
      r.names.sort((a, b) => (/powder/i.test(a) ? 1 : /powder/i.test(b) ? -1 : a.localeCompare(b, 'en', { numeric: true })))
      r.name =
        r.kind === 'bath'
          ? `${baths > 1 ? `${baths} bathrooms` : baths === 1 ? 'A bathroom' : ''}${powder ? `${baths ? ' and the ' : 'The '}powder room${powder > 1 ? 's' : ''}` : ''}`
          : `${r.count} rooms`
      r.each = r.price
      r.price = r.each * r.count
    }
    delete r.sig
  }
  // the master bedroom first, then the bedrooms by number; otherwise the bigger room first
  const rank = (r) => (/^Master/.test(r.name) ? 0 : Number((r.name.match(/(\d)/) || [])[1]) || 9)
  out.sort((a, b) => QV_ORDER.indexOf(a.kind) - QV_ORDER.indexOf(b.kind) || (a.kind === 'bed' ? rank(a) - rank(b) : 0) || b.price - a.price)
  return {
    rooms: out,
    simple: out.some((r) => r.from === 'spacecraft'),
    designFee: fee,
    payable: S.payable || S.finalQuoteValue || null,
    list: S.totalQuoteValue || S.subTotal || null,
    saving: S.totalDiscount || S.discount || null,
    gst: S.gst || null,
  }
}

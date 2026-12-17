// Builds the style packs Restyle offers, from SpaceCraft's own data, read-only, into .data/looks.json.
//   npm run looks
// A style pack is one of SpaceCraft's room styles (prototype-3/js/room_styles.js) that the Showroom has rendered
// (showroom/renders/<flat>/index.json): its name and words, its sample pictures, the prompt an image model gets, and
// "shop the look": the catalogue pieces the style names (V2's export, prototype-3/data/v2/hl_catalogue.js) plus a few
// near it in colour. Only an opaque ref, a picture and a kind ("Sofa") ever leave the server; never a name, code or price.
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import crypto from 'node:crypto'
import { ROOT, SC, FLAT, DATA } from '../server/paths.mjs'
import { promptFor } from '../server/prompt.mjs'

const loadScript = (file, name) => {
  const sandbox = { window: {}, console }
  vm.createContext(sandbox)
  vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file })
  return sandbox.window[name]
}

const STYLES = loadScript(path.join(SC, 'prototype-3/js/room_styles.js'), 'SCRoomStyles')
const CAT = loadScript(path.join(SC, 'prototype-3/data/v2/hl_catalogue.js'), 'HL_CATALOGUE')
const flatDir = path.join(SC, 'showroom/renders', FLAT)
const index = JSON.parse(fs.readFileSync(path.join(flatDir, 'index.json'), 'utf8'))

const KIND = {
  'furniture.beds': 'Bed', 'furniture.sofas': 'Sofa', 'furniture.coffee-tables': 'Coffee table', 'furniture.chairs': 'Chair',
  'furniture.dining-tables': 'Dining set', 'furniture.side-tables': 'Side table', 'furniture.storage': 'Storage',
  'furniture.kids': "Kids' furniture",
}
const furniture = (Array.isArray(CAT.furniture) ? CAT.furniture : Object.values(CAT.furniture))
  .filter((f) => f.live !== false && f.thumb_url && KIND[f.category])
const thumbFile = (f) => path.join(SC, 'prototype-3', f.thumb_url.split('?')[0])
const usable = furniture.filter((f) => fs.existsSync(thumbFile(f)))
const byCode = new Map(usable.map((f) => [f.code, f]))
const ref = (id) => crypto.createHash('sha1').update('restyle:' + id).digest('hex').slice(0, 12)

const hex = (h) => (typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h) ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : null)
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

// the pieces a style names, by code (a bed line is its queen bed)
function namedPieces(st) {
  const codes = []
  if (st.kind === 'living') { const t = st.theme || {}; codes.push(t.sofa, t.coffee, t.chair, t.side, t.dining && t.dining['4']) }
  if (st.kind === 'bed' && st.bed) {
    if (st.bed.code) codes.push(st.bed.code)
    else if (st.bed.line) { const q = usable.find((f) => f.code && f.code.startsWith(`HL-BED-${st.bed.line}-Q`)); if (q) codes.push(q.code) }
  }
  return codes.filter(Boolean).map((c) => byCode.get(c)).filter(Boolean)
}

function palette(st) {
  const t = st.theme || {}
  return [st.rug, t.rug, st.curtain && st.curtain.colour, t.curtain && t.curtain.colour, st.bed && st.bed.hex, t.living && t.living.wood].filter((h) => hex(h))
}

// a few more of the same kinds, nearest the style's colours
function nearPieces(st, named, n) {
  const pal = palette(st).map(hex)
  if (!pal.length) return []
  const kinds = st.kind === 'living' ? ['furniture.sofas', 'furniture.chairs'] : ['furniture.beds']
  const taken = new Set(named.map((f) => f.id))
  return usable
    .filter((f) => kinds.includes(f.category) && !taken.has(f.id) && hex(f.params && f.params.fabric))
    .map((f) => ({ f, d: Math.min(...pal.map((p) => dist(p, hex(f.params.fabric)))) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, n)
    .map((x) => x.f)
}

const rooms = index.rooms.map((room) => ({
  key: room.key,
  name: room.name,
  styles: room.styles.map((s) => {
    const st = STYLES.style(s.id) || { id: s.id, kind: room.key === 'kitchen' ? 'kitchen' : 'bed', name: s.name, words: s.words }
    const named = namedPieces(st)
    const pieces = [...named, ...nearPieces(st, named, Math.max(0, 6 - named.length))].slice(0, 6)
    return {
      id: s.id,
      kind: st.kind,
      name: s.name,
      words: s.words,
      samples: s.images.filter((im) => fs.existsSync(path.join(flatDir, im))),
      palette: palette(st),
      prompt: promptFor(room.name, st),
      matches: pieces.map((f) => ({ ref: ref(f.id), kind: KIND[f.category], thumb: path.relative(SC, thumbFile(f)), named: named.includes(f) })),
    }
  }).filter((s) => s.samples.length),
}))

fs.mkdirSync(DATA, { recursive: true })
const out = { built: new Date().toISOString(), flat: FLAT, catalogue: CAT.generated || null, rooms }
fs.writeFileSync(path.join(DATA, 'looks.json'), JSON.stringify(out, null, 1))
const n = rooms.reduce((a, r) => a + r.styles.length, 0), m = rooms.reduce((a, r) => a + r.styles.reduce((b, s) => b + s.matches.length, 0), 0)
console.log(`looks: ${rooms.length} rooms, ${n} styles, ${m} catalogue matches -> ${path.relative(ROOT, path.join(DATA, 'looks.json'))}`)

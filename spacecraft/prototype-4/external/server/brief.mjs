// What a visitor tells us, as SpaceCraft's brief, and the catalogue's pieces they say yes or no to. A customer never picks
// a material, finish or hardware by name (PD's rule): they say how they live (who lives there, how they cook, how they
// sleep), how finished they want the home, maybe a budget, and yes to product photos. SpaceCraft's own rules then dress
// the home from SKU Creator's catalogue (prototype-3 js/rules_complete.js): the photos they liked take their kind's
// place where they fit, curtains on the windows, a false ceiling with cove light, a panelled TV wall, the appliances for
// how they cook, the wardrobes' insides for how they keep clothes. A photo goes out as an unguessable id and a plain
// word or two ("3-seater", "Round"): never the catalogue's name, code, brand or price.
import './catalogue-pick.mjs'   // first: V2's catalogue or V1's, before anything reads one (PD, 15 Nov 2026)
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { token } from '../../../prototype-5/server/public/looks.mjs'
import { loadCatalogue } from '../../../prototype-5/server/catalogue.mjs'
import { themes, tierOf, homeTheme, bedroomWardrobes, shade, rawFurniture } from './themes.mjs'
import { trendTheme, trendLook } from './trends.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const V3 = path.resolve(HERE, '../../../prototype-3')

// ---------------------------------------------------------------- the questions, as the page asks them
export const QUESTIONS = {
  who: { ask: 'Who is moving in?', many: true, options: [
    ['couple', 'Just the two of us'], ['kids', 'Children'], ['parents', 'Parents, or they stay often'], ['wfh', 'Someone works from home'], ['host', 'We have people over a lot']] },
  cook: { ask: 'How do you cook?', options: [['daily', 'Every day, Indian cooking'], ['bake', 'Every day, and we bake'], ['light', 'Light meals, mostly'], ['rare', 'We hardly cook']] },
  sleep: { ask: 'How do you like your bedroom at night?', options: [['dark', 'Dark, curtains that block the light'], ['soft', 'Soft light through the curtains']] },
  level: { ask: 'How finished should it be?', options: [
    ['essential', 'The essentials', 'Kitchen, wardrobes, TV unit and storage, made for your walls'],
    ['complete', 'Ready to live in', 'Adds curtains, a false ceiling with cove light, a panelled TV wall and the furniture'],
    ['luxe', 'Every room finished', 'The finest finishes, ceilings and feature walls in more rooms, the furniture you pick']] },
  // each a range for the whole home: [id, words, at most, at least]
  budget: { ask: 'Roughly what would you like to spend?', options: [
    ['u10', 'Up to ₹10L', 1_000_000, 0], ['u15', '₹10L to ₹15L', 1_500_000, 1_000_000], ['u25', '₹15L to ₹25L', 2_500_000, 1_500_000], ['u40', '₹25L to ₹40L', 4_000_000, 2_500_000], ['o40', 'Over ₹40L', 0, 4_000_000], ['open', 'Not sure yet', 0, 0]] },
}
const ONE = (q, v) => (QUESTIONS[q].options.some(([id]) => id === v) ? v : null)

/** The answers a page sends, checked: unknown values dropped, liked pieces by their public ids. */
export function cleanAnswers(v) {
  storied()
  const a = v && typeof v === 'object' ? v : {}
  const who = Array.isArray(a.who) ? [...new Set(a.who.filter((x) => ONE('who', x)))].sort() : []
  const liked = {}
  for (const k of Object.keys(KINDS)) if (typeof a.liked?.[k] === 'string' && pieceById().has(a.liked[k]) && pieceById().get(a.liked[k]).kind === k) liked[k] = a.liked[k]
  const out = { level: ONE('level', a.level) || 'complete' }
  if (who.length) out.who = who
  for (const q of ['cook', 'sleep', 'budget']) if (ONE(q, a[q])) out[q] = ONE(q, a[q])
  // a budget they said in their own words (the conversation): from and to, rupees, the whole home; it stands for the option
  const r = a.budgetRange, hi = r && Number.isFinite(r.hi) ? Math.round(r.hi / 1000) * 1000 : null, lo = r && Number.isFinite(r.lo) ? Math.round(r.lo / 1000) * 1000 : null
  if (hi && hi >= 200_000 && hi <= 200_000_000) { out.budgetRange = { lo: lo && lo > 0 && lo <= hi ? lo : null, hi }; delete out.budget }
  if (Object.keys(liked).length) out.liked = liked
  if (typeof a.story === 'string' && STORIES[a.story]) out.story = a.story
  return out
}
/** The budget they gave, as a range for the whole home: { lo, hi } rupees (lo null: no floor; hi null: no ceiling), or null. */
export function budgetOf(answers) {
  const a = answers || {}
  if (a.budgetRange && a.budgetRange.hi) return { lo: a.budgetRange.lo || null, hi: a.budgetRange.hi }
  const o = QUESTIONS.budget.options.find(([id]) => id === a.budget)
  return o && (o[2] || o[3]) ? { lo: o[3] || null, hi: o[2] || null } : null
}
/** A budget in plain words: ₹18L to ₹22L, up to ₹15L, over ₹40L. */
export function budgetWords(b) {
  if (!b) return null
  const L = (n) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2).replace(/\.?0+$/, '')}Cr` : `₹${(n / 1e5).toFixed(n % 1e5 ? 1 : 0).replace(/\.0$/, '')}L`)
  return b.lo && b.hi ? `${L(b.lo)} to ${L(b.hi)}` : b.hi ? `up to ${L(b.hi)}` : `over ${L(b.lo)}`
}

// ---------------------------------------------------------------- the brief SpaceCraft reads
/** No budget said: a budget no design reaches, so none is fitted to (SpaceCraft assumes one from the bedrooms otherwise). */
export const NO_BUDGET = 100_000_000
// curtain colours by mood, none of them white (PD, 15 Oct 2026): a sand sheer in the living, ink or taupe in the bedrooms
const CURTAINS = { living: { look: 'sheer', colour: '#b9a58c' }, dark: { look: 'blackout', colour: '#3d4656' }, soft: { look: 'eyelet', colour: '#8a7d6b' } }
const LEVEL = {
  essential: { grade: 'standard', persona: { saver: 0.5, analyst: 0.4, sprinter: 0.1 }, liked: ['sofa', 'coffee'] },
  complete: { grade: 'premium', persona: { analyst: 0.5, visionary: 0.3, sprinter: 0.2 }, liked: ['sofa', 'coffee', 'accentChair', 'dining6', 'dining4'],
    decor: { curtains: ['living', 'bed'], falseCeiling: ['living', 'master'], ceilingLook: { living: 'peripheral', master: 'peripheral' }, lighting: ['living', 'bed'], panelling: [{ room: 'living', wall: 'tv', look: 'fluted' }], painting: ['living'] } },
  luxe: { grade: 'luxe', persona: { visionary: 0.6, analyst: 0.3, sprinter: 0.1 }, liked: ['sofaPremium', 'coffeePremium', 'accentChair', 'dining6', 'dining4', 'bedPremium'],
    decor: { curtains: ['living', 'bed', 'kitchen'], pelmet: ['living', 'master'], falseCeiling: ['living', 'bed', 'kitchen'], ceilingLook: { living: 'stepped', master: 'island', bed: 'peripheral', kitchen: 'peripheral' },
      lighting: 'all', panelling: [{ room: 'living', wall: 'tv', look: 'tvpanel' }, { room: 'master', wall: 'bed', look: 'fluted' }], painting: ['living', 'master'] } },
}
const APPLIANCES = { daily: ['hob5', 'chimney'], bake: ['hob5', 'chimney', 'otg60'], light: ['induction', 'chimney'], rare: ['induction'] }

/** The answers as SpaceCraft's brief ({ persona, signals }, the shape of data/personas.js), for the design worker. With no
 *  budget said, none is fitted to (a very high one), so the home is as finished as they asked; with one, the design is
 *  fitted to it as SpaceCraft fits every first design (js/budget_fit.js). */
// ---------------------------------------------------------------- colour stories
// PD, 7 Nov 2026: "keep an aesthetic and a colour combination, including paint, sofa fabric, wall panelling, dining table.
// Everything needs to follow a colour pattern. Same in the bedrooms ... based on our catalogue". One story a whole-home
// look (v5's looks.mjs THEMES, by name): the catalogue's pieces by the colour in their names (a sofa, an easy chair, a
// coffee table, a dining set; the kinds a visitor picked a photo for keep theirs), its paint shades (the living's, each
// bedroom its own, biggest first), its curtain fabrics' colours and its rugs. No white paint but in Crisp white, which is
// never the default (PD, 15 and 16 Oct 2026)
export const STORIES = {
  'Fresh greens': { words: { sofa: ['sage', 'green', 'oatmeal'], chair: ['sage', 'green', 'terracotta'], coffee: ['oak', 'walnut'], dining: ['oak and sage', 'sage', 'oak'] },
    paint: { living: 'paint-ivory', dining: 'paint-ivory', bedrooms: ['paint-sage-green', 'paint-sand-beige', 'paint-powder-blue'], '*': 'paint-ivory' },
    curtains: { living: '#acbdb5', bed: '#657e65' }, rug: { living: '#b8b49a', bed: '#cfc6b8' } },
  'Warm wood': { words: { sofa: ['oatmeal', 'camel', 'mocha', 'beige'], chair: ['walnut', 'camel', 'terracotta', 'rust'], coffee: ['walnut'], dining: ['walnut'] },
    paint: { living: 'paint-sand-beige', dining: 'paint-sand-beige', bedrooms: ['paint-warm-taupe', 'paint-greige', 'paint-terracotta'], '*': 'paint-sand-beige' },
    curtains: { living: '#eaac90', bed: '#8e6c59' }, rug: { living: '#c2a98a', bed: '#b8a898' } },
  'Soft pastels': { words: { sofa: ['oatmeal', 'sage', 'blush', 'pink', 'beige'], chair: ['sage', 'blush', 'pink', 'camel'], coffee: ['marble', 'oak'], dining: ['sage', 'oak', 'marble'] },
    paint: { living: 'paint-greige', dining: 'paint-greige', bedrooms: ['paint-dusty-rose', 'paint-powder-blue', 'paint-sage-green'], '*': 'paint-greige' },
    curtains: { living: '#dac698', bed: '#98a197' }, rug: { living: '#d9c7c0', bed: '#d6aeaa' } },
  'Cool blues': { words: { sofa: ['ink blue', 'blue', 'slate', 'grey'], chair: ['ink blue', 'blue', 'grey'], coffee: ['oak', 'marble'], dining: ['oak', 'marble', 'black'] },
    paint: { living: 'paint-powder-blue', dining: 'paint-greige', bedrooms: ['paint-greige', 'paint-powder-blue', 'paint-deep-teal'], '*': 'paint-greige' },
    curtains: { living: '#acbdb5', bed: '#465665' }, rug: { living: '#9fb0c0', bed: '#b9cbd8' } },
  'Bold and dark': { words: { sofa: ['charcoal', 'ink blue', 'black', 'slate'], chair: ['ink blue', 'rust', 'charcoal'], coffee: ['black', 'marble', 'walnut'], dining: ['dark walnut', 'black', 'marble', 'walnut'] },
    paint: { living: 'paint-greige', dining: 'paint-greige', bedrooms: ['paint-midnight-blue', 'paint-deep-teal', 'paint-charcoal'], '*': 'paint-greige' },
    curtains: { living: '#acbdb5', bed: '#465665' }, rug: { living: '#4a4b4f', bed: '#2f3d55' } },
  'Bright and playful': { words: { sofa: ['mustard', 'teal', 'green', 'terracotta', 'ink blue'], chair: ['rust', 'mustard', 'teal', 'blue'], coffee: ['oak'], dining: ['oak'] },
    paint: { living: 'paint-ivory', dining: 'paint-ivory', bedrooms: ['paint-mustard-ochre', 'paint-deep-teal', 'paint-terracotta'], '*': 'paint-ivory' },
    curtains: { living: '#dac698', bed: '#dc9659' }, rug: { living: '#c9a04a', bed: '#60847b' } },
  'Classic and rich': { words: { sofa: ['mocha', 'rust', 'brown', 'leather', 'camel'], chair: ['rust', 'camel', 'brown', 'leather'], coffee: ['walnut', 'marble'], dining: ['dark walnut', 'walnut', 'marble'] },
    paint: { living: 'paint-warm-taupe', dining: 'paint-warm-taupe', bedrooms: ['paint-olive', 'paint-terracotta', 'paint-midnight-blue'], '*': 'paint-warm-taupe' },
    curtains: { living: '#d2b49d', bed: '#9a4837' }, rug: { living: '#8e6c59', bed: '#9a4837' } },
  'Clean modern': { words: { sofa: ['grey', 'slate', 'charcoal', 'oatmeal'], chair: ['grey', 'black', 'charcoal'], coffee: ['black', 'oak'], dining: ['black', 'anthracite', 'oak'] },
    paint: { living: 'paint-soft-grey', dining: 'paint-soft-grey', bedrooms: ['paint-greige', 'paint-powder-blue', 'paint-sand-beige'], '*': 'paint-soft-grey' },
    curtains: { living: '#cfcdc8', bed: '#646f75' }, rug: { living: '#cfcdc8', bed: '#8d796e' } },
  'Crisp white': { words: { sofa: ['oatmeal', 'grey', 'beige'], chair: ['oak', 'camel', 'grey'], coffee: ['oak', 'marble'], dining: ['oak', 'marble'] },
    paint: { living: 'paint-warm-white', dining: 'paint-warm-white', bedrooms: ['paint-soft-grey', 'paint-powder-blue', 'paint-sand-beige'], '*': 'paint-warm-white' },
    curtains: { living: '#f3eee2', bed: '#acbdb5' }, rug: { living: '#d8d2c6', bed: '#cfcdc8' } },
}
// ---------------------------------------------------------------- a home's own look: v3's whole-home themes
// PD, 14 Nov 2026: "let's not keep every room with that same bland finish and all wardrobes in that green and golden
// colour. We go with a more medium tone, but with the walls painted so every room looks the part ... the larger homes: we
// can keep it looking more classy. For smaller homes, you keep it looking more functional." And later that day, on a
// visitor's Avalon Park home: "the colours are still the same ... the laminate colour is the same in the kitchen and the
// bedrooms ... we need to enhance the baseline version significantly". A home's look is one of v3's themes
// (prototype-3/js/living_themes.js, researched from Indian homes on 12 Nov 2026; server/themes.mjs picks a home's by its
// size). Its story: the theme's own sofa, centre table, easy chair and dining set (the dining set the size the rules lay),
// its beds' lines, every room painted (living, dining, kitchen, bedrooms, study and dressing room) in its body colour, a
// deeper feature wall on the TV wall and behind each bed (each bedroom its own), its curtains and rugs
const PAINTED = ['living', 'dining', 'bed', 'kitchen', 'study', 'dress']
const darker = (hex, k) => { const n = parseInt(String(hex).slice(1), 16); if (isNaN(n)) return hex; return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * k).toString(16).padStart(2, '0')).join('') }
// the theme's sofa: on SKU Creator V2's catalogue (PD, 15 Nov 2026: server/catalogue-pick.mjs) its line in the theme's own
// fabric (sofaFabric in v3's living_themes.js), the V1 code it names being closed there; on V1's, the code as named. v3's
// living_themes.js does the same (sofaOf)
export function sofaOf(t) {
  const all = rawFurniture(), f = all.find((x) => x.code === t.sofa)
  if (!f || !f.closed || !f.v2_line) return t.sofa
  const same = all.filter((x) => x.source === 'v2' && !x.closed && x.line && x.line.design === f.v2_line.design && x.line.config === f.v2_line.config)
  const p = same.find((x) => x.fabric && x.fabric.id === t.sofaFabric) || same[0]
  return p ? p.code : t.sofa
}
function themeStory(t) {
  const W = t.walls, wardrobes = bedroomWardrobes(t), hex = (code) => (shade(code) || {}).hex
  return { theme: t.id, words: {}, pieces: { sofa: sofaOf(t), coffee: t.coffee, chair: t.chair, dining: t.dining }, beds: t.beds || null,
    paint: { living: W.body, dining: W.body, kitchen: W.body, bedrooms: [W.bed], study: W.body, dress: W.bed, '*': W.body },
    accentPaint: { living: W.accent, bedrooms: t.bedAccents && t.bedAccents.length ? t.bedAccents : [W.bedAccent] }, painting: PAINTED,
    curtainLook: t.curtain.look, curtains: { living: t.curtain.colour, bed: darker(t.curtain.colour, 0.72) }, rug: { living: t.rug, bed: t.rug },
    // its swatch: the walls and their feature colour, the kitchen, two bedrooms' wardrobes, the rug
    swatch: [W.body, W.accent].map((c) => PAINT_HEX[c]).concat([hex(t.cabinets.base), hex(wardrobes[0].shutter), hex((wardrobes[1] || wardrobes[0]).shutter), t.rug]).filter(Boolean) }
}
let STORIED = false
const storied = () => { if (STORIED) return; STORIED = true; for (const t of themes()) STORIES[t.name] = themeStory(t) }
/** A layout's own look (Soc.planOf's info): its size, and the theme picked for it (server/themes.mjs). */
// (and by the city's trend, PD 21 Nov 2026: of its size's themes, the nearer to what its city's customers choose the likelier,
// and the city's trending kitchen and wardrobe shades in its look: server/trends.mjs; none with no city)
export const homeTier = (info) => { storied(); const s = tierOf(info), t = trendTheme(info) || homeTheme(info), trend = t ? trendLook(info, t) : null
  return { tier: s.tier, theme: t ? t.id : null, story: t ? t.name : null, ...(trend ? { trend } : {}) } }
/** The story of a theme, by its name (a whole-home look's), or null. */
export const themeStoryOf = (name) => { storied(); return STORIES[name] && STORIES[name].theme ? STORIES[name] : null }
// each story's colours as a visitor sees them on its swatch: the living's walls, the bedrooms', its curtains and rug (the
// shades' colours as the catalogue's paints carry them)
export const PAINT_HEX = { 'paint-ivory': '#f3eee2', 'paint-sand-beige': '#dccbb0', 'paint-greige': '#cfc6b8', 'paint-powder-blue': '#b9cbd8', 'paint-sage-green': '#a9b49c', 'paint-warm-taupe': '#b8a898',
  'paint-terracotta': '#c47a5a', 'paint-dusty-rose': '#d6aeaa', 'paint-deep-teal': '#2f6b6e', 'paint-midnight-blue': '#2f3d55', 'paint-charcoal': '#4a4b4f', 'paint-mustard-ochre': '#c9a04a',
  'paint-olive': '#8a8a5c', 'paint-soft-grey': '#cfcdc8', 'paint-warm-white': '#f3ede1' }
export const storySwatch = (name) => { storied(); const x = STORIES[name]; if (!x) return null; if (x.swatch) return x.swatch
  return [PAINT_HEX[x.paint.living], ...x.paint.bedrooms.map((c) => PAINT_HEX[c]), x.curtains.living, x.rug.living].filter(Boolean) }
// a story's piece of a kind: the first of its colours a piece's name carries, nearest in size to the one it stands in for
// (a sofa's seats, a dining set's), from the pieces a visitor can see as photos
const nameOfCode = (code) => ((loadCatalogue().furniture.find((f) => f.code === code) || {}).name || '')
const seatsOf = (n) => +((String(n).match(/(\d)[ -]seater/i) || [])[1] || (/sectional|l-shape|chaise/i.test(n) ? 5 : 0))
function storyPiece(kind, words, was) {
  const list = pieces().out[kind] || [], cat = loadCatalogue(), nameOf = (code) => (cat.furniture.find((f) => f.code === code) || {}).name || ''
  const target = was ? seatsOf(nameOf(was)) : 0
  let best = null
  for (const p of list) {
    const n = nameOf(p.code).toLowerCase(), i = words.findIndex((w) => n.includes(w)); if (i < 0) continue
    const score = i * 10 + (target ? Math.abs(seatsOf(n) - target) : 0)
    if (!best || score < best.score) best = { code: p.code, score }
  }
  return best ? best.code : was || null
}
export function briefOf(answers) {
  const a = cleanAnswers(answers), L = LEVEL[a.level], who = new Set(a.who || []), cat = loadCatalogue()
  const byRole = new Map(cat.furniture.filter((f) => f.role).map((f) => [f.role, f.code]))
  const liked = new Map()   // kind -> code: the photos they said yes to first, the level's own pieces for the kinds they left
  for (const [kind, id] of Object.entries(a.liked || {})) liked.set(kind, pieceById().get(id).code)
  const own = new Set(liked.keys())
  for (const role of L.liked) { const code = byRole.get(role); if (!code) continue; const kind = kindOfCode(code); if (kind && !liked.has(kind)) liked.set(kind, code) }
  // the colour story: its pieces for the kinds they left to us, in the level's sizes
  const story = STORIES[a.story] || null
  if (story) for (const [kind, words] of Object.entries(story.words)) if (!own.has(kind) && (liked.has(kind) || L.decor)) { const code = storyPiece(kind, words, liked.get(kind)); if (code) liked.set(kind, code) }
  // a theme's own pieces (its sofa, centre table, easy chair; its dining set as many seats as the level's): each the kind
  // it stands in for, from the catalogue as it is now
  if (story && story.pieces) for (const [kind, want] of Object.entries(story.pieces)) {
    if (own.has(kind) || !(liked.has(kind) || L.decor) || !want) continue
    const code = typeof want === 'string' ? want : (want[seatsOf(nameOfCode(liked.get(kind) || '')) || 6] || want[6] || want[4])
    if (code && kindOfCode(code) === kind) liked.set(kind, code)
  }
  const decor = L.decor ? JSON.parse(JSON.stringify(L.decor)) : story ? {} : null
  if (decor && decor.curtains) {
    const bed = CURTAINS[a.sleep || 'dark']
    decor.curtainLook = { living: CURTAINS.living, master: bed, bed, ...(decor.curtains.includes('kitchen') ? { kitchen: { look: 'roller', colour: '#7a6a55' } } : {}) }
    if (story) { decor.curtainLook.living = { ...decor.curtainLook.living, ...(story.curtainLook ? { look: story.curtainLook } : {}), colour: story.curtains.living }; for (const k of ['master', 'bed']) decor.curtainLook[k] = { ...decor.curtainLook[k], colour: story.curtains.bed } }
  }
  // a home its level paints has its bedrooms painted too, each in the story's shade (a room's shade goes on only where it
  // is painted: js/rules_complete.js story)
  if (story) { decor.paint = story.paint; decor.rug = story.rug; if (decor.painting) decor.painting = [...new Set([...decor.painting, 'bed'])] }
  // a home's own look paints every room, and the walls it picks out in a deeper shade (a theme's story, above)
  if (story && story.painting) decor.painting = [...new Set([...(decor.painting || []), ...story.painting])]
  if (story && story.accentPaint) decor.accentPaint = story.accentPaint
  const wants = ['w_bed', 'w_dining']
  const must = []
  if (who.has('wfh')) { wants.push('w_desk'); must.push('WFH desk') }
  if (who.has('kids')) must.push('kids', 'storage')
  if (who.has('parents')) must.push('parents', 'pooja')
  if (who.has('host')) { must.push('host family'); if (a.level !== 'essential') wants.push('w_sectional') }
  const budget = budgetOf(a)?.hi || 0
  const signals = { grade: L.grade, budgetPeak: budget || NO_BUDGET, wants, mustHaves: must.length ? must : undefined,
    appliances: APPLIANCES[a.cook || 'daily'], internals: who.has('parents') ? ['longHang', 'hanging', 'drawers', 'shelves'] : ['hanging', 'drawers', 'shelves'],
    liked: [...liked.values()], ownLiked: [...liked].filter(([k]) => own.has(k)).map(([, c]) => c), ...(story && story.beds ? { bedLines: story.beds } : {}), ...(story && story.theme ? { theme: story.theme } : { theme: false }), ...(decor ? { decor } : {}) }
  // (theme false: no story picked, so SpaceCraft v3's own home theme, js/living_themes.js home, stays out of it; a visitor's
  // looks are v4's own, painted by server/bake-page.js. 16 Nov 2026: it added the theme's pieces to a villa's budget)
  for (const k of Object.keys(signals)) if (signals[k] === undefined) delete signals[k]
  // liked: the photos they said yes to, to say which did not fit (the level's and the story's own pieces are ours to fit)
  return { persona: L.persona, signals, liked: Object.fromEntries([...liked].filter(([k]) => own.has(k))) }
}

// ---------------------------------------------------------------- the pieces, as photos
// each kind a visitor can say yes to: the catalogue's category, what is left out of it, the plain words on its photo
export const KINDS = {
  sofa: { name: 'Sofa', category: 'furniture.sofas', not: /ottoman|pouf|footstool|bench|cum bed|recliner|\b1[ -]seater\b|^\w+ lounger(, (left|right))?$/i, family: (f) => f.code.replace(/-(L|R)$/, ''),
    order: (f) => (/sectional|l-shape|chaise/i.test(f.name) ? 0 : /lounger/i.test(f.name) ? 1 : /\b[3-9][ -]seater/i.test(f.name) ? 2 : 3),   // a living room's sofa first, the 2-seaters after
    tag: (f) => (/sectional|l-shape|chaise/i.test(f.name) ? 'L-shaped' : /lounger/i.test(f.name) ? 'With a lounger' : (f.name.match(/(\d)[ -]seater/i) || [])[1] ? `${f.name.match(/(\d)[ -]seater/i)[1]}-seater` : 'Sofa') },
  dining: { name: 'Dining set', category: 'furniture.dining-tables', only: /dining/i, tag: (f) => `${/round/i.test(f.name) ? 'Round, ' : ''}${(f.name.match(/(\d)[ -]seater/i) || [])[1] || (f.w_mm > 1600 ? 6 : 4)}-seater` },
  coffee: { name: 'Coffee table', category: 'furniture.coffee-tables', not: /console|sideboard|side table/i, tag: (f) => (/nest/i.test(f.name) ? 'Nesting' : /round|oval/i.test(f.name) ? 'Round' : /square/i.test(f.name) ? 'Square' : 'Rectangular') },
  chair: { name: 'Easy chair', category: 'furniture.chairs', not: /office|study|desk|bar|dining/i, tag: (f) => (/swivel/i.test(f.name) ? 'Swivel' : /barrel/i.test(f.name) ? 'Barrel' : /rocking/i.test(f.name) ? 'Rocker' : 'Lounge') },
  bed: { name: 'Bed', category: 'furniture.beds', only: /\bking\b/i, not: /kid|bunk|single|futon|daybed|wall bed|cot\b|crib/i, family: (f) => f.code.replace(/-(K|Q)(-\d+)?$/, ''),
    tag: (f) => (/storage/i.test(f.name) ? 'King, with storage' : /upholster|fabric|channel|tufted|leather/i.test(f.name) ? 'King, upholstered' : /wood|walnut|oak|teak/i.test(f.name) ? 'King, wooden' : 'King') },
}
// HomeLane's designs made as one (SKU Creator's presets): a TV wall for the living room, a foyer unit fitted to the foyer's
// wall (js/rules_complete.js lays each part by part). Their photos are drawn from their own models (server/render3d.mjs)
const colour = (n) => (/olive/i.test(n) ? 'Olive' : /terra/i.test(n) ? 'Terracotta' : /turquoise|indigo/i.test(n) ? 'Turquoise' : /blue|graphite/i.test(n) ? 'Blue' : /walnut|warm wood/i.test(n) ? 'Warm brown' : /teak/i.test(n) ? 'Honey brown' : null)
Object.assign(KINDS, {
  tvwall: { name: 'TV wall', preset: 'tvWall', tag: (u) => `${/beaded|statement|fluted/i.test(u.name) ? 'Statement wall' : /crockery|glass/i.test(u.name) ? 'With display units' : /floating|suspended/i.test(u.name) ? 'Floating' : 'TV unit and panel'}, ${(u.w_mm / 1000).toFixed(1)} m` },
  foyer: { name: 'Foyer unit', preset: 'foyer', tag: (u) => [/full-height|tall/i.test(u.name) ? 'Full height' : /slim/i.test(u.name) ? 'Slim' : /open shelf/i.test(u.name) ? 'With an open shelf' : /panel/i.test(u.name) ? 'With a wall panel' : 'Shoe cabinet', colour(u.name)].filter(Boolean).join(', ') },
})
const presetsOf = (role) => loadCatalogue().units.filter((u) => u.group === 'Preset' && u.role === role && !/\bwhite\b/i.test(u.name))
const kindOfCode = (code) => { const f = loadCatalogue().furniture.find((x) => x.code === code); if (f) return Object.keys(KINDS).find((k) => KINDS[k].category === f.category) || null
  const u = loadCatalogue().byCode.get(code); return u && u.group === 'Preset' ? Object.keys(KINDS).find((k) => KINDS[k].preset === u.role) || null : null }
// HomeLane's own lines first (HL-, then SpaceCraft's LF-), then the store's; a family (one design in sizes) once
const RANK = (c) => (/^HL-/.test(c) ? 0 : /^LF-/.test(c) ? 1 : 2)
let PIECES = null, BY_ID = null
function pieces() {
  const cat = loadCatalogue()
  if (PIECES && PIECES.release === cat.release) return PIECES
  const out = {}
  for (const [kind, K] of Object.entries(KINDS)) {
    // a foyer unit is fitted to the foyer's wall: no width of its own to show
    if (K.preset) { out[kind] = presetsOf(K.preset).map((u) => ({ id: token('piece', u.code), kind, code: u.code, thumb: null, preset: true, tag: K.tag(u), w: K.preset === 'foyer' ? null : u.w_mm, d: K.preset === 'foyer' ? null : u.d_mm, area: u.w_mm * u.d_mm })); continue }
    const seen = new Set()
    out[kind] = cat.furniture.filter((f) => f.category === K.category && f.thumb && !/\bwhite\b/i.test(f.name) && (!K.only || K.only.test(f.name)) && !(K.not && K.not.test(f.name)) && existsSync(path.join(V3, f.thumb)))
      .sort((a, b) => (K.order ? K.order(a) - K.order(b) : 0) || RANK(a.code) - RANK(b.code))
      .filter((f) => { const fam = K.family ? K.family(f) : f.thumb; if (seen.has(fam)) return false; seen.add(fam); return true })
      .slice(0, 16).map((f) => ({ id: token('piece', f.code), kind, code: f.code, thumb: f.thumb, tag: K.tag(f), w: f.w_mm, d: f.d_mm }))
  }
  PIECES = { release: cat.release, out }; BY_ID = null
  return PIECES
}
function pieceById() {
  if (BY_ID && PIECES && PIECES.release === loadCatalogue().release) return BY_ID
  BY_ID = new Map(Object.values(pieces().out).flat().map((p) => [p.id, p]))
  // a piece in a design that is not on a picker (a level's own, a bed's other size) has a photo too
  for (const f of loadCatalogue().furniture) { const id = token('piece', f.code); if (!BY_ID.has(id) && f.thumb) BY_ID.set(id, { id, kind: kindOfCode(f.code), code: f.code, thumb: f.thumb, tag: null, hidden: true }) }
  return BY_ID
}
/** The photos of one kind a visitor can say yes to: { id, tag, w, d } (mm), most HomeLane's own first. */
export const piecesOf = (kind) => (KINDS[kind] ? pieces().out[kind].map(({ id, tag, w, d, area }) => ({ id, tag, w, d, ...(w == null && area ? { area } : {}) })) : [])   // area: a foyer unit's built size, to sort by
/** A piece in a design: its photo id by its catalogue code, or null (no photo, or not the catalogue's). */
export const photoOf = (code) => { const id = token('piece', code); return pieceById().has(id) ? id : null }
/** Which kind of piece a photo id is, for the page to say what a placed piece is and offer others like it. */
export const kindOfPhoto = (id) => pieceById().get(id)?.kind || null
/** The kinds a liked code went to and where it went: a liked piece the rules could not fit is not in the design. laid: the
 *  presets the design laid (by code, from the design worker). */
export function notPlaced(brief, design, laid = []) {
  const placed = new Set(design.items.map((i) => i.photo).filter(Boolean)), done = new Set(laid)
  return Object.entries(brief.liked || {}).filter(([kind, code]) => (KINDS[kind]?.preset ? !done.has(code) : !placed.has(token('piece', code)))).map(([kind]) => kind)
}

// a photo, made small once (macOS sips, off the server's thread) and kept: the catalogue's pictures are ~1000 px PNGs
const PHOTOS = path.join(tmpdir(), 'sc4x-photos'), making = new Map()
let PRESET_PICTURE = null
/** How a preset's photo is drawn (the server's 3D renderer): code -> Promise of a picture file, or null. */
export const setPresetPicture = (fn) => { PRESET_PICTURE = fn }
export function photoFile(id) {
  const p = pieceById().get(id); if (!p) return Promise.resolve(null)
  if (p.preset) return PRESET_PICTURE ? PRESET_PICTURE(p.code).catch(() => null) : Promise.resolve(null)
  const src = path.join(V3, p.thumb), out = path.join(PHOTOS, `${id}.png`)
  if (!existsSync(src)) return Promise.resolve(null)
  if (existsSync(out) && statSync(out).mtimeMs >= statSync(src).mtimeMs) return Promise.resolve(out)
  if (!making.has(id)) {
    mkdirSync(PHOTOS, { recursive: true })
    making.set(id, new Promise((res) => execFile('sips', ['-Z', '520', src, '--out', out], { timeout: 20_000 }, (e) => { making.delete(id); res(e ? src : out) })))
  }
  return making.get(id)
}
/** Every picker's photos made small ahead, a few at a time (the first visitor to a picker waits for none). */
export async function warmPhotos() {
  const ids = Object.values(pieces().out).flat().filter((p) => !p.preset).map((p) => p.id)
  for (let i = 0; i < ids.length; i += 4) await Promise.all(ids.slice(i, i + 4).map(photoFile))
  return ids.length
}

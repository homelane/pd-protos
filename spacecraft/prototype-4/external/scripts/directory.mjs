// The societies a visitor can find, open or not yet: every residential project in the plan corpus's crawl of a builder's
// site (SpaceCraft Alterego/plan-corpus), one row each, with what a resident knows it by: its name, the township it is in,
// its area and city, its homes (apartments or villas, BHK), how many, how big the land, when the keys come. Open ones are
// those with checked layouts in societies/ (the server marks them; this list doesn't know). Plots, townships that only
// group phases, and phases with no facts of their own are left out; a project listed twice is listed once.
//
//   npm run directory        writes data/directory.json (GENERATED: run this again, don't edit it)
//
// Never the builder's drawings: only the facts its project pages print. Areas group a city's localities so a resident
// can browse by where they live; the zones (Bengaluru only) are for the map on the landing page.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CORPUS = path.resolve(HERE, '../../../plan-corpus')
const OUT = path.resolve(HERE, '../data/directory.json')

const CITY = { Bangalore: 'Bengaluru', Cochin: 'Kochi', 'Delhi-NCR': 'Delhi NCR' }
// Bengaluru's localities as the areas residents name, each in a zone of the city
const AREAS = [
  ['Sarjapur Road', 'south-east', /yamare|kallahalli|ittangur|sarjapur|harlur/i],
  ['Whitefield', 'east', /whitefield|whtefield|nallurhalli/i],
  ['Marathahalli and ORR', 'east', /panathur|kadabeesanahalli/i],
  ['Old Airport Road', 'east', /old airport/i],
  ['Old Madras Road', 'east', /budigere/i],
  ['Hennur and Thanisandra', 'north', /thanisandra|kothanur|horamavu|kammanahalli|gummanahalli/i],
  ['Hebbal and Yelahanka', 'north', /hebbal|yelahanka|vidyaranyapura/i],
  ['Devanahalli', 'north', /devanahall|nandi hills/i],
  ['Electronic City', 'south-east', /electronic city|jigani|begur/i],
  ['Bannerghatta Road', 'south', /bannerghatta|gottigere|akshayanagar/i],
  ['Kanakapura Road and JP Nagar', 'south', /j\.? ?p\.? nagar|kanakapura|uttarahalli|konanakunte/i],
  ['Central Bengaluru', 'central', /vasanth nagar|kensington|promenade|frazer|cooke town|rmv|rv road|koramangala/i],
  ['West Bengaluru', 'west', /rr nagar|tumkur|rajajinagar|mathikere/i],
]
const TOWNSHIP = { TPC: 'The Prestige City', TPCM: 'The Prestige City' }
const GENERIC = /^(apartments?|villas?)$/i

const slugify = (s) => String(s).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48)
// a name as the builder writes it, its odd lower-case word put right ("Silver springs")
const tidy = (s) => s.replace(/(^|\s)([a-z])([a-z]{3,})/g, (m, a, b, c) => a + b.toUpperCase() + c)
const titleCase = (s) => s.replace(/\b([a-z])([a-z]*)/g, (m, a, b) => (m.length <= 2 && /^(rd|of|to)$/i.test(m) ? m.toLowerCase() : a.toUpperCase() + b))
function cleanLocality(s, city) {
  let x = String(s || '').replace(/whtefield/ig, 'Whitefield').replace(/\s+/g, ' ').trim()
  x = x.replace(/,?\s*(Bengaluru|Bangalore|Mumbai)$/i, '').replace(/^STRR,\s*/i, '').replace(/Devanahally/i, 'Devanahalli')
  if (/^the prestige city,/i.test(x)) x = x.replace(/^the prestige city,\s*/i, '').replace(/NH-24,\s*Extension\s*,\s*/i, '')
  x = x.replace(/\s*-\s*/g, '-').replace(/-/g, ' - ').replace(/ , /g, ', ').trim()
  return x && !/^(bangalore|bengaluru)$/i.test(x) ? (x === x.toLowerCase() ? titleCase(x) : x) : city
}
function bhksOf(text, plans) {
  const out = new Set()
  for (const m of String(text || '').matchAll(/(\d+(?:\.\d)?)/g)) { const n = Math.floor(Number(m[1])); if (n >= 1 && n <= 6) out.add(n) }
  for (const p of plans) { const n = Math.floor(Number(String(p.bhk).replace(/[^\d.]/g, ''))); if (n >= 1 && n <= 6) out.add(n) }
  return [...out].sort((a, b) => a - b)
}
// "Meridian Park @ The Prestige City" → name and the township it is in; a generic name ("Apartments @ The Prestige City
// Hyderabad", "Prestige Lakeside Habitat - Villas") takes the place's
function naming(raw) {
  let name = String(raw).replace(/\s+/g, ' ').trim(), township = null, variant = null
  const at = name.match(/^(.*?)\s*@\s*(.+)$/)
  if (at) { name = at[1].trim(); township = TOWNSHIP[at[2].trim()] || at[2].trim().replace(/\s+(Sarjapur|Indirapuram|Hyderabad|Mulund)$/i, '') }
  const dash = name.match(/^(.*?)\s+-\s+(Apartments?|Villas?)$/i)
  if (dash) { name = dash[1]; variant = dash[2] }
  if (GENERIC.test(name) && township) { variant = name; name = township; township = null }
  name = name.replace(/\s+Villa$/i, (m) => { variant = 'Villas'; return '' }).replace(/\s+-\s+Villas$/i, '').replace(/\s+Phase\.?\s*(\d+|II|III)$/i, (m) => ` Phase ${m.replace(/\D*(\d+|II|III)$/i, '$1')}`).replace(/ Phase 2$/, ' Phase 2').trim()
  return { name, township, variant }
}

const corpus = JSON.parse(readFileSync(path.join(CORPUS, 'prestige/projects.json'), 'utf8'))
const plans = JSON.parse(readFileSync(path.join(CORPUS, 'prestige/plans.json'), 'utf8')).filter((p) => p.kind === 'unit')
const byProject = new Map()
for (const p of plans) { if (!byProject.has(p.project)) byProject.set(p.project, []); byProject.get(p.project).push(p) }

const rows = new Map()
for (const p of corpus.projects) {
  if (!p.city || !p.locality || p.propertyType === 'Plot' || (p.children || []).length) continue
  const city = CITY[p.city] || p.city, { name, township, variant } = naming(p.name)
  const units = byProject.get(p.slug) || []
  const kind = p.propertyType === 'Villa' || /villa/i.test(variant || '') ? 'villas' : 'apartments'
  const forms = [...new Set(units.map((u) => u.form).filter((f) => f && f !== 'villa'))].map((f) => `${f}s`)
  for (const f of ['sky mansion', 'villament', 'duplex']) if (new RegExp(f, 'i').test(p.bedrooms || '') && !forms.includes(`${f}s`)) forms.push(f === 'duplex' ? 'duplexes' : `${f}s`)
  const locality = cleanLocality(p.locality, city), area = city === 'Bengaluru' ? AREAS.find(([, , re]) => re.test(locality)) : null
  // elsewhere a locality's last part is the area people say ("Yogi Hills, Mulund": Mulund)
  const place = area ? area[0] : locality.split(',').pop().trim().replace(/^(?:near|adjoining)\s+(.*?)(?:\s+Junction)?$/i, '$1')
  const slug = GENERIC.test(p.slug) || ['villa', 'apartment'].includes(p.slug) ? slugify(`${name} ${kind}`) : p.slug
  const acres = Number(String(p.landSize || '').replace(/[^\d.]/g, '').replace(/^\./, '')) || null
  if (!bhksOf(p.bedrooms, units).length && !(Number(p.units) > 0)) continue   // a phase with no facts of its own
  const row = { slug, name: tidy(name), township, builder: 'Prestige Group', city, locality: locality.length > 34 ? place : locality, area: place, zone: area ? area[1] : null, kind, forms,
    bhk: bhksOf(p.bedrooms, units), homes: Number(p.units) > 0 ? Number(p.units) : null, acres: acres && acres < 1000 ? acres : null,
    possession: /^\d{4}-\d{2}/.test(p.possession || '') ? p.possession.slice(0, 7) : null, status: p.status || null, plans: units.filter((u) => !u.duplicateOf).length }
  // listed twice (Prestige Aspen Greens and Aspen Greens @ The Prestige City; Silver Spring and Silver Springs): once, with the most said
  const key = `${city}|${kind}|${name.toLowerCase().replace(/^prestige\s+/, '').replace(/[^a-z0-9]/g, '').replace(/s$/, '')}`
  const was = rows.get(key), said = (r) => ['homes', 'possession', 'acres', 'township'].filter((k) => r[k]).length + (r.plans ? 2 : 0) + (r.slug === p.slug && !/^prestige-/.test(r.slug) ? 1 : 0)
  if (!was || said(row) > said(was)) rows.set(key, was ? { ...row, plans: Math.max(row.plans, was.plans), bhk: [...new Set([...row.bhk, ...was.bhk])].sort((a, b) => a - b) } : row)
}
const societies = [...rows.values()].sort((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name))
const seen = new Set()
for (const s of societies) { if (seen.has(s.slug)) s.slug = slugify(`${s.slug}-${s.city}`); seen.add(s.slug) }
mkdirSync(path.dirname(OUT), { recursive: true })
writeFileSync(OUT, JSON.stringify({ generated: new Date().toISOString().slice(0, 10), by: 'scripts/directory.mjs', source: `plan-corpus/prestige/projects.json (crawled ${String(corpus.crawled || '').slice(0, 10)})`,
  zones: ['north', 'east', 'south-east', 'south', 'west', 'central'], areas: AREAS.map(([name, zone]) => ({ name, zone })), societies }, null, 1) + '\n')
const cities = societies.reduce((t, s) => ((t[s.city] = (t[s.city] || 0) + 1), t), {})
console.log(`${societies.length} societies → ${path.relative(process.cwd(), OUT)}`, cities)

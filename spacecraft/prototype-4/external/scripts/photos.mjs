// A real picture of every society a visitor can look for: the builder's own photograph of the project, the one its
// project listing shows (prestigeconstructions.com, the same public API the plan corpus is crawled from:
// plan-corpus/crawl-prestige.mjs). The landing page's cards, the search, a society's page and the hero show it; a
// society without one keeps its drawn picture.
//
//   npm run photos               data/photos/<slug>.jpg for every society in the directory, and data/photos.json
//   npm run photos -- --refresh  downloads every photo again (else one already on disk is kept)
//
// The photos are the builder's, not ours: kept on this Mac (data/photos/ is not in git, like the plan corpus's images).
// Putting the visitor page online with them is PD's call, and needs the builder's say-so. Only the project's own
// picture is read: never its plans, prices or sales contacts. Each is made at most 960 px wide (macOS sips).
import { writeFileSync, mkdirSync, existsSync, statSync, renameSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { list } from '../server/directory.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DIR = path.resolve(HERE, '../data/photos')
const OUT = path.resolve(HERE, '../data/photos.json')
const SITE = 'https://www.prestigeconstructions.com'
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) HomeLane-Protos-society-photos/1.0'
const WIDE = 960
const REFRESH = process.argv.includes('--refresh')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// the builder's projects, each with its picture (one call, as the site's own listing page makes it)
async function projects() {
  const res = await fetch(`${SITE}/api/apicall`, {
    method: 'POST',
    headers: { 'User-Agent': UA, Authorization: '', 'Content-Type': 'application/x-www-form-urlencoded', Referer: `${SITE}/residential-projects` },
    body: new URLSearchParams({ dynamicurl: 'managecontent/v2/projectinventorycms/list', propertycategory: 'Residential', is_available: '', CityText: '', page: 1, size: 1000, minprice: '' }),
  })
  if (!res.ok) throw new Error(`project list: HTTP ${res.status}`)
  const j = await res.json()
  return (j.data || []).filter((p) => /^https:\/\/[a-z0-9.-]+\.cloudfront\.net\/projectimage\/[\w-]+\.(jpe?g|png|webp)$/i.test(p.ProjectImage || ''))
    .map((p) => ({ slug: p.Project_slug, name: p.ProjectName, city: p.CityText, image: p.ProjectImage }))
}
// a name as both sides write it: "Prestige Meridian Park @TPC" and "Meridian Park" are one
const key = (s) => String(s || '').toLowerCase().replace(/@.*$/, '').replace(/\b(prestige|the|phase\s*[ivx\d]+)\b/g, '').replace(/[^a-z0-9]/g, '')
const CITY = { bangalore: 'bengaluru', cochin: 'kochi', 'delhi-ncr': 'delhi ncr' }
const city = (c) => CITY[String(c || '').toLowerCase()] || String(c || '').toLowerCase()

const all = await projects()
const socs = list()
mkdirSync(DIR, { recursive: true })
const photos = {}, missing = []
for (const s of socs) {
  const p = all.find((x) => x.slug === s.slug) || all.find((x) => key(x.name) === key(s.name) && city(x.city) === city(s.city)) || all.find((x) => key(x.name) === key(s.name))
  if (!p) { missing.push(`${s.slug} (${s.name}, ${s.city})`); continue }
  const file = path.join(DIR, `${s.slug}.jpg`)
  if (REFRESH || !existsSync(file)) {
    const res = await fetch(p.image, { headers: { 'User-Agent': UA, Referer: SITE } })
    const buf = Buffer.from(await res.arrayBuffer())
    // a picture, or nothing: the bytes must be a JPEG, PNG or WebP before anything reads them
    const isImg = (buf[0] === 0xff && buf[1] === 0xd8) || buf.subarray(0, 4).toString('hex') === '89504e47' || buf.subarray(8, 12).toString() === 'WEBP'
    if (!res.ok || !isImg) { missing.push(`${s.slug} (its picture: HTTP ${res.status})`); continue }
    const raw = `${file}.part`
    writeFileSync(raw, buf)
    const w = Number(execFileSync('sips', ['-g', 'pixelWidth', raw], { encoding: 'utf8' }).match(/pixelWidth:\s*(\d+)/)?.[1] || 0)
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', ...(w > WIDE ? ['--resampleWidth', String(WIDE)] : []), raw, '--out', `${file}.tmp.jpg`], { stdio: 'ignore' })
    rmSync(raw); renameSync(`${file}.tmp.jpg`, file)
    await sleep(150)
  }
  const dims = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file], { encoding: 'utf8' })
  const w = Number(dims.match(/pixelWidth:\s*(\d+)/)?.[1] || 0), h = Number(dims.match(/pixelHeight:\s*(\d+)/)?.[1] || 0)
  photos[s.slug] = { by: s.builder || 'Prestige Group', project: p.slug, w, h, bytes: statSync(file).size, from: p.image }
}
writeFileSync(OUT, JSON.stringify({ generated: new Date().toISOString(), source: `${SITE}/residential-projects (each project's own picture, ProjectImage)`,
  note: 'The builder\'s photographs, kept on this Mac (data/photos/ is not in git). Putting them online needs the builder\'s say-so.', photos }, null, 1) + '\n')
const n = Object.keys(photos).length, mb = Object.values(photos).reduce((t, p) => t + p.bytes, 0) / 1e6
console.log(`${n} of ${socs.length} societies have a photo (${mb.toFixed(1)} MB in data/photos/)`)
if (missing.length) console.log(`no photo for ${missing.length}:\n  ${missing.join('\n  ')}`)

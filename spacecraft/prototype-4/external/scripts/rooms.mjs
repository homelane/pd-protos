// Every public home designed as a visitor first sees it, each room judged by what the builder's sheet calls it (PD, 7 Nov
// 2026: "This is the customer-facing version, so it cannot have any space for error ... There are spaces that we're
// leaving blank, like the sofa"). A living space is one room, its living, dining and family parts together where no wall
// stands between them (PD, later on 7 Nov: "Living and dining is basically the same room"): it has its sofa somewhere in
// it, and a dining table where a part of it is a dining room or the space is 150 sq ft or more. A bedroom has its bed, a
// kitchen its units. Those are fails. A living space with no TV unit, a smaller one with no dining table, and a bedroom
// whose wardrobe is in no room (its own, or a dressing room) are warnings.
//   node scripts/rooms.mjs [--shards 5] [--only slug[/id],...]     exit 0 all hold, 1 a fail, 2 it did not run
// The release gate runs it (tools/release/checks.mjs, check v4rooms). Designs only: nothing is saved or sent.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d }
const SHARD = arg('--shard'), ONLY = arg('--only') ? arg('--only').split(',') : null
const LIVING_DINING_MIN_SQFT = 150

// the public homes, in a fixed order: every checked layout of every society
async function homes() {
  const Soc = await import('../server/societies.mjs')
  const out = []
  for (const s0 of Soc.list()) {
    const s = Soc.get(s0.slug)
    for (const l of s.layouts) {
      if (l.status !== 'checked' || !(l.plan || l.floors)) continue
      const id = `${s.slug}/${l.id}`
      if (ONLY && !ONLY.some((o) => o === s.slug || o === id)) continue
      out.push({ slug: s.slug, id: l.id })
    }
  }
  return out
}

// what a visitor sees of one design, room by room
function judge(home, d) {
  const fails = [], warns = [], byName = new Map(), lv = (t) => /^(living|livingDining|dining)$/.test(t)
  // a room by its name, a living space by its open space: its parts together under one name
  const keyOf = (room) => (lv(room.type) && room.joins != null ? `space ${room.floor || 0}.${room.joins}` : room.name)
  for (const room of d.rooms) (byName.get(keyOf(room)) || byName.set(keyOf(room), []).get(keyOf(room))).push(room)
  const spaceName = (rs) => [...new Set(rs.map((x) => x.name))].join(' + ')
  const kinds = (rooms) => d.items.filter((i) => rooms.some((x) => x.id === i.room)).map((i) => i.kind)
  const has = (rooms, re) => kinds(rooms).some((k) => re.test(k))
  const sqft = (rooms) => rooms.reduce((a, x) => a + x.w * x.d, 0) / 92903
  const named = [...byName]
  const dressed = named.filter(([, rs]) => rs[0].type === 'dressing' && has(rs, /wardrobe/)).length
  let bare = 0
  for (const [key, rs] of named) {
    const t = rs[0].type, nm = /^space /.test(key) ? spaceName(rs) : key, at = (what) => `${home}, ${nm}: ${what}`
    if (lv(t)) {
      const types = new Set(rs.map((x) => x.type)), sitting = types.has('living') || types.has('livingDining')
      if (sitting && !has(rs, /^sofa/)) fails.push(at('no sofa'))
      if (sitting && has(rs, /^sofa/) && !has(rs, /^tv-unit/)) warns.push(at('no TV unit'))
      if (!has(rs, /^dining/)) { if (types.has('dining')) fails.push(at('no dining table')); else if (types.has('livingDining')) (sqft(rs) >= LIVING_DINING_MIN_SQFT ? fails : warns).push(at('no dining table')) }
      continue
    }
    if (t === 'bedroom' && !has(rs, /^bed$/)) fails.push(at('no bed'))
    if (t === 'bedroom' && !has(rs, /wardrobe/)) bare++
    if (t === 'kitchen' && !has(rs, /^cabinet/)) fails.push(at('no kitchen units'))
  }
  if (bare > dressed) warns.push(`${home}: ${bare - dressed} bedroom${bare - dressed > 1 ? 's' : ''} with no wardrobe of ${bare > 1 ? 'their' : 'its'} own or in a dressing room`)
  return { fails, warns }
}

// one shard: its homes designed one after another, a line of JSON each
async function shard(k, n) {
  process.env.SC4X_3D = '0'
  const keep = setInterval(() => {}, 1000)
  const S = await import('../server/server.mjs'), Soc = await import('../server/societies.mjs')
  const all = await homes()
  for (const [i, h] of all.entries()) {
    if (i % n !== k) continue
    const s = Soc.get(h.slug), l = Soc.layoutOf(s, h.id), home = `${h.slug}/${h.id}`
    const info = { society: s, layout: l, plan: l.plan, names: l.names || null, floors: l.floors ? l.floors.map((f) => ({ level: f.level, name: f.name, names: f.names || null, plan: f.plan, offset: f.offset })) : null }
    let rec
    try {
      const r = await S.designLayout(info, { name: l.name }, {}, {}, S.visitorAnswers({ level: 'complete' }, {}, info))   // as a visitor first sees it: the home's own look, by its size
      rec = { home, ...judge(home, r.design) }
    } catch (e) { rec = { home, fails: [`${home}: not designed (${String(e.message || e).slice(0, 160)})`], warns: [] } }
    process.stdout.write(JSON.stringify(rec) + '\n')
  }
  clearInterval(keep)
  process.exit(0)
}

async function main() {
  const n = Math.max(1, Number(arg('--shards', 5))), self = fileURLToPath(import.meta.url), t0 = Date.now()
  const total = (await homes()).length
  const recs = []
  const runs = Array.from({ length: n }, (_, k) => new Promise((res) => {
    const args = [self, '--shard', `${k}/${n}`, ...(ONLY ? ['--only', ONLY.join(',')] : [])]
    const p = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'], env: process.env })
    let buf = '', err = ''
    p.stdout.on('data', (c) => { buf += c; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (line.startsWith('{')) { try { recs.push(JSON.parse(line)) } catch {} } } })
    p.stderr.on('data', (c) => { err += c })
    p.on('close', (code) => res({ code, err }))
  }))
  const ends = await Promise.all(runs)
  const broke = ends.filter((e) => e.code !== 0)
  recs.sort((a, b) => a.home.localeCompare(b.home))
  const fails = recs.flatMap((r) => r.fails), warns = recs.flatMap((r) => r.warns)
  for (const f of fails) console.log(`  FAILS  ${f}`)
  for (const w of warns) console.log(`  WARNS  ${w}`)
  console.log(`\n${recs.length} of ${total} public homes designed in ${Math.round((Date.now() - t0) / 1000)} s: ${fails.length ? `${fails.length} rooms without their main piece` : 'every room has its main piece'}${warns.length ? `, ${warns.length} to look at` : ''}.`)
  if (broke.length || recs.length < total) { console.log(broke.map((b) => b.err.trim().split('\n').slice(-6).join('\n')).join('\n')); process.exit(2) }
  process.exit(fails.length ? 1 : 0)
}

if (SHARD) { const [k, n] = SHARD.split('/').map(Number); await shard(k, n) } else await main()

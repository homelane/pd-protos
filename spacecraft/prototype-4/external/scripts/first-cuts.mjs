// Each home's first draft, made ahead by the running server (server/firstcuts.mjs): how many are current, out of date or
// still to make, and making them again now, the homes named first (after a fix, so it shows on the next open).
//   npm run first-cuts                          where they stand
//   npm run first-cuts -- all                   every one missing or out of date, queued
//   npm run first-cuts -- eden-park[/a1]        a society's (or one layout's), both ways round, queued first
//   npm run first-cuts -- eden-park/a1 --force  made again even if current
const base = process.env.SC4X_URL || 'http://127.0.0.1:5212'
const arg = process.argv.slice(2).find((a) => !a.startsWith('--')), force = process.argv.includes('--force')
const show = (s) => console.log(`${s.fresh} current, ${s.stale} out of date, ${s.missing} to make; ${s.queued} queued${s.making ? `, making ${s.making}` : ''}${s.waiting ? ` (waiting: ${s.waiting})` : ''}; ${s.previewed ?? 0} with their rooms' other layouts; ${s.made} made since the server started${s.failed ? `, ${s.failed} failed` : ''}\nkept in ${s.kept}`)
try {
  const r = arg
    ? await fetch(`${base}/api/admin/first-cuts`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(arg === 'all' ? {} : { only: arg, force }) })
    : await fetch(`${base}/api/admin/first-cuts`)
  const s = await r.json()
  if (!r.ok) throw new Error(s.error || `HTTP ${r.status}`)
  if (arg) console.log(`${s.asked} draft(s) asked for`)
  show(s)
} catch (e) {
  console.error(`The visitor server isn't answering on ${base} (${e.message}). Start it: node server/server.mjs`)
  process.exit(1)
}

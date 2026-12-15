// npm run status: which apps are up, where to open them, which ledger each talks to, and where the sandbox stands.
import { fileURLToPath } from 'node:url'
import { APPS, SHARED_LEDGER, bold, dim, green, ledgerDefaults, listener, loadCatalogue, pad, portBusy, probe, red, yellow } from './lib.mjs'

export async function status({ print = true } = {}) {
  const defaults = Object.fromEntries(ledgerDefaults().map((d) => [d.app, d.url]))
  const rows = await Promise.all(APPS.map(async (a) => {
    const h = await probe(a.health, 1500)
    const up = Boolean(h && h.ok)
    const busy = up ? true : (await Promise.all(a.ports.map(portBusy))).some(Boolean)
    let ledger = ''
    if (a.key === 'website' || a.key === 'timeline') {
      const l = up ? listener(a.ports[0]) : null
      ledger = (l && l.ledger) || defaults[a.key === 'website' ? 'AEO website' : 'Timeline'] || ''
    } else if (a.key === 'spacecraft') ledger = defaults['SpaceCraft (roster_link.js)'] || ''
    else if (a.key === 'showcase') ledger = defaults['AI Showcase (journey 10)'] || ''
    const state = up ? 'up' : busy ? 'blocked' : 'down'
    return { a, state, ledger, health: h && h.json }
  }))
  if (!print) return rows

  console.log(bold('Protos status'))
  for (const r of rows) {
    const s = r.state === 'up' ? green('up     ') : r.state === 'blocked' ? red('blocked') : dim('down   ')
    const led = r.ledger ? (r.ledger === SHARED_LEDGER ? dim(`ledger ${r.ledger}`) : yellow(`ledger ${r.ledger}`)) : ''
    console.log(`  ${s} ${pad(r.a.name, 34)} ${pad(r.state === 'up' ? r.a.open : dim(r.a.open), 40)} ${dim(':' + r.a.ports.join(' :'))}  ${led}`)
    if (r.state === 'blocked') console.log(`          ${red('something else holds')} ${r.a.ports.join(', ')}`)
  }
  const sb = rows.find((r) => r.a.key === 'sandbox')
  if (sb.state === 'up' && sb.health) {
    const saves = await probe('http://127.0.0.1:5280/api/savepoints', 1500)
    const names = ((saves && saves.json && saves.json.savepoints) || []).map((s) => s.name)
    console.log(`\n  ${bold('Sandbox')}  day ${sb.health.today} · ${sb.health.homes} homes · ${sb.health.live.n} events · save points: ${names.join(', ') || 'none'}`)
  }
  const dev = rows.find((r) => r.a.key === 'roster-dev')
  if (dev.state === 'up' && dev.health) console.log(`  ${bold('Dev ledger')}  ${dev.health.homes} homes · ${dev.health.live.n} live events ${dim('(no app points here by default)')}`)
  try {
    const cat = loadCatalogue()
    console.log(`  ${bold('SpaceCraft catalogue')}  ${cat.items.length} SKUs from SKU Creator ${dim('(npm run export:spacecraft -w server to refresh)')}`)
  } catch {}
  const off = rows.filter((r) => r.ledger && r.ledger !== SHARED_LEDGER)
  if (off.length) console.log(yellow(`\n  ${off.map((r) => r.a.name).join(', ')} not on the shared ledger ${SHARED_LEDGER}`))
  return rows
}

if (fileURLToPath(import.meta.url) === process.argv[1]) await status()

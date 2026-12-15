import { LEDGER, initDb } from '../lib/api.js'
import { APPS } from '../lib/apps.js'
import { trailLine } from '../lib/trail.js'
import { orderUrl } from '../lib/router.js'

// The last things that happened anywhere, newest first, so a screen shows what another screen just did.
const jhAgo = (r) => {
  if (!r.seenAt) return ''
  const s = Math.round((Date.now() - r.seenAt) / 1000)
  return s < 10 ? 'just now' : s < 60 ? `${s} s ago` : `${Math.round(s / 60)} min ago`
}
export function JustHappened({ max = 3 }) {
  if (!LEDGER.online) return null
  const DB = initDb()
  const rows = (LEDGER.recent || []).slice(0, max)
  if (!rows.length) return null
  return (
    <div className="jh" role="status" aria-live="polite">
      <span className="jh__lbl">Just happened</span>
      {rows.map((r) => {
        const app = APPS[r.app] || { label: r.app || r.source, hue: '#646363' }
        let text
        try {
          text = trailLine({ ...r, at: new Date(r.at) }, DB.book.byId[r.order_id])
        } catch (e) {
          text = r.type
        }
        return (
          <a key={r.id} className="jh__item" href={`${orderUrl(r.order_id)}?tab=trail`} style={{ '--hue': app.hue }}>
            <b>{app.label}</b>
            <span className="num">{r.order_id}</span>
            <span className="jh__text">{text}</span>
            <span className="muted">{jhAgo(r)}</span>
          </a>
        )
      })}
    </div>
  )
}

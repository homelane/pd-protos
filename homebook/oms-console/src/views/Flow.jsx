import { useMemo } from 'react'
import { initDb, LEDGER } from '../lib/api.js'
import { APPS, APP_ORDER, appOf } from '../lib/apps.js'
import { orderUrl } from '../lib/router.js'
import { fmtD } from '../model/rules.js'
import { TESTSET } from '../data/testset.js'

// Flow. The connected system, read from the ledger: which apps write to Roster, what each writes,
// and the homes they have written to, app by app. Every cell opens that home's trail on that app.
const FL_JOURNEY = [
  'website',
  'salesforce',
  'recorder',
  'spacecraft',
  'timeline',
  'orderwise',
  'rules',
  'planning',
  'vendor',
  'insitepro',
  'customer',
  'roster',
]
const FL_STAGE_ORDER = [
  'lead',
  'order_booked',
  'design_in_progress',
  'design_signed_off',
  'r2p_done',
  'in_production',
  'dispatched',
  'delivered_at_site',
  'installed',
  'handed_over',
]

export function Flow({ scope }) {
  const DB = initDb()
  const homes = useMemo(() => {
    const ids = [...(LEDGER.homes || [])]
    return ids
      .map((id) => DB.book.byId[id])
      .filter(Boolean)
      .sort((a, b) => FL_STAGE_ORDER.indexOf(a.status) - FL_STAGE_ORDER.indexOf(b.status))
      .map((s) => {
        const counts = {}
        for (const e of s.events || []) counts[appOf(e)] = (counts[appOf(e)] || 0) + 1
        const last = (s.events || [])[s.events.length - 1]
        return { s, counts, total: (s.events || []).length, last }
      })
  }, [LEDGER.applied])
  const totals = {}
  for (const h of homes) for (const [k, v] of Object.entries(h.counts)) totals[k] = (totals[k] || 0) + v
  return (
    <div className="lead">
      <div className="ov__head">
        <h1>Flow</h1>
        <span className="muted num">
          {LEDGER.online
            ? `Ledger connected · ${homes.length} homes written by the connected apps · ${LEDGER.applied} live events`
            : LEDGER.mode === 'snapshot'
              ? `Ledger not running · the test set as bundled on ${fmtD(LEDGER.snapshotAt)} · ${homes.length} homes`
              : 'Ledger offline · start it with npm start in the server folder to see the connected homes'}
        </span>
      </div>
      <section className="card pad">
        <div className="ov__h">
          <h3>Who writes what</h3>
          <span className="muted small">every fact has one owner; Roster's ledger keeps them all in order</span>
        </div>
        <div className="flow__apps">
          {FL_JOURNEY.map((k) => (
            <div key={k} className="flow__app" style={{ '--hue': APPS[k].hue }}>
              <b>{APPS[k].label}</b>
              <span className="small muted">{APPS[k].does}</span>
              <span className="num flow__n">{totals[k] || 0}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="card pad">
        <div className="ov__h">
          <h3>The homes, app by app</h3>
          <span className="muted small">events each app wrote · click a number for that part of the trail</span>
        </div>
        {homes.length === 0 ? (
          <p className="muted">
            No home has live events yet. Run the showcase (node scripts/showcase.js in the server folder) or send something from SpaceCraft,
            Timeline or InsitePro.
          </p>
        ) : (
          <div className="tablewrap">
            <table className="dist flow__table">
              <thead>
                <tr>
                  <th>Home</th>
                  <th>Where it stands</th>
                  {FL_JOURNEY.map((k) => (
                    <th key={k} className="r" title={APPS[k].label}>
                      {APPS[k].short}
                    </th>
                  ))}
                  <th className="r">All</th>
                  <th>Last</th>
                </tr>
              </thead>
              <tbody>
                {homes.map(({ s, counts, total, last }) => (
                  <tr key={s.id}>
                    <td>
                      <a href={`${orderUrl(s.id)}?tab=trail`} style={{ whiteSpace: 'nowrap' }}>
                        <b className="num">{s.id}</b>
                      </a>
                      <div className="muted small">
                        {s.site.config} · {(TESTSET.find((t) => t.id === s.id) || {}).stage || 'test set'}
                      </div>
                    </td>
                    <td>{s.statusLabel}</td>
                    {FL_JOURNEY.map((k) => (
                      <td key={k} className="r num">
                        {counts[k] ? (
                          <a className="flow__cell" style={{ '--hue': APPS[k].hue }} href={`${orderUrl(s.id)}?tab=trail&app=${k}`}>
                            {counts[k]}
                          </a>
                        ) : (
                          <span className="muted">·</span>
                        )}
                      </td>
                    ))}
                    <td className="r num">
                      <b>{total}</b>
                    </td>
                    <td className="small muted">{last ? `${fmtD(last.at)} · ${APPS[appOf(last)].label}` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

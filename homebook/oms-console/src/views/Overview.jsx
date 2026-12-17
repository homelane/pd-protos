import { useState, useEffect, useMemo } from 'react'
import { listOrders, scopedStates } from '../lib/api.js'
import { FAULT_AREAS } from '../model/vocab.js'
import { loadPolicy, setGateMode, gateReadiness } from '../model/policy.js'
import { homesUrl, askUrl, go } from '../lib/router.js'
import { plural, inr } from '../lib/format.js'
import { costByArea, qualityMetrics } from '../data/bill.js'
import { unansweredHours } from '../model/predict.js'
import { liveStates, scoreStates, bookFigures, sopFigures, groupRows } from '../lib/figures.js'
import { STAGE_LABEL, STAGE_OPTIONS } from '../lib/stage.js'

// The leadership summary, one fold. Counts and rupees first; where the issues sit, ours before the
// customer's; the order book that is not yet a sale; then one distillation. Built to read the same at
// twenty homes and at two thousand: nothing here grows with the book except the numbers.
const OV_DIMS = [
  { id: 'city', label: 'City', of: (r) => r.city },
  { id: 'showroom', label: 'Showroom', of: (r) => r.showroom || '·' },
  { id: 'stage', label: 'Stage', of: (r) => STAGE_LABEL[r.stage] || r.stage },
]
const STAGE_ORDER = STAGE_OPTIONS.map(([, l]) => l)

export function Overview({ scope, query = {} }) {
  const [rows, setRows] = useState(null)
  const [dim, setDim] = useState(query.dim || (scope.cities ? 'showroom' : 'city'))
  const [policy, setPolicy] = useState(loadPolicy())
  const [showAll, setShowAll] = useState(false)
  useEffect(() => {
    let alive = true
    listOrders({ status: 'active', scope }).then((r) => {
      if (alive) setRows(r.rows)
    })
    return () => {
      alive = false
    }
  }, [scope.persona, (scope.cities || []).join()])
  const states = useMemo(() => (rows ? liveStates(scopedStates(scope)) : []), [rows, scope.persona])
  const money = useMemo(() => scoreStates(states, { money: true }), [states])
  if (!rows) return <div className="card pad skeleton">Deriving the book</div>
  const title = scope.cities ? scope.cities[0] : 'HomeLane'
  const { ours, cust, clean, late, orderBook, cancelHigh, cancelMargin, riskHigh, riskCost } = bookFigures(money)
  const costSoFar = money.reduce((a, x) => a + x.m.unplanned + x.m.time.total, 0)
  const sop = sopFigures(states)
  const trail = sop.trail,
    closed = sop.closed,
    sopPct = sop.pct
  // where the issues sit: homes and rupees by fault area, ours first
  const costArea = costByArea(states)
  const areas = Object.values(FAULT_AREAS)
    .map((f) => {
      const hs = money.filter((x) => x.faults.includes(f.id))
      const c = costArea[f.id] || { total: 0, homes: new Set(), days: 0 }
      return { ...f, n: hs.length, rupees: c.total, touched: c.homes.size, days: c.days }
    })
    .sort((a, b) => (a.ours === b.ours ? b.rupees - a.rupees : a.ours ? -1 : 1))
  // what to do this week, each with the homes behind it
  const homes = (p) => homesUrl({ ...p })
  const unanswered = money.filter((x) => unansweredHours(x.st) >= 24)
  const oursSoon = ours.filter((x) => x.st.handover.daysToBreach >= 0 && x.st.handover.daysToBreach <= 14)
  const openAsks = sop.stale
  const closedQ = qualityMetrics(scopedStates(scope).filter((st) => st.bookedAt))
  const acts = [
    {
      n: cancelHigh.length,
      who: 'Sales champ and designer',
      what: 'Call, move the design forward, collect to 20%',
      why: `${inr(cancelMargin)} of margin on the order book`,
      href: homes({ cancel: 'high' }),
      bad: true,
    },
    {
      n: unanswered.length,
      who: 'PM or designer',
      what: 'Go back to the customer today',
      why: 'reached out more than a day ago, no reply',
      href: homes({ unanswered: '1' }),
      bad: true,
    },
    {
      n: oursSoon.length,
      who: 'PM and installation manager',
      what: 'Clear our root before the handover date',
      why: 'our issue open, handover inside two weeks',
      href: homes({ side: 'ours', sort: 'daysToBreach' }),
      bad: true,
    },
    {
      n: openAsks.length,
      who: 'Role owners',
      what: 'Answer the asks past their SLA',
      why: 'SOP asks open past their hour limit',
      href: '#/attention',
      bad: false,
    },
    {
      n: riskHigh.length,
      who: 'City head',
      what: 'Review the high‑risk homes',
      why: `${inr(riskCost)} at stake if they slip as predicted`,
      href: homes({ risk: 'high' }),
      bad: false,
    },
  ].filter((a) => a.n > 0)
  // one distillation
  const D = OV_DIMS.find((d) => d.id === dim) || OV_DIMS[0]
  const groups = groupRows(money, (x) => {
    const r = rows.find((y) => y.id === x.st.id)
    return r ? D.of(r) : '·'
  })
  const filterOf = (g) => (dim === 'stage' ? { stage: (STAGE_OPTIONS.find(([, l]) => l === g.key) || [])[0] } : { [dim]: g.key })
  return (
    <div className="lead">
      <div className="ov__head">
        <h1>{title}</h1>
        <span className="muted num">
          {plural(states.length, 'live home')} · {orderBook.length} on the order book before R2P · today{' '}
          {new Date(states[0] ? states[0].today : Date.now()).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
        </span>
      </div>
      <div className="kpis">
        <a className="kpi" href={homes({})}>
          <span className="kpi__l">Live homes</span>
          <b className="kpi__v num">{states.length}</b>
          <span className="kpi__n">
            {late.length} late · {clean.length} clean
          </span>
        </a>
        <a className={`kpi ${ours.length ? 'kpi--bad' : ''}`} href={homes({ side: 'ours' })}>
          <span className="kpi__l">Issue on our side</span>
          <b className="kpi__v num">{ours.length}</b>
          <span className="kpi__n">{Math.round((ours.length / Math.max(1, states.length)) * 100)}% of live homes</span>
        </a>
        <a className="kpi" href={homes({ side: 'customer' })}>
          <span className="kpi__l">Waiting on the customer only</span>
          <b className="kpi__v num">{cust.length}</b>
          <span className="kpi__n">nothing of ours open</span>
        </a>
        <a className={`kpi ${cancelHigh.length ? 'kpi--bad' : ''}`} href={homes({ cancel: 'high' })}>
          <span className="kpi__l">Order book at risk of cancelling</span>
          <b className="kpi__v num">{cancelHigh.length}</b>
          <span className="kpi__n">
            {inr(cancelMargin)} margin · {orderBook.length} before R2P
          </span>
        </a>
        <a className={`kpi ${riskHigh.length ? 'kpi--bad' : ''}`} href={homes({ risk: 'high' })}>
          <span className="kpi__l">Delivery risk high</span>
          <b className="kpi__v num">{riskHigh.length}</b>
          <span className="kpi__n">{inr(riskCost)} at stake</span>
        </a>
        <a className="kpi" href="#/analysis">
          <span className="kpi__l">Issues have cost</span>
          <b className="kpi__v num">{inr(costSoFar)}</b>
          <span className="kpi__n">direct cost and exposure</span>
        </a>
        <a className="kpi" href="#/attention">
          <span className="kpi__l">SOP kept</span>
          <b className="kpi__v num">{sopPct == null ? '·' : `${sopPct}%`}</b>
          <span className="kpi__n">
            {trail.filter((x) => !x.closedAt).length} asks open · {trail.filter((x) => x.escalatedAt).length} escalated
          </span>
        </a>
      </div>
      <section className="card pad">
        <div className="ov__h">
          <h3>Act now</h3>
          <span className="muted small">
            counts link to the homes · detail in <a href="#/analysis">Analysis</a>
          </span>
        </div>
        {acts.length === 0 ? (
          <p className="muted">Nothing needs a call this week.</p>
        ) : (
          <div className="donow">
            {acts.map((a) => (
              <a key={a.what} className={`donow__i ${a.bad ? 'donow__i--bad' : ''}`} href={a.href}>
                <b className="donow__n num">{a.n}</b>
                <div>
                  <div className="donow__t">{a.what}</div>
                  <div className="small muted">
                    {a.who} · {a.why}
                  </div>
                </div>
              </a>
            ))}
          </div>
        )}
      </section>
      <div className="ov__two">
        <section className="card pad">
          <div className="ov__h">
            <h3>Where the issues sit</h3>
            <span className="muted small">
              ours first, by cost · <a href={askUrl('Which fault area costs us most')}>ask</a>
            </span>
          </div>
          <table className="dist">
            <thead>
              <tr>
                <th>Area</th>
                <th className="r">Open now</th>
                <th className="r">Days added</th>
                <th className="r">Cost so far</th>
              </tr>
            </thead>
            <tbody>
              {areas.map((a) => (
                <tr key={a.id} onClick={() => go(homes({ issue: a.id }))} title={a.hint} className={a.ours ? '' : 'muted'}>
                  <td>
                    <b>{a.label}</b>
                    {a.ours ? '' : <span className="small muted"> · theirs</span>}
                  </td>
                  <td className="r num">
                    {a.n}
                    <span className="muted small"> · {states.length ? Math.round((a.n / states.length) * 100) : 0}%</span>
                  </td>
                  <td className="r num">{a.days || '·'}</td>
                  <td className="r num">{a.rupees ? inr(a.rupees) : '·'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="small muted" style={{ marginTop: 6 }}>
            Open now: live homes with the issue today. Cost: direct cost plus guarantee exposure on our days; the customer’s days carry
            none.
          </div>
        </section>
        <section className="card pad">
          <div className="ov__h">
            <h3>How we deliver</h3>
            <span className="muted small">
              closed homes included · <a href="#/analysis">detail</a>
            </span>
          </div>
          <div className="kpis kpis--4">
            {[
              ['On time, no customer delay', closedQ.otdClean, { status: 'closed', otd: 'no' }],
              ['First time right', closedQ.ftr, { status: 'all', ftr: 'no' }],
              ['First time complete', closedQ.ftc, { status: 'all' }],
              ['SOP kept', { pct: sopPct, n: closed.length }, '#/attention'],
            ].map(([l, v, f]) => (
              <a key={l} className={`kpi ${v.pct != null && v.pct < 80 ? 'kpi--bad' : ''}`} href={typeof f === 'string' ? f : homes(f)}>
                <span className="kpi__l">{l}</span>
                <b className="kpi__v num">{v.pct == null ? '·' : `${v.pct}%`}</b>
                <span className="kpi__n">{v.n} judged</span>
              </a>
            ))}
          </div>
          <div className="small muted" style={{ marginTop: 8 }}>
            Top cities:{' '}
            {groups.slice(0, 5).map((g) => (
              <a key={g.key} href={homes(filterOf(g))} style={{ marginRight: 8 }}>
                {g.key} <b className="num">{g.n}</b>
              </a>
            ))}
          </div>
        </section>
      </div>
      {scope.personaId === 'leadership' && (
        <details className="fold">
          <summary>
            Reason thresholds{' '}
            <span className="muted">
              ·{' '}
              {Object.entries(policy.gates)
                .map(([ph, m]) => `${ph} ${m}`)
                .join(' · ')}
            </span>
          </summary>
          <table className="dist">
            <thead>
              <tr>
                <th>Phase</th>
                <th>Threshold</th>
                <th className="r">Slips</th>
                <th className="r">Explained</th>
                <th className="r">Within a day</th>
              </tr>
            </thead>
            <tbody>
              {['design', 'production', 'installation'].map((ph) => {
                const rd = gateReadiness(states, ph)
                return (
                  <tr key={ph}>
                    <td>{ph}</td>
                    <td>
                      <select value={policy.gates[ph]} onChange={(e) => setPolicy(setGateMode(ph, e.target.value))}>
                        <option value="soft">soft</option>
                        <option value="hard">hard</option>
                      </select>
                    </td>
                    <td className="r num">{rd.slips}</td>
                    <td className="r num">{rd.explainedPct == null ? '·' : `${rd.explainedPct}%`}</td>
                    <td className="r num">{rd.withinDayPct == null ? '·' : `${rd.withinDayPct}%`}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </details>
      )}
    </div>
  )
}

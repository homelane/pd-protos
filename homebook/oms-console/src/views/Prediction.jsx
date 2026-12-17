import { scopedStates } from '../lib/api.js'
import { RISK_DRIVERS, RISK_LEVELS } from '../model/predict.js'
import { RATE_CARD } from '../data/rates.js'
import { liveStates, scoreStates } from '../lib/figures.js'
import { STAGE_LABEL } from '../lib/stage.js'
import { Bar } from '../components/Bar.jsx'
import { ROLE_BY_ID } from '../model/vocab.js'
import { plural, inr } from '../lib/format.js'
import { homesUrl, predictionUrl, go } from '../lib/router.js'

// Prediction. Two models, read as counts and money, never as a list of homes: delivery risk on live
// homes (significant delay, escalation, cost, a customer left unanswered) and cancellation risk on the
// order book (booked, not yet a sale). Every card drills into Homes with the filter set. Scores are
// explained by facts on the ledger; the weights are hand‑set until the model trains on closed homes.

export function Prediction({ scope, query }) {
  const q = query || {}
  const live = liveStates(scopedStates(scope), q.city)
  const D = scoreStates(live)
  const C = D.filter((x) => !x.st.tasks.ready_to_produce.actual)
  const cities = [...new Set(scopedStates(scope).map((st) => st.site.city))].sort()
  // delivery risk
  const dHigh = D.filter((x) => x.r.level === 'high'),
    dMed = D.filter((x) => x.r.level === 'medium')
  const dCost = D.reduce((a, x) => a + x.r.costAtRisk, 0),
    dSlip = D.reduce((a, x) => a + x.r.predictedSlipDays, 0)
  const dByStage = ['design', 'production', 'installation'].map((k) => ({
    k,
    label: STAGE_LABEL[k],
    n: D.filter((x) => x.stage === k).length,
    high: D.filter((x) => x.stage === k && x.r.level === 'high').length,
    medium: D.filter((x) => x.stage === k && x.r.level === 'medium').length,
    cost: D.filter((x) => x.stage === k).reduce((a, x) => a + x.r.costAtRisk, 0),
  }))
  const dDrivers = RISK_DRIVERS.map((d) => ({
    d,
    n: D.filter((x) => x.r.drivers.some((z) => z.id === d.id)).length,
    high: dHigh.filter((x) => x.r.drivers.some((z) => z.id === d.id)).length,
  }))
    .filter((x) => x.n)
    .sort((a, b) => b.high - a.high || b.n - a.n)
  const dByCity = Object.entries(
    D.reduce((m, x) => {
      const k = x.st.site.city
      m[k] = m[k] || { n: 0, high: 0, cost: 0 }
      m[k].n++
      if (x.r.level === 'high') m[k].high++
      m[k].cost += x.r.costAtRisk
      return m
    }, {})
  ).sort((a, b) => b[1].cost - a[1].cost)
  const dByOwner = Object.entries(
    dHigh.reduce((m, x) => {
      const k = x.r.owner === 'customer' ? 'Customer' : x.r.owner === 'vendor' ? 'Vendor' : (ROLE_BY_ID[x.r.owner] || {}).label || 'Us'
      m[k] = (m[k] || 0) + 1
      return m
    }, {})
  ).sort((a, b) => b[1] - a[1])
  const custMgmt = D.filter((x) =>
    x.r.drivers.some((z) => ['unanswered', 'harsh_message', 'promise_stale', 'escalation_open'].includes(z.id))
  )
  // cancellation risk
  const cHigh = C.filter((x) => x.c.level === 'high'),
    cMed = C.filter((x) => x.c.level === 'medium')
  const cMargin = C.reduce((a, x) => a + (x.c.marginAtRisk || 0), 0),
    cExpected = C.reduce((a, x) => a + x.c.p, 0)
  const cByPaid = [
    ['5', 'Booking only, 5%'],
    ['10', 'Measured, 10%'],
    ['20+', '20% and above'],
  ].map(([k, label]) => {
    const list = C.filter((x) => (x.c.paid >= 20 ? '20+' : x.c.paid >= 10 ? '10' : '5') === k)
    return {
      k,
      label,
      n: list.length,
      high: list.filter((x) => x.c.level === 'high').length,
      margin: list.reduce((a, x) => a + (x.c.marginAtRisk || 0), 0),
      expected: list.reduce((a, x) => a + x.c.p, 0),
    }
  })
  const cDrivers = Object.entries(
    C.flatMap((x) => x.c.drivers.filter((d) => d.id !== 'stage').map((d) => d.id)).reduce((m, k) => ((m[k] = (m[k] || 0) + 1), m), {})
  ).sort((a, b) => b[1] - a[1])
  const cActions = Object.entries(cHigh.concat(cMed).reduce((m, x) => ((m[x.c.action] = (m[x.c.action] || 0) + 1), m), {})).sort(
    (a, b) => b[1] - a[1]
  )
  const cByCity = Object.entries(
    C.reduce((m, x) => {
      const k = x.st.site.city
      m[k] = m[k] || { n: 0, high: 0, margin: 0 }
      m[k].n++
      if (x.c.level === 'high') m[k].high++
      m[k].margin += x.c.marginAtRisk || 0
      return m
    }, {})
  ).sort((a, b) => b[1].margin - a[1].margin)
  const homes = (p) => homesUrl({ ...(q.city ? { city: q.city } : {}), ...p })
  return (
    <div className="lead">
      <div className="ov__head">
        <h1>Prediction</h1>
        <span className="muted num">
          {plural(live.length, 'live home')}
          {q.city ? ` in ${q.city}` : ''} · two models · weights assumed
        </span>
      </div>
      <div className="filters">
        {q.city ? (
          <a className="count is-on" href={predictionUrl({})}>
            City: <b>{q.city}</b> ×
          </a>
        ) : (
          <span className="typeahead">
            <input
              list="pr-city"
              placeholder="City"
              onChange={(e) => {
                if (cities.includes(e.target.value)) go(predictionUrl({ city: e.target.value }))
              }}
            />
            <datalist id="pr-city">
              {cities.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </span>
        )}
      </div>

      <section className="model">
        <div className="ov__h">
          <h3>Delivery risk</h3>
          <span className="muted small">delay, escalation, cost, a customer left waiting · {D.length} live homes</span>
        </div>
        <div className="kpis kpis--4">
          <a className={`kpi ${dHigh.length ? 'kpi--bad' : ''}`} href={homes({ risk: 'high', sort: 'atStake' })}>
            <span className="kpi__l">High</span>
            <b className="kpi__v num">{dHigh.length}</b>
            <span className="kpi__n">{dMed.length} medium</span>
          </a>
          <a className="kpi" href={homes({ risk: 'high', sort: 'atStake' })}>
            <span className="kpi__l">Money at stake</span>
            <b className="kpi__v num">{inr(dCost)}</b>
            <span className="kpi__n">exposure, rework, goodwill</span>
          </a>
          <a className="kpi" href={homes({ risk: 'high' })}>
            <span className="kpi__l">Further slip predicted</span>
            <b className="kpi__v num">{dSlip} d</b>
            <span className="kpi__n">if nothing changes</span>
          </a>
          <a className={`kpi ${custMgmt.length ? 'kpi--bad' : ''}`} href={homes({ issue: 'coordination' })}>
            <span className="kpi__l">Customer management</span>
            <b className="kpi__v num">{custMgmt.length}</b>
            <span className="kpi__n">unanswered, harsh message, not told, escalated</span>
          </a>
        </div>
        <div className="ov__three">
          <div className="card pad">
            <div className="eyebrow" style={{ marginBottom: 6 }}>
              By stage
            </div>
            {dByStage.map((b) => (
              <a key={b.k} className="split__row" href={homes({ stage: b.k, risk: 'high' })}>
                <span className="split__lbl">
                  {b.label} <span className="muted small">{b.medium} med</span>
                </span>
                <Bar v={b.high + b.medium} of={Math.max(1, D.length)} />
                <span className="split__n num">
                  {b.high} high · {inr(b.cost)}
                </span>
              </a>
            ))}
            <div className="eyebrow" style={{ margin: '12px 0 6px' }}>
              Who holds the high‑risk homes
            </div>
            {dByOwner.map(([k, n]) => (
              <div key={k} className="split__row">
                <span className="split__lbl">{k}</span>
                <Bar v={n} of={Math.max(1, dHigh.length)} />
                <span className="split__n num">{n}</span>
              </div>
            ))}
          </div>
          <div className="card pad">
            <div className="eyebrow" style={{ marginBottom: 6 }}>
              What drives it
            </div>
            <table className="dist">
              <thead>
                <tr>
                  <th>Driver</th>
                  <th className="r">Homes</th>
                  <th className="r">Of the high</th>
                </tr>
              </thead>
              <tbody>
                {dDrivers.slice(0, 9).map(({ d, n, high }) => (
                  <tr key={d.id}>
                    <td>{d.id.replace(/_/g, ' ')}</td>
                    <td className="r num">{n}</td>
                    <td className="r num">{high}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card pad">
            <div className="eyebrow" style={{ marginBottom: 6 }}>
              By city
            </div>
            <table className="dist">
              <thead>
                <tr>
                  <th>City</th>
                  <th className="r">High</th>
                  <th className="r">At stake</th>
                </tr>
              </thead>
              <tbody>
                {dByCity.slice(0, 9).map(([k, v]) => (
                  <tr key={k}>
                    <td>
                      <a href={predictionUrl({ city: k })}>{k}</a>
                    </td>
                    <td className="r num">
                      {v.high}
                      <span className="muted small"> / {v.n}</span>
                    </td>
                    <td className="r num">{inr(v.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="model">
        <div className="ov__h">
          <h3>Cancellation risk on the order book</h3>
          <span className="muted small">booked, not at R2P: {C.length} homes · not a sale until R2P</span>
        </div>
        <div className="kpis kpis--4">
          <a className={`kpi ${cHigh.length ? 'kpi--bad' : ''}`} href={homes({ cancel: 'high', sort: 'atStake' })}>
            <span className="kpi__l">Likely to cancel</span>
            <b className="kpi__v num">{cHigh.length}</b>
            <span className="kpi__n">{cMed.length} medium</span>
          </a>
          <a className="kpi" href={homes({ cancel: 'high' })}>
            <span className="kpi__l">Margin exposed</span>
            <b className="kpi__v num">{inr(cMargin)}</b>
            <span className="kpi__n">probability × margin</span>
          </a>
          <a className="kpi" href={homes({ paid: '5' })}>
            <span className="kpi__l">Expected losses</span>
            <b className="kpi__v num">{Math.round(cExpected)}</b>
            <span className="kpi__n">homes</span>
          </a>
          <a className="kpi" href={homes({ paid: '5' })}>
            <span className="kpi__l">Under 20% paid</span>
            <b className="kpi__v num">{C.filter((x) => x.c.paid < 20).length}</b>
            <span className="kpi__n">{C.filter((x) => x.c.paid < 10).length} at the booking amount only</span>
          </a>
        </div>
        <div className="ov__three">
          <div className="card pad">
            <div className="eyebrow" style={{ marginBottom: 6 }}>
              By what they have paid
            </div>
            <table className="dist">
              <thead>
                <tr>
                  <th>Paid</th>
                  <th className="r">Homes</th>
                  <th className="r">High</th>
                  <th className="r">Expected loss</th>
                  <th className="r">Margin exposed</th>
                </tr>
              </thead>
              <tbody>
                {cByPaid.map((b) => (
                  <tr key={b.k}>
                    <td>
                      <a href={homes({ paid: b.k })}>{b.label}</a>
                    </td>
                    <td className="r num">{b.n}</td>
                    <td className="r num">{b.high}</td>
                    <td className="r num">{b.expected.toFixed(1)}</td>
                    <td className="r num">{inr(b.margin)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="eyebrow" style={{ margin: '12px 0 6px' }}>
              What to do, by count
            </div>
            {cActions.map(([k, n]) => (
              <div key={k} className="split__row">
                <span className="split__lbl small">{k}</span>
                <span className="split__n num">{n}</span>
              </div>
            ))}
          </div>
          <div className="card pad">
            <div className="eyebrow" style={{ marginBottom: 6 }}>
              What drives it
            </div>
            <table className="dist">
              <thead>
                <tr>
                  <th>Signal</th>
                  <th className="r">Homes</th>
                </tr>
              </thead>
              <tbody>
                {cDrivers.map(([k, n]) => (
                  <tr key={k}>
                    <td>{k.replace(/_/g, ' ')}</td>
                    <td className="r num">{n}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card pad">
            <div className="eyebrow" style={{ marginBottom: 6 }}>
              By city
            </div>
            <table className="dist">
              <thead>
                <tr>
                  <th>City</th>
                  <th className="r">Likely</th>
                  <th className="r">Exposed</th>
                </tr>
              </thead>
              <tbody>
                {cByCity.slice(0, 9).map(([k, v]) => (
                  <tr key={k}>
                    <td>
                      <a href={predictionUrl({ city: k })}>{k}</a>
                    </td>
                    <td className="r num">
                      {v.high}
                      <span className="muted small"> / {v.n}</span>
                    </td>
                    <td className="r num">{inr(v.margin)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
      <details className="fold">
        <summary>How the two models work</summary>
        <div className="small" style={{ marginTop: 8 }}>
          Delivery risk: {RISK_DRIVERS.length} drivers, each a fact on the ledger with a weight; the score is the sum, capped at 100; high
          from 45, medium from 20; expected further slip is score × a per‑stage rate; rework likelihood rises with the score; money at stake
          is predicted slip at ₹{RATE_CARD.delayCostPerDay} a day plus likely rework plus goodwill. Cancellation risk: a base rate by stage
          and payment (40% before measurement, 30% after, 15% once the design is finalised, 5% past 20% paid, none after R2P) moved by
          stall, silence, quote versions, discount asks, a competitor mentioned, an unpaid measurement tranche, mood and an unanswered
          customer. Both are hand‑set and marked so; in production they train on closed homes and recalibrate monthly.
        </div>
      </details>
    </div>
  )
}

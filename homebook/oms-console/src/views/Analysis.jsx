import { scopedStates } from '../lib/api.js'
import { FAULT_AREAS, FAULT_OF_FAMILY, faultAreasFor, REASONS, ROLE_BY_ID, SITE_RULES, PARTIES, LOSS_KINDS } from '../model/vocab.js'
import { plural, inr } from '../lib/format.js'
import { marginFor, costByArea, lossesByParty, lossesByKind, qualityMetrics } from '../data/bill.js'
import { RATE_CARD } from '../data/rates.js'
import { homesUrl, analysisUrl, askUrl, go } from '../lib/router.js'
import { monthKey, monthLabel } from '../lib/dates.js'
import { stageOf, STAGE_OPTIONS } from '../lib/stage.js'
import { isLive, scoreStates, bookFigures, sopFigures } from '../lib/figures.js'
import { Bar } from '../components/Bar.jsx'

// Analysis. Leadership's read across the whole book: what needs solving fastest, in rupees; where
// the money leaks by fault area; what the order book lost to cancellations; the shape by month and
// city. High level on purpose: no homes, no people, one drill by city, stage or month.
const FAULT_OF_COST = {
  design: 'design',
  factory: 'factory',
  site: 'installation',
  supply: 'supply',
  customer: 'customer',
  process: 'coordination',
  waiting: 'coordination',
  delay: 'coordination',
}
const FIX = {
  design:
    'Put a measurement executive on every measurement and masking; overlay every SketchUp element on the SpaceCraft model before sign‑off; a scope change reopens the design.',
  factory: 'Hold the slot the day files are reviewed; flag material shortfall at BOM sync, not at production start.',
  installation:
    'No delivery before the ceiling passes inspection; a crew is booked when dispatch is; the quality check is fixed at kick‑off.',
  supply: 'A new vendor date the same day one is missed; short shipments counted against the packing list on arrival.',
  coordination: 'A customer is told the day a date moves and answered inside 24 hours; a next touch is always on the calendar.',
  customer: 'Collect to 20% before measurement is fixed; a customer task with no date is a call, not a wait.',
}

// What to do about each finding: options the rule layer suggests, shown as tags. A person picks; nothing is applied on its own.
const OPTIONS = {
  design: [
    'Measurement executive on every measurement',
    'Overlay custom woodwork on the model before sign‑off',
    'Scope change reopens the design',
    'Second check on alcove and beam dimensions',
  ],
  factory: ['Hold the slot the day files are reviewed', 'Shortfall flagged at BOM sync', 'Packing list counted at dispatch'],
  installation: [
    'Drill template mandatory for wall units',
    'Retrain the vendor crew behind the repeats',
    'Hold 10% of the vendor bill until inspection',
    'No delivery before the ceiling passes',
  ],
  supply: [
    'Corner protection in the packing spec',
    'Second transporter in the city',
    'Debit note inside 48 hours',
    'Approved paint brands only, checked at start',
  ],
  coordination: ['Reply inside 24 hours', 'Tell the customer the day a date moves', 'Next touch always on the calendar'],
  customer: [
    'Collect to 20% before measurement is fixed',
    'A customer task with no date is a call',
    'Targeted discount before the booking is lost',
  ],
  cancel_lost: ['Exit call within a day of the cancel', 'Win‑back offer for those lost after measurement'],
  cancel_risk: ['Call every high‑risk home this week', 'Move the design forward, collect to 20%', 'Designer and sales champ on one call'],
  sequence: ['Ceiling inspected before delivery is booked', 'Painting only after the mortar is done', 'PM signs the sequence at kick‑off'],
  logistics: ['Corner protection in the packing spec', 'Second transporter in the city', 'Debit note inside 48 hours'],
  installer: ['Drill template mandatory', 'Retrain the crew behind the repeats', 'Hold 10% until inspection'],
  site_vendor: ['Approved paint brands only', 'Inspect before the crew leaves', 'Debit the redo'],
  factory_custom: ['One file for panelling and moulding', 'Overlay before the cut list'],
  factory_modular: ['Packing list counted at dispatch', 'Shortfall flagged at BOM sync'],
}
export function Analysis({ scope, query }) {
  const q = query || {}
  const all = scopedStates(scope).filter((st) => st.bookedAt)
  const states = all.filter(
    (st) => (!q.city || st.site.city === q.city) && (!q.month || monthKey(st.bookedAt) === q.month) && (!q.stage || stageOf(st) === q.stage)
  )
  const live = states.filter(isLive)
  const cities = [...new Set(all.map((st) => st.site.city))].sort(),
    months = [...new Set(all.map((st) => monthKey(st.bookedAt)))].sort()
  const M = scoreStates(states, { money: true })
  // rupees by fault area: direct costs by cause family, days late as guarantee exposure at the root's family, waiting as coordination
  const byArea = costByArea(states)
  for (const k of Object.keys(FAULT_AREAS)) byArea[k] = byArea[k] || { homes: new Set(), direct: 0, time: 0, days: 0, total: 0 }
  const areaRows = Object.entries(byArea)
    .map(([k, v]) => ({ ...FAULT_AREAS[k], homes: v.homes.size, direct: v.direct, time: v.time, days: v.days, total: v.direct + v.time }))
    .sort((a, b) => b.total - a.total)
  const grand = areaRows.reduce((a, r) => a + r.total, 0)
  // the order book: what cancelled, and what is at risk
  const cancelled = states.filter((st) => st.status === 'cancelled')
  const cancelledMargin = cancelled.reduce((a, st) => a + Math.round((st.value || 0) * 0.42), 0)
  const cancelByStage = ['booked_unmeasured', 'measured', 'design_finalised'].map((k) => ({
    k,
    label: {
      booked_unmeasured: 'Cancelled before measurement',
      measured: 'Cancelled after measurement',
      design_finalised: 'Cancelled after design finalised',
    }[k],
    n: cancelled.filter(
      (st) =>
        (st.tasks.design_3d_quote_finalisation.actual
          ? 'design_finalised'
          : st.tasks.site_measurement.actual
            ? 'measured'
            : 'booked_unmeasured') === k
    ).length,
  }))
  const { orderBook, cancelHigh: obHigh, cancelMargin: obMargin } = bookFigures(scoreStates(live))
  // delivery quality; who caused it and who paid; what went wrong
  const Q = qualityMetrics(states)
  const P = Object.entries(lossesByParty(states))
    .map(([k, v]) => ({
      id: k,
      ...(PARTIES[k] || { label: k, ours: true }),
      homes: v.homes.size,
      gross: v.gross,
      recovered: v.recovered,
      net: v.net,
    }))
    .sort((a, b) => b.net - a.net)
  const KD = Object.entries(lossesByKind(states))
    .map(([k, v]) => ({
      id: k,
      ...(LOSS_KINDS[k] || { label: k, party: 'coordination' }),
      homes: v.homes.size,
      n: v.n,
      gross: v.gross,
      recovered: v.recovered,
      net: v.net,
    }))
    .sort((a, b) => b.gross - a.gross)
  const pGross = P.reduce((a, r) => a + r.gross, 0),
    pRec = P.reduce((a, r) => a + r.recovered, 0)
  // findings: what needs solving fastest, ranked by rupees, with evidence and the options
  const findings = []
  for (const a of areaRows)
    if (a.total > 0 && a.ours)
      findings.push({
        key: a.id,
        title: `${a.label}: ${inr(a.total)} across ${plural(a.homes, 'home')}`,
        detail: `${a.days} days of slip at ${inr(RATE_CARD.delayCostPerDay)} a day of guarantee exposure, plus ${inr(a.direct)} of remakes, reorders, visits and waiting. ${a.hint}.`,
        fix: FIX[a.id],
        rupees: a.total,
        href: homesUrl({ issue: a.id }),
        options: OPTIONS[a.id],
      })
  if (cancelled.length)
    findings.push({
      key: 'cancel_lost',
      title: `Order book lost: ${cancelled.length} homes cancelled, ${inr(cancelledMargin)} of margin gone`,
      detail: `${cancelByStage.map((c) => `${c.n} ${c.label.toLowerCase()}`).join(', ')}. None after R2P: a booking is not a sale until the design is paid to 20% and produced.`,
      fix: FIX.customer,
      rupees: cancelledMargin,
      href: homesUrl({ status: 'cancelled' }),
      options: OPTIONS.cancel_lost,
    })
  if (obHigh.length)
    findings.push({
      key: 'cancel_risk',
      title: `Order book at risk: ${obHigh.length} homes likely to cancel, ${inr(obMargin)} of margin exposed`,
      detail: `${orderBook.length} homes are booked and not yet at R2P; ${orderBook.filter((x) => x.c.paid < 20).length} are under 20% paid. Drivers: ${Object.entries(
        obHigh.flatMap((x) => x.c.drivers.map((d) => d.id)).reduce((m, k) => ((m[k] = (m[k] || 0) + 1), m), {})
      )
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([k, n]) => `${k.replace(/_/g, ' ')} (${n})`)
        .join(', ')}.`,
      fix: 'Call every high‑risk home this week; move the design forward and collect to 20%; a targeted discount beats a lost booking.',
      rupees: obMargin,
      href: homesUrl({ cancel: 'high' }),
      options: OPTIONS.cancel_risk,
    })
  const viol = live.flatMap((st) => st.violations.map((v) => v.id))
  if (viol.length) {
    const top = Object.entries(viol.reduce((m, k) => ((m[k] = (m[k] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1])[0]
    findings.push({
      key: 'sequence',
      title: `Site sequence broken on ${plural(new Set(live.filter((st) => st.violations.length).map((st) => st.id)).size, 'home')}`,
      detail: `Most often: ${SITE_RULES.find((r) => r.id === top[0]).label.toLowerCase()} (${top[1]}). Every break is a remake risk and a customer complaint.`,
      fix: FIX.installation,
      rupees: viol.length * RATE_CARD.crewDay,
      href: homesUrl({ issue: 'installation' }),
      options: OPTIONS.sequence,
    })
  }
  const topParty = P.find((r) => !r.ours && r.net > 0)
  if (topParty)
    findings.push({
      key: `party_${topParty.id}`,
      title: `${topParty.label}: ${inr(topParty.gross)} of damage across ${plural(topParty.homes, 'home')}, ${inr(topParty.net)} still with us`,
      detail: `${inr(topParty.recovered)} debited to the vendor. ${KD.filter((k) => k.party === topParty.id)
        .map((k) => `${k.label} (${k.n})`)
        .join('; ')}.`,
      fix: '',
      rupees: topParty.net,
      href: homesUrl({ party: topParty.id, status: 'all' }),
      options: OPTIONS[topParty.id],
    })
  findings.sort((a, b) => b.rupees - a.rupees)
  // by month and city
  const byMonth = Object.entries(
    states.reduce((m, st) => {
      const k = monthKey(st.bookedAt)
      m[k] = m[k] || { homes: 0, live: 0, cancelled: 0, late: 0, cost: 0 }
      m[k].homes++
      if (!st.tasks.handover.actual && st.status !== 'cancelled') m[k].live++
      if (st.status === 'cancelled') m[k].cancelled++
      if (st.handover.daysToBreach < 0 && st.status !== 'cancelled') m[k].late++
      const mm = M.find((x) => x.st.id === st.id)
      m[k].cost += mm ? mm.m.unplanned + mm.m.time.total : 0
      return m
    }, {})
  ).sort()
  const byCity = Object.entries(
    M.reduce((m, x) => {
      const k = x.st.site.city
      m[k] = m[k] || { homes: 0, ours: 0, cost: 0, cancelled: 0 }
      m[k].homes++
      if (x.ours) m[k].ours++
      m[k].cost += x.m.unplanned + x.m.time.total
      if (x.st.status === 'cancelled') m[k].cancelled++
      return m
    }, {})
  ).sort((a, b) => b[1].cost - a[1].cost)
  const { trail } = sopFigures(live)
  const byRole = Object.entries(
    trail.reduce((m, x) => {
      m[x.role] = m[x.role] || { asks: 0, closed: 0, within: 0, esc: 0 }
      m[x.role].asks++
      if (x.closedAt) {
        m[x.role].closed++
        if (x.withinSla) m[x.role].within++
      }
      if (x.escalatedAt) m[x.role].esc++
      return m
    }, {})
  ).sort((a, b) => b[1].asks - a[1].asks)
  const active = [
    ['city', q.city],
    ['stage', q.stage],
    ['month', q.month && monthLabel(q.month)],
  ].filter(([, v]) => v)
  return (
    <div className="lead">
      <div className="ov__head">
        <h1>Analysis</h1>
        <span className="muted num">
          {plural(states.length, 'home')} booked · {live.length} live · {cancelled.length} cancelled · rates assumed
        </span>
      </div>
      <div className="filters">
        {active.map(([k, v]) => (
          <a key={k} className="count is-on" href={analysisUrl({ ...q, [k]: null })}>
            {k[0].toUpperCase() + k.slice(1)}: <b>{v}</b> ×
          </a>
        ))}
        {!q.stage &&
          STAGE_OPTIONS.map(([k, l]) => (
            <a key={k} className="count" href={analysisUrl({ ...q, stage: k })}>
              {l}
            </a>
          ))}
        {!q.month &&
          months.slice(-4).map((m) => (
            <a key={m} className="count" href={analysisUrl({ ...q, month: m })}>
              {monthLabel(m)}
            </a>
          ))}
        {!q.city && (
          <span className="typeahead">
            <input
              list="an-city"
              placeholder="City"
              onChange={(e) => {
                if (cities.includes(e.target.value)) go(analysisUrl({ ...q, city: e.target.value }))
              }}
            />
            <datalist id="an-city">
              {cities.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </span>
        )}
      </div>

      <div className="kpis kpis--4">
        {[
          ['On time, no customer delay', Q.otdClean, { status: 'closed', otd: 'no' }, 'of handed‑over homes where we added every day'],
          ['On time, all', Q.otd, { status: 'closed' }, 'of handed‑over homes'],
          ['First time right', Q.ftr, { status: 'all', ftr: 'no' }, 'installed with no rework, no failed service, few snags'],
          ['First time complete', Q.ftc, { status: 'all' }, 'one visit, nothing short, one quality check'],
        ].map(([l, v, f, n]) => (
          <a key={l} className={`kpi ${v.pct != null && v.pct < 80 ? 'kpi--bad' : ''}`} href={homesUrl(f)}>
            <span className="kpi__l">{l}</span>
            <b className="kpi__v num">{v.pct == null ? '·' : `${v.pct}%`}</b>
            <span className="kpi__n">
              {v.n} judged · {n}
            </span>
          </a>
        ))}
      </div>

      <section className="card pad">
        <div className="ov__h">
          <h3>What needs solving fastest</h3>
          <span className="muted small">
            by rupees · <a href={askUrl('Which fault area costs us most')}>ask</a>
          </span>
        </div>
        {findings.length === 0 ? (
          <p className="muted">Nothing is costing money in this scope.</p>
        ) : (
          <div className="findings">
            {findings.slice(0, 6).map((f, i) => (
              <a key={f.key} className="finding" href={f.href}>
                <div className="finding__n num">{i + 1}</div>
                <div>
                  <div className="finding__t">{f.title}</div>
                  <div className="small">{f.detail}</div>
                  {f.options && (
                    <div className="opts">
                      <span className="opts__l">Options</span>
                      {f.options.map((o) => (
                        <span key={o} className="opt">
                          {o}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </a>
            ))}
          </div>
        )}
      </section>

      <div className="ov__two">
        <section className="card pad">
          <div className="ov__h">
            <h3>Who caused it, who paid</h3>
            <span className="muted small">
              {inr(pGross)} gross · {inr(pRec)} debited to vendors · <a href={askUrl('Who caused our losses, and who paid')}>ask</a>
            </span>
          </div>
          <table className="dist dist--click">
            <thead>
              <tr>
                <th>Party</th>
                <th className="r">Homes</th>
                <th className="r">Gross</th>
                <th className="r">Vendor paid</th>
                <th className="r">Net to us</th>
              </tr>
            </thead>
            <tbody>
              {P.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => {
                    go(homesUrl({ party: r.id, status: 'all' }))
                  }}
                  title="Homes where this party caused a loss">
                  <td>
                    <b>{r.label}</b>
                    {!r.ours && <span className="muted small"> · vendor</span>}
                  </td>
                  <td className="r num">{r.homes}</td>
                  <td className="r num">{inr(r.gross)}</td>
                  <td className="r num">{r.recovered ? inr(r.recovered) : '·'}</td>
                  <td className="r num">
                    <b>{inr(r.net)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="small muted" style={{ marginTop: 6 }}>
            Vendors bear the gross of what they broke, less our handling; the rest is ours. Rates assumed.
          </div>
        </section>
        <section className="card pad">
          <div className="ov__h">
            <h3>What went wrong</h3>
            <span className="muted small">by count · click for the homes</span>
          </div>
          <table className="dist dist--click">
            <thead>
              <tr>
                <th>Failure</th>
                <th className="r">Times</th>
                <th className="r">Gross</th>
                <th className="r">Net to us</th>
              </tr>
            </thead>
            <tbody>
              {KD.map((k) => (
                <tr
                  key={k.id}
                  onClick={() => {
                    go(homesUrl({ loss: k.id, status: 'all' }))
                  }}>
                  <td>
                    {k.label}
                    <span className="muted small"> · {(PARTIES[k.party] || { label: k.party }).label}</span>
                  </td>
                  <td className="r num">{k.n}</td>
                  <td className="r num">{inr(k.gross)}</td>
                  <td className="r num">{inr(k.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      <div className="ov__two">
        <section className="card pad">
          <div className="ov__h">
            <h3>Where the money leaks</h3>
            <span className="muted small">{inr(grand)} · all booked homes, closed included</span>
          </div>
          <table className="dist dist--click">
            <thead>
              <tr>
                <th>Area</th>
                <th className="r">Homes</th>
                <th className="r">Days</th>
                <th className="r">Direct</th>
                <th className="r">Time</th>
                <th className="r">Total</th>
              </tr>
            </thead>
            <tbody>
              {areaRows.map((a) => (
                <tr
                  key={a.id}
                  className={a.ours ? '' : 'muted'}
                  onClick={() => {
                    go(homesUrl({ issue: a.id, status: 'all' }))
                  }}>
                  <td>
                    <b>{a.label}</b>
                  </td>
                  <td className="r num">{a.homes}</td>
                  <td className="r num">{a.days}</td>
                  <td className="r num">{inr(a.direct)}</td>
                  <td className="r num">{inr(a.time)}</td>
                  <td className="r num">
                    <Bar v={a.total} of={grand} /> {inr(a.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="small muted" style={{ marginTop: 6 }}>
            Time: {inr(RATE_CARD.delayCostPerDay)} a day of guarantee exposure on our days only.
          </div>
        </section>
        <section className="card pad">
          <div className="ov__h">
            <h3>The order book</h3>
            <span className="muted small">
              not a sale until R2P · <a href={askUrl('What did we lose to cancellations')}>ask</a>
            </span>
          </div>
          <div className="kpis kpis--3">
            <div className="kpi">
              <span className="kpi__l">Cancelled</span>
              <b className="kpi__v num">{cancelled.length}</b>
              <span className="kpi__n">{inr(cancelledMargin)} margin gone</span>
            </div>
            <div className={`kpi ${obHigh.length ? 'kpi--bad' : ''}`}>
              <span className="kpi__l">Likely to cancel</span>
              <b className="kpi__v num">{obHigh.length}</b>
              <span className="kpi__n">{inr(obMargin)} exposed</span>
            </div>
            <div className="kpi">
              <span className="kpi__l">Before R2P</span>
              <b className="kpi__v num">{orderBook.length}</b>
              <span className="kpi__n">{orderBook.filter((x) => x.c.paid < 20).length} under 20% paid</span>
            </div>
          </div>
          <table className="dist" style={{ marginTop: 8 }}>
            <thead>
              <tr>
                <th>Where they left</th>
                <th className="r">Homes</th>
                <th className="r">Share</th>
              </tr>
            </thead>
            <tbody>
              {cancelByStage.map((c) => (
                <tr key={c.k}>
                  <td>{c.label}</td>
                  <td className="r num">{c.n}</td>
                  <td className="r num">{cancelled.length ? Math.round((c.n / cancelled.length) * 100) : 0}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="small muted" style={{ marginTop: 6 }}>
            Base rates assumed: 40 / 30 / 15 / 5% by stage; none after R2P.
          </div>
        </section>
      </div>

      <div className="ov__two">
        <section className="card pad">
          <div className="ov__h">
            <h3>By booking month</h3>
            <span className="muted small">trend</span>
          </div>
          <table className="dist dist--click">
            <thead>
              <tr>
                <th>Booked</th>
                <th className="r">Homes</th>
                <th className="r">Live</th>
                <th className="r">Cancelled</th>
                <th className="r">Late</th>
                <th className="r">Cost of issues</th>
              </tr>
            </thead>
            <tbody>
              {byMonth.slice(-8).map(([m, b]) => (
                <tr
                  key={m}
                  onClick={() => {
                    go(homesUrl({ month: m, status: 'all' }))
                  }}>
                  <td>
                    <a href={analysisUrl({ ...q, month: m })}>{monthLabel(m)}</a>
                  </td>
                  <td className="r num">{b.homes}</td>
                  <td className="r num">{b.live}</td>
                  <td className="r num">{b.cancelled}</td>
                  <td className="r num">{b.late}</td>
                  <td className="r num">{inr(b.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card pad">
          <div className="ov__h">
            <h3>By city</h3>
            <span className="muted small">top ten by cost · {byCity.length} cities</span>
          </div>
          <table className="dist dist--click">
            <thead>
              <tr>
                <th>City</th>
                <th className="r">Homes</th>
                <th className="r">Our issue</th>
                <th className="r">Cancelled</th>
                <th className="r">Cost of issues</th>
              </tr>
            </thead>
            <tbody>
              {byCity.slice(0, 10).map(([k, v]) => (
                <tr
                  key={k}
                  onClick={() => {
                    go(homesUrl({ city: k, status: 'all' }))
                  }}>
                  <td>
                    <a href={analysisUrl({ ...q, city: k })}>{k}</a>
                  </td>
                  <td className="r num">{v.homes}</td>
                  <td className="r num">{Math.round((v.ours / Math.max(1, v.homes)) * 100)}%</td>
                  <td className="r num">{v.cancelled}</td>
                  <td className="r num">{inr(v.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      <section className="card pad">
        <div className="ov__h">
          <h3>How the SOP is kept</h3>
          <span className="muted small">
            {trail.length} asks · <a href={askUrl('SOP compliance by role')}>ask</a>
          </span>
        </div>
        <table className="dist">
          <thead>
            <tr>
              <th>Role</th>
              <th className="r">Asks</th>
              <th className="r">In time</th>
              <th className="r">Escalated</th>
            </tr>
          </thead>
          <tbody>
            {byRole.map(([k, v]) => (
              <tr key={k}>
                <td>{(ROLE_BY_ID[k] || {}).label || k}</td>
                <td className="r num">{v.asks}</td>
                <td className="r num">{v.closed ? `${Math.round((v.within / v.closed) * 100)}%` : '·'}</td>
                <td className="r num">{v.esc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}

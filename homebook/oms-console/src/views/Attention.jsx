import { useState, useEffect, useMemo } from 'react'
import { attentionFor, ISSUE_BUCKETS, BUCKET_OF_KIND, scopedStates } from '../lib/api.js'
import { orderUrl, homesUrl, go } from '../lib/router.js'
import { plural } from '../lib/format.js'
import { FAULT_AREAS, faultAreasFor, ROLE_BY_ID } from '../model/vocab.js'
import { liveStates } from '../lib/figures.js'
import { Bar } from '../components/Bar.jsx'
import { diffDays } from '../lib/dates.js'
import { unansweredHours } from '../model/predict.js'

// Everything open and at risk in scope. Overarching numbers first, then
// filters down to one home. Ranked P1 first, then by days to breach.
const KIND = {
  gate: 'Threshold not met',
  qc: 'Design QC rejected',
  snags: 'Snags open',
  notification: 'Notification',
  overdue: 'Task overdue',
  payment: 'Payment unpaid',
  promise: 'Customer not told',
  pulse: 'Customer unhappy',
  escalation: 'Escalation',
  change: 'Change request',
  driver: 'Customer deadline',
  expectation: 'Expectation changed',
  commitment: 'Spoken commitment',
  customisation: 'Customisation',
  service: 'Site service',
  customer_task: 'Customer work',
  vendor: 'Vendor delivery',
  rework: 'Rework',
  fit: 'Design fit',
  root: 'Holding the home',
  sequence: 'Site rule broken',
  coordination: 'Coordination gap',
  scope_unrevised: 'Scope not revised',
  shortfall: 'Delivery short',
}
const AT_FILTERS = ['city', 'brand', 'phase', 'showroom', 'pm', 'designer', 'issue', 'tier', 'home']

export function Attention({ scope, query }) {
  if (scope.personaId === 'leadership' || scope.personaId === 'city_head') return <LeaderAttention scope={scope} query={query} />
  return <RoleAttention scope={scope} query={query} />
}

function LeaderAttention({ scope, query }) {
  const q = query || {}
  const live = liveStates(scopedStates(scope), q.city)
  const X = live.map((st) => {
    const faults = faultAreasFor(st)
    const ours = faults.some((f) => FAULT_AREAS[f].ours)
    const open = st.trail.filter((x) => !x.closedAt)
    const recent = st.touch.last && diffDays(st.today, st.touch.last.at) <= 7
    const answered = st.trail.filter((x) => x.closedAt && diffDays(st.today, x.closedAt) <= 7).length
    const staleN = open.filter((x) => st.today - x.raisedAt > x.sla * 3600000).length
    const unanswered = unansweredHours(st) >= 24
    const silent = (st.touch.silenceDays || 0) >= 10
    const noDate = st.roots.some((r) => !r.known && !r.soon && r.kind !== 'self')
    const needs = ours || st.roots.length > 0
    return {
      st,
      faults,
      ours,
      needs,
      getting: needs && !staleN && !unanswered && !silent && !noDate && (recent || answered > 0),
      openAsks: open.length,
      stale: staleN,
      why: [
        staleN ? 'asks past SLA' : null,
        unanswered ? 'customer unanswered' : null,
        silent ? 'silent 10 days' : null,
        noDate ? 'no date behind the block' : null,
      ].filter(Boolean),
    }
  })
  const needs = X.filter((x) => x.needs),
    getting = needs.filter((x) => x.getting),
    neglected = needs.filter((x) => !x.getting)
  const trail = live.flatMap((st) => st.trail)
  const openAsks = trail.filter((x) => !x.closedAt),
    staleAsks = openAsks.filter((x) => X.some((y) => y.st.trail.includes(x) && y.st.today - x.raisedAt > x.sla * 3600000))
  const byCity = Object.entries(
    X.reduce((m, x) => {
      const k = x.st.site.city
      m[k] = m[k] || { live: 0, needs: 0, getting: 0, stale: 0 }
      m[k].live++
      if (x.needs) m[k].needs++
      if (x.getting) m[k].getting++
      m[k].stale += x.stale
      return m
    }, {})
  ).sort((a, b) => b[1].needs - b[1].getting - (a[1].needs - a[1].getting))
  const byArea = Object.values(FAULT_AREAS)
    .filter((f) => f.ours)
    .map((f) => {
      const list = X.filter((x) => x.faults.includes(f.id))
      return { ...f, n: list.length, getting: list.filter((x) => x.getting).length }
    })
    .sort((a, b) => b.n - b.getting - (a.n - a.getting))
  const byRole = Object.entries(
    trail.reduce((m, x) => {
      m[x.role] = m[x.role] || { asks: 0, closed: 0, within: 0, open: 0, esc: 0 }
      m[x.role].asks++
      if (x.closedAt) {
        m[x.role].closed++
        if (x.withinSla) m[x.role].within++
      } else m[x.role].open++
      if (x.escalatedAt) m[x.role].esc++
      return m
    }, {})
  ).sort((a, b) => b[1].open - a[1].open)
  const homes = (p) => homesUrl({ ...(q.city ? { city: q.city } : {}), ...p })
  return (
    <div className="lead">
      <div className="ov__head">
        <h1>Attention</h1>
        <span className="muted num">
          {plural(live.length, 'live home')}
          {q.city ? ` in ${q.city}` : ''}
        </span>
      </div>
      <div className="kpis kpis--4">
        <a className={`kpi ${neglected.length ? 'kpi--bad' : ''}`} href={homes({ side: 'ours' })}>
          <span className="kpi__l">Need attention</span>
          <b className="kpi__v num">{needs.length}</b>
          <span className="kpi__n">ours open, or held</span>
        </a>
        <a className="kpi" href={homes({ side: 'ours' })}>
          <span className="kpi__l">Getting it</span>
          <b className="kpi__v num">{getting.length}</b>
          <span className="kpi__n">touched or answered this week</span>
        </a>
        <a className={`kpi ${neglected.length ? 'kpi--bad' : ''}`} href={homes({ side: 'ours', sort: 'atStake' })}>
          <span className="kpi__l">Not getting it</span>
          <b className="kpi__v num">{neglected.length}</b>
          <span className="kpi__n">
            {Object.entries(neglected.flatMap((x) => x.why).reduce((m, k) => ((m[k] = (m[k] || 0) + 1), m), {}))
              .sort((a, b) => b[1] - a[1])
              .map(([k, n]) => `${k} ${n}`)
              .join(' · ') || 'nothing neglected'}
          </span>
        </a>
        <a className={`kpi ${staleAsks.length ? 'kpi--bad' : ''}`} href="#/analysis">
          <span className="kpi__l">Asks past their SLA</span>
          <b className="kpi__v num">{staleAsks.length}</b>
          <span className="kpi__n">
            of {openAsks.length} open · {trail.filter((x) => x.escalatedAt).length} escalated
          </span>
        </a>
      </div>
      <div className="ov__three">
        <section className="card pad">
          <div className="ov__h">
            <h3>By city</h3>
            <span className="muted small">gap first</span>
          </div>
          <table className="dist">
            <thead>
              <tr>
                <th>City</th>
                <th className="r">Need</th>
                <th className="r">Getting</th>
                <th className="r">Gap</th>
              </tr>
            </thead>
            <tbody>
              {byCity.slice(0, 12).map(([k, v]) => (
                <tr key={k}>
                  <td>
                    <a href={`#/attention?city=${encodeURIComponent(k)}`}>{k}</a> <span className="muted small">{v.live}</span>
                  </td>
                  <td className="r num">{v.needs}</td>
                  <td className="r num">{v.getting}</td>
                  <td className={`r num ${v.needs - v.getting ? 't-risk' : ''}`}>{v.needs - v.getting}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card pad">
          <div className="ov__h">
            <h3>By fault area</h3>
            <span className="muted small">ours only</span>
          </div>
          {byArea.map((a) => (
            <a key={a.id} className="split__row" href={homes({ issue: a.id })}>
              <span className="split__lbl">{a.label}</span>
              <Bar v={a.n} of={Math.max(1, needs.length)} />
              <span className="split__n num">
                {a.n}
                <span className="muted small"> · {a.getting} getting it</span>
              </span>
            </a>
          ))}
        </section>
        <section className="card pad">
          <div className="ov__h">
            <h3>By role</h3>
            <span className="muted small">asks open now</span>
          </div>
          <table className="dist">
            <thead>
              <tr>
                <th>Role</th>
                <th className="r">Open</th>
                <th className="r">In time</th>
                <th className="r">Escalated</th>
              </tr>
            </thead>
            <tbody>
              {byRole.slice(0, 8).map(([k, v]) => (
                <tr key={k}>
                  <td>{(ROLE_BY_ID[k] || {}).label || k}</td>
                  <td className="r num">{v.open}</td>
                  <td className="r num">{v.closed ? `${Math.round((v.within / v.closed) * 100)}%` : '·'}</td>
                  <td className="r num">{v.esc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  )
}

function RoleAttention({ scope, query }) {
  const [rows, setRows] = useState(null)
  const filters = useMemo(() => Object.fromEntries(AT_FILTERS.filter((k) => query[k]).map((k) => [k, query[k]])), [JSON.stringify(query)])
  useEffect(() => {
    let alive = true
    attentionFor(scope).then((r) => {
      if (alive) setRows(r)
    })
    return () => {
      alive = false
    }
  }, [scope.persona, (scope.cities || []).join()])
  if (!rows) return <div className="card pad skeleton">Loading</div>
  const matches = (r) =>
    (!filters.city || r.summary.city === filters.city) &&
    (!filters.brand || r.summary.brand === filters.brand) &&
    (!filters.showroom || r.summary.showroom === filters.showroom) &&
    (!filters.phase || (r.summary.phase && r.summary.phase.id === filters.phase)) &&
    (!filters.pm || (r.summary.pm || 'unassigned') === filters.pm) &&
    (!filters.designer || (r.summary.designer || 'unassigned') === filters.designer) &&
    (!filters.issue || BUCKET_OF_KIND[r.kind] === filters.issue) &&
    (!filters.tier || r.tier === filters.tier) &&
    (!filters.home || r.orderId === filters.home)
  const dimOk = (r) =>
    (!filters.city || r.summary.city === filters.city) &&
    (!filters.brand || r.summary.brand === filters.brand) &&
    (!filters.showroom || r.summary.showroom === filters.showroom) &&
    (!filters.phase || (r.summary.phase && r.summary.phase.id === filters.phase)) &&
    (!filters.pm || (r.summary.pm || 'unassigned') === filters.pm) &&
    (!filters.designer || (r.summary.designer || 'unassigned') === filters.designer)
  const inScope = rows.filter(dimOk)
  const shown = inScope.filter(matches)
  const homesTouched = new Set(inScope.map((r) => r.orderId)).size
  const buckets = Object.values(ISSUE_BUCKETS)
    .map((b) => ({ ...b, n: inScope.filter((r) => BUCKET_OF_KIND[r.kind] === b.id).length }))
    .filter((b) => b.n)
  const url = (k, v) => {
    const f = { ...filters }
    if (v && f[k] !== v) f[k] = v
    else delete f[k]
    return `#/attention?${new URLSearchParams(f).toString()}`
  }
  const homesIn = [...new Map(inScope.map((r) => [r.orderId, r.summary])).values()].sort(
    (a, b) => (a.daysToBreach ?? 999) - (b.daysToBreach ?? 999)
  )
  return (
    <div className="xq">
      <div className="xq__head">
        <h1>Attention</h1>
        <span className="muted num">
          {plural(inScope.length, 'open item')} on {plural(homesTouched, 'home')}
        </span>
      </div>
      <div className="att__top">
        <a className="big" href={url('tier', null)}>
          <span className="big__label">Open items</span>
          <span className="big__value num">{inScope.length}</span>
          <span className="big__note">across {plural(homesTouched, 'home')}</span>
        </a>
        <a
          className={`big ${inScope.some((r) => r.tier === 'P1') ? 'big--issue' : ''} ${filters.tier === 'P1' ? 'is-on' : ''}`}
          href={url('tier', 'P1')}>
          <span className="big__label">P1, act today</span>
          <span className="big__value num">{inScope.filter((r) => r.tier === 'P1').length}</span>
          <span className="big__note">thresholds, breaches, escalations, customers not told</span>
        </a>
        <a className={`big ${filters.tier === 'P2' ? 'is-on' : ''}`} href={url('tier', 'P2')}>
          <span className="big__label">P2, this week</span>
          <span className="big__value num">{inScope.filter((r) => r.tier === 'P2').length}</span>
          <span className="big__note">overdue tasks, snags, customer work, reminders</span>
        </a>
        <div className="split">
          <span className="big__label">By kind of issue</span>
          {buckets.map((b) => (
            <a key={b.id} className={`split__row ${filters.issue === b.id ? 'is-on' : ''}`} href={url('issue', b.id)}>
              <span className="split__lbl">{b.label}</span>
              <span className="split__bar">
                <i style={{ width: `${(b.n / Math.max(1, inScope.length)) * 100}%` }} />
              </span>
              <span className="split__n num">{b.n}</span>
            </a>
          ))}
        </div>
      </div>
      <div className="filters">
        <select value={filters.home || ''} onChange={(e) => go(url('home', e.target.value || null))} aria-label="Home">
          <option value="">Every home</option>
          {homesIn.map((s) => (
            <option key={s.id} value={s.id}>
              {s.customer} · {s.city}
            </option>
          ))}
        </select>
        <select value={filters.city || ''} onChange={(e) => go(url('city', e.target.value || null))} aria-label="City">
          <option value="">Every city</option>
          {[...new Set(rows.map((r) => r.summary.city))].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select value={filters.pm || ''} onChange={(e) => go(url('pm', e.target.value || null))} aria-label="Project manager">
          <option value="">Every PM</option>
          {[...new Set(rows.map((r) => r.summary.pm || 'unassigned'))].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select value={filters.issue || ''} onChange={(e) => go(url('issue', e.target.value || null))} aria-label="Issue">
          <option value="">Every kind</option>
          {Object.values(ISSUE_BUCKETS).map((b) => (
            <option key={b.id} value={b.id}>
              {b.label}
            </option>
          ))}
        </select>
        {Object.keys(filters).length > 0 && (
          <a className="clear" href="#/attention">
            clear
          </a>
        )}
      </div>
      <div className="card tablewrap">
        {shown.length === 0 ? (
          <div className="pad muted">Nothing open matches.</div>
        ) : (
          <table className="xt">
            <thead>
              <tr>
                <th>Tier</th>
                <th>Kind</th>
                <th>What</th>
                <th>Home</th>
                <th className="r">Days to breach</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={i} className="xt__row" onClick={() => go(orderUrl(r.orderId))}>
                  <td data-l="Tier">
                    <span className={`tier tier--${r.tier}`}>{r.tier}</span>
                  </td>
                  <td data-l="Kind" className="muted">
                    {KIND[r.kind] || r.kind}
                    <div className="small muted">{(ISSUE_BUCKETS[BUCKET_OF_KIND[r.kind]] || {}).label || ''}</div>
                  </td>
                  <td data-l="What">
                    <b>{r.text}</b>
                  </td>
                  <td data-l="Home">
                    <a href={orderUrl(r.orderId)} onClick={(e) => e.stopPropagation()}>
                      {r.summary.customer}
                    </a>
                    <div className="muted small">
                      {r.summary.city} · {r.summary.statusLabel}
                      {r.summary.pm ? ` · ${r.summary.pm}` : ''}
                    </div>
                  </td>
                  <td data-l="Slack" className={`r num ${r.summary.daysToBreach < 0 ? 't-breach' : ''}`}>
                    {r.summary.daysToBreach}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

import { useState, useEffect, useMemo } from 'react'
import { scopedStates, appendEvent } from '../lib/api.js'
import { factoryPlan, vendorPlan, pendingProposals, PROPOSAL_LABEL, FACTORIES, VENDORS, homeCut } from '../model/planning.js'
import { fmtD } from '../model/rules.js'
import { plural } from '../lib/format.js'
import { homesUrl, orderUrl, viewUrl, go } from '../lib/router.js'
import { Bar } from '../components/Bar.jsx'
import { diffDays, isoDate } from '../lib/dates.js'

// Planning. The central teams' desk: what the system proposed and is waiting to be verified;
// each factory's load, home by home and day by day, in panels and boards from the cut lists;
// each site‑services vendor's jobs and rating. Control Tower verifies factory and slot; HDS
// verifies vendors; everyone else reads. A person confirms or changes; nothing is applied on its own.
const TABS = [
  ['verify', 'Verify'],
  ['factories', 'Factories'],
  ['vendors', 'Vendors'],
]
const MAY = { control_tower: ['factory', 'slot'], planner: ['factory', 'slot'], hds: ['vendor'], installation_manager: ['vendor'] }

export function Planning({ scope, query }) {
  const q = query || {}
  const tab = q.tab || (scope.personaId === 'hds' ? 'vendors' : 'verify')
  const [tick, setTick] = useState(0)
  const states = useMemo(() => scopedStates(scope), [scope.persona, tick])
  const today = states[0] ? states[0].today : new Date()
  const may = MAY[scope.personaId] || []
  const pending = pendingProposals(states)
  const mine = pending.filter((p) => may.includes(p.kind))
  const url = (t, extra = {}) => viewUrl('planning', { tab: t, ...extra })
  return (
    <div className="lead">
      <div className="ov__head">
        <h1>Planning</h1>
        <span className="muted num">
          {plural(pending.length, 'proposal')} waiting · {mine.length} on you · today {fmtD(today)}
        </span>
      </div>
      <div className="views" role="tablist">
        {TABS.map(([k, l]) => (
          <a key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'is-active' : ''} href={url(k)}>
            {l}
            {k === 'verify' && mine.length ? ` · ${mine.length}` : ''}
          </a>
        ))}
      </div>
      {tab === 'verify' && <Verify pending={pending} may={may} scope={scope} onDone={() => setTick((t) => t + 1)} today={today} />}
      {tab === 'factories' && <Factories states={states} today={today} q={q} />}
      {tab === 'vendors' && <Vendors states={states} today={today} q={q} />}
    </div>
  )
}

// What the system proposed and is waiting for a person. Confirm in one tap; change with a reason.
function Verify({ pending, may, scope, onDone, today }) {
  const [edit, setEdit] = useState(null)
  const [val, setVal] = useState('')
  const [why, setWhy] = useState('')
  const [err, setErr] = useState(null)
  const actor = { persona: scope.personaId, role: scope.role || scope.personaId, name: scope.label }
  const confirm = (p) => {
    const r = appendEvent(p.s.id, 'confirm_proposal', { id: p.id }, actor)
    if (!r.ok) setErr(r.reason)
    else onDone()
  }
  const change = (p) => {
    const r = appendEvent(p.s.id, 'change_proposal', { id: p.id, value: val, reason: why }, actor)
    if (!r.ok) setErr(r.reason)
    else {
      setEdit(null)
      setVal('')
      setWhy('')
      onDone()
    }
  }
  const groups = [
    ['factory', 'Factory · Control Tower'],
    ['slot', 'Production slot · Control Tower'],
    ['vendor', 'Vendor · HDS'],
  ]
  if (!pending.length)
    return (
      <section className="card pad">
        <p className="muted">Nothing is waiting. Every proposal the system raised has been verified.</p>
      </section>
    )
  return (
    <>
      {!may.length && <p className="muted small">You read this desk; Control Tower and HDS verify.</p>}
      {err && <p className="t-breach small">{err}</p>}
      {groups.map(([kind, label]) => {
        const list = pending.filter((p) => p.kind === kind)
        return list.length ? (
          <section key={kind} className="card pad">
            <div className="ov__h">
              <h3>{label}</h3>
              <span className="muted small">{plural(list.length, 'proposal')} · oldest first</span>
            </div>
            <div className="props">
              {list.slice(0, 40).map((p) => {
                const age = diffDays(today, p.at)
                const cut = kind !== 'vendor' ? homeCut(p.s) : null
                return (
                  <div key={p.s.id + p.id} className={`prop ${age >= 2 ? 'prop--late' : ''}`}>
                    <div className="prop__home">
                      <a href={orderUrl(p.s.id)}>
                        <b>{p.s.customer.name}</b>
                      </a>
                      <span className="muted small">
                        {' '}
                        · {p.s.site.city} · {p.s.site.config}
                        {cut ? ` · ${cut.panels} panels, ${cut.boards} boards` : ''}
                      </span>
                      <span className="muted small prop__age">{age === 0 ? 'raised today' : `waiting ${plural(age, 'day')}`}</span>
                    </div>
                    <div className="prop__what">
                      <span className="eyebrow">System proposes</span> <b>{p.label}</b>
                      {p.serviceId ? (
                        <span className="muted small"> for {(p.s.services.find((x) => x.id === p.serviceId) || {}).label}</span>
                      ) : null}
                    </div>
                    <ul className="prop__why">
                      {p.reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                      <li className="muted">Rule: {p.rule}</li>
                    </ul>
                    {may.includes(kind) &&
                      (edit === p.s.id + p.id ? (
                        <div className="prop__edit">
                          {kind === 'slot' ? (
                            <input type="date" value={val} onChange={(e) => setVal(e.target.value)} />
                          ) : (
                            <select value={val} onChange={(e) => setVal(e.target.value)}>
                              <option value="">Instead…</option>
                              {(kind === 'factory'
                                ? FACTORIES.map((f) => ({ value: f.id, label: f.label }))
                                : VENDORS.filter((v) => {
                                    const sv = p.s.services.find((y) => y.id === p.serviceId)
                                    return !sv || v.kind === sv.kind
                                  }).map((v) => ({ value: v.label, label: v.label }))
                              )
                                .filter((o) => o.value !== p.value)
                                .map((o) => (
                                  <option key={o.value} value={o.value}>
                                    {o.label}
                                  </option>
                                ))}
                            </select>
                          )}
                          <input type="text" placeholder="Why" value={why} onChange={(e) => setWhy(e.target.value)} />
                          <button className="btn btn--sm" disabled={!val || !why} onClick={() => change(p)}>
                            Change
                          </button>
                          <button className="btn btn--sm btn--quiet" onClick={() => setEdit(null)}>
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="prop__btns">
                          <button className="btn btn--sm" onClick={() => confirm(p)}>
                            Confirm
                          </button>
                          <button
                            className="btn btn--sm btn--quiet"
                            onClick={() => {
                              setEdit(p.s.id + p.id)
                              setVal('')
                              setWhy('')
                            }}>
                            Change
                          </button>
                        </div>
                      ))}
                  </div>
                )
              })}
            </div>
            {list.length > 40 && <div className="muted small">{list.length - 40} more, older first.</div>}
          </section>
        ) : null
      })}
    </>
  )
}

// Each unit: which homes it is making, how many a day, how many panels and boards, against capacity.
function Factories({ states, today, q }) {
  const plan = factoryPlan(states, today)
  const open = q.factory || null
  return (
    <>
      <section className="card pad">
        <div className="ov__h">
          <h3>Units</h3>
          <span className="muted small">homes in production · panels and boards from the cut lists · next 7 days against capacity</span>
        </div>
        <table className="dist dist--click">
          <thead>
            <tr>
              <th>Unit</th>
              <th className="r">Homes</th>
              <th className="r">Files</th>
              <th className="r">Producing</th>
              <th className="r">Made, waiting</th>
              <th className="r">Panels</th>
              <th className="r">Boards</th>
              <th className="r">Today</th>
              <th className="r">Week</th>
            </tr>
          </thead>
          <tbody>
            {plan.map((f) => (
              <tr
                key={f.id}
                className={open === f.id ? 'is-on' : ''}
                onClick={() => go(viewUrl('planning', { tab: 'factories', factory: open === f.id ? null : f.id }))}>
                <td>
                  <b>{f.label}</b>
                  <div className="muted small">
                    {f.city} · {f.engagement} · {f.panelsPerDay} panels a day
                  </div>
                </td>
                <td className="r num">{f.n}</td>
                <td className="r num">{f.byStage.files}</td>
                <td className="r num">{f.byStage.producing}</td>
                <td className={`r num ${f.producedWaiting > 3 ? 't-risk' : ''}`}>{f.producedWaiting}</td>
                <td className="r num">{f.cut.panels.toLocaleString('en-IN')}</td>
                <td className="r num">{f.cut.boards.toLocaleString('en-IN')}</td>
                <td className="r num">
                  {f.today.panels} <span className="muted">/ {f.panelsPerDay}</span>
                </td>
                <td className="r">
                  <Bar v={f.utilisation} of={100} /> <span className="num small">{f.utilisation}%</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="small muted" style={{ marginTop: 6 }}>
          Made, waiting: produced, not yet dispatched. Capacity in panels a day is assumed; boards are 8 × 4 sheets from carcass and front
          area.
        </div>
      </section>
      {plan
        .filter((f) => !open || f.id === open)
        .map((f) => (
          <section key={f.id} className="card pad">
            <div className="ov__h">
              <h3>{f.label} · next 14 days</h3>
              <span className="muted small">
                <a href={homesUrl({ factory: f.label, status: 'all' })}>{plural(f.n, 'home')} in production</a>
              </span>
            </div>
            <div className="days">
              {f.day.map((d) => (
                <div
                  key={d.key}
                  className={`day ${d.pct > 100 ? 'day--over' : d.pct > 85 ? 'day--tight' : ''}`}
                  title={`${d.panels} of ${d.capacity} panels · ${plural(d.homes, 'home')}`}>
                  <div className="day__bar">
                    <i style={{ height: `${Math.min(100, d.pct)}%` }} />
                  </div>
                  <div className="day__l">{fmtD(d.day).slice(0, 2)}</div>
                  <div className="day__n num">{d.homes}</div>
                </div>
              ))}
            </div>
            <div className="small muted">Bar: panels booked against capacity. Number: homes on the line that day.</div>
            {open === f.id && (
              <table className="dist dist--click" style={{ marginTop: 10 }}>
                <thead>
                  <tr>
                    <th>Home</th>
                    <th>City</th>
                    <th>Stage</th>
                    <th className="r">Panels</th>
                    <th className="r">Boards</th>
                    <th className="r">Start</th>
                    <th className="r">Made by</th>
                  </tr>
                </thead>
                <tbody>
                  {f.homes.slice(0, 60).map((s) => {
                    const c = homeCut(s)
                    const st = s.tasks.produced.actual
                      ? 'made, waiting for dispatch'
                      : s.tasks.production_start.actual
                        ? 'on the line'
                        : 'files'
                    return (
                      <tr key={s.id} onClick={() => go(orderUrl(s.id))}>
                        <td>
                          <b>{s.customer.name}</b>
                        </td>
                        <td>{s.site.city}</td>
                        <td>{st}</td>
                        <td className="r num">{c.panels}</td>
                        <td className="r num">{c.boards}</td>
                        <td className="r num">{fmtD(s.tasks.production_start.actual || s.tasks.production_start.expected)}</td>
                        <td className="r num">{fmtD(s.tasks.produced.actual || s.tasks.produced.expected)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </section>
        ))}
    </>
  )
}

// Each vendor: open jobs by state, cities, rating from the project managers, the next 14 days against capacity.
function Vendors({ states, today, q }) {
  const plan = vendorPlan(states, today).filter((v) => v.jobs.length)
  const open = q.vendor || null
  const KIND = {
    false_ceiling: 'False ceiling',
    electrical: 'Electrical',
    painting: 'Painting',
    countertop: 'Countertop',
    fixtures: 'Fixtures',
  }
  return (
    <>
      <section className="card pad">
        <div className="ov__h">
          <h3>Vendors</h3>
          <span className="muted small">open jobs · rating from the project managers · week against capacity</span>
        </div>
        <table className="dist dist--click">
          <thead>
            <tr>
              <th>Vendor</th>
              <th>Work</th>
              <th className="r">Open</th>
              <th className="r">Booked</th>
              <th className="r">On site</th>
              <th className="r">Redo</th>
              <th className="r">Rating</th>
              <th>Cities</th>
              <th className="r">Week</th>
            </tr>
          </thead>
          <tbody>
            {plan.map((v) => {
              const wk = Math.round(v.day.slice(0, 7).reduce((a, d) => a + d.pct, 0) / 7)
              return (
                <tr
                  key={v.id}
                  className={open === v.id ? 'is-on' : ''}
                  onClick={() => go(viewUrl('planning', { tab: 'vendors', vendor: open === v.id ? null : v.id }))}>
                  <td>
                    <b>{v.label}</b>
                  </td>
                  <td>{KIND[v.kind] || v.kind}</td>
                  <td className="r num">{v.n}</td>
                  <td className="r num">{v.by.scheduled}</td>
                  <td className="r num">{v.by.in_progress}</td>
                  <td className={`r num ${v.by.redo ? 't-breach' : ''}`}>{v.by.redo}</td>
                  <td className="r num">
                    {v.rating ? `★ ${v.rating.toFixed(1)}` : '·'} <span className="muted small">{v.ratings ? `(${v.ratings})` : ''}</span>
                  </td>
                  <td className="small">
                    {v.cities.slice(0, 4).join(', ')}
                    {v.cities.length > 4 ? ` +${v.cities.length - 4}` : ''}
                  </td>
                  <td className="r">
                    <Bar v={wk} of={100} /> <span className="num small">{wk}%</span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>
      {plan
        .filter((v) => v.id === open)
        .map((v) => (
          <section key={v.id} className="card pad">
            <div className="ov__h">
              <h3>{v.label} · open jobs</h3>
              <span className="muted small">
                {plural(v.n, 'job')} · capacity {v.jobsPerDay} a day
              </span>
            </div>
            <div className="days">
              {v.day.map((d) => (
                <div key={d.key} className={`day ${d.pct > 100 ? 'day--over' : d.pct > 85 ? 'day--tight' : ''}`}>
                  <div className="day__bar">
                    <i style={{ height: `${Math.min(100, d.pct)}%` }} />
                  </div>
                  <div className="day__l">{fmtD(d.day).slice(0, 2)}</div>
                  <div className="day__n num">{d.jobs}</div>
                </div>
              ))}
            </div>
            <table className="dist dist--click" style={{ marginTop: 10 }}>
              <thead>
                <tr>
                  <th>Home</th>
                  <th>City</th>
                  <th>State</th>
                  <th className="r">When</th>
                </tr>
              </thead>
              <tbody>
                {v.open.slice(0, 60).map(({ s, sv }) => (
                  <tr key={s.id + sv.id} onClick={() => go(orderUrl(s.id))}>
                    <td>
                      <b>{s.customer.name}</b>
                    </td>
                    <td>{s.site.city}</td>
                    <td>
                      {sv.doneAt && !sv.inspected
                        ? 'sent back for redo'
                        : sv.startedAt
                          ? 'on site'
                          : sv.scheduledFor
                            ? 'booked'
                            : 'ordered, not booked'}
                    </td>
                    <td className="r num">{fmtD(sv.startedAt || sv.scheduledFor || sv.orderedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
    </>
  )
}

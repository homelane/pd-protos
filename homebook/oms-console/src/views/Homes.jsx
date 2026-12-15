import { useState, useEffect, useRef } from 'react'
import { listOrders, simulateSalesforce, ISSUE_BUCKETS } from '../lib/api.js'
import { PHASES, PARTIES, LOSS_KINDS } from '../model/vocab.js'
import { PAYMENT_VIEW } from '../model/permissions.js'
import { STAGE_OPTIONS } from '../lib/stage.js'
import { MOOD_BY_ID } from '../model/vocab.js'
import { inr, fmtDay } from '../lib/format.js'
import { go, orderUrl } from '../lib/router.js'

const HOME_VIEWS = [
  { id: 'risk', label: 'By days to breach', params: { sort: 'daysToBreach', dir: 'asc' } },
  { id: 'late', label: 'Late', params: { health: 'breach', sort: 'daysToBreach', dir: 'asc' } },
  { id: 'attention', label: 'Most attention', params: { sort: 'attention', dir: 'asc' } },
  { id: 'handover', label: 'Handover soonest', params: { sort: 'handover', dir: 'asc' } },
]
const HOME_DEFAULT = { q: '', health: 'all', status: 'active', sort: 'daysToBreach', dir: 'asc' }
const HM_FILTERS = [
  'city',
  'brand',
  'phase',
  'showroom',
  'pm',
  'designer',
  'issue',
  'stage',
  'side',
  'risk',
  'cancel',
  'paid',
  'party',
  'loss',
  'ftr',
  'otd',
  'month',
  'status',
  'unanswered',
  'factory',
]
const pickFilters = (query) => Object.fromEntries(HM_FILTERS.filter((k) => query[k]).map((k) => [k, query[k]]))

// The list. Four homes in the prototype; the shape is built for thousands.
export function Homes({ scope, query, narrow }) {
  const [view, setView] = useState('risk')
  const [params, setParams] = useState({
    ...HOME_DEFAULT,
    ...pickFilters(query),
    q: query.q || '',
    health: query.health || 'all',
    sort: query.sort || 'daysToBreach',
  })
  useEffect(() => {
    setParams({
      ...HOME_DEFAULT,
      ...pickFilters(query),
      q: query.q || '',
      health: query.health || 'all',
      sort: query.sort || 'daysToBreach',
    })
  }, [JSON.stringify(query)])
  const [all, setAll] = useState([])
  useEffect(() => {
    listOrders({ status: params.status || 'active', scope }).then((r) => setAll(r.rows))
  }, [scope.persona, params.status])
  const [res, setRes] = useState({ rows: [], total: 0 })
  const [loading, setLoading] = useState(true)
  const [cursor, setCursor] = useState(0)
  const [page, setPage] = useState(1)
  const HM_PAGE = 25
  useEffect(() => {
    setPage(1)
  }, [JSON.stringify(params)])
  const search = useRef(null)
  const money = PAYMENT_VIEW[scope.personaId] || 'gates'
  useEffect(() => {
    let alive = true
    setLoading(true)
    listOrders({ ...params, health: params.health === 'issue' ? 'all' : params.health, scope }).then((r) => {
      if (!alive) return
      const rows = params.health === 'issue' ? r.rows.filter((x) => x.hasIssue) : r.rows
      setRes({ rows, total: rows.length })
      setLoading(false)
      setCursor(0)
    })
    return () => {
      alive = false
    }
  }, [JSON.stringify(params), scope.persona])
  const setF = (k, v) =>
    setParams((p) => {
      const n = { ...p }
      if (v && n[k] !== v) n[k] = v
      else delete n[k]
      if (k === 'health' && !v) n.health = 'all'
      return n
    })
  const dimFiltered = all.filter((r) =>
    HM_FILTERS.every(
      (k) =>
        !params[k] ||
        (k === 'phase'
          ? r.phase && r.phase.id === params[k]
          : k === 'issue'
            ? r.issues.includes(params[k])
            : k === 'pm' || k === 'designer'
              ? (r[k] || 'unassigned') === params[k]
              : k === 'side'
                ? params[k] === 'ours'
                  ? r.ourIssue
                  : params[k] === 'customer'
                    ? r.customerIssue && !r.ourIssue
                    : !r.ourIssue && !r.customerIssue
                : k === 'risk'
                  ? r.risk && r.risk.level === params[k]
                  : k === 'cancel'
                    ? r.cancel && r.cancel.level === params[k]
                    : k === 'paid'
                      ? r.paidBand === params[k]
                      : k === 'party'
                        ? r.losses.parties.includes(params[k])
                        : k === 'loss'
                          ? r.losses.kinds.includes(params[k])
                          : k === 'ftr'
                            ? r.quality.ftr === (params[k] === 'yes')
                            : k === 'otd'
                              ? r.quality.otdClean === (params[k] === 'yes')
                              : k === 'month'
                                ? r.bookedMonth === params[k]
                                : k === 'status'
                                  ? true
                                  : k === 'unanswered'
                                    ? r.unansweredH >= 24
                                    : k === 'factory'
                                      ? r.factory === params[k]
                                      : r[k] === params[k])
    )
  )
  const opts = (k) => [
    ...new Set(
      all
        .map((r) => (k === 'phase' ? (r.phase ? r.phase.id : null) : k === 'pm' || k === 'designer' ? r[k] || 'unassigned' : r[k]))
        .filter(Boolean)
    ),
  ]
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey) return
      const tag = e.target.tagName
      if (tag === 'INPUT' || tag === 'SELECT') {
        if (e.key === 'Escape') e.target.blur()
        return
      }
      if (e.key === '/') {
        e.preventDefault()
        search.current && search.current.focus()
      }
      if (e.key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault()
        setCursor((c) => Math.min(res.rows.length - 1, c + 1))
      }
      if (e.key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault()
        setCursor((c) => Math.max(0, c - 1))
      }
      if (e.key === 'Enter' && res.rows[cursor]) go(orderUrl(res.rows[cursor].id))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [res, cursor])
  const applyView = (v) => {
    setView(v.id)
    setParams({ ...HOME_DEFAULT, ...v.params, q: params.q })
  }
  const [sf, setSf] = useState(false)
  const [sfForm, setSfForm] = useState({
    brand: scope.brand || 'homelane',
    name: 'Ananya and Dev Menon',
    phone: '9800000006',
    email: 'ananya.m@example.com',
    city: 'Chennai',
    project: 'Casagrand Zenith',
    config: '3 BHK',
    ironMan: 'R. Pillai',
  })
  const receive = (e) => {
    e.preventDefault()
    const r = simulateSalesforce(sfForm)
    setSf(false)
    go(orderUrl(r.id))
  }
  return (
    <div className="book">
      <div className="counts">
        <button type="button" className={`count ${params.health === 'all' ? 'is-on' : ''}`} onClick={() => setF('health', null)}>
          Ongoing <b>{dimFiltered.filter((r) => r.bookedAt).length}</b>
        </button>
        <button
          type="button"
          className={`count count--breach ${params.side === 'ours' ? 'is-on' : ''}`}
          onClick={() => setF('side', 'ours')}>
          Issue on our side <b>{dimFiltered.filter((r) => r.ourIssue).length}</b>
        </button>
        <button type="button" className={`count ${params.side === 'customer' ? 'is-on' : ''}`} onClick={() => setF('side', 'customer')}>
          Waiting on the customer <b>{dimFiltered.filter((r) => r.customerIssue && !r.ourIssue).length}</b>
        </button>
        <button
          type="button"
          className={`count count--breach ${params.cancel === 'high' ? 'is-on' : ''}`}
          onClick={() => setF('cancel', 'high')}>
          Likely to cancel <b>{dimFiltered.filter((r) => r.cancel && r.cancel.level === 'high').length}</b>
        </button>
        <button
          type="button"
          className={`count count--breach ${params.risk === 'high' ? 'is-on' : ''}`}
          onClick={() => setF('risk', 'high')}>
          Delivery risk high <b>{dimFiltered.filter((r) => r.risk && r.risk.level === 'high').length}</b>
        </button>
        <button
          type="button"
          className={`count count--breach ${params.health === 'breach' ? 'is-on' : ''}`}
          onClick={() => setF('health', 'breach')}>
          Late <b>{dimFiltered.filter((r) => r.health === 'breach').length}</b>
        </button>
        <button
          type="button"
          className={`count count--risk ${params.health === 'risk' ? 'is-on' : ''}`}
          onClick={() => setF('health', 'risk')}>
          At risk <b>{dimFiltered.filter((r) => r.health === 'risk').length}</b>
        </button>
        <button type="button" className={`count count--ok ${params.health === 'ok' ? 'is-on' : ''}`} onClick={() => setF('health', 'ok')}>
          On track <b>{dimFiltered.filter((r) => r.health === 'ok').length}</b>
        </button>
        <span className="muted small" style={{ alignSelf: 'center' }}>
          ·
        </span>
        {Object.values(ISSUE_BUCKETS).map((b) => {
          const n = dimFiltered.filter((r) => r.issues.includes(b.id)).length
          return n ? (
            <button
              key={b.id}
              type="button"
              className={`count ${params.issue === b.id ? 'is-on' : ''}`}
              onClick={() => setF('issue', b.id)}>
              {b.label} <b>{n}</b>
            </button>
          ) : null
        })}
      </div>
      <div className="filters">
        <select value={params.stage || ''} onChange={(e) => setF('stage', e.target.value || null)} aria-label="Stage">
          <option value="">Every stage</option>
          {STAGE_OPTIONS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        <select value={params.paid || ''} onChange={(e) => setF('paid', e.target.value || null)} aria-label="Paid">
          <option value="">Any payment</option>
          <option value="5">Booking only, 5%</option>
          <option value="10">10%</option>
          <option value="20+">20% and above</option>
          <option value="60+">60% and above</option>
          <option value="paid">Fully paid</option>
        </select>
        {[
          ['city', 'Every city'],
          ['showroom', 'Every showroom'],
          ['pm', 'Every PM'],
          ['designer', 'Every designer'],
        ].map(([k, label]) =>
          opts(k).length > 12 ? (
            <span key={k} className="typeahead">
              <input
                list={`hm-${k}`}
                value={params[k] || ''}
                placeholder={label}
                aria-label={label}
                onChange={(e) => {
                  const v = e.target.value
                  if (!v || opts(k).includes(v)) setF(k, v || null)
                }}
              />
              <datalist id={`hm-${k}`}>
                {opts(k).map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
            </span>
          ) : (
            <select key={k} value={params[k] || ''} onChange={(e) => setF(k, e.target.value || null)} aria-label={label}>
              <option value="">{label}</option>
              {opts(k).map((v) => (
                <option key={v} value={v}>
                  {k === 'brand'
                    ? v === 'designcafe'
                      ? 'DesignCafe'
                      : 'HomeLane'
                    : k === 'phase'
                      ? (PHASES.find((p) => p.id === v) || { label: v }).label
                      : v}
                </option>
              ))}
            </select>
          )
        )}
        {[
          ['status', (v) => ({ all: 'Closed homes included', closed: 'Handed over', cancelled: 'Cancelled' })[v] || v],
          ['party', (v) => `Caused by: ${(PARTIES[v] || { label: v }).label}`],
          ['loss', (v) => (LOSS_KINDS[v] || { label: v }).label],
          ['ftr', (v) => (v === 'yes' ? 'First time right' : 'Not first time right')],
          ['otd', (v) => (v === 'yes' ? 'On time, no customer delay' : 'Late, no customer delay')],
          ['month', (v) => `Booked ${v}`],
          ['unanswered', () => 'Customer waiting for a reply'],
          ['factory', (v) => `Factory: ${v}`],
        ].map(([k, f]) =>
          params[k] && (k !== 'status' || params.status !== 'active') ? (
            <button key={k} type="button" className="count is-on" onClick={() => setF(k, null)}>
              {f(params[k])} ×
            </button>
          ) : null
        )}
        {(HM_FILTERS.some((k) => params[k]) || params.health !== 'all') && (
          <button type="button" className="clear" onClick={() => setParams({ ...HOME_DEFAULT })}>
            clear filters
          </button>
        )}
      </div>
      <div className="book__top">
        <div className="views" role="tablist">
          {HOME_VIEWS.map((v) => (
            <button
              key={v.id}
              role="tab"
              aria-selected={view === v.id}
              className={view === v.id ? 'is-active' : ''}
              onClick={() => applyView(v)}>
              {v.label}
            </button>
          ))}
        </div>
        {scope.personaId === 'order_desk' && (
          <button
            type="button"
            className="btn btn--sm btn--quiet"
            onClick={() => setSf(true)}
            title="Simulates the order.created event Salesforce sends when a customer is created">
            Receive from Salesforce
          </button>
        )}
        <div className="book__search">
          <input
            ref={search}
            type="search"
            placeholder={narrow ? 'Search' : 'Search id, customer, city, PM, designer  ( / )'}
            value={params.q}
            onChange={(e) => setParams({ ...params, q: e.target.value })}
            aria-label="Search homes"
          />
        </div>
      </div>
      <div className="tablewrap card">
        <table className={`ob ${loading ? 'is-loading' : ''}`}>
          <thead>
            <tr>
              <th className="r">Days to breach</th>
              <th className="sticky">Customer</th>
              <th>Status</th>
              <th>Phase</th>
              <th className="r">Open</th>
              <th>Told</th>
              <th>Expected</th>
              <th>Waiting on</th>
              {money !== 'none' && <th className="r">{money === 'full' || money === 'totals' ? 'Collected' : 'Gate'}</th>}
              <th>PM</th>
              <th>Designer</th>
            </tr>
          </thead>
          <tbody>
            {res.rows.slice((page - 1) * HM_PAGE, page * HM_PAGE).map((r, i) => (
              <tr key={r.id} className={`ob__row ${i === cursor ? 'is-cursor' : ''}`} onClick={() => go(orderUrl(r.id))} tabIndex={0}>
                <td className={`r num slack slack--${r.health}`} data-l="Days">
                  {r.daysToBreach == null ? '·' : r.daysToBreach < 0 ? <b>{r.daysToBreach}</b> : `+${r.daysToBreach}`}
                </td>
                <td className="sticky" data-l="Customer">
                  <span className={`dot dot--${r.health}`} /> <b>{r.customer}</b>
                  <div className="small muted">
                    {r.id} · {r.city} · {r.config} · {r.brand === 'designcafe' ? 'DesignCafe' : 'HomeLane'}
                    {r.pulse ? ` · ${MOOD_BY_ID[r.pulse].label.toLowerCase()}` : ''}
                  </div>
                </td>
                <td data-l="Status">{r.statusLabel}</td>
                <td className="muted num" data-l="Phase">
                  {r.phase ? `${r.phase.label} ${r.phase.done}/${r.phase.total}` : ''}
                  {r.gatesBlocked.length ? (
                    <span className="tag tag--ex">
                      {r.gatesBlocked.length} threshold{r.gatesBlocked.length > 1 ? 's' : ''}
                    </span>
                  ) : null}
                </td>
                <td className={`r num ${r.p1Count ? 't-breach' : r.attentionCount ? 't-risk' : 'muted'}`} data-l="Open">
                  {r.attentionCount || ''}
                  {r.p1Count ? <small> ({r.p1Count} P1)</small> : null}
                </td>
                <td className="num" data-l="Told">
                  {r.toldHandover ? fmtDay(r.toldHandover) : '·'}
                </td>
                <td className={`num ${r.daysToBreach < 0 ? 't-breach' : ''}`} data-l="Expected">
                  {fmtDay(r.handoverExpected)}
                  {r.promiseStale && <span className="tag tag--ex">not told</span>}
                </td>
                <td data-l="Waiting on">
                  {r.waitingOnCustomer ? (
                    `customer (${r.waitingOnCustomer})`
                  ) : r.gatesBlocked.length ? (
                    'us'
                  ) : (
                    <span className="muted">·</span>
                  )}
                </td>
                {money !== 'none' && (
                  <td className="r num" data-l="Value">
                    {money === 'full'
                      ? `${r.collectedPct}% · ${inr(r.outstanding)} due`
                      : money === 'totals'
                        ? `${r.collectedPct}%`
                        : r.gatesBlocked.some((g) => g.includes('dispatch') || g.includes('production'))
                          ? 'blocked'
                          : 'clear'}
                  </td>
                )}
                <td data-l="PM">{r.pm || <span className="muted">unassigned</span>}</td>
                <td data-l="Designer">{r.designer || <span className="muted">unassigned</span>}</td>
              </tr>
            ))}
            {!loading && res.rows.length === 0 && (
              <tr>
                <td colSpan={12} className="empty">
                  Nothing matches.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {res.rows.length > HM_PAGE && (
          <div className="filters" style={{ marginTop: 8 }}>
            <span className="muted small num">
              showing {(page - 1) * HM_PAGE + 1}–{Math.min(res.rows.length, page * HM_PAGE)} of {res.rows.length}
            </span>
            {page > 1 && (
              <button type="button" className="count" onClick={() => setPage(page - 1)}>
                ‹ previous
              </button>
            )}
            {page * HM_PAGE < res.rows.length && (
              <button type="button" className="count" onClick={() => setPage(page + 1)}>
                next ›
              </button>
            )}
          </div>
        )}
      </div>
      {sf && (
        <div className="pal__scrim" onMouseDown={() => setSf(false)}>
          <form className="drawer" onMouseDown={(e) => e.stopPropagation()} onSubmit={receive}>
            <div className="drawer__head">
              <div>
                <div className="eyebrow">Simulate</div>
                <h2>A customer arrives from Salesforce</h2>
                <p className="muted small">
                  This is the <code>order.created</code> event Salesforce sends. Nothing is typed into the OMS about identity; it arrives,
                  goes to the vault, and the home appears as a lead.
                </p>
              </div>
              <button type="button" className="iconbtn" onClick={() => setSf(false)} aria-label="Close">
                ×
              </button>
            </div>
            <div className="drawer__fields">
              {[
                ['brand', 'Brand', 'select'],
                ['name', 'Customer', 'text'],
                ['phone', 'Phone', 'text'],
                ['email', 'Email', 'text'],
                ['city', 'City', 'text'],
                ['project', 'Project', 'text'],
                ['config', 'Configuration', 'text'],
                ['ironMan', 'Iron Man', 'text'],
              ].map(([k, l, t]) => (
                <label key={k} className="fld">
                  <span className="fld__l">{l}</span>
                  {t === 'select' ? (
                    <select value={sfForm[k]} onChange={(e) => setSfForm({ ...sfForm, [k]: e.target.value })}>
                      <option value="homelane">HomeLane</option>
                      <option value="designcafe">DesignCafe</option>
                    </select>
                  ) : (
                    <input type="text" value={sfForm[k]} onChange={(e) => setSfForm({ ...sfForm, [k]: e.target.value })} />
                  )}
                </label>
              ))}
            </div>
            <div className="drawer__foot">
              <div className="small muted">
                Actor <code>sys:salesforce</code>. Sales roles assigned with it.
              </div>
              <div className="drawer__btns">
                <button type="button" className="btn btn--quiet" onClick={() => setSf(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn">
                  Receive
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
      {!narrow && (
        <div className="pager">
          <span className="muted">j / k move · Enter opens · / searches · ⌘K jumps anywhere</span>
        </div>
      )}
    </div>
  )
}

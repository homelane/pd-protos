import { useEffect, useMemo, useState } from 'react'
import { initDb, LEDGER, refreshContext, contextCall } from '../lib/api.js'
import { learnFrom, homeFacts, defaultApplied } from '../model/learn.js'
import { GUIDANCE } from '../model/planning.js'
import { TESTSET, isTestHome } from '../data/testset.js'
import { orderUrl } from '../lib/router.js'
import { inr } from '../lib/format.js'
import { fmtD } from '../model/rules.js'

// Learning. Roster reads the homes on the ledger, writes a context file of lessons with the homes that
// show them, and a person adopts a version, choosing which rule changes to apply. The adopted version
// shapes the rules' proposals, goes onto every new home's trail when it books, and sits in front of
// Intelligence. Each new home makes the next version better.
const AREA_ORDER = ['Sales', 'Design', 'Margin', 'Plan', 'Planning', 'Site', 'Vendors']
const confCls = { high: 'chip--done', medium: '', low: 'chip--risk' }
const avg = (xs) => (xs.length ? Math.round((xs.reduce((a, x) => a + x, 0) / xs.length) * 10) / 10 : null)

export function Learning({ scope }) {
  const DB = initDb()
  const [state, setState] = useState(null)
  const [busy, setBusy] = useState(null)
  const [err, setErr] = useState(null)
  const [pick, setPick] = useState(null)
  const [showFile, setShowFile] = useState(false)
  const canAdopt = scope.personaId === 'leadership'
  const who = scope.label || 'Leadership'

  const load = async () => {
    if (!LEDGER.online) return setState(null)
    const c = await refreshContext()
    setState(c)
  }
  useEffect(() => {
    load()
  }, [LEDGER.online, LEDGER.applied])

  // the homes on the ledger: the test set and any new home in the series
  const homes = useMemo(() => {
    const ids = [...new Set([...TESTSET.map((t) => t.id), ...[...(LEDGER.homes || [])].filter(isTestHome)])]
    return ids
      .map((id) => DB.book.byId[id])
      .filter(Boolean)
      .sort((a, b) => a.id.localeCompare(b.id))
  }, [LEDGER.applied])
  const facts = useMemo(() => homes.map(homeFacts), [homes])
  // offline, the loop runs here over the bundled test set; online, the service holds the versions
  const local = useMemo(
    () =>
      !LEDGER.online && homes.length
        ? learnFrom(homes, { prior: LEDGER.context ? { version: LEDGER.context.version, body: LEDGER.context.body } : null })
        : null,
    [homes]
  )
  const adopted = state ? state.adopted : LEDGER.context
  const proposed = state && state.latest && state.latest.status === 'proposed' ? state.latest : null
  const view =
    proposed || adopted || (local ? { version: local.version, body: local.body, markdown: local.markdown, status: 'local' } : null)
  const offered = view && view.body ? defaultApplied(view.body) : []
  const chosen = pick || (proposed ? offered : (adopted && adopted.applied) || offered)
  useEffect(() => setPick(null), [proposed && proposed.version])

  const learn = async () => {
    setBusy('learn')
    setErr(null)
    try {
      await contextCall('/learn', { by: who })
      await load()
    } catch (e) {
      setErr(e.message)
    }
    setBusy(null)
  }
  const adopt = async () => {
    setBusy('adopt')
    setErr(null)
    try {
      await contextCall('/adopt', { version: proposed.version, lessons: chosen, by: who })
      await load()
    } catch (e) {
      setErr(e.message)
    }
    setBusy(null)
  }
  const toggle = (id) => setPick((p) => ((p || chosen).includes(id) ? (p || chosen).filter((x) => x !== id) : [...(p || chosen), id]))

  const stageOf = (f) => (TESTSET.find((t) => t.id === f.id) || {}).stage || (f.booked ? 'New home, booked' : 'New home')
  const lessons = view && view.body ? [...view.body.lessons].sort((a, b) => AREA_ORDER.indexOf(a.area) - AREA_ORDER.indexOf(b.area)) : []

  return (
    <div className="lead">
      <div className="ov__head">
        <h1>Learning</h1>
        <span className="muted num">
          {LEDGER.online
            ? `Ledger connected · ${homes.length} test homes`
            : LEDGER.mode === 'snapshot'
              ? `Ledger not running · the test set as bundled on ${fmtD(LEDGER.snapshotAt)}`
              : 'Ledger not running'}
        </span>
      </div>

      <section className="card pad">
        <div className="ov__h">
          <h3>
            {adopted ? `Context v${adopted.version} in use` : 'No context adopted yet'}
            {proposed ? ` · v${proposed.version} waiting for a decision` : ''}
          </h3>
          <span className="muted small">
            {adopted
              ? `adopted ${fmtD(adopted.decidedAt)} by ${adopted.decidedBy || 'a person'} · ${(adopted.applied || []).length} rule changes applied`
              : 'the rules run on their defaults until a version is adopted'}
          </span>
        </div>
        <div className="small" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          {LEDGER.online ? (
            <>
              <button type="button" className="btn btn--sm" disabled={!!busy} onClick={learn}>
                {busy === 'learn' ? 'Learning…' : 'Learn from the ledger'}
              </button>
              {proposed &&
                (canAdopt ? (
                  <button type="button" className="btn btn--sm" disabled={!!busy} onClick={adopt}>
                    {busy === 'adopt' ? 'Adopting…' : `Adopt v${proposed.version} with ${chosen.length} rule changes`}
                  </button>
                ) : (
                  <span className="muted">Leadership adopts a version.</span>
                ))}
              {err && <span className="t-breach">{err}</span>}
            </>
          ) : (
            <span className="muted">
              Start the ledger (npm start in the server folder) to learn a new version and adopt it. Below is what the bundled test set
              teaches today.
            </span>
          )}
        </div>
        <div className="cust-grid" style={{ marginTop: 12 }}>
          <div>
            <div className="eyebrow">Production slot</div>
            <b className="num">{GUIDANCE.slotLeadDays} days</b>
            <div className="small muted">from files clearing{GUIDANCE.version ? `, by context v${GUIDANCE.version}` : ', the default'}</div>
          </div>
          <div>
            <div className="eyebrow">Vendors passed over</div>
            <b>{(GUIDANCE.avoidVendors || []).join(', ') || 'none'}</b>
            <div className="small muted">when another in the city has room; HDS still decides</div>
          </div>
          <div>
            <div className="eyebrow">Dispatch check</div>
            <b>{GUIDANCE.dispatchCheck ? 'every panel against the cut list' : 'as today'}</b>
            <div className="small muted">from the delivery that came short</div>
          </div>
          <div>
            <div className="eyebrow">Under price review</div>
            <b>{(GUIDANCE.priceReview || []).length || 'none'}</b>
            <div className="small muted">{(GUIDANCE.priceReview || []).map((x) => x.label).join(', ') || 'no module flagged'}</div>
          </div>
        </div>
      </section>

      <section className="card pad">
        <div className="ov__h">
          <h3>The test set</h3>
          <span className="muted small">customer IDs only · every home opens on its cut list and margin</span>
        </div>
        <div className="tablewrap">
          <table className="dist">
            <thead>
              <tr>
                <th>Home</th>
                <th>Where it stands</th>
                <th className="r">Quotes</th>
                <th className="r">Sheets</th>
                <th className="r">Yield</th>
                <th className="r">Margin</th>
                <th className="r">Headroom</th>
                <th>First slip</th>
                <th className="r">Items from site</th>
                <th className="r">Ratings</th>
              </tr>
            </thead>
            <tbody>
              {facts.map((f) => (
                <tr key={f.id}>
                  <td>
                    <a href={`${orderUrl(f.id)}?tab=cutlist`} style={{ whiteSpace: 'nowrap' }}>
                      <b className="num">{f.id}</b>
                    </a>
                    <div className="muted small">{f.config}</div>
                  </td>
                  <td className="small">{stageOf(f)}</td>
                  <td className="r num">{f.sales.versions || '·'}</td>
                  <td className="r num">{f.cut ? f.cut.sheets : '·'}</td>
                  <td className="r num">{f.cut ? `${f.cut.yieldPct}%` : '·'}</td>
                  <td className="r num">{f.cut ? `${f.cut.projectPct}%` : '·'}</td>
                  <td className={`r num ${f.cut && f.cut.headroom < 0 ? 't-breach' : ''}`}>{f.cut ? inr(f.cut.headroom) : '·'}</td>
                  <td className="small">
                    {f.plan.firstLate ? `${f.plan.firstLate.task.replace(/_/g, ' ')}, ${f.plan.firstLate.days} d` : '·'}
                  </td>
                  <td className="r num">{f.site.items.length || '·'}</td>
                  <td className="r num">{f.ratings.length ? avg(f.ratings.map((r) => r.stars)) : '·'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {view && (
        <section className="card pad">
          <div className="ov__h">
            <h3>
              {view.status === 'local' ? 'What the test set teaches' : `Lessons in v${view.version}`}
              {proposed ? ', waiting for a decision' : ''}
            </h3>
            <span className="muted small">
              {view.body.basis.homes.length} homes · {lessons.length} lessons · rates assumed until finance sets them
            </span>
          </div>
          <div style={{ display: 'grid', gap: 10 }}>
            {lessons.map((l) => (
              <div key={l.id} className="doc" style={{ display: 'block', padding: '10px 0', borderTop: '1px solid var(--border)' }}>
                <div className="chips" style={{ marginBottom: 6 }}>
                  <span className="chip chip--tag">{l.area}</span>
                  <span className={`chip ${confCls[l.confidence] || ''}`}>{l.confidence} confidence</span>
                  {l.change && l.change !== 'same' && <span className="chip">{l.change}</span>}
                  <span className="muted small num">{l.id}</span>
                </div>
                <div>{l.finding}</div>
                <div className="small" style={{ marginTop: 4 }}>
                  <b>Do:</b> {l.action}
                </div>
                <div className="small muted" style={{ marginTop: 4 }}>
                  Shown by{' '}
                  {l.evidence.map((id, i) => (
                    <span key={id}>
                      {i ? ', ' : ''}
                      <a href={`${orderUrl(id)}?tab=trail`} className="num">
                        {id.slice(-4)}
                      </a>
                    </span>
                  ))}
                </div>
                {l.applies && (
                  <label className="small" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>
                    {proposed && canAdopt ? (
                      <input type="checkbox" checked={chosen.includes(l.id)} onChange={() => toggle(l.id)} />
                    ) : (
                      <span className={chosen.includes(l.id) ? 't-ok' : 'muted'}>{chosen.includes(l.id) ? '✓' : '○'}</span>
                    )}
                    <span>
                      Changes the rules:{' '}
                      {Object.entries(l.applies)
                        .filter(([k]) => !/Why$/.test(k))
                        .map(
                          ([k, v]) =>
                            `${k} ${
                              Array.isArray(v)
                                ? v.map((x) => (x && x.label) || x).join(', ')
                                : typeof v === 'object'
                                  ? Object.entries(v)
                                      .map(([a, b]) => `${a.replace(/_/g, ' ')} ${b}`)
                                      .join(', ')
                                  : v
                            }`
                        )
                        .join('; ')}
                      {l.confidence === 'low' ? ' · rests on one home, so not applied unless ticked' : ''}
                    </span>
                  </label>
                )}
              </div>
            ))}
          </div>
          {view.body.dropped && view.body.dropped.length > 0 && (
            <div className="small muted" style={{ marginTop: 8 }}>
              Dropped since the last version: {view.body.dropped.join(', ')}
            </div>
          )}
        </section>
      )}

      {state && state.history.length > 0 && (
        <section className="card pad">
          <div className="ov__h">
            <h3>Versions</h3>
            <span className="muted small">a version is never edited; the next one replaces it when adopted</span>
          </div>
          <table className="dist">
            <thead>
              <tr>
                <th>Version</th>
                <th>Learnt</th>
                <th className="r">Homes</th>
                <th className="r">Lessons</th>
                <th>Status</th>
                <th>Decided</th>
              </tr>
            </thead>
            <tbody>
              {[...state.history].reverse().map((h) => (
                <tr key={h.version}>
                  <td className="num">v{h.version}</td>
                  <td className="small">
                    {fmtD(h.at)}
                    {h.learntBy ? ` · ${h.learntBy}` : ''}
                  </td>
                  <td className="r num">{h.homes}</td>
                  <td className="r num">{h.lessons}</td>
                  <td className={h.status === 'adopted' ? 't-ok' : h.status === 'proposed' ? 't-risk' : 'muted'}>{h.status}</td>
                  <td className="small">
                    {h.decidedAt ? `${fmtD(h.decidedAt)} · ${h.decidedBy} · ${(h.applied || []).length} rule changes` : '·'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {view && (
        <section className="card pad">
          <button type="button" className="linkbtn" onClick={() => setShowFile((x) => !x)}>
            {showFile ? 'Hide the context file' : `Show the context file, v${view.version}`}
          </button>
          {showFile && (
            <pre className="small" style={{ whiteSpace: 'pre-wrap', marginTop: 8, maxHeight: 520, overflow: 'auto' }}>
              {view.markdown}
            </pre>
          )}
          <div className="small muted" style={{ marginTop: 6 }}>
            The adopted file is also written to server/context/ROSTER-CONTEXT.md, and Intelligence reads it before it answers.
          </div>
        </section>
      )}
    </div>
  )
}

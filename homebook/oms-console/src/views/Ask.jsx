import { useState, useEffect, useRef, useMemo } from 'react'
import { go } from '../lib/router.js'
import { initDb, applyScope, scopedStates, logQuery, queryHistory } from '../lib/api.js'
import { answer, presetsFor } from '../intel/planner.js'
import { insightsFor } from '../intel/queries.js'
import { askModel, proxyHealth, rehydrate } from '../intel/model.js'
import { fmtD } from '../model/rules.js'

// Intelligence. A conversation over the book: the brief opens it, questions
// follow, every answer cites the ledger. Answers come from the registry
// queries; when the local proxy is up, Claude chooses and narrates them.
export function Ask({ scope, todayDate, narrow, query }) {
  const [q, setQ] = useState('')
  const [msgs, setMsgs] = useState([])
  const [thread, setThread] = useState([])
  const [busy, setBusy] = useState(false)
  const [trace, setTrace] = useState([])
  const [health, setHealth] = useState(null)
  const [hist, setHist] = useState([])
  const endRef = useRef(null)
  const db = initDb()
  const summaries = applyScope(db.summaries, scope).filter((r) => r.status !== 'cancelled')
  const ctx = () => ({ persona: scope.personaId, role: scope.role, scope, summaries, states: scopedStates(scope), today: todayDate })
  useEffect(() => {
    proxyHealth().then((h) => setHealth(h || { ok: false }))
  }, [])
  useEffect(() => {
    setHist(queryHistory(scope.persona))
    setThread([])
    setMsgs([])
    if (query.q && health) run(query.q)
  }, [scope.persona, query.q, health && health.ok])
  useEffect(() => {
    endRef.current && endRef.current.scrollIntoView({ block: 'end' })
  }, [msgs.length, busy])
  const modelOn = !!(health && health.ok)

  const run = async (text) => {
    const t = (text || q).trim()
    if (!t || busy) return
    setQ('')
    setMsgs((m) => [...m, { role: 'user', text: t }])
    const c = ctx()
    if (modelOn) {
      setBusy(true)
      setTrace([])
      try {
        const r = await askModel(t, c, thread, setTrace)
        setThread(r.thread)
        setMsgs((m) => [...m, { role: 'ai', text: rehydrate(r.text, summaries), cites: r.cites }])
        logQuery({
          persona: scope.persona,
          personaId: scope.personaId,
          q: t,
          shape: r.trace.map((s) => s.tool.replace('run_', '')).join(' + ') || 'answer',
          orders: [],
          cites: r.cites.length,
        })
      } catch (e) {
        const r = answer(t, c)
        setMsgs((m) => [...m, { role: 'ai', planned: r }])
      }
      setBusy(false)
    } else {
      const r = answer(t, c)
      setMsgs((m) => [...m, { role: 'ai', planned: r }])
      logQuery({ persona: scope.persona, personaId: scope.personaId, q: t, shape: r.shape, orders: r.orderIds, cites: r.cites.length })
    }
    setHist(queryHistory(scope.persona))
  }
  const reset = () => {
    setThread([])
    setMsgs([])
  }
  // Preset questions for the role, then the questions this person asks most.
  const presets = useMemo(() => presetsFor(scope.personaId, ctx()), [scope.persona])
  const frequent = Object.entries(
    hist.reduce((m, h) => {
      m[h.q] = (m[h.q] || 0) + 1
      return m
    }, {})
  )
    .sort((a, b) => b[1] - a[1])
    .map(([q2]) => q2)
    .filter((q2) => !presets.includes(q2))
    .slice(0, 3)
  // After an answer, the questions that follow from it come first; the role's presets fill the row.
  const last = msgs.length ? msgs[msgs.length - 1] : null
  const follow = last && last.role === 'ai' && last.planned && last.planned.suggestions ? last.planned.suggestions.slice(0, 5) : []
  const sugg = follow.length ? [...follow, ...presets.filter((p) => !follow.includes(p)).slice(0, 3)] : [...presets, ...frequent]
  const insights = useMemo(() => {
    try {
      return scope.persona === 'leadership' || scope.persona === 'city_head' ? insightsFor(scopedStates(scope)) : []
    } catch (e) {
      return []
    }
  }, [scope.persona, scope.states])
  return (
    <div className="intel">
      <aside className="intel__rail">
        <div>
          <button className="btn intel__new" onClick={reset}>
            New conversation
          </button>
          <h3>Earlier</h3>
        </div>
        <ul>
          {hist.length === 0 ? (
            <li className="muted small" style={{ padding: '4px 10px' }}>
              Your questions appear here.
            </li>
          ) : (
            hist.slice(0, 30).map((h, i) => (
              <li key={i}>
                <button onClick={() => run(h.q)} disabled={busy}>
                  {h.q}
                  <small>
                    {h.cites} event{h.cites === 1 ? '' : 's'} cited ·{' '}
                    {new Date(h.at).toLocaleDateString([], { day: '2-digit', month: 'short' })}
                  </small>
                </button>
              </li>
            ))
          )}
        </ul>
      </aside>
      <section className="intel__main">
        <header className="intel__head">
          <span className="spark">✦</span>
          <div>
            <b>Intelligence</b>
            <br />
            <span>
              {summaries.length} home{summaries.length === 1 ? '' : 's'} in your scope · answers cite the ledger · identities never leave
              the building
            </span>
          </div>
        </header>
        <div className="intel__thread">
          {msgs.length === 0 && !busy && (
            <div className="intel__empty">
              <span className="spark spark--lg">✦</span>
              <div>Ask about a home, a city, a person, or the book. Or pick a question below.</div>
            </div>
          )}
          {msgs.length === 0 && !busy && insights.length > 0 && (
            <div className="intel__insights">
              <div className="intel__insights-h">What the book is saying today</div>
              {insights.map((x, i) => (
                <div key={i} className="intel__insight">
                  <span className="spark">✦</span>
                  <div>
                    <div>{x.text}</div>
                    <div className="intel__insight-acts">
                      <button onClick={() => run(x.ask)} disabled={busy}>
                        Ask why
                      </button>
                      <a href={x.href}>See the homes</a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {msgs.map((m, i) =>
            m.role === 'user' ? (
              <div key={i} className="bubble bubble--user">
                {m.text}
              </div>
            ) : (
              <div key={i} className="bubble bubble--ai">
                {m.text && (
                  <>
                    {m.text
                      .split(/\n+/)
                      .filter(Boolean)
                      .map((p, j) => (
                        <p key={j} style={{ margin: 0 }}>
                          {p}
                        </p>
                      ))}
                    {m.cites && m.cites.length > 0 && (
                      <div className="ans__cites">
                        <span className="eyebrow">Cited</span>
                        {m.cites.slice(0, 12).map((c) => (
                          <a key={c} className="cite" href={`#/orders/${encodeURIComponent(c.replace(/-\d{4}$/, ''))}`}>
                            {c}
                          </a>
                        ))}
                      </div>
                    )}
                  </>
                )}
                {m.planned && <Planned r={m.planned} summaries={summaries} />}
              </div>
            )
          )}
          {busy && (
            <div className="bubble bubble--ai">
              <div className="small muted">
                Thinking
                {trace.length
                  ? `: ${trace.map((s) => s.tool.replace('run_', '') + (s.input.name ? ' ' + s.input.name : '')).join(', ')}`
                  : ''}
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>
        <div className="intel__compose">
          <div className="intel__sugg">
            {sugg.map((s2) => (
              <button key={s2} onClick={() => run(s2)} disabled={busy}>
                {s2}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              run()
            }}>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Ask about a home, a city, a person, or the book"
              aria-label="Ask"
              disabled={busy}
              autoFocus
            />
            <button className="send" type="submit" disabled={busy || !q.trim()} aria-label="Send">
              ↑
            </button>
          </form>
          <div className="intel__note">
            Every answer is a named query over the ledger with the events it relied on. Names are restored on screen; the reasoning never
            sees them.
          </div>
        </div>
      </section>
    </div>
  )
}

function Planned({ r, summaries }) {
  const name = (id) => {
    const s = summaries.find((x) => x.id === id)
    return s ? s.customer : id
  }
  return (
    <div className="ans">
      {r.blocks.map((b, i) => (
        <Block key={i} b={b} />
      ))}
      {r.links.length > 0 && (
        <div className="ans__links">
          {r.links.slice(0, 5).map((l, i) => (
            <a key={i} className="btn btn--sm btn--quiet" href={l.href}>
              {l.label}
            </a>
          ))}
        </div>
      )}
      {r.cites.length > 0 && (
        <div className="ans__cites">
          <span className="eyebrow">Cited</span>
          {r.cites.slice(0, 12).map((c) => (
            <a
              key={c}
              className="cite"
              href={`#/orders/${encodeURIComponent(c.replace(/-\d{4}$/, ''))}`}
              title="Open the home this event belongs to">
              {c}
            </a>
          ))}
          {r.cites.length > 12 && <span className="muted small">and {r.cites.length - 12} more</span>}
        </div>
      )}
      {r.orderIds.length > 0 && r.shape !== 'home:ambiguous' && <div className="small muted">About {r.orderIds.map(name).join(', ')}</div>}
    </div>
  )
}

function Block({ b }) {
  if (b.kind === 'verdict') return <div className="ans__verdict">{b.text}</div>
  if (b.kind === 'definition')
    return (
      <p className="ans__def">
        <span className="eyebrow">{b.label}</span> {b.text}
      </p>
    )
  if (b.kind === 'list')
    return (
      <ul className="sent__items">
        {b.items.map((it, i) => (
          <li key={i} className={it.tier ? `is-${it.tier}` : ''}>
            {it.tier && <span className={`tier tier--${it.tier}`}>{it.tier}</span>}
            <a href={it.href}>{it.text}</a>
          </li>
        ))}
      </ul>
    )
  if (b.kind === 'note') return <p className="ans__note">{b.text}</p>
  if (b.kind === 'metric')
    return (
      <div className="ans__metric card pad">
        <span className="eyebrow">
          {b.label}
          {b.unit ? ` · ${b.unit}` : ''}
        </span>
        {b.value != null && (
          <b className="num" style={{ fontSize: 28 }}>
            {b.value}
          </b>
        )}
        <p className="muted small">{b.definition}</p>
      </div>
    )
  if (b.kind === 'kv')
    return (
      <div className="ans__kv card">
        {b.title && (
          <div className="pad-h">
            <span className="eyebrow">{b.title}</span>
          </div>
        )}
        <dl>
          {b.rows.map((row, i) => (
            <div key={i}>
              <dt>{row[0]}</dt>
              <dd>{row[1]}</dd>
            </div>
          ))}
        </dl>
      </div>
    )
  if (b.kind === 'table')
    return (
      <div className="card tablewrap">
        <table className="bt ans__table">
          <thead>
            <tr>
              {b.cols.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.rows.map((row, i) => (
              <tr key={i} className={row.href ? 'bt__row' : ''} onClick={() => row.href && go(row.href)}>
                {row.cells.map((c, j) => (
                  <td key={j} className={/^[+-]?\d/.test(c) ? 'num' : ''}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
            {b.rows.length === 0 && (
              <tr>
                <td colSpan={b.cols.length} className="muted">
                  Nothing.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    )
  if (b.kind === 'quotes')
    return (
      <div className="card pad">
        {b.items.map((x, i) => (
          <div key={i} className="msg">
            <span className="muted">
              {fmtD(new Date(x.at))} · {x.label} · <code>{x.eid}</code>
            </span>
            <div>“{x.text}”</div>
          </div>
        ))}
      </div>
    )
  return null
}

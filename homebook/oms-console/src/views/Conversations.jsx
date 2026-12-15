import { useState } from 'react'
import { conversationLog, conversationCounts } from '../model/conversations.js'
import { memoryOf, beforeYouTalk } from '../model/memory.js'
import { fileUrl } from '../components/HomeFiles.jsx'
import { LEDGER } from '../lib/api.js'
import { inr } from '../lib/format.js'
import { MOOD_BY_ID, ROLE_BY_ID } from '../model/vocab.js'

// A home's conversations, in the order they happened (PD, 16 Oct 2026), and the customer's memory built from them.
const cvIst = (d, opts) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', ...opts })
const cvDayLabel = (d) => cvIst(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const cvTime = (d) => cvIst(d, { hour: 'numeric', minute: '2-digit' })
const CV_KIND_TAG = { recorded: 'Recorded', thread: 'Chat', told: 'Told', call: 'Call', moment: 'On the record' }
const cvMood = (m) => (m && MOOD_BY_ID[m] ? MOOD_BY_ID[m].label : m ? m[0].toUpperCase() + m.slice(1) : null)

function ConvoTranscript({ file }) {
  const [text, setText] = useState(null)
  const [err, setErr] = useState(null)
  if (!file) return null
  if (!LEDGER.online) return <span className="small muted">ConvoTranscript filed: {file.name}</span>
  const load = async () => {
    try {
      const r = await fetch(fileUrl(file))
      setText(await r.text())
    } catch (e) {
      setErr('The transcript did not load.')
    }
  }
  return text ? (
    <pre className="convo__transcript">{text}</pre>
  ) : (
    <span className="small">
      <button type="button" className="linkbtn" onClick={load}>
        Read the whole transcript
      </button>{' '}
      <a className="small muted" href={fileUrl(file)} target="_blank" rel="noreferrer">
        open
      </a>
      {err && <span className="muted"> · {err}</span>}
    </span>
  )
}

function ConvoCard({ c }) {
  const [open, setOpen] = useState(false)
  return (
    <span>
      {c.kind === 'pay' && <span className="tag">Pay: {c.milestoneId}</span>}
      {c.kind === 'step' && <span className="tag">Step: {String(c.id || '').replace(/_/g, ' ')}</span>}
      {c.kind === 'team' && <span className="tag">Your team</span>}
      {!['pay', 'step', 'team'].includes(c.kind) && (
        <span className="tag" onClick={() => setOpen(!open)}>
          {c.kind}
        </span>
      )}
    </span>
  )
}

export function Conversations({ s, canSee }) {
  const items = conversationLog(s)
  const n = conversationCounts(items)
  const [only, setOnly] = useState('all')
  const shown = items.filter((i) => only === 'all' || i.kind === only)
  let lastDay = null
  return (
    <div className="tabpanel">
      <section className="card pad">
        <div className="eyebrow" style={{ marginBottom: 6 }}>
          Every conversation, in order
        </div>
        <div className="small muted" style={{ marginBottom: 10 }}>
          {n.recorded} recorded ({Math.floor(n.minutes / 60)}h {n.minutes % 60}m) · {n.messages} chat messages in {n.threads} threads · told at {n.told} milestones ·{' '}
          {(s.episodes || []).length} remembered as episodes
        </div>
        <div className="btnrow" style={{ marginBottom: 10 }}>
          {['all', 'recorded', 'thread', 'told', 'moment'].map((k) => (
            <button key={k} type="button" className={`btn btn--xs ${only === k ? 'btn--on' : ''}`} onClick={() => setOnly(k)}>
              {k === 'all' ? 'All' : k === 'thread' ? 'Chats' : CV_KIND_TAG[k]}
            </button>
          ))}
        </div>
        {shown.length === 0 && <span className="none">Nothing yet.</span>}
        <div className="convo">
          {shown.map((it, i) => {
            const d = cvDayLabel(it.at)
            const head = d !== lastDay ? <div className="convo__day">{d}</div> : null
            lastDay = d
            return (
              <div key={i}>
                {head}
                <div className={`convo__item convo__item--${it.kind}`}>
                  <div className="convo__meta">
                    <span className="muted num">{cvTime(it.at)}</span>
                    <span className={`tag ${it.kind === 'recorded' ? 'tag--ex' : ''}`} style={{ marginLeft: 8 }}>
                      {CV_KIND_TAG[it.kind]}
                    </span>
                    <b style={{ marginLeft: 8 }}>{it.title}</b>
                    {it.channel && <span className="muted small"> · {it.channel}</span>}
                    {it.minutes ? <span className="muted small"> · {it.minutes} min</span> : null}
                    {it.with && it.with.length ? <span className="muted small"> · {it.with.join(', ')}</span> : null}
                    {it.mood && <span className="muted small"> · {cvMood(it.mood)}</span>}
                    {it.episode && <span className="tag" style={{ marginLeft: 8 }}>Remembered</span>}
                  </div>
                  {!canSee && it.kind !== 'moment' ? (
                    <div className="muted small">hidden for this role</div>
                  ) : it.kind === 'thread' ? (
                    <ul className="convo__thread">
                      {it.messages.map((m, j) => (
                        <li key={j} className={`convo__msg convo__msg--${m.from}`}>
                          <span className="muted num small">{cvTime(m.at)}</span> <b className="small">{m.who}</b>
                          <div>{m.text}</div>
                          {m.attachments && (
                            <div className="small muted">
                              {m.attachments.map((a, k) => (
                                <span key={k} style={{ marginRight: 10 }}>
                                  [{a.kind}] {a.caption}
                                </span>
                              ))}
                            </div>
                          )}
                          {m.cards && (
                            <div>
                              {m.cards.map((c, k) => (
                                <ConvoCard key={k} c={c} />
                              ))}
                            </div>
                          )}
                          {m.handoff && <div className="small muted">Passed to {m.handoff.name || (ROLE_BY_ID[m.handoff.role] || {}).label || m.handoff.role}</div>}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <>
                      {it.text && <div className={it.kind === 'recorded' ? 'convo__excerpt' : ''}>{it.text}</div>}
                      {it.amount ? <div className="small num">{inr(it.amount)}</div> : null}
                      {it.by && <div className="small muted">By {it.by}</div>}
                      {it.kind === 'recorded' && <ConvoTranscript file={it.file} />}
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}

export function Memory({ s, canSee }) {
  const m = memoryOf(s)
  if (!m.episodes.length)
    return (
      <div className="tabpanel">
        <section className="card pad">
          <span className="none">No episodes remembered yet: they come from recorded conversations and chats.</span>
        </section>
      </div>
    )
  if (!canSee)
    return (
      <div className="tabpanel">
        <section className="card pad muted">Hidden for this role.</section>
      </div>
    )
  return (
    <div className="tabpanel">
      <section className="card pad">
        <div className="eyebrow" style={{ marginBottom: 6 }}>
          Before you talk to them
        </div>
        <ul className="sent__items sent__items--plain">
          {beforeYouTalk(m).map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
        <div className="cust-grid" style={{ marginTop: 12 }}>
          <div>
            <div className="eyebrow">Episodes</div>
            <b className="num" style={{ fontSize: 26 }}>{m.episodes.length}</b>
            <div className="small muted">one per conversation remembered</div>
          </div>
          <div>
            <div className="eyebrow">Promises kept</div>
            <b className="num" style={{ fontSize: 26 }}>
              {m.kept} of {m.promises.length}
            </b>
            <div className="small muted">
              {m.broken.length} not kept · {m.open.length} still open
            </div>
          </div>
          <div>
            <div className="eyebrow">Mood now</div>
            <b style={{ fontSize: 20 }}>{m.last && m.last.mood ? cvMood(m.last.mood) : '·'}</b>
            <div className="small muted">{m.moods.map((x) => cvMood(x.mood) || '').join(' → ')}</div>
          </div>
        </div>
      </section>
      <section className="card pad">
        <div className="eyebrow" style={{ marginBottom: 6 }}>
          What they want, and what worries them
        </div>
        <div className="cust-grid">
          <div>
            <div className="small muted">Wants (latest first)</div>
            <ul className="sent__items sent__items--plain">
              {m.wants.slice(0, 10).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
          <div>
            <div className="small muted">Worries</div>
            <ul className="sent__items sent__items--plain">
              {m.worries.slice(0, 10).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
          <div>
            <div className="small muted">What lasts</div>
            <ul className="sent__items sent__items--plain">
              {m.facts.slice(0, 12).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <section className="card pad">
        <div className="eyebrow" style={{ marginBottom: 6 }}>
          Episodes
        </div>
        <div className="convo">
          {m.episodes.map((ep, i) => (
            <div key={i} className="convo__item convo__item--recorded">
              <div className="convo__meta">
                <span className="muted num">{cvDayLabel(ep.when || ep.at)}</span>
                <span className="tag" style={{ marginLeft: 8 }}>
                  {ep.channel}
                </span>
                <b style={{ marginLeft: 8 }}>{ep.title}</b>
                {ep.with && ep.with.length ? <span className="muted small"> · {ep.with.join(', ')}</span> : null}
                {ep.mood && <span className="muted small"> · {cvMood(ep.mood)}</span>}
              </div>
              <div>{ep.summary}</div>
              {ep.customerSaid && ep.customerSaid.length > 0 && (
                <div className="small" style={{ marginTop: 4 }}>
                  {ep.customerSaid.slice(0, 3).map((q, j) => (
                    <div key={j} className="muted">
                      “{q}”
                    </div>
                  ))}
                </div>
              )}
              {ep.decided && ep.decided.length > 0 && <div className="small">Decided: {ep.decided.join('; ')}</div>}
              {ep.promises && ep.promises.length > 0 && (
                <ul className="sent__items sent__items--plain small">
                  {ep.promises.map((p, j) => (
                    <li key={j}>
                      <span className={`tag ${p.kept === true ? 'chip--done' : p.kept === false ? 'chip--risk' : ''}`}>
                        {p.kept === true ? 'Kept' : p.kept === false ? 'Not kept' : 'Open'}
                      </span>{' '}
                      {p.name || p.byRole}: {p.what}
                      {p.by ? ` (by ${p.by})` : ''}
                      {p.keptNote ? <span className="muted"> · {p.keptNote}</span> : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>
      {m.people.length > 0 && (
        <section className="card pad">
          <div className="eyebrow" style={{ marginBottom: 6 }}>
            What they said about the team
          </div>
          <ul className="sent__items sent__items--plain">
            {m.people.map((p, i) => (
              <li key={i}>
                <b>{p.name || p.role}</b>
                <span className="muted small"> · {(ROLE_BY_ID[p.role] || {}).label || p.role}</span>
                {p.said.slice(-3).map((x, j) => (
                  <div key={j} className={`small ${x.tone === 'complaint' ? 'risk' : 'muted'}`}>
                    {x.tone === 'praise' ? '+ ' : x.tone === 'complaint' ? '− ' : ''}
                    {x.said}
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

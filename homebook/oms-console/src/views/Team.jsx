import { useMemo, useState } from 'react'
import { scopedStates } from '../lib/api.js'
import { peopleCards, CARD_ROLES } from '../model/people.js'
import { ROLE_BY_ID, MOODS } from '../model/vocab.js'
import { orderUrl } from '../lib/router.js'

// The team's performance cards (PD, 16 Oct 2026): the sales champ and ISA, the designer, the design manager and the
// project manager, from what the ledger holds of their conversations, replies, promises, stages and customers' words.
const teamMood = (score) => (score == null ? '·' : (MOODS.find((m) => m.score === Math.round(score)) || {}).label || String(score))
const teamMins = (m) => (m == null ? '·' : m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 6) / 10} h` : `${Math.round(m / 144) / 10} days`)
// a stage value in words: days against a plan read early, on the day or late; one of a count is singular
const teamStage = (v) => {
  if (v.unit === 'days late') return v.value < 0 ? `${-v.value} day${v.value === -1 ? '' : 's'} early` : v.value === 0 ? 'on the day' : `${v.value} day${v.value === 1 ? '' : 's'} late`
  const unit = v.value === 1 && v.unit && v.unit.endsWith('s') && v.unit !== 'days' ? v.unit.slice(0, -1) : v.value === 1 && v.unit === 'days' ? 'day' : v.unit
  return `${v.value}${unit ? ` ${unit}` : ''}`
}

function TeamPersonCard({ c }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="card pad">
      <div className="eyebrow">{c.roleLabel}</div>
      <b style={{ fontSize: 18 }}>{c.name}</b>
      <div className="small muted">
        {c.homes.length} home{c.homes.length === 1 ? '' : 's'}:{' '}
        {c.homes.map((h, i) => (
          <span key={h}>
            <a href={orderUrl(h)}>{h}</a>
            {i < c.homes.length - 1 ? ', ' : ''}
          </span>
        ))}
      </div>
      <div className="cust-grid" style={{ marginTop: 10 }}>
        <div>
          <div className="eyebrow">Conversations</div>
          <b className="num" style={{ fontSize: 22 }}>{c.conversations}</b>
          <div className="small muted">
            {Math.floor(c.minutes / 60)}h {c.minutes % 60}m recorded · {c.messages} messages
          </div>
        </div>
        <div>
          <div className="eyebrow">Replies</div>
          <b className="num" style={{ fontSize: 22 }}>{teamMins(c.replyMedianMin)}</b>
          <div className="small muted">median, to the customer ({c.replies.length})</div>
        </div>
        <div>
          <div className="eyebrow">Promises kept</div>
          <b className="num" style={{ fontSize: 22 }}>{c.promises.made ? `${c.promises.kept} of ${c.promises.made}` : '·'}</b>
          <div className="small muted">
            {c.promises.broken} not kept · {c.promises.open} open
          </div>
        </div>
        <div>
          <div className="eyebrow">Customer mood</div>
          <b style={{ fontSize: 18 }}>{teamMood(c.mood)}</b>
          <div className="small muted">
            in their conversations · {c.praise} praise, {c.complaints} complaint{c.complaints === 1 ? '' : 's'}
          </div>
        </div>
      </div>
      {Object.keys(c.stages).length > 0 && (
        <ul className="sent__items sent__items--plain small" style={{ marginTop: 10 }}>
          {Object.entries(c.stages).map(([k, v]) => (
            <li key={k}>
              <span className="muted">{k}</span>{' '}
              <b className="num">{teamStage(v)}</b>
              {v.homes > 1 ? <span className="muted"> (average of {v.homes})</span> : null}
            </li>
          ))}
        </ul>
      )}
      {c.said.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div className="eyebrow">What customers said</div>
          {c.said.slice(-3).map((x, i) => (
            <div key={i} className={`small ${x.tone === 'complaint' ? 'risk' : ''}`}>
              {x.tone === 'praise' ? '+ ' : x.tone === 'complaint' ? '− ' : ''}“{x.said}”
            </div>
          ))}
        </div>
      )}
      {c.promises.list.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <button type="button" className="linkbtn small" onClick={() => setOpen(!open)}>
            {open ? 'Hide' : 'Show'} their promises
          </button>
          {open && (
            <ul className="sent__items sent__items--plain small">
              {c.promises.list.map((p, i) => (
                <li key={i}>
                  <span className={`tag ${p.kept === true ? 'chip--done' : p.kept === false ? 'chip--risk' : ''}`}>
                    {p.kept === true ? 'Kept' : p.kept === false ? 'Not kept' : 'Open'}
                  </span>{' '}
                  {p.what}
                  {p.by ? ` (by ${p.by})` : ''} <span className="muted">· {p.home}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}

export function Team({ scope, query }) {
  const states = scopedStates(scope)
  const cards = useMemo(() => peopleCards(states), [states])
  const [role, setRole] = useState((query && query.role) || 'all')
  const shown = cards
    .filter((c) => role === 'all' || c.role === role)
    .sort((a, b) => CARD_ROLES.indexOf(a.role) - CARD_ROLES.indexOf(b.role) || b.conversations - a.conversations || a.name.localeCompare(b.name))
  return (
    <div className="page">
      <h1 className="h1">Team</h1>
      <p className="muted small">
        Performance cards for the people who talk to customers, from what the ledger holds: their conversations, how fast they replied, the promises
        the customers’ memory says they made and kept, the stages they own, and what customers said about them.
      </p>
      <div className="btnrow" style={{ marginBottom: 12 }}>
        {['all', ...CARD_ROLES].map((r) => (
          <button key={r} type="button" className={`btn btn--xs ${role === r ? 'btn--on' : ''}`} onClick={() => setRole(r)}>
            {r === 'all' ? 'Everyone' : (ROLE_BY_ID[r] || {}).label || r}
          </button>
        ))}
      </div>
      {shown.length === 0 ? <span className="none">No one in this view yet.</span> : shown.map((c) => <TeamPersonCard key={`${c.role}|${c.name}`} c={c} />)}
    </div>
  )
}

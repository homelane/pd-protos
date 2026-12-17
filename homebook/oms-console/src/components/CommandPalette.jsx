import { useState, useEffect, useRef } from 'react'
import { quickSearch } from '../lib/api.js'
import { go, orderUrl } from '../lib/router.js'
import { fmtDay } from '../lib/format.js'

// Cmd K. Type an order id, a customer, a property or a city. Enter opens.
export function CommandPalette({ open, onClose, scope }) {
  const [q, setQ] = useState('')
  const [rows, setRows] = useState([])
  const [sel, setSel] = useState(0)
  const input = useRef(null)

  useEffect(() => {
    if (open) {
      setQ('')
      setRows([])
      setSel(0)
      setTimeout(() => input.current && input.current.focus(), 0)
    }
  }, [open])
  useEffect(() => {
    let alive = true
    quickSearch(q, scope).then((r) => {
      if (alive) {
        setRows(r)
        setSel(0)
      }
    })
    return () => {
      alive = false
    }
  }, [q, scope])

  if (!open) return null
  const pickRow = (r) => {
    go(orderUrl(r.id))
    onClose()
  }
  const onKey = (e) => {
    if (e.key === 'Escape') onClose()
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSel((s) => Math.min(rows.length - 1, s + 1))
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSel((s) => Math.max(0, s - 1))
    }
    if (e.key === 'Enter' && rows[sel]) pickRow(rows[sel])
  }
  return (
    <div className="pal__scrim" onMouseDown={onClose}>
      <div className="pal" role="dialog" aria-label="Search orders" onMouseDown={(e) => e.stopPropagation()}>
        <input
          ref={input}
          className="pal__input"
          placeholder="Order id, customer, property, city, PM"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKey}
        />
        <ul className="pal__list">
          {rows.map((r, i) => (
            <li key={r.id} className={i === sel ? 'is-sel' : ''} onMouseEnter={() => setSel(i)} onClick={() => pickRow(r)}>
              <span className={`dot dot--${r.health}`} />
              <span className="pal__id num">{r.id}</span>
              <span className="pal__name">{r.customer}</span>
              <span className="muted">
                {r.city} · {r.config}
              </span>
              <span className="pal__right num">
                {r.statusLabel} · {r.daysToBreach < 0 ? `${-r.daysToBreach}d late` : `${r.daysToBreach}d`} · {fmtDay(r.handoverPlanned)}
              </span>
            </li>
          ))}
          {q && rows.length === 0 && <li className="muted">No orders match “{q}”.</li>}
          {!q && <li className="muted">Start typing. Arrow keys to move, Enter to open, Esc to close.</li>}
        </ul>
      </div>
    </div>
  )
}

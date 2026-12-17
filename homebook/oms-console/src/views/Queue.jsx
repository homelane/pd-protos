import { useState, useEffect } from 'react'
import { actionsFor, getOrderSync } from '../lib/api.js'
import { EditDrawer } from '../components/EditDrawer.jsx'
import { OBLIGATION_ACTIONS, EDIT_BY_ID } from '../model/edits.js'
import { ROLE_BY_ID } from '../model/vocab.js'
import { fmtD } from '../model/rules.js'
import { orderUrl } from '../lib/router.js'
import { diffDays } from '../lib/dates.js'

// My work. The system's asks of this person, ranked by consequence. Each item
// carries the reason and the defined response; the home is one tap away.
export function Queue({ scope, todayDate, narrow }) {
  const [rows, setRows] = useState(null)
  const [edit, setEdit] = useState(null)
  const [toast, setToast] = useState(null)
  const load = () => actionsFor(scope, scope.role).then((r) => setRows(r))
  useEffect(() => {
    let alive = true
    actionsFor(scope, scope.role).then((r) => {
      if (alive) setRows(r)
    })
    return () => {
      alive = false
    }
  }, [scope.persona])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 7000)
    return () => clearTimeout(t)
  }, [toast])
  const doIt = (a) => {
    const m = OBLIGATION_ACTIONS[a.obligationId]
    if (!m) return
    const st = getOrderSync(a.orderId)
    setEdit({ orderId: a.orderId, actionId: m.action, prefill: m.prefill ? m.prefill(st) : {} })
  }
  const snooze = (a) => setEdit({ orderId: a.orderId, actionId: 'snooze_action', prefill: { obligationId: a.obligationId } })
  const onDone = (r) => {
    setEdit(null)
    setToast({ event: r.event, changed: r.changed })
    load()
  }
  const role = scope.role ? ROLE_BY_ID[scope.role] : null
  return (
    <div className="queue">
      <div className="queue__head">
        <h1>My work</h1>
        {rows && (
          <span className="muted num">
            {rows.length} action{rows.length === 1 ? '' : 's'} · {rows.filter((a) => a.tier === 'P1').length} P1 ·{' '}
            {role ? role.label : 'all roles'}
          </span>
        )}
      </div>
      {!rows ? (
        <div className="card pad skeleton">Loading</div>
      ) : rows.length === 0 ? (
        <div className="card pad">
          <b>Nothing asked of you today.</b> <span className="muted">Every obligation for your homes is met or not yet due.</span>
        </div>
      ) : (
        <ol className="acts">
          {rows.map((a, i) => (
            <li key={i} className={`act card act--${a.tier}`}>
              <div className="act__top">
                <span className={`tier tier--${a.tier}`}>{a.tier}</span>
                <a className="act__home" href={orderUrl(a.orderId)}>
                  <b>{a.summary.customer}</b>{' '}
                  <span className="muted num">
                    {a.orderId} · {a.summary.city} · {a.summary.statusLabel}
                  </span>
                </a>
                <span className={`act__due num ${diffDays(a.due, todayDate) < 0 ? 't-breach' : ''}`}>
                  {diffDays(a.due, todayDate) < 0 ? 'overdue · ' : diffDays(a.due, todayDate) === 0 ? 'due today · ' : 'due '}
                  {fmtD(a.due)}
                </span>
              </div>
              <div className="act__title">{a.title}</div>
              <div className="act__why">
                <span className="eyebrow">Why</span> {a.reason}
              </div>
              <div className="act__do">
                <span className="eyebrow">Do</span> {a.response}
              </div>
              <div className="act__btns">
                {OBLIGATION_ACTIONS[a.obligationId] ? (
                  <button className="btn btn--sm" onClick={() => doIt(a)}>
                    {EDIT_BY_ID[OBLIGATION_ACTIONS[a.obligationId].action].label}
                  </button>
                ) : (
                  <span className="small muted">Done in SpaceCraft; arrives as an event</span>
                )}
                <a className="btn btn--sm btn--quiet" href={orderUrl(a.orderId)}>
                  Open the home
                </a>
                <button className="btn btn--sm btn--quiet" onClick={() => snooze(a)}>
                  Snooze with reason
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
      <EditDrawer
        open={!!edit}
        actionId={edit ? edit.actionId : null}
        prefill={edit ? edit.prefill : null}
        state={edit ? getOrderSync(edit.orderId) : null}
        scope={scope}
        onClose={() => setEdit(null)}
        onDone={onDone}
      />
      {toast && (
        <div className="toast" role="status">
          <b>Recorded</b> <code>{toast.event.type}</code> as <span className="num">{toast.event.id}</span>.
          {toast.changed.length ? <> Then: {toast.changed.join(' · ')}.</> : ''}
          <button className="iconbtn" onClick={() => setToast(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
    </div>
  )
}

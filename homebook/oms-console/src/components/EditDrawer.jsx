import { useState, useEffect } from 'react'
import { appendEvent } from '../lib/api.js'
import { ROLE_BY_ID, SYSTEMS } from '../model/vocab.js'
import { allowedEdits, SYSTEM_OWNED } from '../model/edits.js'

// One form for every action. Renders the action's fields, shows the event it
// will append and as whom, appends it through the one door, reports what changed.
export function EditDrawer({ open, actionId, state, scope, prefill, onClose, onDone }) {
  const [vals, setVals] = useState({})
  const [err, setErr] = useState(null)
  const check = open && state ? allowedEdits(scope.personaId, state, prefill).find((x) => x.action.id === actionId) : null
  const a = check ? check.action : null
  const fields = a && state ? a.fields(state, scope.personaId, prefill) : []
  useEffect(() => {
    if (open && a) {
      const v = {}
      for (const f of fields)
        v[f.name] = prefill && prefill[f.name] != null ? prefill[f.name] : f.default != null ? f.default : f.type === 'multi' ? [] : ''
      setVals(v)
      setErr(null)
    }
  }, [open, actionId, state && state.id, JSON.stringify(prefill || {})])
  if (!open || !a) return null
  const actor = { persona: scope.personaId, role: scope.role || scope.personaId, name: scope.label }
  const submit = (e) => {
    e.preventDefault()
    for (const f of fields)
      if (f.required && (vals[f.name] == null || vals[f.name] === '' || (Array.isArray(vals[f.name]) && !vals[f.name].length))) {
        setErr(`${f.label} is required.`)
        return
      }
    const r = appendEvent(state.id, a.id, vals, actor)
    if (!r.ok) {
      setErr(r.reason)
      return
    }
    onDone(r)
  }
  const set = (n, v) => setVals((x) => ({ ...x, [n]: v }))
  return (
    <div className="pal__scrim" onMouseDown={onClose}>
      <form className="drawer" role="dialog" aria-label={a.label} onMouseDown={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="drawer__head">
          <div>
            <div className="eyebrow">Record</div>
            <h2>{a.label}</h2>
            <p className="muted small">{a.describe}</p>
          </div>
          <button type="button" className="iconbtn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {!check.ok ? (
          <div className="drawer__blocked">
            <b>Not open to you here.</b> {check.reason}.
          </div>
        ) : (
          <div className="drawer__fields">
            {fields.map((f) => (
              <label key={f.name} className={`fld fld--${f.type}`}>
                <span className="fld__l">
                  {f.label}
                  {f.required && <em> *</em>}
                </span>
                {f.type === 'textarea' ? (
                  <textarea rows={3} value={vals[f.name] || ''} onChange={(e) => set(f.name, e.target.value)} />
                ) : f.type === 'select' ? (
                  <select value={vals[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)}>
                    {(f.options.length && f.options[0].value !== '' && !f.required ? [{ value: '', label: '·' }] : [])
                      .concat(f.options)
                      .map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                  </select>
                ) : f.type === 'select-or-text' ? (
                  <>
                    <select
                      value={f.options.some((o) => o.value === vals[f.name]) ? vals[f.name] : vals[f.name] ? '__other' : ''}
                      onChange={(e) => set(f.name, e.target.value === '__other' ? ' ' : e.target.value)}>
                      <option value="">·</option>
                      {f.options.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                      <option value="__other">Other, type below</option>
                    </select>
                    {!f.options.some((o) => o.value === vals[f.name]) && vals[f.name] !== '' && (
                      <input
                        type="text"
                        value={String(vals[f.name]).trim()}
                        onChange={(e) => set(f.name, e.target.value)}
                        placeholder="Reason"
                      />
                    )}
                  </>
                ) : f.type === 'multi' ? (
                  <span className="fld__multi">
                    {f.options.map((o) => (
                      <label key={o.value} className={`pillcheck ${(vals[f.name] || []).includes(o.value) ? 'is-on' : ''}`}>
                        <input
                          type="checkbox"
                          checked={(vals[f.name] || []).includes(o.value)}
                          onChange={(e) =>
                            set(
                              f.name,
                              e.target.checked ? [...(vals[f.name] || []), o.value] : (vals[f.name] || []).filter((x) => x !== o.value)
                            )
                          }
                        />
                        {o.label}
                      </label>
                    ))}
                  </span>
                ) : (
                  <input
                    type={f.type === 'datetime' ? 'datetime-local' : f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : 'text'}
                    value={vals[f.name] ?? ''}
                    onChange={(e) => set(f.name, e.target.value)}
                  />
                )}
                {f.hint && <small className="muted">{f.hint}</small>}
              </label>
            ))}
          </div>
        )}
        <div className="drawer__foot">
          <div className="small muted">
            Appends <code>{a.eventType}</code> as <b>{ROLE_BY_ID[actor.role] ? ROLE_BY_ID[actor.role].label : actor.persona}</b>
            {actor.name && actor.name !== actor.persona ? ` · ${actor.name}` : ''} · today. Field group <code>{check.group}</code>, phase{' '}
            <code>{check.phase}</code>.
          </div>
          {err && <div className="drawer__err">{err}</div>}
          <div className="drawer__btns">
            <button type="button" className="btn btn--quiet" onClick={onClose}>
              Cancel
            </button>
            {check.ok && (
              <button type="submit" className="btn">
                Record
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  )
}

// The chooser: every action, open or not, with the reason. The rule made visible.
export function EditChooser({ open, state, scope, onPick, onClose }) {
  if (!open || !state) return null
  const rows = allowedEdits(scope.personaId, state)
  const ok = rows.filter((r) => r.ok),
    no = rows.filter((r) => !r.ok)
  return (
    <div className="pal__scrim" onMouseDown={onClose}>
      <div className="drawer drawer--wide" role="dialog" aria-label="Record something" onMouseDown={(e) => e.stopPropagation()}>
        <div className="drawer__head">
          <div>
            <div className="eyebrow">Record on {state.id}</div>
            <h2>What do you want to record?</h2>
            <p className="muted small">
              Open to <b>{scope.label}</b> as {scope.personaId.replace('_', ' ')} in the <b>{rows[0] ? rows[0].phase : ''}</b> phase. Every
              choice appends one event; the state is derived again from the ledger.
            </p>
          </div>
          <button type="button" className="iconbtn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="chooser">
          <div>
            <div className="eyebrow" style={{ marginBottom: 6 }}>
              Open to you now
            </div>
            {ok.length === 0 && <div className="muted small">Nothing. See the reasons on the right.</div>}
            {ok.map((r) => (
              <button key={r.action.id} type="button" className="choice" onClick={() => onPick(r.action.id)}>
                <b>{r.action.label}</b>
                <span className="small muted">{r.action.describe}</span>
                <code>
                  {r.action.eventType} · {r.group}
                </code>
              </button>
            ))}
          </div>
          <div>
            <div className="eyebrow" style={{ marginBottom: 6 }}>
              Not open, and why
            </div>
            {no.map((r) => (
              <div key={r.action.id} className="choice choice--off">
                <b>{r.action.label}</b>
                <span className="small">{r.reason}</span>
              </div>
            ))}
            <div className="eyebrow" style={{ margin: '12px 0 6px' }}>
              From systems, read only
            </div>
            {SYSTEM_OWNED.map((x, i) => (
              <div key={i} className="choice choice--sys">
                <b>{x.label}</b>
                <span className="small muted">Written by {SYSTEMS[x.system].label}. Changes arrive as events; nobody edits them here.</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

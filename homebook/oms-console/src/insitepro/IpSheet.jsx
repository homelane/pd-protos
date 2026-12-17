import { useState, useEffect } from 'react'
import { appendEvent } from '../lib/api.js'
import { allowedEdits } from '../model/edits.js'
import { isoDate } from '../lib/dates.js'
import { siteGeo, distanceM } from '../model/duties.js'
import { GEO_FENCE_M } from '../model/vocab.js'
import { savePhoto } from '../lib/photos.js'

// The field form, for a phone. Same actions, same door as Roster's form; shown as a bottom sheet
// with only the fields the job needs. The sheet is titled with the task. The buttons say what the
// task ends in: where the action has an outcome field (work passed or sent back, all received or
// items short, approved or snags remain) each outcome is a button and pressing it saves; otherwise
// one button carries the verb. Photos come from the camera: the phone's camera opens, every shot
// lands on the home. A field the job already answered is shown, not asked. A field with a
// condition appears only when the answers so far match it. Short option lists are chips; long
// ones stay a native picker. Dates default to today. Everything optional folds under "More".
// A duty that needs the person at the site carries a location field: the sheet finds the phone's
// position, measures it against the site, and will not save from anywhere else.
const CHIP_MAX = 8
const asDefault = (f, prefill, today) => {
  if (prefill && prefill[f.name] != null) return prefill[f.name]
  if (f.default != null) return f.default
  if (f.type === 'date') return isoDate(today)
  if (f.type === 'datetime') return `${isoDate(today)}T10:00`
  if (f.type === 'multi') return []
  return ''
}
const shown = (f, vals) => !f.showWhen || Object.entries(f.showWhen).every(([k, v]) => vals[k] === v)
const empty = (v) => v == null || v === '' || v === 0 || (Array.isArray(v) && !v.length)

export function IpSheet({
  open,
  actionId,
  state,
  scope,
  prefill,
  onClose,
  onDone,
  today,
  T,
  labels = {},
  title = null,
  verb = null,
  geoMode = 'simulate',
}) {
  const [vals, setVals] = useState({})
  const [more, setMore] = useState(false)
  const [err, setErr] = useState(null)
  const [geo, setGeo] = useState(null)
  const [shots, setShots] = useState([])
  const [saving, setSaving] = useState(0)
  const check = open && state ? allowedEdits(scope.personaId, state, prefill).find((x) => x.action.id === actionId) : null
  const a = check ? check.action : null
  const all = a && state ? a.fields(state, scope.personaId, prefill) : []
  // readiness: ask only for the threshold items still missing; the rest is detail
  const missing = actionId === 'update_readiness' ? new Set(state.readiness.missing) : null
  const fields = all
    .map((f) => (labels[f.name] ? { ...f, label: labels[f.name] } : f))
    .map((f) =>
      missing && f.options && f.options.some((o) => o.value === 'completed')
        ? {
            ...f,
            options: [
              { value: 'completed', label: T.done },
              { value: 'pending', label: T.notYet },
            ],
            required: missing.has(f.name),
          }
        : f
    )
  const geoField = fields.find((f) => f.type === 'geo')
  const visible = fields.filter((f) => f.type !== 'geo' && shown(f, vals))
  const ctaField = visible.find((f) => f.cta)
  const locked = visible.filter((f) => prefill && prefill[f.name] != null && f.type === 'select')
  const primary = visible.filter(
    (f) => !locked.includes(f) && !f.cta && (f.required || (missing ? missing.has(f.name) : false) || (prefill && prefill[f.name] != null))
  )
  const rest = visible.filter((f) => !locked.includes(f) && !f.cta && !primary.includes(f))
  useEffect(() => {
    if (!open || !a) return
    const v = {}
    for (const f of fields) v[f.name] = asDefault(f, prefill, today)
    if (missing)
      for (const f of fields) if (state.readiness.fields[f.name] && !missing.has(f.name)) v[f.name] = state.readiness.fields[f.name]
    setVals(v)
    setErr(null)
    setMore(false)
    setGeo(null)
    setShots([])
    if (fields.some((f) => f.type === 'geo')) {
      const site = siteGeo(state)
      if (geoMode === 'simulate')
        setGeo({ lat: site.lat, lng: site.lng, acc: 15, distM: 20 + Math.floor(Math.random() * 60), ok: true, simulated: true })
      else if (navigator.geolocation)
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const here = { lat: pos.coords.latitude, lng: pos.coords.longitude }
            const distM = distanceM(here, site)
            setGeo({ ...here, acc: Math.round(pos.coords.accuracy), distM, ok: distM <= GEO_FENCE_M })
          },
          () => setGeo({ error: true }),
          { enableHighAccuracy: true, timeout: 12000 }
        )
      else setGeo({ error: true })
    }
  }, [open, actionId, state && state.id, JSON.stringify(prefill || {}), geoMode])
  if (!open || !a) return null
  const set = (n, v) => setVals((x) => ({ ...x, [n]: v }))
  // the camera: every shot is compressed and stored on the device as it is taken; the event carries the ids
  const onShot = async (f, files) => {
    const list = [...files]
    setSaving((n) => n + list.length)
    for (const file of list) {
      try {
        const rec = await savePhoto(file, { orderId: state.id, kind: vals.purpose || vals.kind || actionId, by: scope.label })
        setShots((x) => [...x, { id: rec.id, url: URL.createObjectURL(rec.blob), size: rec.size }])
        setVals((x) => ({ ...x, [f.name]: (Number(x[f.name]) || 0) + 1, photoIds: [...(x.photoIds || []), rec.id] }))
      } catch (e) {
        setErr(T.photoFail)
      }
      setSaving((n) => n - 1)
    }
  }
  const atSite = !geoField || (geo && geo.ok)
  const submit = (e, override) => {
    if (e && e.preventDefault) e.preventDefault()
    const V = override ? { ...vals, ...override } : vals
    for (const f of visible)
      if (f.required && empty(V[f.name])) {
        setErr(`${f.label}: ${T.needed}`)
        return
      }
    if (geoField) {
      if (!geo || geo.error) {
        setErr(T.locOff)
        return
      }
      if (!geo.ok) {
        setErr(`${T.notAtSite} · ${(geo.distM / 1000).toFixed(1)} km`)
        return
      }
    }
    const payload = geoField
      ? { ...V, geo: { lat: geo.lat, lng: geo.lng, acc: geo.acc, distM: geo.distM, ok: geo.ok, simulated: !!geo.simulated } }
      : V
    const r = appendEvent(state.id, a.id, payload, { persona: scope.personaId, role: scope.role || scope.personaId, name: scope.label })
    if (!r.ok) {
      setErr(r.reason)
      return
    }
    onDone(r)
  }
  const optionLabel = (f, v) => {
    const o = (f.options || []).find((x) => x.value === v)
    return o ? o.label.replace(/\s*\(.*\)$/, '') : String(v)
  }
  const Field = ({ f }) => {
    const v = vals[f.name]
    const opts = (f.options || []).filter((o) => o.value !== '')
    if (f.type === 'photos')
      return (
        <div className="ips__cam">
          {shots.map((sh, i) => (
            <img
              key={sh.id || i}
              className="ips__shot"
              src={sh.url}
              alt=""
              title={sh.size ? `${Math.round(sh.size / 1024)} KB · stored on this device` : ''}
            />
          ))}
          <label className="ips__camb">
            <input type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => onShot(f, e.target.files)} />
            <span className="ic">📷</span>
            {saving ? T.saving : v ? `${v} ${T.photosL}` : T.takePhoto}
          </label>
        </div>
      )
    if (f.type === 'select' || f.type === 'select-or-text') {
      if (opts.length <= CHIP_MAX)
        return (
          <div className="ips__chips">
            {opts.map((o) => (
              <button
                type="button"
                key={o.value}
                className={`ips__chip ${v === o.value ? 'is-on' : ''}`}
                onClick={() => set(f.name, o.value)}>
                {o.label.replace(/\s*\(.*\)$/, '')}
              </button>
            ))}
          </div>
        )
      if (opts.every((o) => o.label.includes(' · ')) && !opts.some((o) => /^[A-Z]+-M\d/.test(o.label))) {
        const groups = {}
        for (const o of opts) {
          const g = o.label.split(' · ')[0]
          ;(groups[g] = groups[g] || []).push(o)
        }
        return (
          <div className="ips__groups">
            {Object.entries(groups).map(([g, list]) => (
              <div key={g}>
                <div className="ips__g">{g}</div>
                <div className="ips__chips">
                  {list.map((o) => (
                    <button
                      type="button"
                      key={o.value}
                      className={`ips__chip ${v === o.value ? 'is-on' : ''}`}
                      onClick={() => set(f.name, o.value)}>
                      {o.label.split(' · ').slice(1).join(' · ')}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      }
      return (
        <select className="ips__in" value={v ?? ''} onChange={(e) => set(f.name, e.target.value)}>
          <option value="">·</option>
          {opts.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )
    }
    if (f.type === 'multi')
      return (
        <div className="ips__chips">
          {opts.map((o) => (
            <button
              type="button"
              key={o.value}
              className={`ips__chip ${(v || []).includes(o.value) ? 'is-on' : ''}`}
              onClick={() => set(f.name, (v || []).includes(o.value) ? v.filter((x) => x !== o.value) : [...(v || []), o.value])}>
              {o.label}
            </button>
          ))}
        </div>
      )
    if (f.type === 'textarea' || f.type === 'message')
      return <textarea className="ips__in" rows={f.required ? 3 : 2} value={v || ''} onChange={(e) => set(f.name, e.target.value)} />
    return (
      <input
        className="ips__in"
        type={f.type === 'datetime' ? 'datetime-local' : f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : 'text'}
        inputMode={f.type === 'number' || f.name === 'otp' ? 'numeric' : undefined}
        value={v ?? ''}
        onChange={(e) => set(f.name, e.target.value)}
      />
    )
  }
  const geoLine = !geo
    ? T.locating
    : geo.error
      ? T.locOff
      : geo.ok
        ? `${T.atSite} · ${geo.distM} m${geo.simulated ? ` · ${T.simulated}` : ''}`
        : `${T.notAtSite} · ${(geo.distM / 1000).toFixed(1)} km`
  return (
    <div className="ips__scrim" onMouseDown={onClose}>
      <form className="ips" role="dialog" aria-label={title || a.label} onMouseDown={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="ips__grab" />
        <div className="ips__head">
          <b>{title || a.label}</b>
          <button type="button" className="ips__x" onClick={onClose} aria-label={T.back}>
            ×
          </button>
        </div>
        {!check.ok ? (
          <div className="ips__blocked">{check.reason}</div>
        ) : (
          <>
            {locked.length > 0 && (
              <div className="ips__locked">
                {locked.map((f) => (
                  <div key={f.name}>
                    <span>{f.label}</span>
                    <b>{optionLabel(f, vals[f.name])}</b>
                  </div>
                ))}
              </div>
            )}
            {primary.map((f) => (
              <label key={f.name} className="ips__f">
                <span className="ips__l">{f.label}</span>
                <Field f={f} />
              </label>
            ))}
            {primary.length === 0 && rest.length === 0 && !geoField && !ctaField && <div className="ip-none">{T.confirm}</div>}
            {rest.length > 0 && (
              <button type="button" className="ips__more" onClick={() => setMore((m) => !m)}>
                {more ? '▴' : '▾'} {T.more} ({rest.length})
              </button>
            )}
            {more &&
              rest.map((f) => (
                <label key={f.name} className="ips__f">
                  <span className="ips__l">{f.label}</span>
                  <Field f={f} />
                </label>
              ))}
            {geoField && (
              <div className={`ips__geo ${geo && geo.ok ? 'is-ok' : geo && (geo.error || geo.ok === false) ? 'is-bad' : ''}`}>
                <span className="ic">📍</span>
                {geoLine}
              </div>
            )}
            {err && <div className="ips__err">{err}</div>}
            <div className="ips__btns">
              <button type="button" className="ip-btn ip-btn--ghost" onClick={onClose}>
                {T.cancel}
              </button>
              {ctaField ? (
                ctaField.options.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    className={`ip-btn ip-btn--big ${o.value === 'no' ? 'ip-btn--warn' : ''}`}
                    disabled={!atSite}
                    onClick={() => submit(null, { [ctaField.name]: o.value })}>
                    {o.label}
                  </button>
                ))
              ) : (
                <button type="submit" className="ip-btn ip-btn--big" disabled={!atSite}>
                  {verb || T.save}
                </button>
              )}
            </div>
          </>
        )}
      </form>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { PHASES, TASK_BY_ID } from '../model/vocab.js'
import { fmtD } from '../model/rules.js'
import { addDays, diffDays, maxDate } from '../lib/dates.js'
import { MONTHS } from '../lib/format.js'

// The plan as a picture. Rows are OrderWise's tasks grouped by phase. Text in
// columns on the left; bars carry none. Track = planned, solid = actual,
// tint = expected. A bar past its track is late.
export function PlanGraph({ state, todayDate, narrow }) {
  const [tip, setTip] = useState(null)
  const tasks = state.taskList.filter((t) => t.planned && t.phase !== 'pre_ob')
  if (!tasks.length)
    return (
      <section className="card pad muted">
        No plan yet. The baseline plan is set by the OMS when the order is booked; until then this home has only its pre‑booking events.
      </section>
    )
  const dom = useMemo(() => {
    const start = addDays(
      tasks.reduce((m, t) => (t.planned < m ? t.planned : m), tasks[0].planned),
      -3
    )
    const end = addDays(maxDate(...tasks.map((t) => t.actual || t.expected || t.planned), todayDate), 5)
    const total = Math.max(1, diffDays(end, start))
    return {
      start,
      end,
      total,
      x: (d) => `${(diffDays(d, start) / total) * 100}%`,
      w: (a, b) => `${(Math.max(0, diffDays(b, a)) / total) * 100}%`,
    }
  }, [state, todayDate])
  const ticks = useMemo(() => {
    const out = []
    let d = new Date(dom.start)
    while (d.getDay() !== 1) d = addDays(d, 1)
    for (; d <= dom.end; d = addDays(d, 7)) out.push({ d, m: d.getDate() <= 7 })
    return out
  }, [dom])
  const health = (t) => (t.status === 'done' ? (t.delayDays > 0 ? 'late' : 'done') : t.delayDays > 0 ? 'breach' : 'ok')
  return (
    <section className="card tl" aria-label="Plan">
      <div className="tl__head">
        <div className="tl__title">The plan, phase by phase</div>
        <div className="tl__legend">
          <span>
            <i className="lg lg--track" /> Planned
          </span>
          <span>
            <i className="lg lg--done" /> Done
          </span>
          <span>
            <i className="lg lg--breach" /> Done late
          </span>
          <span>
            <i className="lg lg--fc" /> Expected
          </span>
        </div>
      </div>
      <div className={`g g--plan ${narrow ? 'g--narrow' : ''}`}>
        <div className="g__h">Task</div>
        <div className="g__h g__c--plan">Planned</div>
        <div className="g__h">Where it stands</div>
        <div className="g__axis">
          {ticks
            .filter((k) => Math.abs(diffDays(k.d, todayDate)) / dom.total > 0.03)
            .map((k, i) => (
              <span key={i} className={`g__tick ${k.m ? 'g__tick--m' : ''} num`} style={{ left: dom.x(k.d) }}>
                {k.m ? `${MONTHS[k.d.getMonth()]} ${String(k.d.getDate()).padStart(2, '0')}` : String(k.d.getDate()).padStart(2, '0')}
              </span>
            ))}
        </div>
        {PHASES.filter((p) => p.plan).map((p) => {
          const rows = tasks.filter((t) => t.phase === p.id)
          if (!rows.length) return null
          const ph = state.phases[p.id]
          return [
            <div key={p.id + '-h'} className="g__phase">
              <b>{p.label}</b>
              <span className="muted num">
                {' '}
                · due {fmtD(ph.due)} · {ph.done} of {ph.total} done
              </span>
            </div>,
            ...rows.map((t) => {
              const h = health(t)
              const stands =
                t.status === 'done' ? (
                  <>
                    <span className="t-done">Done {fmtD(t.actual)}</span>
                    {t.delayDays > 0 && <span className="t-breach"> · {t.delayDays}d late</span>}
                  </>
                ) : (
                  <>
                    {t.status === 'overdue' ? <span className="t-breach">Overdue · </span> : ''}expected {fmtD(t.expected)}
                    {t.delayDays > 0 && <span className="t-risk"> · +{t.delayDays}d</span>}{' '}
                    <span className="muted">
                      {t.expectedSource === 'manual' ? 'set by PM' : t.expectedSource === 'derived' ? 'derived' : ''}
                    </span>
                  </>
                )
              return (
                <div className="g__row" key={t.id}>
                  <div className="g__c">
                    <span>{t.label}</span>
                    {t.presence && <span className="tag">customer</span>}
                    {t.delayReason && (
                      <span className="tag tag--ex" title={t.delayReason}>
                        reason
                      </span>
                    )}
                  </div>
                  <div className="g__c g__c--plan num muted">{fmtD(t.planned)}</div>
                  <div className="g__c num">{stands}</div>
                  <div
                    className="g__lane"
                    onMouseMove={(e) => setTip({ x: e.clientX + 12, y: e.clientY + 12, t })}
                    onMouseLeave={() => setTip(null)}>
                    <div className="track" style={{ left: dom.x(t.planned), width: dom.w(t.planned, addDays(t.planned, 1)) }} />
                    {t.actual && (
                      <div
                        className={`fill is-${h === 'late' ? 'breach' : 'done'}`}
                        style={{
                          left: dom.x(t.planned < t.actual ? t.planned : t.actual),
                          width: dom.w(t.planned < t.actual ? t.planned : t.actual, addDays(t.actual, 1)),
                        }}
                      />
                    )}
                    {!t.actual && (
                      <div className={`fc is-${h}`} style={{ left: dom.x(t.planned), width: dom.w(t.planned, addDays(t.expected, 1)) }} />
                    )}
                  </div>
                </div>
              )
            }),
          ]
        })}
        <div className="g__today" aria-hidden="true">
          <div className="today" style={{ left: dom.x(todayDate) }}>
            <span className="today__lbl num">Today</span>
          </div>
        </div>
      </div>
      {tip && (
        <div
          className="tip"
          style={{ position: 'fixed', left: Math.min(tip.x, window.innerWidth - 300), top: Math.min(tip.y, window.innerHeight - 160) }}>
          <b>{tip.t.label}</b> <small>· {TASK_BY_ID[tip.t.id].owner.replace('_', ' ')}</small>
          <div className="tip__hr" />
          <div className="tip__row num">
            <span>Planned</span>
            <span>{fmtD(tip.t.planned)}</span>
          </div>
          <div className="tip__row num">
            <span>Expected</span>
            <span>
              {fmtD(tip.t.expected)} <small>{tip.t.expectedSource}</small>
            </span>
          </div>
          <div className="tip__row num">
            <span>Actual</span>
            <span>{fmtD(tip.t.actual)}</span>
          </div>
          {tip.t.delayReason && (
            <>
              <div className="tip__hr" />
              <small>{tip.t.delayReason}</small>
            </>
          )}
        </div>
      )}
    </section>
  )
}

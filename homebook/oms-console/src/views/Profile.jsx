import { useState, useEffect } from 'react'
import { getOrder, recordReveal } from '../lib/api.js'
import {
  CHAPTERS,
  ROLE_BY_ID,
  TASK_BY_ID,
  ORDER_TAGS,
  MOOD_BY_ID,
  CONTACT_CHANNELS,
  MEETING_LABELS,
  SESSION_MODES,
  EXPECTATION_IMPACTS,
  NOTIFICATION_CHANNELS,
  DELIVERY_LEGS,
  PARTIES,
} from '../model/vocab.js'
import { fmtD } from '../model/rules.js'
import { PERMISSIONS, PAYMENT_VIEW, visibility } from '../model/permissions.js'
import { inr, fmtDayYear, plural } from '../lib/format.js'
import { diffDays, addDays } from '../lib/dates.js'
import { PlanGraph } from './PlanGraph.jsx'
import { Gallery } from '../components/Gallery.jsx'
import { trailOf } from '../lib/trail.js'
import { APPS, APP_ORDER } from '../lib/apps.js'
import { EditDrawer, EditChooser } from '../components/EditDrawer.jsx'
import { allowedEdits, EDIT_BY_ID } from '../model/edits.js'
import { ATTRIBUTIONS, REASON_FAMILIES } from '../model/vocab.js'
import { billFor, marginFor } from '../data/bill.js'
import { bomFor } from '../data/bom.js'
import { CutList } from './CutList.jsx'
import { HomeFiles } from '../components/HomeFiles.jsx'
import { Conversations, Memory } from './Conversations.jsx'
import { RATE_CARD } from '../data/rates.js'
import { riskFor, RISK_LEVELS, cancelRisk } from '../model/predict.js'
import { FAULT_AREAS, faultAreasFor } from '../model/vocab.js'

// One home. The order and its code lead; the customer is a section, contact
// masked by role. Then tabs: Issues first, then the three stages of the journey
// (before booking, booking to R2P, production and installation), then Timeline,
// Payments, Communication, Files and the Customer profile. Tabs for stages not
// yet reached are inactive. The home opens on the stage it is in.
export function Profile({ id, todayDate, onInfo, scope, narrow, query }) {
  const [s, setS] = useState(null)
  const [missing, setMissing] = useState(false)
  const [open, setOpen] = useState(null)
  const [tab, setTab] = useState((query && query.tab) || null)
  const [trailApp, setTrailApp] = useState((query && query.app) || null)
  const [revealed, setRevealed] = useState({})
  useEffect(() => {
    setTab((query && query.tab) || null)
    setTrailApp((query && query.app) || null)
    setRevealed({})
  }, [id])
  const [edit, setEdit] = useState(null)
  const [chooser, setChooser] = useState(false)
  const [toast, setToast] = useState(null)
  useEffect(() => {
    if (query && query.edit && s) {
      setEdit({ actionId: query.edit, prefill: {} })
      window.history.replaceState(null, '', `#/orders/${encodeURIComponent(id)}`)
    }
  }, [query && query.edit, s && s.id])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 7000)
    return () => clearTimeout(t)
  }, [toast])
  useEffect(() => {
    let alive = true
    setMissing(false)
    getOrder(id).then((d) => {
      if (!alive) return
      if (!d || (scope.brand && d.brand !== scope.brand)) setMissing(true)
      else {
        setS(d)
        onInfo &&
          onInfo({
            id: d.id,
            customer: d.customer.name,
            city: d.site.city,
            pm: d.stakeholders.project_manager ? d.stakeholders.project_manager.name : null,
          })
      }
    })
    return () => {
      alive = false
    }
  }, [id])
  if (missing)
    return (
      <div className="card pad">
        No home <b className="num">{id}</b> in your scope. <a href="#/homes">Back to Homes</a>.
      </div>
    )
  if (!s || s.id !== id) return <div className="card pad skeleton">Loading {id}</div>
  const P = scope.personaId
  const edits = allowedEdits(P, s)
  const can = (aid) => {
    const r = edits.find((x) => x.action.id === aid)
    return !!(r && r.ok)
  }
  const openEdit = (actionId, prefill) => setEdit({ actionId, prefill: prefill || {} })
  const onDone = (r) => {
    setEdit(null)
    setS(r.state)
    setToast({ event: r.event, changed: r.changed })
  }
  const EditBtn = ({ a, pre, children }) =>
    can(a) ? (
      <button type="button" className="btn btn--xs" onClick={() => openEdit(a, pre)}>
        {children || EDIT_BY_ID[a].label}
      </button>
    ) : null
  const money = PAYMENT_VIEW[P] || 'gates',
    contact = visibility(P, 'contact'),
    canSeeInternal = visibility(P, 'back_office') !== 'H',
    canSeeConvo = visibility(P, 'conversations') !== 'H'
  const who = (roles) => roles.map((r) => ({ role: ROLE_BY_ID[r], person: s.stakeholders[r] })).filter((x) => x.role)
  const late = s.handover.daysToBreach < 0
  const myActions = s.actions
  const tasksIn = (phase) => s.taskList.filter((t) => t.phase === phase && (t.planned || t.actual))
  const msgsFor = (phase) =>
    s.messages
      .filter(
        (m) =>
          !m.linkedTask ||
          TASK_BY_ID[m.linkedTask].phase === phase ||
          (phase === 'build' && ['production', 'installation'].includes(TASK_BY_ID[m.linkedTask].phase))
      )
      .slice(-3)
  const chapterState = (chId) => {
    const order = ['pre_ob', 'design', 'build', 'after']
    const cur = s.chapter === 'design' && s.status === 'order_booked' ? 'design' : s.chapter
    const ci = order.indexOf(chId),
      ni = order.indexOf(cur)
    return ci < ni ? 'done' : ci === ni ? 'now' : 'next'
  }
  const isOpen = (chId) => (open ? open[chId] : chapterState(chId) === 'now')
  const toggle = (chId) =>
    setOpen((o) => ({ ...(o || Object.fromEntries(CHAPTERS.map((c) => [c.id, chapterState(c.id) === 'now']))), [chId]: !isOpen(chId) }))

  const decisionsIn = (phases) => s.decisions.filter((d) => phases.includes(d.phase))
  const Decisions = ({ phases }) => {
    const ds = decisionsIn(phases)
    return ds.length ? (
      <div style={{ marginTop: 8 }}>
        <div className="eyebrow" style={{ marginBottom: 4 }}>
          Decided
        </div>
        {ds.map((d, i) => (
          <div key={i} className="decision">
            <b>
              {d.topic}: {d.chosen}
            </b>
            <span className="muted">
              {d.reason}
              {d.alternatives.length ? ` · not ${d.alternatives.join(', ')}` : ''} ·{' '}
              {d.byRole === 'customer' ? 'customer' : ROLE_BY_ID[d.byRole] ? ROLE_BY_ID[d.byRole].label : d.byRole}
              {d.quoteVersion ? ` · v${d.quoteVersion}` : ''}
            </span>
          </div>
        ))}
      </div>
    ) : null
  }
  const Handoffs = ({ roles }) => {
    const hs = s.handoffs.filter((x) => roles.includes(x.role))
    return hs.length
      ? hs.map((x, i) => (
          <div key={i} className="handoff">
            {ROLE_BY_ID[x.role] ? ROLE_BY_ID[x.role].label : x.role} changed {fmtD(x.at)}: {x.from} to {x.to}
            {x.reason ? `. ${x.reason}` : ''}
          </div>
        ))
      : null
  }
  // Heard: the voice stack across the journey. Transcripts, expectation changes and spoken commitments for a chapter's phases.
  const Heard = ({ phases }) => {
    const ts = s.transcripts.filter((t) => phases.includes(t.phase))
    const ex = s.expectations.filter((x) => {
      const t = s.transcripts.find((tr) => tr.at.getTime() === x.at.getTime())
      return t ? phases.includes(t.phase) : phases.includes('pre_ob')
    })
    const cm = s.commitments.filter((c) => c.taskId && phases.includes(TASK_BY_ID[c.taskId].phase))
    if (!ts.length && !ex.length && !cm.length)
      return (
        <span className="none">
          No session captured in this chapter{s.voice.firstAt ? ` (capture live from ${fmtD(s.voice.firstAt)})` : ''}.
        </span>
      )
    return (
      <>
        {cm.map((c, i) => (
          <div
            key={'c' + i}
            className={`line ${c.status === 'at_risk' || c.status === 'missed' ? 'line--warn' : ''}`}
            style={{ fontSize: 12 }}>
            <b>
              {(ROLE_BY_ID[c.byRole] || {}).label || c.byRole} said {fmtD(c.by)}
            </b>{' '}
            for {c.taskId ? TASK_BY_ID[c.taskId].label : c.what} on {fmtD(c.at)} ·{' '}
            {c.status === 'at_risk'
              ? `now expected ${fmtD(s.tasks[c.taskId].expected)}`
              : c.status === 'missed'
                ? `done ${fmtD(s.tasks[c.taskId].actual)}`
                : c.status.replace('_', ' ')}
          </div>
        ))}
        {ex.map((x, i) => (
          <div key={'x' + i} className={`todo ${x.status === 'open' ? 'todo--warn' : ''}`} style={{ fontWeight: 400 }}>
            <b>{x.topic}:</b> {x.now}
            {x.was ? <span className="muted"> (was: {x.was})</span> : null} ·{' '}
            {x.status === 'open'
              ? `open ${x.openDays} days, needs ${EXPECTATION_IMPACTS[x.impact] || x.impact}`
              : `reflected in ${x.reflectedBy}`}
          </div>
        ))}
        {canSeeConvo &&
          ts.slice(-3).map((tr, i) => (
            <div key={'t' + i} className="msg">
              <span className="muted">
                {fmtD(tr.at)} · {MEETING_LABELS[tr.kind] || tr.kind} · {SESSION_MODES[tr.mode] || tr.mode}
                {tr.durationMin ? ` · ${tr.durationMin} min` : ''} ·{' '}
                {tr.participants.map((p) => (p === 'customer' ? 'customer' : (ROLE_BY_ID[p] || {}).label || p)).join(', ')}
                {tr.mood ? ` · ${tr.mood}` : ''}
              </span>
              <div>“{tr.excerpt}”</div>
            </div>
          ))}
        {!canSeeConvo && ts.length > 0 && (
          <div className="small muted">
            {ts.length} session{ts.length === 1 ? '' : 's'} transcribed; excerpts hidden for this role.
          </div>
        )}
      </>
    )
  }

  // ---- Stage layout v2, previewed on one home before rolling out: who from our side, what happened when (broadly),
  // the journey the customer took, and how it went. Money lives in Payments; what was heard lives in the Customer profile.
  const risk = riskFor(s, RATE_CARD)
  const cancel = cancelRisk(s)
  const faults = faultAreasFor(s)
  const stagePreview = true // the card layout is the stage layout on every home (rolled out 14 Sep 2026)
  const StageV2 = ({ stage }) => {
    const phases = stage === 'pre_ob' ? ['pre_ob'] : stage === 'design' ? ['design'] : ['production', 'installation']
    const tasks = s.taskList.filter((t) => phases.includes(t.phase) && (t.planned || t.actual))
    const from = tasks.length
      ? tasks.reduce((a, t) => {
          const d = t.actual || t.planned
          return d && (!a || d < a) ? d : a
        }, null)
      : null
    const lastDone = tasks.filter((t) => t.actual).slice(-1)[0]
    const allDone = tasks.length > 0 && tasks.every((t) => t.actual)
    const to = allDone ? lastDone.actual : s.today
    const inRange = (d) => d && from && d >= from && d <= to
    const roles =
      stage === 'pre_ob'
        ? ['inside_sales', 'sales_champ', 'iron_man', 'sales_manager', 'designer_1']
        : stage === 'design'
          ? ['designer_1', 'design_qc', 'community_manager', 'measurement_executive', 'order_desk', 'project_manager']
          : ['project_manager', 'installation_manager', 'site_inspector', 'planner', 'factory_reviewer', 'delivery_manager', 'install_qc']
    const people = who(roles).filter((x) => x.person)
    const M =
      stage === 'pre_ob'
        ? [
            ['Lead received', 'lead_received'],
            ['Contacted', 'contacted'],
            ['Appointment booked', 'appointment_booked'],
            ['Experience Centre visit', 'ec_visit'],
            ['First quote emailed', 'quote_sent'],
            ['Order booked', 'order_booked'],
          ]
        : stage === 'design'
          ? [
              ['Site measured', 'site_measurement'],
              ['Design and quote finalised', 'design_3d_quote_finalisation'],
              ['Site masked', 'site_masking'],
              ['Drawings passed QC', 'drawings_quality_check'],
              ['Design signed off', 'design_sign_off'],
              ['Works contract signed', 'works_contract_sign_off'],
              ['Ready to produce', 'ready_to_produce'],
            ]
          : [
              ['Factory assigned', 'factory_assigned'],
              ['Production started', 'production_start'],
              ['Produced', 'produced'],
              ['Dispatched', 'dispatch'],
              ['Delivered at site', 'deliver_at_site'],
              ['Installed', 'installation'],
              ['Quality check', 'installation_quality_check'],
              ['Handover', 'handover'],
            ]
    const milestones = M.map(([l, tid]) => {
      const t = s.tasks[tid]
      const a =
        t.actual ||
        (tid === 'ec_visit'
          ? (s.meetings.find((m) => m.kind === 'pre_ob' && m.done) || {}).doneAt
          : tid === 'quote_sent'
            ? (s.artefacts.quotes[0] || {}).at
            : null)
      return {
        l,
        planned: t.planned,
        actual: a,
        expected: t.expected,
        late: a && t.planned ? diffDays(a, t.planned) > 0 : false,
        pending: !a,
      }
    }).filter((m) => m.planned || m.actual)
    // the customer's journey: what they did and went through in this stage, from the ledger
    const J = []
    const push = (at, text) => {
      if (at) J.push({ at: at instanceof Date ? at : new Date(at), text })
    }
    if (stage === 'pre_ob') {
      push(
        s.tasks.lead_received.actual,
        `Enquired via ${s.lead.source || 'the website'}${s.lead.signUpSource ? ` (${s.lead.signUpSource})` : ''}`
      )
      s.transcripts.filter((t) => t.kind === 'first_call').forEach((t) => push(t.at, `First call with inside sales, ${t.durationMin} min`))
      s.meetings
        .filter((m) => m.kind === 'pre_ob' && m.done)
        .forEach((m, i) =>
          push(
            m.doneAt,
            `${i === 0 ? 'Visited the Experience Centre and sat through the design session' : 'Alignment session'}, ${m.durationMin} min`
          )
        )
      const d1 = s.artefacts.designs.find((d) => !s.bookedAt || d.at <= s.bookedAt)
      const m1 = s.meetings.find((m) => m.kind === 'pre_ob' && m.done)
      if (d1)
        push(
          new Date(Math.max(d1.at.getTime(), m1 && m1.doneAt ? m1.doneAt.getTime() + 60000 : 0)),
          `Saw the first design in SpaceCraft (v${d1.version}) with its drawings; the quote is generated from it`
        )
      const qs = s.artefacts.quotes.filter((q) => !s.bookedAt || q.at <= s.bookedAt)
      if (qs.length) {
        const dv = [...new Set(qs.map((q) => q.designVersion).filter(Boolean))]
        push(
          qs[qs.length - 1].at,
          `Received ${qs.length} quote version${qs.length === 1 ? '' : 's'} between ${fmtD(qs[0].at)} and ${fmtD(qs[qs.length - 1].at)}, each generated from the design${dv.length ? ` (v${dv.join(', v')})` : ''}`
        )
      }
      s.decisions
        .filter((d) => d.phase === 'pre_ob' && d.byRole === 'customer')
        .forEach((d) => push(d.at, `Decided: ${d.topic}, ${d.chosen.toLowerCase()}`))
      s.expectations
        .filter((x) => x.heardAt === 'design_session' || x.heardAt === 'alignment')
        .forEach((x) => push(x.at, `Said what matters: ${x.topic.toLowerCase()}, ${x.now}`))
      push(
        s.bookedAt,
        `Booked on quote v${s.iterations.versionsToBook}${s.promises[0] ? `, told handover ${fmtD(s.promises[0].date)}` : ''}`
      )
    } else if (stage === 'design') {
      push(s.tasks.site_measurement.actual, 'Site measured with them present')
      const d2 = s.artefacts.designs.find((d) => s.bookedAt && d.at > s.bookedAt)
      if (d2) push(d2.at, `Design redrawn to the measured site (v${d2.version}); the quote follows it`)
      const fc = s.artefacts.drawings.find((d) => d.set === 'first_cut_2d')
      if (fc) push(fc.at, 'Detailed drawings went through first‑cut QC')
      push(s.tasks.design_3d_quote_finalisation.actual, `Finalised the 3D design and the quote${s.quoteUsed ? ` (v${s.quoteUsed})` : ''}`)
      push(s.tasks.site_masking.actual, 'Walked the masking on site')
      s.artefacts.drawings
        .filter((d) => d.set === '2d' && d.status === 'rejected')
        .forEach((d) => push(d.at, `Waited while drawings were corrected after QC: ${d.reason || 'rejected'}`))
      push(s.materialDeckAcceptedAt, 'Accepted the material and process deck')
      s.customisations.forEach((c) => push(c.at, `Asked for a customisation: ${c.what}${c.decided ? `, ${c.decided}` : ''}`))
      push(s.tasks.design_sign_off.actual, 'Signed off the design')
      push(s.tasks.works_contract_sign_off.actual, 'Signed the works contract')
      s.customerTasks.forEach((c) => push(c.setAt, `Took on their own work: ${c.label.toLowerCase()}, by ${fmtD(c.planned)}`))
      s.decisions
        .filter((d) => d.phase === 'design' && d.byRole === 'customer')
        .forEach((d) => push(d.at, `Decided: ${d.topic}, ${d.chosen.toLowerCase()}`))
    } else {
      push(s.tasks.kom_task.actual, 'Kick‑off meeting with the project manager')
      s.changes.forEach((c) => {
        push(c.requestedAt, `Asked for a change: ${c.what}`)
        if (c.decidedAt) push(c.decidedAt, `Change ${c.status}${c.daysDelta ? `, ${c.daysDelta} days added and agreed` : ''}`)
      })
      s.customerTasks.forEach((c) => {
        if (c.actual) push(c.actual, `Finished their own work: ${c.label.toLowerCase()}`)
        else if (c.expected && c.expected < s.today) push(c.expected, `Their own work is overdue: ${c.label.toLowerCase()}`)
      })
      s.expectations.filter((x) => inRange(x.at)).forEach((x) => push(x.at, `Changed an expectation: ${x.topic.toLowerCase()}, ${x.now}`))
      push(s.tasks.deliver_at_site.actual, 'Material arrived at their home')
      push(s.tasks.installation.actual, 'Installation completed')
      if (s.snags.length) {
        const sent = s.snags.filter((x) => x.approval !== 'not_sent')
        push(s.snags[0].raisedAt, `${s.snags.length} snags listed${sent.length ? `, ${sent.length} sent to them for approval` : ''}`)
      }
      push(s.tasks.installation_quality_check.actual, 'Walked the quality check with us')
      s.escalations.forEach((x) => push(x.raisedAt, `Escalated: ${x.about}${x.resolvedAt ? `, resolved ${fmtD(x.resolvedAt)}` : ''}`))
      push(s.after.signedAt, 'Signed the handover')
      if (s.after.nps) push(s.after.nps.at, `Gave an NPS of ${s.after.nps.score}`)
    }
    const journey = J.filter((j) => !Number.isNaN(j.at.getTime())).sort((a, b) => a.at - b.at)
    const calls = s.contacts.filter((c) => inRange(c.at))
    const visits = calls.filter((c) => c.channel === 'visit').length
    // how it went
    const slips = s.delayLedger.rows.filter((r) => phases.includes(r.phase))
    const slipDays = slips.reduce((a, r) => a + r.days, 0)
    const fams = [...new Set(slips.filter((r) => r.reason).map((r) => r.reason.familyLabel))]
    const ts = s.transcripts
      .filter((t) => phases.includes(t.phase) || (stage !== 'pre_ob' && inRange(t.at) && t.kind === 'check_in'))
      .sort((a, b) => a.at - b.at)
    const moodStart = ts.find((t) => t.mood),
      moodEnd = [...ts].reverse().find((t) => t.mood)
    const asksIn = s.trail.filter((x) => inRange(x.raisedAt))
    const asksOk = asksIn.filter((x) => x.withinSla).length
    const planFirst = tasks.find((t) => t.planned),
      planLast = [...tasks].reverse().find((t) => t.planned)
    const plannedDays = planFirst && planLast ? diffDays(planLast.planned, planFirst.planned) : null
    const tookDays = from ? diffDays(to, from) : null
    const behind = allDone
      ? Math.max(0, lastDone.planned ? diffDays(lastDone.actual, lastDone.planned) : 0)
      : Math.max(0, tasks[tasks.length - 1].delayDays || 0) // the stage's last milestone against its plan, the same number the header shows
    const stageLabel = stage === 'pre_ob' ? 'Pre‑OB' : stage === 'design' ? 'OB to R2P' : 'R2P to delivery'
    const Card = ({ h, children }) => (
      <section className="card stg__card">
        <h4 className="stg__h">{h}</h4>
        <div className="stg__body">{children}</div>
      </section>
    )
    // the stage in one or two sentences
    const span = from ? `${fmtD(from)} to ${allDone ? fmtD(to) : 'today'}` : null
    const first = (s.customer.name || '').split(' ')[0]
    const line1 = !tasks.length
      ? `${stageLabel} has not started.`
      : allDone
        ? `${stageLabel} ran ${span}, ${behind ? `${behind} day${behind === 1 ? '' : 's'} later than planned` : 'on plan'}${plannedDays != null ? ` (${tookDays} days against ${plannedDays})` : ''}.`
        : `${stageLabel} began ${fmtD(from)} and is ${behind ? `${behind} day${behind === 1 ? '' : 's'} behind plan` : 'on plan'}.`
    const bits = []
    if (stage === 'pre_ob' && s.bookedAt)
      bits.push(
        `${first} booked after ${s.iterations.sessionsToBook} session${s.iterations.sessionsToBook === 1 ? '' : 's'} and ${s.iterations.versionsToBook} quote version${s.iterations.versionsToBook === 1 ? '' : 's'}, each generated from the design`
      )
    if (slips.length)
      bits.push(
        slips.every((r) => r.reason)
          ? `${plural(slips.length, 'task')} added delay, every one explained (${fams.join(', ').toLowerCase()})`
          : `${plural(slips.length, 'task')} added delay, ${slips.filter((r) => !r.reason).length} without a reason`
      )
    if (moodStart)
      bits.push(
        `the customer was ${moodStart.mood} at the start${moodEnd && moodEnd !== moodStart && moodEnd.mood !== moodStart.mood ? ` and ${moodEnd.mood} by the end` : ' and stayed so'}`
      )
    if (s.escalations.filter((x) => inRange(x.raisedAt)).length)
      bits.push(`${plural(s.escalations.filter((x) => inRange(x.raisedAt)).length, 'escalation')} raised`)
    if (s.changes.filter((c) => inRange(c.requestedAt)).length)
      bits.push(`${plural(s.changes.filter((c) => inRange(c.requestedAt)).length, 'change')} asked for and settled`)
    const line2 = bits.length ? bits.join('; ').replace(/^./, (ch) => ch.toUpperCase()) + '.' : ''
    return (
      <div className="stg">
        <section className="card stg__lead">
          <div className="eyebrow" style={{ marginBottom: 6 }}>
            {stageLabel}
            {span ? (
              <span className="muted num" style={{ marginLeft: 8, textTransform: 'none', letterSpacing: 0 }}>
                {span}
              </span>
            ) : null}
          </div>
          <p className="stg__p">
            {line1}
            {line2 ? ` ${line2}` : ''}
          </p>
        </section>
        <div className="stg__grid">
          <Card h="Who, from our side">
            {people.length === 0 ? <span className="none">Nobody assigned yet.</span> : people.map((x) => <Person key={x.role.id} x={x} />)}
            <Handoffs roles={roles} />
          </Card>
          <Card h="What happened, when">
            {milestones.map((m) => (
              <Row
                key={m.l}
                l={m.l}
                p={m.planned ? `plan ${fmtD(m.planned)}` : ''}
                a={m.actual ? fmtD(m.actual) : m.expected ? `exp ${fmtD(m.expected)}` : '·'}
                cls={m.actual ? (m.late ? 'late' : 'ok') : 'pending'}
              />
            ))}
            <div className="small muted" style={{ marginTop: 8 }}>
              Headlines only.{' '}
              <a
                href={`#/orders/${s.id}?tab=timeline`}
                onClick={(e) => {
                  e.preventDefault()
                  setTab('timeline')
                }}>
                Full timeline
              </a>
              {stage !== 'pre_ob' ? (
                <>
                  {' '}
                  ·{' '}
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault()
                      setTab('payments')
                    }}>
                    Payments
                  </a>
                </>
              ) : null}
            </div>
          </Card>
          <Card h="The customer’s journey">
            {journey.length === 0 ? (
              <span className="none">Nothing yet.</span>
            ) : (
              journey.map((j, i) => (
                <div key={i} className="drow" style={{ gridTemplateColumns: '52px 1fr' }}>
                  <span className="muted num">{fmtD(j.at)}</span>
                  <span>{j.text}</span>
                </div>
              ))
            )}
            {calls.length > 0 && (
              <div className="small muted" style={{ marginTop: 8 }}>
                {calls.length} call{calls.length === 1 ? '' : 's'}
                {visits ? ` and ${visits} visit${visits === 1 ? '' : 's'}` : ''} in this stage, all recorded.{' '}
                <a
                  href="#"
                  onClick={(e) => {
                    e.preventDefault()
                    setTab('comms')
                  }}>
                  Communication
                </a>{' '}
                ·{' '}
                <a
                  href="#"
                  onClick={(e) => {
                    e.preventDefault()
                    setTab('customer')
                  }}>
                  What they said
                </a>
              </div>
            )}
          </Card>
        </div>
      </div>
    )
  }

  const Money = ({ m }) =>
    money === 'full' || money === 'totals' ? (
      <span className="num">
        {inr(m.amountDue)}
        {m.paid ? ` · paid ${fmtD(m.paidAt)}` : m.linkSentAt ? ` · link ${fmtD(m.linkSentAt)}` : ''}
      </span>
    ) : (
      <span className={m.paid ? 't-ok' : 'muted'}>
        {m.paid ? `cleared ${fmtD(m.paidAt)}` : m.linkSentAt ? `pending · link ${fmtD(m.linkSentAt)}` : 'not yet due'}
      </span>
    )
  // ---- stage and tabs
  const r2pDone = !!s.tasks.ready_to_produce.actual
  const first = (s.customer.name || s.id).split(' ')[0]
  const stageNow = s.status === 'lead' ? 'pre_ob' : !r2pDone ? 'design' : 'build'
  const reached = { pre_ob: true, design: !!s.bookedAt, build: r2pDone }
  const stateOf = (st) =>
    st === stageNow
      ? 'now'
      : reached[st]
        ? st === 'build' && s.tasks.handover.actual
          ? 'done'
          : ['pre_ob', 'design', 'build'].indexOf(st) < ['pre_ob', 'design', 'build'].indexOf(stageNow)
            ? 'done'
            : 'ahead'
        : 'ahead'
  const TABS = [
    { id: 'issues', label: 'Issues', badge: s.attention.length ? String(s.attention.length) : null, on: true },
    { id: 'pre_ob', label: 'Pre‑OB', st: stateOf('pre_ob'), on: true },
    { id: 'design', label: 'OB to R2P', st: stateOf('design'), on: reached.design },
    { id: 'build', label: 'R2P to delivery', st: stateOf('build'), on: reached.build },
    { id: 'timeline', label: 'Timeline', on: !!s.bookedAt },
    { id: 'payments', label: 'Payments', on: !!s.bookedAt && money !== 'none' },
    { id: 'bill', label: 'Bill and cost', on: !!s.bookedAt && !!billFor(s) && (money === 'full' || money === 'totals') },
    { id: 'cutlist', label: 'Cut list and margin', on: !!s.design && !!bomFor(s) && (money === 'full' || money === 'totals') },
    { id: 'comms', label: 'Communication', on: true },
    { id: 'conversations', label: 'Conversations', on: s.transcripts.length + s.messages.length > 0 },
    { id: 'memory', label: 'Memory', badge: s.episodes && s.episodes.length ? String(s.episodes.length) : null, on: !!(s.episodes && s.episodes.length) },
    { id: 'files', label: 'Files', on: true },
    { id: 'trail', label: 'Trail', on: true },
    { id: 'photos', label: 'Photos', badge: s.photoCount ? String(s.photoCount) : null, on: !!s.bookedAt && s.photoCount > 0 },
    { id: 'customer', label: 'Customer profile', on: true },
  ]
  const cur = tab || stageNow
  const contactVis = visibility(P, 'contact')
  const reveal = (field) => {
    setRevealed((r) => ({ ...r, [field]: true }))
    recordReveal(s.id, field, { persona: P, role: scope.role || P, name: scope.label })
  }
  const masked = (field, value) =>
    contactVis === 'H' ? null : revealed[field] ? (
      <span className="num">{value || '·'}</span>
    ) : (
      <span className="muted">
        ••••{' '}
        <button type="button" className="linkbtn" onClick={() => reveal(field)}>
          reveal
        </button>
      </span>
    )
  const nudge = (() => {
    const r2p = s.tasks.ready_to_produce
    const postDays = s.handover.planned && r2p.planned ? diffDays(s.handover.planned, r2p.planned) : 47
    const want = s.dateDriver && s.dateDriver.by ? s.dateDriver.by : s.promise.current ? s.promise.current.date : s.handover.planned
    const wantWhy =
      s.dateDriver && s.dateDriver.by
        ? s.dateDriver.label.toLowerCase()
        : s.promise.current
          ? 'the date we told them'
          : 'the planned handover'
    if (!want)
      return {
        text: `${first} has not given us a date yet. Ask for one: it turns the design phase into a countdown for both sides.`,
        sub: `On the standard plan, booking to Ready to Produce runs about 29 days and production and installation ${postDays} more.`,
      }
    const latestR2P = addDays(want, -postDays)
    const r2pAt = r2p.actual || (r2p.planned ? r2p.expected : addDays(todayDate, 29))
    const room = diffDays(latestR2P, r2pAt)
    return {
      text: `${first} wants the home by ${fmtDayYear(want)} (${wantWhy}). R2P to delivery takes ${postDays} days after Ready to Produce on this plan, so R2P must happen by ${fmtD(latestR2P)}. R2P is ${r2p.actual ? `done ${fmtD(r2p.actual)}` : s.bookedAt ? `expected ${fmtD(r2pAt)}` : `about ${fmtD(r2pAt)} if booking happens today`}: ${room >= 0 ? `${plural(room, 'day')} of room.` : `${plural(-room, 'day')} short. Design has to close faster, or the date has to move, and the customer should hear which.`}`,
      sub: s.bookedAt
        ? 'Every day design slips past the latest R2P date comes off the handover date one for one.'
        : 'Not booked yet. Every day before booking is a day off the handover date.',
    }
  })()
  const blocks = [
    { id: 'design', label: 'OB to R2P', from: s.tasks.order_booked, to: s.tasks.ready_to_produce, ph: s.phases.design },
    { id: 'production', label: 'Production', from: s.tasks.ready_to_produce, to: s.tasks.deliver_at_site, ph: s.phases.production },
    { id: 'installation', label: 'Installation', from: s.tasks.deliver_at_site, to: s.tasks.handover, ph: s.phases.installation },
  ]
  const comms = [
    ...s.notified.map((n) => ({
      at: n.at,
      kind: 'system',
      channel: NOTIFICATION_CHANNELS[n.channel] || n.channel,
      text: n.about || n.template,
      eid: n.eid,
    })),
    ...s.messages.map((m) => ({
      at: m.at,
      kind: 'space',
      // the customer app's thread: the customer, the assistant (and whom it passed a question to), the team
      channel: `${
        m.speakerRole === 'customer'
          ? 'Customer'
          : m.speakerRole === 'assistant'
            ? 'Assistant'
            : (ROLE_BY_ID[m.speakerRole] || {}).label || m.speakerRole
      }, ${m.channel === 'customer_page' ? 'customer app' : 'Google Space'}${
        m.handoff ? `, passed to ${m.handoff.name || (ROLE_BY_ID[m.handoff.role] || {}).label || 'the team'}` : ''
      }`,
      text: m.text,
      eid: m.eid,
    })),
    ...s.transcripts
      .filter((t) => !(t.kind === 'check_in' && s.contacts.some((c) => Math.abs(c.at - t.at) < 86400000)))
      .map((t) => ({
        at: t.at,
        kind: 'session',
        label: MEETING_LABELS[t.kind] || t.kind,
        channel: `${SESSION_MODES[t.mode] || t.mode}${t.durationMin ? `, ${t.durationMin} min` : ''}, ${t.participants.map((p) => (p === 'customer' ? 'customer' : (ROLE_BY_ID[p] || {}).label || p)).join(' and ')}${t.mood ? `, ${t.mood}` : ''}, recorded`,
        text: t.excerpt,
        eid: t.eid,
      })),
    ...s.contacts.map((c) => ({
      at: c.at,
      kind: 'call',
      channel: `${CONTACT_CHANNELS[c.channel] || c.channel}, ${c.direction === 'inbound' ? 'they called' : 'we called'}${c.mood ? `, ${c.mood}` : ''}${
        c.recorded
          ? `${(() => {
              const tr = s.transcripts.find((t) => t.kind === 'check_in' && Math.abs(t.at - c.at) < 86400000)
              return tr && tr.durationMin ? `, ${tr.durationMin} min` : ''
            })()}, recorded`
          : `, not recorded: ${c.unrecordedReason || 'unregistered number'}`
      }`,
      text: c.recorded
        ? (() => {
            const tr = s.transcripts.find((t) => t.kind === 'check_in' && Math.abs(t.at - c.at) < 86400000)
            return tr && tr.excerpt ? tr.excerpt : c.summary
          })()
        : c.summary,
      eid: c.eid,
    })),
  ].sort((a, b) => b.at - a.at)
  const minutes =
    s.transcripts.reduce((a, t) => a + (t.durationMin || 0), 0) +
    s.meetings
      .filter(
        (m) => m.done && m.durationMin && !s.transcripts.some((t) => t.kind === m.kind && Math.abs(t.at - (m.doneAt || m.at)) < 86400000)
      )
      .reduce((a, m) => a + m.durationMin, 0)
  const episodes = [
    ...s.transcripts.map((t) => ({
      at: t.at,
      label: `${MEETING_LABELS[t.kind] || t.kind} · ${SESSION_MODES[t.mode] || t.mode}${t.durationMin ? ` · ${t.durationMin} min` : ''}`,
      mood: t.mood,
      text: t.excerpt,
      themes: t.themes,
    })),
    ...s.contacts.map((c) => ({
      at: c.at,
      label: `${CONTACT_CHANNELS[c.channel] || c.channel} · ${c.purpose || ''}`,
      mood: c.mood,
      text: c.summary,
      themes: [],
    })),
  ].sort((a, b) => b.at - a.at)
  const fileRow = (name, status, at, cls) => (
    <div className="doc" key={name + at}>
      <span>{name}</span>
      <span className={cls || 'muted'}>
        {status}
        {at ? ` · ${fmtD(at)}` : ''}
      </span>
    </div>
  )
  const showMoney = money === 'full' || money === 'totals'

  return (
    <div className="orderpage prof">
      <section className="card ohead">
        <div className="ohead__id">
          <div className="eyebrow">{s.brand === 'designcafe' ? 'DesignCafe' : 'HomeLane'} · Main Order</div>
          <div className="ohead__code num">{s.id}</div>
          <div className="ohead__order num">Order {s.orderId}</div>
          <div className="chips">
            <span className={`chip chip--${s.handover.health}`}>{s.statusLabel}</span>
            <span className="chip">{s.timeline.type === 'etc' ? 'Estimated Timeline Commitment' : `${s.timeline.days} days`}</span>
            {s.pulse.latest && <span className={`mood mood--${s.pulse.latest}`}>{MOOD_BY_ID[s.pulse.latest].label}</span>}
          </div>
          {s.bookedAt && (
            <div
              className={`ohead__line ${late ? 't-breach' : s.handover.health === 'risk' ? 't-risk' : 't-ok'}`}
              onClick={() => setTab('issues')}
              role="button"
              tabIndex={0}>
              {late
                ? `${plural(-s.handover.daysToBreach, 'day')} late on the ${fmtD(s.handover.planned)} handover`
                : s.handover.health === 'risk'
                  ? 'On time so far, something is blocked'
                  : 'On plan'}
              {s.attention.length ? ` · ${plural(s.attention.length, 'open item')}` : ''} · see Issues
            </div>
          )}
          {faults.length > 0 && (
            <div className="ohead__line small">
              Where it sits: {faults.map((f) => FAULT_AREAS[f].label + (FAULT_AREAS[f].ours ? '' : ' (theirs)')).join(' · ')}
            </div>
          )}
          {cancel.level !== 'none' && (
            <div className={`ohead__line small ${cancel.level === 'high' ? 't-breach' : 't-risk'}`}>
              Order book: {Math.round(cancel.p * 100)}% chance of cancelling · {cancel.paid}% paid · {cancel.action}
            </div>
          )}
          {risk.level !== 'none' && (
            <div className={`ohead__line small ${risk.level === 'high' ? 't-breach' : 't-risk'}`}>
              Risk {RISK_LEVELS[risk.level].toLowerCase()} · {risk.drivers[0] ? risk.drivers[0].label : ''}
              {risk.predictedSlipDays ? ` · likely ${risk.predictedSlipDays} more days if nothing changes` : ''}
            </div>
          )}
        </div>
        <div className="ohead__cust">
          <div className="eyebrow">Customer</div>
          <div className="ohead__name">{s.customer.name}</div>
          <div className="muted">
            {s.site.config} · {s.site.project}, {s.site.city} {s.site.pincode}
          </div>
          <div className="ohead__contact">
            {contactVis === 'H' ? (
              <span className="muted small">Contact details hidden for this role</span>
            ) : (
              <>
                <span>
                  <span className="k">Phone</span> {masked('phone', s.customer.phone)}
                </span>
                <span>
                  <span className="k">Email</span> {masked('email', s.customer.email)}
                </span>
              </>
            )}
          </div>
          <div className="muted small">
            Booked at {s.obShowroom}
            {s.installShowroom !== s.obShowroom ? ` · installs from ${s.installShowroom}` : ''} · {s.lead.source}
          </div>
        </div>
        <dl className="facts facts--grid">
          {showMoney && (
            <div>
              <dt>Order value</dt>
              <dd className="num">
                {inr(s.value)}
                {s.bookingValue && s.bookingValue !== s.value ? <small className="muted"> · {inr(s.bookingValue)} at booking</small> : null}
              </dd>
            </div>
          )}
          <div>
            <dt>Booked</dt>
            <dd className="num">{s.bookedAt ? fmtDayYear(s.bookedAt) : <span className="muted">not yet</span>}</dd>
          </div>
          <div>
            <dt>Ready to Produce</dt>
            <dd className="num">
              {s.tasks.ready_to_produce.actual ? (
                <>
                  {fmtD(s.tasks.ready_to_produce.actual)} <small className="muted">planned {fmtD(s.tasks.ready_to_produce.planned)}</small>
                </>
              ) : s.tasks.ready_to_produce.planned ? (
                <>
                  expected {fmtD(s.tasks.ready_to_produce.expected)}{' '}
                  <small className="muted">planned {fmtD(s.tasks.ready_to_produce.planned)}</small>
                </>
              ) : (
                <span className="muted">set at booking</span>
              )}
            </dd>
          </div>
          <div>
            <dt>Handover</dt>
            <dd className="num">
              {s.handover.actual ? (
                fmtD(s.handover.actual)
              ) : s.handover.planned ? (
                <>
                  {fmtD(s.handover.planned)}
                  {s.handover.daysToBreach !== 0 && (
                    <span className={late ? 't-breach' : 't-ok'}> · expected {fmtD(s.handover.expected)}</span>
                  )}
                </>
              ) : (
                <span className="muted">set at booking</span>
              )}
              {s.promise.current && <small className="muted"> · told {fmtD(s.promise.current.date)}</small>}
            </dd>
          </div>
          {s.dateDriver && s.dateDriver.by && (
            <div>
              <dt>{s.dateDriver.label}</dt>
              <dd className="num">
                {fmtD(s.dateDriver.by)}
                {s.dateDriver.slack != null && (
                  <small className={s.dateDriver.slack < 0 ? 't-breach' : 'muted'}>
                    {' '}
                    · {s.dateDriver.slack < 0 ? `${-s.dateDriver.slack} days late` : `${s.dateDriver.slack} days of room`}
                  </small>
                )}
              </dd>
            </div>
          )}
          <div>
            <dt>Team</dt>
            <dd>
              {[
                s.stakeholders.designer_1 && `Designer ${s.stakeholders.designer_1.name}`,
                s.stakeholders.project_manager && `PM ${s.stakeholders.project_manager.name}`,
                s.stakeholders.community_manager && `CM ${s.stakeholders.community_manager.name}`,
              ]
                .filter(Boolean)
                .join(' · ') || <span className="muted">assigned at booking</span>}
            </dd>
          </div>
        </dl>
      </section>

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={cur === t.id}
            aria-disabled={!t.on}
            disabled={!t.on}
            onClick={() => t.on && setTab(t.id)}
            title={t.on ? '' : 'Active once the order reaches this stage'}>
            {t.label}
            {t.badge && <span className="tabs__state tabs__state--n">{t.badge}</span>}
            {t.st === 'now' && <span className="tabs__state">now</span>}
            {t.st === 'done' && <span className="tabs__state tabs__state--done">done</span>}
          </button>
        ))}
      </div>

      {cur === 'issues' && (
        <div className="tabpanel">
          <section className={`card rca rca--${s.handover.health === 'ok' ? 'ok' : s.handover.health}`}>
            <div className="rca__verdict">
              <div className="rca__headline">
                {!s.bookedAt ? (
                  <>
                    <b>Not yet booked.</b> The plan and the promise begin at booking.
                  </>
                ) : s.roots.length === 0 ? (
                  late ? (
                    <>
                      <b className="num">{plural(-s.handover.daysToBreach, 'day')} late</b> on the {fmtD(s.handover.planned)} handover;
                      nothing is holding it now.
                    </>
                  ) : (
                    <>
                      <b>Nothing is holding this home.</b> Handover {fmtD(s.handover.expected)}
                      {s.handover.planned && diffDays(s.handover.expected, s.handover.planned) > 0
                        ? `, ${diffDays(s.handover.expected, s.handover.planned)} days later than the original plan`
                        : ', on the original plan'}
                      .
                    </>
                  )
                ) : (
                  <>
                    <b>{s.roots.length === 1 ? 'One thing' : `${s.roots.length} things`} holding this home.</b>{' '}
                    {s.roots[0].movesHandover
                      ? `Handover now ${fmtD(s.roots[0].handoverExpected)}, ${s.roots[0].handoverDays} day${s.roots[0].handoverDays === 1 ? '' : 's'} later than the original plan.`
                      : 'The handover date is not affected yet.'}
                  </>
                )}
              </div>
            </div>
          </section>
          {risk.level !== 'none' && (
            <section className="card pad">
              <div className="eyebrow" style={{ marginBottom: 6 }}>
                Looking ahead
              </div>
              <div>
                Risk <b>{RISK_LEVELS[risk.level].toLowerCase()}</b> ({risk.score}). If nothing changes, handover moves{' '}
                {risk.predictedSlipDays
                  ? `${risk.predictedSlipDays} more day${risk.predictedSlipDays === 1 ? '' : 's'} to ${fmtD(risk.predictedHandover)}`
                  : 'no further'}
                {risk.reworkP >= 0.2 ? `, rework ${Math.round(risk.reworkP * 100)}% likely` : ''}; about {inr(risk.costAtRisk)} at stake.
              </div>
              <ul className="small" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {risk.drivers.map((d) => (
                  <li key={d.id}>
                    {d.label} <span className="muted">· {d.w}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {(() => {
            const who = (r) =>
              r.owner === 'customer'
                ? 'the customer'
                : r.owner === 'vendor'
                  ? r.vendor || 'the vendor'
                  : (ROLE_BY_ID[r.owner] || {}).label || r.owner || 'us'
            const scenario = (r) => {
              if (r.kind === 'payment') {
                const m = s.milestones.find((x) => x.id === r.id) || {}
                const trig = m.triggerTask && s.tasks[m.triggerTask]
                return `${trig && trig.actual ? `${trig.label} ${fmtD(trig.actual)}. ` : ''}${m.linkSentAt ? `Link sent ${fmtD(m.linkSentAt)}. ` : 'Link not yet sent. '}${m.committedBy ? `Customer committed to pay by ${fmtD(m.committedBy)}${m.committedAt ? ` (said ${fmtD(m.committedAt)})` : ''}.` : 'No date from the customer.'}`
              }
              if (r.kind === 'service') {
                const sv = s.services.find((x) => x.id === r.id) || {}
                return `${sv.vendor ? `${sv.vendor}. ` : ''}${sv.failedAt ? `Failed inspection ${fmtD(sv.failedAt)}${sv.failReason ? `: ${sv.failReason}` : ''}. ` : 'Not done yet. '}${sv.scheduledFor ? `${sv.failedAt ? 'Redo' : 'Scheduled'} ${fmtD(sv.scheduledFor)}; material stays at the factory until it passes.` : 'No date from the vendor.'}`
              }
              if (r.kind === 'customer_task') {
                const c = s.customerTasks.find((x) => x.id === r.id) || {}
                return `Planned ${fmtD(c.planned)}${c.expected && c.expected > c.planned ? `, now expected ${fmtD(c.expected)}` : ''}${c.reason ? `. ${c.reason}` : ''}.`
              }
              if (r.kind === 'readiness') return `Missing: ${s.readiness.missing.join(', ')}.`
              if (r.kind === 'rework')
                return s.rework
                  .filter((x) => !x.doneAt)
                  .map((x) => `${x.id}: ${x.what}${x.dueBy ? ` (due ${fmtD(x.dueBy)})` : ''}`)
                  .join(' ')
              if (r.kind === 'snags')
                return `${s.snags.filter((x) => x.status === 'open').length} snags open, ${s.snags.filter((x) => x.status === 'open' && x.approval === 'not_sent').length} not yet sent for approval.`
              if (r.kind === 'vendor') {
                const v = s.vendorItems[r.id] || {}
                return `Due ${fmtD(v.eta)}, not delivered${v.newEta ? `; new date ${fmtD(v.newEta)}` : '; no new date'}.`
              }
              if (r.kind === 'drawing') return 'Final 2D drawings not yet approved by design QC.'
              return `Planned ${fmtD(r.planned)}, not done.${r.reason ? ` ${r.reason.familyLabel}: ${r.reason.label.toLowerCase()}${r.reason.note ? ` (${r.reason.note})` : ''}.` : ' No reason recorded yet.'}`
            }
            const askFor = (r) =>
              myActions.filter(
                (a) =>
                  (a.milestoneId && a.milestoneId === r.id) ||
                  (a.taskId && r.taskIds.includes(a.taskId)) ||
                  (r.kind === 'payment' && /collect|link|balance|payment/i.test(a.title)) ||
                  (r.kind === 'vendor' && /vendor/i.test(a.title)) ||
                  (r.kind === 'snags' && /snag/i.test(a.title)) ||
                  (r.kind === 'rework' && /rework/i.test(a.title))
              )
            const usedAsk = new Set()
            s.roots.forEach((r) => askFor(r).forEach((a) => usedAsk.add(a)))
            const other = s.attention.filter((a) => a.kind !== 'root')
            const spareAsks = myActions.filter((a) => !usedAsk.has(a))
            const openCount = s.roots.length + other.length
            // closed: what slipped and was explained, what was resolved, what the customer finished
            const closed = []
            for (const r of s.delayLedger.rows) {
              const t = s.tasks[r.taskId]
              if (!t.actual) continue
              closed.push({
                at: t.actual,
                what: `${r.label} slipped ${r.days} day${r.days === 1 ? '' : 's'}`,
                why: r.reason
                  ? `${r.reason.familyLabel}: ${r.reason.label.toLowerCase()}${r.reason.note ? `. ${r.reason.note}` : ''}`
                  : 'no reason recorded',
                by: r.reason
                  ? r.reason.source === 'system'
                    ? 'deduced by the system'
                    : `recorded by the ${(ROLE_BY_ID[r.reason.byRole] || {}).label || r.reason.byRole}${r.reason.at ? ` on ${fmtD(r.reason.at)}` : ''}`
                  : '',
                dep: r.reason ? ATTRIBUTIONS[r.attribution] : '',
              })
            }
            for (const x of s.escalations.filter((z) => z.resolvedAt))
              closed.push({ at: x.resolvedAt, what: `Escalation ${x.id} resolved`, why: x.about, by: x.resolution || '', dep: 'Customer' })
            for (const x of s.rework.filter((z) => z.doneAt))
              closed.push({ at: x.doneAt, what: `Rework ${x.id} done`, why: x.what, by: '', dep: x.cause })
            for (const x of s.shortfalls.filter((z) => z.resolvedAt))
              closed.push({
                at: x.resolvedAt,
                what: 'Short delivery made good',
                why: x.items.join(', '),
                by: x.resolution || '',
                dep: 'Vendor',
              })
            for (const x of s.customerTasks.filter((z) => z.actual))
              closed.push({
                at: x.actual,
                what: `${x.label} done`,
                why:
                  x.planned && x.actual > x.planned
                    ? `${diffDays(x.actual, x.planned)} days after the ${fmtD(x.planned)} plan`
                    : 'on the plan',
                by: '',
                dep: 'Customer',
              })
            for (const x of s.trail.filter(
              (z) => z.closedAt && z.obligationId !== 'record_reasons' && z.obligationId !== 'record_reasons_im'
            ))
              closed.push({
                at: x.closedAt,
                what: x.obligationId === 'owner_tell_customer' ? 'Customer told of the new handover date' : x.title,
                why: '',
                by: `by the ${(ROLE_BY_ID[x.closedBy] || {}).label || x.closedBy}${x.escalatedAt ? ', after escalation' : ''}`,
                dep: 'Us',
              })
            closed.sort((a, b) => b.at - a.at)
            return (
              <>
                <section className="card pad">
                  <div className="eyebrow" style={{ marginBottom: 8 }}>
                    Open issues · {openCount}
                  </div>
                  {openCount === 0 && <span className="none">Nothing open.</span>}
                  {s.roots.map((r) => (
                    <div key={`${r.kind}:${r.id}`} className={`iss ${r.movesHandover ? 'iss--crit' : ''}`}>
                      <div className="iss__t">
                        <b>
                          {r.kind === 'payment'
                            ? `${r.label} unpaid`
                            : r.kind === 'service'
                              ? `${r.label}${r.redo ? ' failed inspection' : ' not done'}`
                              : r.kind === 'customer_task'
                                ? `${r.label} not done`
                                : r.kind === 'readiness'
                                  ? r.label.replace(/^site readiness: /, 'Site readiness missing: ')
                                  : r.kind === 'vendor'
                                    ? `${r.label} not arrived`
                                    : r.kind === 'self'
                                      ? `${r.label} not done`
                                      : r.label}
                        </b>
                        <span className="muted">
                          {' '}
                          · depends on {who(r)}
                          {r.known && r.date ? ` · clears ${fmtD(r.kind === 'service' ? addDays(r.date, -1) : r.date)}` : ' · no date yet'}
                        </span>
                      </div>
                      <div className="small" style={{ marginTop: 4 }}>
                        {scenario(r)}
                      </div>
                      <div className="small muted" style={{ marginTop: 4 }}>
                        {r.soon
                          ? `${r.firstLabel} on ${fmtD(r.firstExpected)} needs it.`
                          : `Holds: ${
                              r.tasks
                                .filter((x) =>
                                  [
                                    'site_measurement',
                                    'design_sign_off',
                                    'ready_to_produce',
                                    'production_start',
                                    'dispatch',
                                    'deliver_at_site',
                                    'installation',
                                    'installation_quality_check',
                                    'handover',
                                  ].includes(x.id)
                                )
                                .map((x) => `${x.label} ${fmtD(x.expected)}`)
                                .join(' · ') || `${r.tasks.length} step${r.tasks.length === 1 ? '' : 's'}`
                            }${r.movesHandover ? ` · handover ${r.handoverDays} day${r.handoverDays === 1 ? '' : 's'} later than planned` : ''}`}
                      </div>
                      {askFor(r)
                        .slice(0, 2)
                        .map((a, k) => (
                          <div key={k} className="small" style={{ marginTop: 4 }}>
                            <b>Next:</b> {a.title} · {ROLE_BY_ID[a.role] ? ROLE_BY_ID[a.role].label : a.role} · due {fmtD(a.due)}
                          </div>
                        ))}
                    </div>
                  ))}
                  {other.length > 0 && (
                    <div className="small muted" style={{ margin: '10px 0 4px' }}>
                      Also open
                    </div>
                  )}
                  {other.map((a, k) => (
                    <div key={k} className="iss iss--line">
                      <span className={`tier tier--${a.tier}`}>{a.tier}</span> {a.text}
                    </div>
                  ))}
                  {spareAsks.length > 0 && (
                    <div className="small muted" style={{ margin: '10px 0 4px' }}>
                      Asked of us
                    </div>
                  )}
                  {spareAsks.map((a, k) => (
                    <div key={k} className="iss iss--line">
                      <span className={`tier tier--${a.tier}`}>{a.tier}</span> {a.title} ·{' '}
                      {ROLE_BY_ID[a.role] ? ROLE_BY_ID[a.role].label : a.role} · due {fmtD(a.due)}
                      {a.reason ? <span className="muted"> · {a.reason}</span> : null}
                    </div>
                  ))}
                </section>
                <section className="card pad">
                  <div className="eyebrow" style={{ marginBottom: 8 }}>
                    Closed issues · {closed.length}
                  </div>
                  {closed.length === 0 ? (
                    <span className="none">Nothing closed yet.</span>
                  ) : (
                    closed.map((c, k) => (
                      <div key={k} className="iss iss--closed">
                        <span className="muted num">{fmtD(c.at)}</span>
                        <div>
                          <b>{c.what}</b>
                          {c.why ? <span> · {c.why}</span> : null}
                          <div className="small muted">
                            {[c.dep ? `depended on: ${String(c.dep).toLowerCase()}` : '', c.by].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </section>
              </>
            )
          })()}
        </div>
      )}

      {cur === 'pre_ob' && stagePreview && (
        <div className="tabpanel">
          <StageV2 stage="pre_ob" />
        </div>
      )}
      {cur === 'design' && stagePreview && (
        <div className="tabpanel">
          <StageV2 stage="design" />
        </div>
      )}
      {cur === 'build' && stagePreview && (
        <div className="tabpanel">
          <StageV2 stage="build" />
        </div>
      )}
      {cur === 'timeline' && (
        <div className="tabpanel">
          <section className="card pad">
            <div className="eyebrow" style={{ marginBottom: 10 }}>
              The journey at a glance
            </div>
            <div className="tl-blocks">
              {blocks.map((b) => {
                const st = b.to.actual ? 'done' : b.from.actual ? 'now' : 'ahead'
                const start = b.from.actual || b.from.expected || b.from.planned,
                  end = b.to.actual || b.to.expected || b.to.planned
                const slip = b.to.planned && end ? diffDays(end, b.to.planned) : 0
                return (
                  <div key={b.id} className={`tl-block tl-block--${st}`}>
                    <div className="tl-block__h">
                      <b>{b.label}</b>
                      <span className={`tabs__state ${st === 'done' ? 'tabs__state--done' : st === 'ahead' ? 'tabs__state--next' : ''}`}>
                        {st}
                      </span>
                    </div>
                    <div className="tl-block__dates num">
                      {fmtD(start)} → {fmtD(end)}
                    </div>
                    <div className="small muted">
                      {b.to.planned
                        ? `planned to end ${fmtD(b.to.planned)}${slip > 0 ? `, ${plural(slip, 'day')} later` : slip < 0 ? `, ${plural(-slip, 'day')} early` : ', on plan'}`
                        : 'plan set at booking'}
                      {b.ph ? ` · ${b.ph.done} of ${b.ph.total} tasks` : ''}
                    </div>
                    <div className="bar">
                      <i style={{ width: `${b.ph && b.ph.total ? (b.ph.done / b.ph.total) * 100 : 0}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
          {!r2pDone && (
            <section className="card pad nudge">
              <div className="eyebrow" style={{ marginBottom: 6 }}>
                The date that matters, and what it takes
              </div>
              <p className="nudge__text">{nudge.text}</p>
              <p className="nudge__sub">{nudge.sub}</p>
            </section>
          )}
          {r2pDone && (
            <details className="fold">
              <summary>
                Task by task <span className="muted">· planned, expected, actual for every step; the delay ledger</span>
              </summary>
              <PlanGraph state={s} todayDate={todayDate} narrow={narrow} />
            </details>
          )}
        </div>
      )}

      {cur === 'cutlist' && <CutList s={s} />}

      {cur === 'photos' && (
        <div className="tabpanel">
          <section className="card pad">
            <div className="eyebrow" style={{ marginBottom: 8 }}>
              Photos from site · {s.photoCount} on the ledger · {s.gallery.length} with bytes on this device; the rest are on the server
            </div>
            <Gallery items={s.gallery} empty="Photos taken from InsitePro appear here. This browser holds none for this home yet." />
          </section>
        </div>
      )}

      {cur === 'bill' &&
        (() => {
          const mg = marginFor(s)
          const b = mg.bill
          if (!b) return null
          const T = b.totals
          const fam = (k) => (k === 'waiting' ? 'Waiting at the factory' : (REASON_FAMILIES[k] || { label: k }).label)
          return (
            <div className="tabpanel">
              <section className="card pad">
                <div className="eyebrow" style={{ marginBottom: 8 }}>
                  The bill · design v{b.designVersion}, quote v{b.quoteVersion}, the version that went through
                  {b.generated
                    ? ' · generated from the scope at typical module sizes, calibrated to the order value, until the catalogue layer carries the design'
                    : ''}
                </div>
                <div className="cust-grid">
                  <div>
                    <div className="eyebrow">List price</div>
                    <b className="num" style={{ fontSize: 22 }}>
                      {inr(T.list)}
                    </b>
                    <div className="small muted">before discount, ex GST</div>
                  </div>
                  <div>
                    <div className="eyebrow">Discount</div>
                    <b className="num" style={{ fontSize: 22 }}>
                      {inr(T.discount)}
                    </b>
                    <div className="small muted">by category, {Math.round((T.discount / T.list) * 100)}% overall</div>
                  </div>
                  <div>
                    <div className="eyebrow">Customer pays</div>
                    <b className="num" style={{ fontSize: 22 }}>
                      {inr(T.payable)}
                    </b>
                    <div className="small muted">
                      {inr(T.price)} + fee {inr(T.pdmf)} = {inr(T.subtotal)} ex GST, the order value; + GST {inr(T.gst)}
                    </div>
                  </div>
                  <div>
                    <div className="eyebrow">Our planned cost</div>
                    <b className="num" style={{ fontSize: 22 }}>
                      {inr(T.cost)}
                    </b>
                    <div className="small muted">material, hardware, labour, logistics, install, vendors</div>
                  </div>
                </div>
                <div className="cust-grid" style={{ marginTop: 10 }}>
                  <div>
                    <div className="eyebrow">Planned margin</div>
                    <b className="num" style={{ fontSize: 22 }}>
                      {inr(T.plannedMargin)}
                    </b>
                    <div className="small muted">
                      {T.plannedMarginPct}% of {inr(T.subtotal)} ex GST
                    </div>
                  </div>
                  <div>
                    <div className="eyebrow">Cost of what went wrong</div>
                    <b className={`num ${mg.unplanned ? 't-risk' : ''}`} style={{ fontSize: 22 }}>
                      {inr(mg.unplanned)}
                    </b>
                    <div className="small muted">
                      {Object.entries(mg.byCause)
                        .sort((a, c) => c[1] - a[1])
                        .map(([k, v]) => `${fam(k)} ${inr(v)}`)
                        .join(' · ') || 'nothing yet'}
                    </div>
                  </div>
                  <div>
                    <div className="eyebrow">Realised margin</div>
                    <b className="num" style={{ fontSize: 22 }}>
                      {inr(mg.realisedMargin)}
                    </b>
                    <div className="small muted">
                      {mg.realisedMarginPct}% · {mg.erosionPct}% of the planned margin gone
                    </div>
                  </div>
                  <div>
                    <div className="eyebrow">Two buckets</div>
                    <b className="num" style={{ fontSize: 15 }}>
                      Woodwork {inr(T.woodwork)}
                    </b>
                    <div className="small muted">Decor and services {inr(T.decor)}, the way the milestones split</div>
                  </div>
                </div>
              </section>
              {b.rooms.map((r) => (
                <section key={r.room} className="card pad">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
                    <h3 style={{ margin: 0 }}>{r.room}</h3>
                    <span className="muted num">
                      list {inr(r.list)} · customer {inr(r.price)} · our cost {inr(r.cost)} · margin{' '}
                      {r.price ? Math.round(((r.price - r.cost) / r.price) * 100) : 0}%
                    </span>
                  </div>
                  <table className="dist" style={{ marginTop: 8 }}>
                    <thead>
                      <tr>
                        <th>Line item</th>
                        <th>Material and finish</th>
                        <th>Dimensions</th>
                        <th className="r">List</th>
                        <th className="r">Disc.</th>
                        <th className="r">Customer</th>
                        <th className="r">Our cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.lines.map((l) => (
                        <tr key={l.id}>
                          <td>
                            <b>{l.kind === 'module' ? l.label.replace(/,.*$/, '') : l.label}</b>{' '}
                            <span className="muted small">
                              {l.id}
                              {l.note ? ` · ${l.note}` : ''}
                              {l.vendor ? ` · ${l.vendor}` : ''}
                            </span>
                          </td>
                          <td className="small">
                            {l.kind === 'module'
                              ? `${l.carcass.replace(/_/g, ' ')} carcass · ${l.finish.replace(/_/g, ' ')} shutters · ${l.handles} handles`
                              : l.category.replace(/_/g, ' ')}
                          </td>
                          <td className="num small">{l.kind === 'module' ? `${l.w} × ${l.h} × ${l.d}` : `${l.qty} ${l.unit}`}</td>
                          <td className="r num">{inr(l.list)}</td>
                          <td className="r num">{Math.round(l.discountPct * 100)}%</td>
                          <td className="r num">{inr(l.price)}</td>
                          <td className="r num muted">{inr(l.cost.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              ))}
              <div className="why__grid">
                <section className="card pad">
                  <div className="eyebrow" style={{ marginBottom: 8 }}>
                    Cut list, summarised
                  </div>
                  <div className="small">
                    {b.cut.modules} modules · {b.cut.panels} panels · {b.cut.carcassSqft} sq ft of carcass board · {b.cut.frontSqft} sq ft
                    of fronts · {b.cut.bandMetres} m of edge band · {b.cut.hinges} hinges · {b.cut.drawers} drawer boxes · {b.cut.handles}{' '}
                    handles · {b.cut.volumeM3} m³ packed. The panel‑level cut list is the factory file; this is what it adds up to.
                  </div>
                </section>
                <section className="card pad">
                  <div className="eyebrow" style={{ marginBottom: 8 }}>
                    What went wrong, in rupees
                  </div>
                  {mg.events.length === 0 && !mg.waitingCost ? (
                    <span className="none">Nothing unplanned.</span>
                  ) : (
                    <>
                      {mg.events.map((c) => (
                        <div key={c.eid} className="doc">
                          <span>
                            {c.what}{' '}
                            <small className="muted">
                              {fmtD(c.at)}
                              {c.lineId ? ` · ${c.lineId}` : ''} · {c.familyLabel || 'unexplained'}:{' '}
                              {c.reasonId ? c.reasonId.split('.')[1].replace(/_/g, ' ') : ''} ·{' '}
                              {ATTRIBUTIONS[c.attribution] || c.attribution}
                              {c.party ? ` · caused by ${(PARTIES[c.party] || { label: c.party }).label}` : ''}
                              {c.recovered ? ` · ${inr(c.recovered)} debited to the vendor` : ''}
                            </small>
                          </span>
                          <span className="num t-risk">{inr(c.amount)}</span>
                        </div>
                      ))}
                      {mg.waitingCost > 0 && (
                        <div className="doc">
                          <span>
                            Material waiting at the factory{' '}
                            <small className="muted">
                              {s.waiting.materialIdleDays} days · storage on {b.cut.volumeM3} m³ · never a factory delay
                            </small>
                          </span>
                          <span className="num t-risk">{inr(mg.waitingCost)}</span>
                        </div>
                      )}
                    </>
                  )}
                </section>
              </div>
              <details className="fold">
                <summary>
                  Rate card <span className="muted">· {RATE_CARD.version} · every rate assumed until finance ratifies it</span>
                </summary>
                <div className="small" style={{ marginTop: 8 }}>
                  Board per sq ft:{' '}
                  {Object.entries(RATE_CARD.board)
                    .map(([k, v]) => `${k.replace(/_/g, ' ')} ₹${v}`)
                    .join(', ')}
                  . Finish per sq ft:{' '}
                  {Object.entries(RATE_CARD.finish)
                    .map(([k, v]) => `${k.replace(/_/g, ' ')} ₹${v}`)
                    .join(', ')}
                  . Hardware:{' '}
                  {Object.entries(RATE_CARD.hardware)
                    .map(([k, v]) => `${k.replace(/_/g, ' ')} ₹${v}`)
                    .join(', ')}
                  . Labour ₹{RATE_CARD.labourPerMinute}/min, packing ₹{RATE_CARD.packingPerModule}/module, logistics ₹
                  {RATE_CARD.logisticsPerM3PerLeg}/m³/leg, install ₹{RATE_CARD.installPerModule}/module, crew day ₹{RATE_CARD.crewDay}, QC
                  day ₹{RATE_CARD.qcDay}, storage ₹{RATE_CARD.storagePerM3PerDay}/m³/day. List = cost × {RATE_CARD.listMultiplier.modular}{' '}
                  for modular, then the category discount; fee {RATE_CARD.designFee.pct * 100}% of the pre‑discount value, at most ₹{(RATE_CARD.designFee.cap / 1e5).toFixed(0)}L, GST{' '}
                  {RATE_CARD.gstPct * 100}%.
                </div>
              </details>
            </div>
          )
        })()}
      {cur === 'payments' && (
        <div className="tabpanel">
          <section className="card spine2">
            <div className="spine2__head">
              <span className="tl__title">Payment schedule</span>
              <span className="muted num">
                {showMoney
                  ? `${inr(s.money.paid)} of ${inr(s.value)} collected · ${s.money.collectedPct}%`
                  : `${s.milestones.filter((m) => m.paid).length} of ${s.milestones.length} tranches cleared`}
              </span>
            </div>
            <div className="steps steps--5">
              {s.milestones.map((m) => {
                const trig = s.tasks[m.triggerTask]
                const done = m.paid
                const now = !done && trig && trig.status !== 'done' && s.milestones.filter((x) => !x.paid)[0] === m
                return (
                  <div key={m.id} className={`step ${done ? 'step--done' : now ? 'step--now' : ''}`}>
                    <span className="step__code">{m.pct}%</span>
                    <span className="step__lbl">{m.label.replace(/,.*$/, '')}</span>
                    <span className="step__date">
                      <Money m={m} />
                    </span>
                  </div>
                )
              })}
            </div>
            {showMoney && (
              <div className="bar">
                <i style={{ width: `${s.money.collectedPct}%` }} />
              </div>
            )}
          </section>
          <section className="card">
            <table className="ledger">
              <thead>
                <tr>
                  <th>Tranche</th>
                  <th>Triggered by</th>
                  {showMoney && <th className="r">Due</th>}
                  <th>Link</th>
                  <th>Paid</th>
                </tr>
              </thead>
              <tbody>
                {s.milestones.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <b>{m.label}</b>
                    </td>
                    <td className="muted">
                      {TASK_BY_ID[m.triggerTask] ? TASK_BY_ID[m.triggerTask].label : m.triggerTask}
                      {m.gatesTask ? ` · threshold for ${TASK_BY_ID[m.gatesTask].label}` : ''}
                    </td>
                    {showMoney && <td className="r num">{inr(m.amountDue)}</td>}
                    <td>
                      {m.linkSentAt ? <span className="num">sent {fmtD(m.linkSentAt)}</span> : <span className="muted">not sent</span>}
                    </td>
                    <td>
                      {m.paid ? (
                        <span className="t-ok num">
                          {showMoney ? `${inr(m.paidAmount)} · ` : ''}
                          {fmtD(m.paidAt)}
                        </span>
                      ) : (
                        <span className="muted">unpaid</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="pad-h btnrow">
              {can('send_link') && (
                <button className="btn btn--sm" onClick={() => openEdit('send_link')}>
                  Trigger a payment link
                </button>
              )}
              {can('record_payment') && (
                <button className="btn btn--sm btn--quiet" onClick={() => openEdit('record_payment')}>
                  Record a payment received
                </button>
              )}
              {!can('send_link') && !can('record_payment') && (
                <span className="small muted">
                  Payment links are triggered by the order desk
                  {money === 'own_tranches' ? ', or by the designer for the pre‑production tranche' : ''}.
                </span>
              )}
            </div>
          </section>
          {showMoney && s.payments.length > 0 && (
            <section className="card pad">
              <div className="eyebrow" style={{ marginBottom: 6 }}>
                Payments received
              </div>
              {s.payments.map((p, i) => (
                <div key={i} className="doc">
                  <span>{(s.milestones.find((m) => m.id === p.milestoneId) || { label: p.milestoneId }).label}</span>
                  <span className="num">
                    {inr(p.amount)} · {p.method || 'method not recorded'} · {fmtD(p.at)}
                  </span>
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {cur === 'comms' && (
        <div className="tabpanel">
          <section className="card pad">
            <div className="eyebrow" style={{ marginBottom: 6 }}>
              Communication log
            </div>
            <div className="small muted" style={{ marginBottom: 10 }}>
              {comms.filter((c) => c.kind === 'session').length} recorded sessions · {s.contacts.length} calls or visits,{' '}
              {s.contacts.filter((c) => c.recorded).length} recorded · {s.messages.length} in the Google Space · {s.notified.length} system
              messages · last contact {s.touch.last ? fmtD(s.touch.last.at) : 'none'} · next{' '}
              {s.touch.next ? `${fmtD(s.touch.next.at)}, ${s.touch.next.about}` : 'not planned'}
            </div>
            {comms.length === 0 ? (
              <span className="none">Nothing yet.</span>
            ) : (
              <ul className="sent__items sent__items--plain">
                {comms.map((c, i) => (
                  <li key={i}>
                    <span className="muted num">{fmtD(c.at)}</span>
                    <span>
                      <span
                        className={`tag ${c.kind === 'system' ? '' : c.kind === 'call' || c.kind === 'session' ? 'tag--ex' : ''}`}
                        style={{ marginLeft: 0, marginRight: 8 }}>
                        {c.kind === 'system' ? c.channel : c.kind === 'space' ? 'Space' : c.kind === 'session' ? c.label : 'Call'}
                      </span>
                      {c.kind !== 'system' && <span className="muted small">{c.channel} · </span>}
                      {canSeeConvo || c.kind === 'system' ? c.text : <span className="muted">hidden for this role</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="btnrow">
              {can('post_message') && (
                <button className="btn btn--xs" onClick={() => openEdit('post_message')}>
                  Post to the Space
                </button>
              )}
              {can('record_contact') && (
                <button className="btn btn--xs" onClick={() => openEdit('record_contact')}>
                  Record a call
                </button>
              )}
              {can('plan_touch') && (
                <button className="btn btn--xs" onClick={() => openEdit('plan_touch')}>
                  Plan the next contact
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {cur === 'conversations' && <Conversations s={s} canSee={canSeeConvo} />}
      {cur === 'memory' && <Memory s={s} canSee={canSeeConvo} />}

      {cur === 'trail' &&
        (() => {
          const all = trailOf(s)
          const counts = {}
          for (const x of all) counts[x.app] = (counts[x.app] || 0) + 1
          const rows = trailApp ? all.filter((x) => x.app === trailApp) : all
          const byDay = []
          for (const x of rows.slice().reverse()) {
            const k = fmtDayYear(x.e.at)
            if (!byDay.length || byDay[byDay.length - 1].k !== k) byDay.push({ k, list: [] })
            byDay[byDay.length - 1].list.push(x)
          }
          return (
            <div className="tabpanel">
              <section className="card pad">
                <div className="eyebrow" style={{ marginBottom: 8 }}>
                  Everything on this home, newest first · {all.length} events from {Object.keys(counts).length} apps
                </div>
                <div className="trail__apps">
                  <button type="button" className={`count ${!trailApp ? 'is-on' : ''}`} onClick={() => setTrailApp(null)}>
                    All <b>{all.length}</b>
                  </button>
                  {APP_ORDER.filter((k) => counts[k]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      className={`count trail__chip ${trailApp === k ? 'is-on' : ''}`}
                      style={{ '--hue': APPS[k].hue }}
                      onClick={() => setTrailApp(trailApp === k ? null : k)}>
                      {APPS[k].label} <b>{counts[k]}</b>
                    </button>
                  ))}
                </div>
                {byDay.map((g) => (
                  <div key={g.k} className="trail__day">
                    <div className="trail__h">{g.k}</div>
                    {g.list.map((x) => (
                      <div key={x.e.id} className="trail__row">
                        <span className="trail__app" style={{ '--hue': APPS[x.app].hue }}>
                          {APPS[x.app].short}
                        </span>
                        <span className="trail__t num">{new Date(x.e.at).toTimeString().slice(0, 5)}</span>
                        <span>{x.line}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </section>
            </div>
          )
        })()}

      {cur === 'files' && (
        <div className="tabpanel">
          <HomeFiles files={s.artefacts.files || []} money={showMoney} s={s} />
          <section className="card pad">
            <div className="eyebrow" style={{ marginBottom: 6 }}>
              Pre‑OB
            </div>
            {s.artefacts.designs
              .filter((d) => !s.bookedAt || d.at <= s.bookedAt)
              .map((d) => fileRow(`Design v${d.version} · 3D presentation`, `SpaceCraft · ${d.note || 'generated'}`, d.at))}
            {s.artefacts.quotes
              .filter((q) => !s.bookedAt || q.at <= s.bookedAt)
              .map((q) =>
                fileRow(
                  `Quote v${q.version}${s.quoteUsed === q.version ? ' (used)' : ''}`,
                  `${q.status}${showMoney ? ` · ${inr(q.value)}` : ''}`,
                  q.at,
                  s.quoteUsed === q.version ? 't-ok' : 'muted'
                )
              )}
            {!s.artefacts.quotes.length && <span className="none">No quote yet.</span>}
          </section>
          <section className="card pad">
            <div className="eyebrow" style={{ marginBottom: 6 }}>
              OB to R2P
            </div>
            {!s.bookedAt ? (
              <span className="none">Appears once the order is booked.</span>
            ) : (
              <>
                {s.artefacts.designs
                  .filter((d) => d.at > s.bookedAt)
                  .map((d) => fileRow(`Design v${d.version}`, `SpaceCraft · ${d.note || 'revised'}`, d.at))}
                {s.artefacts.quotes
                  .filter((q) => q.at > s.bookedAt)
                  .map((q) =>
                    fileRow(
                      `Quote v${q.version}${s.quoteUsed === q.version ? ' (price version in use)' : ''}`,
                      `${q.status}${showMoney ? ` · ${inr(q.value)}` : ''}`,
                      q.at,
                      s.quoteUsed === q.version ? 't-ok' : 'muted'
                    )
                  )}
                {s.artefacts.drawings.map((d) =>
                  fileRow(
                    `${d.set === 'first_cut_2d' ? 'First‑cut 2D' : 'Final 2D'} v${d.version}`,
                    `${d.status}${d.reason ? ` · ${d.reason}` : ''}`,
                    d.statusAt || d.at,
                    d.status === 'approved' ? 't-ok' : d.status === 'rejected' ? 't-breach' : 'muted'
                  )
                )}
                {fileRow(
                  'Material and process deck',
                  s.materialDeckAcceptedAt ? 'accepted by the customer' : 'not yet accepted',
                  s.materialDeckAcceptedAt,
                  s.materialDeckAcceptedAt ? 't-ok' : 'muted'
                )}
                {fileRow(
                  'Works contract',
                  s.tasks.works_contract_sign_off.actual ? 'signed' : 'not yet signed',
                  s.tasks.works_contract_sign_off.actual,
                  s.tasks.works_contract_sign_off.actual ? 't-ok' : 'muted'
                )}
              </>
            )}
          </section>
          <section className="card pad">
            <div className="eyebrow" style={{ marginBottom: 6 }}>
              R2P to delivery
            </div>
            {!r2pDone ? (
              <span className="none">Appears once the order reaches Ready to Produce.</span>
            ) : (
              <>
                {s.artefacts.boms.map((b) =>
                  fileRow(
                    `BOM ${b.version} · ${b.source}${b.designVersion ? ` · from design v${b.designVersion}` : ''}`,
                    b.synced ? `synced to SAP` : b.fileStatus,
                    b.synced ? b.synced.at : b.at,
                    b.synced ? 't-ok' : 'muted'
                  )
                )}
                {s.artefacts.factoryFiles.map((f) =>
                  fileRow(
                    `${f.type.replace(/_/g, ' ')} · ${f.records} records`,
                    `SpaceCraft ${f.scRef}${f.sapRef ? ` · SAP ${f.sapRef}` : ''}`,
                    f.at
                  )
                )}
                {s.readiness.fields.sitePhotos && fileRow('Site photos', s.readiness.fields.sitePhotos, s.readiness.updatedAt)}
                {fileRow(
                  'Installation QC report',
                  s.tasks.installation_quality_check.actual ? 'filed' : 'after the quality check',
                  s.tasks.installation_quality_check.actual
                )}
                {fileRow('Handover sign‑off', s.after.signedAt ? 'signed' : 'at handover', s.after.signedAt)}
                {fileRow(
                  'Warranty',
                  s.after.warranty ? `${s.after.warranty.years} years` : 'issued at handover',
                  s.after.warranty && s.after.warranty.at
                )}
              </>
            )}
          </section>
        </div>
      )}

      {cur === 'customer' && (
        <div className="tabpanel">
          <section className="card pad">
            <div className="cust-grid">
              <div>
                <div className="eyebrow">Conversations logged</div>
                <b className="num" style={{ fontSize: 26 }}>
                  {s.transcripts.length + s.contacts.length + s.messages.filter((m) => m.speakerRole === 'customer').length}
                </b>
                <div className="small muted">
                  {s.transcripts.length} sessions transcribed · {s.contacts.length} calls ·{' '}
                  {s.messages.filter((m) => m.speakerRole === 'customer').length} messages from them
                </div>
              </div>
              <div>
                <div className="eyebrow">Time spoken</div>
                <b className="num" style={{ fontSize: 26 }}>
                  {minutes ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : '·'}
                </b>
                <div className="small muted">
                  {s.voice.captured} of {s.voice.sessions} sessions captured
                  {s.voice.unrecorded
                    ? ` · ${s.voice.unrecorded} call${s.voice.unrecorded === 1 ? '' : 's'} not recorded`
                    : ' · every call recorded'}
                </div>
              </div>
              <div>
                <div className="eyebrow">Current sentiment</div>
                <b style={{ fontSize: 20 }}>{s.pulse.latest ? MOOD_BY_ID[s.pulse.latest].label : 'not recorded'}</b>
                <div className="small muted">
                  {s.pulse.latest ? `${s.pulse.trend} · heard ${fmtD(s.pulse.latestAt)}` : 'record a call to set it'}
                </div>
              </div>
              <div>
                <div className="eyebrow">Contact</div>
                <b style={{ fontSize: 15 }}>{s.touch.last ? `Last ${fmtD(s.touch.last.at)}` : 'None'}</b>
                <div className="small muted">
                  {s.touch.next ? `Next ${fmtD(s.touch.next.at)} · ${s.touch.next.about}` : 'nothing planned next'}
                </div>
              </div>
            </div>
          </section>
          <section className="card pad">
            <div className="eyebrow" style={{ marginBottom: 8 }}>
              Persona
            </div>
            {s.persona ? (
              <div className="persona">
                <KV k="Budget">{s.persona.budget}</KV>
                <KV k="Style">{s.persona.style}</KV>
                <KV k="Must have">{(s.persona.mustHave || []).join(', ')}</KV>
                <KV k="Avoid">{(s.persona.avoid || []).join(', ')}</KV>
                <KV k="Household">{s.persona.household}</KV>
              </div>
            ) : (
              <span className="none">No persona yet; it is extracted from the first captured sessions.</span>
            )}
            <div className="chips" style={{ marginTop: 8 }}>
              {s.tags.map((t) => (
                <span key={t} className="chip chip--tag">
                  {ORDER_TAGS[t] || t}
                </span>
              ))}
              {s.dateDriver && s.dateDriver.by && (
                <span className="chip chip--tag">
                  {s.dateDriver.label} {fmtD(s.dateDriver.by)}
                </span>
              )}
              {s.constraints && (
                <span className="chip chip--tag">
                  {s.constraints.occupied ? 'Occupied while we work' : 'Vacant while we work'}
                  {s.constraints.workHours ? ` · ${s.constraints.workHours}` : ''}
                </span>
              )}
            </div>
            {s.promise.current && (
              <div className="small muted" style={{ marginTop: 8 }}>
                Told handover {fmtD(s.promise.current.date)} on {fmtD(s.promise.current.at)}
                {s.promise.stale ? `; we now expect ${fmtD(s.handover.expected)} and they have not been told` : '; holds'}.
              </div>
            )}
          </section>
          <section className="card pad">
            <div className="eyebrow" style={{ marginBottom: 8 }}>
              What they said, by conversation
            </div>
            {episodes.length === 0 ? (
              <span className="none">Nothing captured yet.</span>
            ) : (
              episodes.map((e, i) => (
                <div key={i} className="msg">
                  <span className="muted">
                    {fmtD(e.at)} · {e.label}
                    {e.mood ? ` · ${e.mood}` : ''}
                  </span>
                  {canSeeConvo ? <div>“{e.text}”</div> : <div className="muted">excerpt hidden for this role</div>}
                  {e.themes && e.themes.length > 0 && <div className="small muted">{e.themes.join(' · ')}</div>}
                </div>
              ))
            )}
          </section>
          {s.commitments.length > 0 && (
            <section className="card pad">
              <div className="eyebrow" style={{ marginBottom: 8 }}>
                What we said out loud, and whether it held
              </div>
              {s.commitments.map((c, i) => (
                <div
                  key={i}
                  className={`line ${c.status === 'at_risk' || c.status === 'missed' ? 'line--warn' : ''}`}
                  style={{ fontSize: 12 }}>
                  <b>
                    {(ROLE_BY_ID[c.byRole] || {}).label || c.byRole} said {c.by ? fmtD(c.by) : ''}
                  </b>{' '}
                  for {c.taskId && TASK_BY_ID[c.taskId] ? TASK_BY_ID[c.taskId].label : c.what} on {fmtD(c.at)} ·{' '}
                  {c.status === 'at_risk'
                    ? `now expected ${fmtD(s.tasks[c.taskId].expected)}`
                    : c.status === 'missed'
                      ? `done ${fmtD(s.tasks[c.taskId].actual)}`
                      : (c.status || 'heard').replace('_', ' ')}
                </div>
              ))}
            </section>
          )}
          {(s.decisions.length > 0 || s.expectations.length > 0) && (
            <section className="card pad">
              <div className="eyebrow" style={{ marginBottom: 8 }}>
                Decided, and asked for
              </div>
              {s.expectations.map((x, i) => (
                <div key={'x' + i} className={`todo ${x.status === 'open' ? 'todo--warn' : ''}`} style={{ fontWeight: 400 }}>
                  <b>{x.topic}:</b> {x.now} ·{' '}
                  {x.status === 'open'
                    ? `open ${x.openDays} days, needs ${EXPECTATION_IMPACTS[x.impact] || x.impact}`
                    : `reflected in ${x.reflectedBy}`}
                </div>
              ))}
              {s.decisions.map((d, i) => (
                <div key={i} className="decision">
                  <b>
                    {d.topic}: {d.chosen}
                  </b>
                  <span className="muted">
                    {d.reason}
                    {d.alternatives.length ? ` · not ${d.alternatives.join(', ')}` : ''} ·{' '}
                    {d.byRole === 'customer' ? 'their call' : (ROLE_BY_ID[d.byRole] || {}).label || d.byRole}
                    {d.quoteVersion ? ` · v${d.quoteVersion}` : ''}
                  </span>
                </div>
              ))}
            </section>
          )}
          {s.rooms.length > 0 && (
            <section className="card pad">
              <div className="eyebrow" style={{ marginBottom: 8 }}>
                Their home, room by room
              </div>
              <div className="rooms" style={{ marginTop: 0, paddingTop: 0, borderTop: 0 }}>
                {s.rooms.map((r) => (
                  <div key={r.room} className="room">
                    <div className="room__name">{r.room}</div>
                    {r.items.map((it) => (
                      <div key={it.id} className="room__it" title={it.label}>
                        <span>{it.label.replace(/,.*$/, '')}</span>
                        <span className={`st st--${it.state}`}>{it.stateLabel}</span>
                      </div>
                    ))}
                    {(s.design.rooms.find((dr) => dr.room === r.room) || { modules: [] }).modules.slice(0, 4).map((m, i) => (
                      <div key={'m' + i} className="room__mod">
                        {m.qty > 1 ? `${m.qty}× ` : ''}
                        {m.label}
                        {m.finishLabel ? ` · ${m.finishLabel}${m.finishFrom === 'catalogue default' ? ' (catalogue default)' : ''}` : ''}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      <EditChooser
        open={chooser}
        state={s}
        scope={scope}
        onClose={() => setChooser(false)}
        onPick={(aid) => {
          setChooser(false)
          openEdit(aid)
        }}
      />
      <EditDrawer
        open={!!edit}
        actionId={edit ? edit.actionId : null}
        prefill={edit ? edit.prefill : null}
        state={s}
        scope={scope}
        onClose={() => setEdit(null)}
        onDone={onDone}
      />
      {toast && (
        <div className="toast" role="status">
          <b>Recorded</b> <code>{toast.event.type}</code> as <span className="num">{toast.event.id}</span>.
          {toast.changed.length ? <> Then: {toast.changed.join(' · ')}.</> : ' Nothing derived changed.'}
          <button className="iconbtn" onClick={() => setToast(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
    </div>
  )
}

function Lens({ h, children }) {
  return (
    <div className="lens">
      <h4>{h}</h4>
      {children}
    </div>
  )
}
function Person({ x }) {
  return (
    <div className={`person ${x.person ? '' : 'unassigned'}`}>
      <span className="avatar">
        {x.person
          ? x.person.name
              .split(' ')
              .map((w) => w[0])
              .join('')
              .slice(0, 2)
          : '·'}
      </span>
      <span>
        {x.person ? x.person.name : <span className="muted">Unassigned</span>}
        <small>
          {x.role.label}
          {x.person && x.person.handoffs ? ` · since ${fmtD(x.person.since)}` : ''}
        </small>
      </span>
    </div>
  )
}
function KV({ k, children }) {
  return (
    <div className="kv">
      <span className="k">{k}</span>
      <span className="v">{children}</span>
    </div>
  )
}
function Row({ l, p, a, cls }) {
  return (
    <div className="drow">
      <span className="lbl">{l}</span>
      <span className="p">{p || ''}</span>
      <span className={`a ${cls || ''}`}>{a}</span>
    </div>
  )
}

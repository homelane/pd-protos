import { useState, useMemo, useEffect } from 'react'
import { initDb, modelToday, scopedStates, getOrderSync, connectLedger, LEDGER } from '../lib/api.js'
import { scopeFor } from '../lib/scope.js'
import { useReplay, replayLabel } from '../lib/replay.js'
import { IpSheet } from '../insitepro/IpSheet.jsx'
import { jobsForVendor, vendorsWithJobs, woSteps } from '../model/workorders.js'
import { unitsOf } from '../data/bom.js'
import { fmtD } from '../model/rules.js'
import { diffDays } from '../lib/dates.js'

// The vendor app (PD, 16 Oct 2026): HomeLane Partner, the phone app of a partner firm (an installation crew firm, a
// false ceiling or electrical contractor, a countertop fabricator, a supplier). Built from the leadership deck's mock.
// A firm sees its work orders and nothing else of the home: no phone number, no money but its own, no conversations;
// it calls the PM. The job runs in the order the work order sets: accept the purchase order, name the crew, confirm
// the start, check in at the site and prove each day with photos, say the work is done; the PM checks it on site and
// the payment follows on its own. The crew's loose ends (parts raised from site, snags) come to the installation
// crew here too. Same ledger, same doors as InsitePro: every step is an event (edits.js wo_*).
const VN_T = {
  en: {
    today: 'Today',
    jobs: 'Jobs',
    money: 'Money',
    none: 'Nothing for your crew today.',
    now: 'Now',
    soon: 'Next 3 days',
    later: 'Later',
    open: 'Open',
    back: 'Back',
    po: 'Purchase order',
    days: (n) => `${n} day${n === 1 ? '' : 's'}`,
    from: 'from',
    theJob: 'The job',
    site: 'The site',
    scope: 'What the work order covers',
    units: 'The units',
    crewTasks: 'Also on your crew',
    pm: 'Project manager',
    callPm: 'Call the PM',
    onSite: 'At the site today',
    notOnSite: 'Not at the site today',
    overdue: 'overdue',
    todayL: 'today',
    tomorrow: 'tomorrow',
    paid: 'Paid',
    due: 'Due on the PM’s sign-off',
    working: 'In progress',
    rated: 'Rated by the PM',
    group: { new: 'New work orders', coming: 'Coming up', site: 'On site', waiting: 'Waiting for the PM', done: 'Done' },
    assumed: 'prototype: rate card amounts, assumed',
    lookingBack: 'Looking back',
    readOnly: 'read only',
    backToday: 'Back to today',
    // the form sheet's words (IpSheet)
    done: 'Done',
    notYet: 'Not yet',
    needed: 'needed',
    locOff: 'Turn on location to check in',
    notAtSite: 'Not at the site',
    atSite: 'At the site',
    simulated: 'prototype: location simulated',
    photoFail: 'Could not save the photo',
    saving: 'Saving…',
    photosL: 'photos · take more',
    takePhoto: 'Take photo',
    confirm: 'Nothing more to fill. Save to record it.',
    more: 'More',
    cancel: 'Cancel',
    save: 'Save',
    locating: 'Finding your location…',
  },
  hi: {
    today: 'आज',
    jobs: 'काम',
    money: 'पैसे',
    none: 'आज आपकी टीम के लिए कोई काम नहीं।',
    now: 'अभी',
    soon: 'अगले 3 दिन',
    later: 'बाद में',
    open: 'खोलें',
    back: 'वापस',
    po: 'परचेज़ ऑर्डर',
    days: (n) => `${n} दिन`,
    from: 'से',
    theJob: 'काम',
    site: 'साइट',
    scope: 'वर्क ऑर्डर में क्या है',
    units: 'यूनिट',
    crewTasks: 'टीम के और काम',
    pm: 'प्रोजेक्ट मैनेजर',
    callPm: 'PM को कॉल करें',
    onSite: 'आज साइट पर',
    notOnSite: 'आज साइट पर नहीं',
    overdue: 'देर',
    todayL: 'आज',
    tomorrow: 'कल',
    paid: 'मिल गया',
    due: 'PM के साइन‑ऑफ पर',
    working: 'चल रहा',
    rated: 'PM की रेटिंग',
    group: { new: 'नए वर्क ऑर्डर', coming: 'आने वाले', site: 'साइट पर', waiting: 'PM की जाँच बाकी', done: 'हो गए' },
    assumed: 'प्रोटोटाइप: अनुमानित रेट',
    lookingBack: 'पीछे देख रहे हैं',
    readOnly: 'सिर्फ़ देखें',
    backToday: 'आज पर लौटें',
    done: 'हो गया',
    notYet: 'अभी नहीं',
    needed: 'ज़रूरी',
    locOff: 'चेक‑इन के लिए लोकेशन ऑन करें',
    notAtSite: 'साइट पर नहीं',
    atSite: 'साइट पर',
    simulated: 'प्रोटोटाइप: लोकेशन नकली',
    photoFail: 'फोटो सेव नहीं हुई',
    saving: 'सेव हो रहा…',
    photosL: 'फोटो · और लें',
    takePhoto: 'फोटो लें',
    confirm: 'और कुछ नहीं भरना। सेव करें।',
    more: 'और',
    cancel: 'रद्द',
    save: 'सेव',
    locating: 'लोकेशन ढूंढ रहे हैं…',
  },
}
// the button for each step, in the crew's words
const VN_VERB = {
  wo_accept: 'Accept',
  wo_crew: 'Name the crew',
  wo_schedule: 'Confirm date',
  wo_day: 'Check in',
  wo_done: 'Work done',
  wo_snag_fixed: 'Fixed',
  wo_item_fitted: 'Fitted',
  wo_dispatch: 'Dispatched',
}
const VN_KIND = {
  installation: 'Modular installation',
  false_ceiling: 'False ceiling',
  electrical: 'Electrical',
  fixtures: 'Light fixtures',
  painting: 'Painting',
  countertop: 'Countertops',
  civil: 'Civil work',
  supply: 'Supply to site',
}
const vnRs = (n) => (n == null ? '·' : `₹${Math.round(n).toLocaleString('en-IN')}`)
const vnInitials = (name) =>
  String(name || '?')
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')
const vnGroup = (j) =>
  j.kind === 'supply'
    ? j.completedAt
      ? 'done'
      : j.startedAt
        ? 'site'
        : 'coming'
    : j.stage === 'raised'
      ? 'new'
      : ['accepted', 'crew', 'scheduled'].includes(j.stage)
        ? 'coming'
        : ['on_site', 'redo'].includes(j.stage)
          ? 'site'
          : j.stage === 'completed'
            ? 'waiting'
            : 'done'
const vnDue = (due, today, T) => {
  if (!due) return ''
  const d = diffDays(due, today)
  return d < 0 ? `${T.overdue} · ${fmtD(due)}` : d === 0 ? T.todayL : d === 1 ? T.tomorrow : fmtD(due)
}
const vnHref = (j) => `#/job/${encodeURIComponent(j.home.id)}/${encodeURIComponent(j.id)}`
// what the firm has to do: each work order's next step when it is the firm's, and the crew's loose ends
function vnToDo(jobs, today) {
  const out = []
  for (const j of jobs) {
    if (j.next && j.next.who === 'vendor' && j.next.action)
      out.push({
        key: `${j.home.id}-${j.id}`,
        title: j.next.what,
        verb: VN_VERB[j.next.action] || 'Do',
        action: j.next.action,
        prefill: j.kind === 'supply' ? { itemId: j.itemId } : { id: j.id },
        due: j.next.due,
        job: j,
        onSite: j.next.action === 'wo_day' || j.next.action === 'wo_done',
      })
    for (const t of j.tasks || [])
      if (t.who === 'vendor' && t.action)
        out.push({
          key: `${j.home.id}-${j.id}-${t.kind}-${t.id}`,
          title: t.what,
          verb: VN_VERB[t.action] || 'Do',
          action: t.action,
          prefill: t.kind === 'snag' ? { snagId: t.id } : { id: t.id },
          due: t.due,
          job: j,
          onSite: true,
        })
  }
  const band = (x) => (!x.due || diffDays(x.due, today) <= 0 ? 'now' : diffDays(x.due, today) <= 3 ? 'soon' : 'later')
  return out.map((x) => ({ ...x, band: band(x) })).sort((a, b) => (a.due || 0) - (b.due || 0))
}
function useVnHash() {
  const [h, setH] = useState(window.location.hash || '#/')
  useEffect(() => {
    const on = () => {
      setH(window.location.hash || '#/')
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const parts = h.replace(/^#\/?/, '').split('/').map(decodeURIComponent)
  return { path: parts[0] || 'today', a: parts[1] || null, b: parts[2] || null }
}

export default function VendorApp() {
  useMemo(() => initDb(), [])
  const [tick, setTick] = useState(0)
  const bump = () => setTick((t) => t + 1)
  const linked = useMemo(() => new URLSearchParams(window.location.search).get('as'), [])
  const [persona, setPersona] = useState(linked && linked.startsWith('vendor:') ? linked : null)
  const replay = useReplay((x) => {
    if (x.as && String(x.as).startsWith('vendor:')) setPersona(x.as)
    if (x.open) window.location.hash = x.open
    bump()
  })
  useEffect(() => {
    connectLedger(bump).then(bump)
  }, [])
  const today = useMemo(() => modelToday(), [tick, replay.at])
  const firms = useMemo(() => vendorsWithJobs(scopedStates(scopeFor('leadership', 'homelane'))), [tick, replay.at])
  // with nobody chosen, the firm with the most open work stands in
  const current = persona || (firms[0] ? `vendor:${firms[0].vendor}` : 'vendor:')
  const scope = useMemo(() => scopeFor(current, 'homelane'), [current])
  const firm = scope.vendor
  const homes = useMemo(() => scopedStates(scope), [current, tick, replay.at])
  const jobs = useMemo(() => jobsForVendor(homes, firm), [homes, firm])
  const [lang, setLang] = useState('en')
  const T = VN_T[lang]
  const [geoMode, setGeoMode] = useState('simulate')
  const [edit, setEdit] = useState(null)
  const [toast, setToast] = useState(null)
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])
  const route = useVnHash()
  const kinds = [...new Set(jobs.map((j) => VN_KIND[j.kind] || j.kind))]
  const cities = [...new Set(jobs.map((j) => j.home.site.city))]
  const editState = edit ? getOrderSync(edit.orderId) : null
  const ctx = { jobs, today, T, firm, onEdit: setEdit, replayOn: !!replay.at, online: LEDGER.online }
  return (
    <div className="ip vn">
      <div className="ip__frame">
        <div className="ip__strip">
          <span>Prototype · who is logged in · {LEDGER.online ? 'ledger connected' : 'ledger offline'}</span>
          <select
            value={current}
            onChange={(e) => {
              setPersona(e.target.value)
              window.location.hash = '#/'
            }}>
            {firms.map((f) => (
              <option key={f.vendor} value={`vendor:${f.vendor}`}>
                {f.vendor} · {f.open} open
              </option>
            ))}
            {!firms.some((f) => `vendor:${f.vendor}` === current) && <option value={current}>{firm || 'no firm'}</option>}
          </select>
          <button type="button" className="ip-strip-toggle" onClick={() => setGeoMode((m) => (m === 'simulate' ? 'real' : 'simulate'))}>
            Location: {geoMode === 'simulate' ? 'simulated' : 'real GPS'}
          </button>
        </div>
        {replay.at && (
          <div className="ip-replay">
            <span>
              {T.lookingBack}: <b>{replayLabel(replay.at)}</b> · {T.readOnly}
            </span>
            <button type="button" onClick={replay.back}>
              {T.backToday}
            </button>
          </div>
        )}
        <header className="vn-top">
          <div className="vn-top__row">
            <div className="vn-brand">
              HomeLane <span>Partner</span>
            </div>
            <button type="button" className="vn-lang" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}>
              {lang === 'en' ? 'हिंदी' : 'English'}
            </button>
            <div className="vn-av">{vnInitials(firm)}</div>
          </div>
          <div className="vn-who">{[firm, kinds.join(', '), cities.join(', ')].filter(Boolean).join(' · ')}</div>
        </header>
        <div className="ip__body">
          {route.path === 'job' && route.a ? (
            <VnDetail {...ctx} homeId={route.a} woId={route.b} />
          ) : route.path === 'jobs' ? (
            <VnJobs {...ctx} />
          ) : route.path === 'money' ? (
            <VnMoney {...ctx} />
          ) : (
            <VnToday {...ctx} />
          )}
        </div>
        <nav className="ip__nav">
          <div className="inner">
            <a href="#/" className={route.path === 'today' ? 'is-on' : ''}>
              <span className="ic">✓</span>
              {T.today}
            </a>
            <a href="#/jobs" className={route.path === 'jobs' || route.path === 'job' ? 'is-on' : ''}>
              <span className="ic">▣</span>
              {T.jobs}
            </a>
            <a href="#/money" className={route.path === 'money' ? 'is-on' : ''}>
              <span className="ic">₹</span>
              {T.money}
            </a>
          </div>
        </nav>
        {toast && <div className="ip-toast">{toast}</div>}
        <IpSheet
          open={!!edit}
          actionId={edit ? edit.actionId : null}
          prefill={edit ? edit.prefill : null}
          state={editState}
          scope={scope}
          onClose={() => setEdit(null)}
          onDone={() => {
            setEdit(null)
            setToast('✓ ' + T.done)
            bump()
          }}
          today={today}
          T={T}
          title={edit ? edit.title : null}
          verb={edit ? edit.verb : null}
          geoMode={geoMode}
        />
      </div>
    </div>
  )
}

// one thing to do: the step as the title, the home and the work order, the day, one button
function VnItem({ it, today, T, onEdit, replayOn }) {
  const late = it.due && diffDays(it.due, today) < 0
  return (
    <div className={`ipj ${it.band === 'now' ? 'ipj--now' : 'ipj--soon'}`}>
      <div className="ipj__top">
        <b>
          {it.title}
          {it.onSite && <span className="ipd__pin">📍</span>}
        </b>
        <span className={`ipj__due ${late ? 'ip-late' : ''}`}>{vnDue(it.due, today, T)}</span>
      </div>
      <a className="ipj__home" href={vnHref(it.job)}>
        {it.job.home.id} · {it.job.label} · {it.job.po} ›
      </a>
      <div className="ipj__btns">
        <button
          className="ip-btn ip-btn--big"
          disabled={replayOn}
          title={replayOn ? T.readOnly : undefined}
          onClick={() => onEdit({ orderId: it.job.home.id, actionId: it.action, prefill: it.prefill, title: it.title, verb: it.verb })}>
          {it.verb}
        </button>
      </div>
    </div>
  )
}

function VnToday({ jobs, today, T, onEdit, firm, replayOn, online }) {
  const todo = vnToDo(jobs, today)
  const now = todo.filter((x) => x.band === 'now'),
    soon = todo.filter((x) => x.band === 'soon')
  const onSite = jobs.filter((j) => (j.log || []).some((x) => diffDays(x.at, today) === 0))
  const hour = new Date().getHours()
  return (
    <>
      <h1 className="ip__h1">{hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}</h1>
      <p className="ip__sub">
        {firm} · {now.length} to do now{onSite.length ? ` · ${onSite.length} site${onSite.length === 1 ? '' : 's'} checked in today` : ''}
      </p>
      {!now.length && !soon.length && (
        <div className="ipc ip-none ip-center">
          {online || jobs.length ? (
            <>
              ✓<br />
              {T.none}
            </>
          ) : (
            'Connecting to Homebook…'
          )}
        </div>
      )}
      {now.length > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          <div className="ip-day">
            <span>{T.now}</span>
            <b>{now.length}</b>
          </div>
          {now.map((it) => (
            <VnItem key={it.key} it={it} today={today} T={T} onEdit={onEdit} replayOn={replayOn} />
          ))}
        </div>
      )}
      {soon.length > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          <div className="ip-day">
            <span>{T.soon}</span>
            <b>{soon.length}</b>
          </div>
          {soon.map((it) => (
            <VnItem key={it.key} it={it} today={today} T={T} onEdit={onEdit} replayOn={replayOn} />
          ))}
        </div>
      )}
      {jobs.some((j) => j.stage === 'completed') && (
        <>
          <div className="ip-eyebrow">{T.group.waiting}</div>
          {jobs
            .filter((j) => j.stage === 'completed')
            .map((j) => (
              <VnCard key={`${j.home.id}-${j.id}`} j={j} today={today} T={T} />
            ))}
        </>
      )}
    </>
  )
}

function VnCard({ j, today, T }) {
  const cls = j.stage === 'redo' || j.late ? 'ipc--crit' : ['paid', 'passed'].includes(j.stage) ? 'ipc--ok' : 'ipc--warn'
  return (
    <a href={vnHref(j)} className={`ipc ipc--tap ${cls}`}>
      <div className="ipc__t">
        <b>
          {j.home.id} · {j.label}
        </b>
        <span className="vn-amt-s">{vnRs(j.paidAmount || j.amount)}</span>
      </div>
      <div className="ipc__line">
        {j.po} · {j.stageLabel}
        {j.from && j.kind !== 'supply' ? ` · ${T.from} ${fmtD(j.from)}, ${T.days(j.days)}` : ''}
      </div>
      {j.next && (
        <div className="ipc__line">
          Next: {j.next.what}
          {j.next.due ? ` · ${vnDue(j.next.due, today, T)}` : ''}
        </div>
      )}
    </a>
  )
}

function VnJobs({ jobs, today, T }) {
  const groups = ['new', 'site', 'coming', 'waiting', 'done']
  return (
    <>
      <h1 className="ip__h1">{T.jobs}</h1>
      <p className="ip__sub">{jobs.length} work orders</p>
      {groups.map((g) => {
        const list = jobs.filter((j) => vnGroup(j) === g)
        return list.length ? (
          <div key={g} style={{ display: 'grid', gap: 8 }}>
            <div className="ip-eyebrow">
              {T.group[g]} · {list.length}
            </div>
            {list.map((j) => (
              <VnCard key={`${j.home.id}-${j.id}`} j={j} today={today} T={T} />
            ))}
          </div>
        ) : null
      })}
    </>
  )
}

function VnMoney({ jobs, T }) {
  const paid = jobs.filter((j) => j.paidAt)
  const due = jobs.filter((j) => !j.paidAt && ['passed', 'completed'].includes(j.stage) && j.amount != null)
  const working = jobs.filter((j) => !j.paidAt && !['passed', 'completed'].includes(j.stage) && j.amount != null && j.stage !== 'raised')
  const sum = (l) => l.reduce((a, j) => a + (j.paidAmount || j.amount || 0), 0)
  const ratings = jobs.map((j) => vnRating(j)).filter(Boolean)
  const avg = ratings.length ? (ratings.reduce((a, r) => a + r.stars, 0) / ratings.length).toFixed(1) : null
  const onTime = jobs.filter((j) => j.completedAt && j.lastDay)
  const kept = onTime.filter((j) => diffDays(j.completedAt, j.lastDay) <= 0).length
  return (
    <>
      <h1 className="ip__h1">{T.money}</h1>
      <p className="ip__sub">{T.assumed}</p>
      <div className="ip-count">
        <div className="ip-count__i">
          <b>{vnRs(sum(paid))}</b>
          <span>{T.paid}</span>
        </div>
        <div className="ip-count__i">
          <b>{vnRs(sum(due))}</b>
          <span>{T.due}</span>
        </div>
        <div className="ip-count__i">
          <b>{vnRs(sum(working))}</b>
          <span>{T.working}</span>
        </div>
        <div className="ip-count__i">
          <b>{avg ? `★ ${avg}` : '·'}</b>
          <span>{T.rated}</span>
        </div>
        <div className="ip-count__i">
          <b>{onTime.length ? `${kept} of ${onTime.length}` : '·'}</b>
          <span>Done by the last day</span>
        </div>
      </div>
      <div className="ipc">
        {jobs
          .filter((j) => j.amount != null)
          .map((j) => (
            <a key={`${j.home.id}-${j.id}`} href={vnHref(j)} className="ip-row ip-row--tap">
              <span>
                <b>
                  {j.home.id} · {j.label}
                </b>
                <small>
                  {j.po} · {j.paidAt ? `${T.paid} ${fmtD(j.paidAt)}` : j.stageLabel}
                  {j.basis ? ` · ${j.basis}` : ''}
                </small>
              </span>
              <span className={j.paidAt ? 'ip-okc' : ''}>{vnRs(j.paidAmount || j.amount)}</span>
            </a>
          ))}
      </div>
    </>
  )
}
// the PM's rating of this firm's work on the home: a site service by its id, the crew as the installer
function vnRating(j) {
  const r = (j.home.ratings || []).filter((x) => (j.serviceId ? x.serviceId === j.serviceId : j.kind === 'installation' && x.party === 'installer'))
  return r.length ? r[r.length - 1] : null
}

function VnDetail({ jobs, homeId, woId, today, T, onEdit, replayOn }) {
  const j = jobs.find((x) => x.home.id === homeId && x.id === woId)
  if (!j)
    return (
      <>
        <a href="#/jobs" className="ip-back">
          ‹ {T.back}
        </a>
        <div className="ipc ip-none">Not one of your work orders{replayOn ? ' at this moment' : ''}.</div>
      </>
    )
  const s = j.home
  const pm = s.stakeholders.project_manager
  const steps = woSteps(j)
  const firstOpen = steps.findIndex((x) => !x.done)
  const todayLog = (j.log || []).find((x) => diffDays(x.at, today) === 0)
  const R = s.readiness.fields || {}
  const siteLine = [
    R.floor ? `floor ${R.floor}` : null,
    R.lift ? `lift ${R.lift}` : null,
    R.workingHours || (s.constraints && s.constraints.workingHours) ? `site hours ${R.workingHours || s.constraints.workingHours}` : null,
    s.constraints && s.constraints.noWorkDays ? `no work ${s.constraints.noWorkDays.join(', ')}` : null,
  ].filter(Boolean)
  const units = (() => {
    if (j.kind !== 'installation') return []
    try {
      const c = {}
      for (const u of unitsOf(s).units || []) c[u.room] = (c[u.room] || 0) + (u.qty || 1)
      return Object.entries(c)
    } catch (e) {
      return []
    }
  })()
  const rating = vnRating(j)
  const mine = vnToDo([j], today)
  const cta = mine.find((x) => x.band === 'now') || mine[0]
  return (
    <>
      <a href="#/jobs" className="ip-back">
        ‹ {T.back}
      </a>
      <section className="ipc vn-po">
        <div className="vn-k">
          {T.po} · {j.po}
        </div>
        <div className="vn-po__t">
          <b>
            {s.id} · {j.label}
          </b>
          <span className="vn-amt">{vnRs(j.amount)}</span>
        </div>
        <div className="ipc__line">
          {j.kind === 'supply'
            ? `${j.vendor} · arrives ${j.from ? fmtD(j.from) : 'date to come'}`
            : `${s.site.config || ''}${s.site.sqft ? `, ${s.site.sqft} sq ft` : ''} · ${T.days(j.days)}${j.from ? ` · ${T.from} ${fmtD(j.from)}` : ''}`}
        </div>
        <div className="vn-pills">
          <span className={`vn-pill ${['raised', 'redo', 'completed'].includes(j.stage) ? 'vn-pill--wait' : j.stage === 'paid' ? '' : 'vn-pill--go'}`}>
            ● {j.stageLabel}
          </span>
          {rating && <span className="vn-pill">{'★'.repeat(rating.stars)} from the PM</span>}
        </div>
        {j.basis && (
          <div className="vn-basis">
            {j.basis}
            {/assumed/.test(j.basis) ? '' : ` · ${T.assumed}`}
          </div>
        )}
      </section>

      <section className="ipc">
        <div className="vn-map">
          <div className="vn-map__road" />
          <div className="vn-map__road2" />
          <div className="vn-map__fence" />
          <div className="vn-map__pin" />
          {todayLog && <div className="vn-map__me" />}
        </div>
        <div className="vn-loc">
          <span>
            <b>
              {s.site.project || 'Site'}, {s.site.city}
            </b>
            {siteLine.length ? ` · ${siteLine.join(' · ')}` : ''}
          </span>
          <span className={`vn-pill ${todayLog ? '' : 'vn-pill--off'}`}>{todayLog ? T.onSite : T.notOnSite}</span>
        </div>
        {pm && pm.name && (
          <div className="vn-pm">
            <span>
              {T.pm}: <b>{pm.name}</b>
            </span>
            <a className="ip-btn ip-btn--ghost" href="#" onClick={(e) => e.preventDefault()} title="Through the HomeLane line; the customer's number is never shown">
              📞 {T.callPm}
            </a>
          </div>
        )}
      </section>

      <section className="ipc">
        <h2 className="vn-h2">{T.theJob}</h2>
        <ol className="vn-steps">
          {steps.map((x, i) => (
            <li key={x.id} className={x.done ? (x.bad ? 'is-bad' : 'is-done') : i === firstOpen ? 'is-now' : 'is-later'}>
              <i className="vn-steps__d">{x.done ? (x.bad ? '!' : '✓') : ''}</i>
              <span>
                {x.label}
                {x.id === 'crew' && j.crew && j.crew.length > 0 && (
                  <span className="vn-crew">
                    {j.crew.map((c) => (
                      <span key={c}>
                        {c}
                        {c === j.lead ? ' · lead' : ''}
                      </span>
                    ))}
                  </span>
                )}
                {x.photos > 0 && (
                  <span className="vn-shots">
                    {Array.from({ length: Math.min(6, x.photos) }, (_, k) => (
                      <i key={k} />
                    ))}
                  </span>
                )}
                {x.id === 'check' && pm && pm.name && !x.done && <small>{pm.name} checks it at the site</small>}
                {x.id === 'paid' && !x.done && j.amount != null && <small>{vnRs(j.amount)} to your account on the PM’s sign-off</small>}
              </span>
              <span className="vn-steps__when">{x.at ? fmtD(x.at) : i === firstOpen && j.next && j.next.due ? vnDue(j.next.due, today, T) : ''}</span>
            </li>
          ))}
        </ol>
      </section>

      {j.tasks && j.tasks.length > 0 && (
        <section className="ipc ip-steps">
          <div className="ip-eyebrow" style={{ margin: '4px 0 2px' }}>
            {T.crewTasks}
          </div>
          {j.tasks.map((t) => (
            <div key={`${t.kind}-${t.id}`} className="ipd">
              <span className="ipd__ic">{t.kind === 'snag' ? '!' : '⚙'}</span>
              <span>
                {t.what}
                <small>
                  {t.statusLabel}
                  {t.due ? ` · ${vnDue(t.due, today, T)}` : ''}
                  {t.note ? ` · ${t.note}` : ''}
                </small>
              </span>
              {t.who === 'vendor' && t.action ? (
                <button
                  disabled={replayOn}
                  className="ip-btn"
                  onClick={() =>
                    onEdit({ orderId: s.id, actionId: t.action, prefill: t.kind === 'snag' ? { snagId: t.id } : { id: t.id }, title: t.what, verb: VN_VERB[t.action] })
                  }>
                  {VN_VERB[t.action]}
                </button>
              ) : (
                <span />
              )}
            </div>
          ))}
        </section>
      )}

      <section className="ipc">
        <div className="ip-eyebrow" style={{ margin: '0 0 6px' }}>
          {T.scope}
        </div>
        <ul className="vn-scope">
          {(j.scope || []).map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
        {units.length > 0 && (
          <>
            <div className="ip-eyebrow" style={{ margin: '10px 0 6px' }}>
              {T.units}
            </div>
            <div className="vn-units">
              {units.map(([room, n]) => (
                <span key={room}>
                  {room} <b>{n}</b>
                </span>
              ))}
            </div>
          </>
        )}
      </section>
      {cta && (
        <button
          type="button"
          disabled={replayOn}
          title={replayOn ? T.readOnly : undefined}
          className="vn-cta"
          onClick={() => onEdit({ orderId: s.id, actionId: cta.action, prefill: cta.prefill, title: cta.title, verb: cta.verb })}>
          {cta.title}
        </button>
      )}
    </>
  )
}

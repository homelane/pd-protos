import { useState, useMemo, useEffect, useRef } from 'react'
import { initDb, modelToday, personaOptions, scopedStates, getOrderSync, actionsFor, connectLedger, LEDGER } from '../lib/api.js'
import { useHashRoute, go, orderUrl } from '../lib/router.js'
import { scopeFor } from '../lib/scope.js'
import { IpSheet } from './IpSheet.jsx'
import { OBLIGATION_ACTIONS, EDIT_BY_ID, allowedEdits } from '../model/edits.js'
import { ROLE_BY_ID, TASK_BY_ID, MOOD_BY_ID, READINESS_FIELDS, ITEM_REQUEST_TYPES } from '../model/vocab.js'
import { dutiesFor, DUTY_GROUPS } from '../model/duties.js'
import { Gallery } from '../components/Gallery.jsx'
import { photoStats, fmtBytes } from '../lib/photos.js'
import { fmtD } from '../model/rules.js'
import { diffDays, addDays } from '../lib/dates.js'
import { useReplay, replayLabel } from '../lib/replay.js'
import { workOrdersFor } from '../model/workorders.js'
import { memoryOf, beforeYouTalk } from '../model/memory.js'

// InsitePro. The field tool for the project manager, the installation manager, the site
// inspector and the measurement executive. Built for people who work with their hands and
// their phone: one job at a time, one button per job, few words, big targets. The job on a
// home is a fixed list of duties (model/duties.js): reach the site on the day, take photos,
// check the vendor's work, receive the material, tell the customer, rate the work, hand over
// with an OTP. Every duty that needs the person at the site checks their location.
// Since 16 Oct 2026 (PD, journey 10): every vendor's work order on the home with its stage and whose step is next (the
// vendors work in their own app, HomeLane Partner), the PM's calls (introduction, a check-in every second week), parts
// raised from site followed until fitted, the crew's sign-off that pays them, and what to know before talking to the
// customer, from the customer's memory. A page can look back at a past moment, read only (src/lib/replay.js).
const IP_ROLES = ['project_manager', 'installation_manager', 'site_inspector', 'measurement_executive']
const IP_PHASES = {
  project_manager: ['production', 'installation'],
  installation_manager: ['production', 'installation'],
  site_inspector: ['production', 'installation'],
  measurement_executive: ['design'],
}
const IP_TITLE = {
  project_manager: 'Project Manager',
  installation_manager: 'Installation Manager',
  site_inspector: 'Site Inspector',
  measurement_executive: 'Measurement Executive',
}
// The few words of the app's own chrome, in two languages. Plain Indian English. Content from the ledger stays in English for now.
const IP_T = {
  en: {
    today: 'Today',
    sites: 'Sites',
    me: 'Me',
    jobs: (n) => (n === 1 ? '1 job today' : `${n} jobs today`),
    none: 'Nothing to do today. All good.',
    why: 'Why',
    call: 'Call',
    route: 'Route',
    chat: 'Chat',
    open: 'Open',
    done: 'Done',
    notYet: 'Not yet',
    start: 'Start',
    doNow: 'Do now',
    steps: 'Crew progress',
    site: 'Site work',
    customer: 'Customer',
    held: 'Waiting on',
    next: 'Next',
    late: 'late',
    onPlan: 'On plan',
    overdue: 'Overdue',
    todayL: 'today',
    tomorrow: 'tomorrow',
    handedOver: 'Handed over',
    onTime: 'On time',
    answered: 'Answered in time',
    homesMonth: 'Handed over this month',
    rating: 'Customer rating',
    liveHomes: 'Live homes',
    allTime: 'Handed over, all time',
    onSite: 'On site now',
    visitsMonth: 'Site visits this month',
    onDay: 'Visits on the day',
    myHomes: 'My live homes',
    back: 'Back',
    tellDate: 'Tell customer new date',
    plan: 'Plan visit',
    wants: 'Customer wants',
    told: 'Customer was told',
    mood: 'Mood',
    nextVisit: 'Next visit',
    keys: 'Get the keys',
    custSow: 'Customer signs the work list',
    hlSow: 'We sign the work list',
    photos: 'Site photos',
    snags: (n) => `${n} snag${n === 1 ? '' : 's'} open`,
    moreSteps: 'Later steps',
    doneSteps: 'Done',
    ordered: 'ordered',
    scheduled: 'booked',
    inProgress: 'going on',
    failed: 'redo',
    inspected: 'passed',
    happens: 'Done in SpaceCraft',
    newDate: 'New date',
    now: 'Now',
    soon: 'Next 3 days',
    vendors: 'Vendors on this home',
    beforeTalk: 'Before you talk to them',
    lookingBack: 'Looking back',
    readOnly: 'read only',
    backToday: 'Back to today',
    save: 'Save',
    cancel: 'Cancel',
    more: 'More',
    needed: 'needed',
    confirm: 'Nothing more to fill. Save to record it.',
    theJob: 'The job on this home',
    tools: 'Tools',
    items: 'Missing or damaged',
    photosT: 'Photos',
    rate: 'Rate work',
    raised: 'Items raised',
    atSite: 'At the site',
    notAtSite: 'Not at the site',
    locOff: 'Turn on location to check in',
    locating: 'Finding your location…',
    simulated: 'prototype: location simulated',
    location: 'Location',
    atSiteShort: 'at site',
    missedL: 'not recorded',
    lateL: 'done late',
    takePhoto: 'Take photo',
    saving: 'Saving…',
    photoFail: 'Could not save the photo',
    photosOn: 'Photos on this home',
    onPhone: 'Photos on this phone',
    onServer: 'on the server',
    noPhotos: 'No photos yet. They appear here as they are taken.',
    photosL: 'photos · take more',
  },
  hi: {
    today: 'आज',
    sites: 'साइट',
    me: 'मैं',
    jobs: (n) => `आज ${n} काम`,
    none: 'आज कोई काम नहीं। सब ठीक है।',
    why: 'क्यों',
    call: 'कॉल',
    route: 'रास्ता',
    chat: 'चैट',
    open: 'खोलें',
    done: 'हो गया',
    notYet: 'अभी नहीं',
    start: 'शुरू',
    doNow: 'अभी करें',
    steps: 'टीम की प्रगति',
    site: 'साइट का काम',
    customer: 'कस्टमर',
    held: 'रुका है',
    next: 'अगला',
    late: 'देर',
    onPlan: 'समय पर',
    overdue: 'देर हो गई',
    todayL: 'आज',
    tomorrow: 'कल',
    handedOver: 'हैंडओवर हो गया',
    onTime: 'समय पर',
    answered: 'समय पर जवाब',
    homesMonth: 'इस महीने हैंडओवर',
    rating: 'कस्टमर रेटिंग',
    liveHomes: 'चालू घर',
    allTime: 'कुल हैंडओवर',
    onSite: 'साइट पर काम',
    visitsMonth: 'इस महीने साइट विज़िट',
    onDay: 'तय दिन पर विज़िट',
    myHomes: 'मेरे चालू घर',
    back: 'वापस',
    tellDate: 'कस्टमर को नई तारीख बताएं',
    plan: 'विज़िट तय करें',
    wants: 'कस्टमर चाहता है',
    told: 'कस्टमर को बताया',
    mood: 'मूड',
    nextVisit: 'अगली विज़िट',
    keys: 'चाबी लें',
    custSow: 'कस्टमर वर्क लिस्ट साइन करे',
    hlSow: 'हम वर्क लिस्ट साइन करें',
    photos: 'साइट फोटो',
    snags: (n) => `${n} स्नैग खुले`,
    moreSteps: 'बाद के स्टेप',
    doneSteps: 'हो गए',
    ordered: 'ऑर्डर',
    scheduled: 'बुक',
    inProgress: 'चल रहा',
    failed: 'दोबारा',
    inspected: 'पास',
    happens: 'SpaceCraft में होता है',
    newDate: 'नई तारीख',
    now: 'अभी',
    soon: 'अगले 3 दिन',
    vendors: 'इस घर के वेंडर',
    beforeTalk: 'बात करने से पहले',
    lookingBack: 'पीछे देख रहे हैं',
    readOnly: 'सिर्फ़ देखें',
    backToday: 'आज पर लौटें',
    save: 'सेव',
    cancel: 'रद्द',
    more: 'और',
    needed: 'ज़रूरी',
    confirm: 'और कुछ नहीं भरना। सेव करें।',
    theJob: 'इस घर का काम',
    tools: 'टूल',
    items: 'गुम या खराब',
    photosT: 'फोटो',
    rate: 'रेटिंग',
    raised: 'उठाए गए आइटम',
    atSite: 'साइट पर',
    notAtSite: 'साइट पर नहीं',
    locOff: 'चेक‑इन के लिए लोकेशन ऑन करें',
    locating: 'लोकेशन ढूंढ रहे हैं…',
    simulated: 'प्रोटोटाइप: लोकेशन नकली',
    location: 'लोकेशन',
    atSiteShort: 'साइट पर',
    missedL: 'दर्ज नहीं',
    lateL: 'देर से हुआ',
    takePhoto: 'फोटो लें',
    saving: 'सेव हो रहा…',
    photoFail: 'फोटो सेव नहीं हुई',
    photosOn: 'इस घर की फोटो',
    onPhone: 'इस फोन पर फोटो',
    onServer: 'सर्वर पर',
    noPhotos: 'अभी कोई फोटो नहीं। लेते ही यहाँ दिखेंगी।',
    photosL: 'फोटो · और लें',
  },
}
// Short job names for the rules' asks. The obligation's full title stays in Roster. The button is the verb.
const IP_JOB = {
  pm_site_readiness: ['Site readiness', 'Update'],
  pm_kom_before_production: ['Kick‑off meeting', 'Book'],
  pm_iqc_after_install: ['Quality check', 'Book'],
  pm_snags_for_approval: ['Snags for approval', 'Send'],
  pm_handover_reason: ['Why handover is late', 'Record'],
  record_reasons: ['Why it slipped', 'Record'],
  record_reasons_im: ['Why it slipped', 'Record'],
  pm_vendor_new_date: ['New date from the vendor', 'Record'],
  // the new duties' verbs come from duties.js; these are the rules' asks
  owner_tell_customer: ['New date for the customer', 'Tell'],
  owner_next_touch: ['Next visit', 'Fix'],
  escalation_response: ['Escalation', 'Answer'],
  me_measure: ['Measure the site', 'Done'],
}
const IP_READY = { customerSow: 'custSow', hlSow: 'hlSow', keyHandover: 'keys', sitePhotos: 'photos' }
const ipFirst = (s) => (s.customer.name || '').split(' ')[0]
const ipWho = (r) =>
  r.owner === 'customer'
    ? 'customer'
    : r.owner === 'vendor'
      ? r.vendor || 'vendor'
      : ((ROLE_BY_ID[r.owner] || {}).label || 'us').toLowerCase()
const ipRootShort = (r) => (r.kind === 'payment' ? 'payment' : r.kind === 'readiness' ? 'site readiness' : r.label.toLowerCase())
function ipLine(s, T) {
  if (!s.bookedAt) return 'Not booked yet'
  if (s.tasks.handover.actual) return `${T.handedOver} · ${fmtD(s.tasks.handover.actual)}`
  const root = s.roots[0]
  if (root)
    return `${T.held} ${ipWho(root)}: ${ipRootShort(root)}${root.known && root.date ? ` · ${fmtD(root.kind === 'service' ? addDays(root.date, -1) : root.date)}` : ''}`
  return s.handover.daysToBreach < 0
    ? `${-s.handover.daysToBreach} days ${T.late} · handover ${fmtD(s.handover.expected)}`
    : `${T.onPlan} · handover ${fmtD(s.handover.expected)}`
}
const ipDue = (due, today, T) => {
  if (!due) return ''
  const d = diffDays(due, today)
  return d < 0 ? T.overdue : d === 0 ? T.todayL : d === 1 ? T.tomorrow : fmtD(due)
}
const ipTel = (s) => (s.customer.phone ? `tel:${s.customer.phone}` : '#')
const ipMap = (s) => `https://maps.google.com/?q=${encodeURIComponent([s.site.project, s.site.city].filter(Boolean).join(', '))}`

// The day: the rules' asks, then every duty that is late, due today or due in the next three days.
export function dayPlan(homes, scope, today, asks) {
  const items = []
  for (const a of asks) {
    const [title, verb] = IP_JOB[a.obligationId] || [a.title, 'Do']
    const m = OBLIGATION_ACTIONS[a.obligationId]
    items.push({
      band: 'now',
      kind: 'ask',
      title,
      verb,
      home: a.orderId,
      due: a.due,
      reason: a.reason,
      response: a.response,
      onSite: false,
      action: m ? { id: m.action, prefill: m.prefill ? m.prefill(getOrderSync(a.orderId)) : {} } : null,
      sort: 0,
    })
  }
  for (const s of homes) {
    if (!s.bookedAt || s.tasks.handover.actual || s.status === 'cancelled') continue
    for (const d of dutiesFor(s)) {
      if (!['late', 'now', 'soon'].includes(d.status)) continue
      if (items.some((x) => x.home === s.id && x.kind === 'ask' && x.action && d.action && x.action.id === d.action.id)) continue
      items.push({
        band: d.status === 'soon' ? 'soon' : 'now',
        kind: 'duty',
        title: d.label,
        verb: d.verb,
        home: s.id,
        due: d.due,
        onSite: d.onSite,
        evidence: d.evidence,
        action: d.action,
        sort: d.status === 'late' ? 1 : 2,
      })
    }
  }
  const order = { now: 0, soon: 1 }
  return items.sort((a, b) => order[a.band] - order[b.band] || a.sort - b.sort || (a.due || 0) - (b.due || 0))
}

export default function InsiteApp() {
  useMemo(() => initDb(), [])
  const [clockTick, setClockTick] = useState(0)
  const [tick, setTick] = useState(0)
  // looking back at a past moment: the frame (the site flow) may also say who is logged in and which home to open
  const replay = useReplay((x) => {
    if (x.as && IP_ROLES.some((r) => String(x.as).startsWith(r + ':'))) {
      picked.current = true
      setPersona(x.as)
    }
    if (x.open) window.location.hash = x.open
    setTick((t) => t + 1)
    setClockTick((t) => t + 1)
  })
  const today = useMemo(() => modelToday(), [clockTick, replay.at])
  const options = useMemo(() => personaOptions('homelane').filter((o) => IP_ROLES.some((r) => o.value.startsWith(r + ':'))), [tick, replay.at])
  // a link can open InsitePro as a person: ?as=project_manager:E. Mehta
  const linked = useMemo(() => new URLSearchParams(window.location.search).get('as'), [])
  const picked = useRef(!!linked)
  const [persona, setPersona] = useState(() => {
    if (linked) return linked
    const pm = options.filter((o) => o.value.startsWith('project_manager:'))
    const count = (v) => scopedStates(scopeFor(v, 'homelane')).filter((s) => s.bookedAt && !s.tasks.handover.actual).length
    const best = pm.slice().sort((a, b) => count(b.value) - count(a.value))[0]
    return best ? best.value : options[0] ? options[0].value : 'project_manager:'
  })
  const [lang, setLang] = useState('en')
  const T = IP_T[lang]
  const [geoMode, setGeoMode] = useState('simulate')
  const scope = useMemo(() => scopeFor(persona, 'homelane'), [persona])
  const route = useHashRoute()
  useEffect(() => {
    const bump = () => {
      setTick((t) => t + 1)
      setClockTick((t) => t + 1)
    }
    connectLedger(bump).then(bump)
  }, [])
  // once the test set has arrived, open on the person of the same role who carries it, unless someone already chose
  useEffect(() => {
    if (picked.current) return
    const role = persona.split(':')[0]
    const o = options.find((x) => x.value.startsWith(role + ':'))
    if (o && o.value !== persona) setPersona(o.value)
  }, [options])
  const [edit, setEdit] = useState(null)
  const [toast, setToast] = useState(null)
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [window.location.hash])
  const onDone = () => {
    setEdit(null)
    setToast('✓ ' + T.done)
    setTick((t) => t + 1)
  }
  const roleLabel = IP_TITLE[scope.personaId] || scope.personaId
  const phases = IP_PHASES[scope.personaId] || ['production', 'installation']
  const homes = useMemo(() => scopedStates(scope), [persona, tick, replay.at])
  const path = route.path
  const editState = edit ? getOrderSync(edit.orderId) : null
  const ctx = { scope, today, phases, tick, onEdit: setEdit, T, homes, roleLabel }
  return (
    <div className="ip">
      <div className="ip__frame">
        <div className="ip__strip">
          <span>Prototype · who is logged in · {LEDGER.online ? 'ledger connected' : 'ledger offline'}</span>
          <select
            value={persona}
            onChange={(e) => {
              picked.current = true
              setPersona(e.target.value)
              go('#/')
            }}>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
            {!options.some((o) => o.value === persona) && <option value={persona}>{`${IP_TITLE[persona.split(':')[0]] || 'Field'} · ${persona.split(':')[1] || ''}`}</option>}
          </select>
          <button
            type="button"
            className="ip-strip-toggle"
            onClick={() => setGeoMode((m) => (m === 'simulate' ? 'real' : 'simulate'))}
            title="Sites in the prototype have no real coordinates; simulated puts you at the site">
            {T.location}: {geoMode === 'simulate' ? T.simulated.replace('prototype: ', '') : 'real GPS'}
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
        <div className="ip__top">
          <div className="ip__mark">InsitePro</div>
          <div className="ip__who">
            {scope.label} · {roleLabel}
          </div>
          <button type="button" className="ip-lang" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}>
            {lang === 'en' ? 'हिंदी' : 'English'}
          </button>
        </div>
        <div className="ip__body">
          {path === 'order' && route.id ? (
            <Site id={route.id} {...ctx} />
          ) : path === 'sites' ? (
            <Sites {...ctx} />
          ) : path === 'me' ? (
            <Me {...ctx} />
          ) : (
            <Today {...ctx} />
          )}
        </div>
        <nav className="ip__nav">
          <div className="inner">
            <a href="#/" className={path === 'home' || path === 'today' || path === 'order' ? 'is-on' : ''}>
              <span className="ic">✓</span>
              {T.today}
            </a>
            <a href="#/sites" className={path === 'sites' ? 'is-on' : ''}>
              <span className="ic">▣</span>
              {T.sites}
            </a>
            <a href="#/me" className={path === 'me' ? 'is-on' : ''}>
              <span className="ic">◎</span>
              {T.me}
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
          onDone={onDone}
          today={today}
          T={T}
          title={edit ? edit.title : null}
          verb={edit ? edit.verb : null}
          geoMode={geoMode}
          labels={{ customerSow: T.custSow, hlSow: T.hlSow, keyHandover: T.keys, sitePhotos: T.photos }}
        />
      </div>
    </div>
  )
}

// One item of the day: the task as the title, the verb on the button, the home and the day. A pin means: be at the site.
function Job({ it, today, T, onEdit, showHome = true }) {
  const [why, setWhy] = useState(false)
  const s = getOrderSync(it.home)
  const late = it.due && diffDays(it.due, today) < 0
  return (
    <div className={`ipj ${it.band === 'now' ? 'ipj--now' : 'ipj--soon'}`}>
      <div className="ipj__top">
        <b>
          {it.title}
          {it.onSite && (
            <span className="ipd__pin" title={T.atSite}>
              📍
            </span>
          )}
        </b>
        <span className={`ipj__due ${late ? 'ip-late' : ''}`}>{ipDue(it.due, today, T)}</span>
      </div>
      {showHome && s && (
        <a className="ipj__home" href={orderUrl(s.id)}>
          {ipFirst(s)} · {s.site.project || s.site.city} ›
        </a>
      )}
      {!showHome && it.evidence && <div className="ipj__home">{it.evidence}</div>}
      <div className="ipj__btns">
        {it.action ? (
          <button
            className="ip-btn ip-btn--big"
            onClick={() =>
              onEdit({ orderId: it.home, actionId: it.action.id, prefill: it.action.prefill, title: it.title, verb: it.verb })
            }>
            {it.verb}
          </button>
        ) : (
          <a className="ip-btn ip-btn--big" href={orderUrl(it.home)} style={{ textAlign: 'center', textDecoration: 'none' }}>
            {T.open}
          </a>
        )}
        {it.reason && (
          <button type="button" className="ip-btn ip-btn--ghost" onClick={() => setWhy((v) => !v)}>
            {T.why}
          </button>
        )}
      </div>
      {why && (
        <div className="ipj__why">
          {it.reason}. {it.response}
        </div>
      )}
    </div>
  )
}

function Today({ scope, today, tick, onEdit, T, homes }) {
  const [asks, setAsks] = useState(null)
  useEffect(() => {
    let alive = true
    actionsFor(scope, scope.role).then((r) => {
      if (alive) setAsks(r)
    })
    return () => {
      alive = false
    }
  }, [scope.persona, tick])
  const plan = useMemo(() => (asks ? dayPlan(homes, scope, today, asks) : []), [asks, homes, scope.persona])
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const now = plan.filter((x) => x.band === 'now'),
    soon = plan.filter((x) => x.band === 'soon')
  return (
    <>
      <h1 className="ip__h1">
        {greet}, {scope.label}
      </h1>
      <p className="ip__sub">{asks ? `${T.jobs(now.length)} · ${now.filter((x) => x.onSite).length} ${T.atSiteShort}` : '…'}</p>
      {asks && plan.length === 0 && (
        <div className="ipc ip-none ip-center">
          ✓<br />
          {T.none}
        </div>
      )}
      {now.length > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          <div className="ip-day">
            <span>{T.now}</span>
            <b>{now.length}</b>
          </div>
          {now.map((it, i) => (
            <Job key={`n${i}`} it={it} today={today} T={T} onEdit={onEdit} />
          ))}
        </div>
      )}
      {soon.length > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          <div className="ip-day">
            <span>{T.soon}</span>
            <b>{soon.length}</b>
          </div>
          {soon.map((it, i) => (
            <Job key={`s${i}`} it={it} today={today} T={T} onEdit={onEdit} />
          ))}
        </div>
      )}
    </>
  )
}

function Sites({ homes, scope, T }) {
  const mine = homes.filter((s) => s.bookedAt && !s.tasks.handover.actual && s.status !== 'cancelled')
  const dueOf = (s) =>
    dutiesFor(s).filter((d) => ['late', 'now'].includes(d.status)).length + s.actions.filter((a) => a.role === scope.role).length
  const sorted = mine
    .slice()
    .sort((a, b) => dueOf(b) - dueOf(a) || b.roots.length - a.roots.length || a.handover.expected - b.handover.expected)
  return (
    <>
      <h1 className="ip__h1">{T.sites}</h1>
      <p className="ip__sub">
        {mine.length} {T.liveHomes.toLowerCase()}
      </p>
      {sorted.map((s) => {
        const n = dueOf(s)
        const root = s.roots[0]
        const cls = root && root.movesHandover ? 'ipc--crit' : n ? 'ipc--warn' : 'ipc--ok'
        return (
          <a key={s.id} href={orderUrl(s.id)} className={`ipc ipc--tap ${cls}`}>
            <div className="ipc__t">
              <b>
                {ipFirst(s)} · {s.site.project || s.site.city}
              </b>
              {n > 0 && <span className="ip-badge">{n}</span>}
            </div>
            <div className="ipc__line">{ipLine(s, T)}</div>
          </a>
        )
      })}
    </>
  )
}

// Me: the numbers that describe the person's work. Past homes are counted, never opened.
function Me({ scope, homes, roleLabel, T }) {
  const mine = homes.filter((s) => s.bookedAt && s.status !== 'cancelled')
  const live = mine.filter((s) => !s.tasks.handover.actual)
  const handed = mine.filter((s) => s.tasks.handover.actual)
  const onTime = handed.filter((s) => s.tasks.handover.actual <= s.tasks.handover.planned)
  const month = new Date(modelToday())
  const inMonth = (d) => d && d.getMonth() === month.getMonth() && d.getFullYear() === month.getFullYear()
  const thisMonth = handed.filter((s) => inMonth(s.tasks.handover.actual))
  const visits = mine.flatMap((s) => s.visits)
  const visitsMonth = visits.filter((v) => inMonth(new Date(v.at))).length
  const dutiesDue = mine.flatMap(dutiesFor).filter((d) => d.onSite && d.due && d.doneAt)
  const onDay = dutiesDue.filter((d) => Math.abs(diffDays(d.doneAt, d.due)) <= 1).length
  const trail = mine.flatMap((s) => s.trail.filter((x) => x.role === scope.role || x.closedBy === scope.role))
  const closed = trail.filter((x) => x.closedAt)
  const within = closed.filter((x) => x.withinSla).length
  const nps = handed.filter((s) => s.after.nps).map((s) => s.after.nps.score)
  const rating = nps.length ? (nps.reduce((a, b) => a + b, 0) / nps.length / 2).toFixed(1) : null
  const onSite = live.filter((s) => ['delivered_at_site', 'installed'].includes(s.status)).length
  const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '·')
  const [store, setStore] = useState(null)
  useEffect(() => {
    photoStats().then(setStore)
  }, [homes])
  return (
    <>
      <h1 className="ip__h1">{scope.label}</h1>
      <p className="ip__sub">{roleLabel}</p>
      <div className="ip-count">
        <div className="ip-count__i">
          <b>{live.length}</b>
          <span>{T.liveHomes}</span>
        </div>
        <div className="ip-count__i">
          <b>{onSite}</b>
          <span>{T.onSite}</span>
        </div>
        <div className="ip-count__i">
          <b>{handed.length}</b>
          <span>{T.allTime}</span>
        </div>
        <div className="ip-count__i">
          <b>{thisMonth.length}</b>
          <span>{T.homesMonth}</span>
        </div>
        <div className="ip-count__i">
          <b>{visitsMonth}</b>
          <span>{T.visitsMonth}</span>
        </div>
        <div className="ip-count__i">
          <b>{pct(onDay, dutiesDue.length)}</b>
          <span>{T.onDay}</span>
        </div>
        <div className="ip-count__i">
          <b>{pct(onTime.length, handed.length)}</b>
          <span>{T.onTime}</span>
        </div>
        <div className="ip-count__i">
          <b>{rating ? `★ ${rating}` : '·'}</b>
          <span>{T.rating}</span>
        </div>
        <div className="ip-count__i">
          <b>{store ? store.count : '·'}</b>

          <span>
            {T.onPhone}
            {store && store.bytes ? ` · ${fmtBytes(store.bytes)}` : ''}
          </span>
        </div>
      </div>
      <div className="ip-eyebrow">{T.myHomes}</div>
      <div className="ipc">
        {live.map((s) => (
          <a key={s.id} href={orderUrl(s.id)} className="ip-row ip-row--tap">
            <span>
              <b>
                {ipFirst(s)} · {s.site.project || s.site.city}
              </b>
              <small>{ipLine(s, T)}</small>
            </span>
            <span className={s.handover.health === 'breach' ? 'ip-late' : 'ip-okc'}>
              {s.handover.health === 'breach' ? `${-s.handover.daysToBreach}d` : '✓'}
            </span>
          </a>
        ))}
      </div>
    </>
  )
}

// One site. Call, route, chat; what to do now; the whole job on this home in order, done and pending;
// the tools (missing or damaged items, photos, rate the work); then the crew's progress, site work and the customer, folded.
function Site({ id, scope, today, phases, tick, onEdit, T }) {
  const s = getOrderSync(id)
  const [fold, setFold] = useState({ photos: true, steps: false, site: false, customer: false, done: false, mem: false })
  const [asks, setAsks] = useState([])
  useEffect(() => {
    let alive = true
    actionsFor(scope, scope.role).then((r) => {
      if (alive) setAsks(r.filter((a) => a.orderId === id))
    })
    return () => {
      alive = false
    }
  }, [scope.persona, tick, id])
  if (!s) return <div className="ipc ip-none">Not in your list.</div>
  const duties = dutiesFor(s)
  const now = dayPlan([s], scope, today, asks)
  const can = (actionId, params) => {
    const r = allowedEdits(scope.personaId, s, params).find((x) => x.action.id === actionId)
    return r && r.ok
  }
  const open = (actionId, prefill, title, verb) => onEdit({ orderId: s.id, actionId, prefill: prefill || {}, title, verb })
  const tasks = s.taskList.filter((t) => phases.includes(t.phase) && (t.planned || t.actual))
  const doneTasks = tasks.filter((t) => t.actual),
    pending = tasks.filter((t) => !t.actual)
  const nextTask = pending[0]
  const root = s.roots[0]
  const openSnags = s.snags.filter((x) => x.status === 'open').length
  const wos = workOrdersFor(s)
  const talk = beforeYouTalk(memoryOf(s))
  const Toggle = ({ k, label, n }) => (
    <button type="button" className="ip-fold" aria-expanded={fold[k]} onClick={() => setFold((f) => ({ ...f, [k]: !f[k] }))}>
      <span>
        {label}
        {n != null ? <span className="ip-badge ip-badge--grey">{n}</span> : null}
      </span>
      <span>{fold[k] ? '▴' : '▾'}</span>
    </button>
  )
  const svState = (sv) =>
    sv.doneAt && sv.inspected
      ? T.inspected
      : sv.doneAt
        ? T.failed
        : sv.startedAt
          ? T.inProgress
          : sv.scheduledFor
            ? `${T.scheduled} ${fmtD(sv.scheduledFor)}`
            : T.ordered
  const dutyIc = (d) => (d.status === 'done' ? '✓' : d.status === 'late' ? '!' : d.status === 'now' ? '●' : d.status === 'soon' ? '○' : '·')
  const dutyLine = (d) =>
    d.status === 'done'
      ? `${fmtD(d.doneAt)}${d.due && diffDays(d.doneAt, d.due) > 1 ? ` · ${T.lateL}` : ''}${d.evidence ? ` · ${d.evidence}` : ''}`
      : d.status === 'late'
        ? `${T.overdue} · ${fmtD(d.due)}${d.evidence ? ` · ${d.evidence}` : ''}`
        : d.due
          ? `${ipDue(d.due, today, T)}${d.evidence ? ` · ${d.evidence}` : ''}`
          : d.evidence || ''
  return (
    <>
      <a href="#/" className="ip-back">
        ‹ {T.back}
      </a>
      <div className="ipc ip-head">
        <div className="ipc__t">
          <b>{s.customer.name}</b>
          <span
            className={`ip-chip ${s.handover.health === 'breach' ? 'ip-chip--red' : s.handover.health === 'risk' ? 'ip-chip--amber' : 'ip-chip--green'}`}>
            {s.tasks.handover.actual ? T.handedOver : s.handover.health === 'breach' ? `${-s.handover.daysToBreach}d ${T.late}` : T.onPlan}
          </span>
        </div>
        <div className="ipc__line">
          {s.site.project}
          {s.site.project ? ', ' : ''}
          {s.site.city} · {s.site.config}
        </div>
        <div className="ipc__line">{ipLine(s, T)}</div>
        {s.constraints && (s.constraints.workingHours || s.constraints.noWorkDays) && (
          <div className="ipc__line ip-none">
            {s.constraints.workingHours ? `Site hours ${s.constraints.workingHours}` : ''}
            {s.constraints.noWorkDays ? ` · No work ${s.constraints.noWorkDays.join(', ')}` : ''}
          </div>
        )}
        <div className="ip-acts">
          <a className="ip-act" href={ipTel(s)} title="Through the HomeLane line; the platform reads the call">
            <span className="ic">📞</span>
            {T.call}
          </a>
          <a className="ip-act" href={ipMap(s)} target="_blank" rel="noreferrer">
            <span className="ic">📍</span>
            {T.route}
          </a>
          <a className="ip-act" href="#" onClick={(e) => e.preventDefault()}>
            <span className="ic">💬</span>
            {T.chat}
          </a>
        </div>
      </div>

      {talk.length > 0 && (
        <div className="ipc ip-steps">
          <Toggle k="mem" label={T.beforeTalk} n={talk.length} />
          <ul className="ip-mem">
            {(fold.mem ? talk : talk.slice(0, 3)).map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </div>
      )}

      {now.length > 0 && (
        <>
          <div className="ip-eyebrow">{T.doNow}</div>
          {now.map((it, i) => (
            <Job key={i} it={it} today={today} T={T} onEdit={onEdit} showHome={false} />
          ))}
        </>
      )}

      {!s.tasks.handover.actual && (can('raise_items') || can('upload_photos') || can('rate_party')) && (
        <>
          <div className="ip-eyebrow">{T.tools}</div>
          <div className="ip-tools">
            {can('raise_items') && (
              <button type="button" className="ip-tool" onClick={() => open('raise_items', {}, T.items, 'Raise')}>
                <span className="ic">⚠️</span>
                {T.items}
              </button>
            )}
            {can('upload_photos') && (
              <button type="button" className="ip-tool" onClick={() => open('upload_photos', {}, T.photosT, 'Upload')}>
                <span className="ic">📷</span>
                {T.photosT}
              </button>
            )}
            {can('rate_party') && (
              <button type="button" className="ip-tool" onClick={() => open('rate_party', {}, T.rate, 'Rate')}>
                <span className="ic">★</span>
                {T.rate}
              </button>
            )}
          </div>
          {s.itemRequests.length > 0 && (
            <div className="ipc ip-steps">
              <div className="ip-eyebrow" style={{ margin: '8px 0 2px' }}>
                {T.raised}
              </div>
              {s.itemRequests.map((r) => (
                <div key={r.id} className="ipd">
                  <span className="ipd__ic">{r.qty}</span>
                  <span>
                    {ITEM_REQUEST_TYPES[r.type] || r.type} · {r.part}
                    <small>
                      {r.moduleId}
                      {r.note ? ` · ${r.note}` : ''} · {fmtD(r.at)}
                    </small>
                  </span>
                  <span className="ipc__code">{r.status}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <div className="ip-eyebrow">{T.theJob}</div>
      {Object.entries(DUTY_GROUPS).map(([g, label]) => {
        const list = duties.filter((d) => d.group === g)
        return list.length ? (
          <div key={g} className="ipc ip-steps">
            <div className="ip-eyebrow" style={{ margin: '8px 0 2px' }}>
              {label}
            </div>
            {list.map((d) => (
              <div key={d.id} className={`ipd ipd--${d.status}`}>
                <span className="ipd__ic">{dutyIc(d)}</span>
                <span>
                  {d.label}
                  {d.onSite && <span className="ipd__pin">📍</span>}
                  <small>{dutyLine(d)}</small>
                </span>
                {d.status !== 'done' && d.action && can(d.action.id, d.action.prefill) ? (
                  <button
                    className={`ip-btn ${d.status === 'later' ? 'ip-btn--ghost' : ''}`}
                    onClick={() => open(d.action.id, d.action.prefill, d.label, d.verb)}>
                    {d.verb}
                  </button>
                ) : (
                  <span />
                )}
              </div>
            ))}
          </div>
        ) : null
      })}

      {wos.length > 0 && (
        <div className="ipc ip-steps">
          <div className="ip-eyebrow" style={{ margin: '8px 0 2px' }}>
            {T.vendors}
          </div>
          {wos.map((w) => {
            const mine = w.next && w.next.who === 'pm' && w.next.action && can(w.next.action, w.next.prefill || { id: w.id })
            const done = ['passed', 'paid'].includes(w.stage) || (w.kind === 'supply' && w.completedAt)
            return (
              <div key={w.id} className={`ipd ipd--${done ? 'done' : w.late ? 'late' : mine ? 'now' : 'later'}`}>
                <span className="ipd__ic">{done ? '✓' : w.late ? '!' : mine ? '●' : '·'}</span>
                <span>
                  {w.label}
                  <small>
                    {w.vendor}
                    {w.lead ? ` · crew lead ${w.lead}` : ''}
                    {w.from && w.kind !== 'supply' ? ` · from ${fmtD(w.from)}, ${w.days} day${w.days === 1 ? '' : 's'}` : ''}
                  </small>
                  <span className="ip-wo__line">
                    <span className={done ? 'is-ok' : w.stage === 'redo' ? 'is-late' : ''}>{w.stageLabel}</span>
                    {w.dayCount > 0 && (
                      <span>
                        {w.dayCount} day{w.dayCount === 1 ? '' : 's'} logged · {w.photos} photos
                      </span>
                    )}
                    {w.tasks.length > 0 && <span>{w.tasks.length} open on the crew</span>}
                    {w.next && !done && (
                      <span className={w.late ? 'is-late' : ''}>
                        {w.next.who === 'pm' ? 'You' : w.next.who === 'vendor' ? w.vendor : 'Finance'}: {w.next.what.toLowerCase()}
                        {w.next.due ? ` · ${ipDue(w.next.due, today, T)}` : ''}
                      </span>
                    )}
                  </span>
                </span>
                {mine ? (
                  <button
                    className="ip-btn"
                    onClick={() => open(w.next.action, w.next.prefill || { id: w.id }, w.next.what, w.next.action === 'wo_check' ? 'Sign off' : 'Check work')}>
                    {w.next.action === 'wo_check' ? 'Sign off' : 'Check'}
                  </button>
                ) : (
                  <span />
                )}
              </div>
            )
          })}
        </div>
      )}

      <div className="ipc ip-steps">
        <Toggle k="photos" label={T.photosOn} n={s.photoCount} />

        {fold.photos && (
          <div style={{ padding: '4px 0 10px' }}>
            {s.gallery.length ? (
              <Gallery items={s.gallery} />
            ) : (
              <div className="ip-none">{s.photoCount ? `${s.photoCount} ${T.onServer}` : T.noPhotos}</div>
            )}
          </div>
        )}
      </div>

      <div className="ipc ip-steps">
        <Toggle k="steps" label={T.steps} n={pending.length} />
        {fold.steps && (
          <>
            {doneTasks.map((t) => (
              <div key={t.id} className="ip-step ip-step--done">
                <span className="ip-step__ic">✓</span>
                <span>
                  {t.label}
                  <small>{fmtD(t.actual)}</small>
                </span>
              </div>
            ))}
            {pending.map((t, i) => (
              <div key={t.id} className={`ip-step ${i === 0 ? 'ip-step--next' : ''}`}>
                <span className="ip-step__ic">{i === 0 ? T.next : '·'}</span>
                <span>
                  {i === 0 ? <b>{t.label}</b> : t.label}
                  <small>{i === 0 && root && t.constraint ? `${T.held} ${ipWho(root)}: ${ipRootShort(root)}` : fmtD(t.expected)}</small>
                </span>
                {i === 0 && TASK_BY_ID[t.id].trigger === 'human' && can('mark_task_done', { taskId: t.id }) ? (
                  <button className="ip-btn" onClick={() => open('mark_task_done', { taskId: t.id }, t.label, T.done)}>
                    {T.done}
                  </button>
                ) : i === 0 && can('set_expected', { taskId: t.id }) ? (
                  <button className="ip-btn ip-btn--ghost" onClick={() => open('set_expected', { taskId: t.id }, t.label, T.newDate)}>
                    {T.newDate}
                  </button>
                ) : null}
              </div>
            ))}
            {!nextTask && (
              <div className="ip-none" style={{ padding: '8px 0' }}>
                {T.handedOver}
              </div>
            )}
          </>
        )}
      </div>

      {(s.services.length > 0 || !s.readiness.complete || openSnags > 0 || can('raise_snag')) && (
        <div className="ipc ip-steps">
          <Toggle
            k="site"
            label={T.site}
            n={
              s.services.filter((sv) => !(sv.doneAt && sv.inspected)).length +
              (s.readiness.complete ? 0 : s.readiness.missing.length) +
              (openSnags ? 1 : 0)
            }
          />
          {fold.site && (
            <>
              {s.services.map((sv) => (
                <div key={sv.id} className="ip-step">
                  <span className="ip-step__ic">{sv.doneAt && sv.inspected ? '✓' : '·'}</span>
                  <span>
                    {sv.label}
                    <small>
                      {sv.vendor ? `${sv.vendor} · ` : ''}
                      {svState(sv)}
                    </small>
                  </span>
                  {!sv.startedAt || (sv.doneAt && !sv.inspected) ? (
                    can('service_started', { id: sv.id }) ? (
                      <button className="ip-btn ip-btn--ghost" onClick={() => open('service_started', { id: sv.id }, sv.label, T.start)}>
                        {T.start}
                      </button>
                    ) : null
                  ) : !sv.doneAt || !sv.inspected ? (
                    can('service_done', { id: sv.id }) ? (
                      <button className="ip-btn" onClick={() => open('service_done', { id: sv.id }, sv.label, T.done)}>
                        {T.done}
                      </button>
                    ) : null
                  ) : null}
                </div>
              ))}
              {!s.readiness.complete &&
                s.readiness.missing.map((k) => (
                  <div key={k} className="ip-step">
                    <span className="ip-step__ic">·</span>
                    <span>{IP_READY[k] ? T[IP_READY[k]] : (READINESS_FIELDS.find((f) => f.id === k) || { label: k }).label}</span>
                    {can('update_readiness') && (
                      <button className="ip-btn ip-btn--ghost" onClick={() => open('update_readiness', {}, 'Site readiness', 'Update')}>
                        {T.done}
                      </button>
                    )}
                  </div>
                ))}
              {openSnags > 0 && (
                <div className="ip-step">
                  <span className="ip-step__ic">!</span>
                  <span>{T.snags(openSnags)}</span>
                  {can('snag_status') && (
                    <button className="ip-btn ip-btn--ghost" onClick={() => open('snag_status', {}, 'Snags', 'Update')}>
                      {T.open}
                    </button>
                  )}
                </div>
              )}
              {can('raise_snag') && (
                <div className="ipj__btns">
                  <button className="ip-btn ip-btn--ghost" onClick={() => open('raise_snag', {}, 'Snag', 'Raise')}>
                    + Snag
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <div className="ipc ip-steps">
        <Toggle k="customer" label={T.customer} n={s.expectations.filter((x) => x.status === 'open').length + (s.promise.stale ? 1 : 0)} />
        {fold.customer && (
          <>
            <div className="ip-step">
              <span className="ip-step__ic">📅</span>
              <span>
                {T.told}
                <small>
                  {s.promise.current
                    ? `handover ${fmtD(s.promise.current.date)}${s.promise.stale ? ` · now ${fmtD(s.handover.expected)}, not told yet` : ''}`
                    : 'no date yet'}
                </small>
              </span>
              {can('revise_promise') && s.promise.stale && (
                <button className="ip-btn" onClick={() => open('revise_promise', {}, 'New date for the customer', 'Tell')}>
                  {T.tellDate}
                </button>
              )}
            </div>
            {s.expectations
              .filter((x) => x.status === 'open')
              .slice(0, 3)
              .map((x, i) => (
                <div key={i} className="ip-step">
                  <span className="ip-step__ic">“</span>
                  <span>
                    {T.wants}
                    <small>
                      {x.topic}: {x.now}
                    </small>
                  </span>
                </div>
              ))}
            {s.pulse.latest && (
              <div className="ip-step">
                <span className="ip-step__ic">☺</span>
                <span>
                  {T.mood}
                  <small>{MOOD_BY_ID[s.pulse.latest] ? MOOD_BY_ID[s.pulse.latest].label : s.pulse.latest}</small>
                </span>
              </div>
            )}
            <div className="ip-step">
              <span className="ip-step__ic">→</span>
              <span>
                {T.nextVisit}
                <small>{s.touch.next ? `${fmtD(s.touch.next.at)} · ${s.touch.next.about}` : 'not planned'}</small>
              </span>
              {can('plan_touch') && (
                <button className="ip-btn ip-btn--ghost" onClick={() => open('plan_touch', {}, T.nextVisit, T.plan)}>
                  {T.plan}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </>
  )
}

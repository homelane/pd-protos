import { useState, useEffect, useRef } from 'react'
import { initDb, getOrderSync, customerOrderOf, appendEvent, appendSystemEvent, connectLedger, LEDGER } from '../lib/api.js'
import { customerView } from '../model/customer.js'
import { outlookFor } from '../model/outlook.js'
import { assistantReply, suggestedQuestions, ASSISTANT_NAME } from '../model/assistant.js'
import { allowedEdits, EDIT_BY_ID } from '../model/edits.js'
import { MONTHS } from '../lib/format.js'

// The customer's app: their home on a phone, from the first question on the website to the keys. Five tabs over the
// customer projection (model/customer.js) and nothing else.
//   Home     where the home is, the date we are working to and whether we are on it, what is needed, what is next
//   Journey  every step, past and to come, each with a date: against the plan of record (done, on schedule, slightly
//            delayed), or before it, Timeline's estimate worked back from the customer's move-in date; site photos
//   Chat     one thread with the assistant (answers from the record, at once) and the team (answers here, by name)
//   Design   the design they booked: plan, presentation and quote opened right here, room by room, every version
//   Payments what is paid, what is next, every receipt
// plus Files, every document they hold, each opened in the app. Every action appends an event through the same door
// as every other edit; the assistant's answers are system events in the same thread the team reads in Roster. No red
// anywhere: a delay is told plainly, never as an alarm.
const CA_TABS = [
  { id: 'home', label: 'Home' },
  { id: 'journey', label: 'Journey' },
  { id: 'chat', label: 'Chat' },
  { id: 'design', label: 'Design' },
  { id: 'pay', label: 'Payments' },
]
const CA_ROUTES = { team: 'chat', docs: 'files' }
const CA_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const CA_WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const CA_MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const caD = (d) => (d ? (d instanceof Date ? d : new Date(d)) : null)
// "Sun 8 Nov", with the year when it is not this year's
const caWhen = (d, asOf) => {
  const x = caD(d)
  if (!x || Number.isNaN(x.getTime())) return ''
  const y = caD(asOf) || new Date()
  return `${CA_WEEKDAYS[x.getDay()]} ${x.getDate()} ${MONTHS[x.getMonth()]}${x.getFullYear() !== y.getFullYear() ? ` ${x.getFullYear()}` : ''}`
}
const caShort = (d) => {
  const x = caD(d)
  return x ? `${x.getDate()} ${MONTHS[x.getMonth()]}` : ''
}
const caTime = (d) => {
  const x = caD(d)
  if (!x) return ''
  const h = x.getHours()
  return `${((h + 11) % 12) + 1}:${String(x.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}
const caSameDay = (a, b) => caD(a).toDateString() === caD(b).toDateString()
const caIsoDay = (d) => {
  const x = caD(d)
  return x ? `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` : ''
}
const caRupees = (n) => (n == null ? '·' : `₹${Math.round(n).toLocaleString('en-IN')}`)
const caLakh = (n) => `₹${(n / 1e5).toFixed(1).replace(/\.0$/, '')}L`

// ---- the customer's questions about their quote: answered by Claude, from the quote alone, through Homebook's local
// proxy (proxy/ask_proxy.py on :8770, which holds the key; only the quote goes, never a name, a phone or an address).
// Without the proxy, the assistant's own answer stands. A change or a better price is the designer's, never Claude's.
const CA_ASK_PROXY = 'http://127.0.0.1:8770'
const CA_ASK_MODEL = 'claude-sonnet-5-5'
let caAskUp = null // the proxy, checked once a session
let caPendingAsk = null // a question started from the Design tab, for the chat box
async function caAskReady() {
  if (caAskUp !== null) return caAskUp
  try {
    const j = await fetch(`${CA_ASK_PROXY}/health`, { cache: 'no-store' }).then((r) => r.json())
    caAskUp = !!(j && j.ok && j.keyLoaded)
  } catch (e) {
    caAskUp = false
  }
  return caAskUp
}
const caQuoteQuestion = (t) =>
  /\b(quote|quotation|price|prices|cost|costs|costly|expensive|cheaper|save|saving|savings|budget|option|options|alternative|alternatives|differ|difference|compare|include|includes|included|worth|kitchen|wardrobes?|tv|living|bedroom|bathroom|rooms?|furniture|appliances?|curtains?|panelling|ceiling|grade|finish)\b/i.test(t)
// the quote as Claude sees it: each option room by room, each line with its size, price (all in) and what it is made of
function caQuoteFacts(v) {
  const opt = (label, version, Q) => ({
    option: label,
    version,
    allIn: Q.payable,
    designAndProjectManagement: Q.designFee || null,
    savingOnList: Q.saving || null,
    rooms: Q.rooms.map((r) => ({
      room: r.name,
      price: r.price,
      priceEach: r.count > 1 ? r.each : undefined,
      lines: r.lines.map((l) => ({ thing: l.title, size: l.size || l.detail || undefined, price: l.price, madeOf: l.parts && l.parts.length ? l.parts.map((x) => `${x.name}${x.count > 1 ? ` x${x.count}` : ''}: ${x.price}`) : undefined })),
    })),
  })
  const options = (v.options || []).filter((o) => o.quote && o.quote.rooms).map((o) => opt(o.option, o.version, o.quote))
  const b = v.brief || {}
  return {
    money: 'Indian rupees, all in with GST, at what the customer pays',
    home: v.home ? v.home.config : null,
    booked: !!v.booked,
    theirBudget: b.budget || null,
    theyAskedFor: b.mustHave || [],
    theyAvoid: b.avoid || [],
    designer: v.answers ? v.answers.name : null,
    options: options.length ? options : v.quote && v.quote.rooms ? [opt('Your design', v.quote.version, v.quote)] : [],
  }
}
const CA_ASK_SYSTEM = `You are HomeLane's assistant in a customer's app, answering questions about their home's quote.
Use only the JSON you are given: never invent an item, a price, a discount, a date or a material. Prices are in rupees, all in with GST; write them like ₹4,82,147 or ₹13.4 lakh.
Answer in plain, warm words, in 2 to 5 short sentences; a short list only when comparing. No headings.
Say what something means for them (what they get, why it costs what it does, how it serves what they asked for).
For alternatives, compare only with the other options in the data, room by room, and say what they would gain or give up. Do not suggest a cheaper material or grade of your own.
A lower price, a change to the design or anything not in the data is for their designer (named in the data): say so, and that they can ask the designer here in the chat.`
async function caAskQuote(v, question) {
  const facts = caQuoteFacts(v)
  if (!facts.options.length) return null
  const r = await fetch(`${CA_ASK_PROXY}/v1/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: CA_ASK_MODEL,
      max_tokens: 700,
      system: CA_ASK_SYSTEM,
      messages: [{ role: 'user', content: `Their quote, as JSON:\n${JSON.stringify(facts)}\n\nTheir question: ${question}` }],
    }),
  })
  if (r.status === 401 || r.status === 403) caAskUp = false // a key Claude refuses: the rules answer from here on
  if (!r.ok) return null
  const j = await r.json()
  const text = (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim()
  return text || null
}
const caDays = (n) => (n === 1 ? 'a day' : `${n} days`)
const caYou = (t) =>
  String(t || '')
    .replace(/\btheir\b/g, 'your')
    .replace(/\bthey\b/g, 'you')
    .replace(/\bthem\b/g, 'you')
const caCap = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : '')
const caLower = (t) => (t ? t.charAt(0).toLowerCase() + t.slice(1) : '')
const caFileUrl = (f, save) => `${LEDGER.url}/api/files/${f.sha256}${save ? '?download=1' : ''}`
const caLength = (m) => (!m ? '' : m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`)
const caWhenText = (x, asOf) => (/^\d{4}-\d{2}-\d{2}/.test(String(x || '')) ? caWhen(x, asOf) : x)
const caInitials = (name) =>
  String(name || '')
    .replace(/\./g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
const caGreeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}
// A step's standing, in the customer's words. No red: on schedule, slightly delayed, delayed.
const CA_TONE = {
  on: 'On schedule',
  slight: 'Slightly delayed',
  behind: 'Delayed',
  done: 'Done',
  done_late: 'Done',
  estimate: 'Estimate',
  unplanned: 'Date to come',
}
// before the plan of record, a date is an estimate, and the move-in date is what it is measured against
const CA_EST_TONE = { on: 'On track for your date', slight: 'Slightly behind your date', behind: 'Behind your date', estimate: 'Estimate' }
// The customer's view of a home: the record, and before the plan of record, Timeline's outlook for it (its planner
// is bundled into this page as TIMELINE_PLANNER; without it, steps to come simply have no date yet)
// (the home as its customer is shown it: customerOrderOf leaves out an option a demo keeps from them)
const caView = (st0) => {
  const st = customerOrderOf(st0)
  return customerView(st, { outlook: outlookFor(st, typeof TIMELINE_PLANNER !== 'undefined' ? TIMELINE_PLANNER : null, { context: LEDGER.context }) })
}
const CA_DRIVER_WORDS = { move_in: 'Your move-in', lease_end: 'Your lease ends', griha_pravesh: 'Griha pravesh', festival: 'Festival', wedding: 'Wedding', possession: 'Possession', school: 'School term starts' }
const caLate = (n) => `${caDays(n)} later than planned`
const CA_ALBUM = {
  Masking: 'Layout marked on your walls',
  'Vendor work checked': 'Site work checked',
  'Delivery received': 'Delivered to your home',
  Segregation: 'Unpacked and sorted',
  'Installation visit': 'Installation',
  'Electrical work': 'Electrical work done',
}
// the step an album of photos belongs to, when its name says (work under way shows under its step); else by its day
const CA_ALBUM_STEP = {
  Masking: 'site_masking',
  'Delivery received': 'deliver_at_site',
  Segregation: 'deliver_at_site',
  'Installation visit': 'installation',
}
const caAlbumKey = (f) => (f.name.match(/^(.*?) photo \d+ of \d+$/) || [null, f.name])[1]
const caAlbumOf = (f) => CA_ALBUM[caAlbumKey(f)] || caAlbumKey(f)
const caAlbums = (files) => {
  const out = []
  for (const f of files.filter((x) => x.kind === 'photo' && x.mime.startsWith('image/'))) {
    const a = out.find((x) => x.key === caAlbumKey(f))
    if (a) a.files.push(f)
    else out.push({ key: caAlbumKey(f), name: caAlbumOf(f), at: f.at, by: f.by || null, files: [f] })
  }
  return out
}
const CA_DOC_GROUPS = [
  { kinds: ['floor_plan'], label: 'Your floor plan' },
  { kinds: ['presentation', 'drawing'], label: 'Designs and drawings' },
  { kinds: ['quote'], label: 'Quotes' },
  { kinds: ['timeline'], label: 'Your timeline' },
  { kinds: ['contract', 'receipt'], label: 'Contract and receipts' },
  { kinds: ['qc_report', 'certificate'], label: 'Quality check and handover' },
]
const CA_KIND_ICON = {
  floor_plan: 'plan',
  drawing: 'plan',
  presentation: 'present',
  quote: 'quote',
  timeline: 'calendar',
  receipt: 'quote',
  contract: 'docs',
  qc_report: 'check',
  certificate: 'check',
  photo: 'photo',
}
// Where the home is, as one line under the hero
const CA_PHASE_LINE = {
  ask: 'We have your question and your estimate. Your Experience Centre visit is next.',
  visit: 'Your designer will show you designs and walk you through the prices.',
  design: 'Your designer is working on your design and quote.',
  book: 'Your design and quote are with you. Booking is next.',
  final: 'We are measuring your home and finalising your design.',
  make: 'Your home is being made in our factory.',
  deliver: 'Your home is on its way to you.',
  install: 'Your home is being installed.',
  keys: 'Your home is being readied for handover.',
}

const useCaRoute = () => {
  const [h, setH] = useState(window.location.hash)
  useEffect(() => {
    const on = () => setH(window.location.hash)
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const [id, raw] = decodeURIComponent(h.replace(/^#\/?/, '')).split('/')
  const tab = CA_ROUTES[raw] || raw
  return { id, tab: CA_TABS.some((t) => t.id === tab) || tab === 'files' ? tab : 'home' }
}
// what this browser has seen of the thread, per home: a viewer's convenience, never the record
const caSeenKey = (id) => `ca.seen.${id}`
const caGetSeen = (id) => {
  try {
    return localStorage.getItem(caSeenKey(id)) || ''
  } catch (e) {
    return ''
  }
}
const caSetSeen = (id, at) => {
  try {
    localStorage.setItem(caSeenKey(id), at)
  } catch (e) {
    /* storage unavailable */
  }
}

export function CustomerApp() {
  const { id, tab } = useCaRoute()
  const [tick, setTick] = useState(0)
  const [ready, setReady] = useState(false)
  const db = initDb()
  // the ledger, when it runs: test homes and every other app's facts arrive live
  useEffect(() => {
    connectLedger(() => setTick((t) => t + 1)).then(() => {
      setReady(true)
      setTick((t) => t + 1)
    })
  }, [])
  useEffect(() => {
    document.documentElement.dataset.brand = (db.book.byId[id] || {}).brand || 'homelane'
  }, [id, tick])
  const homes = db.book.orders.slice(0, 12)
  const known = id && db.book.byId[id]
  const bump = () => setTick((t) => t + 1)
  return (
    <div className="ca-stage">
      <CaAside homes={homes} id={known ? id : null} tab={tab} tick={tick} onChanged={bump} />
      <div className="ca-phone">
        <div className="ca">
          {known ? (
            <CaHomeApp key={id} id={id} tab={tab} tick={tick} onChanged={bump} />
          ) : id && !ready ? (
            <CaLoading />
          ) : (
            <CaPick homes={homes} />
          )}
        </div>
      </div>
    </div>
  )
}

// The prototype's side panel: open a test home, and stand in for the team's side of the conversation. Not part of
// the customer's app; on a phone it is not shown.
function CaAside({ homes, id, tab, onChanged }) {
  const [text, setText] = useState('')
  const [err, setErr] = useState(null)
  const st = id ? getOrderSync(id) : null
  const v = st ? caView(st) : null
  const cm = st && st.stakeholders.community_manager
  const ok = st && allowedEdits('community_manager', st).some((x) => x.action.id === 'post_message' && x.ok)
  const lastYou = v ? [...v.thread].reverse().find((m) => m.from === 'you') : null
  const send = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    const r = appendEvent(
      id,
      'post_message',
      { text: text.trim(), linkedTask: '' },
      { persona: 'community_manager', role: 'community_manager', name: cm ? cm.name : null },
      { app: 'roster' }
    )
    if (!r.ok) return setErr(r.reason)
    setErr(null)
    setText('')
    onChanged()
  }
  return (
    <aside className="ca-demo" aria-label="Prototype">
      <b>Customer app</b>
      <p>Prototype. A customer opens their own home from the link we send them. Open a test home:</p>
      <ul>
        {homes.map((o) => (
          <li key={o.id}>
            <a className={o.id === id ? 'on' : ''} href={`#/${encodeURIComponent(o.id)}${tab !== 'home' ? '/' + tab : ''}`}>
              {o.id}
              <span>
                {o.site.config} · {o.statusLabel}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {v && (
        <form className="ca-demo__team" onSubmit={send}>
          <b>The team's side</b>
          <p>
            {v.waitingOnTeam
              ? `The assistant passed a question to ${v.waitingOnTeam.to.name || 'the team'} on ${caShort(v.waitingOnTeam.since)}. It waits in Roster until a person replies.`
              : lastYou
                ? `Last from the customer, ${caShort(lastYou.at)}: “${lastYou.text.slice(0, 80)}${lastYou.text.length > 80 ? '…' : ''}”`
                : 'Nothing from the customer yet.'}
          </p>
          <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={`Reply as ${cm ? cm.name : 'the community manager'}`} disabled={!ok} />
          {err && <small className="ca-demo__err">{err}</small>}
          <div className="ca-demo__row">
            <button type="submit" disabled={!ok || !text.trim()}>
              Send as {cm ? cm.name : 'community manager'}
            </button>
            <a href={`${LEDGER.url}/roster#/orders/${encodeURIComponent(id)}?tab=comms`} target="_blank" rel="noreferrer">
              Roster
            </a>
          </div>
          <small>Stands in for Roster's Comms tab, where the team replies in the product.</small>
        </form>
      )}
    </aside>
  )
}

function CaLoading() {
  return (
    <div className="ca-loading" aria-busy="true">
      <div className="ca-skel ca-skel--hero" />
      <div className="ca-skel" />
      <div className="ca-skel" />
    </div>
  )
}

function CaPick({ homes }) {
  const logo = CUSTOMER_LOGOS.homelane
  return (
    <div className="ca-pick">
      <img src={logo.src} alt={logo.name} className="ca-logo" />
      <h1>Your homes</h1>
      <p>Open a home to see where it is, your design, your payments, and to talk to your team.</p>
      <ul>
        {homes.map((o) => (
          <li key={o.id}>
            <a href={`#/${encodeURIComponent(o.id)}`}>
              <b>{o.site.config}</b>
              <span>
                {o.id} · {o.statusLabel}
              </span>
              <CaIcon name="chev" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

function CaHomeApp({ id, tab, onChanged }) {
  const st = getOrderSync(id)
  const v = caView(st)
  const [form, setForm] = useState(null)
  const [done, setDone] = useState(false)
  const [view, setView] = useState(null)
  const [pay, setPay] = useState(null)
  const [teamOpen, setTeamOpen] = useState(false)
  const [moveReq, setMoveReq] = useState(false)
  const [seen, setSeen] = useState(() => caGetSeen(id))
  const mainRef = useRef(null)
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(false), 4500)
    return () => clearTimeout(t)
  }, [done])
  useEffect(() => {
    if (mainRef.current && tab !== 'chat') mainRef.current.scrollTop = 0
  }, [tab])
  // the thread is read while Chat is open
  const lastAt = v.thread.length ? new Date(v.thread[v.thread.length - 1].at).toISOString() : ''
  useEffect(() => {
    if (tab === 'chat' && lastAt && lastAt !== seen) {
      caSetSeen(id, lastAt)
      setSeen(lastAt)
    }
  }, [tab, lastAt])
  const unread = v.thread.filter((m) => m.from !== 'you' && (!seen || new Date(m.at) > new Date(seen))).length
  const can = (aid) => allowedEdits('customer', st).some((x) => x.action.id === aid && x.ok)
  const go = (t) => {
    window.location.hash = `#/${encodeURIComponent(v.id)}${t === 'home' ? '' : '/' + t}`
  }
  const logo = CUSTOMER_LOGOS[v.brand] || CUSTOMER_LOGOS.homelane
  const open = (list, i = 0) => setView({ list: Array.isArray(list) ? list : [list], i })
  // a request to move the agreed move-in date: the customer's message, and the assistant passing it on with the request
  const askMove = (to, why) => {
    const t = v.target
    const toDay = caD(`${to}T09:00:00`)
    const text = `Please move our move-in date${t ? ` from ${caWhen(t.at, v.asOf)}` : ''} to ${caWhen(toDay, v.asOf)}.${why && why.trim() ? ` ${why.trim()}` : ''}`
    const r = appendEvent(v.id, 'customer_message', { text }, { persona: 'customer', role: 'customer', name: v.customer.name })
    if (!r.ok) return r.reason
    const a = v.answers
    const pm = v.team.find((x) => x.roleId === 'project_manager')
    const alongside = pm && (!a || a.roleId !== 'project_manager') ? pm : null
    appendSystemEvent(v.id, {
      type: 'message',
      actor: { kind: 'system', ref: 'assistant' },
      data: {
        speakerRole: 'assistant',
        channel: 'customer_page',
        intent: 'movein',
        replyTo: r.event.id,
        text: `Your move-in date is agreed and your plan is built on it, so a person moves it. I've passed your request to move it to ${caWhen(toDay, v.asOf)} to ${
          a ? `${a.name}, your ${a.role.toLowerCase()}` : 'your HomeLane team'
        }${alongside ? `, with ${alongside.name}, your project manager,` : ''} who will check what it does to your plan and reply right here.`,
        cards: [{ kind: 'movein' }],
        handoff: { role: a ? a.roleId : 'community_manager', name: a ? a.name : null, with: alongside ? 'project_manager' : null },
        request: { kind: 'move_in', from: t ? caIsoDay(t.at) : null, to, reason: why && why.trim() ? why.trim() : null },
      },
    })
    setMoveReq(false)
    setDone(`Sent. ${a ? a.name : 'Your team'} has your request.`)
    onChanged()
    return null
  }
  const ctx = { v, can, go, setForm, open, setPay, setTeamOpen, setMoveReq, unread, onChanged, setDone }
  const sub = tab === 'files'
  return (
    <>
      <header className={`ca-top ${tab === 'chat' ? 'ca-top--chat' : ''}`}>
        {sub ? (
          <>
            <button className="ca-iconbtn" onClick={() => go('home')} aria-label="Back to Home">
              <CaIcon name="back" />
            </button>
            <b className="ca-top__title">Your documents</b>
            <span className="ca-top__pad" />
          </>
        ) : tab === 'chat' ? (
          <CaChatHead v={v} onTeam={() => setTeamOpen(true)} />
        ) : (
          <>
            <img src={logo.src} alt={logo.name} className={`ca-logo ${v.brand === 'designcafe' ? 'ca-logo--dc' : ''}`} />
            <span className="ca-ref">
              {v.home.config} · {v.home.city}
            </span>
          </>
        )}
      </header>
      <main ref={mainRef} className={`ca-main ${tab === 'chat' ? 'ca-main--chat' : ''}`} key={tab}>
        {tab === 'design' ? (
          <CaDesign {...ctx} />
        ) : tab === 'journey' ? (
          <CaJourney {...ctx} />
        ) : tab === 'chat' ? (
          <CaChat {...ctx} />
        ) : tab === 'pay' ? (
          <CaPay {...ctx} />
        ) : tab === 'files' ? (
          <CaFiles {...ctx} />
        ) : (
          <CaToday {...ctx} />
        )}
      </main>
      <nav className="ca-tabs" aria-label="Sections">
        {CA_TABS.map((t) => (
          <button key={t.id} className={t.id === tab ? 'on' : ''} aria-current={t.id === tab ? 'page' : undefined} onClick={() => go(t.id)}>
            <span className="ca-tabs__ico">
              <CaIcon name={t.id} />
              {t.id === 'chat' && unread > 0 && tab !== 'chat' && <i className="ca-badge">{unread}</i>}
            </span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      {form && (
        <CaForm
          actionId={form.id}
          prefill={form.prefill}
          min={form.min}
          hint={form.hint}
          state={st}
          name={v.customer.name}
          onClose={() => setForm(null)}
          onDone={() => {
            setForm(null)
            setDone(
              form.id === 'customer_confirm_slot'
                ? 'Done. Your team sees the time you picked.'
                : form.id === 'set_date_driver'
                  ? 'Saved. Every date is now planned back from it.'
                  : 'Sent. Your team sees it now.'
            )
            onChanged()
          }}
        />
      )}
      {moveReq && <CaMoveRequest v={v} onSend={askMove} onClose={() => setMoveReq(false)} />}
      {teamOpen && <CaTeamSheet v={v} can={can} onClose={() => setTeamOpen(false)} setForm={setForm} go={go} />}
      {view && <CaViewer view={view} asOf={v.asOf} onClose={() => setView(null)} onIndex={(i) => setView({ ...view, i })} />}
      {pay && (
        <CaPaySheet
          ask={pay}
          state={st}
          name={v.customer.name}
          onClose={() => setPay(null)}
          onDone={() => {
            setPay(null)
            setDone('Paid. Your receipt is in Payments.')
            onChanged()
          }}
        />
      )}
      {done && (
        <div className="ca-toast" role="status">
          <CaIcon name="check" />
          {done}
        </div>
      )}
    </>
  )
}

// ---- pieces shared by the screens ----
function CaChip({ tone, onDark, children }) {
  return (
    <span className={`ca-chip ca-chip--${tone} ${onDark ? 'ca-chip--dark' : ''}`}>
      <i />
      {children || CA_TONE[tone]}
    </span>
  )
}
function CaSection({ title, action, onAction, children, className }) {
  return (
    <section className={`ca-sec ${className || ''}`}>
      <header>
        <h2>{title}</h2>
        {action && (
          <button className="ca-link" onClick={onAction}>
            {action}
          </button>
        )}
      </header>
      {children}
    </section>
  )
}
// one step on a timeline row: its label and date, and under them how it stands against the plan, or, before the
// plan, that the date is an estimate and how it sits against the customer's move-in
function CaStepLine({ s, asOf }) {
  const n = s.late > 0 ? `${s.late} day${s.late > 1 ? 's' : ''}` : ''
  const how = s.done
    ? n
      ? `Done, ${n} after plan`
      : 'Done'
    : s.estimated
      ? s.needBy
        ? `Estimated · needed by ${caShort(s.needBy)}`
        : 'Estimated'
      : s.at
        ? `${CA_TONE[s.tone]}${n ? ` · ${n}` : ''}`
        : 'Date to come'
  return (
    <div className={`ca-stepline ${s.estimated ? 'is-est' : ''}`}>
      <span className={`ca-node ca-node--${s.tone} ${s.estimated ? 'ca-node--est' : ''}`}>{s.done && <CaIcon name="check" />}</span>
      <div>
        <b>{s.label}</b>
        {s.note && <small className="ca-stepline__note">{s.note}</small>}
        <small className={`ca-tone ca-tone--${s.at || s.done ? s.tone : 'unplanned'}`}>{how}</small>
      </div>
      {s.at && <span className="ca-stepline__when">{caWhen(s.at, asOf)}</span>}
    </div>
  )
}
// The move-in date of record: theirs to set until the home books (never earlier than Timeline's earliest achievable
// move-in); agreed from booking, when only the team moves it, on their request; committed with the programme at
// All-Set-Go. The card says which, how the handover sits against it, and offers the one thing they may do.
function CaMoveIn({ v, can, setForm, setMoveReq, compact }) {
  const t = v.target
  const s = v.schedule
  const r = v.moveInRule || {}
  const earliest = r.earliest
  const ready = earliest
    ? `The earliest we could have your home ready${r.earliestFrom === 'estimate' && !v.booked ? (s.atVisit ? ', if you book at your visit,' : ', if you book now,') : ''} is ${caWhen(earliest, v.asOf)}.`
    : null
  const openSet = () =>
    setForm({
      id: 'set_date_driver',
      prefill: t ? { kind: t.kind, by: caIsoDay(t.at) } : { kind: 'move_in', by: earliest ? caIsoDay(earliest) : '' },
      min: earliest ? caIsoDay(earliest) : null,
      hint: ready,
    })
  const status = !t
    ? r.canSet
      ? v.moveInSaid
        ? `You told us: ${caYou(v.moveInSaid)}. Give us the date, and every step is planned back from it.`
        : 'Give us the date you want to move in, and every step is planned back from it.'
      : null
    : s.tone === 'done'
      ? null
      : s.estimated
        ? s.days > 0
          ? `Our estimate is ${caDays(s.days)} later than this date needs.`
          : `On course${s.spare ? `, with ${caDays(s.spare)} to spare` : ''}.${s.bookBy ? ` Book by ${caWhen(s.bookBy, v.asOf)} to keep it.` : ''}`
        : t.room == null
          ? null
          : t.room >= 0
            ? `Your handover is ${caDays(t.room)} before it.`
            : `Your handover is ${caDays(-t.room)} after it. Your project manager will talk it through with you.`
  const rule = r.request
    ? `You asked to move it to ${caWhen(caD(`${r.request.to}T09:00:00`), v.asOf)} on ${caShort(r.request.at)}. ${(r.request.handoff && r.request.handoff.name) || 'Your team'} has it and will reply in Chat.`
    : r.canSet
      ? t
        ? 'Yours to change until you book; from then it is agreed.'
        : null
      : t
        ? r.movedOn
          ? `Moved on ${caShort(r.movedOn)}${r.movedAsAsked ? ', as you asked' : ' by your team'}. Your ${r.committed ? 'programme is committed' : 'plan is built on it'}${r.committed ? ' to it' : ''}.`
          : r.committed
            ? 'Agreed when you booked. Your programme is committed to it.'
            : 'Agreed when you booked. Your plan is built on it.'
        : 'No move-in date agreed yet. Tell your team the date you need, and they plan to it.'
  const done = s.tone === 'done'
  return (
    <section className={`ca-card ca-movein ${compact ? 'ca-movein--compact' : ''} ${t ? '' : 'is-empty'} ${r.agreed && t ? 'is-agreed' : ''}`}>
      <span className="ca-movein__ico">
        <CaIcon name={r.agreed && t ? 'lock' : 'key'} />
      </span>
      <div className="ca-movein__t">
        <span className="ca-k">
          {t ? CA_DRIVER_WORDS[t.kind] || t.label : 'Your move-in date'}
          {r.agreed && t && <i className="ca-agreed">{r.committed ? 'Committed' : 'Agreed'}</i>}
        </span>
        <b>{t ? caWhen(t.at, v.asOf) : r.canSet ? 'When do you want to move in?' : 'Not agreed yet'}</b>
        {status && <small>{status}</small>}
        {rule && <small className="ca-movein__rule">{rule}</small>}
        {r.canSet && !t && ready && <small className="ca-movein__rule">{ready}</small>}
        {!done && r.canSet && can('set_date_driver') && (
          <button className={t ? 'ca-link' : 'ca-btn ca-btn--sm'} onClick={openSet}>
            {t ? 'Change the date' : 'Set date'}
          </button>
        )}
        {!done && !r.canSet && !r.request && setMoveReq && (
          <button className="ca-link" onClick={() => setMoveReq(true)}>
            {t ? 'Ask to change it' : 'Ask your team'}
          </button>
        )}
      </div>
    </section>
  )
}
// Asking the team to move an agreed move-in date: a new date no earlier than the plan allows, and why. It reaches the
// person who answers the customer, with the request attached, and the card shows it waiting until they reply.
function CaMoveRequest({ v, onSend, onClose }) {
  const t = v.target
  const r = v.moveInRule || {}
  const min = r.earliest ? caIsoDay(r.earliest) : caIsoDay(new Date(new Date(v.asOf).getTime() + 86400000))
  const [to, setTo] = useState(() => (t && caIsoDay(t.at) > min ? caIsoDay(t.at) : min))
  const [why, setWhy] = useState('')
  const [err, setErr] = useState(null)
  const minText = caWhen(caD(`${min}T09:00:00`), v.asOf)
  const send = (e) => {
    e.preventDefault()
    if (!to) return setErr('Pick the date you need.')
    if (to < min) return setErr(`The earliest it can be is ${minText}.`)
    if (t && to === caIsoDay(t.at)) return setErr('That is the date you have now.')
    const problem = onSend(to, why)
    if (problem) setErr(problem)
  }
  return (
    <div className="ca-scrim" onMouseDown={onClose}>
      <form className="ca-sheet" onMouseDown={(e) => e.stopPropagation()} onSubmit={send} noValidate>
        <span className="ca-grab" />
        <h2>{t ? 'Ask to move your move-in date' : 'Ask your team for a move-in date'}</h2>
        <p className="ca-muted">
          {t
            ? `Your move-in date, ${caWhen(t.at, v.asOf)}, was agreed when you booked, and every step of your plan is built on it. Your team checks a new date against the plan and replies in Chat.`
            : 'Your team agrees the date with you and plans every step back from it.'}
        </p>
        <label className="ca-fld">
          <span>The date you need</span>
          <input type="date" value={to} min={min} onChange={(e) => setTo(e.target.value)} />
          <small className="ca-fld__hint">
            {r.earliestFrom === 'plan' && r.handover
              ? `From ${minText}. Your plan hands your home over on ${caWhen(r.handover, v.asOf)}, and you move in 3 days or more after that.`
              : `From ${minText}, the earliest we could have your home ready.`}
          </small>
        </label>
        <label className="ca-fld">
          <span>Why (optional)</span>
          <textarea rows={3} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="A new possession date, a family event, a lease ending" />
        </label>
        {err && <div className="ca-err">{err}</div>}
        <div className="ca-sheet__row">
          <button type="button" className="ca-btn ca-btn--quiet" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ca-btn">
            Send to your team
          </button>
        </div>
      </form>
    </div>
  )
}
function CaAvatar({ who, size }) {
  if (who === 'assistant')
    return (
      <span className={`ca-av ca-av--bot ${size ? `ca-av--${size}` : ''}`} aria-hidden="true">
        <CaIcon name="spark" />
      </span>
    )
  return (
    <span className={`ca-av ca-av--${who.roleId || 'team'} ${size ? `ca-av--${size}` : ''}`} aria-hidden="true">
      {caInitials(who.name) || 'HL'}
    </span>
  )
}
// The design to show: the one booked, else the newest; with the newest plan and presentation we hold, said plainly
// when they belong to another version.
function caDesignNow(v) {
  const d = v.designs.find((x) => x.booked) || v.designs[0] || null
  if (!d) return null
  const firstOf = (k) => (v.designs.find((x) => x[k]) || {})[k] || null
  const quoteFiles = v.files.filter((f) => f.kind === 'quote')
  return {
    ...d,
    planShown: d.plan || firstOf('plan'),
    presentationShown: d.presentation || firstOf('presentation'),
    quoteShown: d.quoteFile || quoteFiles[quoteFiles.length - 1] || null,
  }
}
const caVersionOf = (f) => ((f && f.name.match(/Design v\d+(, Option [A-Z])?/)) || [null])[0]

// ---- Home: where the home is, the date we are working to and how we stand, what is needed, what is next ----
function CaToday({ v, can, go, setForm, setPay, open, unread, setMoveReq }) {
  const s = v.schedule
  const cur = v.phases.find((p) => p.current) || v.phases[v.phases.length - 1]
  const at = v.phases.indexOf(cur)
  const ask = v.yourTurn[0] || null
  const d = caDesignNow(v)
  const albums = caAlbums(v.files)
  // the newest visit first, each in the order it was taken
  const photos = albums.slice().reverse().flatMap((a) => a.files)
  const lastMsg = [...v.thread].reverse().find((m) => m.from !== 'you')
  const visit = v.steps.find((x) => x.id === 'ec_visit')
  return (
    <>
      <div className="ca-hello">
        <span>{caGreeting()}</span>
        <h1>
          Your {v.home.config} in {v.home.city}
        </h1>
      </div>

      <section className={`ca-hero ca-hero--${s.tone}`}>
        {s.tone === 'done' ? (
          <>
            <span className="ca-eyebrow">Handed over</span>
            <b className="ca-hero__date">{caWhen(s.at, v.asOf)}</b>
            <p>Welcome home. Everything we gave you is in your documents.</p>
          </>
        ) : s.estimated ? (
          <>
            <span className="ca-eyebrow">{v.booked ? 'Estimated handover' : `Handover, if you book ${s.atVisit ? 'at your visit' : 'now'}`}</span>
            <div className="ca-hero__row">
              <b className="ca-hero__date">{caWhen(s.at, v.asOf)}</b>
              <CaChip tone={s.tone} onDark>
                {CA_EST_TONE[s.tone]}
              </CaChip>
            </div>
            <p>
              {s.basis === 'typical'
                ? `Worked out for a typical ${s.config || 'home'} on our standard timelines, until your design and quote are ready.`
                : `Worked out from your ${v.booked ? 'booked ' : ''}design on our standard timelines.`}{' '}
              {v.target
                ? s.days > 0
                  ? `That is ${caDays(s.days)} later than your ${caWhen(v.target.at, v.asOf)} date needs.`
                  : `On course for your ${caWhen(v.target.at, v.asOf)} date.`
                : 'Tell us your move-in date and we plan back from it.'}
              {v.booked ? ' Your project manager confirms every date in your plan.' : ''}
            </p>
          </>
        ) : s.tone === 'unplanned' ? (
          v.booked ? (
            <>
              <span className="ca-eyebrow">Your project plan</span>
              <b className="ca-hero__date ca-hero__date--sm">Being prepared</b>
              <p>Your handover date, and a date for every step, will show here once your plan is published.</p>
            </>
          ) : (
            <>
              <span className="ca-eyebrow">{cur.id === 'visit' && cur.at ? 'Your visit' : 'Where you are'}</span>
              <b className="ca-hero__date ca-hero__date--sm">{cur.id === 'visit' && cur.at ? caWhen(cur.at, v.asOf) : cur.label}</b>
              <p>{v.latestQuote ? `Your design and quote are with you: quote v${v.latestQuote.version}, ${caRupees(v.latestQuote.value)} + GST.` : CA_PHASE_LINE[cur.id]}</p>
            </>
          )
        ) : (
          <>
            <span className="ca-eyebrow">Handover</span>
            <div className="ca-hero__row">
              <b className="ca-hero__date">{caWhen(s.at, v.asOf)}</b>
              <CaChip tone={s.tone} onDark />
            </div>
            <p>
              {s.moved
                ? `We told you ${caWhen(s.told, v.asOf)}. We are now working to this date, ${caDays(s.days)} later${v.handover.reason ? `: ${caLower(v.handover.reason).replace(/\.$/, '')}` : ''}. Your project manager will call you about it.`
                : s.firstBehind
                  ? `${s.firstBehind.label} is running ${caDays(s.firstBehind.late)} behind plan. Your handover date holds.`
                  : 'Every step is on schedule.'}
            </p>
          </>
        )}
        {s.tone !== 'done' && (
          <div className="ca-hero__foot">
            <ol className="ca-dots" aria-label={`Step ${at + 1} of ${v.phases.length}`}>
              {v.phases.map((p) => (
                <li key={p.id} className={p.done ? 'done' : p.current ? 'now' : ''} title={p.label} />
              ))}
            </ol>
            <button className="ca-hero__link" onClick={() => go('journey')}>
              <span>
                Step {at + 1} of {v.phases.length} · {cur.label}
              </span>
              <CaIcon name="chev" />
            </button>
          </div>
        )}
      </section>

      {s.tone !== 'done' && (v.target || s.estimated || v.booked) && <CaMoveIn v={v} can={can} setForm={setForm} setMoveReq={setMoveReq} />}

      {ask && (
        <section className="ca-card ca-ask">
          <span className="ca-k">Needs you</span>
          <b>{caYou(ask.what)}</b>
          {(ask.unlocks || ask.due) && (
            <small>
              {ask.due ? `By ${caWhen(ask.due, v.asOf)}. ` : ''}
              {ask.unlocks ? `Then we can go ahead with ${caLower(ask.unlocks)}.` : ''}
            </small>
          )}
          {v.yourTurn.length > 1 && (
            <ul className="ca-more">
              {v.yourTurn.slice(1).map((a, i) => (
                <li key={i}>
                  {caYou(a.what)}
                  {a.due ? <small> · by {caShort(a.due)}</small> : null}
                </li>
              ))}
            </ul>
          )}
          <CaAskButton ask={ask} can={can} setForm={setForm} setPay={setPay} />
        </section>
      )}

      {v.upcoming.length > 0 && (
        <CaSection title={v.upcoming.slice(0, 3).some((x) => x.estimated) ? 'Coming up, estimated' : 'Coming up'} action="Full journey" onAction={() => go('journey')}>
          <div className="ca-card ca-list">
            {v.upcoming.slice(0, 3).map((x) => (
              <CaStepLine key={x.id} s={x} asOf={v.asOf} />
            ))}
          </div>
        </CaSection>
      )}
      {!v.upcoming.length && !v.booked && visit && !visit.at && (
        <CaSection title="Coming up">
          <div className="ca-card ca-list">
            <p className="ca-muted">Your Experience Centre visit is the next step. Your designer will fix a time with you.</p>
          </div>
        </CaSection>
      )}

      <button className="ca-card ca-talk" onClick={() => go('chat')}>
        {lastMsg ? (
          <>
            <CaAvatar who={lastMsg.from === 'assistant' ? 'assistant' : lastMsg} />
            <span className="ca-talk__body">
              <small>
                {lastMsg.from === 'assistant' ? ASSISTANT_NAME[v.brand] || ASSISTANT_NAME.homelane : `${lastMsg.name || lastMsg.role}`} · {caShort(lastMsg.at)}
              </small>
              <span>{lastMsg.text}</span>
            </span>
            {unread > 0 ? <i className="ca-badge ca-badge--inline">{unread}</i> : <CaIcon name="chev" />}
          </>
        ) : (
          <>
            <CaAvatar who="assistant" />
            <span className="ca-talk__body">
              <b>Ask anything about your home</b>
              <span>Dates, payments, your design. Your team is here too.</span>
            </span>
            <CaIcon name="chev" />
          </>
        )}
      </button>

      {v.nextContact && !(s.tone === 'done') && (
        <div className="ca-card ca-next">
          <span className="ca-next__ico">
            <CaIcon name="call" />
          </span>
          <div>
            <b>We talk next on {caWhen(v.nextContact.at, v.asOf)}</b>
            <span>{caCap(v.nextContact.about)}</span>
          </div>
          {can('customer_confirm_slot') && (
            <button className="ca-link" onClick={() => setForm({ id: 'customer_confirm_slot' })}>
              Change
            </button>
          )}
        </div>
      )}

      {d && (
        <CaSection title="Your design" action="Open" onAction={() => go('design')}>
          <div className="ca-card ca-dcard">
            {v.views && v.views.length ? (
              <button className="ca-dcard__plan ca-dcard__plan--3d" onClick={() => open(v.views, 0)} aria-label="Your home in 3D">
                <img src={caFileUrl(v.views[0])} alt="" loading="lazy" />
                <span className="ca-gal__cap">
                  <CaIcon name="cube" />
                  {v.views.length} views in 3D
                </span>
              </button>
            ) : (
              d.planShown && (
                <button className="ca-dcard__plan" onClick={() => open(d.planShown)} aria-label="Open your plan">
                  <img src={caFileUrl(d.planShown)} alt="" loading="lazy" />
                </button>
              )
            )}
            <div className="ca-dcard__body">
              <div>
                <b>
                  Design v{d.version}
                  {d.option ? ` · ${d.option}` : ''}
                </b>
                {v.quote && v.quote.payable ? (
                  <span>
                    {caRupees(v.quote.payable)} all in · {v.quote.rooms.reduce((a, r) => a + r.count, 0)} rooms
                  </span>
                ) : (
                  d.quote && <span>{caRupees(d.quote.value)} + GST</span>
                )}
              </div>
              {d.booked ? <span className="ca-pill">Booked</span> : <span className="ca-pill ca-pill--soft">Latest</span>}
            </div>
            <div className="ca-dcard__acts">
              <button disabled={!d.presentationShown} onClick={() => open(d.presentationShown)}>
                <CaIcon name="present" />
                Presentation
              </button>
              <button disabled={!d.quoteShown} onClick={() => open(d.quoteShown)}>
                <CaIcon name="quote" />
                Quote
              </button>
              <button disabled={!d.planShown} onClick={() => open(d.planShown)}>
                <CaIcon name="plan" />
                Plan
              </button>
            </div>
          </div>
        </CaSection>
      )}
      {!d && v.start.estimate && (
        <CaSection title="Your estimate">
          <div className="ca-card ca-est">
            <b className="ca-big">
              {caLakh(v.start.estimate.range[0])} to {caLakh(v.start.estimate.range[1])}
            </b>
            <span className="ca-muted">
              For your {v.start.estimate.config}
              {v.start.estimate.sqft ? ` of ${v.start.estimate.sqft} sq ft` : ''}: {v.start.estimate.rooms.join(', ')}. Your designer gives you a line-by-line quote after your
              visit.
            </span>
          </div>
        </CaSection>
      )}

      {photos.length > 0 && (
        <CaSection title="From your home" action="All photos" onAction={() => go('journey')}>
          <div className="ca-strip">
            {photos.slice(0, 8).map((f, i) => (
              <button key={f.sha256 + i} onClick={() => open(photos, i)} aria-label={f.name}>
                <img src={caFileUrl(f)} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        </CaSection>
      )}

      {v.files.length > 0 && (
        <button className="ca-card ca-row" onClick={() => go('files')}>
          <span className="ca-row__ico">
            <CaIcon name="docs" />
          </span>
          <span>
            <b>Your documents</b>
            <small>Plans, presentations, quotes and receipts</small>
          </span>
          <b className="ca-row__n">{v.files.filter((f) => f.kind !== 'photo' && f.kind !== 'render').length}</b>
          <CaIcon name="chev" />
        </button>
      )}
    </>
  )
}

function CaAskButton({ ask, can, setForm, setPay }) {
  if (ask.kind === 'pay')
    return (
      <button className="ca-btn" disabled={!can('customer_pay')} onClick={() => setPay(ask)}>
        Pay {ask.amount != null ? caRupees(ask.amount) : ''}
      </button>
    )
  if (ask.kind === 'site' && can('customer_confirm_slot'))
    return (
      <button className="ca-btn" onClick={() => setForm({ id: 'customer_confirm_slot', prefill: { about: ask.what } })}>
        Tell us when
      </button>
    )
  if (ask.kind === 'approve' && can('customer_approve_snags'))
    return (
      <button className="ca-btn" onClick={() => setForm({ id: 'customer_approve_snags' })}>
        Review the fixes
      </button>
    )
  if (ask.kind === 'accept' && can('customer_accept_deck'))
    return (
      <button className="ca-btn" onClick={() => setForm({ id: 'customer_accept_deck' })}>
        Accept
      </button>
    )
  return null
}

// ---- Journey: every step from the first question to the keys, past and to come, against the plan ----
function CaJourney({ v, open, can, setForm, setMoveReq }) {
  const s = v.schedule
  const albums = caAlbums(v.files)
  // each album sits under the last step done on or before its day
  const doneSteps = v.steps.filter((x) => x.done)
  const albumsAt = {}
  for (const a of albums) {
    const named = CA_ALBUM_STEP[a.key] && v.steps.find((x) => x.id === CA_ALBUM_STEP[a.key])
    const st =
      named ||
      [...doneSteps].reverse().find((x) => new Date(x.at).setHours(0, 0, 0, 0) <= new Date(a.at).getTime()) ||
      doneSteps[doneSteps.length - 1]
    if (st) (albumsAt[st.id] = albumsAt[st.id] || []).push(a)
  }
  const [openPh, setOpenPh] = useState(() => new Set())
  const toggle = (id) => {
    const n = new Set(openPh)
    n.has(id) ? n.delete(id) : n.add(id)
    setOpenPh(n)
  }
  const firstToCome = v.steps.find((x) => !x.done)
  const doneCount = v.steps.filter((x) => x.done).length
  return (
    <>
      <h1 className="ca-h1">Your journey</h1>
      <section className="ca-card ca-jsum">
        <div>
          <span className="ca-k">{s.tone === 'done' ? 'Handed over' : s.estimated ? 'Handover, estimated' : 'Handover'}</span>
          <b>{s.at ? caWhen(s.at, v.asOf) : v.booked ? 'Date with your plan' : 'Set when you book'}</b>
        </div>
        {s.at && s.tone !== 'done' && <CaChip tone={s.tone}>{s.estimated ? CA_EST_TONE[s.tone] : null}</CaChip>}
        <div className="ca-jsum__bar" aria-label={`${doneCount} of ${v.steps.length} steps done`}>
          <i style={{ width: `${Math.round((doneCount / v.steps.length) * 100)}%` }} />
        </div>
        <small>
          {doneCount} of {v.steps.length} steps done
          {s.estimated
            ? s.stepsBehind
              ? ` · ${s.stepsBehind} step${s.stepsBehind > 1 ? 's' : ''} behind your date`
              : ' · dates to come are estimates'
            : s.stepsBehind
              ? ` · ${s.stepsBehind} running a little behind plan`
              : ''}
        </small>
      </section>
      {s.tone !== 'done' && <CaMoveIn v={v} can={can} setForm={setForm} setMoveReq={setMoveReq} compact />}
      <ol className="ca-phases">
        {v.phases.map((p, pi) => {
          const steps = v.steps.filter((x) => x.phase === p.id)
          if (!steps.length) return null
          const shut = p.done && !openPh.has(p.id)
          const pics = steps.flatMap((x) => albumsAt[x.id] || []).reduce((a, al) => a + al.files.length, 0)
          return (
            <li key={p.id} className={`ca-phase ${p.done ? 'is-done' : p.current ? 'is-now' : ''}`}>
              <button className="ca-phase__head" onClick={() => p.done && toggle(p.id)} aria-expanded={p.done ? !shut : undefined} disabled={!p.done}>
                <span className="ca-phase__n">{p.done ? <CaIcon name="check" /> : pi + 1}</span>
                <span className="ca-phase__t">
                  <b>{p.label}</b>
                  <small>
                    {p.done
                      ? `Done ${caWhen(p.at, v.asOf)}`
                      : p.current
                        ? `Now${p.at ? ` · ${p.estimated ? 'estimated ' : ''}by ${caWhen(p.at, v.asOf)}` : ''}`
                        : p.at
                          ? `${p.estimated ? 'Estimated by' : 'By'} ${caWhen(p.at, v.asOf)}`
                          : 'Date to come'}
                    {shut && pics ? ` · ${pics} photo${pics > 1 ? 's' : ''}` : ''}
                  </small>
                </span>
                {p.done && <CaIcon name={shut ? 'down' : 'up'} />}
              </button>
              {!shut && (
                <ul className="ca-steps">
                  {steps.map((x) => (
                    <li key={x.id} className={`ca-step ca-step--${x.tone} ${firstToCome && x.id === firstToCome.id ? 'is-next' : ''}`}>
                      {firstToCome && x.id === firstToCome.id && (
                        <div className="ca-today">
                          <span>Today · {caWhen(v.asOf, v.asOf)}</span>
                        </div>
                      )}
                      <CaStepLine s={x} asOf={v.asOf} />
                      {(albumsAt[x.id] || []).map((a) => (
                        <div key={a.key} className="ca-album">
                          <small>
                            {a.name} · {caShort(a.at)} · {a.files.length} photo{a.files.length > 1 ? 's' : ''}
                            {a.by ? ` · by ${a.by}` : ''}
                          </small>
                          <div className="ca-strip ca-strip--sm">
                            {a.files.map((f, i) => (
                              <button key={f.sha256 + i} onClick={() => open(a.files, i)} aria-label={f.name}>
                                <img src={caFileUrl(f)} alt="" loading="lazy" />
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ol>
      <p className="ca-small ca-center">
        {s.estimated
          ? 'Dates marked Estimated are worked out from your design and our standard timelines, planned back from your move-in date. They become your plan when your project manager publishes it.'
          : 'These are the dates we are working to. If one moves, it moves here first, and we call you.'}
      </p>
    </>
  )
}

// ---- Chat: the assistant and the team in one thread ----
function CaChatHead({ v, onTeam }) {
  const team = v.team.slice(0, 3)
  return (
    <button className="ca-chathead" onClick={onTeam} aria-label="Your team">
      <span className="ca-stack">
        <CaAvatar who="assistant" size="sm" />
        {team.map((t) => (
          <CaAvatar key={t.roleId} who={t} size="sm" />
        ))}
      </span>
      <span className="ca-chathead__t">
        <b>Your home team</b>
        <small>{v.answers ? `Assistant answers at once · ${v.answers.name} replies here` : 'Assistant answers at once · your team replies here'}</small>
      </span>
      <CaIcon name="chev" />
    </button>
  )
}
function CaChat({ v, can, go, setForm, open, setPay, setTeamOpen, setMoveReq, onChanged }) {
  const [draft, setDraft] = useState('')
  const [typing, setTyping] = useState(false)
  const [err, setErr] = useState(null)
  const end = useRef(null)
  const input = useRef(null)
  const botName = ASSISTANT_NAME[v.brand] || ASSISTANT_NAME.homelane
  useEffect(() => {
    if (end.current) end.current.scrollIntoView({ block: 'end' })
  }, [v.thread.length, typing])
  const send = (text) => {
    const t = String(text || '').trim()
    if (!t || typing) return
    const r = appendEvent(v.id, 'customer_message', { text: t }, { persona: 'customer', role: 'customer', name: v.customer.name })
    if (!r.ok) return setErr(r.reason)
    setErr(null)
    setDraft('')
    onChanged()
    // the assistant reads the record as it stands now, and answers in the same thread
    const now = caView(getOrderSync(v.id))
    const ans = assistantReply(now, t)
    setTyping(true)
    const post = (a) => {
      appendSystemEvent(v.id, {
        type: 'message',
        actor: { kind: 'system', ref: 'assistant' },
        data: { speakerRole: 'assistant', text: a.text, channel: 'customer_page', cards: a.cards, handoff: a.handoff, replyTo: r.event.id, intent: a.intent },
      })
      setTyping(false)
      onChanged()
    }
    const quick = () => setTimeout(() => post(ans), 700 + Math.min(900, ans.text.length * 3))
    // a question about the quote (not a change, which goes to a person): Claude answers from the quote, when it can
    if (['quote', 'design', 'other'].includes(ans.intent) && caQuoteQuestion(t)) {
      caAskReady()
        .then((up) => (up ? caAskQuote(now, t) : null))
        .then((text) => (text ? post({ text, cards: [{ kind: 'go', to: 'design', label: 'Your quote, room by room' }], handoff: null, intent: 'quote_ask' }) : quick()))
        .catch(quick)
    } else quick()
  }
  // a question started from the Design tab waits in the box
  useEffect(() => {
    if (caPendingAsk) {
      setDraft(caPendingAsk)
      caPendingAsk = null
      if (input.current) input.current.focus()
    }
  }, [])
  const chips = suggestedQuestions(v)
  const items = []
  v.thread.forEach((m, i) => {
    const prev = v.thread[i - 1]
    if (!prev || !caSameDay(prev.at, m.at)) items.push({ day: m.at })
    items.push({ m, first: !prev || prev.from !== m.from || prev.roleId !== m.roleId || !caSameDay(prev.at, m.at) })
  })
  return (
    <>
      <div className="ca-thread" aria-live="polite">
        <div className="ca-intro">
          <CaAvatar who="assistant" size="lg" />
          <b>Hello, I'm your {botName}</b>
          <p>
            I answer from your home's own record, straight away: your dates, payments and design. Anything I can't answer goes to{' '}
            {v.answers ? `${v.answers.name}, your ${v.answers.role.toLowerCase()},` : 'your HomeLane team,'} who replies right here.
          </p>
        </div>
        {items.map((x, i) =>
          x.day ? (
            <div key={`d${i}`} className="ca-dayline">
              <span>{caSameDay(x.day, v.asOf) ? 'Today' : caWhen(x.day, v.asOf)}</span>
            </div>
          ) : (
            <CaBubble
              key={x.m.id || i}
              m={x.m}
              first={x.first}
              v={v}
              can={can}
              go={go}
              setForm={setForm}
              open={open}
              setPay={setPay}
              setTeamOpen={setTeamOpen}
              setMoveReq={setMoveReq}
              botName={botName}
            />
          )
        )}
        {typing && (
          <div className="ca-msg ca-msg--assistant is-first">
            <CaAvatar who="assistant" size="sm" />
            <div className="ca-msg__col">
              <div className="ca-bubble ca-bubble--typing" aria-label={`${botName} is typing`}>
                <i />
                <i />
                <i />
              </div>
            </div>
          </div>
        )}
        <div ref={end} />
      </div>
      <div className="ca-compose">
        <div className="ca-chips" role="list">
          {chips.map((c) => (
            <button key={c} role="listitem" onClick={() => send(c)} disabled={typing}>
              {c}
            </button>
          ))}
        </div>
        {err && <div className="ca-err">{err}</div>}
        <form
          className="ca-compose__row"
          onSubmit={(e) => {
            e.preventDefault()
            send(draft)
          }}>
          <input
            ref={input}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ask about your home, or message your team"
            aria-label="Message"
            enterKeyHint="send"
          />
          <button type="submit" className="ca-send" disabled={!draft.trim() || typing} aria-label="Send">
            <CaIcon name="send" />
          </button>
        </form>
      </div>
    </>
  )
}
function CaBubble({ m, first, v, can, go, setForm, open, setPay, setTeamOpen, setMoveReq, botName }) {
  const who = m.from === 'assistant' ? botName : m.from === 'team' ? `${m.name || m.role}${m.name && m.role ? ` · ${m.role}` : ''}` : null
  return (
    <>
      <div className={`ca-msg ca-msg--${m.from} ${first ? 'is-first' : ''}`}>
        {m.from !== 'you' && (first ? <CaAvatar who={m.from === 'assistant' ? 'assistant' : m} size="sm" /> : <span className="ca-av-gap" />)}
        <div className="ca-msg__col">
          {first && who && <small className="ca-msg__who">{who}</small>}
          <div className={`ca-bubble ca-bubble--${m.from}`}>
            <span>{m.text}</span>
            <small className="ca-bubble__time">{caTime(m.at)}</small>
          </div>
          {m.cards.length > 0 && (
            <div className="ca-cards">
              {m.cards.map((c, i) => (
                <CaChatCard key={i} c={c} v={v} can={can} go={go} setForm={setForm} open={open} setPay={setPay} setTeamOpen={setTeamOpen} setMoveReq={setMoveReq} />
              ))}
            </div>
          )}
        </div>
      </div>
      {m.handoff && (
        <div className="ca-handoff">
          <CaIcon name="people" />
          <span>
            Passed to <b>{m.handoff.name || 'your HomeLane team'}</b>
            {m.handoff.name ? `, ${m.handoff.role.toLowerCase()}` : ''}
          </span>
        </div>
      )}
    </>
  )
}
// What the assistant shows under an answer: live, from the record as it is now
function CaChatCard({ c, v, can, go, setForm, open, setPay, setTeamOpen, setMoveReq }) {
  if (c.kind === 'step') {
    const s = v.steps.find((x) => x.id === c.id)
    if (!s) return null
    return (
      <button className="ca-ccard" onClick={() => go('journey')}>
        <CaStepLine s={s} asOf={v.asOf} />
      </button>
    )
  }
  if (c.kind === 'pay') {
    const ask = v.yourTurn.find((a) => a.kind === 'pay' && (!c.milestoneId || a.milestoneId === c.milestoneId))
    const paid = v.money && v.money.schedule.find((x) => x.id === c.milestoneId && x.paid)
    if (paid)
      return (
        <div className="ca-ccard ca-ccard--row">
          <CaIcon name="check" />
          <span>
            {paid.title} paid on {caWhen(paid.paidAt, v.asOf)}
          </span>
        </div>
      )
    if (!ask) return null
    return (
      <div className="ca-ccard ca-ccard--pay">
        <span>
          <small>{caYou(ask.what)}</small>
          <b>{caRupees(ask.amount)}</b>
        </span>
        <button className="ca-btn ca-btn--sm" disabled={!can('customer_pay')} onClick={() => setPay(ask)}>
          Pay
        </button>
      </div>
    )
  }
  if (c.kind === 'file') {
    const f = v.files.find((x) => x.sha256 === c.sha256) || { sha256: c.sha256, name: c.name, mime: c.mime, kind: c.fileKind, at: null }
    return (
      <button className="ca-ccard ca-ccard--row" onClick={() => open(f)}>
        <span className="ca-ficon">
          <CaIcon name={CA_KIND_ICON[f.kind] || 'docs'} />
        </span>
        <span className="ca-ccard__t">
          <b>{f.name}</b>
          <small>{f.mime === 'application/pdf' ? 'PDF' : f.mime.startsWith('image/') ? 'Image' : 'Document'} · opens here</small>
        </span>
        <CaIcon name="chev" />
      </button>
    )
  }
  if (c.kind === 'photos') {
    const a = caAlbums(v.files).find((x) => x.key === c.album)
    if (!a) return null
    return (
      <div className="ca-ccard">
        <small className="ca-ccard__k">
          {a.name} · {caWhen(a.at, v.asOf)}
        </small>
        <div className="ca-strip ca-strip--sm">
          {a.files.map((f, i) => (
            <button key={f.sha256 + i} onClick={() => open(a.files, i)} aria-label={f.name}>
              <img src={caFileUrl(f)} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      </div>
    )
  }
  if (c.kind === 'team')
    return (
      <button className="ca-ccard ca-ccard--row" onClick={() => setTeamOpen(true)}>
        <span className="ca-stack">
          {v.team.map((t) => (
            <CaAvatar key={t.roleId} who={t} size="sm" />
          ))}
        </span>
        <span className="ca-ccard__t">
          <b>Your team</b>
          <small>{v.team.length} people</small>
        </span>
        <CaIcon name="chev" />
      </button>
    )
  if (c.kind === 'slot')
    return can('customer_confirm_slot') ? (
      <button className="ca-ccard ca-ccard--row" onClick={() => setForm({ id: 'customer_confirm_slot', prefill: { about: 'A call about my home' } })}>
        <span className="ca-ficon">
          <CaIcon name="call" />
        </span>
        <span className="ca-ccard__t">
          <b>Pick a time for a call</b>
          <small>Your team rings you then</small>
        </span>
        <CaIcon name="chev" />
      </button>
    ) : null
  if (c.kind === 'movein') return <CaMoveIn v={v} can={can} setForm={setForm} setMoveReq={setMoveReq} compact />
  if (c.kind === 'go')
    return (
      <button className="ca-golink" onClick={() => go(c.to)}>
        {c.label}
        <CaIcon name="arrow" />
      </button>
    )
  return null
}

function CaTeamSheet({ v, can, onClose, setForm, go }) {
  return (
    <div className="ca-scrim" onMouseDown={onClose}>
      <div className="ca-sheet" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Your team">
        <span className="ca-grab" />
        <h2>Your home team</h2>
        <ul className="ca-team">
          <li>
            <CaAvatar who="assistant" />
            <span>
              <b>{ASSISTANT_NAME[v.brand] || ASSISTANT_NAME.homelane}</b>
              <small>Answers from your home's record, any time</small>
            </span>
          </li>
          {v.team.map((t) => (
            <li key={t.roleId}>
              <CaAvatar who={t} />
              <span>
                <b>{t.name}</b>
                <small>
                  {t.role} · with you since {caShort(t.since)}
                  {v.answers && v.answers.roleId === t.roleId ? ' · answers your messages' : ''}
                </small>
              </span>
            </li>
          ))}
        </ul>
        {!v.team.length && <p className="ca-muted">Your designer looks after you until you book. Your project team is named when you book.</p>}
        <div className="ca-sheet__row">
          {can('customer_confirm_slot') && (
            <button
              className="ca-btn ca-btn--quiet"
              onClick={() => {
                onClose()
                setForm({ id: 'customer_confirm_slot', prefill: { about: 'A call about my home' } })
              }}>
              Ask for a call
            </button>
          )}
          <button
            className="ca-btn"
            onClick={() => {
              onClose()
              go('chat')
            }}>
            Message
          </button>
        </div>
      </div>
    </div>
  )
}

// ---- Design: the home as designed. The 3D views SpaceCraft took of it, the presentation, quote and plan opened
// here, and the quote room by room as the customer reads it: each room, what is in it, what it costs all in ----
// what a room card holds, in a line: its first four things, then how many more ("Wardrobe · Bedside tables · 3 more")
const caThings = (lines) => {
  const t = lines.map((l) => l.title.replace(/[,:].*$/, '').replace(/^Kitchen (\w)/, (m, c) => c.toUpperCase()))
  return t.length > 4 ? `${t.slice(0, 3).join(' · ')} · ${t.length - 3} more` : t.join(' · ')
}
const CA_ROOM_ICON = { kitchen: 'kitchen', living: 'sofa', foyer: 'door', bed: 'bed', dress: 'hanger', study: 'design', bath: 'bath', utility: 'kitchen', other: 'plan', services: 'bulb' }
const caOptionOf = (f) => ((f && f.name.match(/Option [A-Z]/)) || [null])[0]
function CaDesign({ v, setForm, open, go }) {
  // before booking, the options side by side: one at a time, the newest first
  const opts = (v.options || []).filter((o) => o.quote)
  const [optAt, setOptAt] = useState(0)
  const opt = opts.length > 1 ? opts[Math.min(optAt, opts.length - 1)] : null
  const now = caDesignNow(v)
  const mine = opt && v.designs.find((x) => x.version === opt.version)
  // an option shows its own quote file or none (its quote reads room by room below), never another version's
  const d = mine ? { ...mine, planShown: mine.plan || now.planShown, presentationShown: mine.presentation || now.presentationShown, quoteShown: mine.quoteFile || null } : now
  const Q = opt ? opt.quote : v.quote
  const b = v.brief
  const rows = b
    ? [
        ['Feel', b.feel && caCap(caYou(b.feel))],
        ['You liked', caCap(b.yes.map(caYou).join('; '))],
        ['Maybe', caCap(b.maybe.map(caYou).join('; '))],
        ['Not for you', caCap(b.no.map(caYou).join('; '))],
        ['Must have', caCap(b.mustHave.join(', '))],
        ['Avoid', caCap(b.avoid.join(', '))],
        ['Your home', b.household ? caCap(b.household) : b.firstHome ? 'Your first home' : null],
        ['Budget', b.budget && caCap(b.budget)],
        ['Moving in', b.moveIn && caCap(caWhenText(b.moveIn, v.asOf))],
        ['Leaning to', b.leaning],
        ['From your side', caCap(b.yours.map(caYou).join(', '))],
      ].filter(([, x]) => x)
    : []
  const [openV, setOpenV] = useState(null)
  const est = v.start.estimate
  // a file another version's: say whose, in the tile, plainly
  const whose = (f) => (d && f && f.about && f.about.version !== d.version ? `Design v${f.about.version}${caOptionOf(f) && caOptionOf(f) !== d.option ? `, ${caOptionOf(f)}` : ''}` : null)
  return (
    <>
      <h1 className="ca-h1">Your design</h1>
      {d ? (
        <>
          {opt && (
            <div className="ca-seg" role="tablist" aria-label="Your options">
              {opts.map((o, i) => (
                <button key={o.option} role="tab" aria-selected={o === opt} className={o === opt ? 'is-on' : ''} onClick={() => setOptAt(i)}>
                  <b>{o.option}</b>
                  <small>{caLakh(o.quote.payable || o.value)}</small>
                </button>
              ))}
            </div>
          )}
          <CaDesignHero v={v} d={d} Q={Q} open={open} />
          <div className="ca-tiles">
            <CaTile
              icon="present"
              label="Presentation"
              sub={d.presentationShown ? (whose(d.presentationShown) ? `${whose(d.presentationShown)}, slides` : 'Slides, here') : 'Comes with your design'}
              file={d.presentationShown}
              open={open}
              cover
            />
            <CaTile icon="quote" label="Quote" sub={d.quoteShown ? 'Every line, here' : Q && Q.rooms && Q.rooms.length ? 'Room by room, below' : 'Comes with your design'} file={d.quoteShown} open={open} />
            <CaTile
              icon="plan"
              label="Plan"
              sub={d.planShown ? (whose(d.planShown) ? `${whose(d.planShown)}, to zoom` : 'Zoom in, room by room') : 'Comes with your design'}
              file={d.planShown}
              open={open}
            />
          </div>
          {Q && Q.rooms && Q.rooms.length > 0 && <CaQuoteRooms v={v} Q={Q} open={open} go={go} quoteFile={d.quoteShown} />}
        </>
      ) : (
        <section className="ca-card ca-est">
          <span className="ca-k">Your estimate</span>
          {est ? (
            <>
              <b className="ca-big">
                {caLakh(est.range[0])} to {caLakh(est.range[1])}
              </b>
              <span className="ca-muted">
                For your {est.config}
                {est.sqft ? ` of ${est.sqft} sq ft` : ''}: {est.rooms.join(', ')}. Your first design and quote come after your visit.
              </span>
            </>
          ) : (
            <span className="ca-muted">Your first design and quote come after your visit.</span>
          )}
        </section>
      )}

      <details className="ca-card ca-fold">
        <summary>
          <span>
            <b>What we heard from you</b>
            <small>{rows.length ? `${rows.length} things, from ${v.conversations.length || 'your'} conversation${v.conversations.length === 1 ? '' : 's'}` : 'After your visit'}</small>
          </span>
          <CaIcon name="down" />
        </summary>
        {rows.length ? (
          <dl className="ca-dl">
            {rows.map(([k, x]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{x}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="ca-muted">We will write down what you tell us at your Experience Centre visit, and show it here.</p>
        )}
        <button className="ca-link" onClick={() => go('chat')}>
          Tell us if we heard wrong
        </button>
      </details>

      {v.designs.length > 1 && (
        <details className="ca-card ca-fold">
          <summary>
            <span>
              <b>Every version</b>
              <small>
                {v.designs.length} designs and quotes, the {d && d.booked ? 'booked one' : 'newest'} above
              </small>
            </span>
            <CaIcon name="down" />
          </summary>
          <div className="ca-versions">
            {v.designs.map((x) => (
              <div key={x.version} className={`ca-ver ${openV === x.version ? 'is-open' : ''}`}>
                <button className="ca-ver__head" onClick={() => setOpenV(openV === x.version ? null : x.version)} aria-expanded={openV === x.version}>
                  <span>
                    <b>
                      v{x.version}
                      {x.option ? ` · ${x.option}` : ''}
                    </b>
                    <small>{x.quote ? caWhen(x.quote.at, v.asOf) : ''}</small>
                  </span>
                  {x.booked && <span className="ca-pill">Booked</span>}
                  <b className="ca-ver__price">{x.quote ? caLakh(x.quote.value) : ''}</b>
                  <CaIcon name={openV === x.version ? 'up' : 'down'} />
                </button>
                {openV === x.version && (
                  <div className="ca-ver__files">
                    {[x.plan, x.presentation, x.quoteFile].filter(Boolean).length ? (
                      [x.plan, x.presentation, x.quoteFile].filter(Boolean).map((f) => (
                        <button key={f.sha256} onClick={() => open(f)}>
                          <CaIcon name={CA_KIND_ICON[f.kind] || 'docs'} />
                          {f.kind === 'drawing' ? 'Plan' : f.kind === 'presentation' ? 'Presentation' : 'Quote'}
                        </button>
                      ))
                    ) : (
                      <small className="ca-muted">
                        Quote v{x.quote ? x.quote.version : x.version}, {x.quote ? `${caRupees(x.quote.value)} + GST` : ''}. No files for this version.
                      </small>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </details>
      )}
    </>
  )
}
// The design's opening: the 3D views SpaceCraft took (the whole home, then each room), to swipe; before there are
// any, the plan. Under it, which design it is and what it costs all in.
function CaDesignHero({ v, d, Q, open }) {
  const views = v.views || []
  const [at, setAt] = useState(0)
  const strip = useRef(null)
  const total = Q && Q.payable
  return (
    <section className="ca-card ca-dhero">
      {views.length ? (
        <div className="ca-gal">
          <div
            className="ca-gal__track"
            ref={strip}
            onScroll={(e) => {
              const el = e.currentTarget
              const i = Math.round(el.scrollLeft / el.clientWidth)
              if (i !== at) setAt(i)
            }}>
            {views.map((f, i) => (
              <button key={f.sha256} className="ca-gal__slide" onClick={() => open(views, i)} aria-label={f.cap || f.name}>
                <img src={caFileUrl(f)} alt={f.cap || ''} loading={i ? 'lazy' : 'eager'} />
                <span className="ca-gal__cap">
                  <CaIcon name="cube" />
                  {f.view === 'hero' ? 'Your home in 3D' : f.cap || f.view}
                </span>
              </button>
            ))}
          </div>
          {views.length > 1 && (
            <ol className="ca-gal__dots" aria-hidden="true">
              {views.map((f, i) => (
                <li key={f.sha256} className={i === at ? 'on' : ''} />
              ))}
            </ol>
          )}
        </div>
      ) : (
        <button className="ca-dhero__plan" onClick={() => d.planShown && open(d.planShown)} disabled={!d.planShown} aria-label="Open your plan">
          {d.planShown ? <img src={caFileUrl(d.planShown)} alt="Your floor plan, designed" /> : <span className="ca-muted">Your plan comes with your design</span>}
          {d.planShown && (
            <span className="ca-dhero__zoom">
              <CaIcon name="expand" />
            </span>
          )}
        </button>
      )}
      <div className="ca-dhero__body">
        <div>
          <span className="ca-k">{d.booked ? 'Booked design' : (v.options || []).length > 1 ? 'One of your options' : 'Latest design'}</span>
          <b>
            Design v{d.version}
            {d.option ? ` · ${d.option}` : ''}
          </b>
        </div>
        <div className="ca-dhero__price">
          <b>{total ? caRupees(total) : d.quote ? caRupees(d.quote.value) : ''}</b>
          <small>{total ? 'all in, with GST' : d.quote ? `+ GST · quote v${d.quote.version}` : ''}</small>
        </div>
      </div>
      {v.viewsFrom && <p className="ca-small">These 3D views are of design v{v.viewsFrom}, the newest your designer has shared in 3D.</p>}
    </section>
  )
}
// The quote room by room, as the customer reads it: SpaceCraft's own summary when the design came with it (each thing
// they get as one line, its size and its price, all in), each room with its 3D view when there is one. "Delve into more
// details" at the bottom shows what each line is made of, and the full quotation with every item; "Ask about your quote"
// takes a question to the assistant. The total under them.
function CaQuoteRooms({ v, Q, open, go, quoteFile }) {
  const [openR, setOpenR] = useState(null)
  const [deep, setDeep] = useState(false)
  const views = v.views || []
  const viewOf = (r) => views.find((f) => r.keys.includes(f.view)) || null
  const roomsTotal = Q.payable && Q.designFee != null ? Q.payable - Q.designFee : Q.rooms.reduce((a, r) => a + r.price, 0)
  const ask = () => {
    caPendingAsk = 'What does my quote include, and where could we save?'
    go('chat')
  }
  return (
    <CaSection title="What you are paying for" className="ca-rooms2">
      <p className="ca-lede">Room by room, each thing you get, its size and its price, all in.</p>
      {Q.rooms.map((r) => {
        const f = viewOf(r)
        const isOpen = deep || openR === r.key
        return (
          <article key={r.key} className={`ca-card ca-room ${f ? 'has-view' : ''} ${isOpen ? 'is-open' : ''}`}>
            {f && (
              <button className="ca-room__view" onClick={() => open(views, views.indexOf(f))} aria-label={`${r.name} in 3D`}>
                <img src={caFileUrl(f)} alt="" loading="lazy" />
                <span className="ca-gal__cap">
                  <CaIcon name="cube" />
                  3D
                </span>
              </button>
            )}
            <button className="ca-room__head" onClick={() => setOpenR(openR === r.key ? null : r.key)} aria-expanded={isOpen}>
              {!f && (
                <span className="ca-room__ico">
                  <CaIcon name={CA_ROOM_ICON[r.kind] || 'plan'} />
                </span>
              )}
              <span className="ca-room__t">
                <b>{r.name}</b>
                <small>
                  {r.count > 1 ? `${caThings(r.lines)} in each · ${caRupees(r.each)} each` : caThings(r.lines)}
                </small>
              </span>
              <span className="ca-room__price">{caRupees(r.price)}</span>
              <CaIcon name={isOpen ? 'up' : 'down'} />
            </button>
            {isOpen && (
              <ul className="ca-room__lines">
                {r.lines.map((l, i) => (
                  <li key={i}>
                    <span>
                      <b>{l.title}</b>
                      {(l.size || l.detail) && <small>{l.size || l.detail}</small>}
                      {deep && l.parts && l.parts.length > 1 && (
                        <span className="ca-room__parts">
                          {l.parts.map((x, k) => (
                            <span key={k}>
                              <i>
                                {x.name}
                                {x.count > 1 ? ` × ${x.count}` : ''}
                              </i>
                              <i>{caRupees(x.price)}</i>
                            </span>
                          ))}
                        </span>
                      )}
                    </span>
                    <span className="ca-room__lp">{caRupees(l.price)}</span>
                  </li>
                ))}
                {r.count > 1 && <li className="ca-room__note">The same in each: {r.names.join(', ')}.</li>}
              </ul>
            )}
          </article>
        )
      })}
      <section className="ca-card ca-qtot">
        <div>
          <span>All the rooms</span>
          <b>{caRupees(roomsTotal)}</b>
        </div>
        {Q.designFee ? (
          <div>
            <span>Design and project management</span>
            <b>{caRupees(Q.designFee)}</b>
          </div>
        ) : null}
        <div className="ca-qtot__all">
          <span>Your home, all in</span>
          <b>{caRupees(Q.payable)}</b>
        </div>
        <small>
          With GST{Q.gst ? ` of ${caRupees(Q.gst)}` : ''}
          {Q.saving ? `. You save ${caRupees(Q.saving)} on the list price of ${caRupees(Q.list)}.` : '.'}
        </small>
      </section>
      <div className="ca-qmore">
        <button className="ca-btn ca-btn--quiet" onClick={() => setDeep(!deep)} aria-pressed={deep}>
          <CaIcon name={deep ? 'up' : 'down'} />
          {deep ? 'Back to the summary' : 'Delve into more details'}
        </button>
        <button className="ca-btn" onClick={ask}>
          <CaIcon name="chat" />
          Ask about your quote
        </button>
      </div>
      {deep && quoteFile && (
        <button className="ca-ccard ca-ccard--row ca-qfull" onClick={() => open(quoteFile)}>
          <span className="ca-ficon">
            <CaIcon name="quote" />
          </span>
          <span className="ca-ccard__t">
            <b>The full quotation</b>
            <small>Every item, its code, size, quantity and rate</small>
          </span>
          <CaIcon name="chev" />
        </button>
      )}
    </CaSection>
  )
}
function CaTile({ icon, label, sub, file, open, cover }) {
  return (
    <button className="ca-tile" disabled={!file} onClick={() => file && open(file)}>
      {cover && file && file.mime === 'application/pdf' ? (
        <CaPdfCover f={file} />
      ) : (
        <span className="ca-tile__ico">
          <CaIcon name={icon} />
        </span>
      )}
      <b>{label}</b>
      <small>{sub}</small>
    </button>
  )
}

// ---- Payments: what the home costs, what is paid, what is next, and the receipts ----
function CaPay({ v, can, setPay, open }) {
  const m = v.money
  const receipts = v.files.filter((f) => f.kind === 'receipt' || f.kind === 'contract')
  const ask = v.yourTurn.find((a) => a.kind === 'pay')
  const next = m && m.schedule.find((x) => !x.paid)
  return (
    <>
      <h1 className="ca-h1">Payments</h1>
      {m ? (
        <>
          <section className="ca-card ca-money">
            <span className="ca-k">Paid so far</span>
            <b className="ca-big">{caRupees(m.paid)}</b>
            <span className="ca-muted">of {caRupees(m.value)} + GST</span>
            <div className="ca-bar">
              <i style={{ width: `${Math.min(100, m.collectedPct)}%` }} />
            </div>
            <small className="ca-money__pct">{m.collectedPct}% of your home</small>
          </section>
          {next && (
            <section className={`ca-card ca-nextpay ${ask ? 'is-due' : ''}`}>
              <span className="ca-k">{ask ? 'Due now' : 'Next payment'}</span>
              <div className="ca-nextpay__row">
                <span>
                  <b>{next.title}</b>
                  <small>
                    {ask && next.linkSentAt
                      ? `Link sent ${caWhen(next.linkSentAt, v.asOf)}`
                      : next.dueAround
                        ? `Around ${caWhen(next.dueAround, v.asOf)}. We send you a link when it is due.`
                        : 'We send you a link when it is due.'}
                  </small>
                </span>
                <b className="ca-nextpay__amt">{caRupees(next.amountDue)}</b>
              </div>
              {ask && (
                <button className="ca-btn ca-btn--block" disabled={!can('customer_pay')} onClick={() => setPay(ask)}>
                  Pay {caRupees(ask.amount)}
                </button>
              )}
            </section>
          )}
          <CaSection title="The schedule">
            <div className="ca-card">
              <ul className="ca-sched">
                {m.schedule.map((x) => (
                  <li key={x.id} className={x.paid ? 'is-paid' : next && x.id === next.id ? 'is-next' : ''}>
                    <span className="ca-node">{x.paid && <CaIcon name="check" />}</span>
                    <span className="ca-sched__t">
                      <b>{x.title}</b>
                      <small>
                        {x.paid
                          ? `Paid ${caWhen(x.paidAt, v.asOf)}`
                          : x.linkSentAt
                            ? `Due, link sent ${caWhen(x.linkSentAt, v.asOf)}`
                            : x.dueAround
                              ? `Around ${caWhen(x.dueAround, v.asOf)}`
                              : 'Later'}
                      </small>
                    </span>
                    <b className="ca-sched__amt">{caRupees(x.paid ? x.paidAmount || x.amountDue : x.amountDue)}</b>
                  </li>
                ))}
              </ul>
            </div>
          </CaSection>
        </>
      ) : (
        <section className="ca-card ca-money">
          {v.latestQuote ? (
            <>
              <span className="ca-k">Your latest quote, v{v.latestQuote.version}</span>
              <b className="ca-big">{caRupees(v.latestQuote.value)}</b>
              <span className="ca-muted">+ GST · sent {caWhen(v.latestQuote.at, v.asOf)}</span>
            </>
          ) : v.start.estimate ? (
            <>
              <span className="ca-k">Your estimate</span>
              <b className="ca-big">
                {caLakh(v.start.estimate.range[0])} to {caLakh(v.start.estimate.range[1])}
              </b>
            </>
          ) : null}
          <p>Payments start when you book your home. Every payment gets a receipt here.</p>
        </section>
      )}
      {receipts.length > 0 && (
        <CaSection title="Contract and receipts">
          <div className="ca-card">
            <CaDocList files={receipts} open={open} asOf={v.asOf} />
          </div>
        </CaSection>
      )}
    </>
  )
}

// ---- Files: every document the customer holds, each opened here ----
function CaFiles({ v, open }) {
  const albums = caAlbums(v.files)
  return (
    <>
      <p className="ca-lede">Everything we have given you, in one place. Every document opens right here.</p>
      {CA_DOC_GROUPS.map((g) => {
        const fs = v.files.filter((f) => g.kinds.includes(f.kind))
        return fs.length ? (
          <CaSection key={g.label} title={g.label}>
            <div className="ca-card">
              <CaDocList files={fs} open={open} asOf={v.asOf} />
            </div>
          </CaSection>
        ) : null
      })}
      {v.views && v.views.length > 0 && (
        <CaSection title="Your home in 3D">
          <div className="ca-card ca-albumcard">
            <small>
              Design v{v.views[0].version} · {v.views.length} views
            </small>
            <div className="ca-grid">
              {v.views.map((f, i) => (
                <button key={f.sha256} onClick={() => open(v.views, i)} aria-label={f.cap || f.name}>
                  <img src={caFileUrl(f)} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          </div>
        </CaSection>
      )}
      {albums.length > 0 && (
        <CaSection title="Photos from your home">
          {albums
            .slice()
            .reverse()
            .map((a) => (
              <div key={a.key} className="ca-card ca-albumcard">
                <small>
                  {a.name} · {caWhen(a.at, v.asOf)}
                </small>
                <div className="ca-grid">
                  {a.files.map((f, i) => (
                    <button key={f.sha256 + i} onClick={() => open(a.files, i)} aria-label={f.name}>
                      <img src={caFileUrl(f)} alt="" loading="lazy" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
        </CaSection>
      )}
      {!v.files.length && <p className="ca-muted ca-center">Your designs, quotes, receipts and photos will be here as they come.</p>}
    </>
  )
}
function CaDocList({ files, open, asOf }) {
  return (
    <ul className="ca-docs">
      {files
        .slice()
        .reverse()
        .map((f) => (
          <li key={f.sha256 + f.name}>
            <button onClick={() => open(f)}>
              <span className="ca-ficon">
                <CaIcon name={CA_KIND_ICON[f.kind] || 'docs'} />
              </span>
              <span className="ca-docs__t">
                <b>{f.name}</b>
                <small>
                  {caWhen(f.at, asOf)} · {f.mime === 'application/pdf' ? 'PDF' : f.mime.startsWith('image/') ? 'Image' : 'Document'}
                </small>
              </span>
              <CaIcon name="chev" />
            </button>
          </li>
        ))}
    </ul>
  )
}

// ---- The viewer: plans and photos to zoom and swipe, PDFs as pages or slides, receipts and the contract as pages ----
const CA_PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/'
let caPdfLib = null
function caLoadPdf() {
  if (caPdfLib) return caPdfLib
  caPdfLib = new Promise((res, rej) => {
    if (window.pdfjsLib) return res(window.pdfjsLib)
    const s = document.createElement('script')
    s.src = `${CA_PDFJS}pdf.min.js`
    s.onload = () => {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = `${CA_PDFJS}pdf.worker.min.js`
      res(window.pdfjsLib)
    }
    s.onerror = () => {
      caPdfLib = null
      rej(new Error('The document viewer did not load'))
    }
    document.head.appendChild(s)
  })
  return caPdfLib
}
const caPdfDocs = {}
const caPdfDoc = (url) => (caPdfDocs[url] = caPdfDocs[url] || caLoadPdf().then((lib) => lib.getDocument(url).promise))

function CaViewer({ view, onClose, onIndex, asOf }) {
  const f = view.list[view.i]
  const many = view.list.length > 1
  useEffect(() => {
    const k = (e) => {
      if (e.key === 'Escape') onClose()
      if (many && e.key === 'ArrowRight') onIndex((view.i + 1) % view.list.length)
      if (many && e.key === 'ArrowLeft') onIndex((view.i - 1 + view.list.length) % view.list.length)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [view.i])
  const kind = f.mime === 'application/pdf' ? 'pdf' : f.mime.startsWith('image/') ? 'image' : 'page'
  return (
    <div className={`ca-viewer ca-viewer--${kind}`} role="dialog" aria-label={f.name}>
      <header className="ca-viewer__top">
        <button className="ca-iconbtn" onClick={onClose} aria-label="Close">
          <CaIcon name="close" />
        </button>
        <span className="ca-viewer__t">
          <b>{(f.about && f.about.caption) || f.cap || f.name}</b>
          <small>
            {[many ? `${view.i + 1} of ${view.list.length}` : '', f.at ? caWhen(f.at, asOf) : '', f.by ? `by ${f.by}` : ''].filter(Boolean).join(' · ')}
          </small>
        </span>
        <a className="ca-iconbtn" href={caFileUrl(f, true)} aria-label="Save a copy">
          <CaIcon name="download" />
        </a>
      </header>
      <div className="ca-viewer__body">
        {kind === 'image' ? (
          <CaZoom key={f.sha256 + view.i} f={f} onSwipe={many ? (d) => onIndex((view.i + d + view.list.length) % view.list.length) : null} />
        ) : kind === 'pdf' ? (
          <CaPdf key={f.sha256} f={f} />
        ) : (
          <CaHtmlDoc key={f.sha256} f={f} />
        )}
        {many && (
          <>
            <button className="ca-viewer__nav ca-viewer__nav--prev" onClick={() => onIndex((view.i - 1 + view.list.length) % view.list.length)} aria-label="Previous">
              <CaIcon name="back" />
            </button>
            <button className="ca-viewer__nav ca-viewer__nav--next" onClick={() => onIndex((view.i + 1) % view.list.length)} aria-label="Next">
              <CaIcon name="chev" />
            </button>
          </>
        )}
      </div>
      {kind === 'image' && <p className="ca-viewer__hint">Double-tap to zoom{many ? ', swipe for the next' : ''}</p>}
    </div>
  )
}
// a receipt or the contract, as a page: read here and shown in a sandboxed frame. No scripts, forms or pop-ups run in it;
// it keeps this origin only so the frame paints inside the phone's clipped viewer (scripts plus same origin is the risky pair).
function CaHtmlDoc({ f }) {
  const [html, setHtml] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let dead = false
    fetch(caFileUrl(f))
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status))))
      .then((t) => !dead && setHtml(t))
      .catch(() => !dead && setFailed(true))
    return () => {
      dead = true
    }
  }, [f.sha256])
  if (failed) return <iframe className="ca-page" src={caFileUrl(f)} title={f.name} sandbox="allow-same-origin" />
  if (html == null)
    return (
      <div className="ca-pdf ca-pdf--pages">
        <div className="ca-skel ca-skel--page" />
      </div>
    )
  return <iframe className="ca-page" srcDoc={html} title={f.name} sandbox="allow-same-origin" />
}
// an image to zoom (double-tap or double-click) and pan; swiped left or right when it is not zoomed
function CaZoom({ f, onSwipe }) {
  const [z, setZ] = useState(1)
  const [p, setP] = useState({ x: 0, y: 0 })
  const drag = useRef(null)
  const toggle = () => {
    setZ(z > 1 ? 1 : 2.4)
    setP({ x: 0, y: 0 })
  }
  return (
    <div
      className={`ca-zoom ${z > 1 ? 'is-zoomed' : ''}`}
      onDoubleClick={toggle}
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, y: e.clientY, px: p.x, py: p.y, moved: false }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d) return
        const dx = e.clientX - d.x,
          dy = e.clientY - d.y
        if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true
        if (z > 1) setP({ x: d.px + dx, y: d.py + dy })
      }}
      onPointerUp={(e) => {
        const d = drag.current
        drag.current = null
        if (!d || z > 1 || !onSwipe) return
        const dx = e.clientX - d.x
        if (Math.abs(dx) > 50) onSwipe(dx < 0 ? 1 : -1)
      }}>
      <img src={caFileUrl(f)} alt={f.name} draggable={false} style={{ transform: `translate(${p.x}px, ${p.y}px) scale(${z})` }} />
    </div>
  )
}
// a PDF, page by page: slides side by side to swipe, a portrait document as pages to scroll
function CaPdf({ f }) {
  const box = useRef(null)
  const docRef = useRef(null)
  const [st, setSt] = useState({ n: 0, wide: false, err: null, at: 1, ratio: 0.75 })
  // first the document and its shape, then (once the pages are on screen) each page drawn to its width
  useEffect(() => {
    let dead = false
    caPdfDoc(caFileUrl(f))
      .then(async (doc) => {
        const vp = (await doc.getPage(1)).getViewport({ scale: 1 })
        if (dead) return
        docRef.current = doc
        setSt((x) => ({ ...x, n: doc.numPages, wide: vp.width > vp.height, ratio: vp.width / vp.height }))
      })
      .catch((e) => !dead && setSt((x) => ({ ...x, err: e.message || String(e) })))
    return () => {
      dead = true
    }
  }, [f.sha256])
  useEffect(() => {
    const doc = docRef.current
    if (!doc || !st.n) return
    let dead = false
    ;(async () => {
      const w = ((box.current && box.current.clientWidth) || 360) - 24
      const dpr = Math.min(2.5, window.devicePixelRatio || 1)
      for (let i = 1; i <= st.n && !dead; i++) {
        const page = await doc.getPage(i)
        const pv = page.getViewport({ scale: 1 })
        const vp = page.getViewport({ scale: (w / pv.width) * dpr })
        const c = box.current && box.current.querySelector(`canvas[data-p="${i}"]`)
        if (!c || dead) continue
        c.width = vp.width
        c.height = vp.height
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise
        c.classList.add('is-drawn')
      }
    })().catch((e) => !dead && setSt((x) => ({ ...x, err: e.message || String(e) })))
    return () => {
      dead = true
    }
  }, [st.n])
  if (st.err)
    return (
      <div className="ca-pdf ca-pdf--fallback">
        <iframe className="ca-page" src={caFileUrl(f)} title={f.name} />
      </div>
    )
  return (
    <div
      ref={box}
      className={`ca-pdf ${st.wide ? 'ca-pdf--slides' : 'ca-pdf--pages'}`}
      onScroll={(e) => {
        if (!st.wide) return
        const el = e.currentTarget
        const at = Math.round(el.scrollLeft / el.clientWidth) + 1
        if (at !== st.at) setSt((x) => ({ ...x, at }))
      }}>
      {!st.n && (
        <div className="ca-pdf__page">
          <div className="ca-skel ca-skel--page" />
        </div>
      )}
      {Array.from({ length: st.n }, (_, i) => (
        <div key={i} className="ca-pdf__page">
          <canvas data-p={i + 1} style={{ aspectRatio: String(st.ratio) }} />
        </div>
      ))}
      {st.wide && st.n > 1 && (
        <span className="ca-pdf__count">
          {st.at} / {st.n}
        </span>
      )}
    </div>
  )
}
// the first page of a presentation, as its cover
function CaPdfCover({ f }) {
  const c = useRef(null)
  const [ok, setOk] = useState(false)
  useEffect(() => {
    let dead = false
    caPdfDoc(caFileUrl(f))
      .then((doc) => doc.getPage(1))
      .then((page) => {
        if (dead || !c.current) return
        const vp0 = page.getViewport({ scale: 1 })
        const vp = page.getViewport({ scale: (220 / vp0.width) * Math.min(2, window.devicePixelRatio || 1) })
        c.current.width = vp.width
        c.current.height = vp.height
        return page.render({ canvasContext: c.current.getContext('2d'), viewport: vp }).promise.then(() => !dead && setOk(true))
      })
      .catch(() => null)
    return () => {
      dead = true
    }
  }, [f.sha256])
  return (
    <span className={`ca-cover ${ok ? 'is-drawn' : ''}`}>
      <canvas ref={c} />
      {!ok && <CaIcon name="present" />}
    </span>
  )
}

// Paying a milestone. In the sandbox the gateway is in test mode, as a real gateway's test mode is: nothing is
// charged, and the payment, the receipt and what follows are written to the record as they would be.
function CaPaySheet({ ask, state, name, onClose, onDone }) {
  const [method, setMethod] = useState('UPI')
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const pay = () => {
    setBusy(true)
    const r = appendEvent(state.id, 'customer_pay', { milestoneId: ask.milestoneId, amount: String(ask.amount), method }, { persona: 'customer', role: 'customer', name })
    if (!r.ok) {
      setErr(r.reason)
      setBusy(false)
      return
    }
    onDone(r)
  }
  return (
    <div className="ca-scrim" onMouseDown={onClose}>
      <div className="ca-sheet ca-pay" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Pay">
        <span className="ca-grab" />
        <span className="ca-test">Test mode · no money moves</span>
        <h2>{caYou(ask.what)}</h2>
        <b className="ca-big">{caRupees(ask.amount)}</b>
        {ask.unlocks && <p className="ca-muted">Then we can go ahead with {caLower(ask.unlocks)}.</p>}
        <div className="ca-methods" role="radiogroup" aria-label="How to pay">
          {['UPI', 'Card', 'Net banking'].map((m) => (
            <button key={m} role="radio" aria-checked={method === m} className={method === m ? 'on' : ''} onClick={() => setMethod(m)}>
              {m}
            </button>
          ))}
        </div>
        {err && <div className="ca-err">{err}</div>}
        <div className="ca-sheet__row">
          <button type="button" className="ca-btn ca-btn--quiet" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="ca-btn" disabled={busy} onClick={pay}>
            Pay {caRupees(ask.amount)}
          </button>
        </div>
      </div>
    </div>
  )
}

// a staff action, in the customer's words where its own are the team's
const CA_FORM_WORDS = {
  set_date_driver: {
    title: 'Your move-in date',
    intro: 'We plan every step of your home back from this date. It is yours to change until you book; from then it is agreed, and your team moves it only when you ask.',
    fields: { kind: 'What is the date for', by: 'Date', note: 'Anything we should know' },
    submit: 'Save',
  },
}
function CaForm({ actionId, prefill, state, name, onClose, onDone, min, hint }) {
  const a = EDIT_BY_ID[actionId]
  const words = CA_FORM_WORDS[actionId] || {}
  const fields = a.fields(state, 'customer')
  const [vals, setVals] = useState(() =>
    Object.fromEntries(
      fields.map((f) => [
        f.name,
        prefill && prefill[f.name] != null ? prefill[f.name] : f.default != null ? f.default : f.type === 'select' && f.options.length ? f.options[0].value : '',
      ])
    )
  )
  const [err, setErr] = useState(null)
  const submit = (e) => {
    e.preventDefault()
    for (const f of fields)
      if (f.required && !vals[f.name]) {
        setErr(`${f.label} is needed.`)
        return
      }
    // a date no earlier than the plan allows (the model refuses it too)
    const day = fields.find((f) => f.type === 'date')
    if (min && day && vals[day.name] && vals[day.name] < min && vals.kind !== 'none') {
      setErr(`Pick ${caWhen(`${min}T09:00:00`, state.today)} or later.`)
      return
    }
    const r = appendEvent(state.id, actionId, vals, { persona: 'customer', role: 'customer', name })
    if (!r.ok) {
      setErr(r.reason)
      return
    }
    onDone(r)
  }
  return (
    <div className="ca-scrim" onMouseDown={onClose}>
      <form className="ca-sheet" onMouseDown={(e) => e.stopPropagation()} onSubmit={submit} noValidate>
        <span className="ca-grab" />
        <h2>{words.title || a.label}</h2>
        <p className="ca-muted">{words.intro || a.describe}</p>
        {fields.map((f) => (
          <label key={f.name} className="ca-fld">
            <span>{(words.fields && words.fields[f.name]) || f.label}</span>
            {f.type === 'textarea' ? (
              <textarea rows={4} value={vals[f.name]} onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })} />
            ) : f.type === 'select' ? (
              <select value={vals[f.name]} onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })}>
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={f.type === 'datetime' ? 'datetime-local' : f.type === 'date' ? 'date' : 'text'}
                value={vals[f.name]}
                min={f.type === 'date' && min ? min : undefined}
                onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })}
              />
            )}
          </label>
        ))}
        {hint && <small className="ca-fld__hint">{hint}</small>}
        {err && <div className="ca-err">{err}</div>}
        <div className="ca-sheet__row">
          <button type="button" className="ca-btn ca-btn--quiet" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ca-btn">
            {words.submit || 'Send'}
          </button>
        </div>
      </form>
    </div>
  )
}

const CA_ICONS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  journey: 'M5 21V4m0 0h11l-2 4 2 4H5',
  chat: 'M20.5 11.5a8 8 0 0 1-11.8 7L4 19.6l1.2-4.4A8 8 0 1 1 20.5 11.5zM8.5 11.5h.01M12.5 11.5h.01M16.5 11.5h.01',
  design: 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4',
  pay: 'M7 5h10M7 9h10M10 5c3 0 5 1.6 5 4s-2 4-5 4H8l7 7',
  docs: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  call: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z',
  back: 'M15 5l-7 7 7 7',
  chev: 'M9 6l6 6-6 6',
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  close: 'M6 6l12 12M18 6 6 18',
  send: 'M5 12h13M12 5l7 7-7 7',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  photo: 'M4 7h3l2-2.5h6L17 7h3v12H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  download: 'M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14',
  present: 'M3 4.5h18v11H3zM12 15.5V20M8 20h8',
  quote: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3',
  plan: 'M3.5 3.5h17v17h-17zM3.5 12h8M11.5 3.5V20.5M11.5 15h9',
  bulb: 'M9.5 17.5h5M10.5 20.5h3M12 3.5a5.5 5.5 0 0 0-3.2 10c.5.4.7.9.7 1.5v.5h5V15c0-.6.2-1.1.7-1.5A5.5 5.5 0 0 0 12 3.5z',
  spark: 'M12 3.5l1.9 5.1L19 10.5l-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9zM18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z',
  people:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm-6 9c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5c1.8.8 3 2.6 3 5.5',
  calendar: 'M4 6h16v15H4zM4 10.5h16M8.5 3v4.5M15.5 3v4.5',
  arrow: 'M5 12h14m-5-5 5 5-5 5',
  expand: 'M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5',
  key: 'M14.5 9.5a4 4 0 1 0-3.9 4.9L9 16H7v2H5v2H3v-3l6.6-6.6A4 4 0 0 0 14.5 9.5zM15.5 7.5h.01',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2',
  cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5',
  kitchen: 'M4 10h16v10H4zM4 14.5h16M8 10V6.5M12 10V5M16 10V6.5',
  sofa: 'M5 11V8.5A2.5 2.5 0 0 1 7.5 6h9A2.5 2.5 0 0 1 19 8.5V11M3 11.5a1.5 1.5 0 0 1 3 0V14h12v-2.5a1.5 1.5 0 0 1 3 0V18H3zM5 18v2M19 18v2',
  door: 'M6 21V3.5h12V21M3 21h18M14.5 12.5h.01',
  bed: 'M3 19v-7h18v7M3 12V6.5h7.5a2 2 0 0 1 2 2V12M3 19v1.5M21 19v1.5M3 15.5h18',
  hanger: 'M12 8a2 2 0 1 1 2-2M12 8v1.5L21 16H3l9-6.5',
  bath: 'M4 12h16v2.5a4.5 4.5 0 0 1-4.5 4.5h-7A4.5 4.5 0 0 1 4 14.5zM7 12V6.5a2 2 0 0 1 4 0M7 19l-1 2M17 19l1 2',
}
function CaIcon({ name }) {
  return (
    <svg className="ca-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={CA_ICONS[name] || CA_ICONS.docs} />
    </svg>
  )
}

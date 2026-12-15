// The customer's assistant. It answers from the customer's own record (the customer projection in customer.js, and
// nothing else) in plain words, at once. Anything that record cannot answer, and anything that needs a person (a
// change, a problem, a call, a reason we have not written down), it passes to the person who answers the customer,
// by name. Headless and deterministic: the customer app writes what it says to the ledger as a message from
// `assistant`, so the team reads the same thread the customer does, and a question passed on stays unanswered in
// Roster until a person replies.
import { MONTHS } from '../lib/format.js'

export const ASSISTANT_NAME = { homelane: 'HomeLane Assistant', designcafe: 'DesignCafe Assistant' }

const AS_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const asDateOf = (d) => (d ? (d instanceof Date ? d : new Date(d)) : null)
// "Sun 8 Nov", with the year when it is not this year's
const asSay = (d, asOf) => {
  const x = asDateOf(d)
  if (!x || Number.isNaN(x.getTime())) return ''
  const y = asDateOf(asOf) || new Date()
  return `${AS_WEEKDAYS[x.getDay()]} ${x.getDate()} ${MONTHS[x.getMonth()]}${x.getFullYear() !== y.getFullYear() ? ` ${x.getFullYear()}` : ''}`
}
const asRupees = (n) => (n == null ? '' : `₹${Math.round(n).toLocaleString('en-IN')}`)
const asLakh = (n) => `₹${(n / 1e5).toFixed(1).replace(/\.0$/, '')}L`
const asDays = (n) => (n === 1 ? 'a day' : `${n} days`)
const AS_NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six']
const asCount = (n, one, many) => `${AS_NUM[n] || n} ${n === 1 ? one : many}`
const asLow = (t) => (t ? t.charAt(0).toLowerCase() + t.slice(1) : '')
const asCap = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : '')
// a step's label inside a sentence: "made and packed", but "Experience Centre visit"
const asLowStep = (t) => (/^\S+ [A-Z]/.test(t || '') ? t : asLow(t))
const asYou = (t) =>
  String(t || '')
    .replace(/\btheir\b/g, 'your')
    .replace(/\bthey\b/g, 'you')
    .replace(/\bthem\b/g, 'you')
const asListOf = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
// same units together: "2 × Wall cabinet", in the order they first appear
const asGrouped = (units) => {
  const m = new Map()
  for (const u of units) m.set(u.label, (m.get(u.label) || 0) + (u.qty || 1))
  return [...m].map(([label, qty]) => (qty > 1 ? `${qty} × ${label}` : label))
}
const asToneWords = (st) =>
  st.tone === 'slight' || st.tone === 'behind' ? `${asDays(st.late)} later than planned` : st.tone === 'on' ? 'on schedule' : ''

// One step, in a sentence: done on the day, or the day it is expected and how that sits against the plan.
function asStepLine(v, st) {
  if (st.done) return `${st.label}: done on ${asSay(st.at, v.asOf)}${st.late > 0 ? `, ${asDays(st.late)} later than planned` : ''}.`
  if (st.at) return `${st.label}: ${asSay(st.at, v.asOf)}, ${asToneWords(st)}.`
  return `${st.label}: ${v.booked ? 'dated when your project plan is published' : 'dated once you book'}.`
}
const AS_STEP_WORDS = [
  [/\b(deliver|delivery|deliveries|dispatch|dispatched|arrive|arrives|arrival|ship|shipped|shipping|truck|reach)/, ['dispatch', 'deliver_at_site']],
  [/\b(install|installation|installed|fitting|fitted|carpenter|carpenters|assembly|assemble)\b/, ['installation']],
  [/\b(factory|production|manufactur\w*|made|making|produce|produced|build|building)\b/, ['production_start', 'produced']],
  [/\b(measure|measured|measurement|measuring)\b/, ['site_measurement']],
  [/\b(masking|marking|marked)\b/, ['site_masking']],
  [/\b(quality|qc|inspection|inspect)\b/, ['installation_quality_check']],
  [/\b(sign off|sign-off|signoff|signed off|approve the design|final design)\b/, ['design_sign_off']],
  [/\b(visit|experience centre|experience center|showroom)\b/, ['ec_visit']],
]

// The person who takes a question the record cannot answer: the person who answers the customer, and, for a site
// or design question, the project manager or designer alongside.
function asPassOn(v, lead, topic) {
  const a = v.answers
  const pm = v.team.find((t) => t.roleId === 'project_manager')
  const des = v.team.find((t) => t.roleId === 'designer_1')
  const alongside = !a ? null : topic === 'site' && pm && a.roleId !== 'project_manager' ? pm : topic === 'design' && des && a.roleId !== 'designer_1' ? des : null
  const who = a ? `${a.name}, your ${a.role.toLowerCase()}` : 'your HomeLane team'
  return {
    text: `${lead} I've passed this to ${who}${alongside ? `, who will bring in ${alongside.name}, your ${alongside.role.toLowerCase()}` : ''}. ${a ? 'They' : 'A person'} will reply right here.`,
    handoff: { role: a ? a.roleId : 'community_manager', name: a ? a.name : null, with: alongside ? alongside.roleId : null },
  }
}
const asFileCard = (f) => (f ? { kind: 'file', sha256: f.sha256, name: f.name, mime: f.mime, fileKind: f.kind } : null)
// The design to talk about: the booked one, else the newest; with the newest plan and presentation we hold for it
function asDesignNow(v) {
  const d = v.designs.find((x) => x.booked) || v.designs[0] || null
  if (!d) return null
  const byTime = (k) => v.designs.map((x) => x[k]).filter(Boolean)
  return { ...d, planShown: d.plan || byTime('plan')[0] || null, presentationShown: d.presentation || byTime('presentation')[0] || null }
}

// "What does my quote include, and where could we save?", from the quote room by room: where most of it goes, and,
// when the customer has a leaner option, how much less it is and in which rooms. Every amount is the quote's own.
const AS_QUOTE_MORE = /\b(include|includes|included|cover|covers|get for|break ?down|made up|save|saving|savings|cheaper|cheapest|less|lower|reduce|cut|afford|compare|comparison|difference|alternatives?|options?)\b/
const asThe = (n) => (/^(\d|a |the )/i.test(n) ? asLow(n) : `the ${asLow(n)}`)
function asQuoteExplain(v) {
  const Q = v.quote
  const opts = (v.options || []).filter((o) => o.quote && o.quote.payable)
  const mine = opts.find((o) => o.quote.version === Q.version)
  const top = [...Q.rooms].sort((a, b) => b.price - a.price).slice(0, 3)
  const lines = [
    `${mine ? mine.option : 'Your design'} comes to ${asRupees(Q.payable)} all in. Most of it is ${asListOf(top.map((r) => `${asThe(r.name)} at ${asRupees(r.price)}`))}; every room is on your Design tab, line by line, with what each thing is made of.`,
  ]
  const lean = opts.filter((o) => o !== mine && o.quote.payable < Q.payable).sort((a, b) => a.quote.payable - b.quote.payable)[0]
  if (lean) {
    // where the difference is: each room by how much less it is in the leaner option (a room it doesn't have, all of it)
    const less = Q.rooms
      .map((r) => ({ r, by: r.price - ((lean.quote.rooms.find((x) => x.key === r.key) || {}).price || 0) }))
      .filter((x) => x.by > 0)
      .sort((a, b) => b.by - a.by)
      .slice(0, 2)
    lines.push(
      `${lean.option} comes to ${asRupees(lean.quote.payable)} all in, ${asRupees(Q.payable - lean.quote.payable)} less${less.length ? `, most of it in ${asListOf(less.map((x) => asThe(x.r.name)))}` : ''}.`
    )
  }
  const more = opts.filter((o) => o !== mine && o.quote.payable > Q.payable).sort((a, b) => a.quote.payable - b.quote.payable)[0]
  if (more) lines.push(`${more.option} comes to ${asRupees(more.quote.payable)} all in.`)
  lines.push('To take out or change anything, ask your designer: the quote follows the design.')
  return { text: lines.join(' '), cards: [{ kind: 'go', to: 'design', label: 'Your quote, room by room' }] }
}

const AS_INTENTS = [
  {
    id: 'person',
    test: (q) =>
      /\b(talk|speak|call|chat|connect|ring)\b.{0,30}\b(person|human|someone|somebody|team|manager|designer|executive|agent)\b|\bcall me\b|\bcall back\b|\bcallback\b|\bhuman\b|\breal person\b/.test(
        q
      ),
    answer: (v) => {
      const p = asPassOn(v, 'Of course.', v.schedule.tone !== 'unplanned' && v.booked ? 'site' : 'design')
      return { ...p, text: `${p.text} If a call suits you better, pick a time and they'll ring you then.`, cards: [{ kind: 'slot' }] }
    },
  },
  {
    id: 'warranty',
    test: (q) => /\bwarrant/.test(q),
    answer: (v) =>
      v.warrantyYears
        ? { text: `Your warranty runs ${v.warrantyYears} years from your handover on ${asSay(v.schedule.at, v.asOf)}.`, cards: [{ kind: 'go', to: 'files', label: 'Your documents' }] }
        : asPassOn(v, "Your warranty terms aren't in your home's record yet."),
  },
  {
    // a different move-in date: the customer's to set until they book; agreed from then, so the team moves it
    id: 'movein',
    test: (q) =>
      /\b(move[- ]?in|moving in|shift(ing)? in|griha pravesh)\b/.test(q) &&
      /\b(change|move|shift|postpone|prepone|earlier|later|push|bring forward|different|new date|reschedule)\b/.test(
        q.replace(/\bmove[- ]?in\b|\bmoving in\b/g, '')
      ),
    answer: (v) => {
      const r = v.moveInRule || {}
      const t = v.target
      const from = r.earliest ? asSay(r.earliest, v.asOf) : null
      if (r.canSet)
        return {
          text: `Your move-in date is yours to set until you book${from ? `: any day from ${from}, the earliest we could have your home ready` : ''}. Every step is planned back from it, and it is agreed when you book.`,
          cards: [{ kind: 'movein' }],
        }
      if (r.request)
        return {
          text: `You have asked to move it to ${asSay(r.request.to, v.asOf)}. ${(r.request.handoff && r.request.handoff.name) || 'Your team'} has it and will reply right here.`,
          cards: [{ kind: 'movein' }],
        }
      const lead = `Your move-in date${t ? ` of ${asSay(t.at, v.asOf)}` : ''} was agreed when you booked${r.committed ? ', and your programme is committed to it' : ''}, so your team moves it, not the app.${
        from ? ` It can't come earlier than ${from}${r.earliestFrom === 'plan' ? ', three days after the handover your plan allows' : ', the earliest we could have your home ready'}; a later date is for your team to check against your plan.` : ''
      }`
      return { ...asPassOn(v, lead, 'site'), cards: [{ kind: 'movein' }] }
    },
  },
  {
    id: 'change',
    test: (q) =>
      /\b(change|changes|modify|alter|add|remove|swap|replace|switch|upgrade|downgrade|reschedule|postpone|prepone|cancel|different)\b/.test(q) &&
      /\b(can|could|want|wanted|would like|i'd like|id like|wish|please|possible|need to|how (do|can) i|let me|i'll|planning to)\b/.test(q),
    answer: (v) => {
      const making = v.steps.some((s) => s.id === 'production_start' && s.done)
      const lead = making
        ? "Your home is already being made, so a person needs to check what can still change."
        : 'Changes go through your designer, so nothing changes by mistake and you see what it does to your price and dates first.'
      return asPassOn(v, lead, 'design')
    },
  },
  {
    id: 'problem',
    test: (q) =>
      /\b(damage|damaged|broken|break|cracked|crack|leak|leaking|scratch|scratched|dent|stain|problem|issue|complain|complaint|unhappy|not happy|disappointed|wrong|defect|faulty|poor|worst|frustrated|angry|upset|snag|snags|missing|fix|fixing|repair|repairs)\b/.test(
        q
      ),
    answer: (v) => asPassOn(v, "I'm sorry about this, and I want the right person on it straight away.", v.booked ? 'site' : 'design'),
  },
  {
    id: 'payment',
    test: (q) => /\b(pay|paid|paying|payment|payments|due|dues|balance|instal+ments?|emi|money|amount|receipt|receipts|invoice|refund|outstanding)\b/.test(q),
    answer: (v, q) => {
      if (/\brefund/.test(q)) return asPassOn(v, 'Refunds need a person to look at your account.')
      const m = v.money
      if (!m) {
        const lq = v.latestQuote
        return {
          text: `Payments start when you book${lq ? `. Your latest quote is ${asRupees(lq.value)} + GST (quote v${lq.version})` : ''}. Your designer walks you through the payment schedule before you book, and every payment gets a receipt here.`,
          cards: lq ? [{ kind: 'go', to: 'design', label: 'Your design and quote' }] : [],
        }
      }
      const next = m.schedule.find((x) => !x.paid)
      const ask = v.yourTurn.find((a) => a.kind === 'pay')
      const parts = [`You've paid ${asRupees(m.paid)} of ${asRupees(m.value)} + GST, ${m.collectedPct}% of your home.`]
      if (!next) parts.push('Everything is paid. Thank you.')
      else if (next.linkSentAt) parts.push(`Next is ${asLow(next.title)}: ${asRupees(next.amountDue)}. Your payment link was sent on ${asSay(next.linkSentAt, v.asOf)}, and you can pay right here.`)
      else
        parts.push(
          `Next is ${asLow(next.title)}: ${asRupees(next.amountDue)}${next.dueAround ? `, due around ${asSay(next.dueAround, v.asOf)}` : ''}. We send you a link when it's due.`
        )
      const receipts = v.files.filter((f) => f.kind === 'receipt')
      const cards = []
      if (ask) cards.push({ kind: 'pay', milestoneId: ask.milestoneId })
      if (receipts.length) cards.push({ kind: 'go', to: 'pay', label: `${receipts.length} receipt${receipts.length > 1 ? 's' : ''}` })
      return { text: parts.join(' '), cards }
    },
  },
  {
    id: 'book',
    test: (q) => /\b(book|booking|go ahead|confirm my order|finalise|finalize)\b/.test(q),
    answer: (v) => {
      if (v.booked) {
        const b = v.steps.find((s) => s.id === 'order_booked')
        return { text: `You booked your home on ${asSay(b && b.at, v.asOf)}. ${v.schedule.at ? `Your handover is on ${asSay(v.schedule.at, v.asOf)}.` : 'Your project plan, with your handover date, is being prepared.'}`, cards: [{ kind: 'go', to: 'journey', label: 'Your journey' }] }
      }
      return asPassOn(v, 'Lovely. When you are happy with a design, your designer books it with you and starts your plan from the day you want to move in.', 'design')
    },
  },
  {
    id: 'handover',
    test: (q) =>
      /\b(handover|hand over|hand-over|move in|move-in|movein|moving in|keys|possession|completion|how long|by when|end date|final date|my dates|the dates|be ready|be done|be finished|be complete|when will (it|my home|the home|my house|everything|all) be)\b/.test(q),
    answer: (v) => asHandoverAnswer(v),
  },
  {
    id: 'step',
    test: (q) => AS_STEP_WORDS.some(([re]) => re.test(q)),
    answer: (v, q) => {
      const ids = [...new Set(AS_STEP_WORDS.filter(([re]) => re.test(q)).flatMap(([, x]) => x))]
      const steps = ids.map((id) => v.steps.find((s) => s.id === id)).filter(Boolean)
      if (!steps.length) return null
      const text = steps.map((st) => asStepLine(v, st)).join(' ')
      const lateOne = steps.find((st) => !st.done && st.late > 0)
      if (/\bwhy\b/.test(q) && lateOne) return asPassOn(v, `${text} The reason isn't written in your record yet.`, 'site')
      return { text, cards: [{ kind: 'step', id: steps[steps.length - 1].id }] }
    },
  },
  {
    id: 'quote',
    test: (q) => /\b(quote|quotes|quotation|price|prices|cost|costs|total|how much|budget|gst|estimate|value|cheaper|cheapest|expensive|afford)\b/.test(q),
    answer: (v, said) => {
      if (!v.booked && v.quote && v.quote.rooms && v.quote.payable && AS_QUOTE_MORE.test(said)) return asQuoteExplain(v)
      const d = asDesignNow(v)
      const lq = v.latestQuote
      if (!d && !lq) {
        const e = v.start.estimate
        return {
          text: e
            ? `Your estimate from our website for a ${e.config}${e.sqft ? ` of ${e.sqft} sq ft` : ''} is ${asLakh(e.range[0])} to ${asLakh(e.range[1])}. Your designer gives you a quote, line by line, after your Experience Centre visit.`
            : 'Your designer gives you a quote, line by line, after your Experience Centre visit.',
          cards: [],
        }
      }
      const q = d && d.quote ? d.quote : lq
      const lines = [
        v.booked
          ? `Your home is booked at ${asRupees(v.money ? v.money.value : q.value)} + GST, from quote v${q.version}.`
          : `Your latest quote is v${q.version}: ${asRupees(q.value)} + GST, sent ${asSay(q.at, v.asOf)}.`,
      ]
      if (v.booked && lq && lq.version !== q.version && lq.value !== q.value)
        lines.push(`Your designer has since made quote v${lq.version} at ${asRupees(lq.value)}; it changes nothing until you agree to it.`)
      const qf = (d && d.quoteFile) || v.files.filter((f) => f.kind === 'quote').slice(-1)[0] || null
      return { text: lines.join(' '), cards: [asFileCard(qf), { kind: 'go', to: 'design', label: 'Your design' }].filter(Boolean) }
    },
  },
  {
    id: 'photos',
    test: (q) => /\b(photo|photos|picture|pictures|pics|image|images|video|see (my|the) (site|home|house))\b/.test(q),
    answer: (v) => {
      const ph = v.files.filter((f) => f.kind === 'photo')
      if (!ph.length) return { text: 'No photos from your home yet. Your project manager adds them at each site visit, and they show up here and on your journey.', cards: [] }
      const last = ph[ph.length - 1]
      const album = (last.name.match(/^(.*?) photo \d+ of \d+$/) || [null, last.name])[1]
      return { text: `The latest photos from your home are from ${asSay(last.at, v.asOf)}. Every photo is on your journey, under the step it belongs to.`, cards: [{ kind: 'photos', album }] }
    },
  },
  {
    id: 'docs',
    test: (q) => /\b(document|documents|docs|file|files|contract|agreement|download|pdf|copy|copies|paperwork)\b/.test(q),
    answer: (v, q) => {
      const n = v.files.filter((f) => f.kind !== 'photo').length
      const contract = v.files.find((f) => f.kind === 'contract')
      if (/\b(contract|agreement)\b/.test(q))
        return contract
          ? { text: `Here is your works contract, signed on ${asSay(contract.at, v.asOf)}.`, cards: [asFileCard(contract)] }
          : { text: 'Your works contract comes when you sign off your final design. It will be here the moment it is signed.', cards: [] }
      return n
        ? { text: `Everything we've given you is in one place: ${n} documents, from your floor plan and designs to your quotes and receipts. Open any of them right here.`, cards: [{ kind: 'go', to: 'files', label: 'Your documents' }] }
        : { text: 'Your designs, quotes and receipts will be here as they come.', cards: [] }
    },
  },
  {
    id: 'team',
    test: (q) => /\b(who|team|designer|manager|pm|project manager|community manager|contact|number|phone|email|whatsapp)\b/.test(q),
    answer: (v, q) => {
      if (!v.team.length) return asPassOn(v, 'Your designer looks after you until you book, and your project team is named when you book.')
      const lines = [`Your team: ${v.team.map((t) => `${t.name}, ${t.role.toLowerCase()}`).join('; ')}.`]
      lines.push(
        /\b(number|phone|email|whatsapp|contact)\b/.test(q)
          ? 'The quickest way to reach them is right here. Ask for a call and they will ring you at a time you pick.'
          : `${v.answers ? v.answers.name : 'Your team'} answers your messages here; I answer the rest straight away.`
      )
      return { text: lines.join(' '), cards: [{ kind: 'team' }] }
    },
  },
  {
    id: 'yours',
    test: (q) => /\b(from me|my side|my end|do i need|should i|i need to|what do i|anything (from|pending|needed)|pending|to do|todo|my turn)\b/.test(q),
    answer: (v) => {
      const y = v.yourTurn
      if (!y.length) return { text: 'Nothing is needed from you right now. I will tell you here the moment something is.', cards: [] }
      const items = y.map((a) => `${asLow(asYou(a.what))}${a.due ? ` by ${asSay(a.due, v.asOf)}` : ''}`)
      const unlocks = [...new Set(y.map((a) => a.unlocks).filter(Boolean))]
      return {
        text: `${asCap(asCount(y.length, 'thing', 'things'))} from your side: ${items.join('; ')}.${unlocks.length ? ` ${y.length === 1 ? 'It lets' : 'They let'} us go ahead with ${asLow(asListOf(unlocks))}.` : ''}`,
        cards: y[0].kind === 'pay' ? [{ kind: 'pay', milestoneId: y[0].milestoneId }] : [{ kind: 'go', to: 'home', label: 'See it on your home' }],
      }
    },
  },
  {
    id: 'next',
    test: (q) => /\b(next|coming up|upcoming|after this|then what|what happens)\b/.test(q),
    answer: (v) => asStatusAnswer(v, true),
  },
  {
    id: 'status',
    test: (q) =>
      /\b(delay|delays|delayed|late|later|on time|on track|on schedule|schedule|behind|slow|status|progress|update|updates|going|how is|how's|where are we|happening|stage|now|today|when)\b/.test(q),
    answer: (v, q) => {
      const r = asStatusAnswer(v, false)
      const s = v.schedule
      if (/\bwhy\b/.test(q) && (s.days > 0 || s.stepsBehind)) {
        if (s.moved && v.handover.reason) return { ...r, text: `${r.text} The reason we were given: ${asLow(v.handover.reason)}` }
        return { ...r, ...asPassOn(v, `${r.text} The reason isn't written in your record yet.`, 'site') }
      }
      return r
    },
  },
  {
    id: 'design',
    test: (q) =>
      /\b(design|designs|plan|plans|layout|drawing|drawings|presentation|3d|render|renders|look|looks|room|rooms|kitchen|wardrobe|wardrobes|bedroom|bedrooms|living|dining|study|foyer|dressing|bathroom|bathrooms|toilet|toilets|vanity|utility|finish|finishes|colour|color|colours|colors|material|materials|units)\b/.test(q),
    answer: (v, q) => {
      const d = asDesignNow(v)
      if (!d) {
        const visit = v.steps.find((s) => s.id === 'ec_visit')
        const feel = v.brief && v.brief.feel ? ` What we have heard so far: ${asYou(v.brief.feel)}.` : ''
        return {
          text: `Your first design comes after your Experience Centre visit${visit && !visit.done && visit.at ? ` on ${asSay(visit.at, v.asOf)}` : ''}.${feel}`,
          cards: [],
        }
      }
      // the quote room by room, as the customer reads it (quoteview.js), when there is one
      const Q = v.quote
      const asksLook = /\b(finish|finishes|colour|color|colours|colors|material|materials|look|looks|shade)\b/.test(q)
      if (Q && Q.rooms && Q.rooms.length && !asksLook) {
        const qroom = Q.rooms.find((r) =>
          [r.name, ...(r.names || [])].some((n) => {
            const w = n.toLowerCase().replace(/[^a-z ]/g, ' ').trim().split(/\s+/).filter((x) => x.length > 2 && !/^(the|and|room)$/.test(x))
            return w.length && w.every((x) => new RegExp(`\\b${x}`).test(q))
          })
        ) || Q.rooms.find((r) => new RegExp(`\\b${r.kind === 'bed' ? 'bedroom' : r.kind === 'bath' ? 'bath|toilet|vanit' : r.kind}`).test(q))
        const head = `Your ${d.booked ? 'booked' : 'latest'} design is v${d.version}: ${asRupees(Q.payable)} all in, with GST.`
        // "a sliding wardrobe", "wall units": the article a line takes
        const art = (t) => (/(units|tables|shelves|lofts|appliances)\b/i.test(t.split(',')[0]) ? '' : /^[aeiou]/i.test(t) ? 'an ' : 'a ')
        if (qroom) {
          const lines = qroom.lines.map((l) =>
            /^\d+ tables$/.test(l.detail || '') ? `${l.detail.split(' ')[0]} ${asLow(l.title)}` : `${art(l.title)}${asLow(l.title)}${l.detail ? ` (${asLow(l.detail)})` : ''}`
          )
          return {
            text: `${qroom.count > 1 ? `Your ${qroom.name} each have` : `Your ${qroom.name.toLowerCase()} has`} ${asListOf(lines)}: ${asRupees(qroom.count > 1 ? qroom.each : qroom.price)}${qroom.count > 1 ? ` each, ${asRupees(qroom.price)} for all ${qroom.count}` : ''}, all in.`,
            cards: [asFileCard(d.planShown), { kind: 'go', to: 'design', label: 'Room by room' }].filter(Boolean),
          }
        }
        {
          const big = Q.rooms.slice().sort((a, b) => b.price - a.price)[0]
          return {
            text: `${head} It covers ${Q.rooms.reduce((a, r) => a + r.count, 0)} rooms; the biggest part is your ${big.name.toLowerCase()}, ${asRupees(big.price)}. Open Design to go room by room${v.views && v.views.length ? ', with the 3D views' : ''}.`,
            cards: [asFileCard(d.presentationShown), asFileCard(d.planShown), { kind: 'go', to: 'design', label: 'Room by room' }].filter(Boolean),
          }
        }
      }
      const room = v.designRooms.find((r) => {
        const w = r.room.toLowerCase().replace(/[^a-z ]/g, ' ').trim().split(/\s+/).pop()
        return w && w.length > 2 && new RegExp(`\\b${w}\\b`).test(q)
      })
      const lines = [`Your ${d.booked ? 'booked' : 'latest'} design is v${d.version}${d.option ? `, ${d.option}` : ''}${d.quote ? `, at ${asRupees(d.quote.value)} + GST` : ''}.`]
      const liked = v.brief ? v.brief.yes.map(asYou) : []
      if (/\b(finish|finishes|colour|color|colours|colors|material|materials|look|looks|shade)\b/.test(q) && liked.length) {
        const word = room ? room.room.toLowerCase().split(' ')[0] : null
        const mine = word ? liked.filter((x) => x.toLowerCase().includes(word)) : []
        lines.push(`The look you chose: ${(mine.length ? mine : liked).join('; ')}. Your presentation shows it room by room.`)
      } else if (room) {
        const units = asGrouped(room.units)
        lines.push(`Your ${room.room.toLowerCase()} has ${units.length} kinds of unit: ${units.slice(0, 3).join('; ')}${units.length > 3 ? `; and ${units.length - 3} more` : ''}.`)
      } else if (v.designRooms.length) {
        const n = v.designRooms.reduce((a, r) => a + r.units.reduce((b, u) => b + (u.qty || 1), 0), 0)
        lines.push(`It covers ${v.designRooms.length} rooms and ${n} units.`)
      }
      return {
        text: lines.join(' '),
        cards: [asFileCard(d.planShown), asFileCard(d.presentationShown), { kind: 'go', to: 'design', label: 'Room by room' }].filter(Boolean),
      }
    },
  },
  {
    id: 'hello',
    test: (q) => /^(hi|hii+|hello|hey|namaste|hola|good (morning|afternoon|evening))\b/.test(q),
    answer: (v) => {
      const r = asStatusAnswer(v, false)
      return { ...r, text: `Hello! ${r.text} Ask me about your dates, payments or design, or ask for your team.` }
    },
  },
  {
    id: 'thanks',
    test: (q) => q.length < 40 && /\b(thank|thanks|thx|ty|great|perfect|awesome|ok|okay|cool|got it|fine|noted|super)\b/.test(q),
    answer: () => ({ text: "You're welcome. I'm here whenever you need anything.", cards: [] }),
  },
]

function asHandoverAnswer(v) {
  const s = v.schedule
  if (s.tone === 'done') return { text: `Your home was handed over on ${asSay(s.at, v.asOf)}.${v.warrantyYears ? ` Your warranty runs ${v.warrantyYears} years from that day.` : ''}`, cards: [] }
  const moveIn = v.brief && v.brief.moveIn ? (/^\d{4}-\d{2}-\d{2}/.test(v.brief.moveIn) ? `by ${asSay(v.brief.moveIn, v.asOf)}` : asYou(v.brief.moveIn)) : null
  if (s.estimated) return asEstimateAnswer(v)
  if (s.tone === 'unplanned')
    return {
      text: v.booked
        ? `Your project plan is being prepared now that you've booked. Once it is published, your handover date shows here and every step gets a date.${moveIn ? ` You'd like to move in ${moveIn}, and we plan back from that.` : ''}`
        : `Your dates are set when you book: we plan your home back from the day you want to move in.${moveIn ? ` You'd like to move in ${moveIn}.` : ''}`,
      cards: [{ kind: 'go', to: 'journey', label: 'Your journey' }],
    }
  const parts = [`Your handover is on ${asSay(s.at, v.asOf)}`]
  if (s.moved) parts[0] = `We told you ${asSay(s.told, v.asOf)}. We're now working to ${asSay(s.at, v.asOf)}, ${asDays(s.days)} later${v.handover.reason ? `: ${asLow(v.handover.reason).replace(/\.$/, '')}` : ''}. Your project manager will call you about it.`
  else if (s.firstBehind) parts[0] += `, and that date holds. ${s.firstBehind.label} is running ${asDays(s.firstBehind.late)} behind plan, with room for it before your handover.`
  else parts[0] += ', and everything is on schedule.'
  if (v.target)
    parts.push(
      v.target.room >= 0
        ? `You want to move in by ${asSay(v.target.at, v.asOf)}; your handover is ${asDays(v.target.room)} before it.`
        : `You want to move in by ${asSay(v.target.at, v.asOf)}; your handover is ${asDays(-v.target.room)} after it, and your project manager will talk it through with you.`
    )
  const nxt = v.upcoming.find((x) => x.id !== 'handover')
  if (nxt) parts.push(`Next up: ${asLowStep(nxt.label)}, ${asSay(nxt.at, v.asOf)}.`)
  return { text: parts.join(' '), cards: [{ kind: 'step', id: 'handover' }, { kind: 'movein' }] }
}
// Before the plan of record: the estimate Timeline's planner gives, what it rests on, and how it sits against the
// date the customer wants to move in. A date it cannot meet goes to a person as well.
function asEstimateAnswer(v) {
  const s = v.schedule
  const t = v.target
  const basis =
    s.basis === 'typical'
      ? `worked out for a typical ${s.config || 'home'} until your design and quote are ready`
      : `worked out from your ${v.booked ? 'booked ' : ''}design and our standard timelines`
  const lead = v.booked ? 'Your handover is estimated for' : `If you book ${s.atVisit ? 'at your visit' : 'now'}, your handover is estimated for`
  const parts = [`${lead} ${asSay(s.at, v.asOf)}, ${basis}.`]
  if (t && s.days > 0) {
    parts.push(
      `To move in by ${asSay(t.at, v.asOf)}, we would need to hand over by ${asSay(s.needBy, v.asOf)}, so this estimate is ${asDays(s.days)} later than your date needs.`
    )
    const p = asPassOn(v, parts.join(' '), v.booked ? 'site' : 'design')
    return { ...p, text: `${p.text.replace(/ (They|A person) will reply right here\.$/, '')} They will reply right here with what could bring it closer.`, cards: [{ kind: 'step', id: 'handover' }, { kind: 'movein' }] }
  }
  if (t) {
    parts.push(`That keeps you on course to move in by ${asSay(t.at, v.asOf)}${s.spare ? `, with ${asDays(s.spare)} to spare` : ''}.`)
    if (s.bookBy) parts.push(`To keep that date, book by ${asSay(s.bookBy, v.asOf)}.`)
  } else
    parts.push(
      `Tell us the date you want to move in${v.moveInSaid ? ` (you said ${asYou(v.moveInSaid)})` : ''}, and we will plan every step back from it.`
    )
  if (v.booked) parts.push('Your project manager confirms every date when your plan is published.')
  return { text: parts.join(' '), cards: [{ kind: 'step', id: 'handover' }, { kind: 'movein' }] }
}

// Where the home is, as the customer would say it
const AS_PHASE_NOW = {
  ask: () => 'We have your question and your estimate.',
  visit: (p, v) => `Next is your Experience Centre visit${p.at ? `, on ${asSay(p.at, v.asOf)}` : ''}.`,
  design: () => 'Your designer is working on your design and quote.',
  book: () => 'Your design and quote are with you, and booking is next.',
  final: () => 'We are finalising your design.',
  make: () => 'Your home is being made in our factory.',
  deliver: () => 'Your home is on its way to you.',
  install: () => 'Your home is being installed.',
  keys: () => 'Your home is being readied for handover.',
}
function asStatusAnswer(v, nextOnly) {
  const cur = v.phases.find((p) => p.current)
  const s = v.schedule
  // the visit is said once, as where the home is
  const steps = v.upcoming.filter((x) => !(cur && cur.id === 'visit' && x.id === 'ec_visit' && !nextOnly)).slice(0, 3)
  if (s.tone === 'done') return { text: `Your home was handed over on ${asSay(s.at, v.asOf)}. Welcome home.`, cards: [] }
  const where = cur && AS_PHASE_NOW[cur.id] ? AS_PHASE_NOW[cur.id](cur, v) : ''
  const how =
    s.tone === 'unplanned'
      ? ''
      : s.estimated
        ? ` Your handover is estimated for ${asSay(s.at, v.asOf)}${
            v.target
              ? s.days > 0
                ? `, ${asDays(s.days)} later than your move-in on ${asSay(v.target.at, v.asOf)} needs`
                : `, on course for your move-in by ${asSay(v.target.at, v.asOf)}`
              : ''
          }.`
        : s.moved
        ? ` Your handover has moved to ${asSay(s.at, v.asOf)}, ${asDays(s.days)} later than we told you.`
        : s.firstBehind
          ? ` ${asCap(s.firstBehind.label)} is ${asDays(s.firstBehind.late)} behind plan; your handover on ${asSay(s.at, v.asOf)} holds.`
          : ` Everything is on schedule for your handover on ${asSay(s.at, v.asOf)}.`
  const next = steps.length ? ` Coming up${steps.some((x) => x.estimated) ? ', estimated' : ''}: ${steps.map((x) => `${asLowStep(x.label)}, ${asSay(x.at, v.asOf)}`).join('; ')}.` : ''
  if (nextOnly) return { text: (next.trim() || (v.booked ? 'Your next dates come with your project plan.' : 'Next is your design and quote, after your Experience Centre visit.')).replace(/^Coming up/, 'Next'), cards: steps.length ? [{ kind: 'step', id: steps[0].id }] : [] }
  return { text: `${where}${how}${next}`.trim(), cards: steps.length ? [{ kind: 'step', id: steps[0].id }] : [{ kind: 'go', to: 'journey', label: 'Your journey' }] }
}

// The assistant's answer to one message: { intent, text, cards, handoff }. Never invents: every date, amount and
// name comes from the customer projection; what is not there goes to a person.
export function assistantReply(v, message) {
  const q = String(message || '')
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
  for (const it of AS_INTENTS) {
    if (!it.test(q)) continue
    const r = it.answer(v, q)
    if (r) return { intent: it.id, cards: [], handoff: null, ...r }
  }
  return { intent: 'other', cards: [], ...asPassOn(v, "That one needs a person rather than me.") }
}

// What the customer is most likely to ask now, by where the home is.
export function suggestedQuestions(v) {
  const s = v.schedule
  if (s.tone === 'done') return ['What is my warranty?', 'Show my documents', 'Something needs fixing', 'Talk to a person']
  if (!v.booked)
    return v.latestQuote
      ? (v.options || []).length > 1
        ? ['What does my quote include?', 'How do the two options compare on price?', 'Where could we save on cost?', 'When could I move in?', 'Talk to my designer']
        : ['What does my quote include?', 'When could I move in?', 'Show my design', 'How do I book?', 'Talk to my designer']
      : ['When could I move in?', 'When is my visit?', 'What will it cost?', 'What happens next?', 'Talk to a person']
  if (s.tone === 'unplanned' || s.estimated)
    return ['When will my home be ready?', 'What happens next?', 'Show my design', 'What is my next payment?', 'Who is my team?']
  const out = ['When is my handover?', 'Is everything on schedule?']
  const nxt = v.upcoming.find((x) => ['dispatch', 'deliver_at_site', 'installation'].includes(x.id))
  if (nxt) out.push(nxt.id === 'installation' ? 'When is installation?' : 'When is delivery?')
  if (v.yourTurn.length) out.push('What do I need to do?')
  else if (v.money && v.money.outstanding > 0) out.push('What is my next payment?')
  if (v.files.some((f) => f.kind === 'photo')) out.push('Show the latest photos')
  out.push('Talk to a person')
  return out.slice(0, 5)
}

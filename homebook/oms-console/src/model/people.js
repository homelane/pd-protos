// Performance cards for the people who talk to customers (PD, 16 Oct 2026): the sales champ (and the ISA), the
// designer, the design manager and the project manager, across the homes in view. Everything is read from the ledger:
// the conversations they held, how fast they answered, the promises the customer's memory says they made and kept,
// the stage dates they owned, what customers said about them, and how the customer felt in their conversations.
import { MOOD_BY_ID, ROLE_BY_ID } from './vocab.js'

export const CARD_ROLES = ['inside_sales', 'sales_champ', 'designer_1', 'design_manager', 'project_manager']
const PPL_DAY = 864e5
const pplMs = (d) => (d instanceof Date ? d.getTime() : d ? new Date(d).getTime() : null)
const pplDays = (a, b) => (a != null && b != null ? Math.round(((pplMs(b) - pplMs(a)) / PPL_DAY) * 10) / 10 : null)
const pplAvg = (xs) => (xs.length ? Math.round((xs.reduce((a, x) => a + x, 0) / xs.length) * 10) / 10 : null)
const pplMedian = (xs) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2)
}
const pplActual = (s, id) => (s.tasks && s.tasks[id] ? s.tasks[id].actual : null)
const pplPlanned = (s, id) => (s.tasks && s.tasks[id] ? s.tasks[id].planned : null)

/** One card per person per role, across the homes given (derived states). */
export function peopleCards(states) {
  const cards = new Map()
  const card = (role, name) => {
    const k = `${role}|${name}`
    if (!cards.has(k)) cards.set(k, { role, roleLabel: (ROLE_BY_ID[role] || {}).label || role, name, homes: [], conversations: 0, minutes: 0, messages: 0, replies: [], promises: { made: 0, kept: 0, broken: 0, open: 0, list: [] }, moods: [], said: [], stages: {}, notes: [] })
    return cards.get(k)
  }
  for (const s of states) {
    for (const role of CARD_ROLES) {
      const st = s.stakeholders && s.stakeholders[role]
      if (!st || !st.name) continue
      const c = card(role, st.name)
      c.homes.push(s.id)
      // conversations they were in, and the customer's mood in them
      for (const t of s.transcripts || [])
        if ((t.participants || []).includes(role)) {
          c.conversations++
          c.minutes += t.durationMin || 0
          const sc = (MOOD_BY_ID[t.mood] || {}).score
          if (sc) c.moods.push(sc)
        }
      // what they wrote, and how fast they answered the customer: the first team reply after a customer message
      // (or after the assistant passed it to them) that is theirs, within two pplDays
      const msgs = [...(s.messages || [])].sort((a, b) => pplMs(a.at) - pplMs(b.at))
      c.messages += msgs.filter((m) => m.speakerRole === role).length
      msgs.forEach((m, i) => {
        if (m.speakerRole !== 'customer') return
        const next = msgs.slice(i + 1).find((x) => x.speakerRole !== 'customer' && x.speakerRole !== 'assistant')
        if (!next || next.speakerRole !== role) return
        const gap = (pplMs(next.at) - pplMs(m.at)) / 60000
        if (gap >= 0 && gap <= 2 * 24 * 60) c.replies.push(Math.round(gap))
      })
      // promises the customer's memory holds against them
      for (const ep of s.episodes || [])
        for (const p of ep.promises || []) {
          if (p.byRole !== role && p.name !== st.name) continue
          c.promises.made++
          if (p.kept === true) c.promises.kept++
          else if (p.kept === false) c.promises.broken++
          else c.promises.open++
          c.promises.list.push({ home: s.id, what: p.what, by: p.by || null, kept: p.kept, note: p.keptNote || null })
        }
      // what customers said about them
      for (const ep of s.episodes || [])
        for (const a of ep.aboutPeople || []) if (a.role === role || a.name === st.name) c.said.push({ home: s.id, said: a.said, tone: a.tone || 'neutral', when: ep.when || ep.at })
      // the stages they own
      const add = (label, v, unit = 'days') => v != null && (c.stages[label] = c.stages[label] || []).push({ home: s.id, v, unit })
      const visit = (s.transcripts || []).find((t) => t.kind === 'ec_visit')
      if (role === 'sales_champ' || role === 'inside_sales') {
        add('Lead to studio visit', pplDays(pplActual(s, 'lead_received'), visit && visit.at))
        add('Studio visit to booking', pplDays(visit && visit.at, s.bookedAt))
        if (role === 'sales_champ') {
          add('Calls before the visit', (s.transcripts || []).filter((t) => t.kind === 'confirm_call').length, 'calls')
          const link = (s.linksSent || []).find((l) => l.milestoneId === 'booking'), paid = (s.payments || []).find((p) => p.milestoneId === 'booking')
          add('Booking link to payment', pplDays(link && link.at, paid && paid.at))
        }
      }
      if (role === 'designer_1') {
        add('Design versions', ((s.artefacts && s.artefacts.quotes) || []).length, 'versions')
        add('Booking to final design', pplDays(s.bookedAt, pplActual(s, 'design_3d_quote_finalisation')))
        const mk = pplActual(s, 'site_masking'), mp = pplPlanned(s, 'site_masking')
        if (mk && mp) add('Masking against plan', pplDays(mp, mk), 'days late')
      }
      if (role === 'design_manager') {
        const link = (s.linksSent || []).find((l) => l.milestoneId === 'pre_production'), paid = (s.payments || []).find((p) => p.milestoneId === 'pre_production')
        add('R2P payment: asked to paid', pplDays(link && link.at, paid && paid.at))
        add('Booking to R2P', pplDays(s.bookedAt, pplActual(s, 'ready_to_produce')))
      }
      if (role === 'project_manager') {
        const checks = (s.transcripts || []).filter((t) => t.kind === 'check_in' && (t.participants || []).includes('project_manager')).map((t) => pplMs(t.at)).sort((a, b) => a - b)
        add('Check-in calls', checks.length, 'calls')
        if (checks.length > 1) add('Days between check-ins', pplAvg(checks.slice(1).map((t, i) => (t - checks[i]) / PPL_DAY)))
        for (const x of s.shortfalls || []) if (x.resolvedAt) add('Damaged or missing items: found to fixed', pplDays(x.at, x.resolvedAt))
        const closed = (s.snags || []).filter((x) => x.status === 'closed' && x.updatedAt)
        if (closed.length) add('Snags: raised to closed', pplAvg(closed.map((x) => pplDays(x.raisedAt, x.updatedAt))))
        const ho = pplActual(s, 'handover'), promise = s.promise && s.promise.current ? s.promise.current.date : pplPlanned(s, 'handover')
        if (ho && promise) add('Handover against the promise', pplDays(promise, ho), 'days late')
        add('Customer told at milestones', (s.notifiedBy || []).length, 'times')
        if (s.after && s.after.nps) add('NPS', s.after.nps.score, 'of 10')
      }
    }
  }
  return [...cards.values()].map((c) => ({
    ...c,
    replyMedianMin: pplMedian(c.replies),
    mood: pplAvg(c.moods),
    keptPct: c.promises.made ? Math.round((c.promises.kept / Math.max(1, c.promises.kept + c.promises.broken)) * 100) : null,
    praise: c.said.filter((x) => x.tone === 'praise').length,
    complaints: c.said.filter((x) => x.tone === 'complaint').length,
    stages: Object.fromEntries(Object.entries(c.stages).map(([k, v]) => [k, { value: pplAvg(v.map((x) => x.v)), unit: v[0].unit, homes: v.length }])),
  }))
}

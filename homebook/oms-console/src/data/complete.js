// Completion pass for the hand‑authored homes. Derives the home once and appends
// what the SOP says must exist: a reason on every slip (with the ask that
// prompted it and the close), a transcript for every recorded call, a next touch
// when none is planned. Deterministic; nothing random. [PROPOSED]
import { createLedger } from '../model/ledger.js'
import { isoDate } from '../lib/dates.js'
import { deriveOrder } from '../model/derive.js'
import { MODEL_TODAY, TASK_BY_ID } from '../model/vocab.js'

const CP_DAY = 86400000
const CP_T0 = new Date(MODEL_TODAY + 'T09:00:00')
const cpAt = (d, h, m = 0) => `${isoDate(d)}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`
const cpPlus = (d, n) => new Date(d.getTime() + n * CP_DAY)
const CP_REASON_BY_PHASE = {
  design: [
    ['design.designer_capacity', 'Designer carried four sign‑offs that week; drawings went out a day late.'],
    ['customer.change_of_mind', 'Customer asked for the wardrobe internals to change after the deck; drawings redone.'],
    ['design.customisation_pending', 'Customisation approval from the factory team took an extra day.'],
  ],
  production: [
    ['factory.slot_moved', 'Factory confirmed the slot moved by the shortfall of the week; new date in T2.'],
    ['factory.material_shortfall', 'Edge band shade short at the factory; arrived two days later.'],
    ['process.handoff', 'File review sat with the reviewer over the weekend.'],
  ],
  installation: [
    ['site.crew_availability', 'Second carpenter crew released a day late from the previous site.'],
    ['site.access_society', 'Society allowed work 10 to 5 only; the crew lost the evenings.'],
    ['customer.site_not_ready', 'Customer painter still on the wall the units go against.'],
  ],
}
const CP_OWNER = { design: 'designer_1', production: 'project_manager', installation: 'project_manager' }
const CP_EXCERPT = [
  'Customer: just tell me the date and keep to it. Us: the plan says the 16th; we will confirm on Friday and call if anything moves.',
  'Customer: the link came, I will pay tonight. Us: thank you; dispatch releases the morning after.',
  'Customer: the drawings look right, one drawer more in the kitchen. Us: added, the revised version goes out today.',
  'Customer: who is coming on site tomorrow? Us: the same crew, nine to six, keys from security.',
]

export function completeHome(home) {
  const ledger = createLedger()
  ledger.appendAll(home.events, home.id)
  const s = deriveOrder(ledger.forOrder(home.id), CP_T0)
  const add = []
  let n = 0
  const ev = (at, actor, type, data, reason) => add.push({ at, actor, type, data, reason })
  // Every slip carries a reason, asked for by the system and answered by the owner within the SLA.
  const un = s.delayLedger.unexplained.slice().sort((a, b) => s.tasks[a.taskId].planned - s.tasks[b.taskId].planned)
  un.forEach((r, i) => {
    const t = s.tasks[r.taskId]
    const inherited = Math.max(0, (r.totalSlip || 0) - r.days)
    const visible = cpPlus(new Date(t.planned), inherited)
    if (cpPlus(visible, 1) >= CP_T0) return // became visible within the last day: the live queue shows it
    const role = CP_OWNER[r.phase] || 'project_manager'
    const [reasonId, note] = CP_REASON_BY_PHASE[r.phase][i % CP_REASON_BY_PHASE[r.phase].length]
    const aid = `C-${home.id.slice(-4)}-${++n}`
    ev(cpAt(visible, 9), 'sys:oms', 'action.raised', {
      actionId: aid,
      obligationId: 'record_reasons',
      role,
      taskId: r.taskId,
      title: `Record why ${t.label} slipped`,
      due: cpAt(cpPlus(visible, 1), 9),
    })
    ev(cpAt(visible, 12, 30), `role:${role}`, 'delay.reason_recorded', { taskId: r.taskId, reasonId, note, closesAction: aid })
    ev(cpAt(visible, 12, 30), `role:${role}`, 'action.closed', { actionId: aid, hours: 3.5 })
  })
  // Every recorded call has a transcript.
  s.contacts
    .filter((c) => c.recorded && !s.transcripts.some((t) => Math.abs(t.at - c.at) < CP_DAY))
    .forEach((c, i) => {
      ev(cpAt(new Date(c.at), 11), 'sys:asr', 'meeting.transcribed', {
        kind: 'check_in',
        mode: c.channel === 'visit' ? 'in_person' : 'call',
        participants: ['customer', c.byRole || 'community_manager'],
        durationMin: 8 + (i % 3) * 4,
        excerpt: `${c.summary || ''} ${CP_EXCERPT[i % CP_EXCERPT.length]}`.trim(),
        themes: [c.purpose || 'update'],
        mood: c.mood || 'calm',
        linkedTask: c.linkedTask || null,
      })
    })
  // Every quote version is generated from a design version of the same number.
  {
    let prevRooms = []
    for (const q of s.artefacts.quotes.slice().sort((a, b) => a.version - b.version)) {
      const d = s.artefacts.designs.find((x) => x.version === q.version)
      if (d) {
        prevRooms = d.rooms || prevRooms
        continue
      }
      const before = s.artefacts.designs.filter((x) => x.at <= q.at).slice(-1)[0]
      ev(new Date(new Date(q.at).getTime() - 3600000).toISOString(), 'sys:spacecraft', 'design.version', {
        version: q.version,
        catalogueVersion: (before && before.catalogueVersion) || '2026.06',
        note: `Design revision behind quote v${q.version}`,
        rooms: (before && before.rooms) || prevRooms,
      })
    }
  }
  // Every session before booking is transcribed too (capture assumed live for the whole period).
  const CP_PREOB = [
    'Customer: the kitchen matters most; storage over looks. Us: we protect the kitchen budget and simplify the wardrobes.',
    'Customer: no gloss anywhere; wardrobes to the ceiling. Us: matte laminates, loft to 2,850.',
    'Customer: the date matters more than the discount. Us: 55 days from booking, in writing today.',
  ]
  s.meetings
    .filter(
      (m) =>
        m.kind === 'pre_ob' &&
        m.done &&
        !s.transcripts.some((tr) => Math.abs(tr.at - (m.doneAt || m.at)) < CP_DAY && ['design_session', 'alignment'].includes(tr.kind))
    )
    .forEach((m, i) => {
      const at = new Date(m.doneAt || m.at)
      ev(cpAt(at, 11), 'sys:asr', 'meeting.transcribed', {
        kind: i === 0 ? 'design_session' : 'alignment',
        mode: i % 2 ? 'call' : 'in_person',
        participants: ['customer', 'designer_1'],
        durationMin: m.durationMin || 45,
        excerpt: CP_PREOB[i % CP_PREOB.length],
        themes: i === 0 ? ['kitchen', 'budget'] : ['quote', 'date'],
        mood: 'engaged',
        linkedTask: i === 0 ? 'design_session' : 'alignment',
      })
    })
  if (!s.persona && s.meetings.some((m) => m.kind === 'pre_ob' && m.done)) {
    const m = s.meetings.find((x) => x.kind === 'pre_ob' && x.done)
    ev(cpAt(new Date(m.doneAt || m.at), 11, 30), 'sys:asr', 'customer.persona_updated', {
      budget: `₹${Math.round((s.value || 900000) / 100000)}L, kitchen protected`,
      style: 'matte, warm woods',
      mustHave: ['kitchen storage'],
      avoid: ['glossy laminates'],
      household: 'two adults',
    })
  }
  // Every customer‑present session has a transcript.
  const CP_SESSION = {
    site_measurement: [
      'measurement',
      'designer_1',
      55,
      'Walked every room with the tape; the customer flagged the beam over the kitchen window.',
    ],
    site_masking: [
      'masking',
      'designer_1',
      45,
      'Masking checked against the drawings; the customer approved the wardrobe height to the ceiling.',
    ],
    design_sign_off: [
      'sign_off',
      'designer_1',
      70,
      'Customer signed after the final walkthrough of the 3D; asked for the handover date in writing.',
    ],
    kom_task: ['kom', 'project_manager', 40, 'Kick‑off: agreed the crew works 9 to 6, no Sundays; keys with the security office.'],
    installation_quality_check: [
      'iqc',
      'project_manager',
      60,
      'Quality check with the customer: every unit walked; snags listed and dated.',
    ],
    handover: ['handover', 'project_manager', 50, 'Handover walkthrough: checklist signed; warranty explained.'],
  }
  for (const [tid, [kind, who, mins, excerpt]] of Object.entries(CP_SESSION)) {
    const t = s.tasks[tid]
    if (!t.actual) continue
    if (s.transcripts.some((tr) => tr.kind === kind || tr.linkedTask === tid)) continue
    ev(cpAt(new Date(t.actual), 11), 'sys:asr', 'meeting.transcribed', {
      kind,
      mode: 'in_person',
      participants: ['customer', who],
      durationMin: mins,
      excerpt,
      themes: [kind],
      mood: s.pulse.latest || 'calm',
      linkedTask: tid,
    })
  }
  // Every moved handover is told within 48 hours: the ask, the call, the transcript.
  if (s.bookedAt && !s.tasks.handover.actual && s.promise.stale) {
    const owner = s.tasks.production_start.actual ? 'project_manager' : 'community_manager'
    const aid = `C-${home.id.slice(-4)}-${++n}`
    const day = cpPlus(CP_T0, -1)
    ev(cpAt(day, 9, 5), 'sys:oms', 'action.raised', {
      actionId: aid,
      obligationId: 'owner_tell_customer',
      role: owner,
      taskId: 'handover',
      title: 'Tell the customer the handover date has moved',
      due: cpAt(cpPlus(day, 2), 9),
    })
    ev(
      cpAt(day, 11),
      `role:${owner}`,
      'promise.revised',
      { handover: isoDate(new Date(s.handover.expected)), channel: 'call', closesAction: aid },
      'Called the customer with the new date and why'
    )
    ev(cpAt(day, 11), `role:${owner}`, 'action.closed', { actionId: aid, hours: 2 })
    ev(cpAt(day, 11, 10), 'sys:oms', 'notification.sent', {
      channel: 'sms',
      template: 'handover_moved',
      about: `Handover now ${isoDate(new Date(s.handover.expected))}`,
    })
    ev(cpAt(day, 11), 'sys:asr', 'meeting.transcribed', {
      kind: 'check_in',
      mode: 'call',
      participants: ['customer', owner],
      durationMin: 8,
      excerpt: `Us: the handover moves to ${isoDate(new Date(s.handover.expected))}; here is why, and what we are doing about it. Customer: thank you for calling before I had to ask.`,
      themes: ['timeline'],
      mood: s.pulse.latest || 'calm',
      linkedTask: 'handover',
    })
  }
  // A next touch is always planned while the home is live.
  if (s.bookedAt && !s.tasks.handover.actual && !s.touch.next) {
    const owner = s.tasks.production_start.actual ? 'project_manager' : 'community_manager'
    ev(cpAt(cpPlus(CP_T0, -1), 17), `role:${owner}`, 'customer.touch_planned', {
      at: cpAt(cpPlus(CP_T0, 2), 11),
      byRole: owner,
      about: s.tasks.production_start.actual ? 'Site progress call' : 'Design progress call',
    })
  }
  // The project manager's evidence on the anchors, from what the derived state says was done.
  if (s.bookedAt && !s.visits.length) {
    const geo = { lat: 0, lng: 0, ok: true, distM: 35 }
    const pm = (at, type, data) => ev(at, 'role:project_manager', type, data)
    const visitAt = (d, h, purpose, extra) => pm(cpAt(d, h), 'site.visit', { purpose, photos: 4, geo, ...(extra || {}) })
    const T = s.tasks
    if (T.site_masking.actual) visitAt(T.site_masking.actual, 10, 'masking')
    if (T.dispatch.actual) {
      pm(cpAt(cpPlus(T.dispatch.actual, -3), 17), 'customer.notified', { milestone: 'delivery_date', channel: 'call' })
      pm(cpAt(cpPlus(T.dispatch.actual, -2), 12), 'coordination.confirmed', { what: 'delivery_crew' })
    }
    if (T.deliver_at_site.actual) {
      visitAt(T.deliver_at_site.actual, 11, 'receive_delivery', { allReceived: !s.shortfalls.length })
      pm(cpAt(cpPlus(T.deliver_at_site.actual, -1), 18), 'customer.notified', { milestone: 'install_start', channel: 'message' })
    }
    if (T.segregation.actual) pm(cpAt(T.segregation.actual, 12), 'photos.uploaded', { kind: 'segregation', count: 5 })
    if (T.carcass_assembly.actual) visitAt(T.carcass_assembly.actual, 10, 'install_visit', { stage: 'start' })
    if (T.shutter_assembly.actual) visitAt(T.shutter_assembly.actual, 15, 'install_visit', { stage: 'mid' })
    if (T.installation.actual) visitAt(T.installation.actual, 16, 'install_visit', { stage: 'end' })
    for (const sv of s.services) if (sv.doneAt) visitAt(sv.doneAt, 17, 'service_check', { serviceId: sv.id, passed: !sv.failedAt })
    if (T.installation_quality_check.actual) {
      visitAt(T.installation_quality_check.actual, 10, 'iqc')
      visitAt(T.installation_quality_check.actual, 12, 'final_check', { photos: 8 })
    }
    if (T.ready_for_handover.actual)
      pm(cpAt(T.ready_for_handover.actual, 18), 'customer.notified', { milestone: 'handover_date', channel: 'call' })
    if (T.handover.actual) {
      pm(cpAt(T.handover.actual, 13), 'vendor.rated', { party: 'installer', partyLabel: 'Installation crew', serviceId: null, stars: 4 })
      s.services.forEach((sv, i) =>
        pm(cpAt(T.handover.actual, 14 + i), 'vendor.rated', {
          party: sv.kind,
          partyLabel: `${sv.vendor} · ${sv.label}`,
          serviceId: sv.id,
          stars: 3 + (i % 3),
        })
      )
      pm(cpAt(T.handover.actual, 12), 'handover.completed', { otp: true, gift: true, photos: 5, geo })
    }
  }
  // The central teams' record on the anchors: the rules proposed, the teams verified.
  if (s.tasks.ready_to_produce.actual && !s.proposals.length) {
    const T = s.tasks,
      fac = s.factory ? s.factory.primary : 'Bommasandra Unit'
    ev(cpAt(T.ready_to_produce.actual, 10), 'sys:rules', 'proposal.raised', {
      id: `PR-${home.id.slice(-4)}-F`,
      kind: 'factory',
      value: fac,
      label: fac,
      team: 'control_tower',
      rule: 'least loaded unit serving the city',
      reasons: [`Serves ${s.site.city}`, 'Load within capacity that week'],
    })
    if (T.factory_assigned.actual) {
      ev(cpAt(T.factory_assigned.actual, 9), 'role:control_tower', 'proposal.confirmed', { id: `PR-${home.id.slice(-4)}-F` })
      const slot = T.production_start.actual || T.production_start.expected || T.production_start.planned
      if (slot) {
        ev(cpAt(T.factory_assigned.actual, 11), 'sys:rules', 'proposal.raised', {
          id: `PR-${home.id.slice(-4)}-S`,
          kind: 'slot',
          value: isoDate(slot),
          label: `${isoDate(slot)} at ${fac}`,
          team: 'control_tower',
          rule: 'first day with panel capacity after files clear',
          reasons: ['Files clear two days after assignment', `${fac} has room that day`],
        })
        if (cpPlus(T.factory_assigned.actual, 1) <= CP_T0)
          ev(cpAt(cpPlus(T.factory_assigned.actual, 1), 10), 'role:control_tower', 'proposal.confirmed', {
            id: `PR-${home.id.slice(-4)}-S`,
          })
      }
    }
    s.services.forEach((sv, i) => {
      const at = sv.orderedAt || T.ready_to_produce.actual
      ev(cpAt(at, 12), 'sys:rules', 'proposal.raised', {
        id: `PR-${home.id.slice(-4)}-V${i + 1}`,
        kind: 'vendor',
        value: sv.vendor,
        label: sv.vendor,
        serviceId: sv.id,
        team: 'hds',
        rule: 'least loaded vendor in the city, rating breaks ties',
        reasons: [`${sv.label} in ${s.site.city}`, 'Fewest open jobs this week'],
      })
      if (cpPlus(at, 1) <= CP_T0) ev(cpAt(cpPlus(at, 1), 10), 'role:hds', 'proposal.confirmed', { id: `PR-${home.id.slice(-4)}-V${i + 1}` })
    })
  }
  return add.length ? { ...home, events: [...home.events, ...add] } : home
}

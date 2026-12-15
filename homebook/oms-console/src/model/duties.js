import { diffDays, addDays } from '../lib/dates.js'
import { RATED_PARTIES, ITEM_STATUSES, ITEM_REQUEST_TYPES } from './vocab.js'
import { workOrdersFor } from './workorders.js'

// The project manager's job on one home, as a list of duties in order. Each duty knows when it falls
// due, whether it needs the person at the site (and so a location check), what evidence closes it,
// and which action records it. Roster reads the same list to judge the SOP; the phone renders it.
// Since 16 Oct 2026 (PD: the PM's whole journey, journey 10) it also holds the calls the PM owes the customer (the
// introduction after R2P, a check-in every second week to handover), every part raised from site until it is fitted,
// and the sign-off of the installation crew's work, which pays the crew.
export const DUTY_GROUPS = { before: 'Before delivery', install: 'Delivery and installation', finish: 'Finish and handover' }

// Where the site is. A point per project and city, stable across loads. [PROTOTYPE: sites carry no coordinates yet]
const CITY_GEO = {
  Bengaluru: [12.97, 77.59],
  Hyderabad: [17.39, 78.49],
  Pune: [18.52, 73.86],
  Chennai: [13.08, 80.27],
  Kolkata: [22.57, 88.36],
  Mumbai: [19.08, 72.88],
  'Delhi NCR': [28.61, 77.21],
  Kochi: [9.93, 76.27],
  Ahmedabad: [23.02, 72.57],
  Coimbatore: [11.02, 76.96],
  Jaipur: [26.91, 75.79],
  Patna: [25.6, 85.14],
  Ranchi: [23.34, 85.31],
  Siliguri: [26.73, 88.39],
  Salem: [11.66, 78.15],
  Guwahati: [26.14, 91.74],
}
export function siteGeo(s) {
  const base = CITY_GEO[s.site.city] || [20.59, 78.96]
  let h = 7
  for (const c of `${s.site.project || ''}${s.id}`) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return { lat: base[0] + ((h % 1000) / 1000 - 0.5) * 0.12, lng: base[1] + (((h >> 10) % 1000) / 1000 - 0.5) * 0.12 }
}
export function distanceM(a, b) {
  const R = 6371000,
    toR = (x) => (x * Math.PI) / 180
  const dLat = toR(b.lat - a.lat),
    dLng = toR(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.sqrt(h)))
}

// a call's first sentence, short: a full stop after an initial ("D. Pillai") does not end it
const firstSentence = (t, n = 90) => {
  const x = String(t || '').split(/(?<=[a-z0-9)’'"])[.!?]\s/)[0]
  return x.length > n ? `${x.slice(0, n - 1)}…` : x
}
export function dutyStatus(due, doneAt, today) {
  if (doneAt) return 'done'
  if (!due) return 'later'
  const n = diffDays(due, today)
  return n < 0 ? 'late' : n === 0 ? 'now' : n <= 3 ? 'soon' : 'later'
}

// The parties whose work gets rated at the finish: the crew, then every vendor on the home.
export function ratedParties(s) {
  return [{ party: 'installer', label: RATED_PARTIES.installer, serviceId: null }].concat(
    s.services.map((sv) => ({
      party: sv.kind,
      label: sv.vendor ? `${sv.vendor} · ${sv.label}` : RATED_PARTIES[sv.kind] || sv.label,
      serviceId: sv.id,
    }))
  )
}

export function dutiesFor(s) {
  const today = s.today
  const D = []
  if (!s.bookedAt || s.status === 'cancelled') return D
  const t = (id) => s.tasks[id]
  const when = (task) => (task && (task.actual || task.expected || task.planned)) || null
  const visit = (purpose, f) => s.visits.find((v) => v.purpose === purpose && (!f || f(v)))
  const told = (m) => s.notifiedBy.find((x) => x.milestone === m)
  const push = (d) => D.push({ ...d, status: dutyStatus(d.due, d.doneAt, today) })
  const photosOf = (v) => (v ? `${v.photos} photo${v.photos === 1 ? '' : 's'}` : null)

  // ---- before delivery
  if (t('site_masking').planned) {
    const v = visit('masking')
    push({
      id: 'masking',
      group: 'before',
      label: 'Masking day',
      verb: 'Masking done',
      kind: 'site',
      onSite: true,
      due: when(t('site_masking')),
      doneAt: v ? v.at : null,
      evidence: photosOf(v),
      action: { id: 'log_visit', prefill: { purpose: 'masking' } },
    })
  }
  {
    const ms = s.meetings.filter((x) => x.kind === 'kom'),
      dm = ms.find((x) => x.done),
      last = ms[ms.length - 1]
    if (t('kom_task').planned || ms.length)
      push({
        id: 'kickoff',
        group: 'before',
        label: 'Kick‑off meeting with the customer',
        verb: 'Meeting done',
        kind: 'customer',
        onSite: false,
        due: dm ? dm.at : (last && last.scheduledFor) || when(t('kom_task')),
        doneAt: dm ? dm.at : t('kom_task').actual,
        action: { id: 'meeting_done', prefill: { kind: 'kom' } },
      })
  }
  // the calls the PM owes the customer: the introduction once the design is ready to produce, then one every second week
  const pmCalls = s.contacts.filter((c) => c.byRole === 'project_manager' && ['call', 'video', 'visit'].includes(c.channel))
  const r2p = when(t('ready_to_produce'))
  if (s.stakeholders.project_manager && r2p) {
    const intro = pmCalls.find((c) => diffDays(c.at, r2p) >= -7)
    push({
      id: 'intro',
      group: 'before',
      label: 'Introduce yourself to the customer',
      verb: 'Call done',
      kind: 'customer',
      onSite: false,
      due: addDays(r2p, 2),
      doneAt: intro ? intro.at : null,
      evidence: intro ? (intro.summary ? firstSentence(intro.summary) : 'called') : 'who you are, what happens on site and when',
      action: { id: 'record_contact', prefill: { channel: 'call', purpose: 'update' } },
    })
    const end = s.tasks.handover.actual || when(t('handover'))
    const base = intro ? intro.at : addDays(r2p, 2)
    const checks = pmCalls.filter((c) => c.purpose === 'check_in')
    for (let k = 1; k <= 8; k++) {
      const due = addDays(base, 14 * k)
      if (end && diffDays(due, end) > 0) break
      const c = checks.find((x) => Math.abs(diffDays(x.at, due)) <= 6)
      push({
        id: `checkin_${k}`,
        group: t('deliver_at_site').actual && diffDays(due, t('deliver_at_site').actual) > 0 ? (t('installation').actual && diffDays(due, t('installation').actual) > 0 ? 'finish' : 'install') : 'before',
        label: `Check-in call ${k}`,
        verb: 'Call done',
        kind: 'customer',
        onSite: false,
        due,
        doneAt: c ? c.at : null,
        evidence: c && c.summary ? firstSentence(c.summary) : 'every second week until handover',
        action: { id: 'record_contact', prefill: { channel: 'call', purpose: 'check_in' } },
      })
    }
  }
  if (t('production_start').planned) {
    const due = t('dispatch').expected ? addDays(t('dispatch').expected, -7) : null
    push({
      id: 'readiness',
      group: 'before',
      label: 'Site readiness',
      verb: 'Update',
      kind: 'site',
      onSite: false,
      due,
      doneAt: s.readiness.complete ? t('dispatch').actual || due || today : null,
      evidence: s.readiness.complete ? 'all 3 threshold items done' : `${s.readiness.missing.length} of 3 items missing`,
      action: { id: 'update_readiness', prefill: {} },
    })
  }
  for (const sv of s.services) {
    const v = visit('service_check', (x) => x.serviceId === sv.id)
    const before = sv.when === 'before_install'
    const fallback = before
      ? when(t('deliver_at_site'))
        ? addDays(when(t('deliver_at_site')), -2)
        : null
      : when(t('installation'))
        ? addDays(when(t('installation')), 4)
        : null
    push({
      id: `check_${sv.id}`,
      group: before ? 'before' : 'finish',
      label: `Check ${sv.label.toLowerCase()}${sv.vendor ? ` by ${sv.vendor}` : ''}`,
      verb: 'Check work',
      kind: 'site',
      onSite: true,
      due: sv.doneAt || sv.scheduledFor || fallback,
      doneAt: v ? v.at : sv.inspectedAt || sv.failedAt || null,
      evidence: v
        ? `${v.passed === false ? 'sent back for redo' : 'passed'} · ${photosOf(v)}`
        : sv.inspected
          ? 'passed'
          : sv.failedAt
            ? 'sent back for redo'
            : null,
      serviceId: sv.id,
      action: { id: 'log_visit', prefill: { purpose: 'service_check', serviceId: sv.id } },
    })
  }
  if (t('produced').planned) {
    const n = told('delivery_date')
    push({
      id: 'tell_delivery',
      group: 'before',
      label: 'Tell the customer the delivery date',
      verb: 'Customer informed',
      kind: 'customer',
      onSite: false,
      due: t('dispatch').expected ? addDays(t('dispatch').expected, -3) : null,
      doneAt: n ? n.at : null,
      action: { id: 'notify_customer', prefill: { milestone: 'delivery_date' } },
    })
    const c = s.coordinations.find((x) => x.what === 'delivery_crew')
    push({
      id: 'coordinate_delivery',
      group: 'before',
      label: 'Confirm delivery date and crew',
      verb: 'Confirmed',
      kind: 'coordinate',
      onSite: false,
      due: t('dispatch').expected ? addDays(t('dispatch').expected, -2) : null,
      doneAt: c ? c.at : null,
      action: { id: 'confirm_coordination', prefill: { what: 'delivery_crew' } },
    })
  }
  // ---- delivery and installation
  if (t('deliver_at_site').planned) {
    const v = visit('receive_delivery')
    push({
      id: 'receive',
      group: 'install',
      label: 'Receive the material',
      verb: 'Receive',
      kind: 'site',
      onSite: true,
      due: when(t('deliver_at_site')),
      doneAt: v ? v.at : null,
      evidence: v ? `${v.allReceived === false ? 'items short, raised' : 'all received'} · ${photosOf(v)}` : null,
      action: { id: 'log_visit', prefill: { purpose: 'receive_delivery' } },
    })
    const n = told('install_start')
    push({
      id: 'tell_install',
      group: 'install',
      label: 'Tell the customer installation starts',
      verb: 'Customer informed',
      kind: 'customer',
      onSite: false,
      due: when(t('deliver_at_site')) ? addDays(when(t('deliver_at_site')), -1) : null,
      doneAt: n ? n.at : null,
      action: { id: 'notify_customer', prefill: { milestone: 'install_start' } },
    })
  }
  // a part raised from site (missing, damaged or extra), followed until the crew has fitted it
  for (const x of s.itemRequests) {
    const due = x.eta || (s.planOfRecord && s.planOfRecord.replacementDue) || addDays(x.at, 5)
    push({
      id: `item_${x.id}`,
      group: 'install',
      label: `${x.type === 'additional' ? 'Extra' : 'Replacement'}: ${x.qty} × ${String(x.part || 'part').toLowerCase()}`,
      verb: x.status === 'at_site' ? 'Fitted' : 'Update',
      kind: 'coordinate',
      onSite: false,
      due,
      doneAt: x.status === 'fitted' ? x.statusAt : null,
      evidence: `${ITEM_REQUEST_TYPES[x.type] || x.type}${x.moduleId ? ` · ${x.moduleId}` : ''} · ${ITEM_STATUSES[x.status] || x.status}`,
      action: x.status === 'at_site' ? { id: 'wo_item_fitted', prefill: { id: x.id } } : { id: 'item_status', prefill: { id: x.id } },
    })
  }
  if (t('segregation').planned) {
    const ph = s.photos.find((x) => x.kind === 'segregation'),
      v = visit('segregation')
    push({
      id: 'segregation',
      group: 'install',
      label: 'Segregation photos',
      verb: 'Photos uploaded',
      kind: 'site',
      onSite: true,
      due: when(t('segregation')),
      doneAt: ph ? ph.at : v ? v.at : null,
      evidence: ph ? `${ph.count} photos` : photosOf(v),
      action: { id: 'log_visit', prefill: { purpose: 'segregation' } },
    })
  }
  for (const [stage, tid, label] of [
    ['start', 'carcass_assembly', 'Installation visit, day 1'],
    ['mid', 'shutter_assembly', 'Installation visit, mid‑way'],
    ['end', 'installation', 'Installation visit, finishing'],
  ]) {
    if (!t(tid).planned) continue
    const v = visit('install_visit', (x) => x.stage === stage)
    push({
      id: `install_${stage}`,
      group: 'install',
      label,
      verb: 'Visit done',
      kind: 'site',
      onSite: true,
      due: when(t(tid)),
      doneAt: v ? v.at : null,
      evidence: photosOf(v),
      action: { id: 'log_visit', prefill: { purpose: 'install_visit', stage } },
    })
  }
  // ---- finish and handover
  // the installation crew's work order: the PM signs it off once the work is done (the payment follows)
  for (const w of workOrdersFor(s).filter((x) => x.kind === 'installation')) {
    const last = w.checks && w.checks.length ? w.checks[w.checks.length - 1] : null
    push({
      id: `signoff_${w.id}`,
      group: 'finish',
      label: `Sign off the crew’s work${w.vendor ? ` (${w.vendor})` : ''}`,
      verb: 'Sign off',
      kind: 'site',
      onSite: true,
      due: w.checkDue || w.lastDay || when(t('installation')),
      doneAt: w.passed ? w.checkedAt : null,
      evidence: w.passed
        ? `passed${last && last.photos ? ` · ${last.photos} photos` : ''}${w.paidAt ? ' · crew paid' : ''}`
        : w.passed === false
          ? `sent back: ${w.checkNote || 'redo'}`
          : w.completedAt
            ? 'the crew says it is done'
            : `${w.stageLabel.toLowerCase()}${w.tasks.length ? ` · ${w.tasks.length} open on the crew` : ''}`,
      action: { id: 'wo_check', prefill: { id: w.id } },
    })
  }
  if (t('installation_quality_check').planned) {
    const ms = s.meetings.filter((x) => x.kind === 'iqc'),
      dm = ms.find((x) => x.done),
      last = ms[ms.length - 1]
    const doneAt = t('installation_quality_check').actual || (dm ? dm.at : null)
    push({
      id: 'iqc',
      group: 'finish',
      label: 'Quality check with the customer',
      verb: 'Check done',
      kind: 'site',
      onSite: true,
      due: doneAt || (last && !last.done ? last.scheduledFor : null) || when(t('installation_quality_check')),
      doneAt,
      evidence: ms.length > 1 ? `booked ${ms.length} times` : null,
      action: { id: 'meeting_done', prefill: { kind: 'iqc' } },
    })
    const v = visit('final_check')
    push({
      id: 'final_check',
      group: 'finish',
      label: 'Final check of the finished work',
      verb: 'Final check',
      kind: 'site',
      onSite: true,
      due: t('installation_quality_check').actual || when(t('ready_for_handover')),
      doneAt: v ? v.at : null,
      evidence: photosOf(v),
      action: { id: 'log_visit', prefill: { purpose: 'final_check' } },
    })
    const parties = ratedParties(s),
      rated = parties.filter((p) => s.ratings.some((r) => r.party === p.party && (r.serviceId || null) === p.serviceId))
    push({
      id: 'rate',
      group: 'finish',
      label: 'Rate the crew and the vendors',
      verb: 'Rate',
      kind: 'coordinate',
      onSite: false,
      due: when(t('ready_for_handover')),
      doneAt: rated.length >= parties.length ? s.ratings[s.ratings.length - 1].at : null,
      evidence: `${rated.length} of ${parties.length} rated`,
      action: { id: 'rate_party', prefill: {} },
    })
    const n = told('handover_date')
    push({
      id: 'tell_handover',
      group: 'finish',
      label: 'Tell the customer the handover date',
      verb: 'Customer informed',
      kind: 'customer',
      onSite: false,
      due: when(t('ready_for_handover')),
      doneAt: n ? n.at : null,
      action: { id: 'notify_customer', prefill: { milestone: 'handover_date' } },
    })
  }
  if (t('handover').planned) {
    const h = s.handoverDone
    push({
      id: 'handover',
      group: 'finish',
      label: 'Handover day',
      verb: 'Hand over',
      kind: 'site',
      onSite: true,
      due: when(t('handover')),
      doneAt: h ? h.at : null,
      evidence: h ? `OTP ✓ · gift ${h.gift ? '✓' : '✗'} · ${h.photos} photos` : t('handover').actual ? 'no OTP on record' : null,
      action: { id: 'handover_complete', prefill: {} },
    })
  }
  const order = { before: 0, install: 1, finish: 2 }
  return D.sort((a, b) => order[a.group] - order[b.group] || (a.due && b.due ? a.due - b.due : a.due ? -1 : b.due ? 1 : 0))
}

// How well the duties were kept on a home: done on the day, late, or never recorded. Roster reads this.
export function dutyScore(s) {
  const D = dutiesFor(s).filter((d) => d.due && (d.doneAt || diffDays(d.due, s.today) < 0))
  const onDay = D.filter((d) => d.doneAt && Math.abs(diffDays(d.doneAt, d.due)) <= 1).length
  const late = D.filter((d) => d.doneAt && diffDays(d.doneAt, d.due) > 1).length
  const missed = D.filter((d) => !d.doneAt).length
  const away = s.visits.filter((v) => v.geo && v.geo.ok === false).length
  return { judged: D.length, onDay, late, missed, away }
}

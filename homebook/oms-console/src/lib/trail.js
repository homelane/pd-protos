// A home's trail: every event, in order, with the app that wrote it and a sentence a person reads.
// The sentences for the connected apps' events live here; everything else falls back to the
// describer Intelligence uses.
import { describeEvent } from '../intel/queries.js'
import { appOf } from './apps.js'
import {
  TASK_BY_ID,
  ROLE_BY_ID,
  VISIT_PURPOSES,
  PHOTO_KINDS,
  ITEM_REQUEST_TYPES,
  CUSTOMER_MILESTONES,
  COORDINATION_ITEMS,
} from '../model/vocab.js'
import { fmtD } from '../model/rules.js'
import { inr } from './format.js'

const T = (id) => (TASK_BY_ID[id] ? TASK_BY_ID[id].label : id)
const trailWho = (e) => (e.actor.name ? e.actor.name : ROLE_BY_ID[e.actor.ref] ? ROLE_BY_ID[e.actor.ref].label : null)
export function trailLine(e, s) {
  const d = e.data || {}
  const by = trailWho(e)
  switch (e.type) {
    case 'order.created':
      return `Customer and lead created${d.lead && d.lead.source ? `, from ${d.lead.source}` : ''}`
    case 'context.applied':
      return `Roster context v${d.version} ${d.corrects ? 'corrected' : 'applied'}: ${(d.items || []).map((x) => x.text).join('; ')}${d.corrects && e.reason ? ` · ${e.reason}` : ''}`
    case 'appointment.booked': {
      const t = d.at ? new Date(d.at) : null
      const when =
        t && !Number.isNaN(t.getTime())
          ? `${fmtD(t)}, ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`
          : 'a date to confirm'
      return `Visit booked for ${when}${
        d.mode === 'video'
          ? ', on a video call'
          : d.studio
            ? `, at the studio (${String(d.studio)
                .replace(/^bengaluru-/, '')
                .replace(/-/g, ' ')})`
            : ''
      }${d.booked === 'website' ? ', by the customer on the website' : ''}`
    }
    case 'customer.persona_updated':
      if (d.from === 'website')
        return `Home profile from the website: ${d.grade ? `${d.grade} grade` : 'grade not chosen'}${d.keys ? `, keys ${d.keys === 'have' ? 'in hand' : d.keys}` : ''}${d.moveIn ? `, move‑in ${d.moveIn}` : ''}${(d.likedDesigns || []).length ? `, liked ${d.likedDesigns.length} looks` : ''}${(d.mustHave || []).length ? `; must have ${d.mustHave.join(', ')}` : ''}`
      if (d.from === 'recorder' && (d.liked || d.styles || d.leaning))
        return `Brief from the conversation's transcript: ${[
          d.liked && d.liked.length ? `said yes to ${d.liked.join(', ')}` : null,
          d.disliked && d.disliked.length ? `no to ${d.disliked.join(', ')}` : null,
          d.leaning ? `leaning to ${d.leaning}` : null,
          d.avoid && d.avoid.length ? `avoid ${d.avoid.join(', ')}` : null,
        ]
          .filter(Boolean)
          .join('; ')}`
      return describeEvent(e, s)
    case 'lead.estimate':
      return `Estimate on the website: ${d.config}, ${(d.rooms || []).join(', ')}; shown ${d.range ? `${inr(d.range[0])} to ${inr(d.range[1])}` : d.budgetBand}`
    case 'order.booked':
      return `Order booked at ${inr(d.value)}`
    case 'quote.used':
      return `Quote v${d.version} is the one booked`
    case 'design.version': {
      const n = (d.rooms || []).reduce((a, r) => a + (r.modules || []).reduce((x, m) => x + (m.qty || 1), 0), 0)
      return `Design v${d.version}: ${n} modules in ${(d.rooms || []).length} rooms${d.note ? ` · ${d.note}` : ''}`
    }
    case 'quote.version':
      return `Quote v${d.version} from design v${d.designVersion || d.version}: ${inr(d.value)} ex GST${d.quote ? ', sent to Timeline' : ''}`
    case 'bom.version':
      return `BOM ${d.version} for the factory, from design v${d.designVersion}${d.records ? `, ${d.records} records` : ''}`
    case 'plan.set':
      return d.by === 'timeline'
        ? `Timeline set the plan of record: ${(d.tasks || []).length} tasks, tier ${d.tier || '·'}, handover ${fmtD(new Date((d.tasks || []).find((t) => t.id === 'handover')?.planned || Date.now()))}`
        : `Plan set: ${(d.tasks || []).length} tasks`
    case 'milestones.set':
      return `Payment schedule set: ${(d.schedule || []).map((m) => `${m.pct}%`).join(', ')}`
    case 'stakeholder.assigned':
      return `${(ROLE_BY_ID[d.role] || { label: d.role }).label}: ${d.name}`
    case 'proposal.raised':
      return `Rules propose ${d.kind === 'slot' ? 'the production slot' : d.kind === 'vendor' ? 'a vendor' : 'the factory'}: ${d.label} · ${(d.reasons || []).slice(0, 2).join('; ')}`
    case 'proposal.confirmed': {
      const p = (s.proposals || []).find((x) => x.id === d.id)
      return `${by || 'The team'} confirmed ${p ? `${p.kind}: ${p.label}` : d.id}`
    }
    case 'proposal.changed': {
      const p = (s.proposals || []).find((x) => x.id === d.id)
      return `${by || 'The team'} changed ${p ? p.kind : 'the proposal'} to ${d.label || d.value}: ${d.reason || ''}`
    }
    case 'factory.assigned':
      return `Factory assigned: ${d.primary}${d.engagement ? ` (${d.engagement})` : ''}`
    case 'service.ordered':
      return `Ordered: ${d.label}${d.vendor ? ` with ${d.vendor}` : ''}`
    case 'service.assigned': {
      const sv = (s.services || []).find((x) => x.id === d.id)
      return `${sv ? sv.label : d.id} given to ${d.vendor}`
    }
    case 'service.scheduled': {
      const sv = (s.services || []).find((x) => x.id === d.id)
      return `${sv && sv.vendor ? sv.vendor : 'The vendor'} booked ${sv ? sv.label.toLowerCase() : d.id} for ${fmtD(new Date(d.at))}`
    }
    case 'service.started': {
      const sv = (s.services || []).find((x) => x.id === d.id)
      return `${sv && sv.vendor ? sv.vendor : 'The vendor'} started ${sv ? sv.label.toLowerCase() : d.id}`
    }
    case 'service.done': {
      const sv = (s.services || []).find((x) => x.id === d.id)
      return `${sv ? sv.label : d.id} ${d.inspected === false ? 'failed inspection, sent back' : 'done and passed'}`
    }
    case 'site.visit':
      return `${by || 'The project manager'} at the site: ${VISIT_PURPOSES[d.purpose] || d.purpose}${d.passed === true ? ', work passed' : d.passed === false ? ', sent back for redo' : ''}${d.allReceived === false ? ', items short' : d.allReceived === true ? ', all received' : ''}${d.photos ? ` · ${d.photos} photos` : ''}${d.geo && d.geo.distM != null ? ` · ${d.geo.distM} m from the site` : ''}`
    case 'file.stored':
      return `Filed ${d.name}${d.note ? ` · ${d.note}` : ''}`
    case 'photos.uploaded':
      return `${d.count} photos: ${PHOTO_KINDS[d.kind] || d.kind}`
    case 'items.requested':
      return `Raised from site: ${ITEM_REQUEST_TYPES[d.type] || d.type}, ${d.qty} × ${d.part} on ${d.moduleId}${d.note ? ` · ${d.note}` : ''}`
    case 'vendor.rated':
      return `Rated ${d.partyLabel || d.party}: ${'★'.repeat(d.stars || 0)}`
    case 'customer.notified':
      return `Customer told: ${CUSTOMER_MILESTONES[d.milestone] || d.milestone} (${d.channel || 'call'})`
    case 'coordination.confirmed':
      return `Confirmed: ${COORDINATION_ITEMS[d.what] || d.what}`
    case 'delivery.shortfall':
      return `Delivery short${d.damaged ? `: ${d.damaged} panels damaged` : ''}${d.missing ? `, ${d.missing} items missing` : ''}${d.note ? ` · ${d.note}` : ''}`
    case 'handover.completed':
      return `Handed over: OTP from the customer${d.gift ? ', gift given' : ''}, ${d.photos} photos`
    case 'task.done':
      return `${T(d.taskId)} done${e.actor.ref === 'orderwise' && e.actor.by ? ` · recorded by ${e.actor.by}` : ''}`
    default:
      return describeEvent(e, s)
  }
}
export function trailOf(s) {
  return (s.events || []).map((e) => ({ e, app: appOf(e), line: trailLine(e, s) }))
}

// The edit layer as rules. Every change a person can make is an action here:
// which event it appends, which field group it belongs to, in which phase it
// is open, who may do it, and what it needs. Nothing edits state directly.
// System‑owned events are listed so the surface can show them as read only.
import { isoDate, addDays, startOfDay } from '../lib/dates.js'
import { workOrdersFor } from './workorders.js'
import {
  TASKS,
  TASK_BY_ID,
  MEETING_KINDS,
  MEETING_LABELS,
  READINESS_FIELDS,
  SNAG_TYPES,
  MOODS,
  CONTACT_CHANNELS,
  CONTACT_PURPOSES,
  PROMISE_CHANNELS,
  ORDER_TAGS,
  DATE_DRIVER_KINDS,
  MOVE_IN_AFTER_HANDOVER_DAYS,
  STAKEHOLDER_ROLES,
  ESCALATION_LEVELS,
  DELAY_REASONS_OBSERVED,
  SYSTEMS,
  VISIT_PURPOSES,
  PHOTO_KINDS,
  ITEM_REQUEST_TYPES,
  PANEL_PARTS,
  CUSTOMER_MILESTONES,
  COORDINATION_ITEMS,
  ITEM_STATUSES,
} from './vocab.js'
import { billFor } from '../data/bill.js'
import { ratedParties } from './duties.js'
import { FACTORIES, VENDORS, PROPOSAL_TEAMS } from './planning.js'
import { canEdit, visibility, EDIT_PHASES, PLAN_EDIT_SCOPE, PERMISSIONS } from './permissions.js'
import { REASONS, REASON_FAMILIES, REASON_OWNERS } from './vocab.js'
import { gateMode } from './policy.js'
import { fmtD } from './rules.js'

const teamMay = (persona, x) =>
  persona === 'leadership'
    ? false
    : PROPOSAL_TEAMS[x.kind] === persona ||
      (persona === 'planner' && x.kind !== 'vendor') ||
      (persona === 'installation_manager' && x.kind === 'vendor')
const FIELD_PERSONAS = ['project_manager', 'installation_manager', 'site_inspector', 'measurement_executive']
const PHASE_GROUP = { design: 'design_dates', production: 'production', installation: 'installation' }
export function currentPhase(s) {
  if (!s.bookedAt) return 'pre_ob'
  for (const p of ['design', 'production', 'installation']) if (s.phases[p] && !s.phases[p].complete) return p
  return 'installation'
}
// A move-in date the plan can't keep is refused, whoever sets it: not today or before, and never closer to the plan's
// handover than Timeline's buffer (once the programme is committed at All-Set-Go, that handover is held). Before a
// plan of record the customer app also holds the date to Timeline's earliest achievable move-in.
function moveInProblem(p, s) {
  if (p.kind === 'none' || !p.by) return null
  const by = startOfDay(new Date(String(p.by).length === 10 ? `${p.by}T09:00:00` : p.by))
  if (Number.isNaN(by.getTime())) return 'Give the move-in date as a day.'
  if (by <= startOfDay(s.today)) return 'The move-in date has to be after today.'
  const ho = s.tasks.handover.actual || (s.handover && s.handover.expected)
  if (!ho) return null
  const min = startOfDay(addDays(ho, MOVE_IN_AFTER_HANDOVER_DAYS))
  if (by < min)
    return `The plan hands the home over on ${fmtD(ho)}${s.tasks.ready_to_produce.actual ? ', and the programme is committed' : ''}, so the earliest move-in is ${fmtD(min)}.`
  return null
}
const pendingHuman = (s) => s.taskList.filter((t) => !t.actual && t.planned && TASK_BY_ID[t.id].trigger === 'human')
const pendingAny = (s) => s.taskList.filter((t) => !t.actual && t.planned)
const taskOpts = (list) => list.map((t) => ({ value: t.id, label: `${t.label} (${t.phase}, plan ${fmtD(t.planned)})` }))
const roleOf = (persona) =>
  ({
    designer: 'designer_1',
    community_manager: 'community_manager',
    planner: 'planner',
    project_manager: 'project_manager',
    install_qc: 'install_qc',
    order_desk: 'order_desk',
    city_head: 'city_head',
    leadership: 'leadership',
    installation_manager: 'installation_manager',
    site_inspector: 'site_inspector',
    measurement_executive: 'measurement_executive',
  })[persona] || persona
const REASON_OPTIONS = Object.values(REASON_FAMILIES).flatMap((f) =>
  Object.entries(f.children).map(([k, l]) => ({ value: `${f.id}.${k}`, label: `${f.label} · ${l}` }))
)
const mayRecordReason = (persona, task) => {
  const owners = REASON_OWNERS[task.phase] || []
  return owners.includes(roleOf(persona)) || persona === 'order_desk'
}
const slipped = (s) => s.taskList.filter((t) => t.planned && t.delayDays > 0)
// a home's work orders for the vendor's forms: those at a stage, the one the app opened (prefill id), the picker
const woOpen = (s, stages, p) =>
  workOrdersFor(s).filter((w) => w.kind !== 'supply' && [].concat(stages).includes(w.stage) && (!p || !p.id || w.id === p.id))
const woOne = (s, p) => (p && p.id ? workOrdersFor(s).find((w) => w.id === p.id) || null : null)
const woOption = (w) => ({ value: w.id, label: `${w.po} · ${w.label}` })
const woPick = (s, stages, p) => ({ name: 'id', label: 'Work order', type: 'select', options: woOpen(s, stages, null).map(woOption), required: true })

// Who may mark a task: its owning role, or a persona whose plan scope covers the phase.
function mayTouchTask(persona, task) {
  const role = roleOf(persona)
  if (TASK_BY_ID[task.id].owner === role) return true
  const scopePh = PLAN_EDIT_SCOPE[persona]
  return !!(scopePh && scopePh.includes(task.phase))
}

export const EDIT_ACTIONS = [
  {
    id: 'mark_task_done',
    label: 'Mark a task done',
    eventType: 'task.done',
    group: (s, p) => PHASE_GROUP[p && p.taskId && TASK_BY_ID[p.taskId] ? TASK_BY_ID[p.taskId].phase : currentPhase(s)] || 'design_dates',
    phase: (s, p) => (p && p.taskId && TASK_BY_ID[p.taskId] ? TASK_BY_ID[p.taskId].phase : currentPhase(s)),
    describe: 'Sets the actual date on a human‑triggered task. System and threshold tasks complete on their own.',
    applies: (s, persona) => (pendingHuman(s).filter((t) => mayTouchTask(persona, t)).length ? true : 'no pending task this role owns'),
    fields: (s, persona) => [
      {
        name: 'taskId',
        label: 'Task',
        type: 'select',
        options: taskOpts(pendingHuman(s).filter((t) => mayTouchTask(persona, t))),
        required: true,
      },
      { name: 'actual', label: 'Done on', type: 'date', default: isoDate(s.today), required: true },
    ],
    build: (p) => ({ type: 'task.done', data: { taskId: p.taskId, actual: p.actual } }),
  },
  {
    id: 'set_expected',
    label: 'Set an expected date',
    eventType: 'plan.expected_set',
    group: 'plan_dates',
    phase: (s, p) => (p && p.taskId && TASK_BY_ID[p.taskId] ? TASK_BY_ID[p.taskId].phase : currentPhase(s)),
    describe:
      'Moves the expected date of a pending task. A reason is required; it becomes the delay reason the customer and the report both read.',
    applies: (s, persona) => (pendingAny(s).filter((t) => mayTouchTask(persona, t)).length ? true : 'no pending task in your plan scope'),
    fields: (s, persona) => [
      {
        name: 'taskId',
        label: 'Task',
        type: 'select',
        options: taskOpts(pendingAny(s).filter((t) => mayTouchTask(persona, t))),
        required: true,
      },
      { name: 'expected', label: 'Now expected', type: 'date', required: true },
      {
        name: 'reasonId',
        label: `Why (${gateMode(currentPhase(s))} gate: ${gateMode(currentPhase(s)) === 'hard' ? 'required' : 'asked for the same day if left blank'})`,
        type: 'select',
        options: [{ value: '', label: 'Not yet known' }, ...REASON_OPTIONS],
        required: gateMode(currentPhase(s)) === 'hard',
      },
      { name: 'reason', label: 'Note', type: 'textarea', hint: 'Written for the customer as much as for the report.' },
    ],
    build: (p) => ({
      type: 'plan.expected_set',
      data: { taskId: p.taskId, expected: p.expected, source: 'manual', ...(p.reasonId ? { reasonId: p.reasonId } : {}) },
      reason: p.reason || null,
    }),
  },
  {
    id: 'record_delay',
    label: 'Record a delay with its reason',
    eventType: 'task.delayed',
    group: 'plan_dates',
    phase: (s, p) => (p && p.taskId && TASK_BY_ID[p.taskId] ? TASK_BY_ID[p.taskId].phase : currentPhase(s)),
    describe: 'A formal delay: from the planned date to a new one, with the reason. Appears in the delay ledger against this task.',
    applies: (s, persona) => (pendingAny(s).filter((t) => mayTouchTask(persona, t)).length ? true : 'no pending task in your plan scope'),
    fields: (s, persona) => [
      {
        name: 'taskId',
        label: 'Task',
        type: 'select',
        options: taskOpts(pendingAny(s).filter((t) => mayTouchTask(persona, t))),
        required: true,
      },
      { name: 'to', label: 'Delayed to', type: 'date', required: true },
      { name: 'reasonId', label: 'Why', type: 'select', options: REASON_OPTIONS, required: true },
      { name: 'reason', label: 'Note', type: 'textarea' },
    ],
    build: (p, s) => ({
      type: 'task.delayed',
      data: { taskId: p.taskId, from: isoDate(s.tasks[p.taskId].planned), to: p.to, reasonId: p.reasonId },
      reason: p.reason || null,
    }),
  },
  {
    id: 'record_reason',
    label: 'Record why a task slipped',
    eventType: 'delay.reason_recorded',
    group: 'plan_dates',
    phase: (s, p) => (p && p.taskId && TASK_BY_ID[p.taskId] ? TASK_BY_ID[p.taskId].phase : currentPhase(s)),
    personas: (s, persona) => slipped(s).some((t) => mayRecordReason(persona, t)),
    describe: 'The cause, from the vocabulary; attribution follows it. Overrides what the system deduced when you know better.',
    applies: (s, persona) => (slipped(s).filter((t) => mayRecordReason(persona, t)).length ? true : 'no slipped task you may explain'),
    fields: (s, persona) => [
      {
        name: 'taskId',
        label: 'Task',
        type: 'select',
        options: slipped(s)
          .filter((t) => mayRecordReason(persona, t))
          .map((t) => ({
            value: t.id,
            label: `${t.label} · +${t.delayDays} days${s.reasonsRecorded[t.id] ? ` · now ${s.reasonsRecorded[t.id].familyLabel}: ${s.reasonsRecorded[t.id].label}` : ' · no reason yet'}`,
          })),
        required: true,
      },
      { name: 'reasonId', label: 'Why', type: 'select', options: REASON_OPTIONS, required: true },
      {
        name: 'note',
        label: 'Note',
        type: 'textarea',
        hint: 'What actually happened, in a sentence. The customer may read a version of it.',
      },
    ],
    build: (p) => ({ type: 'delay.reason_recorded', data: { taskId: p.taskId, reasonId: p.reasonId, note: p.note || null } }),
  },
  {
    id: 'update_readiness',
    label: 'Update site readiness',
    eventType: 'readiness.updated',
    group: 'dispatch',
    phase: () => 'production',
    describe: 'Fills the readiness checklist. Dispatch cannot be released until the three threshold items are complete.',
    applies: (s) => (s.tasks.production_start.actual && !s.tasks.dispatch.actual ? true : 'only between production start and dispatch'),
    fields: (s) =>
      READINESS_FIELDS.filter((f) => !f.pii).map((f) => ({
        name: f.id,
        label: f.label,
        type: f.gate || ['lift', 'staircase', 'workerAccess', 'passes', 'water', 'power', 'sitePhotos'].includes(f.id) ? 'select' : 'text',
        options: f.gate
          ? [
              { value: '', label: '·' },
              { value: 'completed', label: 'completed' },
              { value: 'pending', label: 'pending' },
            ]
          : [
              { value: '', label: '·' },
              { value: 'yes', label: 'yes' },
              { value: 'no', label: 'no' },
              ...(f.id === 'sitePhotos' ? [{ value: 'uploaded', label: 'uploaded' }] : []),
            ],
        default: s.readiness.fields[f.id] == null ? '' : String(s.readiness.fields[f.id]),
      })),
    build: (p) => ({
      type: 'readiness.updated',
      data: { fields: Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v != null)) },
    }),
  },
  {
    id: 'service_started',
    label: 'Start a site service',
    eventType: 'service.started',
    group: 'installation',
    phase: () => 'production',
    describe: 'The vendor is on site. Starts the sequence clock for this service; a redo after a failed inspection starts here too.',
    applies: (s) => (s.services.some((sv) => !sv.startedAt || (sv.doneAt && !sv.inspected)) ? true : 'no service waiting to start'),
    fields: (s) => [
      {
        name: 'id',
        label: 'Service',
        type: 'select',
        options: s.services
          .filter((sv) => !sv.startedAt || (sv.doneAt && !sv.inspected))
          .map((sv) => ({ value: sv.id, label: `${sv.label}${sv.doneAt && !sv.inspected ? ' (redo)' : ''}` })),
        required: true,
      },
    ],
    build: (p) => ({ type: 'service.started', data: { id: p.id } }),
  },
  {
    id: 'service_done',
    label: 'Mark a site service done',
    eventType: 'service.done',
    group: 'installation',
    phase: () => 'production',
    describe: 'Done, and whether it passed inspection. A before‑install service must be done and inspected before material is delivered.',
    applies: (s) => (s.services.some((sv) => sv.startedAt && !(sv.doneAt && sv.inspected)) ? true : 'no service in progress'),
    fields: (s) => [
      {
        name: 'id',
        label: 'Service',
        type: 'select',
        options: s.services.filter((sv) => sv.startedAt && !(sv.doneAt && sv.inspected)).map((sv) => ({ value: sv.id, label: sv.label })),
        required: true,
      },
      {
        name: 'inspected',
        label: 'Inspection',
        type: 'select',
        options: [
          { value: 'yes', label: 'passed' },
          { value: 'no', label: 'failed, redo needed' },
        ],
        default: 'yes',
        required: true,
      },
      { name: 'note', label: 'Note', type: 'textarea', hint: 'What was found, if it failed.' },
    ],
    build: (p) => ({ type: 'service.done', data: { id: p.id, inspected: p.inspected !== 'no' }, reason: p.note || null }),
  },
  {
    id: 'raise_snag',
    label: 'Raise a snag',
    eventType: 'snag.raised',
    group: 'snags',
    phase: () => 'installation',
    describe: 'A defect found at or after installation, by module and room. Open snags block Ready for Handover.',
    applies: (s) => (s.tasks.deliver_at_site.actual ? true : 'only after delivery at site'),
    fields: (s) => [
      { name: 'module', label: 'Module', type: 'text', required: true, default: 'M0' },
      { name: 'product', label: 'Product', type: 'text', required: true },
      { name: 'type', label: 'Type', type: 'select', options: SNAG_TYPES.map((t) => ({ value: t, label: t })), required: true },
      {
        name: 'room',
        label: 'Room',
        type: 'select',
        options: [...new Set(s.scope.map((x) => x.room).filter(Boolean))].map((r) => ({ value: r, label: r })),
        required: true,
      },
      { name: 'note', label: 'Note', type: 'textarea' },
    ],
    build: (p, s) => ({
      type: 'snag.raised',
      data: { snagId: `S${s.snags.length + 1}`, module: p.module, product: p.product, type: p.type, room: p.room, note: p.note || null },
    }),
  },
  {
    id: 'snag_status',
    label: 'Update a snag',
    eventType: 'snag.status',
    group: 'snags',
    phase: () => 'installation',
    describe: 'Fixed, closed, or sent to the customer for approval.',
    applies: (s) => (s.snags.some((x) => x.status !== 'closed') ? true : 'no open snags'),
    fields: (s) => [
      {
        name: 'snagId',
        label: 'Snag',
        type: 'select',
        options: s.snags
          .filter((x) => x.status !== 'closed')
          .map((x) => ({
            value: x.id,
            label: `${x.id} · ${x.room} · ${x.product}: ${x.type} (${x.status}, ${x.approval.replace('_', ' ')})`,
          })),
        required: true,
      },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        options: [
          { value: '', label: 'unchanged' },
          { value: 'fixed', label: 'fixed' },
          { value: 'closed', label: 'closed' },
        ],
      },
      {
        name: 'approval',
        label: 'Approval',
        type: 'select',
        options: [
          { value: '', label: 'unchanged' },
          { value: 'sent', label: 'sent to customer' },
          { value: 'approved', label: 'approved' },
          { value: 'rejected', label: 'rejected' },
        ],
      },
    ],
    build: (p) => ({
      type: 'snag.status',
      data: { snagId: p.snagId, ...(p.status ? { status: p.status } : {}), ...(p.approval ? { approval: p.approval } : {}) },
    }),
  },
  {
    id: 'schedule_meeting',
    label: 'Schedule a session with the customer',
    eventType: 'meeting.scheduled',
    group: (s, p) => (p && ['kom', 'iqc', 'handover'].includes(p.kind) ? 'installation' : 'design_dates'),
    phase: (s, p) =>
      p && ['kom', 'iqc', 'handover'].includes(p.kind) ? (s.tasks.installation.actual ? 'installation' : 'production') : currentPhase(s),
    describe: 'Measurement, masking, sign‑off, kick‑off, quality check or handover. Becomes the next touch the customer can see.',
    applies: () => true,
    fields: (s) => [
      {
        name: 'kind',
        label: 'Session',
        type: 'select',
        options: MEETING_KINDS.filter((k) => !['pre_ob', 'ec_visit', 'design_session', 'alignment', 'quote_call'].includes(k)).map((k) => ({
          value: k,
          label: MEETING_LABELS[k] || k,
        })),
        required: true,
      },
      { name: 'at', label: 'When', type: 'datetime', required: true },
      { name: 'with', label: 'With (our person)', type: 'text' },
    ],
    build: (p) => ({ type: 'meeting.scheduled', data: { kind: p.kind, at: p.at, with: p.with || null } }),
  },
  {
    id: 'meeting_done',
    label: 'Record a session as held',
    eventType: 'meeting.done',
    group: (s, p) => (p && ['kom', 'iqc', 'handover'].includes(p.kind) ? 'installation' : 'design_dates'),
    phase: (s, p) =>
      p && ['kom', 'iqc', 'handover'].includes(p.kind) ? (s.tasks.installation.actual ? 'installation' : 'production') : currentPhase(s),
    describe: 'Marks the latest scheduled session of this kind as held.',
    applies: (s) => (s.meetings.some((m) => !m.done) ? true : 'nothing scheduled'),
    fields: (s) => [
      {
        name: 'kind',
        label: 'Session',
        type: 'select',
        options: [...new Set(s.meetings.filter((m) => !m.done).map((m) => m.kind))].map((k) => ({
          value: k,
          label: MEETING_LABELS[k] || k,
        })),
        required: true,
      },
      { name: 'durationMin', label: 'Minutes', type: 'number', default: 30 },
    ],
    build: (p) => ({ type: 'meeting.done', data: { kind: p.kind, durationMin: Number(p.durationMin) || null } }),
  },
  {
    id: 'record_contact',
    label: 'Record a customer contact',
    eventType: 'customer.contacted',
    group: 'customer_side',
    phase: (s) => currentPhase(s),
    describe: 'A call, visit or message outside the Space: purpose, what was said, and the mood you heard. Feeds pulse and last contact.',
    applies: () => true,
    fields: (s) => [
      {
        name: 'channel',
        label: 'Channel',
        type: 'select',
        options: Object.entries(CONTACT_CHANNELS).map(([v, l]) => ({ value: v, label: l })),
        default: 'call',
        required: true,
      },
      {
        name: 'direction',
        label: 'Direction',
        type: 'select',
        options: [
          { value: 'outbound', label: 'we reached them' },
          { value: 'inbound', label: 'they reached us' },
        ],
        default: 'outbound',
      },
      {
        name: 'purpose',
        label: 'Purpose',
        type: 'select',
        options: CONTACT_PURPOSES.map((v) => ({ value: v, label: v.replace('_', ' ') })),
        default: 'update',
      },
      {
        name: 'summary',
        label: 'What was said',
        type: 'textarea',
        required: true,
        hint: 'No phone numbers or emails; they are scrubbed anyway.',
      },
      { name: 'mood', label: 'Mood heard', type: 'select', options: MOODS.map((m) => ({ value: m.id, label: m.label })), default: 'calm' },
      { name: 'linkedTask', label: 'About which task', type: 'select', options: [{ value: '', label: '·' }, ...taskOpts(pendingAny(s))] },
    ],
    build: (p) => ({
      type: 'customer.contacted',
      data: {
        channel: p.channel,
        direction: p.direction,
        purpose: p.purpose,
        summary: p.summary,
        mood: p.mood,
        linkedTask: p.linkedTask || null,
      },
    }),
  },
  {
    id: 'plan_touch',
    label: 'Plan the next customer touch',
    eventType: 'customer.touch_planned',
    group: 'customer_side',
    phase: (s) => currentPhase(s),
    describe: 'When the customer will next hear from us and about what. Clears the “nothing planned” ask.',
    applies: (s) => (s.tasks.handover.actual ? 'handed over' : true),
    fields: () => [
      { name: 'at', label: 'When', type: 'datetime', required: true },
      { name: 'about', label: 'About', type: 'text', required: true },
    ],
    build: (p, s, ctx) => ({ type: 'customer.touch_planned', data: { at: p.at, about: p.about, byRole: ctx.role } }),
  },
  {
    id: 'revise_promise',
    label: 'Revise the handover promise',
    eventType: 'promise.revised',
    group: 'customer_side',
    phase: (s) => currentPhase(s),
    describe:
      'The date the customer is now told, the channel, and the reason you gave. Clears “not yet told” when it matches the expected date.',
    applies: (s) => (s.tasks.handover.actual ? 'handed over' : true),
    fields: (s) => [
      { name: 'handover', label: 'Handover date told', type: 'date', default: isoDate(s.handover.expected), required: true },
      {
        name: 'channel',
        label: 'Told by',
        type: 'select',
        options: PROMISE_CHANNELS.map((c) => ({ value: c, label: c.replace('_', ' ') })),
        default: 'call',
      },
      { name: 'reason', label: 'Reason given to the customer', type: 'textarea', required: true },
    ],
    build: (p) => ({ type: 'promise.revised', data: { handover: p.handover, channel: p.channel }, reason: p.reason }),
  },
  {
    id: 'record_decision',
    label: 'Record a decision',
    eventType: 'decision.recorded',
    group: 'customer_side',
    phase: (s) => currentPhase(s),
    describe: 'What was chosen, what was not, and why. So nothing is re‑argued.',
    applies: () => true,
    fields: (s) => [
      { name: 'topic', label: 'Topic', type: 'text', required: true },
      { name: 'chosen', label: 'Chosen', type: 'text', required: true },
      { name: 'alternatives', label: 'Not chosen (comma separated)', type: 'text' },
      { name: 'reason', label: 'Reason', type: 'textarea', required: true },
      {
        name: 'by',
        label: 'Decided by',
        type: 'select',
        options: [
          { value: 'customer', label: 'Customer' },
          { value: 'designer_1', label: 'Designer' },
          { value: 'central_design', label: 'Central Design' },
          { value: 'project_manager', label: 'Project Manager' },
          { value: 'planner', label: 'Planner' },
        ],
        default: 'customer',
      },
    ],
    build: (p, s) => ({
      type: 'decision.recorded',
      data: {
        topic: p.topic,
        chosen: p.chosen,
        alternatives: (p.alternatives || '')
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        reason: p.reason,
        by: p.by,
        phase: currentPhase(s),
        quoteVersion: s.quoteUsed || null,
      },
    }),
  },
  {
    id: 'post_message',
    label: 'Post to the customer’s Space',
    eventType: 'message',
    group: 'conversations',
    phase: (s) => currentPhase(s),
    describe: 'A message in the shared channel. Stored redacted, counted as a touch.',
    applies: () => true,
    fields: (s) => [
      { name: 'text', label: 'Message', type: 'textarea', required: true },
      { name: 'linkedTask', label: 'About which task', type: 'select', options: [{ value: '', label: '·' }, ...taskOpts(pendingAny(s))] },
    ],
    build: (p, s, ctx) => ({
      type: 'message',
      data: { speakerRole: ctx.role, text: p.text, channel: 'google_space', linkedTask: p.linkedTask || null },
    }),
  },
  {
    id: 'send_link',
    label: 'Send a payment link',
    eventType: 'payment.link_sent',
    group: 'payments',
    phase: (s) => currentPhase(s),
    personas: (s, persona) =>
      persona === 'order_desk' || (persona === 'designer' && s.milestones.some((m) => m.id === 'pre_production' && !m.paid)),
    describe: 'The link for the next unpaid tranche. The desk may send any; the designer only the pre‑production one.',
    applies: (s) => (s.milestones.some((m) => !m.paid) ? true : 'everything is collected'),
    fields: (s, persona) => [
      {
        name: 'milestoneId',
        label: 'Tranche',
        type: 'select',
        options: s.milestones
          .filter((m) => !m.paid && (persona !== 'designer' || m.id === 'pre_production'))
          .map((m) => ({ value: m.id, label: `${m.label}${m.linkSentAt ? ` (link sent ${fmtD(m.linkSentAt)})` : ''}` })),
        required: true,
      },
    ],
    build: (p) => ({ type: 'payment.link_sent', data: { milestoneId: p.milestoneId } }),
  },
  {
    id: 'record_payment',
    label: 'Record a payment received',
    eventType: 'payment.received',
    group: 'payments',
    phase: (s) => currentPhase(s),
    personas: (s, persona) => persona === 'order_desk',
    describe: 'Manual receipt when the gateway record is late. Amount defaults to the tranche due. Desk only; audited like any event.',
    applies: (s) => (s.milestones.some((m) => !m.paid) ? true : 'everything is collected'),
    fields: (s) => [
      {
        name: 'milestoneId',
        label: 'Tranche',
        type: 'select',
        options: s.milestones
          .filter((m) => !m.paid)
          .map((m) => ({ value: m.id, label: `${m.label} · ₹${m.amountDue.toLocaleString('en-IN')}` })),
        required: true,
      },
      { name: 'amount', label: 'Amount (₹)', type: 'number', required: true, default: (s.milestones.find((m) => !m.paid) || {}).amountDue },
      { name: 'method', label: 'Method', type: 'text', default: 'Smart Collect IMPS' },
    ],
    build: (p) => ({ type: 'payment.received', data: { milestoneId: p.milestoneId, amount: Number(p.amount), method: p.method || null } }),
  },
  {
    id: 'assign_stakeholder',
    label: 'Assign or change a stakeholder',
    eventType: 'stakeholder.assigned',
    group: 'stakeholders',
    phase: (s) => currentPhase(s),
    describe: 'A person into a role. If the role was held, this is a handoff and needs a reason.',
    applies: () => true,
    fields: (s) => [
      {
        name: 'role',
        label: 'Role',
        type: 'select',
        options: STAKEHOLDER_ROLES.filter((r) => r.group !== 'customer').map((r) => ({
          value: r.id,
          label: `${r.label}${s.stakeholders[r.id] ? ` (now ${s.stakeholders[r.id].name})` : ''}`,
        })),
        required: true,
      },
      { name: 'name', label: 'Person', type: 'text', required: true },
      { name: 'reason', label: 'Reason (required when replacing)', type: 'text' },
    ],
    build: (p, s) => {
      const r = STAKEHOLDER_ROLES.find((x) => x.id === p.role)
      const prev = s.stakeholders[p.role]
      return {
        type: 'stakeholder.assigned',
        data: { group: r.group, role: p.role, name: p.name, ...(prev ? { replaces: prev.name } : {}) },
        reason: p.reason || null,
      }
    },
    validate: (p, s) =>
      s.stakeholders[p.role] && s.stakeholders[p.role].name !== p.name && !p.reason ? 'A handoff needs a reason.' : null,
  },
  {
    id: 'set_status',
    label: 'Put on hold or cancel',
    eventType: 'order.status_set',
    group: 'back_office',
    phase: (s) => currentPhase(s),
    personas: (s, persona) => persona === 'order_desk',
    describe: 'Explicit status. Everything else about status is derived from tasks.',
    applies: () => true,
    fields: () => [
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        options: [
          { value: 'on_hold', label: 'On Hold' },
          { value: 'cancelled', label: 'Cancelled' },
        ],
        required: true,
      },
      { name: 'reason', label: 'Reason', type: 'textarea', required: true },
    ],
    build: (p) => ({ type: 'order.status_set', data: { status: p.status }, reason: p.reason }),
  },
  {
    id: 'raise_escalation',
    label: 'Raise an escalation',
    eventType: 'escalation.raised',
    group: 'customer_side',
    phase: (s) => currentPhase(s),
    describe: 'Level sets the owner and the clock: L1 one day, L2 two, L3 three.',
    applies: () => true,
    fields: () => [
      {
        name: 'level',
        label: 'Level',
        type: 'select',
        options: Object.values(ESCALATION_LEVELS).map((l) => ({ value: l.id, label: l.label })),
        default: 'L1',
        required: true,
      },
      { name: 'about', label: 'About', type: 'textarea', required: true },
      {
        name: 'owner',
        label: 'Owner role',
        type: 'select',
        options: [
          { value: 'project_manager', label: 'Project Manager' },
          { value: 'community_manager', label: 'Community Manager' },
          { value: 'designer_1', label: 'Designer' },
          { value: 'order_desk', label: 'Order Desk' },
        ],
        default: 'project_manager',
      },
    ],
    build: (p, s) => ({
      type: 'escalation.raised',
      data: { id: `ES${s.escalations.length + 1}`, level: p.level, about: p.about, owner: p.owner },
    }),
  },
  {
    id: 'resolve_escalation',
    label: 'Resolve an escalation',
    eventType: 'escalation.resolved',
    group: 'customer_side',
    phase: (s) => currentPhase(s),
    describe: 'What was agreed with the customer.',
    applies: (s) => (s.escalations.some((x) => !x.resolvedAt) ? true : 'no open escalation'),
    fields: (s) => [
      {
        name: 'id',
        label: 'Escalation',
        type: 'select',
        options: s.escalations.filter((x) => !x.resolvedAt).map((x) => ({ value: x.id, label: `${x.id} · ${x.level} · ${x.about}` })),
        required: true,
      },
      { name: 'resolution', label: 'Resolution', type: 'textarea', required: true },
    ],
    build: (p) => ({ type: 'escalation.resolved', data: { id: p.id, resolution: p.resolution } }),
  },
  {
    id: 'clear_notification',
    label: 'Clear a notification',
    eventType: 'notification.cleared',
    group: 'conversations',
    phase: (s) => currentPhase(s),
    describe: 'For example: the customer has joined the Space.',
    applies: (s) => (s.notifications.some((n) => !n.clearedAt) ? true : 'nothing open'),
    fields: (s) => [
      {
        name: 'code',
        label: 'Notification',
        type: 'select',
        options: s.notifications.filter((n) => !n.clearedAt).map((n) => ({ value: n.code, label: n.text })),
        required: true,
      },
    ],
    build: (p) => ({ type: 'notification.cleared', data: { code: p.code } }),
  },
  {
    id: 'tag_order',
    label: 'Tag the home',
    eventType: 'order.tagged',
    group: 'customer_side',
    phase: (s) => currentPhase(s),
    describe: 'Controlled tags only. Free text is not a tag.',
    applies: () => true,
    fields: (s) => [
      {
        name: 'tags',
        label: 'Tags',
        type: 'multi',
        options: Object.entries(ORDER_TAGS).map(([v, l]) => ({ value: v, label: l })),
        default: s.tags,
      },
    ],
    build: (p, s) => ({
      type: 'order.tagged',
      data: { tags: (p.tags || []).filter((t) => !s.tags.includes(t)), remove: s.tags.filter((t) => !(p.tags || []).includes(t)) },
    }),
  },
  {
    id: 'set_date_driver',
    label: 'Set why the date matters',
    eventType: 'order.date_driver_set',
    group: 'customer_side',
    phase: (s) => currentPhase(s),
    describe: 'The customer’s own deadline and what it is. Drives priority and the slack shown everywhere.',
    // the customer sets their own date until the home books; from then it is agreed, and only the team moves it
    applies: (s, persona) => (persona === 'customer' && s.bookedAt ? 'agreed when you booked: ask your team to move it' : true),
    validate: (p, s) => moveInProblem(p, s),
    fields: (s) => [
      {
        name: 'kind',
        label: 'What',
        type: 'select',
        options: Object.entries(DATE_DRIVER_KINDS).map(([v, l]) => ({ value: v, label: l })),
        default: s.dateDriver ? s.dateDriver.kind : 'move_in',
        required: true,
      },
      { name: 'by', label: 'By', type: 'date', default: s.dateDriver && s.dateDriver.by ? isoDate(s.dateDriver.by) : '' },
      { name: 'note', label: 'Note', type: 'text', default: s.dateDriver ? s.dateDriver.note || '' : '' },
    ],
    build: (p) => ({ type: 'order.date_driver_set', data: { kind: p.kind, by: p.by || null, note: p.note || null } }),
  },
  {
    id: 'set_constraints',
    label: 'Set how the site can be worked',
    eventType: 'site.constraints_set',
    group: 'customer_side',
    phase: (s) => currentPhase(s),
    describe: 'Occupancy, society permission, days and hours, curfew, parking, storage, blackout dates.',
    applies: () => true,
    fields: (s) => {
      const c = s.constraints || {}
      return [
        {
          name: 'occupied',
          label: 'Occupied while we work',
          type: 'select',
          options: [
            { value: 'false', label: 'vacant' },
            { value: 'true', label: 'occupied' },
          ],
          default: String(!!c.occupied),
        },
        { name: 'societyPermission', label: 'Society permission', type: 'text', default: c.societyPermission || '' },
        { name: 'workDays', label: 'Work days', type: 'text', default: c.workDays || 'Mon to Sat' },
        { name: 'workHours', label: 'Work hours', type: 'text', default: c.workHours || '9:00 to 18:00' },
        { name: 'noiseCurfew', label: 'Noise curfew', type: 'text', default: c.noiseCurfew || '' },
        { name: 'parking', label: 'Parking and access', type: 'text', default: c.parking || '' },
        { name: 'materialsStorage', label: 'Materials storage', type: 'text', default: c.materialsStorage || '' },
        { name: 'blackoutDates', label: 'No‑work dates (comma separated)', type: 'text', default: (c.blackoutDates || []).join(', ') },
      ]
    },
    build: (p) => ({
      type: 'site.constraints_set',
      data: {
        occupied: p.occupied === 'true',
        societyPermission: p.societyPermission || null,
        workDays: p.workDays || null,
        workHours: p.workHours || null,
        noiseCurfew: p.noiseCurfew || null,
        parking: p.parking || null,
        materialsStorage: p.materialsStorage || null,
        blackoutDates: (p.blackoutDates || '')
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
      },
    }),
  },
  // ---- what the customer may do on their own page. Persona 'customer' only; each appends as actor customer.
  {
    id: 'customer_approve_snags',
    label: 'Approve the fixed snags',
    eventType: 'snag.status',
    group: 'snags',
    phase: () => 'installation',
    personas: (s, persona) => persona === 'customer',
    describe: 'You confirm the snags sent to you are fixed to your satisfaction.',
    applies: (s) => (s.snags.some((x) => x.approval === 'sent') ? true : 'nothing sent for your approval'),
    fields: (s) => [
      {
        name: 'snagId',
        label: 'Snag',
        type: 'select',
        options: s.snags
          .filter((x) => x.approval === 'sent')
          .map((x) => ({ value: x.id, label: `${x.id} · ${x.room} · ${x.product}: ${x.type}` })),
        required: true,
      },
      {
        name: 'approval',
        label: 'Your verdict',
        type: 'select',
        options: [
          { value: 'approved', label: 'Fixed, approved' },
          { value: 'rejected', label: 'Not fixed yet' },
        ],
        default: 'approved',
        required: true,
      },
    ],
    build: (p) => ({
      type: 'snag.status',
      data: { snagId: p.snagId, approval: p.approval, ...(p.approval === 'approved' ? { status: 'closed' } : {}) },
    }),
  },
  {
    id: 'customer_accept_deck',
    label: 'Accept the material and process deck',
    eventType: 'design.material_deck_accepted',
    group: 'customer_side',
    phase: (s) => currentPhase(s),
    personas: (s, persona) => persona === 'customer',
    describe: 'You accept the materials, finishes and the way we will build and install.',
    applies: (s) =>
      s.tasks.design_3d_quote_finalisation.actual && !s.materialDeckAcceptedAt
        ? true
        : s.materialDeckAcceptedAt
          ? 'already accepted'
          : 'not yet shared',
    fields: () => [
      {
        name: 'confirm',
        label: 'I have read the deck and accept it',
        type: 'select',
        options: [{ value: 'yes', label: 'Yes' }],
        required: true,
      },
    ],
    build: () => ({ type: 'design.material_deck_accepted', data: {} }),
  },
  {
    id: 'customer_pay',
    label: 'Pay',
    eventType: 'payment.received',
    group: 'customer_side',
    phase: (s) => currentPhase(s),
    personas: (s, persona) => persona === 'customer',
    describe: 'Pays the next milestone. In the sandbox it is a test payment: no money moves.',
    applies: (s) => (s.milestones.some((m) => !m.paid) ? true : 'nothing is due'),
    fields: (s) => {
      const m = s.milestones.find((x) => !x.paid)
      return [
        { name: 'milestoneId', label: 'For', type: 'select', options: m ? [{ value: m.id, label: m.label }] : [], required: true },
        { name: 'amount', label: 'Amount', type: 'text', required: true, default: m ? String(m.amountDue) : '' },
        {
          name: 'method',
          label: 'How',
          type: 'select',
          options: ['UPI', 'Card', 'Net banking'].map((x) => ({ value: x, label: x })),
          required: true,
        },
      ]
    },
    build: (p) => ({
      type: 'payment.received',
      data: { milestoneId: p.milestoneId, amount: Math.round(Number(p.amount) || 0), method: `${p.method} (test)`, by: 'customer' },
    }),
  },
  {
    id: 'customer_confirm_slot',
    label: 'Confirm a time that suits you',
    eventType: 'customer.touch_planned',
    group: 'customer_side',
    phase: (s) => currentPhase(s),
    personas: (s, persona) => persona === 'customer',
    describe: 'Tell us when to call or visit. It becomes the next contact on both sides.',
    applies: (s) => (s.tasks.handover.actual ? 'handed over' : true),
    fields: () => [
      { name: 'at', label: 'When', type: 'datetime', required: true },
      { name: 'about', label: 'About', type: 'text', required: true, default: 'A call about my home' },
    ],
    build: (p) => ({ type: 'customer.touch_planned', data: { at: p.at, about: p.about, byRole: 'customer' } }),
  },
  {
    id: 'customer_message',
    label: 'Message your team',
    eventType: 'message',
    group: 'conversations',
    phase: (s) => currentPhase(s),
    personas: (s, persona) => persona === 'customer',
    describe: 'Goes to the same shared record your team reads.',
    applies: () => true,
    fields: () => [{ name: 'text', label: 'Message', type: 'textarea', required: true }],
    build: (p) => ({ type: 'message', data: { speakerRole: 'customer', text: p.text, channel: 'customer_page' } }),
  },
  {
    id: 'snooze_action',
    label: 'Snooze an ask with a reason',
    eventType: 'action.snoozed',
    group: 'plan_dates',
    phase: (s) => currentPhase(s),
    anyRole: true,
    describe: 'Puts one of the system’s asks off until a date. The queue hides it until then; the ledger keeps the reason.',
    applies: (s) => (s.actions.length ? true : 'nothing asked'),
    fields: (s) => [
      {
        name: 'obligationId',
        label: 'Ask',
        type: 'select',
        options: s.actions.map((a) => ({ value: a.obligationId, label: a.title })),
        required: true,
      },
      { name: 'until', label: 'Until', type: 'date', required: true },
      { name: 'reason', label: 'Reason', type: 'textarea', required: true },
    ],
    build: (p) => ({ type: 'action.snoozed', data: { obligationId: p.obligationId, until: p.until }, reason: p.reason }),
  },
  // ---- the field: what the project manager records from the site. These name their personas; that list is the rule.
  {
    id: 'log_visit',
    label: 'Site visit',
    eventType: 'site.visit',
    group: 'installation',
    phase: (s) => currentPhase(s),
    personas: (s, p) => FIELD_PERSONAS.includes(p),
    describe: 'You reached the site for a purpose and took photos. Your location is checked against the site.',
    applies: (s) => (s.bookedAt ? true : 'not booked yet'),
    fields: (s) => [
      {
        name: 'purpose',
        label: 'Visit for',
        type: 'select',
        options: Object.entries(VISIT_PURPOSES).map(([v, l]) => ({ value: v, label: l })),
        required: true,
      },
      {
        name: 'serviceId',
        label: 'Whose work',
        type: 'select',
        options: s.services.map((sv) => ({ value: sv.id, label: `${sv.label}${sv.vendor ? ` · ${sv.vendor}` : ''}` })),
        showWhen: { purpose: 'service_check' },
        required: true,
      },
      {
        name: 'passed',
        label: 'Outcome',
        type: 'select',
        options: [
          { value: 'yes', label: 'Work passed' },
          { value: 'no', label: 'Send back for redo' },
        ],
        showWhen: { purpose: 'service_check' },
        required: true,
        cta: true,
      },
      {
        name: 'stage',
        label: 'Which visit',
        type: 'select',
        options: [
          { value: 'start', label: 'Day 1' },
          { value: 'mid', label: 'Mid‑way' },
          { value: 'end', label: 'Finishing' },
        ],
        showWhen: { purpose: 'install_visit' },
        required: true,
      },
      {
        name: 'allReceived',
        label: 'Outcome',
        type: 'select',
        options: [
          { value: 'yes', label: 'All received' },
          { value: 'no', label: 'Items short' },
        ],
        showWhen: { purpose: 'receive_delivery' },
        required: true,
        cta: true,
      },
      {
        name: 'approved',
        label: 'Outcome',
        type: 'select',
        options: [
          { value: 'yes', label: 'Approve the work' },
          { value: 'no', label: 'Snags remain' },
        ],
        showWhen: { purpose: 'final_check' },
        required: true,
        cta: true,
      },
      { name: 'photos', label: 'Photos', type: 'photos', default: 0, required: true },
      { name: 'note', label: 'Note', type: 'text' },
      { name: 'geo', label: 'Location', type: 'geo', required: true },
    ],
    build: (p) => ({
      type: 'site.visit',
      data: {
        purpose: p.purpose,
        serviceId: p.serviceId || null,
        passed: p.passed ? p.passed === 'yes' : null,
        stage: p.stage || null,
        allReceived: p.allReceived ? p.allReceived === 'yes' : null,
        approved: p.approved ? p.approved === 'yes' : null,
        photos: Number(p.photos) || 0,
        photoIds: p.photoIds || [],
        note: p.note || null,
        geo: p.geo || null,
      },
    }),
  },
  {
    id: 'upload_photos',
    label: 'Photos',
    eventType: 'photos.uploaded',
    group: 'installation',
    phase: (s) => currentPhase(s),
    personas: (s, p) => FIELD_PERSONAS.includes(p),
    describe: 'Photos of a stage of the work, kept on the home.',
    applies: (s) => (s.bookedAt ? true : 'not booked yet'),
    fields: () => [
      {
        name: 'kind',
        label: 'Photos of',
        type: 'select',
        options: Object.entries(PHOTO_KINDS).map(([v, l]) => ({ value: v, label: l })),
        required: true,
      },
      { name: 'count', label: 'Photos', type: 'photos', default: 0, required: true },
      { name: 'note', label: 'Note', type: 'text' },
    ],
    build: (p) => ({
      type: 'photos.uploaded',
      data: { kind: p.kind, count: Number(p.count) || 0, photoIds: p.photoIds || [], note: p.note || null },
    }),
  },
  {
    id: 'raise_items',
    label: 'Missing or damaged items',
    eventType: 'items.requested',
    group: 'installation',
    phase: (s) => currentPhase(s),
    personas: (s, p) => FIELD_PERSONAS.includes(p),
    describe: 'A missing, damaged or extra item, at module and panel level, raised from the site so a reorder can start.',
    applies: (s) => (s.tasks.ready_to_produce.actual ? true : 'only after the design is final'),
    fields: (s) => {
      const bill = billFor(s)
      const modules = bill ? bill.lines.filter((l) => l.kind === 'module') : []
      return [
        {
          name: 'type',
          label: 'What happened',
          type: 'select',
          options: Object.entries(ITEM_REQUEST_TYPES).map(([v, l]) => ({ value: v, label: l })),
          required: true,
        },
        {
          name: 'moduleId',
          label: 'Module',
          type: 'select',
          options: modules.map((l) => ({ value: l.id, label: `${l.id} · ${l.room} · ${l.label.replace(/,.*$/, '')}` })),
          required: true,
        },
        { name: 'part', label: 'Panel or part', type: 'select', options: PANEL_PARTS.map((x) => ({ value: x, label: x })), required: true },
        { name: 'qty', label: 'How many', type: 'number', default: 1, required: true },
        { name: 'note', label: 'Note', type: 'text' },
      ]
    },
    build: (p, s) => ({
      type: 'items.requested',
      data: {
        id: `IR-${s.itemRequests.length + 1}`,
        type: p.type,
        moduleId: p.moduleId,
        part: p.part,
        qty: Number(p.qty) || 1,
        note: p.note || null,
      },
    }),
  },
  {
    id: 'rate_party',
    label: 'Rate the work',
    eventType: 'vendor.rated',
    group: 'installation',
    phase: () => 'installation',
    personas: (s, p) => FIELD_PERSONAS.includes(p),
    describe: 'A rating for the crew or a vendor whose work is finished on this home.',
    applies: (s) => (s.tasks.installation.actual ? true : 'only after installation'),
    fields: (s) => [
      {
        name: 'party',
        label: 'Who',
        type: 'select',
        options: ratedParties(s).map((x) => ({ value: x.serviceId ? `svc:${x.serviceId}` : x.party, label: x.label })),
        required: true,
      },
      {
        name: 'stars',
        label: 'Rating',
        type: 'select',
        options: [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${'★'.repeat(n)}` })),
        required: true,
      },
      { name: 'note', label: 'Note', type: 'text' },
    ],
    build: (p, s) => {
      const x = ratedParties(s).find((y) => (y.serviceId ? `svc:${y.serviceId}` : y.party) === p.party) || {
        party: p.party,
        label: p.party,
        serviceId: null,
      }
      return {
        type: 'vendor.rated',
        data: { party: x.party, partyLabel: x.label, serviceId: x.serviceId, stars: Number(p.stars), note: p.note || null },
      }
    },
  },
  {
    id: 'notify_customer',
    label: 'Inform the customer',
    eventType: 'customer.notified',
    group: 'customer_side',
    phase: (s) => currentPhase(s),
    personas: (s, p) => FIELD_PERSONAS.includes(p),
    describe: 'The customer told at a milestone: delivery date, installation start, handover date.',
    applies: (s) => (s.bookedAt ? true : 'not booked yet'),
    fields: () => [
      {
        name: 'milestone',
        label: 'About',
        type: 'select',
        options: Object.entries(CUSTOMER_MILESTONES).map(([v, l]) => ({ value: v, label: l })),
        required: true,
      },
      {
        name: 'channel',
        label: 'How',
        type: 'select',
        options: [
          { value: 'call', label: 'Call' },
          { value: 'message', label: 'Message' },
        ],
        default: 'call',
        required: true,
      },
      { name: 'note', label: 'Note', type: 'text' },
    ],
    build: (p) => ({ type: 'customer.notified', data: { milestone: p.milestone, channel: p.channel, note: p.note || null } }),
  },
  {
    id: 'confirm_coordination',
    label: 'Coordination',
    eventType: 'coordination.confirmed',
    group: 'dispatch',
    phase: (s) => currentPhase(s),
    personas: (s, p) => FIELD_PERSONAS.includes(p),
    describe: 'Something arranged from the desk, not the site: delivery and crew, a vendor date, society passes, keys.',
    applies: (s) => (s.bookedAt ? true : 'not booked yet'),
    fields: () => [
      {
        name: 'what',
        label: 'Confirmed',
        type: 'select',
        options: Object.entries(COORDINATION_ITEMS).map(([v, l]) => ({ value: v, label: l })),
        required: true,
      },
      { name: 'note', label: 'Note', type: 'text' },
    ],
    build: (p) => ({ type: 'coordination.confirmed', data: { what: p.what, note: p.note || null } }),
  },
  {
    id: 'handover_complete',
    label: 'Handover',
    eventType: 'handover.completed',
    group: 'installation',
    phase: () => 'installation',
    personas: (s, p) => FIELD_PERSONAS.includes(p),
    describe: 'Closes the handover on site: the OTP the customer received, the gift given, photos. Completes the handover task.',
    applies: (s) =>
      s.tasks.installation_quality_check.actual ? (s.handoverDone ? 'handover already closed' : true) : 'only after the quality check',
    fields: () => [
      { name: 'otp', label: 'OTP from the customer', type: 'text', required: true },
      {
        name: 'gift',
        label: 'Gift given',
        type: 'select',
        options: [
          { value: 'yes', label: 'Yes' },
          { value: 'no', label: 'No' },
        ],
        default: 'yes',
        required: true,
      },
      { name: 'photos', label: 'Photos', type: 'photos', default: 0, required: true },
      { name: 'geo', label: 'Location', type: 'geo', required: true },
    ],
    validate: (p) => (/^\d{6}$/.test(String(p.otp || '').trim()) ? null : 'The OTP is 6 digits'),
    build: (p) => ({
      type: 'handover.completed',
      data: { otp: true, gift: p.gift === 'yes', photos: Number(p.photos) || 0, photoIds: p.photoIds || [], geo: p.geo || null },
    }),
  },
  // ---- the central teams: the system proposed, a person verifies
  {
    id: 'confirm_proposal',
    label: 'Confirm the proposal',
    eventType: 'proposal.confirmed',
    group: 'production',
    phase: (s) => currentPhase(s),
    personas: (s, p) => ['control_tower', 'hds', 'planner', 'installation_manager'].includes(p),
    describe: 'Accepts what the system proposed. The assignment follows.',
    applies: (s, p, params) => {
      if (params && params.id) {
        const x = s.proposals.find((y) => y.id === params.id)
        return x && x.status === 'pending' && teamMay(p, x) ? true : 'that proposal is not yours to decide, or is already decided'
      }
      return s.proposals.some((x) => x.status === 'pending' && teamMay(p, x)) ? true : 'nothing waiting on you here'
    },
    fields: (s, p) => [
      {
        name: 'id',
        label: 'Proposal',
        type: 'select',
        options: s.proposals
          .filter((x) => x.status === 'pending' && teamMay(p, x))
          .map((x) => ({ value: x.id, label: `${x.kind}: ${x.label}` })),
        required: true,
      },
    ],
    build: (p) => ({ type: 'proposal.confirmed', data: { id: p.id } }),
  },
  {
    id: 'change_proposal',
    label: 'Change the proposal',
    eventType: 'proposal.changed',
    group: 'production',
    phase: (s) => currentPhase(s),
    personas: (s, p) => ['control_tower', 'hds', 'planner', 'installation_manager'].includes(p),
    describe: 'Overrides what the system proposed, with the reason. The assignment follows the change.',
    applies: (s, p, params) => {
      if (params && params.id) {
        const x = s.proposals.find((y) => y.id === params.id)
        return x && x.status === 'pending' && teamMay(p, x) ? true : 'that proposal is not yours to decide, or is already decided'
      }
      return s.proposals.some((x) => x.status === 'pending' && teamMay(p, x)) ? true : 'nothing waiting on you here'
    },
    fields: (s, p, params) => {
      const pend = s.proposals.filter((x) => x.status === 'pending' && teamMay(p, x))
      const cur = pend.find((x) => x.id === (params && params.id)) || pend[0]
      const opts = !cur
        ? []
        : cur.kind === 'factory'
          ? FACTORIES.map((f) => ({ value: f.id, label: f.label }))
          : cur.kind === 'vendor'
            ? VENDORS.filter((v) => {
                const sv = s.services.find((y) => y.id === cur.serviceId)
                return !sv || v.kind === sv.kind
              }).map((v) => ({ value: v.label, label: v.label }))
            : []
      return [
        {
          name: 'id',
          label: 'Proposal',
          type: 'select',
          options: pend.map((x) => ({ value: x.id, label: `${x.kind}: ${x.label}` })),
          required: true,
        },
        cur && cur.kind === 'slot'
          ? { name: 'value', label: 'New date', type: 'date', required: true }
          : { name: 'value', label: 'Instead', type: 'select', options: opts.filter((o) => !cur || o.value !== cur.value), required: true },
        { name: 'reason', label: 'Why', type: 'text', required: true },
      ]
    },
    build: (p) => ({
      type: 'proposal.changed',
      data: { id: p.id, value: p.value, label: (FACTORIES.find((f) => f.id === p.value) || {}).label || p.value, reason: p.reason },
    }),
  },
  // ---- the vendor's side of a work order, on the vendor app (16 Oct 2026); the firm acts on its own work orders only
  {
    id: 'wo_accept',
    label: 'Accept the work order',
    eventType: 'work_order.accepted',
    group: 'installation',
    phase: (s) => currentPhase(s),
    personas: (s, p) => p === 'vendor',
    describe: 'The firm takes the job: the work, the scope, the amount and the dates on the purchase order.',
    applies: (s, persona, p) => (woOpen(s, 'raised', p).length ? true : 'no work order waiting to be accepted'),
    fields: (s, persona, p) => [woPick(s, ['raised'], p)],
    build: (p) => ({ type: 'work_order.accepted', data: { id: p.id } }),
  },
  {
    id: 'wo_crew',
    label: 'Name the crew',
    eventType: 'work_order.crew_assigned',
    group: 'installation',
    phase: (s) => currentPhase(s),
    personas: (s, p) => p === 'vendor',
    describe: 'Who the firm sends to the site, and who leads them. The PM and the customer see the names.',
    applies: (s, persona, p) => (woOpen(s, ['accepted', 'crew', 'scheduled'], p).length ? true : 'no accepted work order'),
    fields: (s, persona, p) => [
      woPick(s, ['accepted', 'crew', 'scheduled'], p),
      { name: 'lead', label: 'Who leads the crew', type: 'text', required: true },
      { name: 'crew', label: 'The others (comma separated)', type: 'text' },
    ],
    build: (p) => {
      const others = String(p.crew || '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
      return { type: 'work_order.crew_assigned', data: { id: p.id, lead: p.lead, crew: [p.lead, ...others] } }
    },
  },
  {
    id: 'wo_schedule',
    label: 'Confirm the start date',
    eventType: 'work_order.scheduled',
    group: 'installation',
    phase: (s) => currentPhase(s),
    personas: (s, p) => p === 'vendor',
    describe: 'The day the crew starts at the site. A site service’s window moves with it.',
    applies: (s, persona, p) => (woOpen(s, ['accepted', 'crew', 'scheduled'], p).length ? true : 'no work order to date'),
    fields: (s, persona, p) => {
      const w = woOne(s, p)
      return [
        woPick(s, ['accepted', 'crew', 'scheduled'], p),
        { name: 'from', label: 'Start on', type: 'date', required: true, default: w && w.from ? isoDate(w.from) : isoDate(addDays(s.today, 2)) },
      ]
    },
    validate: (p, s) => (p.from && startOfDay(new Date(`${p.from}T09:00:00`)) < startOfDay(s.today) ? 'The start can’t be before today.' : null),
    build: (p) => ({ type: 'work_order.scheduled', data: { id: p.id, from: p.from } }),
  },
  {
    id: 'wo_day',
    label: 'Log a day at the site',
    eventType: 'work_order.day_logged',
    group: 'installation',
    phase: (s) => currentPhase(s),
    personas: (s, p) => p === 'vendor',
    describe: 'The crew checked in at the site: the day’s photos and what was done. Your location is checked against the site. The first day starts the work; after a redo, the first day starts the redo.',
    applies: (s, persona, p) => (woOpen(s, ['accepted', 'crew', 'scheduled', 'on_site', 'redo'], p).length ? true : 'no work order to work on'),
    fields: (s, persona, p) => [
      woPick(s, ['accepted', 'crew', 'scheduled', 'on_site', 'redo'], p),
      { name: 'done', label: 'What was done today', type: 'text', required: true },
      { name: 'photos', label: 'Photos', type: 'photos', default: 0, required: true },
      { name: 'geo', label: 'Location', type: 'geo', required: true },
    ],
    build: (p) => ({
      type: 'work_order.day_logged',
      data: { id: p.id, done: p.done || null, note: p.done || null, photos: Number(p.photos) || 0, photoIds: p.photoIds || [], geo: p.geo || null },
    }),
  },
  {
    id: 'wo_done',
    label: 'The work is done',
    eventType: 'work_order.completed',
    group: 'installation',
    phase: (s) => currentPhase(s),
    personas: (s, p) => p === 'vendor',
    describe: 'The firm says the work is finished, with photos of it. The PM checks it on site; the payment follows a pass.',
    applies: (s, persona, p) => {
      const w = woOne(s, p) || woOpen(s, 'on_site', p)[0]
      if (!w || w.stage !== 'on_site') return 'no work going on to finish'
      // the crew can't finish with a part still to fit (wherever it is) or a snag still open on it
      const left = (w.tasks || []).filter((t) => t.kind === 'item' || t.who === 'vendor')
      return left.length ? `first: ${left.map((t) => t.what).join('; ')}` : true
    },
    fields: (s, persona, p) => [
      woPick(s, ['on_site'], p),
      { name: 'photos', label: 'Photos of the finished work', type: 'photos', default: 0, required: true },
      { name: 'note', label: 'Note for the PM', type: 'text' },
      { name: 'geo', label: 'Location', type: 'geo', required: true },
    ],
    build: (p) => ({ type: 'work_order.completed', data: { id: p.id, photos: Number(p.photos) || 0, photoIds: p.photoIds || [], note: p.note || null } }),
  },
  {
    id: 'wo_snag_fixed',
    label: 'Snag fixed',
    eventType: 'snag.status',
    group: 'installation',
    phase: () => 'installation',
    personas: (s, p) => p === 'vendor',
    describe: 'The crew fixed a snag the PM raised. The PM and the customer close it.',
    applies: (s) => (s.snags.some((x) => x.status === 'open') ? true : 'no open snag'),
    fields: (s) => [
      {
        name: 'snagId',
        label: 'Snag',
        type: 'select',
        options: s.snags.filter((x) => x.status === 'open').map((x) => ({ value: x.id, label: `${x.id} · ${x.product} · ${x.type}` })),
        required: true,
      },
      { name: 'photos', label: 'Photos', type: 'photos', default: 0, required: true },
      { name: 'note', label: 'Note', type: 'text' },
    ],
    build: (p) => ({ type: 'snag.status', data: { snagId: p.snagId, status: 'fixed', photos: Number(p.photos) || 0, note: p.note || null } }),
  },
  {
    id: 'wo_item_fitted',
    label: 'Replacement part fitted',
    eventType: 'items.status',
    group: 'installation',
    phase: () => 'installation',
    personas: (s, p) => p === 'vendor' || FIELD_PERSONAS.includes(p),
    describe: 'A part raised from site has arrived and the crew has fitted it.',
    applies: (s) => (s.itemRequests.some((x) => x.status === 'at_site') ? true : 'no replacement part at the site'),
    fields: (s) => [
      {
        name: 'id',
        label: 'Part',
        type: 'select',
        options: s.itemRequests
          .filter((x) => x.status === 'at_site')
          .map((x) => ({ value: x.id, label: `${x.id} · ${x.qty} × ${x.part}${x.moduleId ? ` (${x.moduleId})` : ''}` })),
        required: true,
      },
      { name: 'photos', label: 'Photos', type: 'photos', default: 0, required: true },
    ],
    build: (p) => ({ type: 'items.status', data: { id: p.id, status: 'fitted', photos: Number(p.photos) || 0 } }),
  },
  {
    id: 'wo_dispatch',
    label: 'Dispatched to the site',
    eventType: 'vendor.dispatched',
    group: 'installation',
    phase: (s) => currentPhase(s),
    personas: (s, p) => p === 'vendor',
    describe: 'A supplier has sent a direct-ship item to the site, and says when it arrives.',
    applies: (s) => (Object.values(s.vendorItems).some((x) => !x.dispatchedAt) ? true : 'nothing waiting to be sent'),
    fields: (s) => [
      {
        name: 'itemId',
        label: 'Item',
        type: 'select',
        options: Object.values(s.vendorItems)
          .filter((x) => !x.dispatchedAt)
          .map((x) => ({ value: x.itemId, label: `${x.itemId.replace(/_/g, ' and ')}${x.ref ? ` · ${x.ref}` : ''}` })),
        required: true,
      },
      { name: 'eta', label: 'Arrives on', type: 'date', required: true },
    ],
    build: (p) => ({ type: 'vendor.dispatched', data: { itemId: p.itemId, eta: p.eta } }),
  },
  // ---- the PM's side: sign off the crew's work (a site service is checked with a site visit), and where a part is
  {
    id: 'wo_check',
    label: 'Sign off the crew’s work',
    eventType: 'work_order.checked',
    group: 'installation',
    phase: () => 'installation',
    personas: (s, p) => FIELD_PERSONAS.includes(p),
    describe: 'The PM checks the firm’s finished work on site. A pass pays the firm what the work order says; a redo goes back to the crew with what to fix.',
    applies: (s, persona, p) => (woOpen(s, 'completed', p).some((w) => !w.serviceId) ? true : 'no finished work waiting for a sign-off'),
    fields: (s, persona, p) => [
      { ...woPick(s, ['completed'], p), options: woOpen(s, 'completed', p).filter((w) => !w.serviceId).map(woOption) },
      {
        name: 'passed',
        label: 'Outcome',
        type: 'select',
        options: [
          { value: 'yes', label: 'Sign off, pay the crew' },
          { value: 'no', label: 'Send back for redo' },
        ],
        required: true,
        cta: true,
      },
      { name: 'photos', label: 'Photos', type: 'photos', default: 0, required: true },
      { name: 'note', label: 'What to redo, or a note', type: 'text' },
      { name: 'geo', label: 'Location', type: 'geo', required: true },
    ],
    validate: (p) => (p.passed === 'no' && !p.note ? 'Say what the crew has to redo.' : null),
    build: (p) => ({
      type: 'work_order.checked',
      data: { id: p.id, passed: p.passed !== 'no', note: p.note || null, photos: Number(p.photos) || 0, photoIds: p.photoIds || [], geo: p.geo || null },
    }),
  },
  {
    id: 'item_status',
    label: 'Where a replacement part is',
    eventType: 'items.status',
    group: 'installation',
    phase: (s) => currentPhase(s),
    personas: (s, p) => ['planner', 'order_desk', 'project_manager', 'installation_manager'].includes(p),
    describe: 'A part raised from site, followed until the crew fits it: being remade, on its way, at the site.',
    applies: (s) => (s.itemRequests.some((x) => x.status !== 'fitted') ? true : 'no part waiting'),
    fields: (s) => [
      {
        name: 'id',
        label: 'Part',
        type: 'select',
        options: s.itemRequests.filter((x) => x.status !== 'fitted').map((x) => ({ value: x.id, label: `${x.id} · ${x.qty} × ${x.part}` })),
        required: true,
      },
      {
        name: 'status',
        label: 'Now',
        type: 'select',
        options: ['remaking', 'dispatched', 'at_site'].map((v) => ({ value: v, label: ITEM_STATUSES[v] })),
        required: true,
      },
      { name: 'eta', label: 'At the site by', type: 'date' },
      { name: 'note', label: 'Note', type: 'text' },
    ],
    build: (p) => ({ type: 'items.status', data: { id: p.id, status: p.status, eta: p.eta || null, note: p.note || null } }),
  },
]
export const EDIT_BY_ID = Object.fromEntries(EDIT_ACTIONS.map((a) => [a.id, a]))

// Read only on the surface: what systems write. Shown with the owner so nobody looks for an edit button.
export const SYSTEM_OWNED = [
  { label: 'Customer, lead, booking, sales roles', system: 'salesforce' },
  { label: 'Design versions, quote versions, 2D and 3D, BOM versions, factory files', system: 'spacecraft' },
  { label: 'BOM of record, purchase orders, material availability, procurement', system: 'sap' },
  { label: 'Payment receipts (the desk may record one manually when the gateway record is late)', system: 'gateway' },
  { label: 'Transcripts, persona, expectation changes, commitments heard', system: 'asr' },
]

// The rule, evaluated: for this persona on this home right now, which actions are open and why the rest are not.
export function allowedEdits(persona, s, params) {
  return EDIT_ACTIONS.map((a) => {
    const group = typeof a.group === 'function' ? a.group(s, params) : a.group
    const phase = a.phase(s, params)
    let ok = true,
      reason = null
    if (a.personas && !a.personas(s, persona)) {
      ok = false
      reason = `Not open to ${persona.replace('_', ' ')}`
    } else if (a.personas) {
      /* the action names its personas; that list is the rule */
    } else if (!a.anyRole) {
      const v = visibility(persona, group)
      if (v === 'H') {
        ok = false
        reason = `${group.replace('_', ' ')} is hidden for ${persona.replace('_', ' ')}`
      } else if (v !== 'E') {
        ok = false
        reason = `${persona.replace('_', ' ')} may view ${group.replace('_', ' ')}, not edit it`
      } else if (!canEdit(persona, group, phase)) {
        ok = false
        reason = `${group.replace('_', ' ')} is editable in ${(EDIT_PHASES[group] || []).join(', ')}; this home is in ${phase}`
      }
    }
    if (ok) {
      const ap = a.applies(s, persona, params)
      if (ap !== true) {
        ok = false
        reason = ap
      }
    }
    return { action: a, group, phase, ok, reason }
  })
}
export function checkEdit(persona, actionId, s, params) {
  const r = allowedEdits(persona, s, params).find((x) => x.action.id === actionId)
  return r || { ok: false, reason: 'unknown action' }
}

// Which action answers which obligation, and how to prefill it.
export const OBLIGATION_ACTIONS = {
  pm_site_readiness: { action: 'update_readiness' },
  desk_measurement_gate: { action: 'send_link', prefill: () => ({ milestoneId: 'a1' }) },
  desk_dispatch_gate: { action: 'send_link', prefill: () => ({ milestoneId: 'balance' }) },
  pm_kom_before_production: { action: 'schedule_meeting', prefill: () => ({ kind: 'kom' }) },
  pm_iqc_after_install: { action: 'schedule_meeting', prefill: () => ({ kind: 'iqc' }) },
  pm_snags_for_approval: {
    action: 'snag_status',
    prefill: (s) => ({ snagId: (s.snags.find((x) => x.approval === 'not_sent') || {}).id, approval: 'sent' }),
  },
  pm_handover_reason: { action: 'set_expected', prefill: (s) => ({ taskId: 'handover', expected: isoDate(s.handover.expected) }) },
  record_reasons: { action: 'record_reason', prefill: (s) => ({ taskId: (s.delayLedger.unexplained[0] || {}).taskId }) },
  record_reasons_im: { action: 'record_reason', prefill: (s) => ({ taskId: (s.delayLedger.unexplained[0] || {}).taskId }) },
  designer_final_qc: null,
  designer_pre_production_link: { action: 'send_link', prefill: () => ({ milestoneId: 'pre_production' }) },
  cm_google_space: { action: 'clear_notification', prefill: () => ({ code: 'google_space_not_joined' }) },
  owner_tell_customer: { action: 'revise_promise' },
  owner_next_touch: { action: 'plan_touch' },
  escalation_response: { action: 'resolve_escalation', prefill: (s) => ({ id: (s.escalations.find((x) => !x.resolvedAt) || {}).id }) },
}

// Timeline ↔ Roster. Timeline owns the plan; Roster's ledger speaks the OMS task vocabulary. This is
// the one place that translates: Timeline's tasks into Roster's (with the steps Roster tracks inside
// each, at a fixed offset), and Roster's actual dates back into Timeline's forward pass.

// Timeline task → the Roster tasks it stands for, each with its day offset from the Timeline date.
export const TL_TO_ROSTER = {
  booking: [['order_booked', 0]],
  measurement: [['site_measurement', 0]],
  space_planning: [['space_planning_done', 0]],
  design_final: [['design_3d_quote_finalisation', 0], ['first_cut_qc_upload', 1], ['first_cut_qc_approval', 2]],
  design_payment: [['design_finalize_payment_milestone', 0]],
  masking: [['site_masking', 0]],
  final_qc: [['final_design_qc_uploaded', -1], ['drawings_quality_check', 0]],
  scope_approval: [['scope_of_work_approval', 0]],
  r2p: [['design_sign_off', -2], ['works_contract_sign_off', -1], ['ready_to_produce', 0]],
  files_review: [['factory_assigned', -2], ['received_files', -1], ['reviewed_files', 0]],
  production_start: [['production_start', 0], ['kom_task', 1], ['t2_updated_date', 2], ['hds_phase1_start', 3], ['hds_phase1_end', 5]],
  produced: [['produced', 0], ['procured', 0]],
  balance: [['dispatch_payment_milestone', 0]],
  dispatch: [['dispatch', 0]],
  delivery: [['deliver_at_site', 0]],
  segregation: [['segregation', 0]],
  carcass: [['carcass_assembly', 0]],
  // the installation's own steps are dated with it: inside the installation week, never past it (PD, 15 Oct 2026)
  modular_done: [['shutter_assembly', 0], ['hds_phase2_start', 0], ['hds_phase2_end', 0], ['installation', 0]],
  iqc: [['installation_quality_check', 0]],
  ready_handover: [['ready_for_handover', 0]],
  handover: [['handover', 0]],
}
// Roster tasks that run beside the main line rather than on it.
const PARALLEL = new Set(['kom_task', 't2_updated_date', 'hds_phase1_start', 'hds_phase1_end', 'procured'])
const plus = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }

// A Timeline plan → the plan of record on Roster: one plan.set with every Roster task's planned date.
// The date is the plan's earliest (the forward schedule from booking); latest stays in Timeline as slack.
export function planToRoster(plan) {
  const byId = Object.fromEntries(plan.tasks.map((t) => [t.id, t]))
  const out = []
  for (const [tl, list] of Object.entries(TL_TO_ROSTER)) {
    const t = byId[tl]
    if (!t || !t.earliest) continue
    // a step still to do is never planned before the plan's today, or Roster would count it late from the start
    for (const [id, off] of list) {
      const day = plus(t.earliest.slice(0, 10), off)
      out.push({ id, planned: !t.done && plan.today && day < plan.today ? plan.today : day })
    }
  }
  // the main line never runs backwards
  let last = null
  for (const t of out) {
    if (PARALLEL.has(t.id)) continue
    if (last && t.planned < last) t.planned = last
    last = t.planned
  }
  const handover = (out.find((t) => t.id === 'handover') || {}).planned || null
  // replacement parts for a delivery that came short: Roster has no task for them, so the plan carries their date
  const rp = byId.replacement
  const replacement = rp ? { found: rp.foundOn || null, due: rp.earliest.slice(0, 10), fitted: rp.done ? rp.actual : null } : null
  return { tasks: out, handover, tier: plan.tier, window: plan.window ? plan.window.days : null, earliestMoveIn: plan.earliestMoveIn, moveIn: plan.moveIn || null, replacement }
}
// Roster's derived home → Timeline's actuals: the date each Timeline task was really done.
export function actualsFromRoster(state) {
  const out = {}
  const tasks = Object.fromEntries((state.taskList || []).map((t) => [t.id, t]))
  for (const [tl, list] of Object.entries(TL_TO_ROSTER)) {
    const main = list.find(([, off]) => off === 0) || list[list.length - 1]
    const t = tasks[main[0]]
    if (t && t.actual) out[tl] = String(t.actual).slice(0, 10)
  }
  return out
}

// A part that came damaged or missing (Roster's delivery shortfall, or an item the PM raised from site): the day it was
// found, and the day the shortfall was closed, once it is. The plan fits the new parts within a week of finding them.
export function replacementFromRoster(state) {
  const day = (x) => (x ? String(x).slice(0, 10) : null)
  const shortfalls = state.shortfalls || []
  const open = shortfalls.filter((x) => !x.resolvedAt)
  const raised = (state.itemRequests || []).filter((x) => x.status === 'raised')
  // the shortfall decides when there is one (items raised from site have no closing event of their own)
  const found = [...(shortfalls.length ? (open.length ? open : shortfalls) : raised)].map((x) => day(x.at)).filter(Boolean).sort()[0]
  if (!found) return null
  const closed = shortfalls.length && !open.length ? day(shortfalls[shortfalls.length - 1].resolvedAt) : null
  return { found, fitted: closed }
}

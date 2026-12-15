// Roster's adopted context file can ask Timeline for float before a step that keeps slipping. Timeline
// owns the plan, so it applies the float to its own durations, for Roster homes, and says where it came
// from. The Roster task the lesson names → the Timeline duration that ends at it.
export const FLOAT_KEY = {
  site_measurement: 'measurement',
  space_planning_done: 'spacePlanning',
  design_3d_quote_finalisation: 'designFinalisation',
  site_masking: 'masking',
  final_design_qc_uploaded: 'finalQc',
  drawings_quality_check: 'finalQc',
  ready_to_produce: 'signoff',
  reviewed_files: 'filesReview',
  production_start: 'productionStart',
  produced: 'factoryDays',
  dispatch: 'dispatchAfterProduced',
  deliver_at_site: 'transit',
  segregation: 'segregation',
  carcass_assembly: 'installBase',
  installation: 'installBase',
  installation_quality_check: 'iqc',
  ready_for_handover: 'snags',
  handover: 'handover',
}

export function withContext(assumptions, ctx) {
  const float = ctx && ctx.guidance && ctx.guidance.timelineFloat
  if (!float) return { assumptions, applied: [], version: ctx ? ctx.version : null }
  const values = { ...assumptions.values }
  const applied = []
  for (const [task, days] of Object.entries(float)) {
    const key = FLOAT_KEY[task]
    if (!key || !values[key] || typeof values[key].value !== 'number') continue
    values[key] = { ...values[key], value: values[key].value + days, note: `${values[key].note ? `${values[key].note}. ` : ''}+${days} days of float from Roster context v${ctx.version}` }
    applied.push({ task, key, days, label: values[key].label })
  }
  return { assumptions: { ...assumptions, values }, applied, version: ctx.version }
}

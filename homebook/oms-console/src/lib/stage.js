// The stage of a home, one definition for every surface. Homes filters, the Overview, Analysis and
// Prediction all read this, so a count on one page is the same count on the next.
export const STAGE_LABEL = {
  booked: 'OB, not measured',
  design: 'Design',
  production: 'Production',
  installation: 'Installation',
  pre_ob: 'Before booking',
  after: 'After handover',
}
export const STAGE_OPTIONS = [
  ['booked', 'OB, not measured'],
  ['design', 'Design'],
  ['production', 'Production'],
  ['installation', 'Installation'],
]
export function stageOf(s) {
  if (s.chapter === 'build') return s.tasks.deliver_at_site.actual ? 'installation' : 'production'
  if (s.chapter === 'design') return s.tasks.site_measurement.actual ? 'design' : 'booked'
  return s.chapter
}

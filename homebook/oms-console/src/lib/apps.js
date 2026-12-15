// The apps that write to Roster's ledger. Every event is attributed to one of them: by the source the
// service stored it with, or, for the generated baseline, by the actor that wrote it. One registry for
// the trail on a home, the Flow page and the service's counts.
export const APPS = {
  website: { label: 'Website', short: 'Web', hue: '#0f766e', does: 'estimate and lead' },
  salesforce: { label: 'Salesforce', short: 'SF', hue: '#0369a1', does: 'customer, lead, booking' },
  recorder: { label: 'Conversation Recorder', short: 'Rec', hue: '#6d28d9', does: 'sessions and calls, what was heard' },
  spacecraft: { label: 'SpaceCraft', short: 'SC', hue: '#284180', does: 'design, quote and BOM versions' },
  timeline: { label: 'Timeline', short: 'TL', hue: '#b45309', does: 'the plan of record and the promise' },
  orderwise: { label: 'OrderWise core', short: 'OW', hue: '#475569', does: 'task dates, payments, team, factory' },
  sap: { label: 'SAP', short: 'SAP', hue: '#1d4ed8', does: 'material, purchase orders' },
  rules: { label: 'Roster rules', short: 'Rules', hue: '#be185d', does: 'proposals: factory, slot, vendor' },
  planning: { label: 'Roster Planning', short: 'Plan', hue: '#9d174d', does: 'Control Tower and HDS decisions' },
  insitepro: { label: 'InsitePro', short: 'IP', hue: '#c2410c', does: 'site visits, photos, items, handover' },
  vendor: { label: 'Vendor portal', short: 'Vnd', hue: '#a16207', does: 'vendor dates, start of work' },
  customer: { label: 'Customer', short: 'Cust', hue: '#0e7490', does: 'messages, feedback, sign‑off' },
  roster: { label: 'Roster', short: 'Ros', hue: '#334155', does: 'notifications, touches, the record' },
}
export const APP_ORDER = [
  'website',
  'salesforce',
  'recorder',
  'spacecraft',
  'timeline',
  'orderwise',
  'sap',
  'rules',
  'planning',
  'insitepro',
  'vendor',
  'customer',
  'roster',
]

const SOURCE_APP = {
  'core-sync': 'orderwise',
  orderwise: 'orderwise',
  gateway: 'orderwise',
  api: 'roster',
  app: 'roster',
  'customer-page': 'customer',
  'vendor-portal': 'vendor',
}
const SYS_APP = {
  salesforce: 'salesforce',
  asr: 'recorder',
  spacecraft: 'spacecraft',
  timeline: 'timeline',
  gateway: 'orderwise',
  sap: 'sap',
  rules: 'rules',
  oms: 'roster',
  orderwise: 'orderwise',
  website: 'website',
  vendor: 'vendor',
}
const ROLE_APP = {
  project_manager: 'insitepro',
  site_inspector: 'insitepro',
  installation_manager: 'insitepro',
  measurement_executive: 'insitepro',
  control_tower: 'planning',
  hds: 'planning',
  iron_man: 'salesforce',
  sales_champ: 'salesforce',
  inside_sales: 'salesforce',
  pre_sales: 'salesforce',
  captain: 'salesforce',
  sales_manager: 'salesforce',
}
export const appForSource = (src) => (APPS[src] ? src : SOURCE_APP[src] || 'roster')
// Which app wrote this event.
export function appOf(e) {
  const a = e.actor || {}
  if (a.app) return appForSource(a.app)
  if (a.kind === 'customer') return 'customer'
  if (a.kind === 'system') return SYS_APP[a.ref] || 'roster'
  return ROLE_APP[a.ref] || 'orderwise'
}

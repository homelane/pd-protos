// Semantic model v1: vocabulary. The words the platform, the consoles and the
// AI are allowed to use. Every term here comes from OrderWise (see the field
// inventory) or from the industry reference; anything invented is tagged
// [ASSUMED]. This file is canonical; Semantic-Model-v1.md mirrors it.
// Imports are single line on purpose: the preview build strips them with sed.

export const MODEL_TODAY = '2026-09-12'

export const SYSTEMS = {
  salesforce: { id: 'salesforce', label: 'Salesforce', owns: 'customer, lead, opportunity, order booking, showrooms' },
  spacecraft: {
    id: 'spacecraft',
    label: 'SpaceCraft Pro',
    owns: 'the design tool: the measured space, the catalogue (modules composed of materials, finishes, hardware, accessories, appliances, services, each with a price basis and input materials), the design versions that place modules in rooms, and everything generated from them: quotes and price versions, 2D and 3D, BOM versions, factory files',
  },
  sap: { id: 'sap', label: 'SAP', owns: 'sales order, materials, purchase orders, stock, plant, finance' },
  oms: { id: 'oms', label: 'OMS', owns: 'the journey: tasks, milestones, gates, stakeholders, conversations' },
  gateway: { id: 'gateway', label: 'Payment gateway', owns: 'payment records' },
  asr: {
    id: 'asr',
    label: 'Voice capture (ASR)',
    owns: 'redacted transcripts of every session where the customer and our people speak, in person or on a call, across the whole journey; and what is extracted from them: persona, decisions, expectation changes, commitments heard, mood',
  },
}

export const BRAND_IDS = ['homelane', 'designcafe']

// Chapters are the customer's view. Phases are OrderWise's Plan view.
export const CHAPTERS = [
  { id: 'pre_ob', label: 'Before we met', phases: ['pre_ob'] },
  { id: 'design', label: 'Designing the home', phases: ['design'] },
  { id: 'build', label: 'Building and installing', phases: ['production', 'installation'] },
  { id: 'after', label: 'After handover', phases: [] },
]

export const PHASES = [
  { id: 'pre_ob', label: 'Pre order booking', plan: false },
  { id: 'design', label: 'Design', plan: true },
  { id: 'production', label: 'Production', plan: true },
  { id: 'installation', label: 'Installation', plan: true },
]

// Tasks, in sequence, from the Plan tab of the installed order plus the pre‑OB
// events from History. `after` is the predecessor used for delay cascading.
// `trigger`: system (set when a condition is met), human (owning role marks it),
// gate (system, but only once its gate clears). `owner` is a stakeholder role.
export const TASKS = [
  // pre‑OB, the journey as told on 12 Sep 2026
  { id: 'lead_received', phase: 'pre_ob', label: 'Lead received', owner: 'pre_sales', trigger: 'system', after: null },
  { id: 'contacted', phase: 'pre_ob', label: 'Contacted by inside sales', owner: 'inside_sales', trigger: 'human', after: 'lead_received' },
  { id: 'appointment_booked', phase: 'pre_ob', label: 'Appointment booked', owner: 'sales_champ', trigger: 'human', after: 'contacted' },
  {
    id: 'ec_visit',
    phase: 'pre_ob',
    label: 'Experience Centre visit',
    owner: 'designer_1',
    trigger: 'human',
    after: 'appointment_booked',
    presence: true,
  },
  {
    id: 'design_session',
    phase: 'pre_ob',
    label: 'Design session in SpaceCraft',
    owner: 'designer_1',
    trigger: 'human',
    after: 'ec_visit',
    presence: true,
  },
  { id: 'quote_sent', phase: 'pre_ob', label: 'First quote emailed', owner: 'designer_1', trigger: 'system', after: 'design_session' },
  {
    id: 'alignment',
    phase: 'pre_ob',
    label: 'Alignment sessions',
    owner: 'designer_1',
    trigger: 'human',
    after: 'quote_sent',
    presence: true,
  },
  { id: 'order_booked', phase: 'pre_ob', label: 'Order booked', owner: 'iron_man', trigger: 'system', after: 'alignment' },
  // Design
  {
    id: 'site_measurement',
    phase: 'design',
    label: 'Site Measurement',
    owner: 'designer_1',
    trigger: 'human',
    after: 'order_booked',
    presence: true,
  },
  {
    id: 'space_planning_done',
    phase: 'design',
    label: 'Space Planning Done',
    owner: 'designer_1',
    trigger: 'human',
    after: 'site_measurement',
  },
  {
    id: 'design_3d_quote_finalisation',
    phase: 'design',
    label: '3D Design and Quote Finalisation',
    owner: 'designer_1',
    trigger: 'human',
    after: 'space_planning_done',
    presence: true,
  },
  {
    id: 'first_cut_qc_upload',
    phase: 'design',
    label: 'First Cut QC Upload',
    owner: 'designer_1',
    trigger: 'system',
    after: 'design_3d_quote_finalisation',
  },
  {
    id: 'first_cut_qc_approval',
    phase: 'design',
    label: 'First Cut QC Approval',
    owner: 'design_qc',
    trigger: 'human',
    after: 'first_cut_qc_upload',
  },
  {
    id: 'design_finalize_payment_milestone',
    phase: 'design',
    label: 'Design Finalize Payment Milestone',
    owner: 'order_desk',
    trigger: 'gate',
    after: 'first_cut_qc_approval',
  },
  {
    id: 'site_masking',
    phase: 'design',
    label: 'Site Masking',
    owner: 'designer_1',
    trigger: 'human',
    after: 'design_finalize_payment_milestone',
  },
  {
    id: 'final_design_qc_uploaded',
    phase: 'design',
    label: 'Final Design QC Uploaded',
    owner: 'designer_1',
    trigger: 'system',
    after: 'site_masking',
  },
  {
    id: 'drawings_quality_check',
    phase: 'design',
    label: 'Drawings Quality Check',
    owner: 'design_qc',
    trigger: 'human',
    after: 'final_design_qc_uploaded',
  },
  {
    id: 'scope_of_work_approval',
    phase: 'design',
    label: 'Scope of Work Approval',
    owner: 'project_manager',
    trigger: 'human',
    after: 'drawings_quality_check',
  },
  {
    id: 'design_sign_off',
    phase: 'design',
    label: 'Design Sign‑off',
    owner: 'designer_1',
    trigger: 'human',
    after: 'scope_of_work_approval',
    presence: true,
  },
  {
    id: 'works_contract_sign_off',
    phase: 'design',
    label: 'Works Contract Sign Off',
    owner: 'customer',
    trigger: 'human',
    after: 'design_sign_off',
  },
  { id: 'ready_to_produce', phase: 'design', label: 'Ready to Produce', owner: 'oms', trigger: 'gate', after: 'works_contract_sign_off' },
  // Production
  { id: 'factory_assigned', phase: 'production', label: 'Factory Assigned', owner: 'planner', trigger: 'human', after: 'ready_to_produce' },
  { id: 'received_files', phase: 'production', label: 'Received Files', owner: 'spacecraft', trigger: 'system', after: 'factory_assigned' },
  {
    id: 'reviewed_files',
    phase: 'production',
    label: 'Reviewed Files',
    owner: 'factory_reviewer',
    trigger: 'human',
    after: 'received_files',
  },
  { id: 'production_start', phase: 'production', label: 'Production Start', owner: 'planner', trigger: 'gate', after: 'reviewed_files' },
  { id: 'kom_task', phase: 'production', label: 'KOM Task', owner: 'project_manager', trigger: 'human', after: 'production_start' },
  { id: 't2_updated_date', phase: 'production', label: 'T2 Updated Date', owner: 'planner', trigger: 'human', after: 'production_start' },
  {
    id: 'hds_phase1_start',
    phase: 'production',
    label: 'HDS Phase 1 Start',
    owner: 'project_manager',
    trigger: 'human',
    after: 'production_start',
  },
  {
    id: 'hds_phase1_end',
    phase: 'production',
    label: 'HDS Phase 1 End',
    owner: 'project_manager',
    trigger: 'human',
    after: 'hds_phase1_start',
  },
  { id: 'produced', phase: 'production', label: 'Produced', owner: 'planner', trigger: 'system', after: 'production_start' },
  { id: 'procured', phase: 'production', label: 'Procured', owner: 'planner', trigger: 'system', after: 'production_start' },
  {
    id: 'dispatch_payment_milestone',
    phase: 'production',
    label: 'Dispatch Payment Milestone',
    owner: 'order_desk',
    trigger: 'gate',
    after: 'produced',
  },
  {
    id: 'dispatch',
    phase: 'production',
    label: 'Dispatch',
    owner: 'installation_manager',
    trigger: 'gate',
    after: 'dispatch_payment_milestone',
  },
  { id: 'deliver_at_site', phase: 'production', label: 'Deliver At Site', owner: 'delivery_manager', trigger: 'human', after: 'dispatch' },
  // Installation
  { id: 'segregation', phase: 'installation', label: 'Segregation', owner: 'project_manager', trigger: 'human', after: 'deliver_at_site' },
  {
    id: 'carcass_assembly',
    phase: 'installation',
    label: 'Carcass Assembly',
    owner: 'project_manager',
    trigger: 'human',
    after: 'segregation',
  },
  {
    id: 'shutter_assembly',
    phase: 'installation',
    label: 'Shutter Assembly',
    owner: 'project_manager',
    trigger: 'human',
    after: 'carcass_assembly',
  },
  {
    id: 'hds_phase2_start',
    phase: 'installation',
    label: 'HDS Phase 2 Start',
    owner: 'project_manager',
    trigger: 'human',
    after: 'shutter_assembly',
  },
  {
    id: 'hds_phase2_end',
    phase: 'installation',
    label: 'HDS Phase 2 End',
    owner: 'project_manager',
    trigger: 'human',
    after: 'hds_phase2_start',
  },
  { id: 'installation', phase: 'installation', label: 'Installation', owner: 'project_manager', trigger: 'human', after: 'hds_phase2_end' },
  {
    id: 'installation_quality_check',
    phase: 'installation',
    label: 'Installation Quality Check',
    owner: 'install_qc',
    trigger: 'human',
    after: 'installation',
  },
  {
    id: 'ready_for_handover',
    phase: 'installation',
    label: 'Ready for Handover',
    owner: 'project_manager',
    trigger: 'gate',
    after: 'installation_quality_check',
  },
  {
    id: 'handover',
    phase: 'installation',
    label: 'Handover',
    owner: 'project_manager',
    trigger: 'human',
    after: 'ready_for_handover',
    presence: true,
  },
]
export const TASK_BY_ID = Object.fromEntries(TASKS.map((t) => [t.id, t]))
export const TASK_INDEX = Object.fromEntries(TASKS.map((t, i) => [t.id, i]))
export const PHASE_LAST_TASK = {
  pre_ob: 'order_booked',
  design: 'ready_to_produce',
  production: 'deliver_at_site',
  installation: 'handover',
}

// Order status ladder. Observed values marked; the rest are derived names
// [ASSUMED] until the Status dropdown is captured.
export const ORDER_STATUSES = [
  { id: 'lead', label: 'Lead', observed: false },
  { id: 'order_booked', label: 'Order Booked', observed: true, byTask: 'order_booked' },
  { id: 'design_in_progress', label: 'Design In Progress', observed: false, byTask: 'site_measurement' },
  { id: 'design_signed_off', label: 'Design Signed Off', observed: false, byTask: 'design_sign_off' },
  { id: 'r2p_done', label: 'R2P Done', observed: true, byTask: 'ready_to_produce' },
  { id: 'in_production', label: 'In Production', observed: false, byTask: 'production_start' },
  { id: 'dispatched', label: 'Dispatched', observed: true, byTask: 'dispatch' },
  { id: 'delivered_at_site', label: 'Delivered At Site', observed: true, byTask: 'deliver_at_site' },
  { id: 'installed', label: 'Installed', observed: true, byTask: 'installation' },
  { id: 'handed_over', label: 'Handed Over', observed: false, byTask: 'handover' },
  { id: 'on_hold', label: 'On Hold', observed: true, explicit: true },
  { id: 'cancelled', label: 'Cancelled', observed: true, explicit: true },
]
export const STATUS_BY_ID = Object.fromEntries(ORDER_STATUSES.map((s) => [s.id, s]))

// Stakeholder roles, exactly as OrderWise groups them, plus the system and
// customer actors and three roles seen in History but not on the Stakeholders card.
export const STAKEHOLDER_ROLES = [
  { id: 'iron_man', group: 'sales', label: 'Iron Man' },
  { id: 'captain', group: 'sales', label: 'Captain' },
  { id: 'sales_manager', group: 'sales', label: 'Sales Manager' },
  { id: 'pre_sales', group: 'sales', label: 'Pre‑Sales Owner' },
  { id: 'inside_sales', group: 'sales', label: 'Inside Sales' },
  { id: 'sales_champ', group: 'sales', label: 'Sales Champ' },
  { id: 'central_design', group: 'design', label: 'Central Design' },
  { id: 'designer_1', group: 'design', label: 'Designer 1' },
  { id: 'designer_2', group: 'design', label: 'Designer 2' },
  { id: 'community_manager', group: 'design', label: 'Community Manager' },
  { id: 'design_manager', group: 'design', label: 'Design Manager' },
  { id: 'mmt', group: 'design', label: 'MMT' },
  { id: 'design_qc', group: 'design', label: 'Design QC' },
  { id: 'measurement_executive', group: 'design', label: 'Measurement Executive' },
  { id: 'project_manager', group: 'delivery', label: 'Project Manager' },
  { id: 'installation_manager', group: 'delivery', label: 'Installation Manager' },
  { id: 'delivery_manager', group: 'delivery', label: 'Delivery Manager' },
  { id: 'csr', group: 'delivery', label: 'CSR' },
  { id: 'install_qc', group: 'delivery', label: 'Install QC' },
  { id: 'site_inspector', group: 'delivery', label: 'Site Inspector' },
  { id: 'planner', group: 'factory', label: 'Planner' },
  { id: 'factory_reviewer', group: 'factory', label: 'Factory Reviewer' },
  { id: 'order_desk', group: 'ops', label: 'Order Desk' },
  { id: 'control_tower', group: 'ops', label: 'Control Tower' },
  { id: 'hds', group: 'ops', label: 'HDS' },
  { id: 'customer', group: 'customer', label: 'Customer' },
]
export const ROLE_BY_ID = Object.fromEntries(STAKEHOLDER_ROLES.map((r) => [r.id, r]))

// App personas. What a logged in person is, for scope and permissions.
export const PERSONAS = [
  { id: 'leadership', label: 'Leadership', scope: 'all' },
  { id: 'city_head', label: 'City head', scope: 'city' },
  { id: 'order_desk', label: 'Order Desk', scope: 'all' },
  { id: 'control_tower', label: 'Control Tower', scope: 'all', role: 'control_tower' },
  { id: 'hds', label: 'HDS, site services', scope: 'all', role: 'hds' },
  { id: 'designer', label: 'Designer', scope: 'own', role: 'designer_1' },
  { id: 'community_manager', label: 'Community Manager', scope: 'city', role: 'community_manager' },
  { id: 'planner', label: 'Planner / Factory', scope: 'factory', role: 'planner' },
  { id: 'project_manager', label: 'Project Manager', scope: 'own', role: 'project_manager' },
  { id: 'install_qc', label: 'Install QC', scope: 'city', role: 'install_qc' },
  { id: 'installation_manager', label: 'Installation Manager', scope: 'own', role: 'installation_manager' },
  { id: 'site_inspector', label: 'Site Inspector', scope: 'own', role: 'site_inspector' },
  { id: 'measurement_executive', label: 'Measurement Executive', scope: 'own', role: 'measurement_executive' },
  // a partner firm on its own app (16 Oct 2026): its work orders and nothing else
  { id: 'vendor', label: 'Vendor (partner firm)', scope: 'vendor', role: 'vendor' },
]

// Fulfilment path per scope item. From the industry reference.
export const FULFILMENT_PATHS = {
  make: { id: 'make', label: 'Made in factory', dispatchWith: 'factory' },
  source_stocked: { id: 'source_stocked', label: 'From warehouse stock', dispatchWith: 'factory' },
  source_direct: { id: 'source_direct', label: 'Vendor ships to site', dispatchWith: 'vendor' },
  service: { id: 'service', label: 'Service on site', dispatchWith: null },
  customer_scope: { id: 'customer_scope', label: 'Customer scope', dispatchWith: null },
}

export const ARTEFACT_TYPES = {
  design_version: { id: 'design_version', label: 'Design version (SpaceCraft model)', source: 'spacecraft', role: 'design_model' },
  catalogue_version: { id: 'catalogue_version', label: 'Catalogue version', source: 'spacecraft', role: 'catalogue' },
  quote_version: { id: 'quote_version', label: 'Quote version', source: 'spacecraft', role: 'sales_bom' },
  drawing_set: { id: 'drawing_set', label: '2D drawing set', source: 'spacecraft', role: 'design' },
  bom: { id: 'bom', label: 'BOM version', source: 'spacecraft', role: 'ebom' },
  bom_sap: { id: 'bom_sap', label: 'BOM of record', source: 'sap', role: 'mbom' },
  factory_file: { id: 'factory_file', label: 'Factory file', source: 'spacecraft', role: 'mbom_derived' },
  site_photos: { id: 'site_photos', label: 'Site photos', source: 'person' },
  install_qc_report: { id: 'install_qc_report', label: 'Install QC report', source: 'person' },
  handover_signoff: { id: 'handover_signoff', label: 'Handover sign‑off document', source: 'person' },
  warranty_document: { id: 'warranty_document', label: 'Warranty document', source: 'oms' },
}
export const DRAWING_SETS = ['first_cut_2d', '2d']
export const DRAWING_STATUSES = ['uploaded', 'approved', 'rejected']
export const QUOTE_STATUSES = ['created', 'published', 'emailed']
export const BOM_SOURCES = ['spacecraft', 'manual']
export const FILE_STATUSES = ['success', 'reuploaded', 'accepted', 'does_not_exist']
export const FACTORY_FILE_TYPES = ['cutlist', 'packaging_list', 'mpr', 'cix', 'edge_band', 'beam_saw', 'cutlist_pattern']

export const SNAG_TYPES = ['Silicone application uneven or missing', 'Alignment', 'Damaged', 'Not installed', 'Cleaning']
export const SNAG_STATUSES = ['open', 'fixed', 'closed']
export const SNAG_APPROVAL = ['not_sent', 'sent', 'approved', 'rejected']

export const TIMELINE_TYPES = {
  days_55: { id: 'days_55', label: '55 days' },
  etc: { id: 'etc', label: 'Estimated Timeline Commitment' },
}
// Observed reason text for the flip.
export const TIMELINE_FLIP_REASON = 'Presence of certain categories of products/services in quote'

export const MILESTONE_IDS = ['booking', 'a1', 'a2', 'pre_production', 'balance']

export const MEETING_KINDS = [
  'pre_ob',
  'ec_visit',
  'design_session',
  'alignment',
  'quote_call',
  'measurement',
  'd2_signoff',
  'masking',
  'design_sign_off',
  'kom',
  'check_in',
  'iqc',
  'handover',
  // the whole-journey conversations (Ben-T-3020000010, 16 Oct 2026): calls and site meetings the Recorder and InsitePro file
  'first_call',
  'confirm_call',
  'payment_call',
  'scheduling_call',
  'sign_off',
  'intro_call',
  'delivery_date_call',
  'site_visit',
  'inspection_call',
  'inspection',
  'snag_call',
]
// Session modes the voice stack distinguishes. In person is the site or the Experience Centre.
export const SESSION_MODES = { in_person: 'In person', call: 'Call', video: 'Video call' }

export const QC_REJECTION_REASONS = ['Drawings Missing', 'Quote & Drawing Mismatch']
export const DELAY_REASONS_OBSERVED = [
  'Designs could not be finalised within the scheduled discussions',
  'Quote Updated',
  TIMELINE_FLIP_REASON,
]

export const READINESS_FIELDS = [
  { id: 'customerSow', label: 'Customer SOW (before dispatch)', gate: true },
  { id: 'hlSow', label: 'HL SOW (before dispatch)', gate: true },
  { id: 'keyHandover', label: 'Key handover done', gate: true },
  { id: 'sitePhotos', label: 'Site photos' },
  { id: 'floor', label: 'Floor number' },
  { id: 'lift', label: 'Lift availability' },
  { id: 'liftDims', label: 'Lift dimensions' },
  { id: 'staircase', label: 'Staircase accessibility' },
  { id: 'distanceFt', label: 'Distance vehicle stop to lift or staircase (ft)' },
  { id: 'roadFt', label: 'Access road dimensions (ft)' },
  { id: 'vehicleSize', label: 'Allowed vehicle size' },
  { id: 'workingHours', label: 'Working hours' },
  { id: 'workerAccess', label: 'Access for workers' },
  { id: 'passes', label: 'Passes created' },
  { id: 'water', label: 'Water supply' },
  { id: 'power', label: 'Power supply' },
  { id: 'inspector', label: 'Site inspector', pii: true },
]

// Field groups for permissions, and PII fields the model may never see.
export const FIELD_GROUPS = [
  'identity',
  'contact',
  'requirements',
  'quotes',
  'drawings',
  'design_dates',
  'payments',
  'stakeholders',
  'production',
  'dispatch',
  'installation',
  'snags',
  'plan_dates',
  'conversations',
  'customer_side',
  'back_office',
]
export const PII_FIELDS = [
  'customer.name',
  'customer.phone',
  'customer.altPhone',
  'customer.email',
  'customer.secondaryEmail',
  'customer.pan',
  'customer.gst',
  'site.address',
  'readiness.fields.inspector',
  'stakeholders.*.name',
  'payments.*.bank',
  'payments.*.upi',
  'account.number',
  'description',
  'dateDriver.note',
  'contacts.*.summary',
  'escalations.*.about',
  'decisions.*.reason',
  'feedback.*.comment',
]

// Event vocabulary: what may be appended to the ledger, and by whom.
export const EVENT_TYPES = {
  'order.created': { actors: ['system'], sets: 'customer, order, lead' },
  'lead.contacted': { actors: ['person'], sets: 'task contacted' },
  'meeting.transcribed': {
    actors: ['system'],
    sets: 'a redacted transcript for any session with the customer: kind, mode, participant roles, themes, mood heard, linked task. Speaker roles only, never names',
  },
  'customer.persona_updated': {
    actors: ['system', 'person'],
    sets: 'structured preferences and constraints extracted from transcripts and requirement fields',
  },
  'appointment.booked': { actors: ['person', 'customer'], sets: 'task appointment_booked, the slot' },
  'design.customisation_requested': { actors: ['person'], sets: 'an open request to central design' },
  'design.customisation_decided': { actors: ['person'], sets: 'permissible or not, with reason' },
  'design.material_deck_accepted': { actors: ['customer'], sets: 'customer acceptance of materials and process' },
  'service.ordered': { actors: ['person', 'system'], sets: 'a site service engaged with a vendor' },
  'service.scheduled': { actors: ['person'], sets: 'a site service window' },
  'service.done': { actors: ['person'], sets: 'a site service complete' },
  'procurement.ordered': { actors: ['system'], sets: 'appliances or accessories ordered, stocked or direct' },
  'order.booked': { actors: ['system'], sets: 'value at booking, task order_booked' },
  'order.value_set': { actors: ['system'], sets: 'current order value' },
  'order.status_set': { actors: ['person', 'system'], sets: 'explicit status (on hold, cancelled)' },
  'stakeholder.assigned': { actors: ['system', 'person'], sets: 'a person in a role; with replaces and reason it is a handoff' },
  'scope.set': { actors: ['system'], sets: 'scope items with fulfilment path' },
  'plan.set': { actors: ['system'], sets: 'planned dates, baseline' },
  'plan.expected_set': { actors: ['system', 'person'], sets: 'expected date with source' },
  'task.done': { actors: ['system', 'person', 'customer'], sets: 'actual date' },
  'task.delayed': { actors: ['person'], sets: 'a recorded delay with reason' },
  'timeline.updated': { actors: ['system', 'person'] },
  'design.version': {
    actors: ['system'],
    sets: 'a SpaceCraft design version: rooms with placed modules, each a catalogue module with its finish and dimensions; the catalogue version priced against',
  },
  'quote.version': { actors: ['system'], sets: 'a priced snapshot generated from a design version' },
  'quote.used': { actors: ['person', 'system'] },
  'drawing.version': { actors: ['system'] },
  'drawing.status': { actors: ['person'], sets: 'approved or rejected with reason' },
  'bom.version': { actors: ['system'], sets: 'input materials exploded from a design version at R2P' },
  'bom.synced': { actors: ['system'] },
  'factory_file.synced': { actors: ['system'] },
  'factory.assigned': { actors: ['person'] },
  'material.availability': { actors: ['system'] },
  'po.status': { actors: ['system'], note: '[to confirm] read from SAP' },
  'milestones.set': { actors: ['system'], sets: 'the tranche schedule for this order' },
  'payment.link_sent': { actors: ['person', 'system'] },
  'payment.received': { actors: ['system', 'person'] },
  'readiness.updated': { actors: ['person'] },
  'meeting.scheduled': { actors: ['person', 'system'] },
  'meeting.done': { actors: ['person'] },
  'snag.raised': { actors: ['person'] },
  'snag.status': { actors: ['person'] },
  'notification.raised': { actors: ['system'] },
  'notification.cleared': { actors: ['system', 'person'] },
  message: { actors: ['person', 'customer'], sets: 'a redacted conversation message, optionally with the customer mood heard' },
}

// ---- Ideal‑experience additions, 12 Sep 2026. None of these exist in OrderWise
// today. They describe what the customer's experience needs the OMS to know,
// not what the current tool stores. All tagged [PROPOSED] until ratified.

// The promise. What the customer was told, when, through which channel. Kept
// separately from the plan so drift between the two is visible and owned.
export const PROMISE_CHANNELS = ['call', 'google_space', 'email', 'in_person', 'works_contract']

// Why the date matters to the customer. Drives priority when two homes compete.
// The move-in date of record is the customer's date that matters (dateDriver). Timeline plans the handover this many
// days before it (its moveInBuffer: PD, 14 Oct 2026), so no plan may put the move-in closer to the handover than this.
export const MOVE_IN_AFTER_HANDOVER_DAYS = 3
export const DATE_DRIVER_KINDS = {
  move_in: 'Move in',
  lease_end: 'Lease ends',
  griha_pravesh: 'Griha pravesh',
  festival: 'Festival',
  wedding: 'Wedding',
  possession: 'Possession',
  school: 'School term starts',
  none: 'No fixed date',
}

// Controlled tags. Operational facts about the household or the deal that
// change how the team should behave. Free text is not a tag.
export const ORDER_TAGS = {
  first_home: 'First home',
  kids: 'Children at home',
  elderly: 'Elderly at home',
  wfh: 'Works from home',
  occupied: 'Occupied while we work',
  relocating: 'Relocating to the city',
  lease_ending: 'Lease ending',
  griha_pravesh: 'Ceremony fixed',
  referral: 'Referral',
  channel_partner: 'Channel partner lead',
  repeat: 'Repeat customer',
  abroad: 'Customer abroad',
  customer_civil: 'Customer civil scope',
  watch: 'Leadership watch',
}

// Customer pulse. Five levels, recorded at each contact by the person who spoke
// to the customer, or extracted from a transcript, or mapped from feedback.
export const MOODS = [
  { id: 'delighted', score: 5, label: 'Delighted' },
  { id: 'engaged', score: 4, label: 'Engaged' },
  { id: 'calm', score: 3, label: 'Calm' },
  { id: 'anxious', score: 2, label: 'Anxious' },
  { id: 'frustrated', score: 1, label: 'Frustrated' },
]
export const MOOD_BY_ID = Object.fromEntries(MOODS.map((m) => [m.id, m]))
export const CONTACT_CHANNELS = {
  call: 'Call',
  video: 'Video call',
  visit: 'Site visit',
  google_space: 'Google Space',
  whatsapp: 'WhatsApp',
  app: 'HomeLane app',
  email: 'Email',
  sms: 'SMS',
}
export const CONTACT_PURPOSES = ['schedule', 'update', 'payment', 'approval', 'complaint', 'check_in', 'clarification']
export const MEETING_LABELS = {
  pre_ob: 'Design session',
  ec_visit: 'Experience Centre visit',
  design_session: 'Design session',
  alignment: 'Alignment session',
  quote_call: 'Call after the quote',
  measurement: 'Site measurement',
  masking: 'Site masking',
  d2_signoff: 'Space plan sign‑off',
  design_sign_off: 'Design sign‑off',
  kom: 'Kick‑off meeting',
  check_in: 'Check‑in call',
  iqc: 'Installation quality check',
  handover: 'Handover',
  first_call: 'First call',
  confirm_call: 'Visit confirmation call',
  payment_call: 'Payment call',
  scheduling_call: 'Scheduling call',
  sign_off: 'Design sign-off call',
  intro_call: 'Introduction call',
  delivery_date_call: 'Delivery date call',
  site_visit: 'Customer at site',
  inspection_call: 'Inspection call',
  inspection: 'Customer inspection',
  snag_call: 'Snag call',
}

// Decisions. What was chosen, what was not, and why. So nothing is re‑argued
// and the AI can answer "why laminate" with the customer's own reason.
export const DECISION_BY = ['customer', 'designer_1', 'central_design', 'project_manager', 'planner']

// Escalations. Level sets the owner and the clock.
export const ESCALATION_LEVELS = {
  L1: { id: 'L1', label: 'L1, order owner', slaDays: 1 },
  L2: { id: 'L2', label: 'L2, city head', slaDays: 2 },
  L3: { id: 'L3', label: 'L3, leadership', slaDays: 3 },
}

// Change requests after R2P. Each carries its cost and time so the delay ledger
// can attribute the days to the customer's choice, not to the team.
export const CHANGE_STATUSES = ['requested', 'approved', 'rejected', 'withdrawn']

// Feedback at touchpoints. One score, one comment, at four moments.
export const FEEDBACK_TOUCHPOINTS = {
  design_sign_off: 'Design sign‑off',
  delivery: 'Delivery',
  installation: 'Installation',
  handover: 'Handover',
}

// Scope item states, derived per item so "how is my kitchen" has one answer.
export const SCOPE_STATES = {
  designing: { id: 'designing', label: 'Being designed' },
  designed: { id: 'designed', label: 'Design approved' },
  in_production: { id: 'in_production', label: 'In production', source: 'Ordered', service: 'Vendor engaged' },
  ready: { id: 'ready', label: 'Ready to ship', source: 'In stock', service: 'Scheduled' },
  delivered: { id: 'delivered', label: 'At site' },
  in_transit: { id: 'in_transit', label: 'On its way', source: 'On its way from the vendor' },
  installed: { id: 'installed', label: 'Installed', service: 'Done' },
  snagged: { id: 'snagged', label: 'Snags open' },
  complete: { id: 'complete', label: 'Complete' },
  customer: { id: 'customer', label: 'Customer scope' },
}

// Site constraints: how the home can be worked in. Set once, read by every
// scheduler and every crew.
export const SITE_CONSTRAINT_FIELDS = [
  'occupied',
  'societyPermission',
  'workDays',
  'workHours',
  'noiseCurfew',
  'parking',
  'materialsStorage',
  'pets',
  'blackoutDates',
]

// Reasons. Why a task slipped, as a vocabulary with attribution: who absorbs the
// days. Recorded by a person from a dropdown, or deduced by the system where the
// evidence is unambiguous. Ratified like the rest of the vocabulary. [PROPOSED]
export const REASON_FAMILIES = {
  customer: {
    id: 'customer',
    label: 'Customer',
    attribution: 'customer',
    children: {
      payment_held: 'Payment held',
      site_not_ready: 'Site not ready',
      change_of_mind: 'Change of mind',
      unreachable: 'Unreachable',
      own_vendor_late: 'Own vendor late',
    },
  },
  design: {
    id: 'design',
    label: 'Design',
    attribution: 'us',
    children: {
      qc_rejection: 'QC rejection',
      quote_drawing_mismatch: 'Quote and drawing mismatch',
      customisation_pending: 'Customisation pending',
      designer_capacity: 'Designer capacity',
      scope_unrevised: 'Scope changed, design not revised',
      tool_mismatch: 'SketchUp and SpaceCraft not superimposed',
      measurement_error: 'Measurement error found at masking',
    },
  },
  factory: {
    id: 'factory',
    label: 'Factory',
    attribution: 'us',
    children: {
      material_shortfall: 'Material shortfall',
      slot_moved: 'Slot moved',
      damage_in_production: 'Damage in production',
      file_error: 'File error',
    },
  },
  supply: {
    id: 'supply',
    label: 'Supply',
    attribution: 'vendor',
    children: {
      vendor_late: 'Vendor late',
      direct_ship_missing: 'Direct‑ship item missing',
      warehouse_leg: 'Warehouse leg',
      short_shipment: 'Items missing on delivery',
      service_redo: 'Site service failed inspection, redone',
      transit_damage: 'Damaged in transit',
      paint_quality: 'Inferior paint by the vendor',
    },
  },
  site: {
    id: 'site',
    label: 'Site',
    attribution: 'us',
    children: {
      access_society: 'Access or society',
      damage_transit_site: 'Damage in transit or on site',
      crew_availability: 'Crew availability',
      sequence_broken: 'Work done out of sequence',
      coordination_gap: 'Ceiling done, material waited',
      installer_error: 'Installer error on site',
    },
  },
  process: {
    id: 'process',
    label: 'Our process',
    attribution: 'us',
    children: {
      handoff: 'Handoff',
      no_next_touch: 'No next touch planned',
      not_told: 'Customer not told',
      data_error: 'Data error',
      other: 'Other',
    },
  },
}
export const REASONS = Object.fromEntries(
  Object.values(REASON_FAMILIES).flatMap((f) =>
    Object.entries(f.children).map(([k, label]) => [
      `${f.id}.${k}`,
      { id: `${f.id}.${k}`, family: f.id, familyLabel: f.label, label, attribution: f.attribution },
    ])
  )
)
export const ATTRIBUTIONS = { customer: 'Customer', us: 'Us', vendor: 'Vendor', unexplained: 'Unexplained' }
// Legacy free‑text reasons already on the ledger, mapped to the vocabulary.
export const LEGACY_REASON_MAP = [
  [/edge band|shade short|board short|laminate short|shortfall/i, 'factory.material_shortfall'],
  [/truck|transporter|vehicle/i, 'supply.warehouse_leg'],
  [/could not be finalised/i, 'design.designer_capacity'],
  [/quote.*mismatch|mismatch/i, 'design.quote_drawing_mismatch'],
  [/painting|civil|site not ready|keys|readiness/i, 'customer.site_not_ready'],
  [/balance unpaid|unpaid|payment/i, 'customer.payment_held'],
  [/vendor/i, 'supply.vendor_late'],
  [/material/i, 'factory.material_shortfall'],
  [/factory slot|slot/i, 'factory.slot_moved'],
  [/quote updated/i, 'process.other'],
]
// Site sequencing rules. Construction principles every home follows; the derivation
// checks each home against them and a violation is an issue with a reason. [PROPOSED]
export const SITE_RULES = [
  {
    id: 'electrical_before_ceiling',
    label: 'Electrical rough‑in before the false ceiling',
    before: { kind: 'service', id: 'electrical' },
    after: { kind: 'service', id: 'false_ceiling', at: 'start' },
    why: 'Conduits and light points must be inside the grid before boards go up; retrofitting cuts finished work.',
  },
  {
    id: 'ceiling_before_delivery',
    label: 'False ceiling done and inspected before modular material is delivered (and so before installation)',
    before: { kind: 'service', id: 'false_ceiling' },
    after: { kind: 'task', id: 'deliver_at_site' },
    why: 'Boxes on site during ceiling work get damaged, dusted and moved; delivery waits for the inspection.',
  },
  {
    id: 'civil_before_painting',
    label: 'Civil and plaster complete before painting',
    before: { kind: 'customer_task', id: 'civil' },
    after: { kind: 'service', id: 'painting', at: 'start' },
    why: 'Paint on unfinished plaster fails.',
  },
  {
    id: 'ceiling_before_painting',
    label: 'False ceiling before painting',
    before: { kind: 'service', id: 'false_ceiling' },
    after: { kind: 'service', id: 'painting', at: 'start' },
    why: 'The ceiling is painted with the walls; doing it later means a second painter visit.',
  },
  {
    id: 'painting_after_installation',
    label: 'Painting after the modular installation',
    before: { kind: 'task', id: 'installation' },
    after: { kind: 'service', id: 'painting', at: 'start' },
    why: 'Walls are finished around the fitted units; painting before them means masking and a second visit.',
  },
  {
    id: 'fixtures_after_painting',
    label: 'Light fixtures and fans after painting',
    before: { kind: 'service', id: 'painting' },
    after: { kind: 'service', id: 'fixtures', at: 'start' },
    why: 'Fixtures fitted before paint get masked badly or splattered.',
  },
  {
    id: 'granite_after_carcass',
    label: 'Granite laid after the base carcasses are up',
    before: { kind: 'task', id: 'carcass_assembly' },
    after: { kind: 'customer_task', id: 'granite' },
    why: 'The countertop is templated on the installed base units.',
  },
]
export const NUDGE_SLA_HOURS = {
  record_reasons: 24,
  record_reasons_im: 24,
  owner_tell_customer: 48,
  owner_next_touch: 24,
  pm_site_readiness: 72,
  default: 24,
} // the SOP: hours a role has to answer an ask [ASSUMED]
export const COORDINATION_TARGET_DAYS = 3 // modular delivery should follow the ceiling inspection within this many days [ASSUMED]
export const SERVICE_KINDS = {
  electrical: 'Electrical rough‑in',
  false_ceiling: 'False ceiling',
  painting: 'Painting',
  fixtures: 'Light fixtures and fans',
  civil: 'Civil and plaster',
  countertop: 'Countertop, templated and fitted',
}

// Where an issue sits. Six areas, ours first; every reason, root and open item maps to one. [PROPOSED]
export const FAULT_AREAS = {
  design: {
    id: 'design',
    label: 'Design error',
    ours: true,
    hint: 'measurement missed, drawings wrong, scope not revised, tools not overlaid',
  },
  factory: { id: 'factory', label: 'Factory error', ours: true, hint: 'slot moved, material short, file error, damaged in production' },
  installation: {
    id: 'installation',
    label: 'Installation error',
    ours: true,
    hint: 'sequence broken, damage on site, snags, rework, crew',
  },
  supply: { id: 'supply', label: 'Supply and vendor', ours: true, hint: 'vendor late, short shipment, service redone' },
  coordination: {
    id: 'coordination',
    label: 'Coordination',
    ours: true,
    hint: 'customer not told or answered, no next touch, handoffs, waiting',
  },
  customer: { id: 'customer', label: 'Customer side', ours: false, hint: 'payment held, their own work late, change of mind, unreachable' },
}
export const FAULT_OF_FAMILY = {
  design: 'design',
  factory: 'factory',
  site: 'installation',
  supply: 'supply',
  customer: 'customer',
  process: 'coordination',
}
export const FAULT_OF_KIND = {
  root: null,
  sequence: 'installation',
  coordination: 'coordination',
  shortfall: 'supply',
  scope_unrevised: 'design',
  snags: 'installation',
  rework: 'installation',
  fit: 'design',
  qc: 'design',
  promise: 'coordination',
  commitment: 'coordination',
  pulse: null,
  expectation: null,
  escalation: 'coordination',
  driver: null,
  notification: null,
  customer_task: 'customer',
  vendor: 'supply',
  service: 'supply',
  payment: 'customer',
  gate: 'coordination',
  overdue: 'coordination',
}
export function faultOfRoot(r, s) {
  if (r.kind === 'payment') return s && s.milestones.find((m) => m.id === r.id && !m.linkSentAt) ? 'coordination' : 'customer'
  if (r.kind === 'customer_task' || r.kind === 'readiness') return 'customer'
  if (r.kind === 'service' || r.kind === 'vendor') return 'supply'
  if (r.kind === 'drawing') return 'design'
  if (r.kind === 'snags') return 'installation'
  if (r.kind === 'rework') {
    const rw = s && s.rework.find((x) => !x.doneAt)
    return rw ? (rw.cause === 'design' ? 'design' : rw.cause === 'factory' ? 'factory' : 'installation') : 'installation'
  }
  if (r.kind === 'self') {
    if (r.reason) return FAULT_OF_FAMILY[r.reason.family] || 'coordination'
    const t = s && s.tasks[r.id]
    return t
      ? t.phase === 'design'
        ? 'design'
        : t.phase === 'production'
          ? 'factory'
          : t.phase === 'installation'
            ? 'installation'
            : 'coordination'
      : 'coordination'
  }
  return 'coordination'
}
export function faultAreasFor(s) {
  const set = new Set()
  for (const a of s.attention) {
    const b = a.kind === 'root' ? faultOfRoot(a.root, s) : FAULT_OF_KIND[a.kind] || null
    if (b) set.add(b)
  }
  if (s.handover.health === 'breach' && !set.size) {
    const r = s.delayLedger.rows.find((x) => x.reason)
    set.add(r ? FAULT_OF_FAMILY[r.reason.family] || 'coordination' : 'coordination')
  }
  return [...set]
}
// The order book is not a sale until R2P. Base chance of losing a booked home, by how far it has come and how much is paid. [ASSUMED]
export const CANCEL_BASE = { booked_unmeasured: 0.4, measured: 0.3, design_finalised: 0.15, paid_20: 0.05, r2p: 0 }

// Who does the work. Modular and custom woodwork are ours; everything on site is a vendor's. [PROPOSED]
export const PARTIES = {
  design: { id: 'design', label: 'Design (in‑house)', ours: true },
  factory_modular: { id: 'factory_modular', label: 'Modular factory (in‑house)', ours: true },
  factory_custom: { id: 'factory_custom', label: 'Custom woodwork factory (in‑house)', ours: true },
  coordination: { id: 'coordination', label: 'Coordination (in‑house)', ours: true },
  installer: { id: 'installer', label: 'Installation vendor', ours: false },
  site_vendor: { id: 'site_vendor', label: 'Site services vendor', ours: false },
  logistics: { id: 'logistics', label: 'Logistics vendor', ours: false },
  customer: { id: 'customer', label: 'Customer', ours: false },
}
// What goes wrong, who caused it, who pays. debit 'vendor' means the vendor bears the gross cost; we carry the residual.
export const LOSS_KINDS = {
  measurement_remake: {
    label: 'Remake after a measurement or design error',
    party: 'design',
    debit: 'us',
    fault: 'design',
    reason: 'design.measurement_error',
  },
  panelling_moulding: {
    label: 'Panelling and moulding redone, designs did not match',
    party: 'factory_custom',
    debit: 'us',
    fault: 'design',
    reason: 'design.tool_mismatch',
  },
  scope_unrevised: {
    label: 'Scope changed, design not revised',
    party: 'design',
    debit: 'us',
    fault: 'design',
    reason: 'design.scope_unrevised',
  },
  transit_damage: {
    label: 'Panels damaged in transit, items missing',
    party: 'logistics',
    debit: 'vendor',
    fault: 'supply',
    reason: 'supply.transit_damage',
  },
  short_shipment: {
    label: 'Short shipment reordered',
    party: 'factory_modular',
    debit: 'us',
    fault: 'factory',
    reason: 'supply.short_shipment',
  },
  drill_error: {
    label: 'Drill hole in the wrong place, panel replaced',
    party: 'installer',
    debit: 'vendor',
    fault: 'installation',
    reason: 'site.installer_error',
  },
  post_install_damage: {
    label: 'Damage after installation, repanel',
    party: 'installer',
    debit: 'us',
    fault: 'installation',
    reason: 'site.damage_transit_site',
  },
  paint_inferior: {
    label: 'Inferior paint, repainted',
    party: 'site_vendor',
    debit: 'vendor',
    fault: 'supply',
    reason: 'supply.paint_quality',
  },
  service_redo: {
    label: 'Site service failed inspection, redone',
    party: 'site_vendor',
    debit: 'vendor',
    fault: 'supply',
    reason: 'supply.service_redo',
  },
  iqc_revisit: { label: 'Quality check revisited', party: 'installer', debit: 'us', fault: 'installation', reason: 'process.handoff' },
  waiting: { label: 'Finished material waiting', party: 'coordination', debit: 'us', fault: 'coordination', reason: null },
}

// Who may record a reason, by phase. Pre‑OB has no reasons.
export const REASON_OWNERS = {
  design: ['designer_1', 'measurement_executive', 'project_manager'],
  production: ['project_manager', 'site_inspector', 'installation_manager'],
  installation: ['project_manager', 'site_inspector', 'installation_manager'],
}

// Part D: the objects the first pass left out. All [PROPOSED].
export const DELIVERY_LEGS = {
  factory_to_wh: 'Left the factory for the warehouse',
  at_wh: 'At the warehouse',
  to_site: 'On the way to the site',
  at_site: 'Delivered at the site',
}
export const REWORK_CAUSES = { factory: 'Made wrong at the factory', site: 'Damaged or fitted wrong on site', design: 'Drawn wrong' }
export const NOTIFICATION_CHANNELS = { sms: 'SMS', email: 'Email', whatsapp: 'WhatsApp', push: 'App notification' }
export const CUSTOMER_TASK_GATES = ['dispatch', 'installation', 'ready_for_handover']

Object.assign(EVENT_TYPES, {
  'customer_task.set': {
    actors: ['person'],
    sets: 'a task the customer owns (granite, painting, electrical) with planned and expected dates and the task of ours it gates',
    proposed: true,
  },
  'customer_task.done': { actors: ['person', 'customer'], sets: 'the customer task complete', proposed: true },
  'vendor.po_raised': { actors: ['system'], sets: 'a purchase order to a vendor for a direct‑ship item, with an ETA', proposed: true },
  'vendor.dispatched': { actors: ['system', 'person'], sets: 'the vendor has shipped to the site', proposed: true },
  'vendor.delivered': { actors: ['person', 'customer'], sets: 'the direct‑ship item is at the site', proposed: true },
  'delivery.leg': {
    actors: ['system', 'person'],
    sets: 'one leg of our own delivery: factory to warehouse, at warehouse, to site, at site; with lot and vehicle',
    proposed: true,
  },
  'notification.sent': {
    actors: ['system'],
    sets: 'a message pushed to the customer by SMS, email or app: template and what it was about. Proof that we told them, distinct from conversation',
    proposed: true,
  },
  'rework.raised': {
    actors: ['person'],
    sets: 'a rework item distinct from a snag: what, where, cause (factory, site, design), due by',
    proposed: true,
  },
  'rework.done': { actors: ['person'], sets: 'rework complete', proposed: true },
  'handover.signed': { actors: ['customer', 'person'], sets: 'the handover sign‑off document', proposed: true },
  'warranty.issued': { actors: ['system'], sets: 'the warranty document and term', proposed: true },
  'nps.received': { actors: ['customer', 'system'], sets: 'the post‑handover score and comment', proposed: true },
  'promise.made': { actors: ['person', 'system'], sets: 'the handover date the customer was told, channel, by whom', proposed: true },
  'promise.revised': { actors: ['person'], sets: 'a new told date with the reason given to the customer', proposed: true },
  'order.tagged': { actors: ['person', 'system'], sets: 'controlled tags added or removed', proposed: true },
  'order.date_driver_set': { actors: ['person', 'system'], sets: 'why the date matters to the customer and by when', proposed: true },
  'site.constraints_set': {
    actors: ['person', 'customer'],
    sets: 'how the site can be worked: occupancy, hours, permissions, blackout dates',
    proposed: true,
  },
  'customer.contacted': {
    actors: ['person'],
    sets: 'a call, visit or message outside the Space, with purpose and the mood heard. Recorded by default; recorded:false with a reason is the rare exception (an unregistered number)',
    proposed: true,
  },
  'customer.touch_planned': { actors: ['person', 'system'], sets: 'when the customer will next hear from us, about what', proposed: true },
  'decision.recorded': { actors: ['person', 'customer', 'system'], sets: 'a decision, its alternatives and its reason', proposed: true },
  'escalation.raised': { actors: ['customer', 'person'], sets: 'an escalation with level and owner', proposed: true },
  'escalation.resolved': { actors: ['person'], sets: 'resolution text', proposed: true },
  'change.requested': { actors: ['customer', 'person'], sets: 'a change after R2P with cost and days impact', proposed: true },
  'change.decided': { actors: ['person', 'customer'], sets: 'approved, rejected or withdrawn', proposed: true },
  'feedback.received': { actors: ['customer', 'system'], sets: 'a touchpoint score and comment', proposed: true },
  // Extracted from transcripts by the voice stack, at any stage, then confirmed or corrected by a person.
  'scope.changed': {
    actors: ['person', 'customer'],
    sets: 'a scope item added or removed after design finalisation; the design must be revised after it',
    proposed: true,
  },
  'service.started': { actors: ['person'], sets: 'a site service began on site', proposed: true },
  'delivery.shortfall': { actors: ['person'], sets: 'items missing or damaged on delivery, by scope item', proposed: true },
  'delay.reason_recorded': {
    actors: ['person', 'system'],
    sets: 'why a task slipped: a reason from the vocabulary, a note, attribution follows; system where deduced, person otherwise; a person may override the system',
    proposed: true,
  },
  'action.raised': {
    actors: ['system'],
    sets: 'the system asked a role to do something on this home: the obligation, the task, the due time. Persisted so the trail survives the ask being met',
    proposed: true,
  },
  'action.escalated': { actors: ['system'], sets: 'an ask not met within its SLA moved to the next role up', proposed: true },
  'action.closed': { actors: ['person', 'system'], sets: 'an ask met, by whom, and the hours it took', proposed: true },
  'payment.committed': {
    actors: ['customer', 'person'],
    sets: 'the date the customer said they will pay a milestone by; the rolling schedule uses it',
    proposed: true,
  },
  'cost.incurred': {
    actors: ['person', 'system'],
    sets: 'an unplanned rupee cost on this home: what, how much, which bill line, and the reason it traces to; attribution follows the reason',
    proposed: true,
  },
  'delivery.shortfall_resolved': { actors: ['person'], sets: 'the missing items arrived or were remade', proposed: true },
  'action.snoozed': {
    actors: ['person'],
    sets: 'an obligation put off until a date, with a reason; the queue hides it until then and the ledger keeps it',
    proposed: true,
  },
  'reveal.audited': {
    actors: ['person'],
    sets: 'a masked field revealed in the app: which field, which order, in which role',
    proposed: true,
  },
  'expectation.changed': {
    actors: ['system', 'person'],
    sets: 'the customer changed what they expect: topic, was, now, impact on quote, scope or timeline. Open until a later quote version, decision or plan change reflects it',
    proposed: true,
  },
  'commitment.heard': {
    actors: ['system', 'person'],
    sets: 'one of our people committed to something on a call or on site: what, by when, which task. Tracked against the plan so a spoken promise cannot quietly diverge from the expected date',
    proposed: true,
  },
})
// Impact classes for expectation changes, and where each is expected to be reflected.
export const EXPECTATION_IMPACTS = {
  quote: 'a new quote version',
  scope: 'a new quote version or a decision',
  timeline: 'a plan change',
  design: 'a new drawing set or a decision',
}

// ---- The project manager's duties on a home [PROPOSED]. What the field app asks for, in plain words.
export const VISIT_PURPOSES = {
  masking: 'Masking day',
  readiness: 'Site readiness check',
  service_check: 'Check the vendor’s work',
  receive_delivery: 'Receive the material',
  segregation: 'Segregation photos',
  install_visit: 'Installation visit',
  iqc: 'Quality check',
  final_check: 'Final check',
  handover: 'Handover day',
}
export const PHOTO_KINDS = {
  masking: 'Masking',
  vendor_work: 'Vendor’s work',
  delivery: 'Delivery',
  segregation: 'Segregation',
  installation: 'Installation',
  final: 'Finished work',
  handover: 'Handover',
  gift: 'Gift handed over',
}
export const ITEM_REQUEST_TYPES = { missing: 'Missing', defective: 'Damaged or defective', additional: 'Extra needed' }
export const PANEL_PARTS = [
  'Shutter',
  'Carcass side',
  'Back panel',
  'Shelf',
  'Drawer front',
  'Drawer box',
  'Top panel',
  'Plinth',
  'Filler or loft panel',
  'Handle',
  'Hinge or channel',
  'Other',
]
export const RATED_PARTIES = {
  installer: 'Installation crew',
  false_ceiling: 'False ceiling vendor',
  electrical: 'Electrical vendor',
  painting: 'Painting vendor',
  countertop: 'Countertop vendor',
  fixtures: 'Fixtures vendor',
  logistics: 'Delivery transporter',
}
export const CUSTOMER_MILESTONES = {
  delivery_date: 'Delivery date fixed',
  install_start: 'Installation starts tomorrow',
  handover_date: 'Handover date fixed',
}
export const COORDINATION_ITEMS = {
  delivery_crew: 'Delivery date and crew confirmed',
  vendor_date: 'Vendor date confirmed',
  society: 'Society permission and passes',
  keys: 'Keys arranged',
}
export const GEO_FENCE_M = 300
Object.assign(EVENT_TYPES, {
  'site.visit': {
    actors: ['person'],
    sets: 'the project manager reached the site for a purpose, with photos; location checked against the site',
  },
  'photos.uploaded': { actors: ['person'], sets: 'photos of a stage of the work' },
  'file.stored': {
    actors: ['system', 'person'],
    sets: 'a file kept with the home (a recording, a quote, a drawing, a cut list); its bytes are in the ledger file store by their SHA-256',
  },
  'items.requested': { actors: ['person'], sets: 'a missing, damaged or extra item at module and panel level, raised from site' },
  'vendor.rated': { actors: ['person'], sets: 'a rating for the crew or a vendor at the finish' },
  'customer.notified': { actors: ['person'], sets: 'the customer told at a milestone: delivery date, installation start, handover date' },
  'coordination.confirmed': {
    actors: ['person'],
    sets: 'a coordination done from the desk: delivery and crew, vendor date, society, keys',
  },
  'handover.completed': {
    actors: ['person'],
    sets: 'handover closed on site: OTP from the customer, gift given, photos; completes the handover task',
  },
})
Object.assign(EVENT_TYPES, {
  'proposal.raised': {
    actors: ['system'],
    sets: 'the system proposes a factory, a production slot or a vendor, with the rule and its reasons; waits on a team',
  },
  'proposal.confirmed': { actors: ['person'], sets: 'a central team accepts the proposal; the assignment follows' },
  'proposal.changed': {
    actors: ['person'],
    sets: 'a central team overrides the proposal with a reason; the assignment follows the change',
  },
})
Object.assign(EVENT_TYPES, {
  'lead.estimate': {
    actors: ['system'],
    sets: 'what the customer told the website estimator: home, rooms, budget band, timeline; the range shown',
  },
})
Object.assign(EVENT_TYPES, {
  'context.applied': {
    actors: ['system'],
    sets: 'the lessons of the adopted context file that apply to this home, written when it books',
  },
})
Object.assign(EVENT_TYPES, {
  // the customer's episodic memory: one episode per conversation, what was said, decided and promised (16 Oct 2026)
  'memory.episode': {
    actors: ['system'],
    sets: 'one remembered episode of the customer: when and with whom, what they said, wanted and feared, what was decided and promised (and whether it was kept), their mood, and lasting facts',
  },
})
Object.assign(EVENT_TYPES, {
  'service.assigned': { actors: ['system', 'person'], sets: 'the vendor a site service is given to, after HDS decides' },
})

// ---- vendor work orders (PD, 16 Oct 2026): what HomeLane asks a partner firm to do on a home, and the firm's side of it,
// from the purchase order to the payment. A site service HDS gave a vendor is a work order under the service's id; the
// modular installation is one raised when production starts. The vendor app writes the firm's steps; InsitePro writes the
// PM's check; the payment follows the check. [PROPOSED]
export const WORK_ORDER_STAGES = {
  raised: 'Purchase order raised',
  accepted: 'Accepted',
  crew: 'Crew named',
  scheduled: 'Date confirmed',
  on_site: 'Working on site',
  completed: 'Done, waiting for the PM',
  redo: 'Sent back for redo',
  passed: 'Passed the PM\u2019s check',
  paid: 'Paid',
}
export const ITEM_STATUSES = { raised: 'Raised from site', remaking: 'Being remade', dispatched: 'On its way', at_site: 'At the site', fitted: 'Fitted' }
Object.assign(EVENT_TYPES, {
  'work_order.raised': {
    actors: ['system', 'person'],
    sets: 'a purchase order to a partner firm for work on a home: the work, its scope, the amount, the start and the days it takes',
    proposed: true,
  },
  'work_order.accepted': { actors: ['person'], sets: 'the firm takes the work order on its app', proposed: true },
  'work_order.crew_assigned': { actors: ['person'], sets: 'the people the firm sends, and who leads them', proposed: true },
  'work_order.scheduled': { actors: ['person'], sets: 'the day the firm will start; for a site service, its window too', proposed: true },
  'work_order.day_logged': {
    actors: ['person'],
    sets: 'a day of work proven from the site: the crew checked in at the site, the photos, what was done; the first starts the work',
    proposed: true,
  },
  'work_order.completed': { actors: ['person'], sets: 'the firm says the work is done, with photos; it waits on the PM\u2019s check', proposed: true },
  'work_order.checked': {
    actors: ['person'],
    sets: 'the PM checks the firm\u2019s work on site: passed, or sent back with what to redo',
    proposed: true,
  },
  'work_order.paid': { actors: ['system'], sets: 'the firm paid what the work order says, after the PM\u2019s check passed', proposed: true },
  'items.status': {
    actors: ['person', 'system'],
    sets: 'where a part raised from site is: being remade, on its way, at the site, fitted by the crew',
    proposed: true,
  },
})

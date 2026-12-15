// The reference book. Twenty HomeLane homes, each a hand‑written story compiled
// deterministically into a complete ledger: every session transcribed, every
// slip explained by its owner within the SOP hours (the ask and the answer both
// on the ledger), every date change told to the customer, a next touch always
// planned, the site services in sequence. No randomness anywhere. [PROPOSED]
import { MODEL_TODAY, TASKS } from '../model/vocab.js'
import { isoDate } from '../lib/dates.js'
import { factoryForCity, FACTORIES } from '../model/planning.js'
// a day as a customer reads it: Sat 22 Aug
const stWhenText = (d) => new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')

const ST_DAY = 86400000
const ST_T0 = new Date(MODEL_TODAY + 'T09:00:00')
const stAt = (d, h, m = 0) => `${isoDate(d)}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`
const stPlus = (d, n) => new Date(d.getTime() + n * ST_DAY)
const ST_PHASE = Object.fromEntries(TASKS.map((t) => [t.id, t.phase]))

// The 55‑day template: offsets from booking.
export const ST_PLAN = [
  ['site_measurement', 5],
  ['space_planning_done', 9],
  ['design_3d_quote_finalisation', 20],
  ['first_cut_qc_upload', 21],
  ['first_cut_qc_approval', 21],
  ['design_finalize_payment_milestone', 21],
  ['site_masking', 24],
  ['final_design_qc_uploaded', 26],
  ['drawings_quality_check', 27],
  ['scope_of_work_approval', 28],
  ['design_sign_off', 29],
  ['works_contract_sign_off', 29],
  ['ready_to_produce', 29],
  ['factory_assigned', 30],
  ['received_files', 31],
  ['reviewed_files', 33],
  ['production_start', 34],
  ['kom_task', 36],
  ['t2_updated_date', 37],
  ['hds_phase1_start', 38],
  ['hds_phase1_end', 44],
  ['produced', 50],
  ['procured', 50],
  ['dispatch_payment_milestone', 50],
  ['dispatch', 51],
  ['deliver_at_site', 53],
  ['segregation', 54],
  ['carcass_assembly', 56],
  ['shutter_assembly', 58],
  ['hds_phase2_start', 59],
  ['hds_phase2_end', 63],
  ['installation', 65],
  ['installation_quality_check', 68],
  ['ready_for_handover', 70],
  ['handover', 76],
]
export const ST_OFF = Object.fromEntries(ST_PLAN)
const ST_IDX = Object.fromEntries(ST_PLAN.map(([id], i) => [id, i]))
const ST_ACTOR = {
  site_measurement: 'role:designer_1',
  space_planning_done: 'role:designer_1',
  design_3d_quote_finalisation: 'role:designer_1',
  first_cut_qc_upload: 'sys:spacecraft',
  first_cut_qc_approval: 'role:design_qc',
  design_finalize_payment_milestone: 'sys:oms',
  site_masking: 'role:designer_1',
  final_design_qc_uploaded: 'sys:spacecraft',
  drawings_quality_check: 'role:design_qc',
  scope_of_work_approval: 'role:project_manager',
  design_sign_off: 'role:designer_1',
  works_contract_sign_off: 'customer',
  ready_to_produce: 'sys:oms',
  factory_assigned: 'role:planner',
  received_files: 'sys:spacecraft',
  reviewed_files: 'role:factory_reviewer',
  production_start: 'role:planner',
  kom_task: 'role:project_manager',
  t2_updated_date: 'role:planner',
  hds_phase1_start: 'role:project_manager',
  hds_phase1_end: 'role:project_manager',
  produced: 'role:planner',
  procured: 'sys:sap',
  dispatch_payment_milestone: 'sys:oms',
  dispatch: 'role:installation_manager',
  deliver_at_site: 'role:delivery_manager',
  segregation: 'role:project_manager',
  carcass_assembly: 'role:project_manager',
  shutter_assembly: 'role:project_manager',
  hds_phase2_start: 'role:project_manager',
  hds_phase2_end: 'role:project_manager',
  installation: 'role:project_manager',
  installation_quality_check: 'role:install_qc',
  ready_for_handover: 'sys:oms',
  handover: 'role:project_manager',
}
// Who owns the reason for a slipped task, by phase (the SOP: designer in design, PM after).
const ST_AFTER = Object.fromEntries(TASKS.map((t) => [t.id, t.after]))
const ST_OWNER = { design: 'designer_1', production: 'project_manager', installation: 'project_manager' }

const ST_SCOPE = {
  '1 BHK': [
    ['kitchen', 'Modular kitchen', 'M01', 'Kitchen', 'make', 0.48],
    ['wardrobe_mbr', 'Wardrobe, bedroom', 'M02', 'Bedroom', 'make', 0.22],
    ['study', 'Study table', 'M03', 'Study', 'make', 0.12],
    ['lights', 'Lighting fixtures', null, null, 'source_stocked', 0.06],
    ['painting', 'Painting', null, null, 'service', 0.12],
  ],
  '2 BHK': [
    ['kitchen', 'Modular kitchen', 'M01', 'Kitchen', 'make', 0.38],
    ['wardrobe_mbr', 'Wardrobe, master bedroom', 'M02', 'MBR', 'make', 0.2],
    ['wardrobe_br2', 'Wardrobe, bedroom 2', 'M03', 'BR2', 'make', 0.15],
    ['tv_unit', 'TV unit', 'M04', 'Living', 'make', 0.08],
    ['lights', 'Lighting fixtures', null, null, 'source_stocked', 0.05],
    ['painting', 'Painting', null, null, 'service', 0.07],
    ['false_ceiling', 'False ceiling, living', null, 'Living', 'service', 0.07],
  ],
  '3 BHK': [
    ['kitchen', 'Modular kitchen', 'M01', 'Kitchen', 'make', 0.33],
    ['wardrobe_mbr', 'Wardrobe, master bedroom', 'M02', 'MBR', 'make', 0.17],
    ['wardrobe_br2', 'Wardrobe, bedroom 2', 'M03', 'BR2', 'make', 0.13],
    ['wardrobe_br3', 'Wardrobe, bedroom 3', 'M04', 'BR3', 'make', 0.11],
    ['tv_unit', 'TV unit and panelling', 'M05', 'Living', 'make', 0.1],
    ['chimney_hob', 'Chimney and hob', null, null, 'source_direct', 0.05],
    ['lights', 'Lighting fixtures', null, null, 'source_stocked', 0.04],
    ['false_ceiling', 'False ceiling', null, 'Living', 'service', 0.07],
  ],
  '4 BHK': [
    ['kitchen', 'Modular kitchen', 'M01', 'Kitchen', 'make', 0.3],
    ['wardrobe_mbr', 'Wardrobe, master bedroom', 'M02', 'MBR', 'make', 0.14],
    ['wardrobe_kbr', 'Wardrobe, kids bedroom', 'M03', 'KBR', 'make', 0.1],
    ['wardrobe_br3', 'Wardrobe, bedroom 3', 'M04', 'BR3', 'make', 0.1],
    ['crockery', 'Crockery unit', 'M05', 'Dining', 'make', 0.06],
    ['pooja', 'Pooja unit', 'M06', 'Living', 'make', 0.04],
    ['entertainment', 'Entertainment unit', 'M07', 'Living', 'make', 0.07],
    ['lights', 'Lighting fixtures', null, null, 'source_stocked', 0.04],
    ['painting', 'Painting', null, null, 'service', 0.08],
    ['false_ceiling', 'False ceiling', null, 'Living', 'service', 0.07],
  ],
}
const ST_MODULE = (pid) => (pid === 'kitchen' ? 'kit_base' : pid.startsWith('wardrobe') ? 'wr_hinged' : 'tv_unit')

// What is heard in each kind of session. Chosen by home index so the book reads differently home to home.
const ST_HEARD = {
  design_session: [
    'We care most about the kitchen; storage over looks. The budget is firm, if something has to go it is the TV unit.',
    'No gloss anywhere, it shows every mark with a toddler. Wardrobes floor to ceiling, we hate the gap.',
    'Keep the living room simple, the ceiling is already low. Can the study be part of the second bedroom wardrobe?',
    'We move in before Diwali, that is the only date that matters. Everything else we can live with.',
  ],
  alignment: [
    'Customer: the second version is closer, but the loft is too deep. Us: we bring it to 600 and the price drops a little.',
    'Customer: can the chimney be ours? Us: yes, we mark it customer scope and leave the cut‑out.',
    'Customer: the discount is fine, the date is what we want in writing. Us: 55 days from booking, we put it in the Space today.',
  ],
  measurement: [
    'Walked every room with the tape; the customer flagged the beam over the kitchen window. Us: noted, we drop the wall unit under it.',
    'Measured with the customer present; the balcony door swing was confirmed; the loft height is 2,850.',
    'Customer asked us to check the AC drain line before we fix the wardrobe height. Us: measured and marked on the wall.',
  ],
  masking: [
    'Masking done on the walls; customer asked for the wardrobe to go to the ceiling. Us: 2,700 shutter plus loft, confirmed on the drawing.',
    'Customer walked the kitchen masking; the hob moved 150 to the left so the drawer bank clears the window.',
    'Masking checked against the drawings; the customer approved the TV wall position and asked for one more power point.',
  ],
  sign_off: [
    'Customer: the deck is fine, walnut on the wardrobes, white kitchen. Us: signing today, files go to the factory tomorrow.',
    'Customer: we understand painting is ours and it must finish before your material lands. Us: yes, we put the date in your list.',
    'Customer signed after the final walkthrough of the 3D; asked for the handover date to be repeated in writing.',
  ],
  kom: [
    'Kick‑off: agreed the crew works 9 to 6, no Sundays; keys with the security office; customer wants a call every Friday.',
    'Kick‑off with the customer and the installation manager; the society allows work 10 to 5, we plan seven working days.',
    'Kick‑off: customer confirmed civil is done, the ceiling vendor finishes Thursday, material lands Saturday.',
  ],
  iqc: [
    'Quality check: two drawers misaligned, one shutter scratched; fixes on Friday. Customer walked every unit with us.',
    'Quality check with the customer: skirting gaps in the kitchen, one handle missing; both closed before handover.',
    'Quality check: customer happy with the finish; asked for the loft shutters to be adjusted; done on the spot.',
  ],
  handover: [
    'Handover walkthrough: customer signed the checklist; warranty explained; the care kit handed over.',
    'Handover: customer said the kitchen is exactly what we asked for; asked about the maintenance visit.',
    'Handover with both customers present; one shelf pin replaced on the spot; NPS call scheduled.',
  ],
  check_in: [
    'Customer: when exactly will the team be on site? Us: the plan says the 16th; we will confirm on Friday.',
    'Customer: please make sure the balance link comes before the weekend. Us: it goes out today.',
    'Customer: the neighbours complained about drilling after six. Us: noted, we stop at five thirty.',
    'Customer: the drawings look right, one drawer more in the kitchen. Us: added; revised version goes out today.',
    'Customer: who is coming tomorrow? Us: the same crew, nine to six, keys from security.',
    'Customer: is the ceiling vendor done? Us: inspected this morning; material lands day after.',
  ],
}
const ST_CALL = [
  ['update', 'Walked through where the home stands and what happens next week.'],
  ['schedule', 'Confirmed the next visit and who will be on site.'],
  ['payment', 'Discussed the payment link and what it releases.'],
  ['check_in', 'Checked in; customer had two questions on the drawings.'],
  ['update', 'Shared the production status and the dispatch window.'],
  ['schedule', 'Fixed the quality check date with the customer.'],
]
const ST_PERSONA = [
  { style: 'matte, warm woods', mustHave: ['kitchen storage'], avoid: ['glossy laminates'], household: 'two adults, one child' },
  { style: 'light, minimal', mustHave: ['floor to ceiling wardrobes'], avoid: ['dark tones'], household: 'two adults' },
  { style: 'classic, veneers', mustHave: ['crockery unit'], avoid: ['open shelves'], household: 'three generations' },
  { style: 'bold colour, glass', mustHave: ['study nook'], avoid: ['island'], household: 'two adults, two children' },
]
const ST_NOTE = {
  'design.designer_capacity': 'Designer carried four sign‑offs that week; drawings went out late.',
  'design.qc_rejection': 'Drawings rejected at QC: quote and drawing mismatch on the loft; corrected and re‑uploaded.',
  'design.measurement_error': 'Beam missed at measurement, found at masking; kitchen run redrawn.',
  'design.customisation_pending': 'Factory customisation approval took an extra day.',
  'customer.change_of_mind': 'Customer changed the wardrobe internals after the deck; drawings redone.',
  'customer.payment_held': 'Customer asked to pay after salary day; link resent; paid on the new date.',
  'customer.site_not_ready': 'Customer civil and painting not complete; dispatch held with the customer’s agreement.',
  'customer.unreachable': 'Customer travelling; sign‑off moved to their return.',
  'factory.slot_moved': 'Factory confirmed the slot moved by the shortfall of the week; new date in T2.',
  'factory.material_shortfall': 'Edge band shade short at the factory; arrived two days later.',
  'factory.file_error': 'Cutlist rejected by the reviewer; corrected file re‑sent.',
  'supply.vendor_late': 'Vendor missed the ETA on the direct‑ship item; new ETA confirmed in writing.',
  'supply.short_shipment': 'Items missing on delivery; reorder raised on the spot.',
  'supply.warehouse_leg': 'Warehouse leg missed the truck; next slot two days later.',
  'supply.service_redo': 'Site service failed inspection; redo booked with the vendor.',
  'site.access_society': 'Society allows work 10 to 5 and no Sundays; crew lost the evenings.',
  'site.crew_availability': 'Second crew released a day late from the previous site.',
  'site.damage_transit_site': 'Two shutters damaged in transit; remade.',
  'site.sequence_broken': 'Ceiling vendor finished after our material landed; boxes moved twice.',
  'site.coordination_gap': 'Ceiling done early; material waited on the factory slot.',
  'process.handoff': 'File review sat with the reviewer over the weekend.',
  'process.other': 'Recorded by the owner.',
}

// ---- The twenty stories ---------------------------------------------------------
// booked: days before today the order booked (null: a lead). doneUpTo: last task done.
// slips: [taskId, days, reasonId, hoursToRecord?]. open: the current task past its planned date,
// with the new expected date (days from today) and the reason; todaySlip: became visible yesterday, the ask is live.
const P = (pm, designer, cm, planner = 'A. Nikkam', qc = 'R. P.', im = 'D. Rathod', si = 'I. Shaikh') => ({
  pm,
  designer,
  cm,
  planner,
  qc,
  im,
  si,
})
export const STORIES = [
  // Leads
  {
    code: 'Ben-E-3010500102',
    name: 'Tara Shetty',
    city: 'Bengaluru',
    showroom: 'HomeLane Whitefield',
    project: 'Prestige Lakeside Habitat',
    config: '3 BHK',
    value: 1240000,
    created: -16,
    booked: null,
    team: P('R. Gowda', 'S. Naidu', 'M. Shree'),
    sessions: 3,
    versions: 3,
    mood: ['engaged', 'calm', 'engaged'],
  },
  // Booked, design not started
  {
    code: 'Pun-F-3010500103',
    name: 'Meera Kulkarni',
    city: 'Pune',
    showroom: 'HomeLane Baner',
    project: 'Kolte Patil Life Republic',
    config: '3 BHK',
    value: 1180000,
    created: -22,
    booked: -3,
    team: P('P. Rane', 'V. Iyer', 'S. Kaul'),
    sessions: 3,
    versions: 3,
    tags: ['first_home', 'referral'],
    driver: ['griha_pravesh', 6],
    doneUpTo: null,
    slips: [],
    mood: ['engaged', 'delighted'],
  },
  // Design in progress
  {
    code: 'Mum-G-3010500105',
    name: 'Ananya Sen',
    city: 'Mumbai',
    showroom: 'HomeLane Andheri',
    project: 'Runwal Greens',
    config: '3 BHK',
    value: 1360000,
    created: -40,
    booked: -12,
    team: P('S. Qadri', 'P. Shah', 'R. Mishra'),
    sessions: 3,
    versions: 3,
    tags: ['kids', 'occupied'],
    driver: ['school', 4],
    doneUpTo: 'space_planning_done',
    slips: [],
    mood: ['engaged', 'calm', 'engaged'],
  },
  {
    code: 'Ben-G-3010500106',
    name: 'Meera Iyer',
    city: 'Bengaluru',
    showroom: 'HomeLane Jayanagar',
    project: 'Sobha Dream Acres',
    config: '2 BHK',
    value: 760000,
    created: -50,
    booked: -23,
    team: P('R. Gowda', 'S. Naidu', 'M. Shree'),
    sessions: 4,
    versions: 4,
    tags: ['first_home'],
    doneUpTo: 'space_planning_done',
    slips: [],
    open: { days: 3, reason: 'design.designer_capacity', hours: 5 },
    mood: ['engaged', 'engaged', 'anxious'],
  },
  {
    code: 'Hyd-G-3010500107',
    name: 'Rohan Reddy',
    city: 'Hyderabad',
    showroom: 'HomeLane Gachibowli',
    project: 'My Home Avatar',
    config: '4 BHK',
    value: 1720000,
    created: -56,
    booked: -30,
    team: P('M. Khan', 'A. Menon', 'S. Kaul', 'G. Biradar', 'S. Kumar'),
    sessions: 3,
    versions: 3,
    tags: ['relocating', 'elderly'],
    driver: ['move_in', 10],
    doneUpTo: 'final_design_qc_uploaded',
    slips: [['design_3d_quote_finalisation', 2, 'customer.change_of_mind', 3]],
    todaySlip: true,
    mood: ['engaged', 'calm', 'calm'],
  },
  {
    code: 'Pun-G-3010500108',
    name: 'Sneha Deshpande',
    city: 'Pune',
    showroom: 'HomeLane Baner',
    project: 'Godrej Woodsman',
    config: '3 BHK',
    value: 1090000,
    created: -48,
    booked: -29,
    team: P('P. Rane', 'V. Iyer', 'S. Kaul', 'V. Patil', 'A. Reddy'),
    me: 'B. Reddy',
    sessions: 3,
    versions: 4,
    tags: ['referral'],
    doneUpTo: 'drawings_quality_check',
    slips: [['site_masking', 1, 'design.measurement_error', 6]],
    archetypes: ['measurement_error'],
    mood: ['engaged', 'engaged', 'calm'],
  },
  // In production
  {
    code: 'Mum-H-3010500110',
    name: 'Kavya Nair',
    city: 'Mumbai',
    showroom: 'HomeLane Thane',
    project: 'Hiranandani Estate',
    config: '2 BHK',
    value: 840000,
    created: -66,
    booked: -41,
    team: P('S. Qadri', 'R. Kachhap', 'R. Mishra'),
    sessions: 2,
    versions: 3,
    tags: ['kids'],
    doneUpTo: 'hds_phase1_start',
    slips: [],
    archetypes: ['additional_order'],
    mood: ['engaged', 'calm', 'engaged'],
  },
  {
    code: 'Hyd-H-3010500111',
    name: 'Farhan Siddiqui',
    city: 'Hyderabad',
    showroom: 'HomeLane Kukatpally',
    project: 'Aparna Sarovar',
    config: '3 BHK',
    value: 1280000,
    created: -85,
    booked: -55,
    team: P('M. Khan', 'A. Menon', 'S. Kaul', 'G. Biradar', 'S. Kumar', 'M. Venkat', 'P. Gowda'),
    sessions: 3,
    versions: 4,
    tags: ['customer_civil'],
    driver: ['lease_end', 12],
    doneUpTo: 'procured',
    slips: [['produced', 2, 'factory.material_shortfall', 50, 'escalate']],
    open: { days: 4, reason: 'customer.site_not_ready', hours: 3, payment: 'balance' },
    archetypes: ['customer_civil_late'],
    mood: ['engaged', 'calm', 'anxious'],
  },
  {
    code: 'Ben-H-3010500112',
    name: 'Priya Menon',
    city: 'Bengaluru',
    showroom: 'HomeLane Whitefield',
    project: 'Brigade Cornerstone',
    config: '4 BHK',
    value: 1880000,
    created: -84,
    booked: -52,
    team: P('R. Gowda', 'S. Naidu', 'M. Shree', 'A. Nikkam', 'R. P.', 'D. Rathod', 'I. Shaikh'),
    sessions: 4,
    versions: 3,
    tags: ['repeat'],
    doneUpTo: 'dispatch',
    slips: [],
    archetypes: ['ceiling_redo'],
    mood: ['engaged', 'engaged', 'calm'],
  },
  {
    code: 'Kol-H-3010500113',
    name: 'Debashish Bose',
    city: 'Kolkata',
    showroom: 'HomeLane Salt Lake',
    project: 'Tata Promont',
    config: '3 BHK',
    value: 1150000,
    created: -82,
    booked: -53,
    team: P('T. Basu', 'L. Bhat', 'N. Bose', 'V. Patil', 'A. Reddy', 'S. Bhosale', 'R. Naik'),
    sessions: 3,
    versions: 3,
    tags: ['occupied'],
    doneUpTo: 'dispatch_payment_milestone',
    slips: [],
    open: { days: 2, reason: 'supply.warehouse_leg', hours: 2 },
    archetypes: ['vendor_late'],
    mood: ['calm', 'calm', 'calm'],
  },
  // Installing
  {
    code: 'Che-I-3010500114',
    name: 'Lakshmi Pillai',
    city: 'Chennai',
    showroom: 'HomeLane Anna Nagar',
    project: 'Casagrand Zenith',
    config: '3 BHK',
    value: 1320000,
    created: -95,
    booked: -61,
    team: P('T. Basu', 'J. Thomas', 'N. Bose', 'V. Patil', 'A. Reddy', 'S. Bhosale', 'R. Naik'),
    sessions: 3,
    versions: 3,
    tags: ['wfh'],
    doneUpTo: 'carcass_assembly',
    slips: [
      ['deliver_at_site', 3, 'supply.vendor_late', 52, 'escalate'],
      ['segregation', 1, 'supply.short_shipment', 2],
    ],
    archetypes: ['short_shipment'],
    mood: ['engaged', 'calm', 'anxious'],
  },
  {
    code: 'Del-I-3010500115',
    name: 'Gaurav Malhotra',
    city: 'Delhi NCR',
    showroom: 'HomeLane Noida',
    project: 'Godrej Nest',
    config: '2 BHK',
    value: 890000,
    created: -97,
    booked: -65,
    team: P('A. Sinha', 'D. Kaur', 'N. Bose', 'G. Biradar', 'S. Kumar', 'M. Venkat', 'P. Gowda'),
    sessions: 2,
    versions: 2,
    tags: ['elderly'],
    doneUpTo: 'hds_phase2_start',
    slips: [
      ['carcass_assembly', 2, 'site.access_society', 1],
      ['shutter_assembly', 2, 'site.access_society', 1],
    ],
    archetypes: ['society_hours', 'coordination_gap'],
    mood: ['calm', 'calm', 'calm'],
  },
  {
    code: 'Pun-I-3010500116',
    name: 'Meera Joshi',
    city: 'Pune',
    showroom: 'HomeLane Baner',
    project: 'Kolte Patil Life Republic',
    config: '3 BHK',
    value: 1260000,
    created: -102,
    booked: -70,
    team: P('P. Rane', 'V. Iyer', 'S. Kaul', 'V. Patil', 'A. Reddy', 'S. Bhosale', 'R. Naik'),
    sessions: 3,
    versions: 4,
    tags: ['customer_civil', 'kids'],
    doneUpTo: 'installation',
    slips: [['installation', 3, 'customer.site_not_ready', 3]],
    archetypes: ['paint_early'],
    snags: 4,
    mood: ['engaged', 'calm', 'anxious', 'calm'],
  },
  {
    code: 'Mum-I-3010500117',
    name: 'Nikhil Chawla',
    city: 'Mumbai',
    showroom: 'HomeLane Andheri',
    project: 'DLF The Ultima',
    config: '4 BHK',
    value: 1960000,
    created: -105,
    booked: -71,
    team: P('S. Qadri', 'P. Shah', 'R. Mishra', 'A. Nikkam', 'R. P.', 'D. Rathod', 'I. Shaikh'),
    sessions: 4,
    versions: 4,
    tags: ['relocating'],
    driver: ['possession', 3],
    doneUpTo: 'installation_quality_check',
    slips: [['installation', 2, 'site.sequence_broken', 4]],
    archetypes: ['sequence_broken'],
    snags: 6,
    escalation: true,
    mood: ['engaged', 'engaged', 'frustrated', 'calm'],
  },
  // Handed over
  {
    code: 'Hyd-J-3010500119',
    name: 'Swati Gupta',
    city: 'Hyderabad',
    showroom: 'HomeLane Gachibowli',
    project: 'My Home Avatar',
    config: '2 BHK',
    value: 790000,
    created: -140,
    booked: -108,
    team: P('M. Khan', 'A. Menon', 'S. Kaul', 'G. Biradar', 'S. Kumar', 'M. Venkat', 'P. Gowda'),
    sessions: 2,
    versions: 2,
    tags: ['first_home'],
    doneUpTo: 'handover',
    slips: [],
    snags: 2,
    nps: 10,
    warrantySnag: true,
    mood: ['delighted', 'engaged', 'delighted'],
  },
  {
    code: 'Mum-J-3010500120',
    name: 'Harish Mehta',
    city: 'Mumbai',
    showroom: 'HomeLane Thane',
    project: 'Lodha Amara',
    config: '3 BHK',
    value: 1330000,
    created: -150,
    booked: -118,
    team: P('S. Qadri', 'R. Kachhap', 'R. Mishra', 'A. Nikkam', 'R. P.', 'D. Rathod', 'I. Shaikh'),
    sessions: 3,
    versions: 5,
    tags: ['kids', 'wfh'],
    doneUpTo: 'handover',
    slips: [
      ['drawings_quality_check', 3, 'design.qc_rejection', 5],
      ['deliver_at_site', 2, 'site.crew_availability', 3],
    ],
    snags: 5,
    nps: 7,
    mood: ['engaged', 'calm', 'anxious', 'calm'],
  },
]

const between3 = (a, b, k) => a + (k % (b - a + 1))
export function compileStory(sp, k) {
  // the plan this story follows: the OMS template, or offsets from a plan written elsewhere (the showcase uses Timeline's)
  const OFF = sp.offsets ? { ...ST_OFF, ...sp.offsets } : ST_OFF
  const id = sp.code,
    orderId = String(86281000000 + k * 17),
    brand = 'homelane'
  const E = []
  const ev = (at, actor, type, data, reason) => E.push({ at: at instanceof Date ? isoDate(at) : at, actor, type, data, reason })
  const pick = (arr, i) => arr[(k + (i || 0)) % arr.length]
  const T = sp.team
  const booked = sp.booked != null ? stPlus(ST_T0, sp.booked) : null
  const created = stPlus(ST_T0, sp.created)
  const visit = stPlus(created, 6)
  const pieces = ST_SCOPE[sp.config]
  const value = sp.value
  let actionN = 0
  const ask = (at, obligationId, role, taskId, title, dueAt) => {
    const aid = `A-${id.slice(-4)}-${++actionN}`
    ev(at, 'sys:oms', 'action.raised', { actionId: aid, obligationId, role, taskId, title, due: dueAt })
    return aid
  }
  const close = (at, aid, role, hours) => ev(at, `role:${role}`, 'action.closed', { actionId: aid, hours })
  // ---- lead and pre‑OB, every session transcribed
  ev(created, 'sys:salesforce', 'order.created', {
    customerId: id,
    orderId,
    brand,
    customer: {
      name: sp.name,
      phone: `98${String(20000000 + k * 4241).slice(-8)}`,
      email: `${sp.name.split(' ')[0].toLowerCase()}.${k}@example.com`,
    },
    site: {
      project: sp.project,
      address: `${301 + k * 37}, ${sp.project}, ${sp.city}`,
      city: sp.city,
      pincode: String(400000 + k * 7),
      propertyType: 'Apartment',
      config: sp.config,
    },
    obShowroom: sp.showroom,
    installShowroom: sp.showroom,
    lead: {
      source: pick(['Website', 'Referral', 'Broker/Channel Partner', 'Walk-in']),
      signUpSource: 'Estimate Flow',
      appointmentType: 'Showroom Visit',
      enquiryAt: isoDate(created),
    },
    spacecraft: { option: true, type: 'Pro' },
    customerType: 'Homelane Customer',
    orderType: 'Reference book',
  })
  ev(created, 'sys:salesforce', 'stakeholder.assigned', {
    group: 'sales',
    role: 'iron_man',
    name: pick(['A. Rao', 'V. Singh', 'D. Kulkarni', 'S. Iyer']),
  })
  ev(stPlus(created, 1), 'role:inside_sales', 'lead.contacted', { outcome: 'agreed to visit' })
  ev(stPlus(created, 1), 'sys:salesforce', 'stakeholder.assigned', {
    group: 'sales',
    role: 'inside_sales',
    name: pick(['R. Mishra', 'K. Yadav', 'P. Nair']),
  })
  ev(stAt(stPlus(created, 1), 15), 'sys:asr', 'meeting.transcribed', {
    kind: 'first_call',
    mode: 'call',
    participants: ['customer', 'inside_sales'],
    durationMin: 9,
    excerpt:
      'Customer: we have the estimate from the website; we want to see the finishes before we decide. Us: Saturday 11 at the showroom with a designer; the visit is free.',
    themes: ['visit'],
    mood: 'engaged',
  })
  ev(stPlus(created, 2), 'role:sales_champ', 'appointment.booked', { at: stAt(visit, 11), with: T.designer })
  ev(visit, 'role:designer_1', 'meeting.done', { kind: 'pre_ob', durationMin: 90 + (k % 3) * 15, stage: 'Pre Ob' })
  ev(stAt(visit, 8), 'sys:spacecraft', 'design.version', {
    version: 1,
    catalogueVersion: '2026.06',
    note: 'First layout',
    rooms: pieces.filter((p) => p[3]).map((p) => ({ room: p[3], modules: [{ module: ST_MODULE(p[0]), qty: 1 }] })),
  })
  ev(stAt(visit, 11), 'sys:asr', 'meeting.transcribed', {
    kind: 'design_session',
    mode: 'in_person',
    participants: ['customer', 'designer_1'],
    durationMin: 90 + (k % 3) * 15,
    excerpt: pick(ST_HEARD.design_session),
    themes: ['kitchen', 'budget'],
    mood: sp.mood[0],
    linkedTask: 'design_session',
  })
  const persona = pick(ST_PERSONA)
  ev(visit, 'sys:asr', 'customer.persona_updated', { budget: `₹${Math.round(value / 100000)}L, kitchen protected`, ...persona })
  ev(stAt(visit, 12), 'sys:asr', 'expectation.changed', {
    id: 'EX1',
    topic: 'Handover',
    was: null,
    now: 'Before the festival season',
    impact: 'timeline',
    kind: 'design_session',
  })
  ev(stAt(visit, 12), 'sys:asr', 'commitment.heard', {
    byRole: 'designer_1',
    what: 'First quote by tomorrow evening',
    by: isoDate(stPlus(visit, 1)),
    taskId: 'quote_sent',
    kind: 'design_session',
  })
  let qAt = stPlus(visit, 1)
  for (let v = 1; v <= sp.versions; v++) {
    if (v > 1) {
      qAt = stPlus(qAt, 2)
      ev(stAt(qAt, 8), 'sys:spacecraft', 'design.version', {
        version: v,
        catalogueVersion: '2026.06',
        note: pick(
          [
            'Loft brought down to 600 deep',
            'Study folded into the BR2 wardrobe wall',
            'Chimney marked customer scope, cut‑out kept',
            'TV wall simplified, walnut fluted panel',
          ],
          v
        ),
        rooms: pieces.filter((p) => p[3]).map((p) => ({ room: p[3], modules: [{ module: ST_MODULE(p[0]), qty: 1 }] })),
      })
    }
    ev(stAt(qAt, 9), 'sys:spacecraft', 'quote.version', {
      version: v,
      value: Math.round(value * (1 + (sp.versions - v) * 0.02)),
      discount: 60000 + v * 15000,
      status: 'emailed',
    })
    if (v > 1 && v <= sp.sessions) {
      ev(qAt, 'role:designer_1', 'meeting.done', { kind: 'pre_ob', durationMin: 40 + (v % 2) * 15, stage: 'Pre Ob' })
      ev(stAt(qAt, 11), 'sys:asr', 'meeting.transcribed', {
        kind: 'alignment',
        mode: v % 2 ? 'call' : 'in_person',
        participants: ['customer', 'designer_1'],
        durationMin: 40 + (v % 2) * 15,
        excerpt: pick(ST_HEARD.alignment, v),
        themes: ['quote', 'scope'],
        mood: sp.mood[Math.min(1, sp.mood.length - 1)],
        linkedTask: 'alignment',
      })
    }
  }
  if (!booked) {
    ev(stAt(stPlus(ST_T0, -1), 17), 'role:designer_1', 'customer.touch_planned', {
      at: stAt(stPlus(ST_T0, 2), 11),
      byRole: 'designer_1',
      about: 'Quote walkthrough and booking',
    })
    return { id, brand, events: E }
  }
  // ---- booking
  const planned = (tid) => stPlus(booked, OFF[tid])
  const H = planned('handover')
  ev(booked, 'sys:salesforce', 'order.booked', { value })
  ev(booked, 'sys:salesforce', 'quote.used', { version: sp.versions })
  ev(booked, 'sys:salesforce', 'stakeholder.assigned', { group: 'design', role: 'designer_1', name: T.designer })
  ev(booked, 'sys:salesforce', 'stakeholder.assigned', { group: 'design', role: 'community_manager', name: T.cm })
  ev(booked, 'role:order_desk', 'stakeholder.assigned', { group: 'design', role: 'design_qc', name: T.qc })
  if (sp.me)
    ev(stPlus(booked, 1), 'role:order_desk', 'stakeholder.assigned', { group: 'design', role: 'measurement_executive', name: sp.me })
  ev(booked, 'sys:oms', 'scope.set', {
    items: pieces.map(([pid, label, module, room, path, share]) => ({
      id: pid,
      label,
      module: module || undefined,
      room: room || undefined,
      path,
      value: Math.round(value * share),
    })),
  })
  const pre = 60
  ev(booked, 'sys:oms', 'milestones.set', {
    schedule: [
      { id: 'booking', label: 'Booking 5%', pct: 5, tranchePct: 5, triggerTask: 'order_booked', gatesTask: null },
      { id: 'a1', label: 'A1, measurement, to 10%', pct: 10, tranchePct: 5, triggerTask: 'site_measurement', gatesTask: null },
      {
        id: 'a2',
        label: 'A2, design finalised, to 20%',
        pct: 20,
        tranchePct: 10,
        triggerTask: 'design_3d_quote_finalisation',
        gatesTask: 'design_finalize_payment_milestone',
      },
      {
        id: 'pre_production',
        label: `Pre‑production, to ${pre}%`,
        pct: pre,
        tranchePct: pre - 20,
        triggerTask: 'ready_to_produce',
        gatesTask: 'production_start',
      },
      {
        id: 'balance',
        label: 'Balance before dispatch, to 100%',
        pct: 100,
        tranchePct: 100 - pre,
        triggerTask: 'produced',
        gatesTask: 'dispatch',
      },
    ],
  })
  ev(booked, 'sys:gateway', 'payment.received', { milestoneId: 'booking', amount: Math.round(value * 0.05), method: 'RazorPay UPI' })
  const etc = pieces.some((p) => p[4] === 'source_direct' || p[4] === 'customer_scope')
  ev(
    booked,
    'role:community_manager',
    'timeline.updated',
    { type: etc ? 'etc' : 'days_55', days: 55 },
    etc ? 'Presence of certain categories of products/services in quote' : 'Quote Updated'
  )
  ev(booked, 'sys:oms', 'plan.set', { tasks: ST_PLAN.map(([tid]) => ({ id: tid, planned: isoDate(stPlus(booked, OFF[tid])) })) })
  ev(booked, 'role:community_manager', 'promise.made', { handover: isoDate(H), channel: 'call' })
  ev(booked, 'sys:oms', 'notification.sent', {
    channel: 'sms',
    template: 'booking_confirmed',
    about: 'Booking confirmed and your team introduced',
  })
  ev(booked, 'role:community_manager', 'order.tagged', { tags: sp.tags || [] })
  if (sp.driver) ev(booked, 'role:community_manager', 'order.date_driver_set', { kind: sp.driver[0], by: isoDate(stPlus(H, sp.driver[1])) })
  ev(booked, 'role:community_manager', 'meeting.scheduled', {
    kind: 'measurement',
    at: stAt(planned('site_measurement'), 10),
    with: T.designer,
  })
  ev(stAt(stPlus(booked, 1), 10), 'role:community_manager', 'message', {
    speakerRole: 'community_manager',
    text: `Welcome to HomeLane. Your measurement is on ${stWhenText(planned('site_measurement'))} at 10:00. Drawings will be shared here.`,
    channel: 'google_space',
  })
  ev(stAt(stPlus(booked, 2), 19), 'customer', 'message', {
    speakerRole: 'customer',
    text: 'Thanks. Who comes for the measurement, and do we need to be there?',
    channel: 'google_space',
  })
  ev(stAt(stPlus(booked, 2), 19, 40), 'role:community_manager', 'message', {
    speakerRole: 'community_manager',
    text: `${T.designer} and the measurement executive. One of you should be there for an hour; we walk every room with you.`,
    channel: 'google_space',
  })
  // ---- progress: actual dates from the plan plus the slips, each slip asked for and explained within the SOP hours
  const doneIdx = sp.doneUpTo ? ST_IDX[sp.doneUpTo] : -1
  const slipOf = Object.fromEntries((sp.slips || []).map((s) => [s[0], s]))
  // parallel side tasks whose date has passed happened on time: kick‑off, T2, HDS phases, procurement alongside production
  const ST_SIDE = ['kom_task', 't2_updated_date', 'hds_phase1_start', 'hds_phase1_end', 'procured', 'hds_phase2_start', 'hds_phase2_end']
  const cumAll = (sp.slips || []).reduce((a, s) => a + s[1], 0)
  const sideDone = new Set()
  if (!sp.cancelled)
    ST_PLAN.forEach(([tid], idx) => {
      if (idx <= doneIdx || !ST_SIDE.includes(tid)) return
      const pred = ST_AFTER[tid]
      if (pred && ST_IDX[pred] > doneIdx && !sideDone.has(pred)) return
      if (stPlus(booked, OFF[tid] + cumAll) <= ST_T0) sideDone.add(tid)
    })
  const isDone = (tid, idx) => idx <= doneIdx || sideDone.has(tid)
  // a slip on one task also lands on a sibling that shares its slot (Produced and Procured both wait on the factory): same reason, its own ask
  {
    let c = 0
    const delay = {}
    ST_PLAN.forEach(([tid], idx) => {
      if (!isDone(tid, idx)) return
      if (slipOf[tid]) c += slipOf[tid][1]
      delay[tid] = c
      const pred = ST_AFTER[tid]
      const inh = pred && delay[pred] != null ? delay[pred] : 0
      if (!slipOf[tid] && c - inh > 0) {
        const src = Object.values(slipOf)
          .filter((x) => ST_IDX[x[0]] <= idx && x[1] > 0)
          .slice(-1)[0]
        if (src) slipOf[tid] = [tid, 0, src[2], 2, 'sibling']
      }
    })
  }
  let cum = 0
  const actual = {}
  const visibleOf = {}
  ST_PLAN.forEach(([tid], idx) => {
    if (!isDone(tid, idx)) return
    const inherited = cum
    const s = slipOf[tid]
    if (s) cum += s[1]
    const a = stPlus(booked, OFF[tid] + cum)
    if (a > ST_T0 && !sp.cancelled) throw new Error(`${id}: ${tid} would be done ${isoDate(a)}, after today`)
    actual[tid] = a
    if (s) {
      const [, days, reasonId, hours = 3, flag] = s
      const visible = stPlus(booked, OFF[tid] + (flag === 'sibling' ? inherited - (cum - inherited) : inherited))
      visibleOf[tid] = visible
      const owner = ST_OWNER[ST_PHASE[tid]]
      const label = TASKS.find((t) => t.id === tid).label
      const aid = ask(stAt(visible, 9), 'record_reasons', owner, tid, `Record why ${label} slipped`, stAt(stPlus(visible, 1), 9))
      if (flag === 'escalate' && ST_PHASE[tid] !== 'design') {
        ev(
          stAt(stPlus(visible, 2), 9),
          'sys:oms',
          'action.escalated',
          { actionId: aid, to: 'installation_manager' },
          'Not answered within 24 hours; project manager on leave'
        )
        const at = stAt(stPlus(visible, 2), 9 + (hours - 48))
        ev(at, 'role:installation_manager', 'delay.reason_recorded', { taskId: tid, reasonId, note: ST_NOTE[reasonId], closesAction: aid })
        close(at, aid, 'installation_manager', hours)
      } else {
        const h = flag === 'escalate' ? 30 : hours
        const at = stAt(stPlus(visible, Math.floor(h / 24)), 9 + Math.floor(h % 24), Math.round((h % 1) * 60))
        ev(at, `role:${owner}`, 'delay.reason_recorded', { taskId: tid, reasonId, note: ST_NOTE[reasonId], closesAction: aid })
        close(at, aid, owner, flag === 'escalate' ? 30 : hours)
      }
      if (tid === 'drawings_quality_check' && reasonId === 'design.qc_rejection') {
        ev(
          stPlus(visible, 0),
          'role:design_qc',
          'drawing.status',
          { set: '2d', version: 2, status: 'rejected' },
          'Quote & Drawing Mismatch'
        )
        ev(stPlus(visible, 1), 'sys:spacecraft', 'drawing.version', { set: '2d', version: 3 })
      }
    }
  })
  const done = (tid) => !!actual[tid]
  // the current task: past its planned date, the owner set a new expected date with the reason the day it became visible
  const curEntry = ST_PLAN.find(([tid], idx) => !isDone(tid, idx))
  const cur = curEntry ? curEntry[0] : null
  let openShift = 0
  if (cur) {
    const base = stPlus(booked, OFF[cur] + cum)
    if (sp.open && base < ST_T0) {
      const owner = ST_OWNER[ST_PHASE[cur]]
      const label = TASKS.find((t) => t.id === cur).label
      const to = stPlus(ST_T0, sp.open.days)
      openShift = Math.round((to - stPlus(booked, OFF[cur])) / ST_DAY) - cum
      const aid = ask(stAt(base, 9), 'record_reasons', owner, cur, `Record why ${label} slipped`, stAt(stPlus(base, 1), 9))
      const at = stAt(base, 9 + sp.open.hours)
      ev(
        at,
        `role:${owner}`,
        'plan.expected_set',
        { taskId: cur, expected: isoDate(to), source: 'manual', reasonId: sp.open.reason, closesAction: aid },
        ST_NOTE[sp.open.reason]
      )
      close(at, aid, owner, sp.open.hours)
    } else if (sp.todaySlip) {
      if (Math.round((ST_T0 - base) / ST_DAY) !== 1)
        throw new Error(`${id}: todaySlip needs ${cur} planned yesterday, got ${isoDate(base)}`)
    } else if (base < ST_T0 && !sp.cancelled)
      throw new Error(`${id}: ${cur} is past its date (${isoDate(base)}) with no open slip declared`)
  }
  const totalShift = cum + openShift
  // ---- the promise: every move told within 48 hours, asked and closed
  const slipTasks = (sp.slips || []).map((s) => s[0]) // siblings share the revision of the slip they mirror
  const revisions = [
    ...slipTasks.map((tid) => ({
      visible: visibleOf[tid],
      shift: Math.round((actual[tid] - stPlus(booked, OFF[tid])) / ST_DAY),
      reason: slipOf[tid][2],
    })),
    ...(openShift > 0 ? [{ visible: stPlus(booked, OFF[cur] + cum), shift: totalShift, reason: sp.open.reason }] : []),
  ]
  revisions.forEach((r, i) => {
    const owner = done('production_start') && r.visible >= actual.production_start ? 'project_manager' : 'community_manager'
    const aid = ask(
      stAt(r.visible, 9, 5),
      'owner_tell_customer',
      owner,
      'handover',
      'Tell the customer the handover date has moved',
      stAt(stPlus(r.visible, 2), 9)
    )
    const at = stAt(r.visible, 15)
    ev(
      at,
      `role:${owner}`,
      'promise.revised',
      { handover: isoDate(stPlus(H, r.shift)), channel: 'call', closesAction: aid },
      ST_NOTE[r.reason]
    )
    close(at, aid, owner, 6)
    ev(stAt(r.visible, 15, 10), 'sys:oms', 'notification.sent', {
      channel: 'sms',
      template: 'handover_moved',
      about: `Handover now ${isoDate(stPlus(H, r.shift))}`,
    })
    ev(stAt(r.visible, 15), 'sys:asr', 'meeting.transcribed', {
      kind: 'check_in',
      mode: 'call',
      participants: ['customer', owner],
      durationMin: 7,
      excerpt: `Us: ${ST_NOTE[r.reason]} Handover moves to ${isoDate(stPlus(H, r.shift))}. Customer: thank you for calling before I had to ask.`,
      themes: ['timeline'],
      mood: i === revisions.length - 1 ? sp.mood[Math.min(2, sp.mood.length - 1)] : 'calm',
      linkedTask: 'handover',
    })
  })
  // ---- payments, on the trigger unless the story holds one
  const held = sp.open && sp.open.payment
  if (held && done('produced'))
    ev(stAt(stPlus(actual.produced, 3), 18), 'customer', 'payment.committed', {
      milestoneId: held,
      by: isoDate(stPlus(ST_T0, sp.open.days - 1)),
      how: 'call',
    })
  const cold = sp.cold || []
  if (done('site_measurement') && !cold.includes('a1_unpaid'))
    ev(stPlus(actual.site_measurement, 1), 'sys:gateway', 'payment.received', {
      milestoneId: 'a1',
      amount: Math.round(value * 0.05),
      method: 'Smart Collect IMPS',
    })
  if (cold.includes('a1_unpaid')) {
    const at = done('site_measurement') ? stPlus(actual.site_measurement, 1) : stPlus(booked, 3)
    ev(at, 'role:order_desk', 'payment.link_sent', { milestoneId: 'a1' })
    ev(stAt(at, 10, 5), 'sys:oms', 'notification.sent', { channel: 'sms', template: 'payment_link', about: 'Measurement tranche link' })
  }
  if (cold.includes('discount'))
    ev(stAt(stPlus(booked, 6), 19), 'sys:asr', 'expectation.changed', {
      id: 'EX2',
      topic: 'Discount',
      was: 'Booked at the quoted discount',
      now: 'Wants 10% more before the measurement',
      impact: 'quote',
      kind: 'check_in',
    })
  if (cold.includes('competitor'))
    ev(stAt(stPlus(booked, 9), 21), 'customer', 'message', {
      speakerRole: 'customer',
      text: 'A local carpenter has quoted us about 30% less for the same kitchen, without GST. We are thinking about it. Can you do better?',
      channel: 'google_space',
      mood: 'calm',
    })
  if (done('design_3d_quote_finalisation')) {
    const f = actual.design_3d_quote_finalisation
    ev(f, 'sys:spacecraft', 'drawing.version', { set: 'first_cut_2d', version: 1 })
    ev(stPlus(f, 1), 'role:design_qc', 'drawing.status', { set: 'first_cut_2d', version: 1, status: 'approved' })
    ev(stPlus(f, 1), 'sys:gateway', 'payment.received', {
      milestoneId: 'a2',
      amount: Math.round(value * 0.1),
      method: 'Smart Collect IMPS',
    })
    ev(stAt(f, 9), 'sys:spacecraft', 'quote.version', { version: sp.versions + 1, value, discount: 90000, status: 'emailed' })
    ev(stPlus(f, 1), 'sys:oms', 'order.value_set', { value, quoteVersion: sp.versions + 1 })
    ev(stAt(f, 8), 'sys:spacecraft', 'design.version', {
      version: sp.versions + 1,
      catalogueVersion: '2026.06',
      note: 'To measured site',
      rooms: pieces
        .filter((p) => p[3])
        .map((p) => ({
          room: p[3],
          modules: [
            {
              module: p[0] === 'kitchen' ? 'kit_base' : p[0].startsWith('wardrobe') ? 'wr_sliding' : 'tv_unit',
              qty: p[0] === 'kitchen' ? 3 : 1,
            },
          ],
        })),
    })
    ev(stAt(f, 12), 'role:designer_1', 'payment.link_sent', { milestoneId: 'pre_production' })
  }
  if (done('final_design_qc_uploaded')) ev(actual.final_design_qc_uploaded, 'sys:spacecraft', 'drawing.version', { set: '2d', version: 2 })
  if (done('drawings_quality_check'))
    ev(actual.drawings_quality_check, 'role:design_qc', 'drawing.status', {
      set: '2d',
      version: slipOf.drawings_quality_check ? 3 : 2,
      status: 'approved',
    })
  if (done('design_sign_off')) ev(actual.design_sign_off, 'customer', 'design.material_deck_accepted', {})
  if (done('site_masking'))
    ev(actual.site_masking, 'role:order_desk', 'stakeholder.assigned', { group: 'delivery', role: 'project_manager', name: T.pm })
  if (done('ready_to_produce')) {
    const r = actual.ready_to_produce
    ev(stPlus(r, 1), 'sys:gateway', 'payment.received', {
      milestoneId: 'pre_production',
      amount: Math.round((value * (pre - 20)) / 100),
      method: 'Smart Collect IMPS',
    })
    ev(stPlus(r, 1), 'role:order_desk', 'stakeholder.assigned', { group: 'factory', role: 'planner', name: T.planner })
    ev(stPlus(r, 1), 'role:order_desk', 'stakeholder.assigned', { group: 'delivery', role: 'installation_manager', name: T.im })
    ev(stPlus(r, 1), 'role:order_desk', 'stakeholder.assigned', { group: 'delivery', role: 'site_inspector', name: T.si })
    ev(stPlus(r, 1), 'role:order_desk', 'stakeholder.assigned', { group: 'delivery', role: 'install_qc', name: T.qc })
  }
  // the factory: the rules propose the unit that serves the city; Control Tower confirms; one in nine is changed to the next unit
  const F0 = factoryForCity(sp.city)
  const F = k % 9 === 0 ? FACTORIES[(FACTORIES.indexOf(F0) + 1) % FACTORIES.length] : F0
  if (done('ready_to_produce')) {
    ev(stAt(actual.ready_to_produce, 10), 'sys:rules', 'proposal.raised', {
      id: `PR-${id.slice(-4)}-F`,
      kind: 'factory',
      value: F0.id,
      label: F0.label,
      team: 'control_tower',
      rule: 'least loaded unit serving the city',
      reasons: [`Serves ${sp.city}`, `${F0.engagement === 'Own' ? 'Own unit' : 'Leased line'}`, 'Load within capacity that week'],
    })
    if (done('factory_assigned')) {
      if (F !== F0)
        ev(stAt(actual.factory_assigned, 9), 'role:control_tower', 'proposal.changed', {
          id: `PR-${id.slice(-4)}-F`,
          value: F.id,
          label: F.label,
          reason: `${F0.label} full that week; moved to ${F.label}`,
        })
      else ev(stAt(actual.factory_assigned, 9), 'role:control_tower', 'proposal.confirmed', { id: `PR-${id.slice(-4)}-F` })
    }
  }
  if (done('factory_assigned')) {
    ev(actual.factory_assigned, 'role:planner', 'factory.assigned', {
      primary: F.label,
      shutter: 'same',
      engagement: F.engagement,
      city: sp.city,
    })
    const slot = actual.production_start || stPlus(booked, OFF.production_start)
    ev(stAt(actual.factory_assigned, 11), 'sys:rules', 'proposal.raised', {
      id: `PR-${id.slice(-4)}-S`,
      kind: 'slot',
      value: isoDate(slot),
      label: `${isoDate(slot)} at ${F.label}`,
      team: 'control_tower',
      rule: 'first day with panel capacity after files clear',
      reasons: ['Files clear two days after assignment', `${F.label} has room that day`],
    })
    if (stPlus(actual.factory_assigned, 1) <= ST_T0)
      ev(
        stAt(stPlus(actual.factory_assigned, 1), 10),
        'role:control_tower',
        k % 11 === 0 ? 'proposal.changed' : 'proposal.confirmed',
        k % 11 === 0
          ? {
              id: `PR-${id.slice(-4)}-S`,
              value: isoDate(stPlus(slot, 2)),
              label: `${isoDate(stPlus(slot, 2))} at ${F.label}`,
              reason: 'Edge band shade short that week; slot moved to when it arrives',
            }
          : { id: `PR-${id.slice(-4)}-S` }
      )
  }
  if (done('received_files')) {
    ev(actual.received_files, 'sys:spacecraft', 'bom.version', {
      version: '2.1',
      source: 'spacecraft',
      records: 420 + k * 9,
      fileStatus: 'accepted',
      designVersion: sp.versions + 1,
    })
    ev(actual.received_files, 'sys:spacecraft', 'factory_file.synced', {
      type: 'cutlist',
      records: 300 + k * 7,
      scRef: String(1785146000000 + k),
    })
    ev(stPlus(actual.received_files, 1), 'sys:sap', 'bom.synced', { version: '2.1', target: 'sap' })
  }
  if (done('production_start')) {
    ev(stPlus(actual.production_start, 6), 'sys:sap', 'material.availability', { pct: done('produced') ? 100 : 70 })
    if (pieces.some((p) => p[4] === 'source_direct')) {
      const late = (sp.archetypes || []).includes('vendor_late')
      const eta = stPlus(booked, 52)
      ev(stPlus(actual.production_start, 1), 'sys:sap', 'vendor.po_raised', {
        itemId: 'chimney_hob',
        vendor: 'Kitchenware Depot',
        ref: `PO-4500${k}`,
        eta: isoDate(eta),
      })
      if (done('produced') && !late) ev(stPlus(booked, 51), 'sys:sap', 'vendor.dispatched', { itemId: 'chimney_hob' })
      if (done('deliver_at_site')) ev(actual.deliver_at_site, 'role:delivery_manager', 'vendor.delivered', { itemId: 'chimney_hob' })
      if (late && !done('deliver_at_site'))
        ev(stAt(stPlus(eta, 1), 10), 'role:project_manager', 'decision.recorded', {
          topic: 'Chimney and hob',
          chosen: 'Install without the appliance; vendor fits on arrival',
          alternatives: ['Hold installation'],
          reason: 'Vendor missed the ETA; new ETA in writing',
          by: 'project_manager',
          phase: 'production',
        })
    }
  }
  if (done('produced')) {
    const p = actual.produced
    if (held === 'balance') {
      ev(stPlus(p, 1), 'role:order_desk', 'payment.link_sent', { milestoneId: 'balance' })
      ev(stPlus(p, 1), 'sys:oms', 'notification.sent', { channel: 'sms', template: 'payment_link', about: 'Balance payment link' })
    } else
      ev(stPlus(p, 1), 'sys:gateway', 'payment.received', {
        milestoneId: 'balance',
        amount: Math.round((value * (100 - pre)) / 100),
        method: 'Smart Collect IMPS',
      })
  }
  // ---- site readiness and the customer's own work, in sequence with our services
  const civilLate = (sp.archetypes || []).includes('customer_civil_late'),
    paintEarly = (sp.archetypes || []).includes('paint_early')
  if (done('ready_to_produce')) {
    const dlvPlan = stPlus(booked, OFF.deliver_at_site + totalShift)
    const dlv = actual.deliver_at_site || dlvPlan
    const arch = sp.archetypes || []
    const ceilDone = arch.includes('coordination_gap')
        ? stPlus(dlv, -11)
        : arch.includes('sequence_broken')
          ? stPlus(dlv, 2)
          : arch.includes('ceiling_redo')
            ? stPlus(dlv, -4)
            : stPlus(dlv, -2),
      ceilStart = stPlus(ceilDone, -5),
      elecDone = stPlus(ceilStart, -2),
      civilDone = civilLate ? stPlus(ST_T0, 2) : stPlus(elecDone, -4)
    const inst = actual.installation || stPlus(booked, OFF.installation + totalShift)
    const paintStart = paintEarly ? stPlus(civilDone, -3) : stPlus(inst, 1),
      paintDone = stPlus(paintStart, 4),
      fixDone = stPlus(paintDone, 2)
    ev(actual.ready_to_produce, 'role:project_manager', 'customer_task.set', {
      id: 'CT0',
      kind: 'civil',
      label: 'Civil and plaster by your contractor',
      gates: 'dispatch',
      planned: isoDate(civilLate ? stPlus(booked, OFF.dispatch + cum - 3) : civilDone),
    })
    if (civilDone <= ST_T0) ev(civilDone, 'customer', 'customer_task.done', { id: 'CT0' })
    if (civilLate) {
      ev(
        stAt(stPlus(booked, OFF.dispatch + cum - 3), 10),
        'customer',
        'customer_task.set',
        {
          id: 'CT0',
          kind: 'civil',
          label: 'Civil and plaster by your contractor',
          gates: 'dispatch',
          planned: isoDate(stPlus(booked, OFF.dispatch + cum - 3)),
          expected: isoDate(civilDone),
        },
        'Customer contractor delayed; new date agreed on the call'
      )
    }
    ev(actual.ready_to_produce, 'role:planner', 'service.ordered', {
      id: 'SVE',
      kind: 'electrical',
      label: 'Electrical rough‑in',
      vendor: pick(['Sparkline Electricals', 'Volt Works']),
      when: 'before_install',
    })
    if (elecDone <= ST_T0) {
      ev(stPlus(elecDone, -2), 'role:project_manager', 'service.started', { id: 'SVE' })
      ev(elecDone, 'role:site_inspector', 'service.done', { id: 'SVE', inspected: true })
    }
    if (pieces.some((p) => p[0] === 'false_ceiling') && !arch.includes('descoped_unrevised')) {
      ev(actual.ready_to_produce, 'role:planner', 'service.ordered', {
        id: 'SVC',
        kind: 'false_ceiling',
        label: 'False ceiling',
        vendor: pick(['Nova Ceilings', 'Gyproc Partners']),
        when: 'before_install',
      })
      ev(stPlus(actual.ready_to_produce, 2), 'role:project_manager', 'service.scheduled', { id: 'SVC', at: stAt(ceilStart, 9) })
      if (ceilStart <= ST_T0) ev(ceilStart, 'role:project_manager', 'service.started', { id: 'SVC' })
      if (ceilDone <= ST_T0)
        ev(
          ceilDone,
          'role:site_inspector',
          'service.done',
          { id: 'SVC', inspected: !arch.includes('ceiling_redo') },
          arch.includes('ceiling_redo') ? 'Grid sagging over the living room; boards to come down and be re‑hung' : undefined
        )
      if (arch.includes('ceiling_redo') && ceilDone <= ST_T0) {
        const redo = stPlus(ST_T0, 3)
        ev(
          stAt(ceilDone, 15),
          'role:project_manager',
          'service.scheduled',
          { id: 'SVC', at: stAt(redo, 9) },
          'Vendor’s redo slot; delivery follows the inspection'
        )
        ev(stAt(ceilDone, 15, 30), 'role:project_manager', 'delay.reason_recorded', {
          taskId: 'deliver_at_site',
          reasonId: 'supply.service_redo',
          note: 'Ceiling failed inspection; redo booked with the vendor; delivery follows',
        })
        const aid = ask(
          stAt(ceilDone, 9, 5),
          'owner_tell_customer',
          'project_manager',
          'handover',
          'Tell the customer the handover date has moved',
          stAt(stPlus(ceilDone, 2), 9)
        )
        const shift = Math.round((stPlus(redo, 1) - dlv) / ST_DAY)
        ev(
          stAt(ceilDone, 16),
          'role:project_manager',
          'promise.revised',
          { handover: isoDate(stPlus(H, totalShift + shift)), channel: 'call', closesAction: aid },
          'Ceiling failed inspection and is being redone; material waits at the factory until it passes'
        )
        close(stAt(ceilDone, 16), aid, 'project_manager', 7)
        ev(stAt(ceilDone, 16), 'sys:asr', 'meeting.transcribed', {
          kind: 'check_in',
          mode: 'call',
          participants: ['customer', 'project_manager'],
          durationMin: 9,
          excerpt:
            'Us: the ceiling grid is sagging over the living room; the vendor takes it down and re‑hangs it on the redo date; your boxes stay at the factory until it passes, so nothing gets damaged. Customer: better late than boxes under a falling ceiling.',
          themes: ['site', 'timeline'],
          mood: 'calm',
          linkedTask: 'deliver_at_site',
        })
      }
    }
    const ourPaint = pieces.some((p) => p[0] === 'painting') && !paintEarly
    if (ourPaint) {
      ev(actual.ready_to_produce, 'role:planner', 'service.ordered', {
        id: 'SVP',
        kind: 'painting',
        label: 'Painting',
        vendor: pick(['Colourworks', 'Brush & Roll']),
        when: 'after_install',
      })
      if (done('installation') && paintStart <= ST_T0) ev(paintStart, 'role:project_manager', 'service.started', { id: 'SVP' })
      if (done('installation') && paintDone <= ST_T0) ev(paintDone, 'role:site_inspector', 'service.done', { id: 'SVP', inspected: true })
    }
    if (paintEarly) {
      ev(actual.ready_to_produce, 'role:project_manager', 'customer_task.set', {
        id: 'CT2',
        kind: 'painting',
        label: 'Painting by your contractor',
        gates: 'installation',
        planned: isoDate(paintDone),
      })
      ev(actual.ready_to_produce, 'role:planner', 'service.ordered', {
        id: 'SVP',
        kind: 'painting',
        label: 'Painting (customer’s painter, tracked for sequence)',
        vendor: 'Customer’s painter',
        when: 'after_install',
      })
      ev(paintStart, 'role:site_inspector', 'service.started', { id: 'SVP' }, 'Customer painter started before plaster cured')
      ev(paintDone, 'role:site_inspector', 'service.done', { id: 'SVP', inspected: false })
      ev(paintDone, 'customer', 'customer_task.done', { id: 'CT2' })
      if (done('installation'))
        ev(stPlus(actual.installation, 1), 'role:project_manager', 'rework.raised', {
          id: 'RW1',
          what: 'Paint flaking behind the MBR wardrobe; painted over uncured plaster; repaint by the customer painter before we fix the back panel',
          room: 'MBR',
          cause: 'site',
          dueBy: isoDate(stPlus(actual.installation, 9)),
        })
    }
    ev(actual.ready_to_produce, 'role:planner', 'service.ordered', {
      id: 'SVF',
      kind: 'fixtures',
      label: 'Light fixtures and fans',
      vendor: 'Sparkline Electricals',
      when: 'after_install',
    })
    if (done('installation') && fixDone <= ST_T0) {
      ev(fixDone, 'role:project_manager', 'service.started', { id: 'SVF' })
      ev(stPlus(fixDone, 1), 'role:project_manager', 'service.done', { id: 'SVF', inspected: true })
    }
    if (done('produced'))
      ev(stPlus(actual.produced, -3), 'role:project_manager', 'readiness.updated', {
        fields: civilLate
          ? { hlSow: 'completed', floor: 4 + k, lift: 'yes', workingHours: '9:00 - 6:00 PM', water: 'yes', power: 'yes' }
          : {
              customerSow: 'completed',
              hlSow: 'completed',
              keyHandover: 'completed',
              floor: 4 + k,
              lift: 'yes',
              workingHours: '9:00 - 6:00 PM',
              water: 'yes',
              power: 'yes',
            },
      })
    if (arch.includes('society_hours') && done('kom_task'))
      ev(actual.kom_task, 'role:project_manager', 'site.constraints_set', {
        workingHours: '10:00 - 5:00',
        noWorkDays: ['Sunday'],
        note: 'Society rule; no drilling after five',
      })
    if (arch.includes('coordination_gap') && done('dispatch'))
      ev(stAt(stPlus(ceilDone, 1), 10), 'role:project_manager', 'decision.recorded', {
        topic: 'Site idle after ceiling',
        chosen: 'Hold delivery to the factory slot; do not bring boxes early',
        alternatives: ['Deliver to site and store'],
        reason: 'Factory slot moved; boxes on an empty site get damaged',
        by: 'project_manager',
        phase: 'production',
      })
  }
  // ---- field archetypes
  const arch = sp.archetypes || []
  if (arch.includes('measurement_error') && done('site_masking')) {
    ev(stAt(actual.site_masking, 13), 'role:designer_1', 'decision.recorded', {
      topic: 'Kitchen run',
      chosen: 'Re‑measured; 110 mm short on the sink wall',
      alternatives: ['Proceed with the measured drawing'],
      reason: 'Beam not captured at measurement; found at masking',
      by: 'designer_1',
      phase: 'design',
    })
    ev(stAt(stPlus(actual.site_masking, 1), 8), 'sys:spacecraft', 'design.version', {
      version: sp.versions + 2,
      catalogueVersion: '2026.06',
      note: 'Re‑measured at masking; kitchen run shortened',
      rooms: [{ room: 'Kitchen', modules: [{ module: 'kit_base', qty: 3 }] }],
    })
    ev(stAt(stPlus(actual.site_masking, 1), 9), 'sys:spacecraft', 'quote.version', {
      version: sp.versions + 2,
      value,
      discount: 90000,
      status: 'emailed',
    })
  }
  if (arch.includes('additional_order') && done('ready_to_produce')) {
    const r = actual.ready_to_produce
    ev(stAt(stPlus(r, 4), 18), 'customer', 'change.requested', {
      id: 'CH1',
      what: 'Add a shoe rack at the entrance',
      costDelta: 28000,
      daysDelta: 2,
      affectsTask: 'produced',
    })
    ev(stAt(stPlus(r, 5), 10), 'role:planner', 'change.decided', { id: 'CH1', status: 'approved' }, 'Added to the same production lot')
    ev(stAt(stPlus(r, 5), 8), 'sys:spacecraft', 'design.version', {
      version: sp.versions + 2,
      catalogueVersion: '2026.06',
      note: 'CH1: shoe rack at the entrance',
      rooms: [{ room: 'Living', modules: [{ module: 'tv_unit', qty: 1 }] }],
    })
    ev(stAt(stPlus(r, 5), 11), 'sys:oms', 'order.value_set', { value: value + 28000, quoteVersion: sp.versions + 2 })
    ev(stAt(stPlus(r, 5), 11), 'sys:spacecraft', 'quote.version', {
      version: sp.versions + 2,
      value: value + 28000,
      discount: 90000,
      status: 'emailed',
    })
    ev(
      stAt(stPlus(r, 5), 11, 30),
      'role:project_manager',
      'promise.revised',
      { handover: isoDate(stPlus(H, totalShift + 2)), channel: 'call' },
      'Shoe rack added to the lot; two production days added, agreed with the customer'
    )
    ev(stAt(stPlus(r, 5), 11, 30), 'sys:asr', 'meeting.transcribed', {
      kind: 'check_in',
      mode: 'call',
      participants: ['customer', 'project_manager'],
      durationMin: 6,
      excerpt: 'Customer: add the shoe rack, two days is fine. Us: same lot, same crew; the new date is in your Space.',
      themes: ['change'],
      mood: 'engaged',
      linkedTask: 'produced',
    })
  }
  if (arch.includes('short_shipment') && done('deliver_at_site')) {
    ev(stAt(actual.deliver_at_site, 12), 'role:project_manager', 'delivery.shortfall', {
      items: ['2 shutters, kitchen wall unit', 'Handles, 8 nos'],
      note: 'Packing list count did not match; reorder raised on the spot',
    })
    ev(stPlus(actual.deliver_at_site, 1), 'sys:sap', 'po.status', { ref: `PO-RE${k}`, type: 'material', status: 'raised', pct: 0 })
  }
  if (arch.includes('sequence_broken') && done('deliver_at_site'))
    ev(stAt(stPlus(actual.deliver_at_site, 1), 10), 'role:site_inspector', 'decision.recorded', {
      topic: 'Ceiling after delivery',
      chosen: 'Stack boxes in BR3, cover, ceiling vendor finishes in two days',
      alternatives: ['Return material to the warehouse'],
      reason: 'Ceiling vendor lost two days; material had already left',
      by: 'site_inspector',
      phase: 'installation',
    })
  // ---- the field's failure modes, each with who caused it and who pays
  if (done('deliver_at_site') && arch.includes('transit_damage')) {
    const dmg = between3(8, 10, k)
    ev(stAt(actual.deliver_at_site, 12), 'role:project_manager', 'delivery.shortfall', {
      kind: 'transit_damage',
      damaged: dmg,
      missing: 2,
      items: [`${dmg} panels crushed at the corners`, 'Handles, 6 nos', 'Drawer channels, 2 sets'],
      note: 'Boxes stacked flat in the truck; logistics vendor debited',
    })
    ev(stPlus(actual.deliver_at_site, 1), 'sys:sap', 'po.status', { ref: `PO-RE${k}`, type: 'material', status: 'raised', pct: 0 })
    if (done('shutter_assembly'))
      ev(actual.shutter_assembly, 'role:project_manager', 'delivery.shortfall_resolved', {
        how: 'Panels remade and fitted; debit note raised on the transporter',
      })
  }
  if (done('installation') && arch.includes('drill_error')) {
    ev(
      stAt(stPlus(actual.installation, 1), 10),
      'role:site_inspector',
      'rework.raised',
      {
        id: 'RW-D',
        what: 'Drill holes for the wall unit 40 mm off the marked line; side panel replaced',
        room: 'Kitchen',
        cause: 'site',
        kind: 'drill_error',
        party: 'installer',
        debit: 'vendor',
        dueBy: isoDate(stPlus(actual.installation, 6)),
      },
      'Caught by the site inspector; installer vendor debited'
    )
    if (done('installation_quality_check')) ev(actual.installation_quality_check, 'role:project_manager', 'rework.done', { id: 'RW-D' })
  }
  if (done('installation') && arch.includes('measurement_remake')) {
    ev(
      stAt(stPlus(actual.installation, 0), 15),
      'role:project_manager',
      'rework.raised',
      {
        id: 'RW-M',
        what: 'Tall unit and two wall units 110 mm too wide for the alcove; beam missed at measurement; remade at the factory',
        room: 'Kitchen',
        cause: 'design',
        kind: 'measurement_remake',
        party: 'design',
        debit: 'us',
        panels: 3,
        dueBy: isoDate(stPlus(actual.installation, 12)),
      },
      'Measurement error; remake, second dispatch, return visit'
    )
    if (done('handover')) ev(stPlus(actual.installation, 11), 'role:project_manager', 'rework.done', { id: 'RW-M' })
  }
  if (done('installation') && arch.includes('panelling_moulding')) {
    ev(
      stAt(stPlus(actual.installation, 1), 11),
      'role:project_manager',
      'rework.raised',
      {
        id: 'RW-P',
        what: 'Wall panelling made to one design and the moulding to another; both redone',
        room: 'Living',
        cause: 'design',
        kind: 'panelling_moulding',
        party: 'factory_custom',
        debit: 'us',
        dueBy: isoDate(stPlus(actual.installation, 10)),
      },
      'Custom woodwork drawn in two files; never overlaid'
    )
    if (done('handover')) ev(stPlus(actual.installation, 9), 'role:project_manager', 'rework.done', { id: 'RW-P' })
  }
  if (done('installation') && arch.includes('post_install_damage')) {
    ev(
      stAt(stPlus(actual.installation, 3), 17),
      'role:project_manager',
      'rework.raised',
      {
        id: 'RW-X',
        what: 'Wardrobe shutter scratched and a loft panel dented after installation; repanel ordered',
        room: 'MBR',
        cause: 'site',
        kind: 'post_install_damage',
        party: 'installer',
        debit: 'us',
        dueBy: isoDate(stPlus(actual.installation, 10)),
      },
      'Damage during the crew’s clean‑up'
    )
    if (done('handover')) ev(stPlus(actual.installation, 9), 'role:project_manager', 'rework.done', { id: 'RW-X' })
  }
  if (done('installation') && arch.includes('paint_inferior') && !paintEarly) {
    const at = stPlus(actual.installation, 5)
    ev(
      stAt(at, 10),
      'role:site_inspector',
      'service.done',
      { id: 'SVP', inspected: false },
      'Inferior paint, patchy finish; vendor to redo at their cost'
    )
    ev(stAt(at, 11), 'role:project_manager', 'service.scheduled', { id: 'SVP', at: stAt(stPlus(at, 4), 9) })
    if (done('handover')) {
      ev(stPlus(at, 4), 'role:project_manager', 'service.started', { id: 'SVP' })
      ev(stPlus(at, 6), 'role:site_inspector', 'service.done', { id: 'SVP', inspected: true })
    }
  }
  // ---- installation, quality, handover
  if (done('installation')) {
    const n = sp.snags || 0
    for (let q = 1; q <= n; q++)
      ev(stAt(stPlus(actual.installation, 1), 10 + (q % 4)), 'role:project_manager', 'snag.raised', {
        snagId: `S${q}`,
        module: `M0${1 + (q % 4)}`,
        product: pick(['Drawer', 'Shutter', 'Side panel', 'Handle', 'Skirting'], q),
        type: pick(['Alignment', 'Damaged', 'Silicone application uneven or missing', 'Not installed', 'Cleaning'], q),
        room: pick(
          pieces.filter((p) => p[3]).map((p) => p[3]),
          q
        ),
      })
    if (n)
      ev(stAt(stPlus(actual.installation, 2), 17), 'role:project_manager', 'snag.status', {
        snagIds: Array.from({ length: n }, (_, i) => `S${i + 1}`),
        status: 'open',
        approval: 'sent',
      })
    ev(stPlus(actual.installation, 1), 'role:project_manager', 'meeting.scheduled', {
      kind: 'iqc',
      at: stAt(stPlus(booked, OFF.installation_quality_check + totalShift), 10),
      with: T.qc,
    })
    if (done('installation_quality_check'))
      for (let q = 1; q <= n; q++)
        ev(stPlus(actual.installation_quality_check, 1), 'role:project_manager', 'snag.status', {
          snagId: `S${q}`,
          status: 'closed',
          approval: 'approved',
        })
  }
  if (arch.includes('short_shipment') && done('shutter_assembly'))
    ev(actual.shutter_assembly, 'role:project_manager', 'delivery.shortfall_resolved', { how: 'Reorder delivered and fitted' })
  if (sp.escalation && done('installation')) {
    ev(stAt(stPlus(actual.installation, 2), 20), 'customer', 'escalation.raised', {
      id: 'ES1',
      level: 'L1',
      about: 'Boxes stacked in the bedroom for two days while the ceiling finished',
      owner: 'project_manager',
    })
    ev(stAt(stPlus(actual.installation, 3), 10), 'role:project_manager', 'escalation.resolved', {
      id: 'ES1',
      resolution: 'Called the same morning; ceiling done, boxes moved, deep clean before QC',
    })
    ev(stAt(stPlus(actual.installation, 3), 10), 'sys:asr', 'meeting.transcribed', {
      kind: 'check_in',
      mode: 'call',
      participants: ['customer', 'project_manager'],
      durationMin: 12,
      excerpt:
        'Customer: I should not have to chase this. Us: you are right; the ceiling vendor lost two days and we should have held the delivery. It is done; the crew cleans today and QC is Thursday.',
      themes: ['escalation', 'site'],
      mood: 'frustrated',
      linkedTask: 'installation',
    })
  }
  if (done('handover')) {
    ev(actual.handover, 'customer', 'handover.signed', { docRef: `HO-${k}` })
    ev(actual.handover, 'sys:oms', 'warranty.issued', { years: 10, ref: `W-${k}` })
    ev(stPlus(actual.handover, 3), 'customer', 'nps.received', {
      score: sp.nps,
      comment:
        sp.nps >= 9
          ? 'Kitchen is exactly what we asked for; the team called before we had to.'
          : sp.nps >= 7
            ? 'Took longer than promised but we were told every time.'
            : 'Good finish, too many visits to get there.',
    })
    if (sp.warrantySnag) {
      ev(stPlus(actual.handover, 12), 'customer', 'snag.raised', {
        snagId: 'W1',
        module: 'M01',
        product: 'Drawer channel',
        type: 'Damaged',
        room: 'Kitchen',
        note: 'Soft‑close failed; warranty',
      })
      ev(stPlus(actual.handover, 15), 'role:project_manager', 'snag.status', { snagId: 'W1', status: 'closed', approval: 'approved' })
    }
  }
  // ---- task.done, with who did it
  for (const [tid] of ST_PLAN) if (actual[tid]) ev(actual[tid], ST_ACTOR[tid] || 'sys:oms', 'task.done', { taskId: tid })
  // ---- every customer‑present session is transcribed
  const sess = [
    ['site_measurement', 'measurement', 'designer_1', 55],
    ['site_masking', 'masking', 'designer_1', 45],
    ['design_sign_off', 'sign_off', 'designer_1', 70],
    ['kom_task', 'kom', 'project_manager', 40],
    ['installation_quality_check', 'iqc', 'project_manager', 60],
    ['handover', 'handover', 'project_manager', 50],
  ]
  sess.forEach(([tid, kind, who, mins], i) => {
    if (!actual[tid]) return
    ev(stAt(actual[tid], 11), 'sys:asr', 'meeting.transcribed', {
      kind,
      mode: 'in_person',
      participants: ['customer', who],
      durationMin: mins + (k % 3) * 5,
      excerpt: pick(ST_HEARD[kind], i),
      themes: [kind],
      mood: sp.mood[Math.min(i < 3 ? 1 : 2, sp.mood.length - 1)],
      linkedTask: tid,
    })
    if (kind === 'kom')
      ev(stAt(actual[tid], 12), 'sys:asr', 'commitment.heard', {
        byRole: 'project_manager',
        what: 'A progress call every Friday until handover',
        by: null,
        taskId: 'installation',
        kind: 'kom',
      })
  })
  // ---- the touch cadence: a recorded call every six days from booking, the next one always planned
  const end = actual.handover || (cold.includes('silence') ? stPlus(ST_T0, -14) : sp.unanswered || sp.harsh ? stPlus(ST_T0, -4) : ST_T0)
  for (let d = 6 + (k % 3), i = 0; stPlus(booked, d) < end; d += 6, i++) {
    const at = stPlus(booked, d)
    const who = done('production_start') && at >= actual.production_start ? 'project_manager' : 'community_manager'
    const [purpose, summary] = pick(ST_CALL, i)
    const mood =
      sp.mood[Math.min(Math.floor((i / Math.max(1, Math.ceil((end - booked) / ST_DAY / 6))) * sp.mood.length), sp.mood.length - 1)]
    const inbound = i % 4 === 1
    ev(stAt(at, 10 + (i % 5)), `role:${who}`, 'customer.contacted', {
      channel: i % 5 === 3 ? 'visit' : 'call',
      direction: inbound ? 'inbound' : 'outbound',
      purpose,
      summary,
      mood,
      recorded: true,
    })
    ev(stAt(at, 10 + (i % 5)), 'sys:asr', 'meeting.transcribed', {
      kind: 'check_in',
      mode: i % 5 === 3 ? 'in_person' : 'call',
      participants: ['customer', who],
      durationMin: 6 + (i % 4) * 3,
      excerpt: `${summary} ${pick(ST_HEARD.check_in, i)}`,
      themes: [purpose],
      mood,
      linkedTask: cur || 'handover',
    })
  }
  if (sp.unanswered) {
    const at = stPlus(ST_T0, -2)
    ev(stAt(at, 18, 40), 'customer', 'customer.contacted', {
      channel: 'call',
      direction: 'inbound',
      purpose: 'complaint',
      summary: 'Customer called asking for a firm date and a call back.',
      mood: 'anxious',
      recorded: true,
    })
    ev(stAt(at, 18, 40), 'sys:asr', 'meeting.transcribed', {
      kind: 'check_in',
      mode: 'call',
      participants: ['customer', done('production_start') ? 'project_manager' : 'community_manager'],
      durationMin: 6,
      excerpt: 'Customer: I have called twice; I need a date I can plan around. Please have someone call me back today.',
      themes: ['timeline', 'callback'],
      mood: 'anxious',
      linkedTask: cur || 'handover',
    })
  }
  if (sp.harsh)
    ev(stAt(stPlus(ST_T0, -3), 22, 10), 'customer', 'message', {
      speakerRole: 'customer',
      text: 'This is the third time the date has moved and nobody thought to tell me. I am done chasing. If I do not hear from a senior person tomorrow I will take this up formally.',
      channel: 'google_space',
      mood: 'frustrated',
    })
  if (!actual.handover && !cold.includes('silence') && !sp.unanswered && !sp.harsh) {
    const who = done('production_start') ? 'project_manager' : 'community_manager'
    ev(stAt(stPlus(ST_T0, -1), 17), `role:${who}`, 'customer.touch_planned', {
      at: stAt(stPlus(ST_T0, 2 + (k % 3)), 11),
      byRole: who,
      about: done('production_start') ? 'Site progress call' : 'Design progress call',
    })
  }
  // ---- the project manager's evidence: reached the site, photos, the customer told, vendors rated, handover closed.
  // A few are skipped on purpose, so the record has the gaps a real one has.
  {
    const geo = { lat: 0, lng: 0, ok: true, distM: 20 + (k % 60) }
    const pm = (at, type, data) => ev(at, 'role:project_manager', type, data)
    const visitAt = (at, purpose, extra) => pm(at, 'site.visit', { purpose, photos: 3 + (k % 4), geo, ...(extra || {}) })
    const skip = (n) => (k + n) % 5 === 0
    if (done('site_masking')) visitAt(stAt(actual.site_masking, 10), 'masking')
    if (done('dispatch')) {
      pm(stAt(stPlus(actual.dispatch, -3), 17), 'customer.notified', { milestone: 'delivery_date', channel: 'call' })
      if (!skip(1)) pm(stAt(stPlus(actual.dispatch, -2), 12), 'coordination.confirmed', { what: 'delivery_crew' })
    }
    if (done('deliver_at_site')) {
      visitAt(stAt(actual.deliver_at_site, 11), 'receive_delivery', {
        allReceived: !arch.includes('transit_damage') && !arch.includes('short_shipment'),
      })
      if (!skip(2))
        pm(stAt(stPlus(actual.deliver_at_site, -1), 18), 'customer.notified', { milestone: 'install_start', channel: 'message' })
    }
    if (done('segregation') && !skip(3)) pm(stAt(actual.segregation, 12), 'photos.uploaded', { kind: 'segregation', count: 4 + (k % 3) })
    if (done('carcass_assembly')) visitAt(stAt(actual.carcass_assembly, 10), 'install_visit', { stage: 'start' })
    if (done('shutter_assembly') && !skip(4)) visitAt(stAt(actual.shutter_assembly, 15), 'install_visit', { stage: 'mid' })
    if (done('installation')) visitAt(stAt(actual.installation, 16), 'install_visit', { stage: 'end' })
    for (const e of E.filter((x) => x.type === 'service.done'))
      visitAt(stAt(new Date(e.at), 17), 'service_check', { serviceId: e.data.id, passed: e.data.inspected !== false })
    if (done('installation_quality_check')) {
      visitAt(stAt(actual.installation_quality_check, 10), 'iqc')
      if (!skip(1)) visitAt(stAt(actual.installation_quality_check, 12), 'final_check', { photos: 8 })
    }
    if (done('ready_for_handover'))
      pm(stAt(actual.ready_for_handover, 18), 'customer.notified', { milestone: 'handover_date', channel: 'call' })
    if (done('handover')) {
      const vendors = E.filter((x) => x.type === 'service.ordered').map((x) => x.data)
      const parties = [{ party: 'installer', partyLabel: 'Installation crew', serviceId: null }].concat(
        vendors.map((v) => ({ party: v.kind, partyLabel: v.vendor ? `${v.vendor} · ${v.label}` : v.label, serviceId: v.id }))
      )
      parties.forEach((p, i) => {
        if (!skip(5 + i)) pm(stAt(actual.handover, 13 + (i % 4)), 'vendor.rated', { ...p, stars: 3 + ((k + i) % 3) })
      })
      pm(stAt(actual.handover, 12), 'handover.completed', { otp: true, gift: !skip(2), photos: 5, geo })
    }
  }
  // the site‑services vendors: the rules propose, HDS verifies the next day; the freshest orders still wait
  {
    let n = 0
    for (const e of E.filter((x) => x.type === 'service.ordered')) {
      const at = new Date(e.at)
      n++
      const pid = `PR-${id.slice(-4)}-V${n}`
      ev(stAt(at, 12), 'sys:rules', 'proposal.raised', {
        id: pid,
        kind: 'vendor',
        value: e.data.vendor,
        label: e.data.vendor,
        serviceId: e.data.id,
        team: 'hds',
        rule: 'least loaded vendor in the city, rating breaks ties',
        reasons: [`${e.data.label} in ${sp.city}`, 'Fewest open jobs this week', 'Rated well by our project managers'],
      })
      if (stPlus(at, 1) <= ST_T0) ev(stAt(stPlus(at, 1), 10), 'role:hds', 'proposal.confirmed', { id: pid })
    }
  }
  if (sp.cancelled) {
    const at = stPlus(booked, sp.cancelled.after)
    const kept = E.filter((e) => new Date(e.at) <= at && e.type !== 'customer.touch_planned')
    kept.push({
      at: stAt(at, 11),
      actor: 'customer',
      type: 'message',
      data: { speakerRole: 'customer', text: sp.cancelled.text, channel: 'google_space', mood: 'calm' },
    })
    kept.push({
      at: stAt(at, 15),
      actor: 'role:order_desk',
      type: 'order.status_set',
      data: { status: 'cancelled', paidPct: 5, refunded: false },
      reason: sp.cancelled.reason,
    })
    return { id, brand, events: kept }
  }
  return { id, brand, events: E }
}

export function compileStories() {
  return STORIES.map((sp, i) => compileStory(sp, i + 1))
}

/* ===================== data/roster_ids.js =====================
   Which Homebook test journey each SpaceCraft customer stands for, and the floor plan each journey's home is
   designed on. Homebook's test set is known only by customer ID (Ben-T-30200000NN); SpaceCraft's demo
   customers keep their own names here. A plan id is a template home in data/templates.js, or a plan in the plan
   library (spacecraft-plans) by its library id; ROSTER_PLAN_NAMES names a library plan on the start screen. */
window.ROSTER_IDS = {
  menon: 'Ben-T-3020000001',
  mehta: 'Ben-T-3020000002',
  kapoor: 'Ben-T-3020000003',
  rahul: 'Ben-T-3020000004',
};
window.ROSTER_PLANS = {
  'Ben-T-3020000001': 'test-2bhk-1180',
  'Ben-T-3020000002': 'plan-whatsapp-image-2026-04-21-at-23-34-03-lbr53',   // the open-kitchen 3 BHK (its home: TMP-OPEN-KITCHEN)
  'Ben-T-3020000003': 'lakeside-3bhk',
  'Ben-T-3020000004': 'test-1bhk-640',
  'Ben-T-3020000010': 'type-b3',   // journey 10 (conversations and memory): no sample customer here; its four versions were laid out on Type B3
};
window.ROSTER_PLAN_NAMES = {
  'plan-whatsapp-image-2026-04-21-at-23-34-03-lbr53': 'Open-kitchen 3 BHK',
};
// A journey whose home is already designed: its Homebook ID always opens this saved home (spacecraft-homes, by id),
// and the home carries the Homebook ID whatever its record says (js/homes.js openById, openHome).
window.ROSTER_HOMES = {
  'Ben-T-3020000002': 'tmp-open-kitchen',   // the open-kitchen 3 BHK with Options A and B; TMP-OPEN-KITCHEN opens it too
};

// Builds the task network for one classified quote. Each task has a "done" date; an edge says
// done(task) >= done(from) + gap, counted in the task's calendar. `work` is how many of those days are
// actual activity, used only to draw the bar. Only tasks whose scope is present are included.
//
// One function per phase, called in order; tasks are created in that order, which the scheduler relies on.
// A task may name its `team` (the crew that does it); wherever one crew follows a different one, the edge
// carries a hand-off gap. The promise window is not in this network: programme.js works out the programme
// from the network and adds the window edge on top.
import { v } from './values.js';
import { designDays } from './workmix.js';
import { toDay, toIso } from './calendar.js';

export const PHASES = [
  { id: 'design', label: 'Design' },
  { id: 'factory', label: 'Factory and dispatch' },
  { id: 'procure', label: 'Bought-in items' },
  { id: 'services', label: 'Site services' },
  { id: 'install', label: 'Installation' },
  { id: 'handover', label: 'QC and handover' },
];

// ---- Design: booking → All-Set-Go (OMS 55-day template offsets; design time by effort) ----
// The keys: masking can't happen before they are in hand, and everything on site comes after masking, so holding masking
// (and measurement, where it may not happen earlier) is all it takes to keep the whole plan behind possession.
function designTasks({ a, cls, T }) {
  const total = designDays(cls.profile, a); // measurement → 3D design and quote finalised
  const planning = Math.min(v(a, 'spacePlanning'), Math.max(1, total - 1));
  const { possession, measurementAllowed } = cls.site;
  T({ id: 'booking', phase: 'design', label: 'Order booked', customer: 'Book your order', milestone: true, owner: 'Sales', key: true, payment: 'Book Order' });
  T({ id: 'measurement', phase: 'design', label: 'Site measurement', customer: 'We measure your home', cal: 'site', work: 1, owner: 'Designer', presence: true, notBefore: measurementAllowed ? null : possession, deps: [{ from: 'booking', gap: v(a, 'measurement') }], key: true, source: 'oms' });
  T({ id: 'space_planning', phase: 'design', label: 'Space planning done', owner: 'Designer', work: 3, deps: [{ from: 'measurement', gap: planning }], source: 'oms' });
  T({ id: 'design_final', phase: 'design', label: '3D design and quote finalised', customer: 'Final design walkthrough with you', owner: 'Designer', presence: true, work: Math.min(10, total - planning), deps: [{ from: 'space_planning', gap: total - planning }], source: 'oms' });
  T({ id: 'design_payment', phase: 'design', label: 'Design validation payment', customer: 'Second payment', milestone: true, owner: 'Order desk', payment: 'Design Validation', deps: [{ from: 'design_final', gap: v(a, 'designPayment') }], source: 'tc' });
  T({ id: 'masking', phase: 'design', label: 'Site masking', customer: 'We mark the layout on your walls and floor', cal: 'site', work: 1, owner: 'Designer + PM', presence: true, notBefore: possession, deps: [{ from: 'design_payment', gap: v(a, 'masking') }], key: true, source: 'oms' });
  T({ id: 'final_qc', phase: 'design', label: 'Final drawings QC', owner: 'Design QC', work: 2, deps: [{ from: 'masking', gap: v(a, 'finalQc') }], source: 'oms' });
  T({ id: 'scope_approval', phase: 'design', label: 'Scope of work approved', owner: 'PM', work: 1, deps: [{ from: 'final_qc', gap: v(a, 'scopeApproval') }], source: 'oms' });
  T({ id: 'r2p', phase: 'design', label: 'All-Set-Go: sign-off, works contract, production payment', short: 'All-Set-Go / R2P', customer: 'Sign off the design and the works contract', milestone: true, owner: 'Customer + Order desk', presence: true, payment: 'Production Start', deps: [{ from: 'scope_approval', gap: v(a, 'signoff') }], key: true, source: 'oms' });
}

// ---- Factory and dispatch ----
function factoryTasks({ a, cls, T }) {
  const factory = v(a, 'factoryDays') + (cls.factoryExtra ? v(a, 'factoryExtra') : 0);
  T({ id: 'files_review', phase: 'factory', label: 'Factory assigned, files reviewed', owner: 'Planner', work: 3, deps: [{ from: 'r2p', gap: v(a, 'filesReview') }], source: 'oms' });
  T({ id: 'production_start', phase: 'factory', label: 'Production starts', milestone: true, owner: 'Factory', deps: [{ from: 'files_review', gap: v(a, 'productionStart') }], key: true, source: 'oms' });
  T({ id: 'produced', phase: 'factory', label: cls.factoryExtra ? 'Modules produced (includes PU / Armadio / Altus time)' : 'Modules produced', owner: 'Factory', work: factory, deps: [{ from: 'production_start', gap: factory }], source: cls.factoryExtra ? 'assumed' : 'oms' });
  T({ id: 'balance', phase: 'factory', label: 'Balance payment before dispatch', customer: 'Final payment', milestone: true, owner: 'Order desk', payment: 'Delivery of Materials', deps: [{ from: 'produced', gap: 0 }], source: 'tc' });
  T({ id: 'site_ready', phase: 'factory', label: 'Site ready for delivery', customer: 'Get the site ready for delivery', milestone: true, owner: 'Customer + PM', customerTask: true, deps: [{ from: 'r2p', gap: 0 }], source: 'oms' });
  T({ id: 'dispatch', phase: 'factory', label: 'Dispatch', milestone: true, owner: 'Planner', deps: [{ from: 'produced', gap: v(a, 'dispatchAfterProduced') }, { from: 'balance', gap: 1 }, { from: 'site_ready', gap: v(a, 'readinessBeforeDispatch') }], source: 'sop' });
  // Transit counts calendar days, but material only arrives on a site work day.
  T({ id: 'delivery', phase: 'factory', label: 'Material at site', customer: 'Your furniture arrives', milestone: true, cal: 'site', owner: 'Delivery', deps: [{ from: 'dispatch', gap: v(a, 'transit'), cal: 'cal' }], key: true, source: 'oms' });
}

// ---- Bought-in items, and custom work made off-site (custom-catalogue items, doors and windows) ----
function procureTasks({ a, cls, has, T, dep }) {
  if (has('lighting')) {
    T({ id: 'proc_stocked', phase: 'procure', label: 'Lights and stocked items ready to ship', owner: 'Procurement', work: v(a, 'stockedLead'), deps: [{ from: 'production_start', gap: 1 + v(a, 'stockedLead') }], source: 'assumed' });
    dep('dispatch', 'proc_stocked', 1);
  }
  if (has('appliance') || has('fixture')) T({ id: 'proc_appliances', phase: 'procure', label: 'Appliances at site', owner: 'Procurement', work: v(a, 'appliancesLead'), deps: [{ from: 'r2p', gap: v(a, 'appliancesLead') }], source: 'assumed' });
  if (has('loose_furniture')) T({ id: 'proc_loose', phase: 'procure', label: 'Loose furniture at site', owner: 'Procurement', work: v(a, 'looseFurnitureLead'), deps: [{ from: 'r2p', gap: v(a, 'looseFurnitureLead') }], source: 'assumed' });
  if (has('wallpaper') || has('wall_cladding') || has('decor')) T({ id: 'proc_decor', phase: 'procure', label: 'Wallpaper and décor materials at site', owner: 'Procurement', work: v(a, 'decorLead'), deps: [{ from: 'r2p', gap: v(a, 'decorLead') }], source: 'assumed' });

  const { factory, vendor } = cls.profile.custom;
  if (factory.count + vendor.count) {
    // The vendor needs notice (bandwidth), then the making time; doors and windows are made to size, so they take longer.
    const days = v(a, 'customVendorDays') + (vendor.count ? v(a, 'doorsWindowsExtra') : 0);
    T({ id: 'vendor_custom', phase: 'procure', label: 'Custom items made off-site (estimate)', owner: 'Vendor', team: 'custom', work: days, estimate: true, deps: [{ from: 'r2p', gap: v(a, 'customNotice') + days }], source: 'assumed' });
  }
}

// ---- Site services (electrical → ceiling). They no longer hold the modular delivery: they can be done while the
// installation is on, and installation completes when they are done (PD, 15 Oct 2026). Returns their ids. ----
function serviceTasks({ a, scope, cls, has, tasks, T, dep }) {
  const before = tasks.length;
  const lead = v(a, 'servicesLead');
  let prev = null;
  if (has('civil')) {
    T({ id: 'civil', phase: 'services', label: 'Civil work (tiling, masonry)', customer: 'Tiling and masonry', cal: 'site', owner: 'Vendor', team: 'civil', work: v(a, 'civil'), estimate: scope.civil.tier === 'C', deps: [{ from: 'r2p', gap: lead + v(a, 'civil') }], source: 'oms' });
    prev = 'civil';
  }
  if (has('electrical') || cls.toggles.includes('customer_electrical_shift')) {
    T({ id: 'electrical', phase: 'services', label: 'Electrical work', customer: 'Electrical work', cal: 'site', owner: 'Vendor', team: 'electrical', work: v(a, 'electrical'), deps: [{ from: 'r2p', gap: lead + v(a, 'electrical') }], source: 'oms' });
    if (prev) dep('electrical', prev, v(a, 'electrical'));
    prev = 'electrical';
  }
  if (has('false_ceiling')) {
    const g = v(a, 'falseCeiling') + v(a, 'ceilingInspection');
    T({ id: 'false_ceiling', phase: 'services', label: 'False ceiling done and inspected', customer: 'False ceiling', cal: 'site', owner: 'Vendor', team: 'ceiling', work: g, deps: [{ from: 'r2p', gap: lead + g }], source: 'oms' });
    if (prev) dep('false_ceiling', prev, g);
    prev = 'false_ceiling';
  }
  return tasks.slice(before).map((t) => t.id);
}

// ---- Installation: modular work, then what follows it. Returns the tasks installation completes on, and the modular days. ----
function installTasks({ a, cls, has, tasks, T, replacement }) {
  const modularDays = Math.max(2, Math.ceil(v(a, 'installBase') + v(a, 'installPerRoom') * (cls.fittedRoomCount || 1)));
  const carcassDays = Math.max(1, Math.ceil(modularDays * 0.55));
  T({ id: 'segregation', phase: 'install', label: 'Segregation', cal: 'site', owner: 'Install team', team: 'install', work: 1, deps: [{ from: 'delivery', gap: v(a, 'segregation') }], source: 'oms' });
  T({ id: 'carcass', phase: 'install', label: 'Carcass installation', cal: 'site', owner: 'Install team', team: 'install', work: carcassDays, deps: [{ from: 'segregation', gap: carcassDays }], source: 'assumed' });
  T({ id: 'modular_done', phase: 'install', label: 'Shutters fitted, modular installation done', customer: 'Your furniture is fitted', cal: 'site', owner: 'Install team', team: 'install', work: modularDays - carcassDays, deps: [{ from: 'carcass', gap: Math.max(1, modularDays - carcassDays) }], key: true, source: 'assumed' });
  const finishers = ['modular_done'];

  let afterCarcass = 'carcass';
  if (has('countertop') || cls.toggles.includes('customer_granite')) {
    T({ id: 'countertop', phase: 'install', label: 'Countertop fitted', customer: 'Kitchen countertop', cal: 'site', owner: 'Vendor', team: 'stone', work: v(a, 'countertop'), deps: [{ from: 'carcass', gap: v(a, 'countertop') }], source: 'assumed' });
    finishers.push('countertop'); afterCarcass = 'countertop';
  }
  if (has('appliance') || cls.toggles.includes('customer_hob_chimney')) {
    T({ id: 'appliances_install', phase: 'install', label: 'Appliances fitted', customer: 'Appliances fitted', cal: 'site', owner: 'Vendor', team: 'appliance', work: v(a, 'appliancesInstall'), deps: [{ from: afterCarcass === 'countertop' ? 'countertop' : 'modular_done', gap: v(a, 'appliancesInstall') }, { from: 'proc_appliances', gap: 0 }], source: 'assumed' });
    finishers.push('appliances_install');
  }
  if (has('plumbing')) {
    T({ id: 'plumbing', phase: 'install', label: 'Plumbing fixtures', cal: 'site', owner: 'Vendor', team: 'plumbing', work: v(a, 'plumbing'), deps: [{ from: afterCarcass, gap: v(a, 'plumbing') }], source: 'assumed' });
    finishers.push('plumbing');
  }

  // Custom work. Items made off-site are fitted once the modular work is in; work built on site follows (one crew does both).
  // How much there is to do stands in for the quantity: custom lines are lump sums, so their value is all we can measure.
  const { factory, site, vendor } = cls.profile.custom;
  const perDay = v(a, 'customValuePerDay');
  let beforePaint = 'modular_done';
  if (factory.count + vendor.count) {
    const fit = Math.max(1, Math.ceil(v(a, 'customFitBase') + (factory.value + vendor.value) / perDay));
    T({ id: 'custom_install', phase: 'install', label: 'Custom items fitted (estimate)', customer: 'Made-to-order carpentry fitted', cal: 'site', owner: 'Vendor', team: 'custom', work: fit, estimate: true, deps: [{ from: 'modular_done', gap: fit }, { from: 'vendor_custom', gap: fit }], source: 'assumed' });
    finishers.push('custom_install'); beforePaint = 'custom_install';
  }
  if (site.count) {
    const build = Math.max(1, Math.ceil(v(a, 'customSiteBase') + site.value / perDay));
    T({ id: 'custom_site', phase: 'install', label: 'Custom work built on site (estimate)', customer: 'Made-to-order carpentry built at your home', cal: 'site', owner: 'Vendor', team: 'custom', work: build, estimate: true, deps: [{ from: beforePaint, gap: build }], source: 'assumed' });
    finishers.push('custom_site'); beforePaint = 'custom_site';
  }

  let beforeDecor = beforePaint;
  if (has('painting')) {
    T({ id: 'painting', phase: 'install', label: 'Painting (after modular installation)', customer: 'Painting', cal: 'site', owner: 'Vendor', team: 'paint', work: v(a, 'painting'), deps: [{ from: beforePaint, gap: v(a, 'painting') }], source: 'oms' });
    finishers.push('painting'); beforeDecor = 'painting';
  }
  if (has('wallpaper')) {
    T({ id: 'wallpaper', phase: 'install', label: 'Wallpaper', customer: 'Wallpaper', cal: 'site', owner: 'Vendor', team: 'wallpaper', work: v(a, 'wallpaper'), deps: [{ from: beforeDecor, gap: v(a, 'wallpaper') }, { from: 'proc_decor', gap: v(a, 'wallpaper') }], source: 'assumed' });
    finishers.push('wallpaper');
  }
  if (has('wall_cladding') || has('decor')) {
    T({ id: 'wall_cladding', phase: 'install', label: 'Wall cladding and décor', customer: 'Wall panels and décor', cal: 'site', owner: 'Vendor', team: 'cladding', work: v(a, 'wallCladding'), deps: [{ from: beforeDecor, gap: v(a, 'wallCladding') }, ...(tasks.some((t) => t.id === 'proc_decor') ? [{ from: 'proc_decor', gap: v(a, 'wallCladding') }] : [])], source: 'assumed' });
    finishers.push('wall_cladding');
  }
  if (has('lighting') || has('fixture')) {
    T({ id: 'fixtures', phase: 'install', label: 'Lights, fans and fixtures', customer: 'Lights and fixtures', cal: 'site', owner: 'Vendor', team: 'electrical', work: v(a, 'fixtures'), deps: [{ from: beforeDecor, gap: v(a, 'fixtures') }, ...(has('false_ceiling') ? [{ from: 'false_ceiling', gap: v(a, 'fixtures') }] : []), ...(has('fixture') && !has('appliance') ? [{ from: 'proc_appliances', gap: v(a, 'fixtures') }] : [])], source: 'oms' });
    finishers.push('fixtures');
  }
  if (has('loose_furniture')) {
    T({ id: 'loose_placement', phase: 'install', label: 'Loose furniture placed', customer: 'Loose furniture placed', cal: 'site', owner: 'Vendor', team: 'furniture', work: v(a, 'loosePlacement'), deps: [{ from: beforeDecor, gap: v(a, 'loosePlacement') }, { from: 'proc_loose', gap: v(a, 'loosePlacement') }], source: 'assumed' });
    finishers.push('loose_placement');
  }
  // A part found damaged or missing at unpacking (Roster's delivery shortfall) is re-made, shipped and fitted:
  // installation completes when it is in, at most snagOrderDays after it was found (PD, 15 Oct 2026).
  if (replacement && replacement.found) {
    const n = v(a, 'snagOrderDays');
    T({ id: 'replacement', phase: 'install', label: 'Replacement parts made, shipped and fitted', customer: 'Replacement parts fitted', owner: 'Factory + PM', work: n, foundOn: replacement.found, notBefore: toIso(toDay(replacement.found) + n), deps: [{ from: 'segregation', gap: 0 }], source: 'assumed' });
    finishers.push('replacement');
  }
  if (has('cleaning')) {
    T({ id: 'deep_clean', phase: 'install', label: 'Deep clean', cal: 'site', owner: 'Vendor', team: 'cleaning', work: v(a, 'deepClean'), deps: finishers.map((f) => ({ from: f, gap: v(a, 'deepClean') })), source: 'assumed' });
    finishers.push('deep_clean');
  }
  return { finishers, modularDays };
}

// ---- Installation complete, QC, snag orders, handover, move-in ----
function handoverTasks({ a, cls, T }, finishers) {
  T({ id: 'install_complete', phase: 'install', label: 'Installation complete', customer: 'Everything installed', milestone: true, key: true, cal: 'site', owner: 'PM', deps: finishers.map((f) => ({ from: f, gap: 0 })), source: 'assumed' });
  T({ id: 'iqc', phase: 'handover', label: 'Installation QC', cal: 'site', owner: 'Install QC', work: 1, deps: [{ from: 'install_complete', gap: v(a, 'iqc') }], source: 'sop' });
  // QC can find a part that is damaged or missing: it is re-made, shipped and fitted before handover.
  if (cls.snagOrders) T({ id: 'snag_orders', phase: 'handover', label: 'Snag parts re-made, shipped and fitted (estimate)', owner: 'Factory + PM', work: v(a, 'snagOrderDays'), estimate: true, deps: [{ from: 'iqc', gap: v(a, 'snagOrderDays') }], source: 'assumed' });
  T({ id: 'ready_handover', phase: 'handover', label: 'Snags closed, ready for handover', cal: 'site', owner: 'PM', work: v(a, 'snags'), deps: [{ from: 'iqc', gap: v(a, 'snags') }, ...(cls.snagOrders ? [{ from: 'snag_orders', gap: 0 }] : [])], source: 'sop' });
  T({ id: 'handover', phase: 'handover', label: 'Handover', customer: 'Handover of your home', milestone: true, cal: 'site', owner: 'PM', presence: true, deps: [{ from: 'ready_handover', gap: v(a, 'handover') }], key: true, source: 'sop' });
  T({ id: 'move_in', phase: 'handover', label: 'Move-in', customer: 'You move in', milestone: true, owner: 'Customer', deps: [{ from: 'handover', gap: v(a, 'moveInBuffer') }], key: true, source: 'assumed' });
}

// One crew leaves and a different one arrives: that takes a day on site. Cleaning and unloading crews are booked ahead and don't count.
function applyHandoffs(tasks, cls, a) {
  const gap = v(a, 'handoffGap');
  const byId = new Map(tasks.map((t) => [t.id, t]));
  for (const t of tasks) {
    if (!t.team || !cls.profile.teamInfo[t.team]?.coordinates) continue;
    for (const d of t.deps) {
      const from = byId.get(d.from);
      if (from?.team && from.team !== t.team) d.gap += gap;
    }
  }
}

// The installation week (PD, 15 Oct 2026): from material at site to everything installed takes a week at most, not
// counting replacement parts. Trades on site work alongside the installation crew, so where the site work in sequence
// runs longer, its gaps are drawn in together until it fits. The modular crew's own steps keep a day each. Made-to-order
// carpentry (fitted or built on site) is not in the week: it keeps its own estimate, and installation waits for it.
const CORE = new Set(['segregation', 'carcass', 'modular_done']);
function fitInstallWeek(tasks, a) {
  const cap = v(a, 'installWeek');
  const site = tasks.filter((t) => t.phase === 'install' && t.id !== 'replacement' && !t.estimate);
  const inSite = new Set(['delivery', ...site.map((t) => t.id)]);
  const spanOf = (gapOf) => {
    const at = { delivery: 0 };
    for (const t of site) at[t.id] = Math.max(0, ...t.deps.filter((d) => inSite.has(d.from) && at[d.from] !== undefined).map((d) => at[d.from] + gapOf(t, d)));
    return at.install_complete ?? 0;
  };
  const natural = spanOf((t, d) => d.gap);
  if (natural <= cap) return;
  const fit = (f) => (t, d) => Math.max(CORE.has(t.id) && d.gap > 0 ? 1 : 0, Math.round(d.gap * f));
  let f = cap / natural;
  while (f > 0 && spanOf(fit(f)) > cap) f = Math.max(0, f - 0.05);
  const g = fit(f);
  for (const t of site) {
    for (const d of t.deps) if (inSite.has(d.from)) d.gap = g(t, d);
    if (t.work) t.work = Math.max(1, Math.round(t.work * f));
  }
}

export function buildNetwork(cls, a, { replacement = null } = {}) {
  const scope = cls.scope;
  const tasks = [];
  const b = {
    a, cls, scope, tasks, replacement,
    has: (k) => Boolean(scope[k]),
    T: (t) => { tasks.push({ deps: [], work: 0, cal: 'cal', ...t }); return t.id; },
    dep: (id, from, gap) => { tasks.find((t) => t.id === id).deps.push({ from, gap }); },
  };

  designTasks(b);
  factoryTasks(b);
  procureTasks(b);
  const services = serviceTasks(b);
  const { finishers, modularDays } = installTasks(b);
  handoverTasks(b, [...finishers, ...services]);

  // Guard against a dependency on a task that isn't in scope.
  const ids = new Set(tasks.map((t) => t.id));
  for (const t of tasks) t.deps = t.deps.filter((d) => ids.has(d.from));
  applyHandoffs(tasks, cls, a);
  fitInstallWeek(tasks, a);
  return { tasks, modularDays };
}

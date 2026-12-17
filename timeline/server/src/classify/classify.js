// Tags every quote line with a delivery tier (A / B / C), a scheduling kind, a fulfilment path and a
// reason that cites the quote's own T&Cs. Pure function of (quote, rulebook, overrides, assumptions).
import { allItems } from '../model/quote.js';
import { buildProfile, customWhere, teamOf } from '../schedule/workmix.js';

export const TIER_ORDER = { A: 0, B: 1, C: 2 };
export const maxTier = (...tiers) => tiers.filter(Boolean).reduce((a, b) => (TIER_ORDER[b] > TIER_ORDER[a] ? b : a), 'A');

const compiled = new WeakMap();
function compile(rulebook) {
  if (!compiled.has(rulebook)) {
    compiled.set(rulebook, rulebook.rules.map((r) => ({
      ...r,
      re: {
        group: r.group ? new RegExp(r.group, 'i') : null,
        shutter: r.shutter ? new RegExp(r.shutter, 'i') : null,
        any: r.any ? new RegExp(r.any, 'i') : null,
      },
    })));
  }
  return compiled.get(rulebook);
}

function matches(rule, ctx) {
  if (rule.section && rule.section !== ctx.section) return false;
  if (rule.re.group && !rule.re.group.test(ctx.group)) return false;
  if (rule.re.shutter && !rule.re.shutter.test(ctx.shutter)) return false;
  if (rule.re.any && !rule.re.any.test(ctx.all)) return false;
  if (rule.tag && !ctx.tags.includes(rule.tag)) return false;
  return true;
}

function describe(rule) {
  return { ruleId: rule.id, ruleClass: rule.class ?? rule.id, tier: rule.tier, kind: rule.kind, path: rule.path, label: rule.label, tc: rule.tc, customerText: rule.customerText, catalogue: rule.catalogue ?? null };
}

// ---------- one line ----------

// What a rule is tested against: the line's section, group, finish, tags and everything it says about itself.
function lineContext({ item, section, group }) {
  return {
    section: section.kind,
    group: group.name || '',
    shutter: item.shutter?.raw || '',
    tags: item.tags || [],
    all: [item.name, group.name, item.shutter?.raw, item.carcass?.material, item.productCategory, item.brand,
      ...(item.internals || [])].filter(Boolean).join(' · '),
  };
}

// The highest-tier rule that matches wins; a line no rule matches takes its section's default.
function tagLine(entry, rules, rulebook, override = {}) {
  const { item, room, section, group } = entry;
  const hits = rules.filter((r) => matches(r, lineContext(entry)));
  const top = hits.length ? hits.reduce((a, b) => (TIER_ORDER[b.tier] > TIER_ORDER[a.tier] ? b : a)) : null;
  const base = top ? describe(top) : { ruleId: `default_${section.kind}`, ...rulebook.sectionDefaults[section.kind], catalogue: null };

  const flags = [...new Set(hits.flatMap((h) => h.flags || []))];
  // Fitted modules with no special rule are ordinary factory work; anything else unmatched needs a look.
  if (!(hits.length > 0 || section.kind === 'fitted')) flags.push('unmatched');
  if (hits.some((h) => h.confidence === 'check') && !flags.includes('check')) flags.push('check');

  // Custom work is made in a factory or built on site, which changes where it sits in the schedule.
  const ruled = ['custom_carpentry', 'doors_windows'].includes(base.kind) ? customWhere(rulebook, { kind: base.kind, name: item.name, group: group.name }) : null;
  const made = ruled && override.where && ruled.where !== 'vendor' ? { where: override.where, by: 'override' } : ruled;
  if (made?.by === 'default') flags.push('where_check');

  return {
    id: item.id,
    room: room.name,
    roomType: room.type,
    section: section.kind,
    group: group.name,
    name: item.name,
    price: item.price,
    qty: item.qty,
    unit: item.unit,
    finish: item.shutter?.finish ?? null,
    ...base,
    team: teamOf(rulebook, base),
    where: made?.where ?? null,
    ruleWhere: ruled?.where ?? null,
    whereBy: made?.by ?? null,
    ruleTier: base.tier,
    tier: override.tier && TIER_ORDER[override.tier] !== undefined ? override.tier : base.tier,
    flags,
    overridden: Boolean(override.tier && override.tier !== base.tier),
    excluded: Boolean(override.excluded),
    alsoMatched: hits.filter((h) => h !== top).map((h) => h.id),
  };
}

// ---------- the whole quote ----------

// Rules that look at the quote as a whole (woodwork over ₹15 lakh) and the customer-scope toggles switched on.
function quoteLevel(quote, rulebook, assumptions, overrides) {
  const a = assumptions?.values ?? {};
  const basis = a.woodworkBasis?.value ?? 'payable';
  const threshold = a.woodworkThreshold?.value ?? 1500000;
  const value = quote.woodwork?.[basis] ?? 0;
  const woodworkRule = rulebook.quoteRules.find((r) => r.id === 'woodwork_over_15l');
  return {
    quoteRules: woodworkRule && value > threshold ? [{ ...woodworkRule, value, basis, threshold }] : [],
    toggles: (rulebook.toggles || []).filter((t) => overrides.toggles?.[t.id]).map((t) => ({ ...t })),
    woodwork: { value, basis, threshold, over: value > threshold, gross: quote.woodwork?.gross, payable: quote.woodwork?.payable },
  };
}

// Drivers: every rule class (or quote rule / toggle) that puts the quote above Type A.
function buildDrivers(included, quoteRules, toggles) {
  const byRule = new Map();
  for (const l of included) {
    if (TIER_ORDER[l.tier] === 0) continue;
    const key = l.overridden ? `override_${l.tier}` : (l.ruleClass || l.ruleId);
    const d = byRule.get(key) ?? {
      id: key, source: l.overridden ? 'override' : 'line', tier: l.tier, kind: l.kind, label: l.overridden ? `Lines set to Type ${l.tier} by hand` : l.label,
      tc: l.overridden ? 'Manual override in scope review' : l.tc, customerText: l.customerText, lineIds: [], rooms: new Set(), value: 0,
    };
    d.lineIds.push(l.id); d.rooms.add(l.room); d.value += l.price;
    byRule.set(key, d);
  }
  return [
    ...[...byRule.values()].map((d) => ({ ...d, rooms: [...d.rooms], count: d.lineIds.length })),
    ...quoteRules.map((r) => ({ id: r.id, source: 'quote', tier: r.tier, kind: 'quote', label: r.label, tc: r.tc, customerText: r.customerText, lineIds: [], rooms: [], count: 0, value: r.value })),
    ...toggles.map((t) => ({ id: t.id, source: 'toggle', tier: t.tier, kind: t.kind, label: t.label, tc: t.tc, customerText: t.customerText, lineIds: [], rooms: [], count: 0, value: 0 })),
  ].sort((x, y) => TIER_ORDER[y.tier] - TIER_ORDER[x.tier] || y.value - x.value);
}

// What the scheduler needs: which kinds of work are in scope, where, and any flags that add time.
function buildScope(included, toggles) {
  const kinds = {};
  for (const l of included) {
    const k = kinds[l.kind] ??= { kind: l.kind, count: 0, value: 0, rooms: new Set(), tier: 'A', flags: new Set() };
    k.count++; k.value += l.price; k.rooms.add(l.room); k.tier = maxTier(k.tier, l.tier);
    l.flags.forEach((f) => k.flags.add(f));
  }
  for (const t of toggles) kinds[t.kind] ??= { kind: t.kind, count: 0, value: 0, rooms: new Set(), tier: t.tier, flags: new Set() };
  return Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, { ...v, rooms: [...v.rooms], flags: [...v.flags] }]));
}

/**
 * @param quote      normalised Quote
 * @param rulebook   data/rulebook.json
 * @param options    { overrides: { items: { [id]: { tier?, excluded?, where? } }, toggles: { [toggleId]: true },
 *                                  snagOrders?: boolean, site?: { possession?: iso, measurementAllowed?: boolean } }, assumptions }
 */
export function classifyQuote(quote, rulebook, { overrides = {}, assumptions } = {}) {
  const rules = compile(rulebook);
  const itemOverrides = overrides.items ?? {};
  const lines = allItems(quote).map((entry) => tagLine(entry, rules, rulebook, itemOverrides[entry.item.id]));
  const included = lines.filter((l) => !l.excluded);

  const { quoteRules, toggles, woodwork } = quoteLevel(quote, rulebook, assumptions, overrides);
  const tier = maxTier(...included.map((l) => l.tier), ...quoteRules.map((r) => r.tier), ...toggles.map((t) => t.tier));
  const fittedRooms = new Set(included.filter((l) => l.section === 'fitted').map((l) => l.room));
  const inTier = (t) => included.filter((l) => l.tier === t).length;
  const site = overrides.site ?? {};

  return {
    tier,
    lines,
    drivers: buildDrivers(included, quoteRules, toggles),
    quoteRules,
    toggles: toggles.map((t) => t.id),
    scope: buildScope(included, toggles),
    factoryExtra: included.some((l) => l.flags.includes('factory_extra')),
    fittedRoomCount: fittedRooms.size,
    profile: buildProfile(included, toggles, rulebook, fittedRooms.size),
    // what-ifs and site facts that shape the schedule but not the tier
    snagOrders: Boolean(overrides.snagOrders),
    site: { possession: site.possession || null, measurementAllowed: site.measurementAllowed !== false },
    woodwork,
    counts: {
      lines: lines.length,
      excluded: lines.length - included.length,
      byTier: { A: inTier('A'), B: inTier('B'), C: inTier('C') },
      needsReview: included.filter((l) => l.flags.includes('unmatched') || l.flags.includes('check') || l.flags.includes('where_check')).length,
      overridden: lines.filter((l) => l.overridden).length,
    },
  };
}

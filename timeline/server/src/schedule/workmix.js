// The work mix: what the quote asks for on site and at the vendors, and what that does to the programme.
//
//   profile   who is on site (teams), where custom work is made, how much of the quote is modular
//   design    how long design takes (by how much there is to design, not by price)
//   risk      days the programme holds back for coordination, custom vendors and snag orders
//   choose    the smallest programme (45 / 55 / 75 days) that covers the work plus that risk
//   contract  what the quote's own T&C promises, to set beside the computed programme
//
// All of it is a pure function of the classified quote and the assumptions.
import { v } from './values.js';

const BESPOKE = ['custom_carpentry', 'doors_windows', 'wall_cladding', 'false_ceiling', 'civil'];
const CUSTOM = ['custom_carpentry', 'doors_windows'];

// ---------- where a custom line is made ----------

/** 'factory' | 'site' | 'vendor' for one custom line, and whether that came from a rule or from the default. */
export function customWhere(rulebook, line) {
  if (line.kind === 'doors_windows') return { where: 'vendor', by: 'rule' };
  const cw = rulebook.customWhere;
  if (!cw) return { where: 'site', by: 'default' };
  const text = `${line.name} ${line.group || ''}`;
  const rule = cw.rules.find((r) => new RegExp(r.match, 'i').test(text));
  return rule ? { where: rule.where, by: 'rule', why: rule.why } : { where: cw.default, by: 'default' };
}

// ---------- who does a line's work ----------

export function teamOf(rulebook, line) {
  if (!line) return null;
  if (line.path === 'make') return 'install';
  return rulebook.kindTeam?.[line.kind] ?? null;
}

// ---------- the profile ----------

/**
 * @param included  the quote's lines still in scope, tagged by the classifier (kind, path, where, price)
 * @param toggles   customer-scope toggles switched on (each may name the team that then does the work)
 */
export function buildProfile(included, toggles, rulebook, fittedRooms) {
  const info = rulebook.teams ?? {};
  const byTeam = new Map();
  const touch = (id) => {
    if (!id || !info[id]) return null;
    if (!byTeam.has(id)) byTeam.set(id, { id, ...info[id], kinds: new Set(), lines: 0, value: 0 });
    return byTeam.get(id);
  };
  for (const l of included) {
    const t = touch(l.team);
    if (!t) continue;
    t.kinds.add(l.kind); t.lines++; t.value += l.price;
  }
  for (const t of toggles) { const team = touch(t.team); if (team) team.kinds.add(t.id); }

  const teams = [...byTeam.values()].map((t) => ({ ...t, kinds: [...t.kinds] })).sort((x, y) => y.value - x.value);
  const custom = { factory: { count: 0, value: 0 }, site: { count: 0, value: 0 }, vendor: { count: 0, value: 0 } };
  for (const l of included) if (CUSTOM.includes(l.kind) && l.where) { custom[l.where].count++; custom[l.where].value += l.price; }

  const value = included.reduce((s, l) => s + l.price, 0);
  const modular = included.filter((l) => l.kind === 'modular').reduce((s, l) => s + l.price, 0);
  const customValue = included.filter((l) => CUSTOM.includes(l.kind)).reduce((s, l) => s + l.price, 0);
  const kinds = new Set(included.map((l) => l.kind));
  return {
    teams,
    teamInfo: info,
    outside: teams.filter((t) => t.outside && t.coordinates).length,
    custom,
    mix: {
      value, modular, customValue,
      modularShare: value ? modular / value : 0,
      customShare: value ? customValue / value : 0,
      trades: [...kinds].filter((k) => k !== 'modular' && k !== 'misc_service').length,
      bespoke: BESPOKE.filter((k) => kinds.has(k)),
      fittedRooms,
    },
  };
}

// ---------- design time: by effort ----------

/** Days from measurement to the 3D design and quote being finalised. Grows with rooms and bespoke trades; bounded by the SOP's range. */
export function designDays(profile, a) {
  const base = v(a, 'spacePlanning') + v(a, 'designFinalisation');
  const extra = v(a, 'designPerRoom') * (profile.mix.fittedRooms - v(a, 'designTypicalRooms')) + v(a, 'designPerBespoke') * profile.mix.bespoke.length;
  return Math.min(v(a, 'designMax'), Math.max(v(a, 'designMin'), Math.round(base + extra)));
}

// ---------- risk ----------

/** Days the programme holds back. The snag allowance stays even when a snag order is a task on the plan: the promise is made before QC. */
export function riskFor(profile, a) {
  const items = [];
  const n = profile.outside;
  if (n) items.push({ id: 'teams', label: `${n} outside ${n === 1 ? 'crew' : 'crews'} to book and sequence`, days: n * v(a, 'riskPerTeam') });
  if (profile.custom.factory.count + profile.custom.vendor.count) items.push({ id: 'custom_make', label: 'Custom items made off-site by a vendor', days: v(a, 'riskCustomMake') });
  if (profile.custom.site.count) items.push({ id: 'custom_site', label: 'Custom work built on site', days: v(a, 'riskCustomSite') });
  items.push({ id: 'snags', label: 'Snag orders (chance × making time)', days: Math.ceil((v(a, 'snagOrderChance') / 100) * v(a, 'snagOrderDays')) });
  return { items, days: Math.ceil(items.reduce((s, i) => s + i.days, 0)) };
}

// ---------- the programme ----------

/** The smallest programme that covers `required` days; beyond the longest it is an exception with its own estimate. */
export function chooseProgramme(required, a) {
  const buckets = [v(a, 'bucketA'), v(a, 'bucketB'), v(a, 'bucketC')];
  const hit = buckets.find((b) => required <= b);
  return { buckets, bucket: hit ?? null, days: hit ?? Math.ceil(required), exception: hit === undefined };
}

// ---------- the contract ----------

/**
 * What the quote's T&C promises (Type A 45 days, B 55, C no guarantee), counted to installation done, and whether the
 * work mix is likely to keep it. `installDays` is the natural time from All-Set-Go to installation done.
 */
export function contractFor(tier, a, installDays, riskDays) {
  const days = tier === 'A' ? v(a, 'windowA') : tier === 'B' ? v(a, 'windowB') : null;
  const base = { tier, days, estimate: tier === 'C', endsAt: 'install_complete', penaltyPerDay: v(a, 'penaltyPerDay'), naturalDays: installDays, riskDays };
  if (days === null) return { ...base, status: 'no_guarantee', exposureDays: 0, exposure: 0 };
  const certain = Math.max(0, installDays - days);
  const likely = Math.max(0, installDays + riskDays - days);
  const status = certain > 0 ? 'will_miss' : likely > 0 ? 'at_risk' : 'covered';
  return { ...base, status, exposureDays: likely, exposure: likely * base.penaltyPerDay };
}

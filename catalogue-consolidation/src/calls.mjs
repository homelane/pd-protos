// Catalogue Consolidation (Project Atom), step 2: our draft keep or discard call on every live module (PD, 28 Nov 2026:
// "go ahead with the keep or discard calls on modules"). A proposal, never a decision: the Keep or Discard buttons record
// PD's end state, and the Category team makes each switch through the impact check.
// The rules, in order, start from the artifact's own module rule and add step 2's (PD's box rule, the sets, pricing):
//   1. No home chose it in 12 months: Discontinue if it is older than 6 months, else Keep (too new to judge).
//   2. Its box is a box another set already has, under the same code (a storage W1S on the kitchen's W1S box): Merge
//      into that module, one module across rooms.
//   3. On a box with other live modules (PD: "fold them into one module"): the box's configurations (its inner set,
//      drawers and number of fronts, whatever the front's material or opening) are ranked by the pieces homes chose, for
//      its brand; the most chosen are its presets (up to 6, until they carry 80% of the box's pieces), each kept under its
//      most chosen plain code. Every other module on the box is Merged into it: a front variant (G-profile, Gola,
//      push-to-open, glass) into its configuration's preset, the rest as a configuration on the box.
//   The kitchen is the home of a box it shares: a storage or loft module on a kitchen box under the same code merges
//   into the kitchen's, never the other way.
//   4. Otherwise: Close to new designs if no home chose it in the last 6 months (homes from earlier may still be in
//      production, and nothing is discontinued while a project uses it); Keep at or above the low-use line (0.1% of the
//      brand's homes in the set, the artifact's demand line); else Review.
//   A module whose material margin after discount is under PD's floor keeps its call and is flagged to reprice: margin
//   never cuts a module, it only says what to fix (src/pricing.mjs).
// Run: npm run calls (after npm run modules and npm run pricing). Writes .data/calls.json. Reads only.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, '.data');
const MA = path.resolve(ROOT, '../Module Analytics Alterego');
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
export const SETS = ['kitchen', 'wardrobes', 'other'];
export const CALLS = ['Keep', 'Merge', 'Close to new designs', 'Review', 'Discontinue'];
export const RULES = { asOf: '2026-11-28', newSince: '2026-05-28', lowShare: 0.001, presetCover: 0.8, presetMax: 6, floor: 0 }; // floor: value removed for the public copy
const fmt = (n) => Math.round(n).toLocaleString('en-IN');

/** which front a code's variant carries: G-profile, push-to-open, aluminium glass or glass (Gola changes the box, K9,
 *  so a Gola module is a box of its own, not a front variant); null for a plain front */
export function frontKind(code) {
  const c = String(code);
  if (/^(GP-|G-)/i.test(c)) return 'a G-profile front';
  if (/AGS|alu/i.test(c)) return 'an aluminium glass front';
  if (/\dGS|GS\d|glass/i.test(c)) return 'a glass front';
  if (/PO\b|POPS|-PO-|PO-|DRPO|SPO/i.test(c)) return 'a push-to-open front';
  return null;
}
export const frontVariant = (code) => (frontKind(code) ? 1 : 0);

/** a module's configuration on its box: its inner set, its drawers and how many fronts, not the fronts' material */
export function configOf(m) {
  const fronts = (m.frontSet ?? []).reduce((a, f) => a + (Number((String(f).match(/^(\d+) x /) ?? [])[1]) || 1), 0);
  return `${(m.innerSet ?? []).join('+')}|${m.drawers ?? 0}|${fronts}`;
}
/** the presets of a box for a brand: its most chosen configurations until they carry presetCover of its pieces (at most
 *  presetMax), each kept under its most chosen plain code; returns preset ids and, for every configuration, its preset */
export function presetsOf(mods, R = RULES) {
  const used = mods.filter((m) => (m.use?.pieces ?? 0) > 0), cfg = new Map();
  for (const m of used) { const k = configOf(m), c = cfg.get(k) ?? { k, pieces: 0, mods: [] }; c.pieces += m.use.pieces; c.mods.push(m); cfg.set(k, c); }
  const ranked = [...cfg.values()].sort((a, b) => b.pieces - a.pieces), all = used.reduce((a, m) => a + m.use.pieces, 0);
  const ids = new Set(), byConfig = new Map();
  let got = 0;
  for (const c of ranked) {
    if (ids.size >= R.presetMax || (ids.size && got >= all * R.presetCover)) break;
    const lead = [...c.mods].sort((a, b) => (frontVariant(a.code) - frontVariant(b.code)) || b.use.pieces - a.use.pieces)[0];
    ids.add(lead.id); byConfig.set(c.k, lead); got += c.pieces;
  }
  return { ids, byConfig };
}

/** one module's call, from its facts and its box's presets */
export function callOf(m, ctx, R = RULES) {
  const homes = m.use?.homes ?? 0, h2 = m.use?.h2 ?? 0, share = homes / Math.max(1, ctx.brandHomes);
  const created = ctx.created ?? null;
  if (!homes) {
    if (created && created > R.newSince) return { call: 'Keep', rule: 'new', reason: `Too new to judge: created ${created}, no home has chosen it yet.` };
    return { call: 'Discontinue', rule: 'unused', reason: `No home chose it in 12 months${created ? `; in Nucleus since ${created}` : ''}.` };
  }
  const same = (m.alsoBox ?? []).find((a) => a.codes.includes(m.code) && SETS.indexOf(a.set) < SETS.indexOf(ctx.set));
  if (same) return { call: 'Merge', rule: 'other-set', into: `${same.scope}: ${m.code}`, reason: `The same box as ${same.scope}' ${m.code}: one module across rooms, its depth, fronts and finish a choice.` };
  if (m.box && ctx.boxMates > 1) {
    const ps = ctx.presets.ids, mine = ctx.presets.byConfig.get(configOf(m));
    if (ps.has(m.id)) {
      if (!h2) return { call: 'Close to new designs', rule: 'quiet-preset', reason: `A configuration of its box, but no home chose it in the last 6 months; homes from earlier may still be in production.` };
      return { call: 'Keep', rule: 'preset', reason: `A configuration of its box: the most chosen code of one of its most chosen configurations (${fmt(m.use.pieces)} pieces; ${ctx.boxMates} modules on the box).` };
    }
    if (mine) return { call: 'Merge', rule: 'front', into: mine.code, reason: `The same configuration as ${mine.code}, a configuration of its box, with ${frontKind(m.code) ?? 'another front'}: its front becomes a choice on ${mine.code}.` };
    return { call: 'Merge', rule: 'box', into: ctx.presetCodes.join(', '), reason: `A less chosen configuration of its box: its inner set, drawers or fronts become a choice on the box, whose configurations are ${ctx.presetCodes.join(', ')}.` };
  }
  if (!h2) return { call: 'Close to new designs', rule: 'quiet', reason: 'No home chose it in the last 6 months; homes from earlier in the year may still be in production.' };
  if (share >= R.lowShare) return { call: 'Keep', rule: 'used', reason: `Its own design, chosen by ${fmt(homes)} homes (${(share * 100).toFixed(share < 0.01 ? 2 : 1)}% of the brand's homes in the set).` };
  return { call: 'Review', rule: 'low', reason: `Its own design, chosen by only ${fmt(homes)} homes (under ${R.lowShare * 100}% of the brand's homes in the set).` };
}

export function buildCalls(R = RULES) {
  const MODS = read(path.join(MA, '.data/modules.json'), { modules: [] }), created = new Map(MODS.modules.map((m) => [m.id, m.created])), codeOf = new Map(MODS.modules.map((m) => [m.id, m.name]));
  const pricing = read(path.join(DATA, 'pricing.json'), { sets: {} }), settings = read(path.join(DATA, 'settings.json'), {});
  const floor = settings.margins?.floor != null ? settings.margins.floor / 100 : R.floor;
  const out = { made: new Date().toISOString(), rules: { ...R, floor, floorSet: settings.margins?.floor != null }, sets: {} };
  for (const set of SETS) {
    const M = read(path.join(DATA, `modules-${set}.json`), null); if (!M) continue;
    const live = M.modules.filter((m) => m.live), P = pricing.sets?.[set]?.modules ?? {};
    const homes = { HL: M.homesTotal?.HL ?? 0, DC: M.homesTotal?.DC ?? 0 };
    const byBox = new Map(); for (const m of live) if (m.box) byBox.set(m.box, [...(byBox.get(m.box) ?? []), m]);
    const presets = new Map(), none = { ids: new Set(), byConfig: new Map() };
    for (const [b, v] of byBox) for (const br of ['HL', 'DC']) { const w = v.filter((m) => (m.brand === 'HL') === (br === 'HL')); presets.set(`${b}|${br}`, presetsOf(w, R)); }
    const mods = {};
    for (const m of live) {
      const br = m.brand === 'HL' ? 'HL' : 'DC', ps = (m.box && presets.get(`${m.box}|${br}`)) || none;
      const presetCodes = live.filter((x) => ps.ids.has(x.id)).sort((a, b) => b.use.pieces - a.use.pieces).map((x) => x.code);
      const c = callOf(m, { set, brandHomes: homes[br], created: created.get(m.id), boxMates: m.boxMates, presets: ps, presetCodes }, R);
      const q = P[m.id]?.quote, flags = [];
      if (q?.margin != null && q.margin < floor && ['Keep', 'Merge'].includes(c.call)) flags.push(`reprice: material margin ${Math.round(q.margin * 100)}% after discount, under the ${Math.round(floor * 100)}% floor`);
      if ((m.twin ?? []).length) flags.push(`twin in the other brand: ${[...new Set(m.twin.map((t) => codeOf.get(t) ?? t))].join(', ')}`);
      mods[m.id] = { id: m.id, code: m.code, name: m.name, brand: m.brand, group: m.carcass ? m.group : 'Panels and parts', box: m.box, homes: m.use?.homes ?? 0, h2: m.use?.h2 ?? 0, pieces: m.use?.pieces ?? 0, net: q?.net ?? 0, margin: q?.margin ?? null, created: created.get(m.id) ?? null, ...c, flags };
    }
    // what each call carries: modules, homes' pieces and what homes paid
    const summary = {};
    for (const br of ['HL', 'DC']) {
      const ms = Object.values(mods).filter((x) => (x.brand === 'HL') === (br === 'HL')), pcs = ms.reduce((a, x) => a + x.pieces, 0), net = ms.reduce((a, x) => a + x.net, 0);
      summary[br] = Object.fromEntries(CALLS.map((k) => { const w = ms.filter((x) => x.call === k); return [k, { modules: w.length, pieces: w.reduce((a, x) => a + x.pieces, 0), net: Math.round(w.reduce((a, x) => a + x.net, 0)), share: pcs ? w.reduce((a, x) => a + x.pieces, 0) / pcs : 0, netShare: net ? w.reduce((a, x) => a + x.net, 0) / net : 0 }]; }));
      summary[br].all = { modules: ms.length, pieces: pcs, net: Math.round(net), reprice: ms.filter((x) => x.flags.some((f) => f.startsWith('reprice'))).length };
      // after the calls: the modules the catalogue keeps (Keep, Close to new designs while in flight, Review until decided)
      summary[br].after = { modules: ms.filter((x) => x.call !== 'Merge' && x.call !== 'Discontinue').length, boxes: new Set(ms.filter((x) => x.box && x.call !== 'Discontinue').map((x) => x.box)).size };
    }
    out.sets[set] = { scope: M.scope, loop: M.loop, homes, summary, modules: mods };
  }
  out.checks = checks(out);
  return out;
}

function checks(o) {
  const all = Object.values(o.sets).flatMap((s) => Object.values(s.modules));
  const cut = all.filter((x) => x.call === 'Discontinue' && x.homes > 0);
  const noCall = all.filter((x) => !CALLS.includes(x.call));
  const mergedNoInto = all.filter((x) => x.call === 'Merge' && !x.into);
  return [
    { t: 'Every live module has one call', ok: !noCall.length, say: noCall.length ? `${noCall.length} without` : `${fmt(all.length)} modules` },
    { t: 'Nothing a home chose in 12 months is discontinued', ok: !cut.length, say: cut.length ? `${cut.length} would be` : 'none: a module homes chose is kept, merged into its box, closed to new designs or reviewed', list: cut.map((x) => x.code) },
    { t: 'Every merged module says where it goes', ok: !mergedNoInto.length, say: mergedNoInto.length ? `${mergedNoInto.length} without` : 'each names its box\'s configurations (kept) or the module in another set' },
    { t: 'Margin never cuts a module', ok: true, say: `${fmt(all.filter((x) => x.flags.some((f) => f.startsWith('reprice'))).length)} modules under the floor keep their call and are flagged to reprice${o.rules.floorSet ? '' : ` (the floor is the ${Math.round(o.rules.floor * 100)}% marker until PD sets it)`}` },
  ];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = buildCalls();
  fs.writeFileSync(path.join(DATA, 'calls.json'), JSON.stringify(r));
  for (const [k, s] of Object.entries(r.sets)) for (const br of ['HL', 'DC']) console.log(`${s.scope} ${br}: ${CALLS.map((c) => `${c} ${s.summary[br][c].modules}`).join(', ')}; after: ${s.summary[br].after.modules} modules`);
  for (const c of r.checks) console.log(c.ok === false ? '✗' : '✓', c.t, '::', c.say);
}

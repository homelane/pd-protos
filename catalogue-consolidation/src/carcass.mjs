// Project Atom: kitchen base units by carcass, and the rules that make today's catalogue (PD, 4 Dec 2026: "Using the way
// we have built out the modules, can we put together the rules file and do a carcase-level count? For the kitchen base
// units only"). It follows the 3 Dec catalogue catch-up's open questions: about 10 carcasses with configuration rules
// against today's 232 kitchen base types, and whether the drilling changes with the fronts.
//
// A carcass type is the box: its sides, its top, its bottom and its back, read from each unit's own construction in
// Nucleus (Module Analytics' construction.json, at the size it was drawn). What sits inside the box (partitions, shelves,
// drawer boxes, a blind corner's panel) and on its face (its front layout, the look of src/looks.mjs) does not change the
// type. Nor do its settings: the plinth (legs or a skirting), how the box is built (modular, semi-modular, Doowup), how
// it opens (handle, G-profile, Gola), its hand and its size; each is listed with the values today's units take. A
// composite (boxes joined at a shared panel) is a type of its own.
// A rule is one front layout on one carcass type, with the settings and widths today's units take it in. Every unit in
// the catalogue is one rule at one set of settings, so the rules make today's catalogue and nothing else; how many more
// combinations they would allow if each setting were free is counted beside it.
// Counted at four levels: the codes; the constructions Nucleus writes (the same panel formulas); Module Analytics' box
// families (the same box within 20 mm, on the same plinth); the carcass types. And each unit's side panels' drilling,
// split into the box's own joints (cams, bolts, dowels), what the fronts add (hinge plates, runners) and shelf pins,
// from SKU Creator V2's generator (Module Analytics' deconstruct): typical System 32 positions, not a CID.
//   npm run carcass        (after npm run baseunits; writes .data/base-units-carcass.json and the rules file)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { patternOf } from './details.mjs';

// ---------- the box, read from its panels
const INSIDE = /shelf|partition|drawer|shoe rack|tray|try bottom|dummy|tyrox|mid vertical|cent(er|re) vertical|vertical shelf|blind (corner )?panel/i;
/** where a panel sits: { slot: side | top | bottom | back | inside | extra, kind } */
export function partOf(name, type) {
  const n = `${name ?? ''} ${type ?? ''}`.toLowerCase(), nm = String(name ?? '').toLowerCase();
  // a drawer box is counted by its back panel (Nucleus lists each box's back, bottom, sides and front)
  if (INSIDE.test(n)) return { slot: 'inside', kind: /blind/.test(n) ? 'blind panel' : /drawer|tyrox/.test(n) ? (/back/.test(nm) ? 'drawer box' : null) : /removable/.test(n) ? 'removable shelf' : /vertical|partition/.test(n) ? 'partition' : 'fixed shelf' };
  if (/45 degree/.test(n)) return { slot: 'extra', kind: 'angled inner sides' };
  if (/^bt[hv]-/.test(n)) return { slot: 'extra', kind: 'table back panels' };
  if (/box panel/.test(n)) return { slot: 'extra', kind: 'box panels' };
  if (/front panel|front filler/.test(n)) return { slot: 'extra', kind: 'a front panel' };
  if (/side frame/.test(n)) return { slot: 'side', kind: 'frame' };
  if (/side panel|left side|right side/.test(n)) return { slot: 'side', kind: 'panel' };
  // rails named for the back ("Back Vertical Ripper Top", "Back Ripper 1") stand at the back, whatever else the name says
  if (/^back\b/.test(nm) && /ripper/.test(nm)) return { slot: 'back', kind: 'rails' };
  if (/(^|\s)l (corner )?top/.test(n)) return { slot: 'top', kind: 'L panel' };
  if (/top panel/.test(n)) return { slot: 'top', kind: 'panel' };
  if (/top/.test(n) && /ripper/.test(n)) return { slot: 'top', kind: /vertical/.test(n) ? 'upright rails' : 'flat rails' };
  if (/(^|\s)l (corner )?bottom/.test(n)) return { slot: 'bottom', kind: 'L panel' };
  if (/bottom panel/.test(n)) return { slot: 'bottom', kind: 'panel' };
  if (/bottom horizontal ripper/.test(n)) return { slot: 'bottom', kind: 'rails' };
  if (/back frame/.test(n)) return { slot: 'back', kind: 'frame' };
  if (/back panel|bts-back/.test(n)) return { slot: 'back', kind: 'panel' };
  if (/ripper/.test(n)) return { slot: 'back', kind: 'rails' };
  return { slot: 'extra', kind: String(name ?? type ?? 'a panel').toLowerCase() };
}
const RANK = { panel: 4, 'L panel': 4, frame: 3, 'flat rails': 2, 'upright rails': 2, rails: 1 };
/** a box's recipe from its panels ([name, type, ...] rows): each slot's strongest kind, what is inside, and any extra panels */
export function recipeOf(panels, joined = false) {
  const s = { side: new Set(), top: new Set(), bottom: new Set(), back: new Set(), extra: new Set() }, inside = {};
  for (const [name, type] of panels) {
    const p = partOf(name, type);
    if (p.slot === 'inside') { if (p.kind) inside[p.kind] = (inside[p.kind] ?? 0) + 1; }
    else s[p.slot].add(p.kind);
  }
  const pick = (set) => (!set.size ? 'none' : set.has('flat rails') && set.has('upright rails') && !set.has('panel') ? 'flat and upright rails' : [...set].sort((a, b) => (RANK[b] ?? 0) - (RANK[a] ?? 0))[0]);
  const r = { joined, side: pick(s.side), top: pick(s.top), bottom: pick(s.bottom), back: pick(s.back), extra: [...s.extra].sort() };
  return { ...r, key: [joined ? 'joined' : 'box', r.side, r.top, r.bottom, r.back, ...r.extra].join('|'), inside };
}
const TOPW = { 'flat rails': 'Flat top rails', 'upright rails': 'Upright top rails', 'flat and upright rails': 'Flat and upright top rails', panel: 'Full top', 'L panel': 'L-shaped top', none: 'No top' };
const BOTW = { panel: 'bottom', 'L panel': 'L-shaped bottom', rails: 'bottom rails', none: 'no bottom' };
const BACKW = { panel: 'back', frame: 'back frame', rails: 'back rails', none: 'open back' };
/** a recipe's short name, in plain words: "Flat top rails, bottom, back" */
export const nameOf = (r) => `${r.joined ? 'Joined boxes: ' : ''}${r.side === 'frame' ? 'Side frames, ' : ''}${r.joined || r.side === 'frame' ? TOPW[r.top].toLowerCase() : TOPW[r.top]}, ${BOTW[r.bottom]}, ${BACKW[r.back]}${r.extra.length ? `, with ${r.extra.join(' and ')}` : ''}`;
const TOPS = { 'flat rails': 'two flat top rails', 'upright rails': 'two upright top rails', 'flat and upright rails': 'flat and upright top rails', panel: 'a full top panel', 'L panel': 'an L-shaped top', none: 'no top' };
const BOTS = { panel: 'a bottom panel', 'L panel': 'an L-shaped bottom', rails: 'rails in place of a bottom panel', none: 'no bottom' };
const BACKS = { panel: 'a back panel', frame: 'a back frame', rails: 'rails in place of a back panel', none: 'an open back' };
/** a recipe in a sentence */
export const describe = (r) => `${r.joined ? 'Two or more boxes joined at a shared panel: ' : ''}${r.side === 'frame' ? 'Two side frames, not a closed box' : 'Two side panels'}, ${TOPS[r.top]}, ${BOTS[r.bottom]} and ${BACKS[r.back]}${r.extra.length ? `, with ${r.extra.join(' and ')}` : ''}.`;
/** what is inside, in words: "1 partition, 2 drawer boxes" ('' when nothing) */
export const insideWords = (inside) => Object.entries(inside).sort().map(([k, n]) => `${n} ${n === 1 ? k : k.replace(/box$/, 'boxes').replace(/(shelf)$/, 'shelves').replace(/(panel|partition)$/, '$1s')}`).join(', ');

export const plinthOf = (b) => (!b ? 'unknown' : b.flags?.legs || b.legs ? 'on legs' : b.skirt ? `on a ${b.skirt} mm skirting` : 'no plinth');
const BOX_HOLES = new Set(['joint cam', 'joint bolt', 'dowel']), FRONT_HOLES = new Set(['hinge plate', 'runner']), SHELF_HOLES = new Set(['shelf pin']);
/** a unit's side panels' drilling, as three patterns (the box's joints, what its fronts add, shelf pins) and the whole */
export function sideDrilling(d) {
  const sides = (d?.drilling?.panels ?? []).filter((p) => /side (panel|frame) (left|right)/i.test(p.name)).sort((a, b) => a.name.localeCompare(b.name));
  if (!sides.length) return null;
  const pat = (keep) => sides.map((p) => patternOf({ ...p, ops: p.ops.filter((o) => !keep || keep.has(o[0])) })).join(' || ');
  return { box: pat(BOX_HOLES), fronts: pat(FRONT_HOLES), shelves: pat(SHELF_HOLES), all: pat(null) };
}

// ---------- the count and the rules
const homesOf = (u) => (u.homes?.HL ?? 0) + (u.homes?.DC ?? 0);
const tally = (xs) => { const m = new Map(); for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))); };
const range = (xs) => { const v = xs.flat().filter((x) => Number.isFinite(x)); return v.length ? [Math.min(...v), Math.max(...v)] : null; };
const HAND = { L: 'left hand', R: 'right hand', '': 'no hand' };

/**
 * @param bu        .data/base-units.json (units with look, grip, use, build, hand, homes, pieces, w, widths; looks)
 * @param built     Module Analytics' construction.json modules, by id (panels, flags, legs, skirt, size, carcassKey, construction)
 * @param sizes     each module's size ranges, by id ({ w, h, d })
 * @param homes     each R2P home's base units: [brand, [indexes into bu.units]]
 * @param keep      the ids the minimum set keeps at its starting rules (src/minset.mjs)
 * @param familyOf  (id) => Module Analytics' box family id (src/families.mjs there), or null
 * @param partsOf   (id) => the unit's deconstruct (parts and drilling), or null
 */
export function buildCarcasses({ bu, built, sizes = {}, homes = [], keep = new Set(), familyOf = () => null, partsOf = () => null }) {
  const looks = new Map(bu.looks.map((g) => [g.key, g]));
  const units = bu.units.map((u, i) => {
    const b = built[u.id] ?? built[String(u.id)], r = recipeOf(b?.panels ?? [], u.use === 'composite'), sz = sizes[u.id] ?? sizes[String(u.id)] ?? {};
    const dr = sideDrilling(partsOf(u.id));
    return {
      i, id: u.id, code: u.code, name: u.name, brand: u.brand, look: u.look, use: u.use, opening: u.grip, build: u.build, hand: u.hand ?? '',
      plinth: plinthOf(b), ref: b ? [b.size.W, b.size.H, b.size.D] : null, recipe: r, inside: insideWords(r.inside), construction: b?.construction ?? '', carcassKey: b?.carcassKey ?? null, family: familyOf(u.id),
      w: u.w ?? sz.w ?? null, h: sz.h ?? (b ? [b.size.H, b.size.H] : null), d: sz.d ?? (b ? [b.size.D, b.size.D] : null), widths: u.widths ?? [],
      homes: u.homes, pieces: u.pieces ?? 0, used: homesOf(u) > 0, kept: keep.has(u.id), drill: dr,
    };
  });
  // a home counted once in each type and rule it uses
  const homeSets = (pick) => { const m = new Map(); homes.forEach(([br, idx], h) => { for (const k of new Set(idx.map((i) => pick(units[i])))) { if (!m.has(k)) m.set(k, { HL: 0, DC: 0 }); m.get(k)[br === 'HL' ? 'HL' : 'DC']++; } }); return m; };

  // the carcass types, the most homes first
  const byType = new Map(); for (const u of units) { if (!byType.has(u.recipe.key)) byType.set(u.recipe.key, []); byType.get(u.recipe.key).push(u); }
  const typeHomes = homeSets((u) => u.recipe.key);
  const hOf = (m, k) => { const x = m.get(k) ?? { HL: 0, DC: 0 }; return { ...x, all: x.HL + x.DC }; };
  const typeKeys = [...byType.keys()].sort((a, b) => hOf(typeHomes, b).all - hOf(typeHomes, a).all || byType.get(b).length - byType.get(a).length || a.localeCompare(b));
  const typeId = new Map(typeKeys.map((k, n) => [k, `C${n + 1}`]));
  for (const u of units) u.type = typeId.get(u.recipe.key);

  // the rules: one front layout on one type
  const ruleKey = (u) => `${u.type}|${u.look}`;
  const byRule = new Map(); for (const u of units) { const k = ruleKey(u); if (!byRule.has(k)) byRule.set(k, []); byRule.get(k).push(u); }
  const ruleHomes = homeSets(ruleKey);
  const settingsOf = (us) => ({
    opening: tally(us.map((u) => u.opening)), plinth: tally(us.map((u) => u.plinth)), build: tally(us.map((u) => u.build)), hand: tally(us.map((u) => HAND[u.hand] ?? u.hand)),
    w: range(us.map((u) => u.w ?? [])), h: range(us.map((u) => u.h ?? [])), d: range(us.map((u) => u.d ?? [])),
  });
  const tuple = (u) => [u.opening, u.plinth, u.build, u.hand].join('|');
  const lead = (us) => [...us].sort((a, b) => b.kept - a.kept || homesOf(b) - homesOf(a) || b.pieces - a.pieces)[0];
  const rules = [];
  for (const tk of typeKeys) {
    const tid = typeId.get(tk), rks = [...byRule.keys()].filter((k) => k.startsWith(`${tid}|`)).sort((a, b) => hOf(ruleHomes, b).all - hOf(ruleHomes, a).all || byRule.get(b).length - byRule.get(a).length || a.localeCompare(b));
    rks.forEach((k, n) => {
      const us = byRule.get(k), g = looks.get(us[0].look), st = settingsOf(us), id = `${tid}.${n + 1}`;
      for (const u of us) u.rule = id;
      const widths = new Map(); for (const u of us) for (const [w, p] of u.widths) widths.set(w, (widths.get(w) ?? 0) + p);
      rules.push({
        id, type: tid, look: us[0].look, lookN: g?.n ?? null, label: g?.label ?? us[0].look, codes: us.map((u) => u.id), used: us.filter((u) => u.used).length, kept: us.filter((u) => u.kept).length,
        homes: hOf(ruleHomes, k), pieces: us.reduce((t, u) => t + u.pieces, 0), uses: tally(us.map((u) => u.use)), ...st,
        widths: [...widths].sort((a, b) => b[1] - a[1]).slice(0, 8),
        combos: { today: new Set(us.map(tuple)).size, allowed: st.opening.length * st.plinth.length * st.build.length * st.hand.length },
        lead: lead(us).id,
      });
    });
  }

  /** settings, and how many of them come drilled more than one way */
  const same = (us, key, part) => { const m = new Map(); for (const u of us.filter((x) => x.drill)) { const k = key(u); if (!m.has(k)) m.set(k, new Set()); m.get(k).add(u.drill[part]); } return { settings: m.size, split: [...m.values()].filter((x) => x.size > 1).length, extra: [...m.values()].reduce((t, x) => t + x.size - 1, 0) }; };
  const types = typeKeys.map((k) => {
    const us = byType.get(k), r = us[0].recipe, id = typeId.get(k), rs = rules.filter((x) => x.type === id), st = settingsOf(us);
    const distinct = (f) => new Set(us.map(f).filter((x) => x != null && x !== '')).size;
    return {
      id, key: k, name: nameOf(r), describe: describe(r), recipe: { joined: r.joined, side: r.side, top: r.top, bottom: r.bottom, back: r.back, extra: r.extra },
      codes: us.map((u) => u.id), used: us.filter((u) => u.used).length, kept: us.filter((u) => u.kept).length, homes: hOf(typeHomes, k), pieces: us.reduce((t, u) => t + u.pieces, 0),
      constructions: distinct((u) => u.carcassKey), families: distinct((u) => u.family), uses: tally(us.map((u) => u.use)), inside: tally(us.map((u) => u.inside || 'nothing inside')),
      ...st, looks: rs.length, rules: rs.map((x) => x.id), usedRules: rs.filter((x) => x.used).length,
      drill: { of: us.filter((u) => u.drill).length, all: distinct((u) => u.drill?.all), box: distinct((u) => u.drill?.box), fronts: distinct((u) => u.drill?.fronts), shelves: distinct((u) => u.drill?.shelves),
        // would a rule give one drilling? What the fronts add, by the front layout and settings (plinth, build, height,
        // opening, hand); the box's joints (with those of a fixed shelf or a blind panel inside) by the way Nucleus writes
        // the box (its construction's panel formulas) at the unit's width, with the same settings and what is inside
        byBox: same(us, (u) => [u.carcassKey, u.ref?.[0], u.plinth, u.build, u.ref?.[1], u.ref?.[2], u.opening, u.inside].join('|'), 'box'), byFronts: same(us, (u) => [u.look, u.plinth, u.build, u.ref?.[1], u.opening, u.hand].join('|'), 'fronts') },
      combos: { today: new Set(us.map((u) => `${u.look}|${tuple(u)}`)).size, rules: rs.reduce((t, x) => t + x.combos.allowed, 0), open: rs.length * st.opening.length * st.plinth.length * st.build.length },
      lead: lead(us).id,
    };
  });

  const used = units.filter((u) => u.used), distinctOf = (us, f) => new Set(us.map(f).filter((x) => x != null)).size;
  const steps = { pieces: 0, x50: 0, x10: 0, x5: 0, other: 0 };
  for (const u of units) for (const [w, p] of u.widths) { steps.pieces += p; steps[w % 50 === 0 ? 'x50' : w % 10 === 0 ? 'x10' : w % 5 === 0 ? 'x5' : 'other'] += p; }
  // how many homes the first n types serve in full: every base unit the home had at R2P is on one of them
  const rankOf = new Map(types.map((t, n) => [t.id, n]));
  const last = homes.map(([, idx]) => Math.max(-1, ...idx.map((i) => rankOf.get(units[i].type))));
  const served = types.map((t, n) => ({ n: n + 1, type: t.id, homes: last.filter((x) => x <= n).length }));
  return {
    made: new Date().toISOString(),
    rule: 'every live kitchen base unit in the catalogue Atom holds; a carcass type is the box (sides, top, bottom, back) from its Nucleus construction; a rule is one front layout on one carcass type, with the settings today\'s units take it in',
    levels: {
      codes: { n: units.length, used: used.length },
      constructions: { n: distinctOf(units, (u) => u.carcassKey), used: distinctOf(used, (u) => u.carcassKey) },
      families: { n: distinctOf(units, (u) => u.family), used: distinctOf(used, (u) => u.family) },
      types: { n: types.length, used: types.filter((t) => t.used).length },
      rules: { n: rules.length, used: rules.filter((r) => r.used).length },
      configured: { n: distinctOf(units, (u) => `${u.rule}|${tuple(u)}`), used: distinctOf(used, (u) => `${u.rule}|${tuple(u)}`) },
    },
    combos: { today: rules.reduce((t, r) => t + r.combos.today, 0), rules: rules.reduce((t, r) => t + r.combos.allowed, 0), open: types.reduce((t, x) => t + x.combos.open, 0) },
    steps, served,
    keptN: keep.size,
    homes: homes.length,
    notes: [
      'A carcass type is read from the panels Nucleus lists for each unit, at the size Module Analytics drew it. Panels inside the box (partitions, shelves, drawer boxes, a blind corner\'s panel) are listed as what is inside, not as the type.',
      'Upright top rails stand on edge (Nucleus\'s vertical rippers); flat top rails lie flat (horizontal rippers).',
      'The settings and widths of a rule are the values today\'s units take; they are what the catalogue has, not a policy.',
      'Side panel drilling comes from SKU Creator V2\'s generator in Module Analytics: typical System 32 and cam-and-dowel positions, not a CID or hardware template. Check before machining.',
      'Homes are the homes that reached R2P in the last year, a home counted once in each type and rule however many of its units it has.',
    ],
    types, rules,
    units: units.map((u) => ({ id: u.id, code: u.code, name: u.name, brand: u.brand, type: u.type, rule: u.rule, look: u.look, use: u.use, opening: u.opening, build: u.build, hand: u.hand, plinth: u.plinth, inside: u.inside, construction: u.construction, w: u.w, h: u.h, d: u.d, homes: u.homes, pieces: u.pieces, kept: u.kept })),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, '.data'), MAD = path.resolve(ROOT, '../Module Analytics Alterego');
  const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
  const { minimumSet } = await import('./minset.mjs');
  const { familiesOf } = await import(pathToFileURL(path.join(MAD, 'src/families.mjs')).href);
  const bu = read(path.join(DATA, 'base-units.json')), homes = read(path.join(DATA, 'base-units-homes.json')).homes, built = read(path.join(MAD, '.data/construction.json')).modules;
  const ids = new Set(bu.units.map((u) => u.id)), mods = read(path.join(MAD, '.data/modules.json')).modules.filter((m) => ids.has(m.id));
  const { of } = familiesOf(mods, built);
  const keep = new Set(minimumSet(bu.units, homes).keep.map((i) => bu.units[i].id));
  const r = buildCarcasses({
    bu, built, homes, keep, sizes: Object.fromEntries(mods.map((m) => [m.id, m.size])), familyOf: (id) => of.get(id)?.id ?? null,
    partsOf: (id) => { const f = path.join(MAD, '.data/deconstruct', `${id}.json`); return fs.existsSync(f) ? read(f) : null; },
  });
  fs.writeFileSync(path.join(DATA, 'base-units-carcass.json'), JSON.stringify(r));
  console.log(JSON.stringify({ msg: 'kitchen base units by carcass', levels: r.levels, combos: r.combos, types: r.types.map((t) => `${t.id} ${t.name}: ${t.codes.length} codes, ${t.used} used, ${t.homes.all} homes, ${t.looks} front layouts`) }, null, 1));
}

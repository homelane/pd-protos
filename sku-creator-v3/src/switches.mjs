// SKU Creator V3: what is switched off (PD, 11 Dec 2026: "an asset management platform ... where I'm able to see all my
// abilities and configurations, and switch off and on things in bulk"; "everything on to start").
// The configurations are never stored: they are worked out from the rules each time (V3's loops, src/layer-model.mjs).
// What is stored is the switches: a layer option off everywhere or on one carcass ("membrane off on wall units",
// "Häfele off everywhere"), each with who switched it, when and why, made in sets that are undone as one.
// data/switches.json; SpaceCraft gets a copy in engine/v3/data and its composer refuses a switched-off option with who and
// when. A person switches, by name; Claude and V3's agents only propose (they have no way to write here).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { CARCASSES, BY_ID, CARCASS_KEYS, FACADE_KEYS, ACCESSORY_KEYS, MATERIAL_KEYS, hasBack, LAYER_OF, LABELS, valueLabel, layoutLabel, configsOf, same, sortVals } from './layer-model.mjs';
import { TYPES, typeKey, classOf, classAllows } from './rules/fronts-offer.mjs';
import { FINISHES, GLASSES } from './rules/finishes.mjs';
import { boardsFor, homesOn, defaultFor } from './rules/materials.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
export const FILE = process.env.V3_SWITCHES ?? path.join(ROOT, 'data/switches.json');   // V3_SWITCHES: a throwaway file for tests
export const KEYS = ['carcass', ...CARCASS_KEYS, ...FACADE_KEYS, ...ACCESSORY_KEYS, ...MATERIAL_KEYS, 'front'];
const EMPTY = { note: 'What is switched off in V3. Everything else is on. Written by V3 screen Availability (web/switches.html); never edit by hand.', switches: [], sets: [] };

let cached = null, cachedAt = 0;
/** the switches as stored (re-read when the file changes, so SpaceCraft's worker needs no restart) */
export function read() {
  let t = 0; try { t = fs.statSync(FILE).mtimeMs; } catch { return (cached = structuredClone(EMPTY)); }
  if (!cached || t !== cachedAt) { cached = JSON.parse(fs.readFileSync(FILE, 'utf8')); cachedAt = t; }
  return cached;
}
function write(d) { const tmp = `${FILE}.${process.pid}.tmp`; fs.writeFileSync(tmp, `${JSON.stringify(d, null, 1)}\n`); fs.renameSync(tmp, FILE); cached = null; }

const frontLabel = (id) => { const [f, g] = String(id).split(':'); return g ? `Glass in a frame, ${GLASSES[g]?.label?.toLowerCase() ?? g}` : FINISHES[f]?.label ?? id; };
export const optionLabel = (key, value, carcass) => key === 'layout' ? layoutLabel(value, carcass) : key === 'carcass' ? BY_ID.get(value)?.label ?? value : key === 'front' ? frontLabel(value) : valueLabel(key, value);
const matches = (s, conf) => (!s.carcass || s.carcass === conf.carcass) && (s.key === 'carcass' ? conf.carcass === s.value : conf[s.key] !== undefined && (same(conf[s.key], s.value) || String(conf[s.key]) === String(s.value)));

/** the switch that turns this configuration off, or null. conf = { carcass, the layer keys, front } */
export function offFor(conf, list = read().switches) { for (const s of list) if (matches(s, conf)) return s; return null; }
/** the same, said as SpaceCraft and V3 show it */
export const why = (s) => `${LABELS[s.key] ?? s.key}: ${optionLabel(s.key, s.value, s.carcass)}, switched off${s.carcass ? ` on the ${BY_ID.get(s.carcass)?.label.toLowerCase() ?? s.carcass}` : ''} by ${s.by} on ${new Date(s.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}${s.why ? `: ${s.why}` : ''}`;

// ---- the inventory: every option on every carcass, with how many configurations it is in (a configuration: a carcass's
// board configuration at a standard size with one front type it takes; widths between are made to the millimetre too)
let base = null;
function inventoryBase() {
  if (base) return base;
  const rows = new Map(), allowCache = new Map();
  const fronts = TYPES.map((t) => ({ t, id: typeKey(t) }));
  const allowed = (cls, layout) => { const k = `${cls}|${layout}`; if (!allowCache.has(k)) allowCache.set(k, fronts.filter((f) => classAllows(cls, f.t, layout).ok).map((f) => f.id)); return allowCache.get(k); };
  const units = [];
  for (const car of CARCASSES) {
    const { all, labels } = configsOf(car);
    for (const x of all) {
      const conf = { carcass: car.id }; for (const k of KEYS) if (k !== 'carcass' && k !== 'front' && x.c[k] !== undefined) conf[k] = x.c[k];
      units.push({ conf, loop: x.loop, fronts: allowed(classOf(x.loop), x.c.layout) });
    }
    rows.set(car.id, labels);
  }
  base = { units, labels: rows };
  return base;
}
const rowKey = (key, value, carcass) => `${carcass ?? '*'}|${key}|${JSON.stringify(value)}`;

/** every option, everywhere and on each carcass: configurations, how many are off, last year's homes, the switch on it */
export function inventory({ switches = read().switches } = {}) {
  const { units, labels } = inventoryBase();
  const rows = new Map();
  const add = (key, value, carcass, n, off) => {
    const k = rowKey(key, value, carcass);
    let r = rows.get(k);
    if (!r) rows.set(k, (r = { key, value, carcass, layer: LAYER_OF[key], label: key === 'layout' ? labels.get(carcass)?.get(value) ?? [...labels.values()].map((m) => m.get(value)).find(Boolean) ?? value : optionLabel(key, value), n: 0, off: 0, homes: null }));
    r.n += n; r.off += off;
  };
  let total = 0, totalOff = 0;
  for (const u of units) {
    const whole = offFor(u.conf, switches);
    const offFronts = whole ? u.fronts.length : u.fronts.filter((f) => offFor({ ...u.conf, front: f }, switches)).length;
    const n = u.fronts.length; total += n; totalOff += offFronts;
    for (const k of KEYS) {
      if (k === 'front') { for (const f of u.fronts) { const o = whole || offFor({ ...u.conf, front: f }, switches) ? 1 : 0; add('front', f, u.conf.carcass, 1, o); add('front', f, null, 1, o); } continue; }
      const v = k === 'carcass' ? u.conf.carcass : u.conf[k];
      if (v === undefined) continue;
      if (k !== 'carcass') add(k, v, u.conf.carcass, n, offFronts);
      add(k, v, null, n, offFronts);
    }
  }
  // the boards (PD, 11 Dec 2026): each carcass takes every board of a job it has (a box board; a back board where its units
  // have a 6 mm back); a board multiplies no configuration, so its row counts the carcass's, and its homes are last year's
  // units of that kind made with it (data/board-use.json)
  const perCar = new Map();
  for (const u of units) { const w = offFor(u.conf, switches); const p = perCar.get(u.conf.carcass) ?? { n: 0, off: 0 }; p.n += u.fronts.length; p.off += w ? u.fronts.length : 0; perCar.set(u.conf.carcass, p); }
  const matHomes = new Map();
  for (const car of CARCASSES) {
    const p = perCar.get(car.id) ?? { n: 0, off: 0 };
    for (const key of MATERIAL_KEYS) {
      if (key === 'back' && !hasBack(car)) continue;
      const def = defaultFor(car.id, key);
      for (const b of boardsFor(key)) {
        const off = offFor({ carcass: car.id, [key]: b.id }, switches) ? p.n : p.off;
        add(key, b.id, car.id, p.n, off); add(key, b.id, null, p.n, off);
        const r = rows.get(rowKey(key, b.id, car.id)); r.default = def.value === b.id ? def.src : null;
        const h = homesOn(car.id, b.id);
        if (h) { r.homes = h.HL + h.DC; r.homesBy = h; const e = matHomes.get(rowKey(key, b.id, null)) ?? 0; matHomes.set(rowKey(key, b.id, null), e + h.HL + h.DC); }
      }
    }
  }
  // last year's homes: the Nucleus modules whose closest V3 module is this carcass's layout (data/module-links.json)
  const homes = usage();
  for (const [k, h] of homes) { const r = rows.get(k); if (r) r.homes = h; }
  for (const [k, h] of matHomes) { const r = rows.get(k); if (r) r.homes = h; }
  const list = [...rows.values()].map((r) => ({ ...r, on: r.n - r.off, switch: switches.find((s) => s.key === r.key && same(s.value, r.value) && (s.carcass ?? null) === (r.carcass ?? null))?.id ?? null }));
  const order = Object.fromEntries(KEYS.map((k, i) => [k, i]));
  list.sort((a, b) => order[a.key] - order[b.key] || (a.key === 'carcass' ? CARCASSES.findIndex((c) => c.id === a.value) - CARCASSES.findIndex((c) => c.id === b.value) : sortVals(a.key, [a.value, b.value])[0] === a.value && !same(a.value, b.value) ? -1 : same(a.value, b.value) ? 0 : 1));
  return { total, off: totalOff, on: total - totalOff, rows: list, carcasses: CARCASSES.map((c) => ({ id: c.id, label: c.label, cls: c.cls, loops: c.from.map((f) => f.loop) })), keys: KEYS.map((k) => ({ key: k, label: LABELS[k], layer: LAYER_OF[k] })) };
}

function usage() {
  const out = new Map(), f = path.join(ROOT, 'data/module-links.json');
  if (!fs.existsSync(f)) return out;
  const bump = (k, h) => out.set(k, (out.get(k) ?? 0) + h);
  for (const m of JSON.parse(fs.readFileSync(f, 'utf8')).modules) {
    const M = m.module; if (!M?.loop || !m.homes || m.v3 === 'deprecated' || m.v3 === 'ended') continue;
    const car = CARCASSES.find((c) => c.from.some((s) => s.loop === M.loop && (!s.layouts || s.layouts.includes(M.layout))));
    if (!car) continue;
    for (const c of [car.id, null]) {
      bump(rowKey('carcass', car.id, c), m.homes);
      if (M.layout) bump(rowKey('layout', M.layout, c), m.homes);
      if (M.opening) bump(rowKey('opening', M.opening, c), m.homes);
    }
  }
  return out;
}

// ---- changing the switches: a set of options switched off or on together, by a named person, undone as one
const clean = (items) => (items ?? []).map((i) => ({ key: String(i.key), value: i.value, carcass: i.carcass ? String(i.carcass) : null })).filter((i) => KEYS.includes(i.key) && i.value !== undefined && (!i.carcass || BY_ID.has(i.carcass)));
function apply(list, action, items, stamp) {
  const next = list.slice(), added = [], removed = [];
  for (const i of items) {
    if (action === 'off') {
      if (next.some((s) => s.key === i.key && same(s.value, i.value) && (s.carcass ?? null) === i.carcass)) continue;
      const s = { id: `sw-${stamp.at.replace(/\D/g, '').slice(0, 14)}-${added.length + 1}`, ...i, by: stamp.by, at: stamp.at, why: stamp.why, set: stamp.set };
      next.push(s); added.push(s);
    } else {
      // on: the switch on this option here; on everywhere also lifts the same option's switches on each carcass
      for (let j = next.length - 1; j >= 0; j--) { const s = next[j]; if (s.key === i.key && same(s.value, i.value) && (i.carcass === null || (s.carcass ?? null) === i.carcass)) { removed.push(s); next.splice(j, 1); } }
    }
  }
  return { next, added, removed };
}

/** what a set would do, before it is made: configurations it turns off or back on, by carcass, and the saved designs using them */
export function preview({ action, items }) {
  items = clean(items);
  const now = read().switches;
  const { next } = apply(now, action, items, { by: '', at: new Date().toISOString(), why: '', set: 'preview' });
  const { units } = inventoryBase();
  const by = {}; let changed = 0;
  for (const u of units) for (const f of u.fronts) {
    const a = !!offFor({ ...u.conf, front: f }, now), b = !!offFor({ ...u.conf, front: f }, next);
    if (a !== b) { changed++; by[u.conf.carcass] = (by[u.conf.carcass] ?? 0) + 1; }
  }
  // a board changes no configuration: say instead, for each kind of unit it touches, which boards are left and whether the
  // default goes (then the next on is used) or nothing is left (the unit can't be made)
  const boards = [];
  for (const key of MATERIAL_KEYS) {
    if (!items.some((i) => i.key === key)) continue;
    for (const car of CARCASSES) {
      if (key === 'back' && !hasBack(car)) continue;
      if (!items.some((i) => i.key === key && (!i.carcass || i.carcass === car.id))) continue;
      const left = boardsFor(key).filter((b) => !offFor({ carcass: car.id, [key]: b.id }, next)), def = defaultFor(car.id, key).value;
      boards.push({ carcass: car.id, where: car.label, key, label: LABELS[key], left: left.map((b) => b.label), defaultOff: !left.some((b) => b.id === def), none: !left.length });
    }
  }
  return { action, items: items.map((i) => ({ ...i, label: `${LABELS[i.key]}: ${optionLabel(i.key, i.value, i.carcass)}`, where: i.carcass ? BY_ID.get(i.carcass).label : 'every carcass' })), changed, byCarcass: by, boards, designs: action === 'off' ? savedDesigns(next, now) : [] };
}

/** make a set. by: the person's name (required); why: their reason */
export function change({ action, items, by, why: reason }) {
  if (!['off', 'on'].includes(action)) throw new Error('action is off or on');
  by = String(by ?? '').trim(); if (!by) throw new Error('say who is switching: a person, by name');
  if (/\b(claude|agent|librarian|engineer)\b/i.test(by)) throw new Error('a person switches; Claude and the agents only propose');
  items = clean(items); if (!items.length) throw new Error('nothing to switch');
  const d = structuredClone(read()), at = new Date().toISOString(), set = `set-${at.replace(/\D/g, '').slice(0, 17)}`;
  const { next, added, removed } = apply(d.switches, action, items, { by, at, why: String(reason ?? '').slice(0, 400), set });
  if (!added.length && !removed.length) throw new Error(action === 'off' ? 'already off' : 'already on');
  d.switches = next;
  d.sets.unshift({ id: set, action, by, at, why: String(reason ?? '').slice(0, 400), items, added: added.map((s) => s.id), removed, undone: null });
  write(d); publish();
  return { set, added: added.length, removed: removed.length };
}

/** undo a set: what it switched off comes back on, what it switched on goes off again */
export function undo({ set, by }) {
  by = String(by ?? '').trim(); if (!by) throw new Error('say who is undoing: a person, by name');
  if (/\b(claude|agent|librarian|engineer)\b/i.test(by)) throw new Error('a person switches; Claude and the agents only propose');
  const d = structuredClone(read()), S = d.sets.find((s) => s.id === set);
  if (!S) throw new Error('no such set'); if (S.undone) throw new Error('already undone');
  d.switches = d.switches.filter((s) => !S.added.includes(s.id));
  for (const s of S.removed) if (!d.switches.some((x) => x.id === s.id)) d.switches.push(s);
  S.undone = { by, at: new Date().toISOString() };
  write(d); publish();
  return { set, undone: true };
}

// ---- SpaceCraft: its copy of the switches (its composer re-reads it on change), and its saved designs that use V3 units
const SC = path.resolve(ROOT, '../SpaceCraft Alterego');
function publish() {
  if (process.env.V3_SWITCHES) return;              // a test's file is never sent to SpaceCraft
  const dir = path.join(SC, 'engine/v3/data');
  if (fs.existsSync(dir) && ROOT !== path.join(SC, 'engine/v3')) fs.copyFileSync(FILE, path.join(dir, 'switches.json'));
}
let catalogue;
function savedDesigns(list, before = []) {
  const homesDir = path.join(SC, 'spacecraft-homes'), cf = path.join(SC, 'prototype-3/data/v3_catalogue.js');
  if (!fs.existsSync(homesDir) || !fs.existsSync(cf)) return [];
  if (!catalogue) { const box = { window: {} }; vm.runInNewContext(fs.readFileSync(cf, 'utf8'), box); catalogue = box.window.V3_CATALOGUE; }
  const out = [];
  for (const f of fs.readdirSync(homesDir).filter((x) => x.endsWith('.json'))) {
    const ids = new Set(fs.readFileSync(path.join(homesDir, f), 'utf8').match(/"v3_[a-z0-9_-]+"/gi) ?? []);
    const hit = new Set();
    for (const q of ids) {
      const code = q.slice(4, -1).replace(/^(hl|dc)_/i, '').replace(/_\d+$/, '').toUpperCase().replace(/_/g, '-');
      const e = catalogue.codes[code], U = e && catalogue.units[e.u]; if (!U) continue;
      const car = CARCASSES.find((c) => c.from.some((s) => s.loop === U.loop && (!s.layouts || s.layouts.includes(U.layout))));
      if (!car) continue;
      // a saved unit's front type isn't in the catalogue: read as laminate. Only what this set newly turns off counts
      const conf = { carcass: car.id, ...U.cfg, front: 'laminate' };
      if (offFor(conf, list) && !offFor(conf, before)) hit.add(code);
    }
    if (hit.size) out.push({ home: f.replace(/\.json$/, ''), codes: [...hit] });
  }
  return out;
}

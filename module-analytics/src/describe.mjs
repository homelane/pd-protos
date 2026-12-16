// Module Analytics: every module in words (PD, 16 Dec 2026: "write a text description for every module ... so if I search
// for it, it should throw a module as a result"). Each description is written by code from the module's own data only:
// its Nucleus row (snapshot), the panels and fronts Nucleus's construction gives it (construction.json), the homes that
// had it last year (utilisation.json) and its build check (deconstruct.json). Nothing is guessed: what the data does not
// say is left out, and no price is read. Pure; the server runs it once per data change, and `npm run describe` writes
// every description to .data/descriptions.csv to read or share.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const num = (n) => Number(n || 0).toLocaleString('en-IN');
const range = (a, unit = ' mm') => (a?.[0] === a?.[1] ? `${num(a?.[0])}${unit}` : `${num(a?.[0])} to ${num(a?.[1])}${unit}`);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const words = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const count = (n, one, many) => (n <= 8 ? `${words[n]} ${n === 1 ? one : many ?? `${one}s`}` : plural(n, one, many));
const list = (a) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const lc = (s) => String(s ?? '').trim();

/** how a module's fronts open, from the Nucleus names of its fronts */
export function openingOf(fronts) {
  const n = fronts.map((f) => `${f[0]} ${f[1]}`).join(' ');
  const out = [];
  if (/gola|\bG(PS|DF|LGS)\b/i.test(n)) out.push('Gola (handleless channel)');
  if (/g ?profile|\bGPR/i.test(n)) out.push('G-profile (handleless grip on the front)');
  if (/push to open|\bPO(PS|DF)\b/i.test(n)) out.push('push to open');
  if (/pantheon/i.test(n)) out.push('Pantheon');
  if (!out.length && fronts.some((f) => /shutter|facia|fascia|door|flap/i.test(f[0]))) out.push('handle');
  return out;
}

/** the fronts in words: how many doors, drawers, fillers and what they are made of */
export function frontsOf(fronts) {
  const doors = fronts.filter((f) => /shutter|door/i.test(f[0]) && !/filler/i.test(f[0]));
  const drawers = fronts.filter((f) => /facia|fascia|drawer/i.test(f[0]));
  const flaps = fronts.filter((f) => /flap|lift/i.test(f[0]));
  const fillers = fronts.filter((f) => /filler/i.test(f[0]));
  const panels = fronts.filter((f) => /panel/i.test(f[0]) && !/shutter/i.test(f[0]));
  const out = [];
  if (drawers.length) out.push(count(drawers.length, 'drawer front'));
  if (doors.length) out.push(count(doors.length, 'shutter'));
  if (flaps.length) out.push(count(flaps.length, 'flap'));
  if (panels.length) out.push(count(panels.length, 'fixed panel'));
  if (fillers.length) out.push(count(fillers.length, 'filler'));
  const n = fronts.map((f) => f[0]).join(' ');
  const made = [];
  if (/lacquered glass/i.test(n)) made.push('lacquered glass');
  else if (/glass/i.test(n)) made.push('glass');
  if (/aluminium|\balu\b/i.test(n)) made.push('aluminium frame');
  if (/jaali|jali|jalli/i.test(n)) made.push('jaali');
  if (/shoji/i.test(n)) made.push('shoji');
  if (/fluted/i.test(n)) made.push('fluted');
  if (/semi modular/i.test(n)) made.push('semi-modular');
  return { text: list(out), made, doors: doors.length, drawers: drawers.length };
}

/** the box and what is inside it, from the panel types Nucleus lists */
export function boxOf(panels) {
  const t = panels.map((p) => String(p[1] ?? '')), has = (re) => t.some((x) => re.test(x)), n = (re) => t.filter((x) => re.test(x)).length;
  const box = [];
  if (has(/^Left Side|^Right Side/)) box.push('two side panels');
  if (has(/^Top$/)) box.push('a full top'); else if (has(/Top Ripper/)) box.push('top rails');
  if (has(/^Bottom$/)) box.push('a bottom'); else if (has(/^L Bottom/)) box.push('an L-shaped bottom'); else if (has(/Bottom Ripper/)) box.push('bottom rails');
  if (has(/^Back Panel/)) box.push('a back'); else if (has(/Back Ripper/)) box.push('back rails');
  if (has(/^Box /)) box.push('box panels');
  const inside = [];
  const fixed = n(/Horizontal Fixed Shelf/), rem = n(/Removable Shelf/), vert = n(/Vertical Fixed Shelf/), dr = n(/^Drawer Back/), shoe = n(/Shoe Rack/);
  if (fixed) inside.push(count(fixed, 'fixed shelf', 'fixed shelves'));
  if (rem) inside.push(count(rem, 'removable shelf', 'removable shelves'));
  if (vert) inside.push(count(vert, 'partition'));
  if (dr) inside.push(count(dr, 'drawer box', 'drawer boxes'));
  if (shoe) inside.push(count(shoe, 'shoe rack shelf', 'shoe rack shelves'));
  return { box: list(box), inside: list(inside) };
}

const KIND = { Base: 'base', Wall: 'wall', Tall: 'tall', Suspended: 'suspended', Loft: 'loft' };
const usesWords = (u) => [...new Set(u.flatMap((x) => String(x).split(',')).map((x) => x.trim().toLowerCase()).filter(Boolean))];

/** one module in words: a short first sentence, then the facts, each from the data */
export function describe(m, built, util, qc) {
  const b = built?.[m.id], kind = KIND[m.kind] ?? lc(m.kind).toLowerCase();
  const type = lc(m.type).replace(/-DC$/, '').replace(/\s+/g, ' ');
  const s = [];
  const more = /\w/.test(m.more ?? '') ? `; ${lc(m.more)}` : '';
  const title = `${m.name}${m.remarks && m.remarks !== m.name ? ` (${lc(m.remarks)}${more})` : ''}`;
  s.push(`${title}: a ${m.group === 'Other' ? '' : `${m.group} `}module, ${type || (kind ? `a ${kind} unit` : 'no type')}, ${m.status === 'live' ? 'live in Nucleus' : m.status === 'ended' ? 'past its end date in Nucleus' : 'disabled in Nucleus'}.`);
  if (m.brands?.length) s.push(`Sold under ${list(m.brands)}.`);
  if (b) {
    const f = frontsOf(b.fronts ?? []), op = openingOf(b.fronts ?? []), bx = boxOf(b.panels ?? []);
    if (f.text) s.push(`Front: ${f.text}${f.made.length ? `, ${list(f.made)}` : ''}${op.length ? `, opened by ${list(op)}` : ''}.`);
    else if (m.shutters && !/no shutter/i.test(m.shutters)) s.push(`Front: ${lc(m.shutters).toLowerCase()}.`);
    else s.push('No front of its own (open, or a panel or frame).');
    if (bx.box) s.push(`Box: ${b.construction ? `${lc(b.construction)}; ` : ''}${bx.box}${b.legs ? ', on legs' : ''}${b.skirt ? ', on a skirting' : ''}.`);
    if (bx.inside) s.push(`Inside: ${bx.inside}.`);
    const fl = b.flags ?? {};
    const also = [fl.corner && 'a corner unit', fl.countertop && 'with a counter top', fl.alu_frame && 'an aluminium frame', fl.no_hinge_holes && 'no hinge holes'].filter(Boolean);
    if (also.length) s.push(`Also: ${list(also)}.`);
  } else if (m.shutters) s.push(`Front: ${lc(m.shutters).toLowerCase()}.`);
  const sz = m.size;
  if (sz?.w) s.push(`Sizes: ${range(sz.w)} wide${sz.free?.w && sz.step?.w > 0 ? ` (any width in ${sz.step.w} mm steps)` : ''}, ${range(sz.h)} high, ${range(sz.d)} deep.`);
  const uses = usesWords(m.uses ?? []);
  if (uses.length) s.push(`Used as: ${list(uses)}.`);
  if (m.features?.length) s.push(`Nucleus lists it with: ${list(m.features.map((x) => x.toLowerCase()))}.`);
  if (m.category) s.push(`Category: ${lc(m.category)}${m.subcategory ? `, ${lc(m.subcategory)}` : ''}.`);
  if (m.twinNames?.length) s.push(`${m.group === 'DesignCafe' ? 'HomeLane' : 'DesignCafe'} twin by name: ${list([...new Set(m.twinNames)])}.`);
  // last year's homes, for the module's own brand (Snowflake's quotes, utilisation.json)
  const ub = util?.brands?.[m.group], um = ub?.modules?.[m.id];
  if (um?.homes?.length) {
    const st = ub.stages, first = um.homes[0], last = um.homes[um.homes.length - 1];
    s.push(`Last year (${m.group} homes with it in their quote): ${num(first)} at ${st[0].label.toLowerCase()}, ${num(last)} at ${st[st.length - 1].label.toLowerCase()}.`);
  } else if (ub) s.push(`Last year: no ${m.group} home had it in a quote.`);
  const q = qc?.modules?.[m.id];
  if (q) s.push(`Build check: ${q.status === 'pass' ? 'passes' : q.status === 'warn' ? 'passes with warnings' : 'has errors'}${q.drilled ? `, ${plural(q.drilled, 'panel')} drilled` : ''}.`);
  return s.join(' ');
}

/** every module's description, keyed by id */
export function describeAll(mods, built, util, qc) {
  const byId = new Map(mods.map((m) => [m.id, m]));
  const out = new Map();
  for (const m of mods) out.set(m.id, describe({ ...m, twinNames: (m.twin ?? []).map((id) => byId.get(id)?.name).filter(Boolean) }, built, util, qc));
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const DATA = process.env.MA_DATA ?? path.resolve(import.meta.dirname, '../.data');
  const read = (f) => (fs.existsSync(path.join(DATA, f)) ? JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')) : null);
  const mods = read('modules.json').modules;
  const d = describeAll(mods, read('construction.json')?.modules, read('utilisation.json'), read('deconstruct.json'));
  const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const rows = [['Nucleus id', 'Module', 'Brand', 'Status', 'Description'], ...mods.map((m) => [m.id, m.name, m.group, m.status, d.get(m.id)])];
  fs.writeFileSync(path.join(DATA, 'descriptions.csv'), `﻿${rows.map((r) => r.map(q).join(',')).join('\n')}\n`);
  console.log(JSON.stringify({ msg: 'every module in words', modules: mods.length, file: '.data/descriptions.csv', sample: d.get(mods[0].id) }, null, 1));
}

// Module Analytics: every module in words (PD, 16 Dec 2026: "write a text description for every module ... so if I search
// for it, it should throw a module as a result"). Each description is written by code from the module's own data only:
// its Nucleus row (snapshot), the panels and fronts Nucleus's construction gives it (construction.json), the homes that
// had it last year (utilisation.json) and its build check (deconstruct.json). Nothing is guessed: what the data does not
// say is left out, and no price is read. Pure; the server runs it once per data change, and `npm run describe` writes
// every description to .data/descriptions.csv to read or share.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { fittingsFor, fittingsLine } from './fittings.mjs';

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

const usesWords = (u) => [...new Set(u.flatMap((x) => String(x).split(',')).map((x) => x.trim().toLowerCase()).filter(Boolean))];

// where a unit goes, from what Nucleus calls it: its type first, then the rooms it is priced for, then its own name
const ROOM_OF = [ // [what Nucleus says, the room in short, the room and the job]
  [/tv wall panel|tv wall horizontal|tv wall vertical/i, 'living room', 'the living room, as panelling on the TV wall'],
  [/entertainment|tv unit|\btv\b|media unit|storio m/i, 'living room', 'the living room, as a TV unit'],
  [/crockery/i, 'dining', 'the dining area, as a crockery unit'],
  [/\bbar\b|bottle rack/i, 'bar', 'the dining or living area, as a bar unit'],
  [/book ?shelf|\bshelf\b/i, 'living room or study', 'the living room or study, as a book shelf'],
  [/study|work from home|pedest/i, 'study', 'the study, as a study unit'],
  [/pooja|puja|prayer|pantheon|teerth/i, 'puja', 'the puja space'],
  [/foyer|shoe/i, 'foyer', 'the foyer, as a shoe or foyer unit'],
  [/bedside/i, 'bedroom', 'the bedroom, as a bedside table'],
  [/side ?table/i, 'living room', 'the living room, as a side table'],
  [/chest of drawer|ottoman|dresser/i, 'bedroom', 'the bedroom, as a chest of drawers, dresser or ottoman'],
  [/seating|window seat/i, 'window seat', 'by a window, as a seating unit'],
  [/ms frame/i, 'feature wall', 'a feature wall, as a metal frame with open shelves'],
  [/wall decor|wall panel|panelling|paneling|mondrian|salvis|arch/i, 'feature wall', 'a feature wall, as wall decor or panelling'],
  [/room divider|partition|jaali|jalli|shoji/i, 'partition', 'between two spaces, as a partition or room divider'],
  [/mirror/i, 'mirror wall', 'a wall, as a mirror'],
  [/\bpet\b/i, 'anywhere', 'anywhere at home, as a pet unit'],
];
const cap = (x) => `${x[0].toUpperCase()}${x.slice(1)}`;
export function spaceOf(m, b) {
  const type = lc(m.type).replace(/-DC$/, ''), kind = lc(m.kind).toLowerCase(), name = `${m.remarks ?? ''} ${m.name ?? ''}`;
  const uses = usesWords(m.uses ?? []).join(' ');
  const where = { base: 'on the floor, under the counter', wall: 'hung on the wall above the counter', tall: 'as a tall unit standing on the floor', loft: 'as a loft above the wall units', suspended: 'hung off the floor' }[kind];
  const isPart = /panel|filler|skirting|rafter|end panel|grab rail|display/i.test(type) || /filler|skirting|end panel|panel$/i.test(uses);
  const part = isPart ? ' (a part, not a unit)' : '';
  if (/kitchen|semi modular|chimney|breakfast|midway/i.test(type) || (/sink|hob/i.test(uses) && !/vanity/i.test(type))) {
    const at = /float/i.test(type) ? 'hung off the floor as a floating base unit' : /chimney/i.test(type) ? 'around the chimney' : /breakfast/i.test(type) ? 'as a breakfast table' : /midway/i.test(type) ? 'in the midway between counter and wall units' : /open shel/i.test(type) ? 'as open shelves on the wall' : where;
    const job = /sink/i.test(uses) ? ', under the sink' : /hob/i.test(uses) ? ', under the hob' : /corner/i.test(`${name} ${uses}`) || b?.flags?.corner ? ', at a corner of the run' : '';
    return `Kitchen${part}, ${at}${job}`;
  }
  if (/vanity/i.test(type)) return `Bathroom, as a vanity unit ${{ wall: 'hung on the wall', suspended: 'hung off the floor', base: 'standing on the floor' }[kind] ?? ''}`.trim();
  if (/junior/i.test(type)) return 'The kids\' bedroom (HL Junior)';
  if (/bed/i.test(type)) return `The bedroom, as a bed${/space saving/i.test(type) ? ' that folds away to save space' : ''}`;
  if (/loft/i.test(type)) return /kitchen/i.test(`${name} ${m.subcategory ?? ''} ${(m.pricedBy ?? []).join(' ')}`) ? 'Kitchen, as a loft above the wall units' : 'Above a wardrobe or the kitchen wall units, as a loft';
  if (/wardrobe|floor to ceiling|armadio/i.test(type) || /wardrobe/i.test(name)) return `The bedroom, as a ${/sliding|slide/i.test(type) ? 'sliding' : /folding/i.test(type) ? 'sliding-folding' : 'hinged'} wardrobe${/wardrobe/i.test(type) ? '' : ' part'}`;
  for (const src of [type, name]) { const r = ROOM_OF.find(([re]) => re.test(src)); if (r) return `${cap(r[2])}${part}`; }
  const hits = (m.pricedBy ?? []).map((p) => ROOM_OF.find(([re]) => re.test(p))).filter(Boolean);
  const rooms = [...new Set(hits.flatMap((r) => r[1].split(' or ')))];
  if (new Set(hits.map((r) => r[2])).size === 1) return `${cap(hits[0][2])}${part}`;
  if (rooms.length) return `${isPart ? 'A part, not a unit, for' : 'Storage for'} the ${list(rooms)} (Nucleus offers it in each)`;
  const job = { base: 'a floor unit', wall: 'a wall unit', tall: 'a tall unit', suspended: 'a suspended unit', loft: 'a loft' }[kind] ?? 'a unit';
  return isPart ? 'A part used beside other units (Nucleus names no room)' : `Outside the kitchen and wardrobe, as ${job} for the living room, dining, study, foyer or bedroom (Nucleus names no room)`;
}

/** the carcass: the kind of box, how it is made, what it stands on, what is inside */
export function carcassOf(m, b) {
  const kind = lc(m.kind).toLowerCase(), con = lc(b?.construction).replace(/-DC$/, '');
  if (b?.shutterOnly || /^no cabinet$/i.test(con)) return 'none: the front only, fixed to a wall or another unit';
  const p = b?.panels ?? [];
  if (!p.length) return con ? `${con} (Nucleus lists no panels for it)` : 'not stated in Nucleus';
  const t = p.map((x) => String(x[1] ?? '')), has = (re) => t.some((x) => re.test(x));
  let box;
  if (/frame (and|&) shutter|frame and \d? ?shutter/i.test(con)) box = 'a frame with shutters, no full box';
  else if (/ms frame/i.test(con)) box = 'a metal frame with shelves, no box';
  else if (!has(/Side|Box (Left|Right)/)) box = /panel|frame|patti/i.test(con) ? 'a panel or panel frame, no box' : 'a single panel, no box';
  else {
    const noBottom = !has(/^Bottom$|^L Bottom|Bottom Ripper|HL-Bed Bottom/), noBack = !has(/^Back Panel|Back Ripper|Box Back/);
    const top = has(/^Top$|^L Top/) ? 'a full top' : has(/Top Ripper|Front Ripper/) ? 'top rails under the counter' : null;
    box = `${{ base: 'a base box', wall: 'a wall box', tall: 'a tall box', loft: 'a loft box', suspended: 'a suspended box' }[kind] ?? 'a box'}${has(/^L Bottom|^L Top/) ? ', L-shaped' : ''}${top ? ` with ${top}` : ''}${noBottom ? ', no bottom' : ''}${noBack ? ', no back' : ''}`;
  }
  const stand = b.legs ? ', on legs' : b.skirt || m.skirt ? ', on a skirting' : '';
  const bx = boxOf(p);
  return `${box}${stand}${con ? ` (Nucleus: ${con})` : ''}${bx.inside ? `; inside, ${bx.inside}` : ''}`;
}

/** the front type in words */
export function frontTypeOf(m, b) {
  const fr = b?.fronts ?? [];
  const sides = (b?.panels ?? []).some((x) => /Side|Box (Left|Right)/.test(String(x[1])));
  if (!(b?.fronts ?? []).length && (b?.panels ?? []).length && !sides) return 'none, it is a panel';
  if (b?.cabinetOnly) return 'none: the box only, its front chosen separately';
  const f = frontsOf(fr), op = openingOf(fr), n = fr.map((x) => x[0]).join(' '), con = lc(b?.construction);
  if (!f.text) return m.shutters && !/no shutter/i.test(m.shutters) ? lc(m.shutters).toLowerCase() : 'open, no shutters';
  const how = [];
  if (/lift up/i.test(con)) how.push('lifting up');
  if (b?.construction?.sliding || /sliding/i.test(`${m.type} ${con}`)) how.push('sliding');
  if (/fold/i.test(`${m.type} ${n}`)) how.push('folding');
  if (/pullout/i.test(n)) how.push('pulling out');
  if (/flap down/i.test(`${m.remarks} ${n}`)) how.push('flapping down');
  const made = f.made.length ? f.made : /plain shutter/i.test(n) ? ['plain board'] : [];
  return `${f.text}${made.length ? `, ${list(made)}` : ''}${how.length ? `, ${list(how)}` : ''}${op.length ? `, opened by ${list(op)}` : ''}${/open/i.test(m.remarks ?? '') && !/push to open|push open/i.test(m.remarks) ? ', with open space' : ''}`;
}

/** the steps between standard widths: one gap, or the sizes themselves */
function widthSteps(ws, total) {
  if (!ws?.length) return null;
  if (ws.length === 1) return `one standard width, ${num(ws[0])} mm`;
  const gaps = new Set(ws.slice(1).map((w, i) => w - ws[i]));
  if (gaps.size === 1 && ws.length === total && total > 2) return `${num(total)} standard widths, ${num(ws[0])} to ${num(ws[ws.length - 1])} mm every ${num([...gaps][0])} mm`;
  if (total <= 10) return `${num(total)} standard widths: ${list(ws.map((w) => num(w)))} mm`;
  return `${num(total)} standard widths from ${num(ws[0])} to ${num(ws[ws.length - 1])} mm, mostly ${num([...gaps].sort((a, b) => ws.slice(1).filter((w, i) => w - ws[i] === b).length - ws.slice(1).filter((w, i) => w - ws[i] === a).length)[0])} mm apart`;
}
/** each axis: its range and how it changes within it */
export function sizesOf(m) {
  const sz = m.size;
  if (!sz?.w) return null;
  const axis = (k, word) => {
    const r = sz[k], st = sz.step?.[k], free = sz.free?.[k];
    if (r[0] === r[1] && !free) return `${word} ${num(r[0])} mm, fixed`;
    const custom = free ? (st > 0 ? `made to measure in ${num(st)} mm steps` : 'made to measure (Nucleus states no step)') : null;
    if (k === 'w') {
      const std = widthSteps(sz.widths, sz.widthCount);
      return `${word} ${range(r)}: ${[std, custom ?? 'standard widths only'].filter(Boolean).join('; ')}`;
    }
    return `${word} ${range(r)}${custom ? `, ${custom}` : ', standard sizes only'}`;
  };
  return [axis('w', 'Width'), axis('h', 'Height'), axis('d', 'Depth')].join('. ');
}

/** what Nucleus lists for a module: its kit's parts (opened one level), its accessories, its handles */
export function nucleusFor(id, acc) {
  const r = acc?.modules?.[id]; if (!r) return { kit: [], accessories: [], handles: [] };
  const flat = (list) => (list ?? []).flatMap((h) => (h.parts?.length ? h.parts : [h]));
  const byId = acc._byId ??= new Map(acc.accessories.map((a) => [a.id, a]));
  return { kit: [...flat(acc.kits?.[r.kit]), ...flat(acc.shutterKits?.[r.shutterKit])], accessories: r.accessories.map((x) => byId.get(x)).filter(Boolean), handles: acc.handleSets?.[r.handles] ?? [] };
}
/** the accessories a module may take, by kind with their makes */
export function accessoriesLine(list) {
  const live = list.filter((a) => a.enabled);
  if (!live.length) return null;
  const by = new Map();
  for (const a of live) { const k = by.get(a.kind) ?? { names: new Set(), makes: new Set() }; k.names.add(a.name.replace(/[-\s]*(dc|v\d)$/i, '')); if (a.make) k.makes.add(a.make); by.set(a.kind, k); }
  const kinds = [...by].sort((x, y) => y[1].names.size - x[1].names.size).map(([k, v]) => `${k.toLowerCase()} (${v.names.size}${v.makes.size ? `; ${[...v.makes].slice(0, 4).join(', ')}` : ''})`);
  return `${live.length} it can take in Nucleus: ${list.length > live.length ? '' : ''}${kinds.join(', ')}`;
}

/** one module in words: what it is, then the five things a person needs (space, carcass, front, sizes, steps), then the rest */
export function describe(m, built, util, qc, acc) {
  const b = built?.[m.id];
  const s = [];
  const more = /\w/.test(m.more ?? '') ? `; ${lc(m.more)}` : '';
  const title = `${m.name}${m.remarks && m.remarks !== m.name ? ` (${lc(m.remarks)}${more})` : ''}`;
  s.push(`${title}: a ${m.group === 'Other' ? '' : `${m.group} `}module, ${m.status === 'live' ? 'live in Nucleus' : m.status === 'ended' ? 'past its end date in Nucleus' : 'disabled in Nucleus'}; Nucleus type ${lc(m.type).replace(/-DC$/, '')}.`);
  s.push(`Space: ${spaceOf(m, b)}.`);
  s.push(`Carcass: ${carcassOf(m, b)}.`);
  s.push(`Front: ${frontTypeOf(m, b)}.`);
  const sizes = sizesOf(m);
  if (sizes) s.push(`Sizes: ${sizes}.`);
  const have = nucleusFor(m.id, acc);
  const fits = fittingsFor(m, b, have);
  if (fits.length) s.push(`Fittings: ${fittingsLine(fits)}.`);
  const al = accessoriesLine(have.accessories);
  if (al) s.push(`Accessories: ${al}.`);
  else if (acc) s.push(`Accessories: none linked in Nucleus${m.accessories?.max ? ` (though it allows ${m.accessories.min} to ${m.accessories.max})` : ''}.`);
  const fl = b?.flags ?? {};
  const also = [fl.corner && 'a corner unit', fl.countertop && 'with a counter top', fl.alu_frame && 'an aluminium frame', fl.no_hinge_holes && 'no hinge holes'].filter(Boolean);
  if (also.length) s.push(`Also: ${list(also)}.`);
  const uses = usesWords(m.uses ?? []);
  if (uses.length) s.push(`Used as: ${list(uses)}.`);
  if (m.features?.length) s.push(`Options in Nucleus: ${list(m.features.map((x) => x.toLowerCase()))}.`);
  if (m.brands?.length) s.push(`Sold under ${list(m.brands)}.`);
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
export function describeAll(mods, built, util, qc, acc) {
  const byId = new Map(mods.map((m) => [m.id, m]));
  const out = new Map();
  for (const m of mods) out.set(m.id, describe({ ...m, twinNames: (m.twin ?? []).map((id) => byId.get(id)?.name).filter(Boolean) }, built, util, qc, acc));
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const DATA = process.env.MA_DATA ?? path.resolve(import.meta.dirname, '../.data');
  const read = (f) => (fs.existsSync(path.join(DATA, f)) ? JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')) : null);
  const mods = read('modules.json').modules;
  const d = describeAll(mods, read('construction.json')?.modules, read('utilisation.json'), read('deconstruct.json'), read('accessories.json'));
  const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const rows = [['Nucleus id', 'Module', 'Brand', 'Status', 'Description'], ...mods.map((m) => [m.id, m.name, m.group, m.status, d.get(m.id)])];
  fs.writeFileSync(path.join(DATA, 'descriptions.csv'), `﻿${rows.map((r) => r.map(q).join(',')).join('\n')}\n`);
  console.log(JSON.stringify({ msg: 'every module in words', modules: mods.length, file: '.data/descriptions.csv', sample: d.get(mods[0].id) }, null, 1));
}

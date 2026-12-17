// Project Atom: the most used base units in detail (PD, 3 Dec 2026: "for the drawer base system, also add the runner or
// the channel? For the door base system, can you add the hinge? I want to also see the pattern of the drill and
// everything else. The detailing is very important to be able to visually see what similarities there are and what
// differences there are in terms of the unit itself. That will give us the kind of variations that we'll have to
// maintain. Only do this for units first, which have more than 1,000 units consumed or used among the homes").
// For each base unit with more than DETAIL_MIN pieces on last year's R2P quotes (.data/base-units.json), from Module
// Analytics' parts and drilling (SKU Creator V2's generator, .data/deconstruct/<id>.json there):
//   - its hardware, drawn where its holes are: each hinge as a cup in the door (it turns with the door), an arm and a
//     mounting plate on the side panel's hinge plate holes (they stay on the box); each drawer runner as a cabinet member on the side panel's runner holes and a drawer
//     member that slides out with the drawer. Only what the drilling places is drawn: a pull-out has no runner holes in
//     the generator, so none is drawn and the gap is said;
//   - every panel's drill pattern, each hole by its distance from the nearest edges (so a 600 and a 900 panel drilled the
//     same way read the same), and for each panel role (side panels, bottom, top, rails, fronts) which units share a
//     pattern: the variations to maintain.
// The generator's hole positions are typical System 32 and cam-and-dowel conventions, not a CID or hardware template; the
// page says so. Writes .data/base-units-detail.json; reads every source only.
// Then (PD, 3 Dec 2026: "Let's start doing the detailed view for" the minimum set) every unit the minimum set keeps
// (src/minset.mjs at its starting switches), with the units over the line as well.
//   npm run details [-- --min 1000] [-- --units-over-only]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { minimumSet } from './minset.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, '.data');
const PARTS = path.resolve(ROOT, '../Module Analytics Alterego/.data/deconstruct');
export const DETAIL_MIN = 1000;

/** a panel's role, the same across units: its name without shape marks, ordinals and brand words */
export function roleOf(panel) {
  const n = String(panel.name ?? '').toLowerCase();
  if (panel.group === 'front' || panel.group === 'glass') return /pull ?-?out|pullou/.test(n) ? 'Pull-out front' : /drawer|facia|fascia/.test(n) ? 'Drawer front' : /left/.test(n) ? 'Door, left' : /right/.test(n) ? 'Door, right' : 'Door';
  if (/side panel left/.test(n)) return 'Side panel, left';
  if (/side panel right/.test(n)) return 'Side panel, right';
  if (/bottom panel/.test(n)) return 'Bottom';
  if (/top panel/.test(n)) return 'Top';
  if (/ripper rear|ripper back/.test(n)) return 'Top rail, rear';
  if (/ripper front/.test(n)) return 'Top rail, front';
  if (/back panel/.test(n)) return 'Back';
  return panel.name;
}
export const ROLES = ['Side panel, left', 'Side panel, right', 'Bottom', 'Top', 'Top rail, rear', 'Top rail, front', 'Back', 'Door', 'Door, left', 'Door, right', 'Drawer front', 'Pull-out front'];

/** a hole by its distance from the nearest edges: [purpose, face, from the near end, which end, from the near side, which side, dia, depth] */
const edgeWise = (o, L, W) => { const [purpose, face, a, b, dia, depth] = o; const ea = a <= L / 2 ? ['s', a] : ['e', L - a], eb = b <= W / 2 ? ['s', b] : ['e', W - b]; return [purpose, face, Math.round(ea[1]), ea[0], Math.round(eb[1]), eb[0], dia, depth]; };
/** a panel's drill pattern: its holes edge-wise, sorted, as one string */
export const patternOf = (panel) => panel.ops.map((o) => edgeWise(o, panel.length, panel.width).join(':')).sort().join('|');

/** hardware drawn where the drilling places it: hinges (cup, arm, plate) and runners (cabinet and drawer members) */
export function hardwareOf(d) {
  const out = [], P = new Map(d.parts.map((p) => [p.id, p])), panels = d.drilling?.panels ?? [];
  const sides = panels.filter((pn) => /side panel/i.test(pn.name));
  const plates = sides.flatMap((pn) => pn.ops.filter((o) => o[0] === 'hinge plate').map((o) => ({ at: o[6], panel: pn })));
  let k = 0;
  for (const pn of panels) {
    const front = P.get(pn.part);
    for (const o of pn.ops.filter((x) => x[0] === 'hinge cup')) {
      const [x, y, z] = o[6], dia = o[4], depth = o[5], of = front?.of ?? front?.cut?.name ?? pn.name;
      // the plate: the pair of hinge plate holes on the side panel nearest the cup, at its height
      const near = plates.filter((p) => Math.sign(p.at[0]) === Math.sign(x) && Math.abs(p.at[1] - y) <= 30);
      const px = near.length ? near[0].at[0] : x < 0 ? x - 5 : x + 5, pz = near.length ? near.reduce((a, p) => a + p.at[2], 0) / near.length : z - 37;
      const dir = Math.sign(-px) || 1; // into the cabinet, away from the side panel
      out.push({ id: `hw${++k}`, shape: 'cylinder', axis: 'z', size: [dia, depth, dia], at: [x, y, z + depth / 2], of, color: '#8d939b', cut: { group: 'hardware', name: `Hinge cup, ${dia} mm` }, detail: 'hinge' });
      // the arm stays on its plate as the door swings open about it; the cup turns with the door
      out.push({ id: `hw${++k}`, shape: 'box', size: [10, 16, Math.max(20, z - pz + 18)], at: [px + dir * 9, y, (pz + z) / 2], color: '#8d939b', cut: { group: 'hardware', name: 'Hinge arm' }, detail: 'hinge' });
      out.push({ id: `hw${++k}`, shape: 'box', size: [6, 50, 18], at: [px + dir * 3, y, pz], color: '#6b7078', cut: { group: 'hardware', name: 'Hinge mounting plate' }, detail: 'hinge', ...(near.length ? {} : { placed: 'no hinge plate holes found: placed 37 mm in' }) });
    }
  }
  // runners: each row of runner holes on a side panel
  for (const pn of sides) {
    const rows = new Map();
    for (const o of pn.ops.filter((x) => x[0] === 'runner')) { const key = Math.round(o[6][1]); rows.set(key, [...(rows.get(key) ?? []), o[6]]); }
    for (const [y, pts] of rows) {
      const x = pts[0][0], dir = Math.sign(-x) || 1, z0 = Math.min(...pts.map((p) => p[2])), z1 = Math.max(...pts.map((p) => p[2])), len = z1 - z0 + 60;
      out.push({ id: `hw${++k}`, shape: 'box', size: [12, 36, len], at: [x + dir * 6, y, (z0 + z1) / 2], color: '#6b7078', cut: { group: 'hardware', name: 'Runner, cabinet member' }, detail: 'runner' });
      out.push({ id: `hw${++k}`, shape: 'box', size: [9, 28, len - 20], at: [x + dir * 16, y, (z0 + z1) / 2 + 10], color: '#a3a9b1', cut: { group: 'hardware', name: 'Runner, drawer member' }, detail: 'runner' });
    }
  }
  return out;
}

/**
 * @param bu .data/base-units.json
 * @param partsOf (id) => the module's deconstruct (parts and drilling), or null
 */
export function buildDetails(bu, partsOf, min = DETAIL_MIN, also = null) {
  const units = bu.units.filter((u) => u.pieces > min || also?.has(u.id)).sort((a, b) => b.pieces - a.pieces);
  const notes = new Set(), out = [];
  for (const u of units) {
    const d = partsOf(u.id); if (!d) { out.push({ id: u.id, code: u.code, missing: true }); continue; }
    for (const n of d.drilling?.notes ?? []) notes.add(n);
    const hardware = hardwareOf(d), names = d.parts.map((p) => p.cut?.name ?? p.name ?? '');
    const fronts = d.parts.filter((p) => p.cut?.group === 'front' || p.slot === 'shutter').map((p) => ({ name: p.cut?.name ?? p.name, role: roleOf({ name: p.cut?.name ?? p.name, group: 'front' }) }));
    const panels = (d.drilling?.panels ?? []).map((pn) => ({ part: pn.part, name: pn.name, role: roleOf(pn), group: pn.group, length: pn.length, width: pn.width, thickness: pn.thickness, ops: pn.ops.map((o) => o.slice(0, 6)), pattern: patternOf(pn) }));
    // a front with no holes (a G-profile or Gola front has no handle holes; a pull-out no hinge) is a panel too
    for (const f of fronts) if (!panels.some((p) => p.name === f.name)) panels.push({ part: null, name: f.name, role: f.role, group: 'front', length: null, width: null, thickness: 18, ops: [], pattern: '' });
    const count = (pur) => panels.reduce((a, p) => a + p.ops.filter((o) => o[0] === pur).length, 0);
    const kind = fronts.some((f) => f.role === 'Pull-out front') ? 'Pull-out' : fronts.some((f) => f.role === 'Drawer front') ? 'Drawers' : 'Doors';
    const runnerRows = hardware.filter((h) => h.cut.name === 'Runner, cabinet member').length;
    out.push({
      id: u.id, code: u.code, name: u.name, brand: u.brand, grip: u.grip, look: u.look, kind, pieces: u.pieces, homes: u.homes, size: d.size,
      hinges: d.drilling?.hinges ?? 0, runners: runnerRows / 2, drawerSystem: names.find((n) => /drawer side/i.test(n)) ?? null, handle: names.find((n) => /handle \d|bar handle/i.test(n)) ?? null,
      channel: names.filter((n) => /handleless/i.test(n)),
      holes: { 'hinge cup': count('hinge cup'), 'hinge plate': count('hinge plate'), runner: count('runner'), handle: count('handle'), 'joint cam': count('joint cam'), 'joint bolt': count('joint bolt'), dowel: count('dowel'), 'shelf pin': count('shelf pin') },
      gaps: kind === 'Pull-out' && !runnerRows ? ['No runner holes in the generator\'s drilling for the pull-out, so its runner is not drawn'] : [],
      panels, hardware,
    });
  }
  // each role's patterns across the units: the variations to maintain
  const compare = ROLES.map((role) => {
    const by = new Map();
    for (const u of out.filter((x) => !x.missing)) for (const p of u.panels.filter((x) => x.role === role)) { const k = p.pattern; if (!by.has(k)) by.set(k, []); if (!by.get(k).includes(u.id)) by.get(k).push(u.id); }
    const pats = [...by.entries()].sort((a, b) => b[1].length - a[1].length).map(([pattern, ids], i) => ({ letter: String.fromCharCode(65 + i), pattern, units: ids, holes: pattern ? pattern.split('|').length : 0 }));
    return { role, patterns: pats, units: pats.reduce((a, p) => a + p.units.length, 0) };
  }).filter((r) => r.units);
  // hardware sets: the same hinges, runners, drawer system and handle
  const hw = new Map();
  for (const u of out.filter((x) => !x.missing)) { const k = [u.hinges ? `${u.hinges} hinges` : '', u.runners ? `${u.runners} pairs of runners` : '', u.drawerSystem ?? '', u.handle ?? '', u.channel.length ? 'handleless channel' : ''].filter(Boolean).join(' · ') || 'no hinge, runner or handle'; hw.set(k, [...(hw.get(k) ?? []), u.id]); }
  return {
    made: new Date().toISOString(), min, rule: also ? `the minimum set's ${also.size.toLocaleString('en-IN')} base units, and those with more than ${min.toLocaleString('en-IN')} pieces on last year's R2P quotes` : `base units with more than ${min.toLocaleString('en-IN')} pieces on last year's R2P quotes`,
    set: also ? 'minimum' : 'over the line', top: bu.units.filter((u) => u.pieces > min).map((u) => u.id),
    notes: [...notes], units: out, compare, hardwareSets: [...hw.entries()].map(([label, ids]) => ({ label, units: ids })).sort((a, b) => b.units.length - a.units.length),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const i = process.argv.indexOf('--min'), min = i > 0 ? Number(process.argv[i + 1]) : DETAIL_MIN;
  const bu = JSON.parse(fs.readFileSync(path.join(DATA, 'base-units.json'), 'utf8')), hf = path.join(DATA, 'base-units-homes.json');
  const also = !process.argv.includes('--units-over-only') && fs.existsSync(hf) ? new Set(minimumSet(bu.units, JSON.parse(fs.readFileSync(hf, 'utf8')).homes).keep.map((i) => bu.units[i].id)) : null;
  const r = buildDetails(bu, (id) => { const f = path.join(PARTS, `${id}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; }, min, also);
  fs.writeFileSync(path.join(DATA, 'base-units-detail.json'), JSON.stringify(r));
  console.log(JSON.stringify({ msg: 'base units in detail', min, set: r.set, units: r.units.length, patterns: Object.fromEntries(r.compare.map((c) => [c.role, c.patterns.length])), hardwareSets: r.hardwareSets.length }));
}

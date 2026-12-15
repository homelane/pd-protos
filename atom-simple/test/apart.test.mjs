// Atom Simple: how a module comes apart in 3D (PD, 3 Dec 2026, for Atom's fly-by: "if it's a drawer or a pullout, the
// flyby actually needs to be the mechanics of a pullout ... If it's a drawer, it needs to be the full unit, and the structure
// needs to be separated out"; later: "Should it not open along the hinge, ideally?"). The rule is src/split.mjs; Atom's canvas (its web/canvas3d.js, which this app serves as it
// is) does the moving with its rig(). These checks run the rule on real modules (Module Analytics' parts: B3DR, B1SPO,
// B2S1DR, B1S, BBC1S-Left) and run Atom's own canvas, read from its folder into a throwaway copy (Atom is never changed),
// against it: what moves together, what stays, each door's hinge side, and where a pull-out's frame is drawn here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { comesApart, apartText, inView, atomLayer, frontKind } from '../src/split.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PARTS = process.env.MA_PARTS ?? path.resolve(ROOT, '../Module Analytics Alterego/.data/deconstruct');
const CANVAS = path.resolve(ROOT, '../Catalogue Consolidation Alterego/web/canvas3d.js');
const THREE = process.env.SIMPLE_THREE ?? path.resolve(ROOT, '../SKU Creator V2/node_modules/three/build/three.module.js');
const partsOf = (id) => { const f = path.join(PARTS, `${id}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; };
const HAVE = [10008, 10023, 10016].every((id) => fs.existsSync(path.join(PARTS, `${id}.json`)));
const names = (d, ids) => ids.map((id) => d.parts.find((p) => p.id === id)?.cut?.name).sort();
const roles = (d, A) => { const by = {}; for (const p of d.parts) (by[A.role.get(p.id)] ??= []).push(p.cut?.name); return by; };

test('a drawer unit (B3DR): each drawer slides out whole, front, handle and box; the box stays', { skip: !HAVE && "Module Analytics' parts are not on this Mac" }, () => {
  const d = partsOf(10008), A = comesApart(d.parts);
  assert.deepEqual(A.units.map((u) => [u.kind, u.of]), [['drawer', '1st Drawer Facia'], ['drawer', '2nd Drawer Facia'], ['drawer', '3rd Drawer Facia']]);
  for (const u of A.units) {
    assert.deepEqual(names(d, u.parts), [u.of, 'Bar handle 320 mm'].sort(), `${u.of}: its front and its handle`);
    assert.deepEqual(names(d, u.box), ['Drawer back', 'Drawer bottom', 'Drawer side (InnoTech, metal)', 'Drawer side (InnoTech, metal)'], `${u.of}: its whole box`);
  }
  // each box behind its own front: the top drawer's box is the top one
  const top = A.units[0].box.map((id) => d.parts.find((p) => p.id === id).at[1]);
  assert.ok(top.every((y) => y > 640), 'the top drawer takes the top box');
  const by = roles(d, A);
  assert.equal(by.drawer.length, 18); assert.ok(!by.inner, 'nothing inside: the drawer boxes are not internals');
  assert.ok(by.structure.includes('Side Panel Left') && by.structure.includes('Back Panel') && by.structure.includes('Leg 100 mm'), 'the box stays');
  assert.equal(apartText(A), 'Each of the 3 drawers slides out whole: its front, handle and box (sides on their runners, back and bottom). The box stays where it is.');
});

test('a pull-out (B1SPO): it slides out whole with its front; its basket is not among the parts, so a frame is drawn here', { skip: !HAVE && "Module Analytics' parts are not on this Mac" }, () => {
  const d = partsOf(10023), A = comesApart(d.parts);
  assert.equal(A.units.length, 1);
  const [u] = A.units;
  assert.equal(u.kind, 'pullout'); assert.equal(u.drawnHere, true); assert.deepEqual(u.box, []);
  assert.deepEqual(names(d, u.parts), ['Bar handle 160 mm', 'Pullout Plain Shutter']);
  assert.match(apartText(A), /^The pull-out slides out whole with its front and handle; its basket is not among the module's parts, so a plain frame is drawn where it runs\. The box stays where it is\.$/);
});

test('a drawer over shutters (B2S1DR): the drawer goes out whole, each shutter swings open on its own hinges', { skip: !HAVE && "Module Analytics' parts are not on this Mac" }, () => {
  const d = partsOf(10016), A = comesApart(d.parts, d.drilling);
  assert.deepEqual(A.units.map((u) => [u.kind, u.of, u.moves, u.hinge ?? null, u.hingeFrom ?? null]), [['drawer', 'Drawer Facia', 'slides', null, null], ['shutter', 'Plain Shutter Left', 'swings', 'left', 'drilled'], ['shutter', 'Plain Shutter Right', 'swings', 'right', 'drilled']]);
  const [dr, l, r] = A.units;
  assert.equal(dr.box.length, 4, 'the drawer takes its box');
  assert.deepEqual([l.box, r.box], [[], []], 'a shutter takes no box');
  assert.deepEqual(names(d, [...l.parts, ...r.parts]), ['Bar handle 160 mm', 'Bar handle 160 mm', 'Plain Shutter Left', 'Plain Shutter Right']);
  assert.equal(apartText(A), 'The drawer slides out whole: its front, handle and box (sides on their runners, back and bottom); each of the 2 shutters swings open on its hinges (one hinged on the left, one on the right), with its handle. The box stays where it is.');
  // the views: the structure and facade keeps the drawer's box; the structure alone keeps neither fronts nor drawers
  const view = (mode) => d.parts.filter((p) => inView(A.role.get(p.id), mode)).map((p) => p.cut?.name);
  assert.ok(view('sf').includes('Drawer bottom') && view('sf').includes('Plain Shutter Left'));
  assert.ok(!view('st').some((n) => /drawer|shutter|facia|handle/i.test(n)), 'the structure alone');
  assert.ok(view('st').includes('Side Panel Right') && view('st').includes('Skirting (PVC)'));
  assert.deepEqual(view('in'), view('st'), 'no internals: the internals view is the box alone');
});

test('a one-door unit (B1S): the shutter swings open on the side its hinge cups are drilled on, with its handle', { skip: !fs.existsSync(path.join(PARTS, '10002.json')) && 'no parts' }, () => {
  const d = partsOf(10002), A = comesApart(d.parts, d.drilling);
  assert.deepEqual(A.units.map((u) => [u.of, u.moves, u.hinge, u.hingeFrom]), [['Plain Shutter', 'swings', 'left', 'drilled']]);
  assert.equal(apartText(A), 'The shutter swings open on its hinges (hinged on the left), with its handle. The box stays where it is.');
  // with no hinge cups drilled and no side in its name, the left is assumed, and said so
  const B = comesApart(d.parts);
  assert.deepEqual([B.units[0].hinge, B.units[0].hingeFrom], ['left', 'assumed']);
  assert.match(apartText(B), /\(hinged on the left; the side is assumed: no hinge cups drilled and no side in the name\)/);
});

test('a blind corner (BBC1S-Left): the shutter swings on its hinges; the fillers and the blind panel are fixed to the box and stay', { skip: !fs.existsSync(path.join(PARTS, '10027.json')) && 'no parts' }, () => {
  const d = partsOf(10027), A = comesApart(d.parts, d.drilling);
  assert.deepEqual(A.units.map((u) => [u.of, u.moves, u.hinge ?? null]), [['Filler 1', 'stays', null], ['Filler 2', 'stays', null], ['Plain Shutter Left', 'swings', 'left'], ['Blind panel', 'stays', null]]);
  assert.equal(apartText(A), 'The shutter swings open on its hinges (hinged on the left), with its handle; the 2 fillers and the blind panel are fixed to the box and stay. The box and what sits inside it stay where they are.');
  assert.equal(A.role.get('p2513'), 'facade', 'the blind panel is a front of the facade, though it stays');
});

test('a lift-up (W1TL) opens up on its top edge; a dual lift-up (WDL) folds up as a bifold; a flap down (SSBFD) folds down', { skip: ![10036, 10042, 10392].every((id) => fs.existsSync(path.join(PARTS, `${id}.json`))) && 'no parts' }, () => {
  const one = partsOf(10036), dual = partsOf(10042), down = partsOf(10392);
  const A = comesApart(one.parts, one.drilling), B = comesApart(dual.parts, dual.drilling), F = comesApart(down.parts, down.drilling);
  assert.deepEqual(A.units.map((u) => [u.of, u.kind, u.moves, u.hinge]), [['Lift Up Plain Shutter', 'flap', 'folds', 'top']]);
  assert.equal(apartText(A), 'The lift-up opens up on its top edge, with its handle. The box stays where it is.');
  // PD, 3 Dec 2026: "The dual units are bifolds": the top panel lifts on the cabinet's top edge, the bottom one folds up under it
  assert.deepEqual(B.units.map((u) => [u.of, u.kind, u.moves, u.fold, u.hinge ?? null]), [['Dual Liftup Plain Shutter Bottom', 'bifold', 'bifolds', 'bottom', null], ['Dual Liftup Plain Shutter Top', 'bifold', 'bifolds', 'top', 'top']]);
  assert.equal(B.units[0].pair, B.units[1].key, 'the bottom panel hangs on the top one');
  assert.match(apartText(B), /^The bifold folds up: its top panel lifts on the cabinet's top edge and its bottom panel, hinged to the top one, folds up under it/);
  assert.deepEqual(F.units.map((u) => [u.of, u.hinge]), [['Flap Down Plain Shutter', 'bottom']]);
  assert.match(apartText(F), /^The flap folds down on its bottom edge/);
});

test('a Gola drawer (Gola-B1DR): the handleless channel stays with the box when the drawer slides out', { skip: !fs.existsSync(path.join(PARTS, '10048.json')) && 'no parts' }, () => {
  const d = partsOf(10048), A = comesApart(d.parts), ch = d.parts.find((p) => /handleless/i.test(p.cut?.name ?? ''));
  assert.ok(ch, 'its Gola channel');
  assert.deepEqual(A.units.map((u) => [u.kind, u.box.length]), [['drawer', 4]], 'the drawer takes its box, not the channel');
  assert.ok(!A.units.some((u) => [...u.parts, ...u.box].includes(ch.id)), 'the channel does not move');
  assert.ok(inView(A.role.get(ch.id), 'sf') && A.role.get(ch.id) !== 'inner', 'it shows with the structure and facade');
});

test('a wardrobe with inner drawers: a drawer with no front on the facade stays inside, with the internals', { skip: !fs.existsSync(path.join(PARTS, '13831.json')) && 'no parts' }, () => {
  const d = partsOf(13831), A = comesApart(d.parts), by = roles(d, A);
  assert.deepEqual(A.units.map((u) => u.kind), ['shutter']);
  assert.ok(by.inner.includes('Internal Drawer Fascia 1') && by.inner.includes('Drawer Bottom Panel 2'));
  assert.equal(A.innerDrawers, 12);
});

// Atom's canvas, as it is, in a throwaway copy: three.js from SKU Creator V2 for the page's /vendor path, and its rig(),
// buildScene() and FRONT_KIND exported for the check
const CAN = fs.existsSync(CANVAS) && fs.existsSync(THREE) && fs.existsSync(PARTS);
async function atomCanvas() {
  const src = fs.readFileSync(CANVAS, 'utf8');
  assert.ok(src.includes("from '/vendor/three.module.js'") && /\nfunction rig\(built\)/.test(src) && /\nfunction buildScene\(data\)/.test(src) && /\nconst FRONT_KIND = /.test(src), "Atom's canvas changed shape: look at its rig() again");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atom-simple-canvas-'));
  fs.writeFileSync(path.join(dir, 'canvas3d.mjs'), `${src.replace("'/vendor/three.module.js'", JSON.stringify(pathToFileURL(THREE).href))}\nexport { rig as __rig, buildScene as __buildScene, FRONT_KIND as __FRONT_KIND };\n`);
  globalThis.window ??= { dispatchEvent() {} };
  try { return await import(pathToFileURL(path.join(dir, 'canvas3d.mjs')).href); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const KS = [0.15, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 1];
/** each part's movement in Atom's canvas at each step of Take apart: its turn (a quaternion) and the shift that goes with
 *  it, so the parts of one door turning about its hinge, or of one drawer sliding, move as one */
function atomMoves(C, d) {
  const b = C.__buildScene(d), R = C.__rig(b), way = new Map();
  for (const k of KS) {
    R.apply(k);
    for (const m of b.meshes) {
      const u = m.userData, dq = m.quaternion.clone().multiply(u.homeQ.clone().invert()); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
      const t = m.position.clone().sub(u.home.clone().applyQuaternion(dq));
      (way.get(u.part.id) ?? way.set(u.part.id, []).get(u.part.id)).push([dq.x, dq.y, dq.z, dq.w, t.x, t.y, t.z]);
    }
  }
  return { way, standIns: R.standIns.length };
}
const same = (a, b) => a.every((s, i) => s.every((v, j) => Math.abs(v - b[i][j]) < (j < 4 ? 1e-6 : 0.05)));
const still = (a) => a.every((s) => Math.abs(s[3] - 1) < 1e-9 && Math.hypot(s[4], s[5], s[6]) < 0.05);
/** a turning front's hinge in Atom's canvas: the line its turn leaves in place, as left or right (top or bottom) of the front */
function hingeOf(way, fronts) {
  const [x, y, z, w, tx, ty, tz] = way[way.length - 1], ang = 2 * Math.acos(Math.min(1, w)), c = Math.cos(ang), sn = Math.sin(ang), lo = (i) => Math.min(...fronts.map((p) => p.at[i] - p.size[i] / 2)), hi = (i) => Math.max(...fronts.map((p) => p.at[i] + p.size[i] / 2));
  if (Math.abs(y) > Math.abs(x)) { // about the upright: solve (I - R) p = t in plan, R turning by ang about y (sign in y)
    const s2 = Math.sign(y) * sn, a11 = 1 - c, a12 = -s2, a21 = s2, a22 = 1 - c, det = a11 * a22 - a12 * a21, px = (tx * a22 - a12 * tz) / det;
    return Math.abs(px - lo(0)) < Math.abs(px - hi(0)) ? 'left' : 'right';
  }
  const s2 = Math.sign(x) * sn, a11 = 1 - c, a12 = s2, a21 = -s2, a22 = 1 - c, det = a11 * a22 - a12 * a21, py = (ty * a22 - a12 * tz) / det; // about the width
  return Math.abs(py - lo(1)) < Math.abs(py - hi(1)) ? 'bottom' : 'top';
}

test("Atom's own canvas takes modules apart the same way: the same parts move as one, the rest stay, the same hinge sides, the same frames drawn", { skip: !CAN && "Atom's canvas, three.js or the parts are not on this Mac" }, async () => {
  const C = await atomCanvas();
  // the units checked by name and the hard cases (Gola channels, wardrobe drawers, glass shutters over drawers, inner
  // drawers, a blind corner, lift-ups and a flap down), then every fifth module Module Analytics drew
  const named = [10002, 10008, 10023, 10016, 10027, 10036, 10042, 10048, 10063, 10203, 10392, 11559, 13831, 13875];
  const ids = [...new Set([...named, ...fs.readdirSync(PARTS).map((f) => Number(f.replace('.json', ''))).filter((id) => id % 5 === 0)])];
  let n = 0, doors = 0;
  for (const id of ids) {
    const d = partsOf(id); if (!d?.parts?.length) continue; n++;
    const A = comesApart(d.parts, d.drilling), M = atomMoves(C, d), cls = new Map(d.parts.map((p) => [p.id, 'stays'])), byId = new Map(d.parts.map((p) => [p.id, p]));
    for (const u of A.units) if (u.moves !== 'stays') for (const pid of [...u.parts, ...u.box]) cls.set(pid, u.key);
    const groups = new Map(); for (const [pid, c] of cls) (groups.get(c) ?? groups.set(c, []).get(c)).push(pid);
    for (const [c, pids] of groups) {
      if (c === 'stays') { for (const pid of pids) assert.ok(still(M.way.get(pid)), `${d.name} (${id}): Atom moves ${byId.get(pid)?.cut?.name}, which this rule keeps in place`); continue; }
      const first = M.way.get(pids[0]);
      assert.ok(!still(first), `${d.name} (${id}): ${c} does not move in Atom's canvas`);
      for (const pid of pids) assert.ok(same(M.way.get(pid), first), `${d.name} (${id}): ${byId.get(pid)?.cut?.name} does not move with ${c} in Atom's canvas`);
    }
    const slides = A.units.filter((u) => u.slides).map((u) => M.way.get(u.parts[0]));
    for (let i = 0; i < slides.length; i++) for (let j = i + 1; j < slides.length; j++) assert.ok(!same(slides[i], slides[j]), `${d.name} (${id}): two drawers move as one`);
    for (const u of A.units.filter((x) => x.hinge)) { doors++; const fr = u.parts.map((pid) => byId.get(pid)).filter((p) => p.cut?.group !== 'hardware'); assert.equal(hingeOf(M.way.get(fr[0].id), fr.length ? fr : u.parts.map((pid) => byId.get(pid))), u.hinge, `${d.name} (${id}): ${u.of} hinged on the other side in Atom's canvas`); }
    assert.equal(M.standIns, 2 * A.units.filter((u) => u.drawnHere).length, `${d.name} (${id}): the pull-out frames drawn here`);
    // the copies of Atom's readings agree with its canvas
    for (const p of d.parts) { assert.equal(atomLayer(p), C.layerOf(p), `${d.name}: ${p.cut?.name} layer`); if (p.of) assert.equal(frontKind(p.of), C.__FRONT_KIND(p.of), `front kind of ${p.of}`); }
  }
  assert.ok(n > 500 && doors > 300, `checked ${n} modules and ${doors} doors`);
});

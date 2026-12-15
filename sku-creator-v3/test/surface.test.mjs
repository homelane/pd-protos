// The finish's family and surface (PD, 13 Dec 2026): a layer over the front type, on every unit V3 builds
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as FX from '../src/loops/fx.mjs';
import * as WF from '../src/loops/wf.mjs';
import { FAMILIES, SURFACES, familiesFor, surfaceOfShade, surfaceWhy } from '../src/rules/surfaces.mjs';
import { applySurface, checkSurface, defaultSurface, surfaceLayer } from '../src/surface.mjs';

const musts = (u) => checkSurface(u).filter((r) => !r.ok && r.severity === 'must').map((r) => `${r.id}: ${r.what}`);

test('every unit FX and WF build takes every family and surface its front type is made in, every surface check holding', () => {
  let n = 0;
  for (const L of [FX, WF]) for (const c of L.configs()) {
    const u = L.build(c), fams = familiesFor(c.finish);
    if (!fams.length) { const v = applySurface(u, c.finish); assert.deepEqual(musts(v), [], JSON.stringify(c)); n++; continue; }
    for (const fam of fams) for (const s of FAMILIES[fam].surfaces) { const v = applySurface(u, c.finish, fam, s); assert.deepEqual(musts(v), [], `${JSON.stringify(c)} ${fam} ${s}`); assert.equal(v.surface.refused, null); n++; }
  }
  assert.ok(n > 50000, `${n} units checked`);
});
test("PD's three are told apart: prelam, thermo laminate and high-gloss laminate, each its own family on its own front", () => {
  assert.equal(FAMILIES.prelam.front, 'prelam'); assert.equal(FAMILIES['thermo-laminate'].front, 'laminate'); assert.equal(FAMILIES['high-gloss'].front, 'laminate');
  const u = FX.build(FX.configs().find((c) => c.base === 'K1' && c.finish === 'laminate' && c.layout === 'S'));
  const hg = applySurface(u, 'laminate', 'high-gloss', 'high-gloss'), th = applySurface(u, 'laminate', 'thermo-laminate', 'suede');
  assert.equal(hg.fronts.find((f) => f.kind === 'door').edge.sheen, 'gloss'); assert.equal(th.fronts.find((f) => f.kind === 'door').edge.sheen, 'matt');
  assert.ok(hg.surface.look.gloss > 0.8 && th.surface.look.gloss < 0.3);
});
test('a family or surface a front is not made in is refused, with why', () => {
  assert.match(surfaceWhy('prelam', 'high-gloss', 'high-gloss'), /made as laminate/);
  assert.match(surfaceWhy('pu', 'pu', 'textured'), /not made textured/);
  assert.match(surfaceWhy('alu', 'laminate', 'suede'), /aluminium frame takes no/);
  const u = FX.build(FX.configs().find((c) => c.finish === 'membrane'));
  const v = applySurface(u, 'membrane', 'membrane', 'metallic');
  assert.ok(v.refused.some((w) => /not made metallic/.test(w))); assert.ok(musts(v).some((m) => m.startsWith('SF.surface')));
});
test("an aluminium frame's board drawers carry prelam's default: a mixed front keeps its families apart", () => {
  const u = WF.build({ base: 'W2', layout: '[D/D](S|S)', opening: 'Handle', maker: 'hettich', H: 2000, W: 900, D: 560, hand: 'L', finish: 'alu', glass: 'frosted' });
  const v = applySurface(u, 'alu');
  assert.deepEqual(musts(v), []);
  for (const f of v.fronts.filter((x) => x.kind === 'drawer')) assert.equal(f.finish.surface.family, 'prelam');
  for (const d of v.doors) assert.equal(d.finish.surface, undefined);
});
test("every shutter shade in SpaceCraft's finish library reads into a family V3 builds and one of its surfaces", () => {
  const cat = path.resolve(import.meta.dirname, '../../SpaceCraft Alterego/prototype-3/data/v2/hl_catalogue.js');
  if (!fs.existsSync(cat)) return;
  const t = fs.readFileSync(cat, 'utf8'), i = t.indexOf('"finish_library":') + '"finish_library":'.length;
  let depth = 0, j = i; for (; j < t.length; j++) { if (t[j] === '[') depth++; else if (t[j] === ']' && --depth === 0) break; }
  const lib = JSON.parse(t.slice(i, j + 1)).filter((x) => (x.use ?? []).includes('shutter'));
  const unknown = [...new Set(lib.filter((x) => !FAMILIES[x.finish]).map((x) => x.finish))];
  assert.deepEqual(unknown, [], 'library families V3 has no rule for');
  for (const x of lib) assert.ok(FAMILIES[x.finish].surfaces.includes(surfaceOfShade(x.finish, x.surface)), `${x.code} ${x.surface}`);
  assert.equal(surfaceOfShade('thermo-laminate', 'High Gloss Thermo'), 'high-gloss');
  assert.equal(surfaceOfShade('laminate', 'Anti-Finger Print'), 'soft-touch');
});
test('a front type with no family asked for takes its default (laminate: high gloss, PD 11 Dec)', () => {
  assert.deepEqual(defaultSurface('laminate'), { family: 'high-gloss', surface: 'high-gloss' });
  assert.equal(defaultSurface('alu'), null);
  for (const s of Object.keys(SURFACES)) assert.ok(Object.values(FAMILIES).some((F) => F.surfaces.includes(s)), s);
});
test("the layer SpaceCraft offers: a front type's families, then the picked family's surfaces, the rest refused with why", () => {
  const l = surfaceLayer('laminate', { family: 'thermo-laminate', surface: 'high-gloss' });
  assert.deepEqual(l.layer.family.options.map((o) => o.value), ['laminate', 'high-gloss', 'thermo-laminate', 'metallic']);
  assert.equal(l.family, 'thermo-laminate'); assert.equal(l.surface, 'high-gloss');
  assert.deepEqual(l.layer.surface.options.filter((o) => o.ok).map((o) => o.value), ['suede', 'textured', 'high-gloss']);
  assert.match(l.layer.surface.options.find((o) => o.value === 'metallic').why[0], /not made metallic/);
  const bad = surfaceLayer('prelam', { family: 'high-gloss' });
  assert.equal(bad.family, 'prelam'); assert.match(bad.layer.family.changed, /made as laminate/);
  assert.equal(surfaceLayer('alu'), null);
});

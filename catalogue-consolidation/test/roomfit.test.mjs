// The room check (src/roomfit.mjs): each sampled kitchen's long-tail items, each with a stand-in from A or none; a stand-in
// is always in the brand's A and does the same job; nothing returns a cost, margin or price.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { jobOf } from '../src/roomfit.mjs';

test('a cabinet\'s job, from its name and construction', () => {
  const j = (code, name, construction = '', drawers = 0) => jobOf({ code, name, construction, drawers });
  assert.equal(j('BBC1S-Left', 'Base Blind Corner Module 1 Shutter - Left'), 'corner');
  assert.equal(j('SB2S', 'Sink Unit 2 Shutter With Bottom'), 'sink');
  assert.equal(j('H3DR-v1', 'Hob Cabinet 3 Drawer-Version 1'), 'hob');
  assert.equal(j('B1SPO', 'Base Cabinet Bottle Pull Out'), 'pull-out');
  assert.equal(j('B2DR', 'Base Cabinet 2 Drawer', '', 2), 'drawers');
  assert.equal(j('B2S', 'Base Cabinet 2 Shutter'), 'shutters');
  assert.equal(j('W2AGS', 'Wall Cabinet 2 Aluminium Glass Shutter'), 'glass');
  assert.equal(j('WLU', 'Wall Cabinet Lift Up Unit'), 'lift-up');
});

const SB = path.resolve(import.meta.dirname, '../.data/sim-base.json'), RM = path.resolve(import.meta.dirname, '../.data/rooms.json');
test('the room check on every sampled kitchen: stand-ins from A, the same job, no costs', { skip: !fs.existsSync(SB) || !fs.existsSync(RM) }, async () => {
  const { forAgent } = await import('../src/simapi.mjs'), { fitRoom } = await import('../src/roomfit.mjs');
  const A = forAgent(), s = A.scen('default'), r = A.run(s.rules, s.pins), base = A.base, ix = new Map(base.elements.map((el, e) => [`${el.list}|${el.key}`, e]));
  let n = 0;
  for (const B of ['HL', 'DC']) for (const c of A.rooms.library[`${B}|Kitchen|All`].constructions) for (const smp of c.samples ?? []) {
    const f = fitRoom(base, r, smp, B); n++;
    assert.doesNotMatch(JSON.stringify(f), /"(cost|margin|markup|price|bill)[A-Za-z_]*"\s*:/i, 'no cost, margin or price');
    assert.equal(f.cabinets.length, smp.cabinets.length);
    for (const x of [...f.cabinets, ...f.materials]) {
      assert.equal(!!x.alt, x.t !== 'A', `${x.code ?? x.name}: a stand-in exactly when it is outside A`);
      if (x.alt && x.alt.kind !== 'none') assert.ok(x.alt.use?.length, `${x.code ?? x.name}: a stand-in names what to use`);
    }
    for (const c of f.cabinets) for (const u of c.alt?.use ?? []) {
      const e = ix.get(`cabinets|${u.mod}`); assert.equal(r.placements[e][B], 'A', `${u.code} stands in for ${c.code} and is in ${B}'s A`);
      if (c.alt.kind !== 'split') assert.equal(u.w, c.w, 'a single stand-in is made at the same width');
    }
    for (const c of f.cabinets.filter((y) => ['same', 'close', 'split'].includes(y.alt?.kind))) assert.equal(c.alt.job, c.job, 'a stand-in does the same job');
    const tail = [...f.cabinets, ...f.materials].filter((x) => x.t !== 'A');
    assert.equal(f.verdict.tail, tail.length); assert.equal(f.verdict.blockers, tail.filter((x) => x.alt.kind === 'none').length);
  }
  assert.ok(n >= 24, `at least 24 sampled kitchens (${n})`);
});

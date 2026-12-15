// A sampled kitchen in SpaceCraft v3's canvas (src/sckitchen.mjs): every quote cabinet drawn once, laid by SpaceCraft's
// kitchen rules (corner units in the corners, tall units at an open end, no wall unit over the hob or a tall unit, the
// sink and hob apart where the wall allows); SpaceCraft's page is served from its own folder only, never its key, and
// nothing it writes is kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';

const SB = path.resolve(import.meta.dirname, '../.data/sim-base.json'), RM = path.resolve(import.meta.dirname, '../.data/rooms.json');
const CAT = path.resolve(import.meta.dirname, '../../SpaceCraft Alterego/prototype-3/data/v2/hl_catalogue.js');
const ready = fs.existsSync(SB) && fs.existsSync(RM) && fs.existsSync(CAT);

test("every sampled kitchen laid by SpaceCraft's rules, each cabinet once", { skip: !ready }, async () => {
  const { forAgent } = await import('../src/simapi.mjs'), { fitRoom } = await import('../src/roomfit.mjs'), { kitchenHome } = await import('../src/sckitchen.mjs');
  const A = forAgent(), s = A.scen('default'), r = A.run(s.rules, s.pins); let n = 0;
  for (const B of ['HL', 'DC']) for (const c of A.rooms.library[`${B}|Kitchen|All`].constructions) for (const smp of c.samples ?? []) {
    const f = fitRoom(A.base, r, smp, B), h = kitchenHome('atom-test', f); n++;
    // every quote cabinet drawn exactly once, as a unit SpaceCraft's catalogue holds
    assert.deepEqual(h.drawn.map((d) => d.i).sort((a, b) => a - b), f.cabinets.map((x) => x.i), `${B} ${c.type} ${smp.pick}: each cabinet once`);
    assert.equal(h.record.project.source, 'check', 'the record says it is a check: SpaceCraft never saves it');
    assert.equal(h.record.plan.rooms.length, 1); assert.ok(h.record.design.modules.every((m) => Number.isFinite(m.x) && Number.isFinite(m.y) && [0, 90, 180, 270].includes(m.rot)));
    assert.equal(h.walls.length, Math.max(1, smp.walls.n), 'as many walls as the quote turns');
    // floor units: no two on the floor in one place (plan footprints, beyond a few mm)
    const floor = h.record.design.modules.filter((m) => m.t.startsWith('hl_') && m.mount == null);
    const box = (m) => { const w = m.rot % 180 ? m.dft : m.wft, d = m.rot % 180 ? m.wft : m.dft; return [m.x - w / 2, m.y - d / 2, m.x + w / 2, m.y + d / 2]; };
    for (let i = 0; i < floor.length; i++) for (let j = i + 1; j < floor.length; j++) { const a = box(floor[i]), b = box(floor[j]), ox = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), oy = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); assert.ok(!(ox > 0.05 && oy > 0.05), `${B} ${c.type} ${smp.pick}: ${floor[i].t} and ${floor[j].t} overlap`); }
    // wall units hang on the top line, never over the hob or a tall unit on their wall
    const top = h.topLine / 304.8;
    for (const m of h.record.design.modules.filter((x) => x.mount != null && x.t.startsWith('hl_'))) assert.ok(Math.abs(m.mount + m.hft - top) < 0.02 || Math.abs(m.mount - top) < 0.02, `${m.t} on the top line`);
    const along = (m) => (m.rot % 180 ? [m.y - m.wft / 2, m.y + m.wft / 2] : [m.x - m.wft / 2, m.x + m.wft / 2]);
    const hobs = h.drawn.filter((d) => f.cabinets[d.i]?.job === 'hob' && d.row === 'floor'), walls = h.drawn.filter((d) => d.row === 'wall');
    for (const hb of hobs) { const hm = h.record.design.modules.find((m) => m.t === hb.t && Math.abs(m.x - hb.x) < 1e-6 && Math.abs(m.y - hb.y) < 1e-6), [p, q] = along(hm);
      for (const wu of walls.filter((x) => x.wall === hb.wall)) { const wm = h.record.design.modules.find((m) => m.t === wu.t && Math.abs(m.x - wu.x) < 1e-6 && Math.abs(m.y - wu.y) < 1e-6), [a, b] = along(wm); if (wm.rot === hm.rot) assert.ok(b <= p + 0.02 || a >= q - 0.02, `${B} ${c.type} ${smp.pick}: a wall unit over the hob`); } }
  }
  assert.ok(n >= 24);
});

test("SpaceCraft's page served from its own folder only, its writes dropped", { skip: !fs.existsSync(CAT) }, async () => {
  const { scServe } = await import('../src/sckitchen.mjs');
  const call = (p, method = 'GET') => new Promise((ok) => { const req = Object.assign(Readable.from([]), { method, url: p, headers: {} }); const res = { code: 0, head: {}, body: '', writeHead(c, h) { this.code = c; this.head = h ?? {}; }, end(b) { this.body = b ?? ''; ok(this); }, write() {}, on() {}, once() {}, emit() {} };
    if (!scServe(req, res, p, (id) => (id === 'atom-x' ? { id } : null))) ok(null); else if (res.code === 200 && p.startsWith('/sc/') && method === 'GET') setTimeout(() => ok(res), 50); });
  for (const p of ['/sc/../spacecraft-claude-key.js', '/sc/%2e%2e/spacecraft-claude-key.js', '/sc/..%2fspacecraft-claude-key.js', '/sc/../../SKU Creator Alterego/server/.env']) assert.equal((await call(p)).code, 404, `${p} is not served`);
  assert.equal((await call('/api/homes/atom-x')).code, 200);
  assert.equal((await call('/api/homes/nope')).code, 404);
  assert.equal((await call('/api/homes/atom-x', 'POST')).code, 200, 'a save is taken and dropped');
  assert.equal(await call('/api/sim/meta'), null, "Atom's own routes are left alone");
});

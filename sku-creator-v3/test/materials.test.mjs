// the board layer (PD, 11 Dec 2026): the category team's 6 boards, offered by job, the sink unit BWP by default, each
// board on each kind of unit a row on the Availability screen with last year's homes
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.V3_SWITCHES = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'v3-mat-')), 'switches.json');
const { BOARDS, boardsFor, defaultFor } = await import('../src/rules/materials.mjs');
const { hasBack } = await import('../src/layer-model.mjs');
const S = await import('../src/switches.mjs');

test('six boards: four 16 mm box boards, two 6 mm backs', () => {
  assert.equal(BOARDS.length, 6);
  assert.deepEqual(boardsFor('board').map((b) => b.id), ['bwp16', 'bwr16', 'hdhmr16', 'mdfr16']);
  assert.deepEqual(boardsFor('back').map((b) => b.id), ['back6dry', 'back6wet']);
});
test("the sink unit is BWP by default (PD's), and has no back to pick", () => {
  assert.deepEqual([defaultFor('sink', 'board').value, defaultFor('sink', 'board').src], ['bwp16', 'pd']);
  assert.equal(hasBack('sink'), false);
  assert.equal(hasBack('base'), true);
});
test('every board on every kind of unit is a row; switching one off on the sink leaves the others, and says so', () => {
  const inv = S.inventory();
  const sink = inv.rows.filter((r) => r.layer === 'material' && r.carcass === 'sink');
  assert.equal(sink.length, 4);
  assert.ok(sink.find((r) => r.value === 'bwp16').default === 'pd');
  const p = S.preview({ action: 'off', items: [{ key: 'board', value: 'mdfr16', carcass: 'sink' }] });
  assert.deepEqual(p.boards[0].left, ['BWP ply 16 mm', 'BWR ply 16 mm', 'HDHMR 16 mm']);
  S.change({ action: 'off', items: [{ key: 'board', value: 'mdfr16', carcass: 'sink' }], by: 'Test person' });
  assert.ok(S.offFor({ carcass: 'sink', board: 'mdfr16' }));
  assert.equal(S.offFor({ carcass: 'base', board: 'mdfr16' }), null);
  assert.throws(() => S.change({ action: 'on', items: [{ key: 'board', value: 'mdfr16', carcass: 'sink' }], by: 'Claude' }));
});

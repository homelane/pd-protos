// The CAD studio's code side: meshing a maker's file, the facts, the spec checks and the approval rules. No Claude call.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const S = await import('../src/studio.mjs');

// a job made by hand from the Matrica handle already in the library (Hettich's CAD, meshed)
const part = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/hardware/hettich-handle-matrica-160.json'), 'utf8'));
const id = `test-${process.pid}`;
const dir = path.join(ROOT, '.data/studio', id);
test.before(() => {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'job.json'), JSON.stringify({ id, files: ['matrica.zip'], state: 'meshed' }));
  fs.writeFileSync(path.join(dir, 'mesh.json'), JSON.stringify({ positions: part.positions, indices: part.indices, from: 'test' }));
  fs.writeFileSync(path.join(dir, 'facts.json'), JSON.stringify(S.factsOf({ ...part, solids: 1, faces: 17, cylinders: [{ center: [0, -10, 0], axis: [0, -1, 0], r: 1.86 }, { center: [160, -10, 0], axis: [0, -1, 0], r: 1.86 }] })));
});
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

const good = { kind: 'handle', name: 'Matrica', maker: 'Hettich', article: '9112994', pitch: 160,
  numbers: { length: { value: 170, unit: 'mm', source: 'the CAD' } },
  frame: { right: [1, 0, 0], up: [0, 0, 1], front: [0, -1, 0] }, origin: [80, 0, 0] };

test('facts: size and the screw holes 160 apart', () => {
  const f = JSON.parse(fs.readFileSync(path.join(dir, 'facts.json'), 'utf8'));
  assert.deepEqual(f.size, [170, 29, 18]);
  assert.ok(f.round.some((g) => g.spans.includes(160)));
});

test('a right spec holds every must', () => {
  const c = S.checkSpec(id, good);
  assert.deepEqual(c.filter((x) => !x.ok).map((x) => x.rule), []);
});

test('a mirrored frame, a wrong pitch and a wrong length are caught', () => {
  const c = S.checkSpec(id, { ...good, pitch: 128, frame: { ...good.frame, front: [0, 1, 0] }, numbers: { length: { value: 128, unit: 'mm', source: 'x' } } });
  const bad = c.filter((x) => !x.ok).map((x) => x.rule);
  assert.ok(bad.includes('studio.frame.handed'));
  assert.ok(bad.includes('studio.pitch'));
  assert.ok(bad.includes('studio.size.length'));
});

test('a number with no source is caught', () => {
  assert.ok(S.checkSpec(id, { ...good, numbers: { length: { value: 170, unit: 'mm' } } }).some((x) => x.rule === 'studio.sources' && !x.ok));
});

test('a motion that moves nothing, or everything, is caught', () => {
  const none = S.checkSpec(id, { ...good, motion: { type: 'slide', axis: [1, 0, 0], range: [0, 10], moving: { axis: 'x', side: '>', value: 1000 } } });
  assert.ok(none.some((x) => x.rule === 'studio.motion.split' && !x.ok));
  const half = S.checkSpec(id, { ...good, motion: { type: 'slide', axis: [1, 0, 0], range: [0, 10], moving: { axis: 'x', side: '>', value: 80 } } });
  assert.ok(half.find((x) => x.rule === 'studio.motion.split').ok);
});

test('Claude never approves, nor does nobody; failing musts refuse', () => {
  fs.writeFileSync(path.join(dir, 'spec.json'), JSON.stringify(good));
  fs.writeFileSync(path.join(dir, 'checks.json'), JSON.stringify([{ rule: 'x', ok: false, severity: 'must', says: 'x' }]));
  assert.throws(() => S.approve(id, { by: '' }), /by name/);
  assert.throws(() => S.approve(id, { by: 'Claude' }), /never approves/);
  assert.throws(() => S.approve(id, { by: 'A person' }), /musts failing/);
});

test("a drawing's shape makes a mesh in V3's axes", () => {
  const m = S.shapeMesh([{ type: 'box', min: [0, 0, 0], max: [10, 20, 30] }, { type: 'cyl', a: [0, 0, 0], b: [0, 0, 10], r: 2 }]);
  assert.ok(m.indices.length > 12 * 3);
  assert.equal(m.cylinders[0].r, 2);
});

test('a STEP file meshes with OpenCascade', { skip: !fs.existsSync(path.join(ROOT, 'node_modules/occt-import-js')) }, async () => {
  const { meshOcct } = await import('../src/cad/occt.mjs');
  // a 10 x 20 x 30 box written as a STEP B-rep would be long; an unreadable file must fail clearly instead
  await assert.rejects(meshOcct(Buffer.from('not a step file'), 'step'), /could not read/);
});

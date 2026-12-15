import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prelamSet, prelamSkus, prelamSku, frontLines } from '../src/rules/prelam.mjs';
import { surfaceLayer } from '../src/surface.mjs';

test('the prelam set: 10 to 12 colours, each one sheet with board and finish, with where it is from', () => {
  const S = prelamSet().skus;
  assert.ok(S.length >= 10 && S.length <= 12, `${S.length} colours`);
  for (const s of S) {
    assert.match(s.id, /^PL-/); assert.equal(s.family, 'prelam');
    assert.ok(s.board?.name && s.board.t, `${s.name} has its board`);
    assert.ok(['matt', 'suede', 'textured'].includes(s.surface), `${s.name} surface ${s.surface}`);
    assert.ok(s.maker?.src, `${s.name} says where its maker is from`);
    assert.ok(s.band || s.bandSrc, `${s.name} band or why not`);
  }
  assert.equal(new Set(S.map((s) => s.id)).size, S.length);
});
test('prelam is one SKU and its band; postlam three', () => {
  const id = prelamSkus()[0].id, p = frontLines('prelam', id);
  assert.equal(p.unified, true); assert.deepEqual(p.lines.map((l) => l.part), ['prelam sheet', 'edge band']); assert.equal(p.lines[0].sku, id);
  const l = frontLines('laminate');
  assert.equal(l.unified, false); assert.deepEqual(l.lines.map((x) => x.part), ['board', 'finish', 'edge band']);
  assert.equal(frontLines('mirror'), null);
});
test('every prelam colour is on a surface prelam offers', () => {
  const ok = surfaceLayer('prelam', {}).layer.surface.options.filter((o) => o.ok).map((o) => o.value);
  for (const s of prelamSkus()) assert.ok(ok.includes(s.surface), s.name);
  assert.equal(prelamSku('nope'), null);
});

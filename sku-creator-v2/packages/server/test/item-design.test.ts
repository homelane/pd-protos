// A fixed item's design (PD, 9 Nov 2026: "we need to get to a place where we have the 3D available for all the
// non-parametric items"), offline on a throwaway store: an edit gives a fixed item the generator it is drawn by and the
// values it is drawn with, keeping where the design comes from; its model is then drawn; a module is never drawn to a
// design, a value a design doesn't have is refused, and a change set says what each item is drawn as.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-design-'));
process.env.V2_INBOX = tmp;
process.env.V2_SPEND = path.join(tmp, 'spend.jsonl');
const { Store, seedFromCard } = await import('@v2/store');
const { createServer } = await import('../src/server.ts');

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const lamp = items.find((x) => x.code === 'LGT-WALL-WIPRO-BW02001')!, b2s = items.find((x) => x.code === 'B2S')!;
let store: Awaited<ReturnType<typeof Store.open>>, app: ReturnType<typeof createServer>, url = '';
const call = async (p: string, body?: unknown, by = 'Designs (test)') => {
  const r = await fetch(url + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer t' }, body: body === undefined ? undefined : JSON.stringify({ by, ...(body as object) }) });
  const type = r.headers.get('content-type') ?? '';
  return { status: r.status, body: (/json/.test(type) ? await r.json() : {}) as Record<string, any> & { error?: string }, type };
};
const design = { generator: 'light.store@1', params: { design: 'wall_globe_rod' }, source: 'drawn to its store photo (a test)' };

before(async () => {
  store = await Store.open();
  assert.ok((await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' })).published);
  app = createServer({ store, token: 't' });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('a module is never drawn to a design; a value its design lacks is refused', async () => {
  assert.match((await call(`/api/items/${b2s.sku_id}/edit`, { edit: { design }, reason: 'a test' })).body.error!, /is a module: it is built by its construction/);
  assert.match((await call(`/api/items/${lamp.sku_id}/edit`, { edit: { design: { ...design, params: { design: 'a_chandelier' } } }, reason: 'a test' })).body.error!, /design is one of .*not a_chandelier/);
  assert.match((await call(`/api/items/${lamp.sku_id}/edit`, { edit: { design: { ...design, generator: 'modular.baseUnit@1' } }, reason: 'a test' })).body.error!, /made-to-measure unit, not a fixed item/);
  assert.match((await call(`/api/items/${lamp.sku_id}/edit`, { edit: { design: { ...design, source: ' ' } }, reason: 'a test' })).body.error!, /say where its design comes from/);
});

test("a fixed item's design: a change set says what it is drawn as; the version keeps its source and draws it", async () => {
  const pv = await call('/api/sets/preview', { kind: 'bulk', spec: { skus: [lamp.sku_id], edit: {}, edits: { [lamp.sku_id]: { design } }, title: 'a test' } });
  assert.equal(pv.status, 200, pv.body.error);
  assert.match(pv.body.items[0].changes.join('; '), /drawn in 3D: .*globe/i);
  const made = await call(`/api/items/${lamp.sku_id}/edit`, { edit: { design }, reason: 'a test' });
  assert.equal(made.status, 201, made.body.error);
  const v = (await call(`/api/items/${lamp.sku_id}/version?version=${encodeURIComponent((await call(`/api/proposals/${made.body.proposal}`)).body.version_id ?? '')}`)).body.version as VersionFull;
  assert.equal(v.generator_key, 'light.store@1');
  assert.equal(v.parameters.find((p) => p.key === 'design')?.default_value, 'wall_globe_rod');
  assert.deepEqual(v.parameters.find((p) => p.key === 'design')?.options?.map((o) => o.value), ['wall_globe_rod'], 'a fixed item: its design pinned, not offered as a setting');
  assert.ok(v.evidence.some((e) => e.field_path === 'design' && e.locator === design.source), 'its source kept');
  // and its model is drawn at its own setting
  const glb = await call(`/api/items/${lamp.sku_id}/model.glb?version=${encodeURIComponent(v.id)}`);
  assert.equal(glb.status, 200);
  assert.match(glb.type, /gltf/);
});

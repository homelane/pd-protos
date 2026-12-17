// One catalogue for modular (PD, 6 Nov 2026): a module built from Nucleus's rows is built as Nucleus builds it (V2's
// standards warn, they don't stop it); new items from an import go in as one change set, checked as any item, published
// once and withdrawn again as one; a variant of the same Nucleus module folds into its family.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-nxcat-'));
process.env.V2_INBOX = tmp;
process.env.V2_SPEND = path.join(tmp, 'spend.jsonl');
const { Store, seedFromCard, seedMasters } = await import('@v2/store');
const { createServer } = await import('../src/server.ts');

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
let store: Awaited<ReturnType<typeof Store.open>>, app: ReturnType<typeof createServer>, url = '';
type Res = { status: number; body: Record<string, any> & { error?: string } };
const call = async (p: string, body?: unknown, by = 'Nucleus ingest (test)'): Promise<Res> => {
  const r = await fetch(url + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer t' }, body: body === undefined ? undefined : JSON.stringify({ by, ...(body as object) }) });
  return { status: r.status, body: await r.json() as Res['body'] };
};
const steps = async (id: number, which = ['check', 'approve', 'publish']) => {
  for (const step of which) {
    const x = await call(`/api/sets/${id}/${step}`, {}, step === 'check' ? undefined : 'Test approver');
    assert.equal(x.status, 200, `${step}: ${x.body.error ?? ''}`);
    if (step === 'check') assert.equal(x.body.fail.length, 0, JSON.stringify(x.body.fail));
  }
};

before(async () => {
  store = await Store.open();
  await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' });
  await seedMasters(store, fx.vocab.shades.map((m) => ({ kind: 'shade' as const, code: m.code, data: { name: m.name, finish_code: m.finish_code }, state: 'live' as const, source: 'fixture' }))
    .concat(fx.vocab.finishes.map((m) => ({ kind: 'finish' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })) as never[]), { by: 'test' });
  app = createServer({ store, token: 't' });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

const r = (name: string, type: string, thickness: number, w: string, h: string, d: string) => ({ name, type, thickness, w, h, d, x: '0', y: '0', z: '0' });
// two sides, a bottom and a thin back: no top rippers, so V2's standards find faults in it
const ROWS = [r('Side Panel Left', 'Left Side', 18, 'T', 'H', 'D'), r('Side Panel Right', 'Right Side', 18, 'T', 'H', 'D'), r('Bottom Panel', 'Bottom', 18, 'W-(2*T)', 'T', 'D'), r('Back Panel', 'Back Panel', 9, 'W-26', 'H-26', 'T')];

test("a module built from Nucleus's rows is built as Nucleus builds it: V2's standards warn, they don't stop it", async () => {
  const b2s = (await store.live()).find((l) => l.code === 'B2S')!;
  const s = await call('/api/sets', { kind: 'bulk', spec: { skus: [b2s.sku_id], edit: {}, edits: { [b2s.sku_id]: { module: { panels: ROWS } } }, title: 'As Nucleus builds it (test)' }, reason: 'test' });
  assert.equal(s.status, 201, s.body.error);
  const ck = (await call(`/api/sets/${s.body.set}/check`, {})).body;
  assert.equal(ck.pass, 1, JSON.stringify(ck.fail));
  const p = (await call('/api/proposals')).body as unknown as { set_id: number; check_result: { rules: { level: string; message: string }[] } }[];
  const warned = p.find((x) => x.set_id === s.body.set)!.check_result.rules.filter((x) => x.level === 'warning' && /^As Nucleus builds it/.test(x.message));
  assert.ok(warned.length > 0, 'its faults are listed as warnings for the Category team');
  await call(`/api/sets/${s.body.set}/refuse`, { why: 'test' }, 'Test approver');
});

test('new items from an import go in as one change set and are withdrawn again as one; a variant of a Nucleus module folds into its family', async () => {
  const b2s = (await store.items()).get(`${(await store.live()).find((l) => l.code === 'B2S')!.sku_id}|${(await store.live()).find((l) => l.code === 'B2S')!.version_id}`)!;
  const v = structuredClone(b2s.version) as VersionFull;
  const other = structuredClone(v) as VersionFull & { geometry: { module: { id: number; code: string } } };
  other.geometry.module = { ...other.geometry.module, id: 10999, code: 'B2S-NEW', fronts: (other.geometry.module as unknown as { fronts: unknown[] }).fronts.slice(0, 1) } as never;
  // a variant as V2 holds them from before one code per family: the same Nucleus module under a code of its own
  const variant = structuredClone(v) as VersionFull & { geometry: { module: { id: number; code: string } } };
  variant.geometry.module = { ...variant.geometry.module, code: 'B2S-OT' };
  const add = [
    { code: 'B2S-OT', name: 'Storage base unit, 2 shutters', category_code: 'storage-other-modules.other', version: variant, why: 'a variant of Nucleus B2S' },
    { code: 'B2S-NEW', name: 'A new module', category_code: b2s.category_code, version: other, why: 'Nucleus 10999' },
    { code: 'B2S', name: 'clash', category_code: b2s.category_code, version: v },
    { code: 'bad code', name: 'x', category_code: b2s.category_code, version: v },
  ];
  const pv = (await call('/api/sets/preview', { kind: 'items', spec: { source: 'Nucleus test', add } })).body;
  assert.deepEqual(pv.skipped.map((x: { code: string }) => x.code), ['B2S', 'bad code']);
  assert.deepEqual(pv.items.map((x: { code: string; changes: string[] }) => [x.code, x.changes]), [['B2S-NEW', ['new: Nucleus 10999']], ['B2S-OT', ['new: a variant of Nucleus B2S']]]);
  const s = await call('/api/sets', { kind: 'items', spec: { source: 'Nucleus test', add }, reason: 'test' });
  assert.equal(s.status, 201, s.body.error);
  await steps(s.body.set);
  const live = new Set((await store.live()).map((l) => l.code));
  assert.ok(live.has('B2S-OT') && live.has('B2S-NEW'), 'both new items are live');
  // a variant of the same Nucleus module folds into its family; another module's doesn't
  assert.equal((await call('/api/families/fold', { code: 'B2S-NEW', into: 'B2S', reason: 'test' }, 'Test approver')).status, 400);
  // the set's publish taken back: the new items are withdrawn again
  const pub = ((await call('/api/activity?action=set.publish&limit=1')).body as unknown as { id: number }[])[0];
  const un = await call(`/api/changes/${pub.id}/undo`, { reason: 'test' }, 'Test approver');
  assert.equal(un.status, 200, un.body.error);
  assert.match(un.body.note, /2 new items withdrawn/);
  assert.ok(!(await store.live()).some((l) => l.code === 'B2S-OT' || l.code === 'B2S-NEW'));
  // proposed again and published, the variant folds
  const s2 = await call('/api/sets', { kind: 'items', spec: { source: 'Nucleus test', add: add.slice(0, 1) }, reason: 'test' });
  await steps(s2.body.set);
  const f = await call('/api/families/fold', { code: 'B2S-OT', into: 'B2S', reason: 'a variant of the same Nucleus module (test)' }, 'Test approver');
  assert.equal(f.status, 200, f.body.error);
  assert.ok(!(await store.live()).some((l) => l.code === 'B2S-OT'));
});

test("a HomeLane Store item is priced at the store's own price once a version holds the store's prices; one the store doesn't list has none", async () => {
  const lgt = (await store.live()).find((l) => l.code === 'LGT-WALL-WIPRO-BW02001')!;
  const lit = (await store.items()).get(`${lgt.sku_id}|${lgt.version_id}`)!, v = lit.version;
  const s = await call('/api/sets', { kind: 'items', spec: { source: 'test', add: [
    { code: 'HLS-TEST-0001', name: 'A wall light from the store', category_code: lit.category_code, version: v },
    { code: 'HLS-TEST-0002', name: 'One the store no longer lists', category_code: lit.category_code, version: v },
  ] }, reason: 'test' });
  assert.equal(s.status, 201, s.body.error);
  await steps(s.body.set);
  const sku = (code: string) => store.live().then((ls) => ls.find((l) => l.code === code)!.sku_id);
  // before the store's prices are read: V2's own way, as before
  assert.notEqual((await call(`/api/items/${await sku('HLS-TEST-0001')}/price`)).body.basis, 'store');
  const c = await call('/api/costs/bulk', { rows: [{ key: 'store.HLS-TEST-0001', value: 4499, unit: 'piece', source: 'homelanestore.com (test)', label: 'the store selling price' }], reason: 'test' });
  assert.equal(c.status, 200, c.body.error);
  const one = (await call(`/api/items/${await sku('HLS-TEST-0001')}/price?on=new`)).body;
  assert.deepEqual([one.basis, one.price], ['store', 4499], 'the store\'s price, to the rupee');
  const two = (await call(`/api/items/${await sku('HLS-TEST-0002')}/price?on=new`)).body;
  assert.equal(two.price, null);
  assert.match(two.missing.join(' '), /not on the HomeLane Store/);
  // New's check: the store's price comes the same from selling rates; the one off the store loses its price, and says so
  const ck = (await call(`/api/versions/${c.body.version}/check`, {})).body;
  assert.ok(!ck.selling_differs.some((x: { code: string }) => x.code === 'HLS-TEST-0001'), JSON.stringify(ck.selling_differs));
  assert.ok(ck.lost_price.some((x: { code: string }) => x.code === 'HLS-TEST-0002'));
});

test('items withdrawn as one change set, and put back as one', async () => {
  const wp = (await store.live()).find((l) => l.code === 'WP-BEADED-PANEL-COVE')!;
  const s = await call('/api/sets', { kind: 'withdraw', spec: { skus: [wp.sku_id], why: 'a V2 design neither in the Nucleus dump nor on the HomeLane Store (test)' }, reason: 'test' });
  assert.equal(s.status, 201, s.body.error);
  const shown = (await call(`/api/sets/${s.body.set}`)).body;
  assert.match(JSON.stringify(shown.spec.plan), /withdrawn: a V2 design/);
  await steps(s.body.set);
  assert.ok(!(await store.live()).some((l) => l.code === 'WP-BEADED-PANEL-COVE'));
  const pub = ((await call('/api/activity?action=set.publish&limit=1')).body as unknown as { id: number }[])[0];
  const un = await call(`/api/changes/${pub.id}/undo`, { reason: 'test' }, 'Test approver');
  assert.equal(un.status, 200, un.body.error);
  assert.ok((await store.live()).some((l) => l.code === 'WP-BEADED-PANEL-COVE'), 'back as it was');
});

test("an item New can't price is closed to new designs as one change set: New's check lists it, not a stop, and the undo opens it again", async () => {
  const off = (await store.live()).find((l) => l.code === 'HLS-TEST-0002')!;
  const s = await call('/api/sets', { kind: 'close', spec: { skus: [off.sku_id], why: 'not on the HomeLane Store (test)', rules: { [off.sku_id]: 'store.price' } }, reason: 'test' });
  assert.equal(s.status, 201, s.body.error);
  const shown = (await call(`/api/sets/${s.body.set}`)).body;
  assert.match(JSON.stringify(shown.spec.plan), /closed to new designs: not on the HomeLane Store/);
  await steps(s.body.set);
  const live = (await store.live()).find((l) => l.code === 'HLS-TEST-0002')!;
  const it = (await store.items()).get(`${live.sku_id}|${live.version_id}`)!;
  assert.deepEqual([it.version.closed?.why, it.version.closed?.rule], ['not on the HomeLane Store (test)', 'store.price'], 'still live, closed, with its rule');
  const nv = ((await call('/api/versions')).body as unknown as { id: string; state: string }[]).find((x) => x.state === 'new')!.id;
  const ck = (await call(`/api/versions/${nv}/check`, {})).body;
  assert.ok(!ck.lost_price.some((x: { code: string }) => x.code === 'HLS-TEST-0002'), 'a closed item is not a stop');
  assert.ok(ck.closed_unpriced.some((x: { code: string; why: string }) => x.code === 'HLS-TEST-0002' && /HomeLane Store/.test(x.why)), 'it is listed with why it is closed');
  // closing it again is passed over
  assert.equal((await call('/api/sets/preview', { kind: 'close', spec: { skus: [off.sku_id], why: 'x' } })).body.skipped[0].why, 'closed already');
  const pub = ((await call('/api/activity?action=set.publish&limit=1')).body as unknown as { id: number }[])[0];
  const un = await call(`/api/changes/${pub.id}/undo`, { reason: 'test' }, 'Test approver');
  assert.equal(un.status, 200, un.body.error);
  const back = (await store.live()).find((l) => l.code === 'HLS-TEST-0002')!;
  assert.equal((await store.items()).get(`${back.sku_id}|${back.version_id}`)!.version.closed, undefined, 'open again, as it was');
});

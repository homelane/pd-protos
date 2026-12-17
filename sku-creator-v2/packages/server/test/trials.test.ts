// Design trials (PD, 9 Nov 2026), offline: a run's results are listed as its index says, each drawn front on and in 3D in
// any fabric of its range from the colours the run kept, and nothing outside the trials folder can be named.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { MARKET_RATES, boxFrom, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-trials-'));
process.env.V2_INBOX = tmp;
process.env.V2_SPEND = path.join(tmp, 'spend.jsonl');
process.env.V2_TRIALS = path.join(tmp, 'trials');
// a run as designs/scripts/trial.ts keeps it: one sofa, one result, two fabrics
const RUN = 'sofas-test', parts = [boxFrom(-1000, 0, 0, 2000, 400, 900, { color: '#111111' }), boxFrom(-1000, 400, 0, 2000, 400, 200, { color: '#111111' })];
fs.mkdirSync(path.join(tmp, 'trials', RUN, 'mavaro'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'trials', RUN, 'index.json'), JSON.stringify({ run: RUN, at: '2026-11-09T00:00:00.000Z', rounds: 1, designs: [{ id: 'mavaro', name: 'Mavaro', results: [{ by: 'haiku', ok: true }] }] }));
fs.writeFileSync(path.join(tmp, 'trials', RUN, 'mavaro', 'haiku.json'), JSON.stringify({ parts, colours: { jb_ash: ['#a1b2c3', '#a1b2c3'], jb_rust: ['#c3612c', '#8a4420'] } }));
const { Store, seedFromCard } = await import('@v2/store');
const { createServer } = await import('../src/server.ts');

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
let store: Awaited<ReturnType<typeof Store.open>>, app: ReturnType<typeof createServer>, url = '';
const call = async (p: string) => { const r = await fetch(url + p, { headers: { authorization: 'Bearer t' } }); return { status: r.status, type: r.headers.get('content-type') ?? '', text: await r.text() }; };

before(async () => {
  store = await Store.open();
  assert.ok((await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' })).published);
  app = createServer({ store, token: 't' });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('a run listed; a result drawn in each fabric from its kept colours; nothing outside the trials named', async () => {
  const list = JSON.parse((await call('/api/trials')).text) as { runs: { run: string }[] };
  assert.deepEqual(list.runs.map((r) => r.run), [RUN]);
  const ash = await call(`/api/trials/${RUN}/mavaro/haiku/front.svg?fabric=jb_ash`), rust = await call(`/api/trials/${RUN}/mavaro/haiku/front.svg?fabric=jb_rust`);
  assert.match(ash.type, /svg/);
  assert.ok(ash.text.includes('#a1b2c3') && !ash.text.includes('#c3612c'), "drawn in JB Ash's colour");
  assert.ok(rust.text.includes('#c3612c') && rust.text.includes('#8a4420'), "and in JB Rust's, its shades too");
  const glb = await call(`/api/trials/${RUN}/mavaro/haiku/model.glb?fabric=jb_rust`);
  assert.equal(glb.status, 200);
  assert.match(glb.type, /gltf/);
  assert.equal((await call(`/api/trials/${RUN}/mavaro/opus/model.glb`)).status, 404, 'a result the run has not');
  assert.notEqual((await call(`/api/trials/..%2F..%2Fsecret/mavaro/haiku/front.svg`)).status, 200, 'nothing outside the trials folder');
});

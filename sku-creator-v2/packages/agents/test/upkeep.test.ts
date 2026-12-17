// Phase 5, offline, the rest of the agents: the Buyer puts a rate card's like-for-like line into New and the Checker
// checks New when it is done; every item published gets code's ERP mapping, the ERP mapper fills its gaps with
// evidence (a code from general knowledge marked assumed), a person approves it whole; the Checker's sweep prices the
// whole catalogue and says what needs a person.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import type Anthropic from '@anthropic-ai/sdk';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-upkeep-'));
process.env.V2_SOURCES = tmp;
process.env.V2_SPEND = path.join(tmp, 'spend.jsonl');
const { Store, approveProposal, checkInProposal, checkProposal, erpMappings, lastCheck, proposeItem, publishProposal, seedFromCard, seedMasters } = await import('@v2/store');
const { createServer } = await import('../../server/src/server.ts');
const { scripted } = await import('../src/index.ts');

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const B2S = items.find((x) => x.code === 'B2S')!;
let store: Awaited<ReturnType<typeof Store.open>>, app: ReturnType<typeof createServer>, url = '';
let model = scripted([]);
const post = async (p: string, body: Record<string, unknown>, by = 'a person (test)') => { const r = await fetch(url + p, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer t' }, body: JSON.stringify({ by, ...body }) }); const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j)); return j; };
const get = async (p: string) => (await fetch(url + p, { headers: { authorization: 'Bearer t' } })).json();
const until = async <T>(f: () => Promise<T | null | undefined | false>) => { for (let i = 0; i < 200; i++) { const v = await f(); if (v) return v; await new Promise((r) => setTimeout(r, 50)); } throw new Error('waited too long'); };
const call = (name: string, input: Record<string, unknown>): Anthropic.Beta.BetaToolUseBlock => ({ type: 'tool_use', id: `tu_${name}_${Math.random()}`, name, input } as Anthropic.Beta.BetaToolUseBlock);
const result = (p: { messages: Anthropic.Beta.BetaMessageParam[] }) => JSON.parse(String((p.messages[p.messages.length - 1].content as Anthropic.Beta.BetaToolResultBlockParam[])[0].content));
const runDone = async (run: number) => until(async () => { const r = await get(`/api/agents/runs/${run}`); return r.run.state !== 'running' && r; });

before(async () => {
  store = await Store.open();
  await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' });
  await seedMasters(store, fx.vocab.shades.map((m) => ({ kind: 'shade' as const, code: m.code, data: { name: m.name, finish_code: m.finish_code }, state: 'live' as const, source: 'fixture' }))
    .concat(fx.vocab.finishes.map((m) => ({ kind: 'finish' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })) as never[])
    .concat(fx.vocab.materials.map((m) => ({ kind: 'material' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })) as never[]), { by: 'test' });
  app = createServer({ store, token: 't', model: () => model });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('the Buyer: a like-for-like line into New, a line with no match left; the Checker checks New when it is done', async () => {
  const hinge = MARKET_RATES.hardware.hinge as unknown as number;
  model = scripted([
    () => ({ stop_reason: 'tool_use', content: [call('list_costs', { section: 'hardware', query: 'hinge' })] }),
    (p) => { const r = result(p); assert.ok(r.rows.some((x: { key: string }) => x.key === 'hardware.hinge')); return { stop_reason: 'tool_use', content: [call('set_cost', { key: 'hardware.hinge', value: 61.2, source: 'test card', line: 'Soft-close hinge 9281435, set 61.20' })] }; },
    () => ({ stop_reason: 'tool_use', content: [call('finish', { summary: 'hinge set; Glass knob: no key', look_at: ['the hinge'] })] }),
  ]);
  const { run } = await post('/api/agents/run', { agent: 'buyer', source: { text: 'Soft-close hinge 9281435 61.20 / set\nGlass knob 140 / pc' }, ask: 'Put this card into New.' });
  const done = await runDone(run);
  assert.equal(done.run.state, 'done', done.run.error);
  const n = await store.newId();
  assert.ok(n, 'New was opened for it');
  const row = (await store.costRows(n!)).find((r) => r.key === 'hardware.hinge')!;
  assert.equal(row.value, 61.2);
  assert.notEqual(row.value, hinge);
  assert.equal(row.made_by, 'agent:buyer');
  assert.match(row.source, /Soft-close hinge/);
  const ck = await until(async () => lastCheck(store, n!));
  assert.ok(ck.rates_changed.some((r) => r.key === 'hardware.hinge'), 'the Checker checked New against Latest');
  await store.dropNew(n!, { by: 'a person (test)' });
});

test('ERP: code maps a published item at once; the ERP mapper fills the gap, marked assumed; a person approves it whole', async () => {
  const v = structuredClone(B2S.version) as VersionFull;
  v.sku_id = 'sku-ERP1'; v.id = 'ver-ERP1';
  (v.geometry as { module: { code: string } }).module.code = 'B2SE';
  v.parameters.find((p) => p.key === 'width_mm')!.max_value = 1000;
  const pid = await proposeItem(store, { sku_id: v.sku_id, version_id: v.id, code: 'B2SE', name: 'B2S for ERP', category_code: B2S.category_code, version: v }, { by: 'a person (test)' });
  await checkProposal(store, pid, { by: 'a person (test)' });
  await checkInProposal(store, pid, { by: 'core design (test)' });
  await approveProposal(store, pid, { by: 'a person (test)' });
  await post(`/api/proposals/${pid}/publish`, {});
  const code = (await erpMappings(store, { sku_id: 'sku-ERP1' }))[0];
  assert.equal(code.made_by, 'code (on publish)');
  assert.equal(code.fields.material_type.value, 'FERT');
  assert.equal(code.fields.procurement.value, 'E');
  assert.equal(code.fields.hsn.value, null, 'no HSN kept for its category: left for the mapper');
  await assert.rejects(post(`/api/erp/${code.id}/approve`, {}), /hsn is empty/);

  model = scripted([
    () => ({ stop_reason: 'tool_use', content: [call('get_erp', { sku_id: 'sku-ERP1' })] }),
    (p) => { const r = result(p); assert.equal(r.fields.hsn.value, null); return { stop_reason: 'tool_use', content: [call('propose_erp', { sku_id: 'sku-ERP1', version_id: 'ver-ERP1', fields: { hsn: { value: '9403', basis: 'HSN 9403: other furniture (kitchen furniture of wood)', source: 'Customs Tariff of India, chapter 94', assumed: true } } })] }; },
    () => ({ stop_reason: 'tool_use', content: [call('finish', { summary: 'HSN 9403, assumed', look_at: ['confirm the HSN'] })] }),
  ]);
  const { run } = await post('/api/agents/run', { agent: 'erp', sku_id: 'sku-ERP1' });
  const done = await runDone(run);
  assert.equal(done.run.state, 'done', done.run.error);
  const m = (await erpMappings(store, { sku_id: 'sku-ERP1', state: 'proposed' }))[0];
  assert.equal(m.made_by, 'agent:erp');
  assert.deepEqual([m.fields.hsn.value, m.fields.hsn.assumed], ['9403', true]);
  await assert.rejects(post(`/api/erp/${m.id}/approve`, {}, 'agent:erp'), /may not approve/);
  await post(`/api/erp/${m.id}/approve`, {});
  assert.equal((await erpMappings(store, { sku_id: 'sku-ERP1', state: 'approved' })).length, 1);
  const nuc = await get('/api/erp/nucleus?q=hinge');
  assert.ok('found' in nuc, 'Nucleus\'s ERP list is searched (or says it is not on this Mac)');
});

test("the Checker's sweep: the whole catalogue on Latest, and what needs a person", async () => {
  const r = await post('/api/checker/sweep', {});
  assert.equal(r.items, (await store.live()).length);
  assert.ok(r.counts.no_erp >= 1, 'live items with no approved ERP mapping');
  assert.ok(!r.findings.some((f: { code: string; kind: string }) => f.code === 'B2SE' && f.kind === 'no_erp'), 'the approved one is not among them');
  const again = await post('/api/checker/sweep', {});
  assert.equal(again.new, 0, 'the next sweep says nothing is new');
  assert.equal((await get('/api/checker/sweeps')).length, 2);
  void publishProposal;
});

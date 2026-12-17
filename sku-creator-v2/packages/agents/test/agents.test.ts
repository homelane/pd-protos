// Phase 5, offline: the agent path with a scripted model in place of Claude, over the server and a store in memory. An
// agent run is started through the API; it finds the nearest family, reads it and drafts a new module with evidence;
// the Checker checks and grades the draft at once; the run, each step and its cost are recorded. An agent can't approve,
// publish or undo; a person approves and publishes. A run stops at its spend cap. A PDF source sends only its pages.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import type Anthropic from '@anthropic-ai/sdk';
import { PDFDocument } from 'pdf-lib';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';

const inbox = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-inbox-'));
process.env.V2_SOURCES = inbox;
process.env.V2_SPEND = path.join(inbox, 'spend.jsonl');
const { Store, approveProposal, checkInProposal, proposal, publishProposal, seedFromCard, seedMasters, undo } = await import('@v2/store');
const { createServer } = await import('../../server/src/server.ts');
const { loadSource, scripted } = await import('../src/index.ts');

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const B2S = items.find((x) => x.code === 'B2S')!;
const TOKEN = 'test';
let store: Awaited<ReturnType<typeof Store.open>>, app: ReturnType<typeof createServer>, url = '';
let model = scripted([]);
const post = async (p: string, body: Record<string, unknown>) => { const r = await fetch(url + p, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: JSON.stringify({ by: 'a person (test)', ...body }) }); const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j)); return j; };
const get = async (p: string) => (await fetch(url + p, { headers: { authorization: `Bearer ${TOKEN}` } })).json();
const until = async <T>(f: () => Promise<T | null | undefined | false>) => { for (let i = 0; i < 200; i++) { const v = await f(); if (v) return v; await new Promise((r) => setTimeout(r, 50)); } throw new Error('waited too long'); };
const call = (name: string, input: Record<string, unknown>, id = name): Anthropic.Beta.BetaToolUseBlock => ({ type: 'tool_use', id: `tu_${id}`, name, input } as Anthropic.Beta.BetaToolUseBlock);
const lastResult = (p: { messages: Anthropic.Beta.BetaMessageParam[] }) => {
  const m = p.messages[p.messages.length - 1];
  const c = (m.content as Anthropic.Beta.BetaToolResultBlockParam[])[0];
  return JSON.parse(String(c.content));
};

before(async () => {
  store = await Store.open();
  await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' });
  await seedMasters(store, [
    ...fx.vocab.materials.map((m) => ({ kind: 'material' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })),
    ...fx.vocab.finishes.map((m) => ({ kind: 'finish' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: 'fixture' })),
    ...fx.vocab.shades.map((m) => ({ kind: 'shade' as const, code: m.code, data: { name: m.name, finish_code: m.finish_code }, state: 'live' as const, source: 'fixture' })),
  ], { by: 'test' });
  app = createServer({ store, token: TOKEN, model: () => model });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); fs.rmSync(inbox, { recursive: true, force: true }); });

test('the Engineer, scripted: a run through the API finds the family, drafts with evidence, and the Checker grades it at once', async () => {
  model = scripted([
    () => ({ stop_reason: 'tool_use', content: [{ type: 'text', text: 'Looking for the nearest base unit.' } as Anthropic.Beta.BetaTextBlock, call('find_items', { query: 'base 2 shutter', generator: 'nucleus.module@1' })] }),
    (p) => { const r = lastResult(p); assert.ok(r.items.some((x: { code: string }) => x.code === 'B2S')); return { stop_reason: 'tool_use', content: [call('get_item', { sku_id: B2S.sku_id })] }; },
    (p) => {
      const r = lastResult(p);
      assert.equal(r.code, 'B2S');
      assert.ok(r.module?.fronts?.length, 'a module comes with its fronts');
      return { stop_reason: 'tool_use', content: [call('draft_item', {
        from_sku: B2S.sku_id, code: 'B2SW', name: 'Base Cabinet 2 Shutter, wide', reason: 'a wider two-shutter base unit, from the test drawing',
        params: { width_mm: { min_value: 800, max_value: 1100, step: 50, default_value: 1000 } },
        evidence: [{ field: 'params.width_mm', value: '800 to 1100, 1000 by default', source: 'test drawing', locator: 'page 1', quote: 'W 800-1100' }],
      })] };
    },
    (p) => { const r = lastResult(p); assert.ok(r.proposal, JSON.stringify(r)); assert.ok(r.check.ok, r.check.stops?.join('; ')); return { stop_reason: 'tool_use', content: [call('finish', { proposal: r.proposal, summary: 'B2SW drafted from B2S: wider range', look_at: ['the default width'] })] }; },
  ]);
  const { run } = await post('/api/agents/run', { agent: 'engineer', source: { text: 'A two-shutter base unit, W 800-1100 mm, H 720, D 560.', title: 'test drawing' }, ask: 'Draft the wide two-shutter base unit.' });
  assert.ok(run > 0);
  const done = await until(async () => { const r = await get(`/api/agents/runs/${run}`); return r.run.state !== 'running' && r; });
  assert.equal(done.run.state, 'done', done.run.error);
  assert.equal(done.run.by, 'agent:engineer');
  assert.equal(done.run.turns, 4);
  assert.ok(done.run.cost_usd > 0, 'its cost, from its tokens');
  assert.deepEqual(done.steps.filter((s: { kind: string }) => s.kind === 'tool').map((s: { name: string }) => s.name), ['find_items', 'get_item', 'draft_item', 'finish']);
  const p = done.proposals[0];
  assert.equal(p.made_by, 'agent:engineer');
  assert.equal(p.from_code, 'B2S');
  assert.equal(p.state, 'checked', 'the Checker checked it the moment it was drafted');
  assert.ok(['low', 'medium'].includes(p.risk), p.risk);
  assert.equal(p.evidence[0].field, 'params.width_mm');
  // the model was given the source and the ask, the tools, and its effort; no tool to approve or publish
  const first = model.seen[0];
  assert.deepEqual((first as { output_config?: { effort: string } }).output_config, { effort: 'high' });
  assert.ok(!first.tools!.some((t) => /approve|publish|undo/.test((t as { name: string }).name)));

  // an agent can't approve, publish or undo; a person can
  await assert.rejects(approveProposal(store, p.id, { by: 'agent:engineer' }), /may not approve/);
  await assert.rejects(approveProposal(store, p.id, { by: 'agent:librarian' }), /may not approve/);
  await assert.rejects(undo(store, (await store.changes({ limit: 1 }))[0].id, { by: 'agent:engineer' }), /may not undo/);
  // a new module is checked in by the core design team first (PD, 7 Nov 2026)
  await checkInProposal(store, p.id, { by: 'core design (test)' });
  await approveProposal(store, p.id, { by: 'a person (test)' });
  await assert.rejects(publishProposal(store, p.id, { by: 'agent:engineer' }), /may not publish/);
  await publishProposal(store, p.id, { by: 'a person (test)' });
  assert.equal((await proposal(store, p.id)).state, 'published');
});

test('a draft the source does not change is refused: a twin is not a new item', async () => {
  model = scripted([
    () => ({ stop_reason: 'tool_use', content: [call('draft_item', { from_sku: B2S.sku_id, code: 'B2ST', name: B2S.name, reason: 'x', evidence: [{ field: 'code', source: 'x' }] })] }),
    (p) => { const m = p.messages[p.messages.length - 1]; const c = (m.content as Anthropic.Beta.BetaToolResultBlockParam[])[0]; assert.equal(c.is_error, true); assert.match(String(c.content), /twin/); return { stop_reason: 'tool_use', content: [call('finish', { summary: 'nothing new in the source' })] }; },
  ]);
  const { run } = await post('/api/agents/run', { agent: 'engineer', source: { text: 'B2S again' }, ask: 'Draft it.' });
  const done = await until(async () => { const r = await get(`/api/agents/runs/${run}`); return r.run.state !== 'running' && r; });
  assert.equal(done.run.state, 'done');
  assert.equal(done.proposals.length, 0);
});

test('a run stops at its spend cap, before the call that would pass it', async () => {
  await store.put('agent_caps', { run_usd: 0.01 });
  model = scripted([() => ({ stop_reason: 'tool_use', usage: { input_tokens: 2000, output_tokens: 1000 } as Anthropic.Beta.BetaUsage, content: [call('find_items', { query: 'base' })] }), () => ({ content: [] })]);
  const { run } = await post('/api/agents/run', { agent: 'librarian', source: { text: 'x' }, ask: 'x' });
  const done = await until(async () => { const r = await get(`/api/agents/runs/${run}`); return r.run.state !== 'running' && r; });
  assert.equal(done.run.state, 'stopped');
  assert.match(done.run.error, /spend cap/);
  assert.equal(model.seen.length, 0, 'not even the first call: $0.05 a call would pass a $0.01 cap');
  await store.put('agent_caps', {});
  const s = await get('/api/agents');
  assert.ok(s.this_store.total > 0, 'a script\'s runs count in its store');
  assert.equal(s.spend.calls, 0, 'and never in the ledger of what V2\'s key has really spent');
  assert.equal(s.spend.caps.total_usd, 20, 'PD\'s $20 in all');
});

test('a PDF source sends only the pages asked for; a file outside the source folders is refused', async () => {
  const doc = await PDFDocument.create();
  for (let i = 0; i < 5; i++) doc.addPage([200, 200]);
  const f = path.join(inbox, 'drawing.pdf');
  fs.writeFileSync(f, await doc.save());
  const { blocks, read } = await loadSource({ path: f, pages: '2-3' });
  assert.deepEqual(read.pages, [2, 3]);
  const sent = await PDFDocument.load(Buffer.from((blocks[0] as { source: { data: string } }).source.data, 'base64'));
  assert.equal(sent.getPageCount(), 2);
  await assert.rejects(loadSource({ path: path.join(os.tmpdir(), 'elsewhere.pdf') }), /not under a source folder|ENOENT/);
});

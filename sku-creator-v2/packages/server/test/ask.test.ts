// Ask V2 (8 Nov 2026), offline: the server over a store in memory with v1's fixture items, the model scripted (never the
// real Claude in a test). Anyone signed in asks; the agent reads as the person asking, so a viewer's tools return no
// cost, margin or markup, and what a viewer's role refuses (profit, activity) the tool refuses too; a creator's tools
// return margins. Ask writes nothing but its run, and the items its answer names come back as links.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import type Anthropic from '@anthropic-ai/sdk';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';
import { scripted, type ModelPort } from '@v2/agents';
import { Store, seedFromCard } from '@v2/store';
import { createServer } from '../src/server.ts';

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const TOKEN = 'test-token';
const SCREENS = `v2s=${crypto.createHash('sha256').update(`${TOKEN}:screens`).digest('hex')}`;

let store: Store, app: ReturnType<typeof createServer>, url = '';
let model: ModelPort | null = null;
type Res = { status: number; body: Record<string, any> & { error?: string } };
const call = async (p: string, cookie: string, body?: unknown): Promise<Res> => {
  const r = await fetch(url + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', cookie: [SCREENS, cookie].filter(Boolean).join('; ') }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json() as Res['body'] };
};
const signIn = async (id: string) => {
  const r = await fetch(url + '/api/session', { method: 'POST', headers: { 'content-type': 'application/json', cookie: SCREENS }, body: JSON.stringify({ id }) });
  assert.equal(r.status, 200);
  return r.headers.get('set-cookie')!.split(';')[0];
};
const use = (name: string, input: Record<string, unknown>): Anthropic.Beta.BetaToolUseBlock => ({ type: 'tool_use', id: `tu_${name}`, name, input } as Anthropic.Beta.BetaToolUseBlock);
const results = (p: { messages: Anthropic.Beta.BetaMessageParam[] }) => (p.messages.at(-1)!.content as Anthropic.Beta.BetaToolResultBlockParam[]);
const json = (r: Anthropic.Beta.BetaToolResultBlockParam) => JSON.parse(String(r.content));
const COSTLY = /"(cost|margin_pct|rate|markup|buy|cost_price)"\s*:/;

let pd = '', asha = '', vee = '';
before(async () => {
  store = await Store.open();
  assert.ok((await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' })).published);
  app = createServer({ store, token: TOKEN, model: () => model });
  url = `http://127.0.0.1:${await app.listen()}`;
  pd = await signIn('pd');
  for (const [name, role] of [['Asha (test)', 'creator'], ['Vee (test)', 'viewer']]) assert.equal((await call('/api/admin/people', pd, { name, role })).status, 200);
  [asha, vee] = [await signIn('asha-test'), await signIn('vee-test')];
});
after(async () => { await app.close(); await store.close(); });

test('without V2\'s key, Ask says so', async () => {
  model = null;
  const r = await call('/api/ask', vee, { message: 'what base units are there?' });
  assert.equal(r.status, 503);
  assert.match(r.body.error!, /V2's key is not here yet/);
});

test('a viewer asks: the tools read as the viewer, so no cost, margin or markup reaches the model; costs and activity are refused', async () => {
  const before = (await store.changes({ limit: 1000 })).length;
  const seen: string[] = [];
  model = scripted([
    (p) => {
      assert.match(JSON.stringify(p.messages[0].content), /Vee \(test\) is on the Items screen.*Vee \(test\) asks: how much is a B2S at 900 wide/s);
      return { stop_reason: 'tool_use', content: [use('catalogue_facts', {}), use('find_items', { words: 'B2S' })] };
    },
    (p) => {
      const [facts, found] = results(p).map(json);
      seen.push(JSON.stringify(results(p)));
      assert.equal(facts.latest, 'pv-market');
      assert.ok(facts.live_items >= 1);
      assert.equal(found.items[0].code, 'B2S');
      assert.ok(found.items[0].price > 0, 'the price is the catalogue\'s, for everyone');
      assert.equal(found.items[0].margin_pct, undefined, 'no margin for a viewer');
      return { stop_reason: 'tool_use', content: [use('get_item', { code: 'B2S' }), use('price_at', { code: 'b2s', width_mm: 900 })] };
    },
    (p) => {
      const [item, at] = results(p).map(json);
      seen.push(JSON.stringify(results(p)));
      assert.equal(item.code, 'B2S');
      assert.ok(item.slots.length > 0);
      assert.equal(item.price_on_latest.margin_pct, undefined);
      assert.ok(at.price === null || at.price.margin_pct === undefined);
      return { stop_reason: 'tool_use', content: [use('project_profit', {}), use('recent_changes', {})] };
    },
    (p) => {
      const [profit, changes] = results(p);
      assert.equal(profit.is_error, true);
      assert.match(String(profit.content), /may not see/i);
      assert.equal(changes.is_error, true);
      return { stop_reason: 'tool_use', content: [use('answer', { reply: 'A B2S at 900 mm is in the list.', items: ['B2S', 'NOPE'] })] };
    },
  ]);
  const r = await call('/api/ask', vee, { message: 'how much is a B2S at 900 wide?', screen: 'Items' });
  assert.equal(r.status, 200, r.body.error);
  assert.equal(r.body.state, 'done');
  assert.equal(r.body.reply, 'A B2S at 900 mm is in the list.');
  assert.deepEqual(r.body.items.map((x: { code: string }) => x.code), ['B2S'], 'only codes that are live become links');
  for (const s of seen) assert.doesNotMatch(s, COSTLY, 'nothing the viewer\'s tools read carries a cost');
  assert.equal((await store.changes({ limit: 1000 })).filter((c) => !c.action.startsWith('agent.')).length, before, 'Ask wrote nothing but its run');
  const run = (await store.db.query<{ agent: string; by: string }>(`select agent, by from agent_run where id = $1`, [r.body.run])).rows[0];
  assert.equal(run.agent, 'ask');
});

test('a creator asks the same: the tools return margins, since the creator sees costs', async () => {
  model = scripted([
    () => ({ stop_reason: 'tool_use', content: [use('find_items', { words: 'B2S' })] }),
    (p) => {
      const found = json(results(p)[0]);
      assert.equal(typeof found.items[0].margin_pct, 'number', 'a creator sees the margin');
      return { stop_reason: 'tool_use', content: [use('answer', { reply: 'B2S holds its margin.', items: ['B2S'] })] };
    },
  ]);
  const r = await call('/api/ask', asha, { message: 'what margin does B2S make?' });
  assert.equal(r.status, 200, r.body.error);
  assert.equal(r.body.reply, 'B2S holds its margin.');
});

test('a creator says a change over many items: Ask previews it as a change set and writes nothing; the creator makes it with one press; a viewer is never offered it', async () => {
  const sets = async () => (await store.db.query<{ n: number }>(`select count(*)::int as n from change_set`)).rows[0].n;
  const had = await sets();
  model = scripted([
    (p) => {
      assert.ok(p.tools!.some((t) => 'name' in t && t.name === 'propose_change'), 'a creator may be proposed a change set');
      return { stop_reason: 'tool_use', content: [use('propose_change', { kind: 'bulk', title: 'No glass on B2S shutters', codes: ['B2S'], edit: { slots: { shutter: { remove: ['glass'] } } }, summary: 'B2S would stop offering glass on its shutters.' })] };
    },
  ]);
  const r = await call('/api/ask', asha, { message: 'stop offering glass on B2S shutters' });
  assert.equal(r.status, 200, r.body.error);
  assert.equal(r.body.reply, 'B2S would stop offering glass on its shutters.');
  assert.equal(r.body.proposal.kind, 'bulk');
  assert.equal(r.body.proposal.preview.items, 1);
  assert.equal(await sets(), had, 'the conversation made no set');
  // the creator makes it, under their own name; it waits to be checked and approved like any other
  const made = await call('/api/sets', asha, { kind: r.body.proposal.kind, spec: r.body.proposal.spec, reason: r.body.proposal.title });
  assert.equal(made.status, 201, made.body.error);
  assert.equal(await sets(), had + 1);
  assert.equal((await store.db.query<{ made_by: string; state: string }>(`select made_by, state from change_set order by id desc limit 1`)).rows[0].made_by, 'Asha (test)');
  // a viewer's Ask has no such tool, and can't preview through it either
  model = scripted([
    (p) => {
      assert.ok(!p.tools!.some((t) => 'name' in t && t.name === 'propose_change'), 'a viewer is never offered a change');
      return { stop_reason: 'tool_use', content: [use('answer', { reply: 'Your role reads the catalogue; a change is made on Items by someone who drafts.' })] };
    },
  ]);
  assert.equal((await call('/api/ask', vee, { message: 'stop offering glass on B2S' })).status, 200);
});

test('find_items keeps to a size an item can be made at, and Ask can\'t write even if it tries', async () => {
  model = scripted([
    () => ({ stop_reason: 'tool_use', content: [use('find_items', { width_mm: 99999 }), use('find_items', { category: 'kitchen' })] }),
    (p) => {
      const [none, kitchen] = results(p).map(json);
      assert.equal(none.found, 0, 'nothing is made 100 m wide');
      assert.ok(kitchen.found >= 1);
      assert.ok(kitchen.items.every((x: { category: string }) => x.category.startsWith('kitchen')));
      return { stop_reason: 'tool_use', content: [use('draft_item', { code: 'X' })] };
    },
    (p) => {
      assert.equal(results(p)[0].is_error, true, 'Ask has no tool that writes');
      return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'I can only read.' } as Anthropic.Beta.BetaTextBlock] };
    },
  ]);
  const r = await call('/api/ask', vee, { message: 'make me an item' });
  assert.equal(r.status, 200, r.body.error);
  assert.equal(r.body.reply, 'I can only read.');
  model = null;
});

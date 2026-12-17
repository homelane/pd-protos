// The module agent beside the Configurator (PD, 9 Nov 2026: "an agent available here on this page for a particular
// module to check its construction principle alignment ... something that talks to people and gets changes done"),
// offline (Claude scripted): it reads the module at the setting on screen, the rulebook's findings on it and the canvas's
// pictures; a change it proposes is a card, its steps previewed, and nothing is written until the person makes it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import type Anthropic from '@anthropic-ai/sdk';
import { MARKET_RATES, type VersionFull } from '@v2/geometry';
import type { ItemRef, Vocab } from '@v2/engine';
import { scripted, type ModelPort } from '@v2/agents';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-ma-'));
process.env.V2_INBOX = tmp;
process.env.V2_SPEND = path.join(tmp, 'spend.jsonl');
const { Store, seedFromCard, changeSets, proposals } = await import('@v2/store');
const { createServer } = await import('../src/server.ts');

const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef>; vocab: Vocab };
const items = Object.values(fx.items).map((it) => ({ ...it, sku_id: (it.version as VersionFull).sku_id, version_id: (it.version as VersionFull).id, live: true }));
const b2s = items.find((x) => x.code === 'B2S')!;
let store: Awaited<ReturnType<typeof Store.open>>, app: ReturnType<typeof createServer>, url = '', model: ModelPort | null = null;
const call = async (p: string, body?: unknown) => {
  const r = await fetch(url + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer t' }, body: body === undefined ? undefined : JSON.stringify({ by: 'Core design (test)', ...(body as object) }) });
  return { status: r.status, body: await r.json() as Record<string, any> & { error?: string } };
};
const use = (name: string, input: Record<string, unknown>): Anthropic.Beta.BetaToolUseBlock => ({ type: 'tool_use', id: `tu_${name}_${Math.random().toString(36).slice(2, 8)}`, name, input } as Anthropic.Beta.BetaToolUseBlock);
const last = (p: { messages: Anthropic.Beta.BetaMessageParam[] }) => JSON.stringify(p.messages.at(-1));
// a one-pixel picture, as the canvas would send its views
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

before(async () => {
  store = await Store.open();
  assert.ok((await seedFromCard(store, { card: MARKET_RATES, vocab: fx.vocab, items, id: 'pv-market', reason: 'x', source: 'fixture' }, { by: 'test' })).published);
  app = createServer({ store, token: 't', model: () => model });
  url = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); await store.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

test("the rulebook's findings on a live module, as it is built", async () => {
  const r = await call(`/api/items/${b2s.sku_id}/rules`);
  assert.equal(r.status, 200, r.body.error);
  assert.equal(r.body.code, 'B2S');
  assert.ok(Array.isArray(r.body.issues));
  for (const x of r.body.issues) assert.ok(['error', 'warning'].includes(x.level) && x.code && x.message, JSON.stringify(x));
});

test('it reads the module at the setting on screen, sees the pictures, proposes a change as a card, and writes nothing', async () => {
  model = null;
  assert.equal((await call(`/api/items/${b2s.sku_id}/agent`, { message: 'check it' })).status, 503, 'no key: it says so');
  const sets = (await changeSets(store)).length, props = (await proposals(store, {})).length;
  const m = scripted([
    (p) => {
      // the person's words, the setting, and the canvas's picture
      assert.match(last(p), /B2S in the Configurator \(sizes \{\\"width_mm\\":700\}\)/);
      assert.match(last(p), /"type":"image"/);
      return { stop_reason: 'tool_use', content: [use('this_module', {}), use('its_rules', {})] };
    },
    (p) => {
      // the configuration at 700 wide, and the rulebook's findings
      assert.match(last(p), /\\"value\\":700/);
      assert.match(last(p), /issues/);
      return { stop_reason: 'tool_use', content: [use('propose_change', { title: 'Width in 100 mm steps', why: 'Its widths need not be on 50 mm steps.', kind: 'steps', steps: { axis: 'width_mm', step: 100, scope: 'item' } })] };
    },
    (p) => {
      assert.match(last(p), /shown to the person as a card/);
      // an edit in a form the person's edit doesn't take is refused, so the agent puts it right
      return { stop_reason: 'tool_use', content: [use('propose_change', { title: 'Default height 730 mm', why: 'The worktop comes to 850 mm.', kind: 'edit', edit: { params: { height_mm: { default: 730 } } } })] };
    },
    (p) => {
      assert.match(last(p), /height_mm takes min_value, max_value, step or default_value \(mm\), not default/);
      return { stop_reason: 'tool_use', content: [use('propose_change', { title: 'Default height 730 mm', why: 'The worktop comes to 850 mm.', kind: 'edit', edit: { params: { height_mm: { default_value: 730 } } } })] };
    },
    (p) => {
      assert.match(last(p), /shown to the person as a card/);
      return { stop_reason: 'tool_use', content: [use('answer', { reply: 'B2S is sound at 700 mm.', findings: [{ severity: 'note', about: 'sizes', what: 'Its widths could be on 100 mm steps.' }], questions: ['Is 50 mm needed?'] })] };
    },
  ]);
  model = m;
  const r = await call(`/api/items/${b2s.sku_id}/agent`, { message: 'Check its construction', setting: { params: JSON.stringify({ width_mm: 700 }), nonsense: 'x' }, pictures: [{ view: '3d', mode: 'assembled', png: PNG }] });
  assert.equal(r.status, 200, r.body.error);
  assert.equal(r.body.reply, 'B2S is sound at 700 mm.');
  assert.equal(r.body.findings.length, 1);
  assert.deepEqual(r.body.questions, ['Is 50 mm needed?']);
  assert.equal(r.body.cards.length, 2);
  assert.deepEqual(r.body.cards[1].edit, { params: { height_mm: { default_value: 730 } } });
  assert.ok(r.body.cards[1].preview.changes.length > 0, 'tried on a copy: what it changes');
  assert.equal(r.body.cards[0].kind, 'steps');
  assert.equal(r.body.cards[0].steps.step, 100);
  assert.ok(r.body.cards[0].steps.moves >= 1, 'previewed: how many items it moves');
  assert.equal(m.seen.length, 5);
  // nothing written: the person makes the card
  assert.equal((await changeSets(store)).length, sets);
  assert.equal((await proposals(store, {})).length, props);
  // the person's press is the steps form's own route, as them
  const made = await call(`/api/items/${b2s.sku_id}/steps`, { axis: 'width_mm', step: 100, scope: 'item', reason: r.body.cards[0].why });
  assert.equal(made.status, 201, made.body.error);
  assert.equal((await changeSets(store)).length, sets + 1);
});

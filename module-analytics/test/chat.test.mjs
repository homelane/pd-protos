// the chat (src/chat.mjs): Haiku only, its tools over this app's own search, its cap, never past it; offline, scripted
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ask, chatSpent, MODEL, TOOLS } from '../src/chat.mjs';

const ledger = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ma-chat-')), 'spend.jsonl');
const usage = { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
const ctx = { find: () => ({ total: 1, rows: [{ id: 7, name: 'Gola-B2DR' }] }), get: (id) => (id === 7 ? { id: 7, name: 'Gola-B2DR' } : null) };
const scripted = (answers) => { const seen = []; return { seen, async create(p) { seen.push(p); return { usage, ...answers[seen.length - 1](p) }; } }; };

test('Haiku only, with the two lookup tools and no price in them', () => {
  assert.equal(MODEL, 'claude-haiku-5-5');
  assert.deepEqual(TOOLS.map((t) => t.name), ['find_modules', 'get_module']);
  assert.doesNotMatch(JSON.stringify(TOOLS), /price|cost|markup/i);
});

test('a question looks modules up, answers, and every call goes in the ledger as the chat\'s', async () => {
  const f = ledger();
  const api = scripted([
    () => ({ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: 'find_modules', input: { query: '2 drawer gola' } }] }),
    () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: '**Gola-B2DR** fits.\nMODULES: 7, 999' }] }),
  ]);
  const r = await ask({ question: '2 drawer gola', ctx, api, spendFile: f });
  assert.equal(api.seen[0].model, 'claude-haiku-5-5');
  assert.equal(r.answer, 'Gola-B2DR fits.');
  assert.deepEqual(r.ids, [7]); // 999 was never returned by a tool: dropped
  assert.equal(r.calls, 2);
  assert.ok(Math.abs(chatSpent(f) - r.cost) < 1e-6);
});

test('at its cap it refuses without calling Claude', async () => {
  const f = ledger();
  fs.writeFileSync(f, `${JSON.stringify({ chat: true, cost: 50 })}\n${JSON.stringify({ module: 1, cost: 99 })}\n`);
  assert.equal(chatSpent(f), 50); // the reading runs' spend is not the chat's
  const api = scripted([]);
  const r = await ask({ question: 'anything', ctx, api, spendFile: f, cap: 50 });
  assert.match(r.refused, /cap/);
  assert.equal(api.seen.length, 0);
});

// The Checker's review (PD, 8 Nov 2026), offline: a scripted model in place of Claude. It reads the canvas's pictures
// and the module's numbers through tools that read as the person who asked, ends with a recommendation, and writes
// nothing: its tools only read.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import type Anthropic from '@anthropic-ai/sdk';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-review-'));
process.env.V2_SPEND = path.join(tmp, 'spend.jsonl');
const { Store } = await import('@v2/store');
const { reviewTurn, scripted } = await import('../src/index.ts');
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const draft = { id: 7, code: 'GOLA-B2S-NEW', name: 'Gola base, two shutters', category: 'kitchen.base', sku_id: 'sku-new', version_id: 'ver-new', from_code: 'B2S', reason: 'asked in Create', risk: 'medium',
  findings: ['price 34% above B2S'], evidence: [{ field: 'param.width_mm', source: 'Nucleus', assumed: false }, { field: 'kit', source: 'assumed', assumed: true }], check: { ok: true, stops: [], price: 31240, settings: 12, finishes: 40, priced: 40 } };

test("the Checker's review reads the pictures and the numbers, and only recommends", async () => {
  const store = await Store.open();
  const asked: string[] = [];
  const api = {
    get: async (p: string, q?: Record<string, string>) => {
      asked.push(`${p}${q && Object.keys(q).length ? `?${new URLSearchParams(q)}` : ''}`);
      if (p === '/api/checkin') return { items: [draft] };
      if (p.endsWith('/drawings')) return { basis: 'nucleus', agree: { same: 9, of: 10, differ: ['Back panel'] }, drilling: { holes: 48, hinges: 4, panels: 7, summary: [], issues: [{ n: 1, level: 'warning', panel: 'Shutter 2', message: 'a hinge cup 2 mm from a shelf' }] }, cut_list: { totals: { panels: 12, area_sqm: 3.1, sheets: 2, edge_band_m: 14 } }, bom: { coded: 30, of: 32, lines: [] }, notes: [] };
      throw new Error(`not asked for in this test: ${p}`);
    },
    post: async () => { throw new Error('the review only reads'); },
  };
  const tool = (name: string, input: Record<string, unknown> = {}) => ({ type: 'tool_use', id: `tu_${name}`, name, input }) as Anthropic.Beta.BetaToolUseBlock;
  const model = scripted([
    () => ({ stop_reason: 'tool_use', content: [tool('the_draft'), tool('its_drawings')] }),
    () => ({ stop_reason: 'tool_use', content: [tool('report', { verdict: 'look closer', summary: 'Drawn as the bill cuts it but for its back panel; one hinge sits near a shelf.', findings: [{ severity: 'fix', about: 'drilling', what: 'Shutter 2: a hinge cup 2 mm from a shelf', seen_in: 'its drawings' }, { severity: 'note', about: 'evidence', what: 'its kit is assumed' }], questions: ['Is the back panel 8 or 9 mm?'] })] }),
  ]);
  const shots = ['3d', 'front', 'side', 'plan'].map((view) => ({ view, mode: 'assembled', png: PNG }));
  const run = await reviewTurn(store, { proposal: 7, code: 'GOLA-B2S-NEW', pictures: shots, by: 'Core designer (test)', model, api });
  assert.equal(run.state, 'done', run.error ?? '');
  assert.equal(run.agent, 'checker');
  assert.deepEqual((run.result as { verdict: string }).verdict, 'look closer');
  assert.equal((run.result as { findings: unknown[] }).findings.length, 2);
  // every picture went to the model, each named, and the draft's drawings were read as a draft
  const first = model.seen[0].messages[0].content as Anthropic.Beta.BetaContentBlockParam[];
  assert.equal(first.filter((b) => b.type === 'image').length, 4);
  assert.ok(first.some((b) => b.type === 'text' && /assembled, front view, square on/.test(b.text)));
  assert.ok(asked.includes('/api/items/sku-new/drawings?version=ver-new'), asked.join(', '));
  assert.deepEqual(run.input, { proposal: 7, code: 'GOLA-B2S-NEW', asked_by: 'Core designer (test)', pictures: ['assembled 3d', 'assembled front', 'assembled side', 'assembled plan'] });
  await store.close();
});

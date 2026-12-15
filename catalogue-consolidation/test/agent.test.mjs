// Ask Atom's tools (src/agent.mjs) answer from the platform's own record and never write: every tool runs on the real base
// without a call to Claude; a draft change says saved: false and leaves the scenarios as they were; nothing returns a cost.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SB = path.resolve(import.meta.dirname, '../.data/sim-base.json');
test("Ask Atom's tools: read-only, from the record, no costs", { skip: !fs.existsSync(SB) }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atom-agent-')); process.env.CC_STATE = dir;
  const { runTool, TOOLS, status } = await import(`../src/agent.mjs?t=${Date.now()}`);
  assert.equal(status().cap, 100, 'the budget starts at $100'); assert.equal(status().spent, 0);
  const out = {};
  for (const t of TOOLS) {
    const x = t.name === 'catalogue' ? { brand: 'DC' } : t.name === 'find_items' ? { query: 'frosty white' } : t.name === 'rooms' ? { brand: 'HL', room_type: 'kitchen' } : t.name === 'explain_item' ? { list: out.find_items.items[0].list, key: out.find_items.items[0].key } : t.name === 'try_change' ? { changes: [{ op: 'set', id: 'r2', field: 'pct', value: 60 }] } : {};
    out[t.name] = runTool(t.name, x);
    assert.ok(!out[t.name].error, `${t.name}: ${out[t.name].error}`);
    assert.doesNotMatch(JSON.stringify(out[t.name]), /"(cost|margin|markup|price)[A-Za-z_]*"\s*:/i, `${t.name} returns no cost, margin or price`);
  }
  assert.equal(out.try_change.saved, false);
  assert.ok(out.try_change.HL.after.items.A <= out.try_change.HL.before.items.A, "a lower goal for HomeLane's A needs no more items");
  assert.ok(!fs.existsSync(path.join(dir, 'scenarios')), 'a draft writes no scenario');
  assert.ok(out.rooms.constructions.length > 0 && out.rules_and_ethos.principles.length === 5);
  assert.match(runTool('try_change', { changes: [{ op: 'on', id: 'nope' }] }).error, /no rule/);
  fs.rmSync(dir, { recursive: true, force: true });
});

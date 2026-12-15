// Utilisation: the levels, and the join of Snowflake's counts to the modules (no prices anywhere).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { level, utilisation } from '../src/utilisation.mjs';

test('a level is the share of homes handed over', () => {
  assert.equal(level(100, 200, 7665), 'High');
  assert.equal(level(8, 20, 7665), 'Medium');
  assert.equal(level(7, 20, 7665), 'Low');
  assert.equal(level(0, 5, 7665), 'Quoted only');
  assert.equal(level(0, 0, 7665), 'Not quoted');
});
test('each brand is counted in its own quotes and stages; a module of neither brand takes the brand that quoted it', () => {
  const mods = [{ id: 1, name: 'B1S', group: 'HomeLane', status: 'live', kind: 'Base' }, { id: 2, name: 'B1S-DC', group: 'DesignCafe', status: 'live', kind: 'Base' }, { id: 3, name: 'X', group: 'Other', status: 'live', kind: 'Base' }, { id: 4, name: 'B2S-DC', group: 'DesignCafe', status: 'live', kind: 'Base' }];
  const hl = { stages: [{ homes: 10 }, { homes: 9 }, { homes: 8 }, { homes: 8 }, { homes: 7 }, { homes: 1000 }], modules: { 1: { homes: [50, 40, 30, 30, 20, 20], pieces: [60, 22], sizes: [] }, 3: { homes: [5, 0, 0, 0, 0, 0], pieces: [5, 0], sizes: [] }, 9: { homes: [1, 0, 0, 0, 0, 0], pieces: [1, 0], sizes: [] } } };
  const dc = { stages: [{ homes: 100 }, { homes: 90 }, { homes: 500 }], modules: { 2: { homes: [40, 30, 6], pieces: [50, 8], sizes: [] } } };
  const r = utilisation(mods, { brands: { HomeLane: hl, DesignCafe: dc } });
  const row = (id) => r.rows.find((x) => x.id === id);
  assert.equal(row(1).level, 'High');
  assert.equal(row(2).level, 'High'); // 6 of 500 at DesignCafe's production: over 1%
  assert.deepEqual(row(2).common, [40, 30, 6]);
  assert.deepEqual(row(1).common, [50, 30, 30]);
  assert.equal(row(3).quotedAs, 'HomeLane');
  assert.equal(row(3).level, 'Quoted only');
  assert.equal(row(4).level, 'Not quoted');
  assert.deepEqual(r.unknown.map((x) => x.id), [9]);
});
test('the warehouse queries read no price column out', () => {
  const sql = fs.readFileSync(path.join(import.meta.dirname, '../scripts/utilisation.sql'), 'utf8').split('\n').filter((l) => !l.startsWith('--')).join('\n');
  assert.doesNotMatch(sql, /price|value|discount|markup|amount/i);
});

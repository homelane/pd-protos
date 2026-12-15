// Module Analytics: the rules the numbers rest on, on a small made-up set, and that nothing priced or secret is read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { breakdown, pick, sameType, summary, twins } from '../src/analytics.mjs';
import { groupOf, lessDc } from '../src/snapshot.mjs';

const mod = (o) => ({ id: 1, name: 'B1S', remarks: '', more: '', group: 'HomeLane', brands: ['HomeLane'], line: 'Regular', status: 'live', type: 'Kitchen Base Modules', kind: 'Base', shutters: '1 Shutter', shutterSubtype: '', construction: null, size: { w: [300, 600], h: [700, 700], d: [560, 560], free: { w: true, h: false, d: false }, step: { w: 1, h: 0, d: 0 }, standard: 13, widths: [], widthCount: 13 }, features: [], uses: [], accessories: { min: 0, max: 0 }, category: null, subcategory: null, cities: [], pricedCities: 3, pricedBy: [], v2: { fate: 'in', rule: 'in', detail: '' }, twin: [], created: '2020-01-01', ...o });
const set = [
  mod({ id: 1, name: 'B1S', twin: [3] }),
  mod({ id: 2, name: 'W1S', type: 'Kitchen Wall Modules', kind: 'Wall', status: 'ended' }),
  mod({ id: 3, name: 'B1S-DC', group: 'DesignCafe', brands: ['DesignCafe'], type: 'Kitchen Base Modules-DC', pricedCities: 0, twin: [1], v2: { fate: 'later', rule: 'nx.brand', detail: '' } }),
  mod({ id: 4, name: 'X9-DC', group: 'DesignCafe', brands: ['DesignCafe'], type: 'Other Tall Modules-DC', kind: 'Tall', pricedCities: 0, twin: [] }),
];

test('a module is HomeLane if its brands name HomeLane, DesignCafe if they name DC, else other', () => {
  assert.equal(groupOf(['HOMELANE', 'LUXE']), 'HomeLane');
  assert.equal(groupOf(['DC']), 'DesignCafe');
  assert.equal(groupOf(['LUXE']), 'Other');
});
test('DesignCafe\'s DC mark comes off names and types, so the two brands compare like for like', () => {
  assert.equal(lessDc('B1S-DC'), lessDc('B1S'));
  assert.equal(sameType('Kitchen Base Modules-DC'), 'Kitchen Base Modules');
  assert.equal(sameType('Other Base Modules'), 'Other Base Modules');
});
test('the summary counts by brand and status, and twins by name', () => {
  const s = summary(set);
  assert.deepEqual(s.all, { HomeLane: 2, DesignCafe: 2, Other: 0 });
  assert.deepEqual(s.live, { HomeLane: 1, DesignCafe: 2, Other: 0 });
  assert.deepEqual(s.twins, { dcLive: 2, withHomeLaneTwin: 1, designCafeOnly: 1 });
  const t = twins(set);
  assert.deepEqual(t.matched.map((r) => r.name), ['B1S-DC']);
  assert.deepEqual(t.designCafeOnly.map((r) => r.name), ['X9-DC']);
});
test('a split counts each brand\'s modules and its share of its own', () => {
  const b = breakdown(pick(set, { status: 'live' }), 'type');
  const base = b.rows.find((r) => r.value === 'Kitchen Base Modules');
  assert.equal(base.HomeLane, 1); assert.equal(base.DesignCafe, 1);
  assert.equal(base.share.DesignCafe, 0.5);
  assert.equal(pick(set, { dim: 'kind', value: 'Tall' }).length, 1);
});
test('the snapshot reads no login table and no markup value', () => {
  const src = fs.readFileSync(path.join(import.meta.dirname, '../src/snapshot.mjs'), 'utf8');
  const sql = [...src.matchAll(/all\('([^']+)'/g)].map((m) => m[1]).join('\n');
  assert.doesNotMatch(sql, /\b(users|refresh_tokens|auth_login_attempts)\b/);
  assert.doesNotMatch(sql, /\bMarkup\b/);
});

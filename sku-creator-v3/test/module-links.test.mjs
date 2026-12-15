// the list of every HomeLane and DesignCafe module with its closest V3 module (data/module-links.json)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LOOPS } from '../src/loop.mjs';

const D = JSON.parse(fs.readFileSync(new URL('../data/module-links.json', import.meta.url)));
test('every module is listed once, both brands', () => {
  assert.equal(new Set(D.modules.map((m) => `${m.brand}|${m.id}`)).size, D.modules.length);
  assert.ok(D.modules.some((m) => m.brand === 'HL') && D.modules.some((m) => m.brand === 'DC'));
});
test('a module V3 builds links to a layout its loop makes; a deprecated one had 9 or fewer homes', () => {
  for (const m of D.modules) {
    if (m.v3 === 'deprecated') { assert.ok(m.homes <= 9, m.code); assert.match(m.why, /9 or fewer/); continue; }
    if (!m.v3.startsWith('built')) continue;
    assert.ok(m.module?.href, m.code);
    if (!m.module.href.startsWith('/#')) continue;
    const [loop, lk] = m.module.href.slice(2).split('/').map(decodeURIComponent), L = LOOPS[loop];
    const ls = typeof L.layouts === 'function' ? L.layouts() : L.layouts;
    assert.ok(ls.some((l) => (loop === 'K5' ? `${l.box}~${l.key}` : l.key) === lk), `${m.code}: ${m.module.href}`);
  }
});
test('the list carries counts only: no cost, price or margin', () => {
  assert.doesNotMatch(JSON.stringify(D), /"(cost|price|margin|rate|markup)"/i);
});

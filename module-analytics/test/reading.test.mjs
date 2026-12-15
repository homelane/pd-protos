// The construction platform's rules: like for like, families and the principles register, on made-up readings; and
// that what Claude is sent holds no price.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { families, likeForLike, principles, prompt } from '../src/reading.mjs';
import { refSize } from '../src/construct.mjs';

const r = (o = {}) => ({ summary: '', sides: 'full_height', bottom: 'between_the_sides', top: 'two_rails', back: 'set_into_the_carcass', base: 'legs', fronts_fit: 'full_overlay', handle: 'not_stated', role: 'carcass_with_fronts', board_mm: 18, back_mm: 9, gap_mm: 2, shelves: 0, partitions: 0, internal_drawers: 0, fronts: { count: 2, layout: '2 shutters side by side', kinds: ['hinged_shutter'] }, principles: [], anomalies: [], ...o });
const m = (id, name, group, o = {}) => ({ id, name, group, kind: 'Base', size: { w: [300, 900], h: [720, 720], d: [560, 560] }, ...o });
const rows = [
  { m: m(1, 'B2S', 'HomeLane'), r: r() },
  { m: m(2, 'X-2S-DC', 'DesignCafe', { size: { w: [400, 1200], h: [700, 750], d: [540, 580] } }), r: r({ fronts: { count: 2, layout: 'two doors', kinds: ['hinged_shutter'] } }) },
  { m: m(3, 'B3DR', 'HomeLane'), r: r({ fronts: { count: 3, layout: '3 drawers', kinds: ['drawer'] } }) },
  { m: m(4, 'B2S-W', 'HomeLane', { size: { w: [300, 900], h: [720, 720], d: [300, 330] } }), r: r() },
  { m: m(5, 'FIL', 'HomeLane'), r: r({ role: 'panel_or_filler', bottom: 'none' }) },
];

test('like for like: same carcass and fronts, overlapping sizes, whatever the name or the layout words', () => {
  const g = likeForLike(rows);
  assert.equal(g.length, 1);
  assert.deepEqual(g[0].modules.sort(), [1, 2]);
});
test('a family is one carcass; each front set under it is a front module; fillers are left out', () => {
  const f = families(rows);
  const base = f.find((x) => x.modules.includes(1));
  assert.deepEqual(base.modules.sort(), [1, 2, 3]);
  assert.equal(base.fronts.length, 3);
  assert.ok(!f.some((x) => x.modules.includes(5)));
  assert.ok(f.some((x) => x.modules.length === 1 && x.modules[0] === 4), 'a shallower carcass is its own family');
});
test('a conflict is one kind of carcass built more than one way; fillers do not count', () => {
  const p = principles(rows);
  const bottom = p.topics.find((t) => t.topic === 'bottom');
  assert.equal(bottom.conflicts, 0);
  const fronts = p.topics.find((t) => t.topic === 'fronts_fit');
  assert.equal(fronts.byKind[0].values[0].modules.length, 5);
});
test('the reference size is typical for the kind, inside the module\'s own ranges', () => {
  assert.deepEqual(refSize({ kind: 'Base', size: { w: [300, 900], h: [720, 720], d: [560, 560], widths: [] } }), { W: 600, H: 720, D: 560 });
  assert.deepEqual(refSize({ kind: 'Wall', size: { w: [800, 1200], h: [300, 400], d: [300, 330], widths: [800, 1000] } }), { W: 800, H: 400, D: 300 });
});
test('Claude is sent construction and sizes, never a price', () => {
  const c = { size: { W: 600, H: 720, D: 560 }, flags: {}, panels: [], fronts: [], skipped: [], legs: 4, construction: 'x', combo: 'y', skirt: null };
  const text = prompt({ name: 'B2S', remarks: '', kind: 'Base', type: 't', features: [], size: { w: [1, 2], h: [1, 2], d: [1, 2] }, pricedBy: ['P'], pricedCities: 9 }, c);
  assert.doesNotMatch(text, /price|markup|₹|cost/i);
  for (const f of ['reading.mjs', 'read.mjs', 'construct.mjs']) assert.doesNotMatch(fs.readFileSync(path.join(import.meta.dirname, '../src', f), 'utf8'), /\b(users|refresh_tokens|auth_login_attempts|variantmarkups)\b/);
});

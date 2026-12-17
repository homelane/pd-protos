// SKU Creator V3, loop W6: the back panel. Its range is held, a wall wider than one panel is a run of panels, and every
// configuration the loop builds passes its musts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sizeAllowed, runOf, PANEL } from '../src/rules/panel.mjs';
import { buildPanel } from '../src/panel.mjs';
import { checkPanel } from '../src/checks-panel.mjs';
import * as W6 from '../src/loops/w6.mjs';
import { passes } from '../src/checks.mjs';

test('the range: 200 to 2,100 each way, the shorter side at most 1,200', () => {
  assert.ok(sizeAllowed(200, 200) && sizeAllowed(1200, 2100) && sizeAllowed(2100, 1200) && sizeAllowed(777, 1333));
  for (const [w, h] of [[199, 900], [900, 2101], [1201, 1201], [2100, 2100], [0, 600]]) assert.ok(!sizeAllowed(w, h), `${w} x ${h}`);
  const r = checkPanel(buildPanel({ layout: 'plain', W: 1500, H: 1500 }));
  assert.ok(!r.find((x) => x.id === 'W6.size.range').ok, 'a panel past its range fails its must');
});

test('a wall wider than one panel is a run of panels, each in its range, never a bigger panel', () => {
  const tall = runOf(3600, 2100);
  assert.equal(tall.n, 3); assert.ok(tall.widths.every((w) => w <= PANEL.size.short && sizeAllowed(w, 2100)));
  assert.equal(tall.widths.reduce((a, w) => a + w, 0) + tall.gap * (tall.n - 1), 3600);
  const low = runOf(4000, 900);
  assert.equal(low.n, 2); assert.ok(low.widths.every((w) => w <= PANEL.size.max));
  assert.equal(runOf(150, 900), null, 'narrower than the least panel');
  assert.equal(runOf(1800, 2500), null, 'taller than the range');
});

test('every configuration W6 builds holds every must', () => {
  for (const c of W6.configs()) { const rs = W6.check(W6.build(c)); assert.ok(passes(rs), `${c.W} x ${c.H}: ${rs.filter((x) => !x.ok && x.severity === 'must').map((x) => x.why).join('; ')}`); }
});

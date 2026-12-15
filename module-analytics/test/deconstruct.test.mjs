// The QC gate every 200 modules (PD, 25 Nov 2026): what stops a run, and what doesn't.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gate, kindOf, NEW_KIND_LIMIT } from '../src/deconstruct.mjs';

const mod = (errors = [], crashed = false) => ({ name: 'X', qc: { errors, crashed } });

test('an error\'s kind leaves out the numbers and names that change from module to module', () => {
  assert.equal(kindOf('Drilling: Side Panel Left: runner (Ø5) and runner (Ø5) overlap at X 158, Y 523'), kindOf('Drilling: Side Panel Left: runner (Ø5) and runner (Ø5) overlap at X 299, Y 350'));
  assert.equal(kindOf('Fronts: "Drawer A" reaches out'), kindOf('Fronts: "Shutter B" reaches out'));
});
test('a batch passes when nothing broke, it rebuilds the same, reads back, and no new kind of error is widespread', () => {
  assert.equal(gate([mod(['Blind panel: 578 mm open'])], new Set(), true, true).pass, true);
});
test('the code breaking on a module, a rebuild that differs or a file that does not read back stops the run', () => {
  assert.equal(gate([mod([], true)], new Set(), true, true).pass, false);
  assert.equal(gate([mod()], new Set(), false, true).pass, false);
  assert.equal(gate([mod()], new Set(), true, false).pass, false);
});
test('a new kind of error on more than the limit stops the run; one already seen and accepted does not', () => {
  const many = Array.from({ length: NEW_KIND_LIMIT + 1 }, () => mod(['Blind panel: 578 mm open']));
  assert.equal(gate(many, new Set(), true, true).pass, false);
  assert.equal(gate(many, new Set([kindOf('Blind panel: 578 mm open')]), true, true).pass, true);
});

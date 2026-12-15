// The rule set's version (core rules/ruleset.ts): every rule dated by the change log, the set fingerprinted.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOGUE_RULES, FILLER_RULES, PRESET_RULES, RULE_LOG, RULEBOOK, ruleSetVersion, ruleSince, currentRuleSet, SPACECRAFT_REGISTER, SPACECRAFT_RULES } from '@sku/core';

test('the change log names only rules that exist or were retired, and dates each rule', () => {
  const ids = new Set([...RULEBOOK, ...CATALOGUE_RULES, ...PRESET_RULES, ...SPACECRAFT_REGISTER].map((r) => r.id));
  const retired = new Set(RULE_LOG.flatMap((l) => l.retired ?? []));
  assert.deepEqual(RULE_LOG.flatMap((l) => (l.rules === 'all' ? [] : l.rules)).filter((id) => !ids.has(id) && !retired.has(id)), []);
  assert.deepEqual([...retired].filter((id) => ids.has(id)), [], 'a retired rule is gone from the rule set');
  assert.ok(RULE_LOG.some((l) => l.rules === 'all'), 'a baseline line dates the rules no later line names');
  assert.equal(ruleSince('std.shelf-creep'), '2026-10-20');
  assert.equal(ruleSince('kb.board-18'), '2026-10-10');
});

test('the version is the latest change and a fingerprint; any change to a rule makes a new one', () => {
  const v = currentRuleSet();
  assert.match(v.version, /^\d{4}-\d{2}-\d{2}\.[0-9a-f]{8}$/);
  assert.equal(v.since, [...RULEBOOK, ...CATALOGUE_RULES, ...PRESET_RULES, ...SPACECRAFT_REGISTER].map((r) => ruleSince(r.id)).sort().pop());
  const rules = RULEBOOK.map((r) => ({ ...r }));
  const same = ruleSetVersion(rules);
  rules[0] = { ...rules[0], why: `${rules[0].why} (changed)` };
  assert.notEqual(ruleSetVersion(rules).fingerprint, same.fingerprint, 'a rule\'s words');
  rules[0] = { ...RULEBOOK[0], tier: RULEBOOK[0].tier === 'must' ? 'good' : 'must' };
  assert.notEqual(ruleSetVersion(rules).fingerprint, same.fingerprint, 'a rule\'s tier');
  rules[0] = { ...RULEBOOK[0], check: () => [] };
  assert.notEqual(ruleSetVersion(rules).fingerprint, same.fingerprint, 'a rule\'s code');
});

test("SpaceCraft's rules on the one register: plain data the catalogue can carry, each rule dated, part of the fingerprint", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(SPACECRAFT_RULES)), SPACECRAFT_RULES, 'no Infinity, pattern or function: JSON as it is sent');
  // each dated in the rule log: on the register since 20 Oct, a change or a newly sent number since (28 Oct: the doors, beds, wardrobe runs, the handleless kit and the budget fit)
  for (const r of SPACECRAFT_REGISTER) assert.ok(ruleSince(r.id) >= '2026-10-20', `${r.id} dated ${ruleSince(r.id)}`);
  assert.equal(SPACECRAFT_RULES.kitchen.fillerLeastMm, 50, 'the CID least, the same number as ps.tall-filler');
  assert.ok(SPACECRAFT_RULES.kitchen.fillerMaxMm <= FILLER_RULES.maxMm, 'SpaceCraft never lays a filler wider than the library makes');
  const before = ruleSetVersion(RULEBOOK).fingerprint;
  const keep = SPACECRAFT_RULES.space.compactHomeSqft;
  (SPACECRAFT_RULES.space as { compactHomeSqft: number }).compactHomeSqft = keep + 1;
  try { assert.notEqual(ruleSetVersion(RULEBOOK).fingerprint, before, 'a SpaceCraft number changed is a new rule set'); }
  finally { (SPACECRAFT_RULES.space as { compactHomeSqft: number }).compactHomeSqft = keep; }
});

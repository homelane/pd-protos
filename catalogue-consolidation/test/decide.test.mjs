// Catalogue Consolidation: the decision logic. The artifact's rule comes first; evidence only makes it more careful.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, levelOf } from '../src/build.mjs';
import { runArtifact } from '../src/import.mjs';

const dm = (homes, inFlight, total = 1000) => ({ homes, inFlight, share: homes / total, level: levelOf(homes, total), how: 'test' });
test('a level is the share of the brand\'s homes', () => {
  assert.equal(levelOf(0, 1000), 'None'); assert.equal(levelOf(10, 1000), 'High'); assert.equal(levelOf(1, 1000), 'Medium'); assert.equal(levelOf(1, 10000), 'Low');
});
test('discontinue stands when no home chose it', () => {
  assert.equal(decide(['Discontinue', 'No movement'], { demand: dm(0, 0), cat: {} }).verdict, 'Discontinue');
});
test('discontinue becomes Review when many homes chose it', () => {
  const d = decide(['Discontinue', 'No movement'], { demand: dm(50, 3), cat: {} });
  assert.equal(d.verdict, 'Review'); assert.ok(d.tests.some((t) => t.t === 'Demand overrides'));
});
test('discontinue becomes Close to new designs when little used but homes are in production', () => {
  assert.equal(decide(['Discontinue', 'No movement'], { demand: dm(0, 2, 100000), cat: {} }).verdict, 'Close to new designs');
});
test('evidence never cuts more: a kept item stays kept with no demand', () => {
  const d = decide(['Retain', 'Shared item'], { demand: dm(0, 0), cat: null, q: 0 });
  assert.equal(d.verdict, 'Keep'); assert.ok(d.tests.some((t) => t.t === 'Unused but kept')); assert.ok(d.tests.some((t) => t.t === 'In Nucleus' && t.ok === false));
});
test('the artifact\'s own engine runs on a small page', () => {
  const html = `<style>.x{}</style><div class="plate"><img alt="HL"></div><script>const RAW={"items":[{"g":"dec","sub":"S","st":"HL only","hn":"A","hq":0,"ha":"C"}],"mods":[],"modclass":[],"modnotes":[],"handleMeta":{}};
const D=RAW.items;const GR={dec:{name:"Decor"}};const RULES={bau:[],mod:[],rec:[]};const FAM=[];const GUARD={};const SCN3=[["bau","B"],["mod","M"],["rec","R"]];const NAV=[];const BR_G=["dec"];
function EV(){return {}};function actOf(i,k){return {H:[k==="rec"?"Discontinue":"Retain","t"],C:null}};function flagsOf(){return []};document.querySelector("#x");</script>`;
  const out = runArtifact(html);
  assert.equal(out.items.length, 1);
  assert.equal(out.items[0].act.rec.H[0], 'Discontinue');
  assert.equal(out.front.plate, '<img alt="HL">');
});

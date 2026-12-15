// The laminate rule (src/laminates.mjs, 2 Dec 2026) and the material library's swatches (scripts/library-swatches.mjs):
// each brand's decorative laminates lined up on its own use (projects and sq ft, half each), A to its A line, B to its
// B line (variables: 70% and 90% for HomeLane, 70% and 95% for DesignCafe to start), Signature shades kept at B, an old Nucleus code folded into the code the team keeps; vendors named as the
// team's workbook names them; and the swatch reader takes only signed links on HomeLane's image server and real images.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { LAM_RULE, vendorName, frontFamily, isDecorative, tierPrep, checkLines } from '../src/laminates.mjs';
import { fields, imageKind, swatchUrl, namesAgree } from '../scripts/library-swatches.mjs';

const F = path.resolve(import.meta.dirname, '../.data/abc.json');
const ready = fs.existsSync(F);

test('decorative laminates and fronts follow the laminate rule', { skip: !ready }, () => {
  const d = JSON.parse(fs.readFileSync(F, 'utf8'));
  for (const id of ['lam-decorative', 'fronts']) {
    const c = d.cats.find((x) => x.id === id); assert.ok(c.summary, `${id} carries its summary`);
    for (const b of ['HL', 'DC']) {
      const s = c.summary.brands[b], L = LAM_RULE.lines[b];
      const useA = (s.picksA + s.sqftA) / 2, useAB = (s.picksAB + s.sqftAB) / 2;
      assert.ok(useA >= L.A * 100 - 0.5 && useA < L.A * 100 + 12, `${id} ${b}: A reaches the ${L.A} line of use, projects and sq ft half each (${useA})`);
      assert.ok(useAB >= L.B * 100 - 1, `${id} ${b}: A and B reach the ${L.B} line (${useAB})`);
      assert.equal(s.A + s.B + s.C, s.used, `${id} ${b}: every item chosen is A, B or C`);
    }
  }
  const lam = d.cats.find((x) => x.id === 'lam-decorative');
  const sig = lam.rows.filter((r) => /^Signature/i.test(r.rg?.[1] ?? '') && r.h[1] > 0);
  assert.ok(sig.length > 0 && sig.every((r) => r.p[1] === 'A' || r.p[1] === 'B'), "every Signature shade DesignCafe's homes chose is at least B");
  const peanut = lam.rows.find((r) => r.n === 'Peanut' && r.of?.length); assert.ok(peanut, 'Peanut 21061 folds into the code the team keeps');
  assert.ok(lam.rows.filter((r) => r.p[0] || r.p[1]).every((r) => Array.isArray(r.v)), 'every selected laminate carries its vendor pair (a vendor or not stated)');
  const keys = lam.rows.map((r) => r.k); assert.equal(new Set(keys).size, keys.length, 'each laminate once');
});

test('vendors are named as the team names them', () => {
  assert.equal(vendorName('Leader by Stylam'), 'Stylam');
  assert.equal(vendorName('VIR / Rushil Decor'), 'VIR / Rushil');
  assert.equal(vendorName('VIR laminate'), 'VIR / Rushil');
  assert.equal(vendorName('Design tree'), 'Design Tree');
  assert.equal(vendorName('-'), null); assert.equal(vendorName(''), null); assert.equal(vendorName('Merino'), 'Merino');
  assert.equal(frontFamily({ sub: 'mem' }), 'Membrane'); assert.equal(frontFamily({ sub: 'PU' }), 'PU'); assert.equal(frontFamily({ sub: '' }), null);
  assert.ok(isDecorative({ list: 'laminates', sub: 'Decorative laminate · Woodgrains · 7946NTL' })); assert.ok(isDecorative({ list: 'laminates', sub: 'dec' }));
  assert.ok(!isDecorative({ list: 'laminates', sub: 'Carcass and liner laminate' })); assert.ok(!isDecorative({ list: 'laminates', sub: 'Prelam colour' }));
});

test('the material dump is read as data, and only real swatches on HomeLane\'s server are taken', () => {
  // its JSON fields carry unescaped quotes inside "[...]"
  const v = fields('a1,Ace,"Flooring >> Egger","[{\'color\': \'ffffff\', "x": 1}]",NULL');
  assert.deepEqual(v, ['a1', 'Ace', 'Flooring >> Egger', '[{\'color\': \'ffffff\', "x": 1}]', 'NULL']);
  const ok = 'https://d2sy33g84bb5i8.cloudfront.net/materials/954fdd2b-98a9-4ce4-89f1-1cac3cbb3337?Expires=2017639341&Signature=x';
  assert.ok(swatchUrl({ swatch_url: ok }));
  assert.ok(swatchUrl({ swatch_url: ok.replace('3337?', '3337.jpg?') }));
  assert.equal(swatchUrl({ swatch_url: ok.replace('d2sy33g84bb5i8.cloudfront.net', 'example.com') }), null, 'another host');
  assert.equal(swatchUrl({ swatch_url: ok.replace('https', 'http') }), null, 'not https');
  assert.equal(swatchUrl({ swatch_url: ok.split('?')[0] }), null, 'unsigned');
  assert.equal(swatchUrl({ swatch_url: 'NULL' }), null);
  assert.equal(imageKind(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0])), 'jpg');
  assert.equal(imageKind(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])), 'png');
  assert.equal(imageKind(Buffer.from('<html>not an image</html>')), null);
  assert.ok(namesAgree('Aqua Grey-OS', 'Aqua Grey-OS')); assert.ok(namesAgree('Autumn leaf', 'Autumn Leaf'));
  assert.ok(!namesAgree('Pearl Black', 'Choco Red'));
});

test('the lines are variables: higher lines keep more, and both projects and sq ft count', () => {
  const pr = { label: 't', folded: 0, items: [
    { k: 'a', fam: 'laminates', h: [50, 0], u: [100, 0], sig: false, v: ['X', null], rg: [null, null] },
    { k: 'b', fam: 'laminates', h: [10, 0], u: [500, 0], sig: false, v: ['Y', null], rg: [null, null] },
    { k: 'c', fam: 'laminates', h: [30, 5], u: [100, 50], sig: false, v: ['X', 'X'], rg: [null, null] },
    { k: 'd', fam: 'laminates', h: [10, 1], u: [10, 5], sig: true, v: ['Z', 'Z'], rg: [null, 'Signature Solids'] },
  ], homes: { HL: [[0, 2], [1], [3]], DC: [[2], [3]] } };
  const lo = tierPrep(pr, { HL: { A: 0.5, B: 0.75 }, DC: { A: 0.5, B: 0.6 } }), hi = tierPrep(pr, { HL: { A: 0.8, B: 0.95 }, DC: { A: 0.5, B: 0.6 } });
  const n = (r, t) => r.tiers.filter((x) => x.p[0] === t).length;
  assert.ok(n(hi, 'A') >= n(lo, 'A'), 'a higher A line keeps as many or more in A');
  // b: few projects but the most sq ft; a: many projects, little sq ft. Both count, so both rank above d.
  assert.equal(lo.tiers[1].p[0], 'A', 'an item heavy on sq ft is in A, though few projects chose it');
  assert.equal(lo.tiers[0].p[0], 'A', 'an item heavy on projects is in A, though it used little sq ft');
  assert.equal(lo.tiers[3].p[1], 'B', 'a Signature shade DesignCafe chose stays at least B');
  assert.match(lo.tiers[0].w[0], /50% line/, 'the reason names the line in force');
  assert.deepEqual(checkLines({ HL: { A: 0.75, B: 0.9 }, DC: { A: 0.7, B: 0.95 } }), { HL: { A: 0.75, B: 0.9 }, DC: { A: 0.7, B: 0.95 } });
  assert.throws(() => checkLines({ HL: { A: 0.8, B: 0.7 }, DC: { A: 0.7, B: 0.95 } }), /B line/);
  assert.throws(() => checkLines({ HL: { A: 0.1, B: 0.9 }, DC: { A: 0.7, B: 0.95 } }), /A line/);
  assert.equal(LAM_RULE.projects, 0.5, 'projects and sq ft count half each');
});

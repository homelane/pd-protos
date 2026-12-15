// The baseline's input joins and the page's two writes. The build check runs on the staged Nucleus dump when it is on
// this Mac; the writes run on a throwaway folder, never on .data.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { tagsOf, familiesOf, normDesc, sqftOf, boardKind, table, sample } from '../src/inputs.mjs';
import { applySettings, applyReview } from '../src/server.mjs';
import { gradeOf, bandOf, oursForBoard, oursForShade, oursForEdgeband, oursForHandle, oursForPart, oursForGlassLeg } from '../src/recommend.mjs';
import { subOf } from '../src/hardware.mjs';
import { glassKind } from '../src/glasslegs.mjs';
import { familyOf, normCode } from '../src/shades.mjs';
import { colourWords, lookOf, describeImage } from '../src/describe.mjs';
import { parseName, folderFamily } from '../scripts/pictures.mjs';
import { records } from '../src/export.mjs';

test('brand tags are all kept, each with its family; QP is DesignCafe', () => {
  const t = tagsOf('HOMELANE|LUXE|DEALER| dc|QP');
  assert.deepEqual(t, ['HOMELANE', 'LUXE', 'DEALER', 'DC', 'QP']);
  assert.deepEqual(familiesOf(t), ['HomeLane', 'Dealer', 'DesignCafe']);
  assert.deepEqual(tagsOf(''), []);
});

test("an SAP description matches the dump's spelling of it", () => {
  assert.equal(normDesc('Commercial Ply_Raw_23.5_8x4'), normDesc('COMMERCIAL PLY RAW 23.5 8X4'));
  assert.equal(normDesc('BWR Ply__Raw_18.0_8x4'), normDesc('BWR Ply_Raw_18_8x4'));
  assert.notEqual(normDesc('Ply_Raw_23.5'), normDesc('Ply_Raw_2.35'));
});

test('board size in sq ft, and board kinds from names', () => {
  assert.equal(sqftOf('8x4'), 32);
  assert.equal(sqftOf('8X6'), 48);
  assert.equal(sqftOf(''), 32);
  assert.equal(boardKind('16.0 MM SUPER SD HMR 2.44 X'), 'HDHMR');
  assert.equal(boardKind('Prelam AQS-MDF-Clr-BSL'), 'MDF');
  assert.equal(boardKind('SuperMAXX ply - 16mm BWP'), 'BWP');
  assert.equal(boardKind('12mm Commercial Ply'), 'Commercial');
});

test('a workbook table is read from its header to the first blank row', () => {
  const rows = [['Title'], [], ['Brand', 'Stock code', 'Description'], ['HomeLane', 'RM1', 'A'], ['Design Cafe', 'RM0', 'B'], [], ['Brand', 'Other']];
  const t = table(rows, (r) => r.includes('Brand') && r.includes('Stock code'));
  assert.equal(t.length, 2);
  assert.equal(t[1]['Stock code'], 'RM0');
});

test('the review sample is the same for the same day', () => {
  const l = Array.from({ length: 50 }, (_, i) => i);
  assert.deepEqual(sample(l, 10, '2026-11-28'), sample(l, 10, '2026-11-28'));
  assert.equal(new Set(sample(l, 10, 'x')).size, 10);
});

test('unit price choices: defaults, picks, by hand, back to default; bad input refused', () => {
  let s = applySettings({}, { cat: 'boards', default: 'purchase' });
  assert.equal(s.unitPrice.defaults.boards.source, 'purchase');
  s = applySettings(s, { cat: 'boards', keys: ['boards:1', 'boards:2'], source: 'manual', value: '42.5' });
  assert.equal(s.unitPrice.items['boards:2'].value, 42.5);
  s = applySettings(s, { cat: 'boards', keys: ['boards:1'], source: 'default' });
  assert.equal(s.unitPrice.items['boards:1'], undefined);
  assert.throws(() => applySettings(s, { cat: 'boards', keys: ['shades:1'], source: 'nucleus' }));
  assert.throws(() => applySettings(s, { cat: 'boards', keys: ['boards:1'], source: 'manual', value: -1 }));
  assert.throws(() => applySettings(s, { cat: 'boards', default: 'manual' }));
});

test('a review: accepted, or sent back only with a note', () => {
  let l = applyReview({ reviews: [] }, { loop: '1.1', pass: 'list', verdict: 'accepted' });
  assert.equal(l.reviews.length, 1);
  assert.throws(() => applyReview(l, { loop: '1.1', pass: 'list', verdict: 'sent back', note: ' ' }));
  l = applyReview(l, { loop: '1.1', pass: 'list', verdict: 'sent back', note: 'fix the DC codes' });
  assert.equal(l.reviews.at(-1).note, 'fix the DC codes');
  assert.throws(() => applyReview(l, { loop: 'x', pass: 'list', verdict: 'accepted' }));
});

test('the server writes only to its state folder, and only from this page', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-state-'));
  process.env.CC_STATE = dir;
  const { handle } = await import(`../src/server.mjs?state=${Date.now()}`);
  const call = (method, url, headers, payload) => new Promise((ok) => {
    const req = Readable.from(payload ? [Buffer.from(JSON.stringify(payload))] : []);
    Object.assign(req, { method, url, headers });
    const res = { writeHead(s) { this.status = s; }, end(b) { ok({ status: this.status, body: JSON.parse(String(b)) }); } };
    handle(req, res);
  });
  const bad = await call('POST', '/api/settings', { origin: 'https://example.com', 'content-type': 'application/json' }, { cat: 'boards', default: 'purchase' });
  assert.equal(bad.status, 403);
  const ok = await call('POST', '/api/settings', { origin: 'http://127.0.0.1:5288', 'content-type': 'application/json' }, { cat: 'boards', default: 'purchase' });
  assert.equal(ok.status, 200);
  assert.ok(fs.existsSync(path.join(dir, 'settings.json')));
  delete process.env.CC_STATE;
});

const STAGE = path.resolve(import.meta.dirname, '../../SKU Creator V2/.data/nucleus/preprod-2026-11-06/staging.sqlite');
const PRICING = path.resolve(import.meta.dirname, '../../Nucleus Pricing Alterego/.data/pricing.json');
test('boards: every board and type in the dump is listed, and prices agree with the dump', { skip: !(fs.existsSync(STAGE) && fs.existsSync(PRICING)) && 'the staged dump or Nucleus Pricing is not on this Mac' }, async () => {
  const { buildInputs } = await import('../src/inputs.mjs');
  const b = buildInputs().categories.boards;
  const c = Object.fromEntries(b.checks.map((x) => [x.id, x]));
  for (const k of ['count', 'types', 'orphans', 'brand', 'recheck', 'grade']) assert.equal(c[k].ok, true, `${k}: ${c[k].say}`);
  assert.equal(b.frame.team.of, 13);
  assert.ok(b.frame.ours.variants < b.frame.team.variants, 'our path keeps fewer variants than the team\'s');
  const sh = buildInputs().categories.shades, sc = Object.fromEntries(sh.checks.map((x) => [x.id, x]));
  for (const k of ['count', 'brand']) assert.equal(sc[k].ok, true, `shades ${k}: ${sc[k].say}`);
  const all3 = buildInputs().categories;
  for (const k of ['edgebands', 'handles', 'hardware', 'accessories', 'glass']) { const c = all3[k], cc = Object.fromEntries(c.checks.map((x) => [x.id, x])); assert.equal(cc.count.ok, true, `${k} count: ${cc.count.say}`); assert.ok(c.items.every((i) => i.ours && i.text), `${k}: every item has our draft and a description`); }
  assert.ok(sh.items.every((i) => i.ours && i.key));
  assert.equal(b.sample.length, 10);
  assert.ok(b.items.every((i) => i.key === `boards:${i.id}`));
});

test('our board rules: three carcass grades, one waterproof, two thin, copies merge, other brands not decided', () => {
  const HL = ['HomeLane'], DC = ['DesignCafe'];
  assert.equal(gradeOf(10009).grade, 'HDF / HDHMR');
  assert.equal(gradeOf(10094).sure, false);
  assert.equal(gradeOf(99999, 'Super BWP Ply 18').grade, 'BWP Pro Max');
  assert.equal(bandOf(5.5), '6 mm'); assert.equal(bandOf(8), 'Regular');
  assert.equal(oursForBoard({ grade: 'BWR ply', band: 'Regular', families: HL }).action, 'Keep');
  assert.deepEqual([oursForBoard({ grade: 'BWP Pro Max', band: 'Regular', families: DC }).action, oursForBoard({ grade: 'BWP Pro Max', band: 'Regular', families: DC }).target], ['Merge', 'BWP RT']);
  assert.equal(oursForBoard({ grade: 'Commercial / MR ply', band: 'Regular', families: HL }).action, 'Discontinue');
  assert.equal(oursForBoard({ grade: 'BWR ply', band: '6 mm', families: DC }).target, 'Thin BWP RT');
  assert.equal(oursForBoard({ grade: 'MDF', band: '6 mm', families: HL }).target, 'Thin MDF');
  assert.equal(oursForBoard({ grade: 'HDF / HDHMR', band: 'Regular', families: HL, dupOf: 'another' }).action, 'Merge');
  assert.equal(oursForBoard({ grade: 'EW prelam (Dealer)', band: 'Regular', families: ['Dealer'] }).action, 'Not decided here');
});

test('the end state: keep, discard or clear, per row; unit prices stay as they were', () => {
  let s = applySettings({}, { cat: 'boards', keys: ['boards:1'], source: 'manual', value: 10 });
  s = applySettings(s, { cat: 'boards', endState: { keys: ['team:MDF|Regular', 'ours:WPC|Regular'], value: 'discard' } });
  assert.equal(s.endState.boards['team:MDF|Regular'].value, 'discard');
  assert.equal(s.unitPrice.items['boards:1'].value, 10);
  s = applySettings(s, { cat: 'boards', endState: { keys: ['team:MDF|Regular'], value: 'clear' } });
  assert.equal(s.endState.boards['team:MDF|Regular'], undefined);
  assert.throws(() => applySettings(s, { cat: 'boards', endState: { keys: ['x'], value: 'maybe' } }));
  assert.throws(() => applySettings(s, { cat: 'boards', endState: { keys: ['<script>'], value: 'keep' } }));
});

test('shades: finish families, codes, and our draft rules', () => {
  assert.deepEqual(familyOf('Laminate 12-DC'), ['Laminate', 'dec']);
  assert.deepEqual(familyOf('Laminate Cabinet D'), ['Laminate', 'car']);
  assert.deepEqual(familyOf('PU OSL-25'), ['PU', 'pu']);
  assert.deepEqual(familyOf('Prelam AQS-MDF-Clr-BSL'), ['Prelam', 'pre']);
  assert.deepEqual(familyOf('Membrane-HDHMR'), ['Membrane', 'mem']);
  assert.equal(normCode('44753 SF'), normCode('44753SF'));
  const none = { use: {}, team: null, linked: true, group: 'dec', created: '2024-01-01' };
  assert.equal(oursForShade({ item: none }).action, 'Discontinue');
  assert.equal(oursForShade({ item: { ...none, created: '2026-09-01' } }).rule, 'S4');
  const both = { use: { HL: { homes: 50 }, DC: { homes: 5 } }, linked: true, group: 'dec', team: { HL: { physical: 'L|A', code: 'A' }, DC: { physical: 'L|B', code: 'B' } } };
  const o = oursForShade({ item: both });
  assert.equal(o.rule, 'S2'); assert.deepEqual(o.merge, { from: 'L|B', into: 'L|A' });
  assert.equal(oursForShade({ item: { use: {}, team: { HL: {} }, linked: false } }).action, 'Not in Nucleus');
});

test('descriptions: colour words, look, image descriptions, picture names', () => {
  assert.equal(colourWords('#f3f3f3'), 'a white');
  assert.equal(colourWords('#fff9ed'), 'an off-white, warm');
  assert.equal(colourWords('#111111'), 'a black'); assert.equal(colourWords('#333333'), 'a dark neutral grey');
  assert.match(colourWords('#6b4a2f'), /brown/);
  assert.equal(colourWords('#967f6d'), 'a mid brown');
  assert.match(colourWords('#e8dcc8'), /beige/);
  assert.equal(colourWords('nope'), null);
  assert.deepEqual(lookOf('Wood Grains Suede'), { pattern: 'woodgrain', surface: 'suede' });
  assert.deepEqual(lookOf('Solid Hi Gloss'), { pattern: 'solid colour', surface: 'high gloss' });
  assert.match(describeImage(null, null, {}), /No picture/);
  assert.match(describeImage({ hex: '#f3f3f3', source: 'x', closeness: 'y' }, null, { pattern: 'solid colour' }), /^Picture: a white \(#f3f3f3\), solid colour/);
  assert.deepEqual(parseName('Classic Grey_LS-SU-S-1717SD.jpg').codes.includes('1717SD'), true);
  assert.equal(parseName('PU_Light Blue_diff.jpg').name, 'Light Blue');
  assert.equal(folderFamily('PU Finish/a.jpg'), 'PU');
});

test('the AI export carries no prices', () => {
  const inputs = { made: '2026-11-28', categories: { shades: { groups: [{ key: 'dec', label: 'D', rows: 1, physical: 1, items: 1, teamItems: 0 }], items: [{ key: 'phys:Laminate|A', group: 'dec', sub: 's', name: 'A', families: ['HomeLane'], team: null, physical: ['Laminate|A'], text: 't', imageText: 'i', use: {}, ours: { action: 'Keep for now' } }],
    phys: { 'Laminate|A': { key: 'Laminate|A', name: 'A', family: 'Laminate', code: 'A', make: '', families: ['HomeLane'], finishTypes: ['Laminate'], use: {}, price: { min: 10, max: 12 }, text: 't', imageText: 'i' } }, rows: [{ live: true, physical: 'Laminate|A', id: 1, finishType: { name: 'Laminate' }, series: { name: 's' }, price: { v: 10 } }] } } };
  const out = JSON.stringify(records(inputs, {}));
  assert.ok(!/price|"min"|"max"/.test(out), out);
});

test('edge bands follow their shades; handles: one library, unused go', () => {
  assert.equal(oursForEdgeband({ item: { use: { HL: { homes: 5 } }, shadeOurs: ['Discontinue', 'Discontinue'] } }).rule, 'E2');
  assert.equal(oursForEdgeband({ item: { use: {}, shadeOurs: [], created: '2024-01-01' } }).action, 'Discontinue');
  assert.equal(oursForEdgeband({ item: { use: { DC: { homes: 3 } }, shadeOurs: ['Keep for now'] } }).action, 'Keep for now');
  assert.equal(oursForHandle({ item: { use: {}, created: '2023-05-01' } }).action, 'Discontinue');
  assert.equal(oursForHandle({ item: { use: { HL: { homes: 9 } }, team: { HL: {}, DC: {} } } }).rule, 'H2');
});

test('hardware and accessories: the team\'s sub-groups, parts inside modules kept, kits not decided here', () => {
  assert.deepEqual(subOf('Hinge - Soft-Close', 'x'), ['hardware', 'Hinges']);
  assert.deepEqual(subOf('Basket - SS', 'x'), ['accessories', 'Baskets']);
  assert.deepEqual(subOf('Drawer System - Innotech', 'x'), ['accessories', 'Drawer Systems']);
  assert.deepEqual(subOf('Hardware SFG', 'Kitchen-Base Cabinet'), ['hardware', 'Hardware kits per module']);
  assert.deepEqual(subOf('Fitting - Screw', 'x'), ['hardware', 'Fitting: Screw']);
  assert.equal(oursForPart({ item: { use: {}, inModules: ['constructions'] }, rules: 'hardware' }).action, 'Keep for now');
  assert.equal(oursForPart({ item: { use: {}, inModules: [], created: '2024-01-01' }, rules: 'hardware' }).action, 'Discontinue');
  assert.equal(oursForPart({ item: { use: {} }, nonChoice: true, rules: 'hardware' }).action, 'Not decided here');
  const pair = oursForPart({ item: { use: { HL: { homes: 10 }, DC: { homes: 2 } }, team: { HL: { physical: 'A', name: 'a' }, DC: { physical: 'B', name: 'b' } } }, rules: 'accessories' });
  assert.equal(pair.rule, 'A2'); assert.deepEqual(pair.merge, { from: 'B', into: 'A' });
});

test('glass kinds; one leg per height', () => {
  assert.equal(glassKind('Armadio Lacquered Glass'), 'Lacquered glass');
  assert.equal(glassKind('Profi Mirror'), 'Mirror');
  assert.equal(glassKind('Micro Fluted'), 'Fluted glass');
  const best = { name: 'A', use: { HL: { homes: 100 } } };
  assert.equal(oursForGlassLeg({ item: { group: 'Legs', name: 'B', use: { DC: { homes: 40 } } }, best }).action, 'Merge');
  assert.equal(oursForGlassLeg({ item: best, best }).action, 'Keep for now');
  assert.equal(oursForGlassLeg({ item: { group: 'Mirror', use: {}, created: '2024-01-01' } }).action, 'Discontinue');
});

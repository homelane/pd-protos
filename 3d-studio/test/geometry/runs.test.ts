// The run rule (PD, 12 Nov 2026: skirting, the counter top and fillers are items of their own, bought by the run and cut
// on site): a line is a run item only when it is one (a module named for its skirting height is a module); a room's
// skirting is added up and bought in whole lengths, flagged when it is in no price and no line carries it; the kitchen
// base run waits for a counter top; each run with no filler is flagged; the rule's numbers are the version's when it
// sets them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkRuns, fillerPlaceOf, RULE_PARAMS, runKindOf, runPlaceOf, SPACECRAFT_REGISTER, type RunUnit } from '../../geometry/index.ts';

test('a line is a run item only when it is one, by its code or its name (names from V2\'s own catalogue)', () => {
  const cases: [string, string | null, string | null, string | null][] = [
    ['Kitchen Base Filler (KBF)', 'KBF', null, 'filler'],
    ['Doowup-Crockery Tall Filler', 'DW-C-TF', null, 'filler'],
    ['Dresser Shutter Base Side Filler-Inset', 'DSBSF-INSET', null, 'filler'],
    ['Loft Frame & Shutter-1Shutter With Top Filler 100 To 300mm', 'LF-S-1S-100-TO-300', null, null],
    ['Wall Crack Filler - Asian', 'HLS-SER-18-6132', 'services', null],
    ['Hinged Wardrobe Frame and Shutter - 1 Shutter', 'HWF-S-1S-S', null, null],
    ['Countertop Shield Service_Granite_New Kitchen', 'HLS-SER-06-5908', 'services', null],
    ['Quartz / Granite Installation in Kitchen Wall Dado (Project Level Costing).(Exc. Supply of Tiles)', 'HLS-SER-01-2227', 'services', null],
    ['Counter Top', 'CT-UNIT', null, 'countertop'],
    ['Doowup Counter Top 18mm Thickness', 'DW-CTOP18MM', null, 'countertop'],
    ['Installation of Countertop with Backsplash and Single Nosing (Granite/ Quartz).(Exc. Supply of Granite/Quartz)', 'HLS-SER-06-2082', 'services', 'countertop'],
    ['Black Granite_16-18MM (Only Material exc. Installation)', 'HLS-SER-05-0484', 'services', 'countertop'],
    ['Counter top Display Unit', 'CTDU', null, null],
    ['Removal of Countertop on L-Angle', 'HLS-SER-06-5903', 'services', null],
    ['Glen  Counter TOP (CT1038GTBBBLHFCP)', 'HLS-APP-0001-000749-000', 'appliances', null],
    ['Semi Modular Base Frame And Shutter-Regular-100mm skirting', 'BF-S-100', null, null],
    ['Inset Sliding Wardrobe Skirting Box', 'INSW-SB', null, null],
    ['Egger (Bekker) Skirting for SPC flooring | 4 inch height | 8 rft length | Waterproof', 'HLS-APP-0165-000173-000', null, null],
    ['Extended Skirting For Entertainment-S', 'ES-S', null, 'skirting'],
    ['PVC skirting, black, 100 mm', null, null, 'skirting'],
    ['B2S Base 2 Shutter', 'B2S', null, null],
  ];
  for (const [name, code, bucket, want] of cases) assert.equal(runKindOf(name, code, bucket), want, `${code} ${name}`);
  assert.equal(fillerPlaceOf('Kitchen Wall Filler (KWF)', 'KWF'), 'wall');
  assert.equal(fillerPlaceOf('Kitchen Tall Filler', 'KTF'), 'tall');
  assert.equal(fillerPlaceOf('Hinged Wardrobe Filler', 'HWF-INSET-S'), 'wardrobe');
  assert.equal(fillerPlaceOf('Kitchen Base Filler (KBF)', 'KBF'), 'base');
  assert.equal(runPlaceOf({ module_class: 'Kitchen Base Modules', flags: { base: true } }), 'base');
  assert.equal(runPlaceOf({ module_class: 'Kitchen Tall Modules', flags: { tall: true } }), 'tall');
  assert.equal(runPlaceOf({ module_class: 'Kitchen Wall Modules', flags: { wall: true } }), 'wall');
  assert.equal(runPlaceOf({ module_class: 'Hinged Wardrobe', flags: { tall: true } }), 'wardrobe');
  assert.equal(runPlaceOf({ mount: null, category: 'furniture.decor' }), null);
});

const unit = (o: Partial<RunUnit>): RunUnit => ({ room: 'Kitchen', code: 'B2S', qty: 1, skirting_m: 0.6, skirting_priced: false, skirting_costed: true, counter_mm: 600, width_mm: 600, depth_mm: 560, place: 'base', ...o });

test("a kitchen priced by Nucleus: its skirting is in no price, bought in whole lengths; its counter top and fillers are flagged", () => {
  const units = [unit({ qty: 4 }), unit({ code: 'B1S', width_mm: 450, counter_mm: 450, skirting_m: 0.45 }), unit({ code: 'W2S', skirting_m: 0, counter_mm: 0, place: 'wall' })];
  const r = checkRuns(units, []);
  const sk = r.find((x) => x.kind === 'skirting')!;
  assert.equal(sk.needed_m, 2.85, '4 x 0.6 m and 0.45 m');
  assert.deepEqual([sk.lengths, sk.buy_m, sk.in_price_m, sk.in_cost_m, sk.short], [1, 3, 0, 2.85, true]);
  assert.match(sk.why, /in no price.*1 length\(s\) of 3 m/);
  const ct = r.find((x) => x.kind === 'countertop')!;
  assert.equal(ct.needed_m, 2.85);
  assert.equal(ct.sqm, Math.round(((2400 + 450) * 580) / 1e4) / 100, 'at the depth and 20 mm past the units');
  assert.ok(ct.short);
  assert.deepEqual(r.filter((x) => x.kind === 'filler').map((x) => [x.place, x.short]), [['base', true], ['wall', true]]);
  // a skirting length is never cut past: a little over three metres is two lengths
  assert.equal(checkRuns([unit({ skirting_m: 3.05 })], []).find((x) => x.kind === 'skirting')!.lengths, 2);
  assert.equal(checkRuns([unit({ skirting_m: 3 })], []).find((x) => x.kind === 'skirting')!.lengths, 1);
});

test('what the lines carry: a skirting, counter top or filler line in the room covers its run; another room\'s does not', () => {
  const units = [unit({}), unit({ code: 'W2S', skirting_m: 0, counter_mm: 0, place: 'wall' })];
  const r = checkRuns(units, [
    { room: 'Kitchen', kind: 'skirting', qty: 1, code: null, name: 'PVC skirting', metres: 3 },
    { room: 'Kitchen', kind: 'countertop', qty: 1, code: 'CT-UNIT', name: 'Counter Top', metres: 0.6 },
    { room: 'Kitchen', kind: 'filler', qty: 2, code: 'KBF', name: 'Kitchen Base Filler', place: 'base', metres: null },
    { room: 'Utility', kind: 'filler', qty: 1, code: 'KWF', name: 'Kitchen Wall Filler', place: 'wall', metres: null },
  ]);
  const at = (k: string, place?: string) => r.find((x) => x.room === 'Kitchen' && x.kind === k && (!place || x.place === place))!;
  assert.deepEqual([at('skirting').short, at('skirting').sent_m], [false, 3]);
  assert.equal(at('countertop').short, false);
  assert.deepEqual([at('filler', 'base').short, at('filler', 'base').sent], [false, 2]);
  assert.equal(at('filler', 'wall').short, true, "the utility's wall filler does not close the kitchen's wall run");
});

test("a unit whose price carries its skirting (a V2 design's) needs no skirting line; one standing on none needs no skirting", () => {
  const r = checkRuns([unit({ skirting_priced: true }), unit({ code: 'VFL', skirting_m: 0, counter_mm: 0, place: null, room: 'Bath' })], []);
  const sk = r.find((x) => x.kind === 'skirting')!;
  assert.deepEqual([sk.short, sk.in_price_m], [false, 0.6]);
  assert.ok(!r.some((x) => x.room === 'Bath'), 'a suspended unit with no run place asks for nothing');
});

test("the rule's numbers are named, with their sources, and the version's win over code's", () => {
  for (const k of ['run.skirting_length_mm', 'run.skirting_apart', 'run.counter_overhang_mm']) assert.ok(RULE_PARAMS[k]?.source, k);
  assert.equal(RULE_PARAMS['run.skirting_apart'].value, 0, 'off until a price version switches it on: on, it changes every made module\'s cost');
  const r = checkRuns([unit({ skirting_m: 2.5 })], [], { 'run.skirting_length_mm': 2440, 'run.counter_overhang_mm': 40 });
  assert.equal(r.find((x) => x.kind === 'skirting')!.lengths, 2, '8 ft lengths');
  assert.equal(r.find((x) => x.kind === 'countertop')!.sqm, Math.round(600 * 600 / 1e4) / 100);
  assert.deepEqual(['run.skirting', 'run.countertop', 'run.fillers'].map((id) => SPACECRAFT_REGISTER.some((x) => x.id === id)), [true, true, true], 'in the rules register');
});

test("the kitchen skirting by the run (run.skirting@1): a room's run bought in whole 3 m lengths, at its height's price", async () => {
  const { buildGeometry, getGenerator, inputsCost } = await import('../../geometry/index.ts');
  const g = getGenerator('run.skirting@1')!;
  const at = (width_mm: number, height_mm: number) => g.build({ params: { width_mm, height_mm, colour: 'black' }, dims: { w: 0, d: 0, h: 0 } } as never).metrics;
  assert.deepEqual([at(3000, 100).lengths, at(3200, 100).lengths, at(6000, 100).lengths], [1, 2, 2]);
  assert.deepEqual([at(3200, 110).bought_m_100, at(3200, 110).bought_m_150], [6, 0], 'a 110 mm plinth takes the 100 mm skirting');
  assert.deepEqual([at(3200, 150).bought_m_100, at(3200, 150).bought_m_150], [0, 6]);
  assert.ok(buildGeometry({ generator_key: g.key, parameters: g.params, slots: [] } as never), 'it draws');
  // an input that is nothing at a setting keeps the next one in its own place (12 Nov 2026: the 150 mm line took the
  // 100 mm row's key, and its rate)
  const inputs = [{ label: '100', metric: 'bought_m_100', rate: 100 }, { label: '150', metric: 'bought_m_150', rate: 200 }];
  const c = inputsCost('modular', inputs, at(3000, 150));
  assert.deepEqual(c.lines.map((l) => [l.label, l.index]), [['150', 1]]);
});

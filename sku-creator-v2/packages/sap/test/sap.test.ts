// SAP into V2 (PD, 8 Nov 2026), offline, on a small extract made up for the test (synthetic, not HomeLane's): staged
// with nothing private kept and the same twice; every row decided by a rule; each material matched to the cost it
// prices, by code first and by its words only when asked; its price in the cost's own unit; an extract against the last.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { costRows, crosswalk, decide, diffDecisions, keyPrices, openStage, parseDelimited, sapNumber, stage, type CostKey } from '../src/index.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-sap-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const drop = (name: string, files: Record<string, string>) => { const d = path.join(tmp, name); fs.mkdirSync(d, { recursive: true }); for (const [f, t] of Object.entries(files)) fs.writeFileSync(path.join(d, f), t); return d; };

// made-up materials, codes and prices in this public copy
const MATERIALS = [
  'MATNR,MAKTX,MTART,MEINS,LVORM,MSTAE,WERKS,STEUC,Bank Account No',
  '000000000010099999,"EDGE BAND 0.8*22 FROSTY WHITE",ROH,M,,,1000,39169090,1234567890',
  '10011111,"HINGE SOFT CLOSE 0 CRANK, HETTICH",ROH,EA,,,1000,,',
  '10022222,BWP PLY 18MM 2440X1220,ROH,SHT,,,2000,,',
  '10022222,BWP PLY 18MM 2440X1220,ROH,SHT,,,1000,,',
  '10022222,BWP PLY 18MM 2440X1220,ROH,SHT,,,1000,,',
  '10033333,HANDLE OLD,ROH,EA,X,,1000,,',
  '10044444,RUNNER 500MM SOFT CLOSE,ROH,PAA,,Z1,1000,,',
  '20000001,KITCHEN BASE B1S,FERT,EA,,,1000,,',
  ',NO CODE,ROH,EA,,,1000,,',
].join('\r\n');
const INFO = (hinge: string) => [
  ['Material', 'Vendor', 'Plant', 'Net Price', 'Price Unit', 'Order Price Unit', 'Currency', 'Valid From', 'Valid To'].join('\t'),
  ['10011111', 'V1', '1000', hinge, '100', 'EA', 'INR', '20260101', '99991231'].join('\t'),
  ['10011111', 'V2', '1000', '95,00', '1', 'EA', 'INR', '01.01.2026', '31.12.9999'].join('\t'),
  ['10011111', 'V3', '1000', '80', '1', 'EA', 'INR', '20250101', '20251231'].join('\t'),
  ['10011111', 'V4', '2000', '70', '1', 'EA', 'INR', '20260101', '99991231'].join('\t'),
  ['10011111', 'V5', '1000', '1.10', '1', 'EA', 'USD', '20260101', '99991231'].join('\t'),
  ['10022222', 'V1', '1000', '3,840.00', '1', 'SHT', 'INR', '20260101', '99991231'].join('\t'),
  ['10099999', 'V1', '1000', '500', '100', 'M', 'INR', '20260101', '99991231'].join('\t'),
  ['10033333', 'V1', '1000', '50', '1', 'EA', 'INR', '20260101', '99991231'].join('\t'),
  ['10044444', 'V1', '1000', '400', '1', 'PAA', 'INR', '20260101', '99991231'].join('\t'),
].join('\n');
const VALUATION = 'MATNR,BWKEY,VPRSV,VERPR,STPRS,PEINH\n10099999,1000,V,6.00,0,1\n';
const KEYS: CostKey[] = [
  { key: 'edge_band.thin', unit: 'm', label: 'PVC edge band 0.8 x 22 mm', value: 5 },
  { key: 'hardware.hinge', unit: 'piece', label: 'Soft-close concealed hinge with plate', value: 100 },
  { key: 'boards.bwp-plywood.18', unit: 'sqft', label: 'BWP plywood 18 mm', value: 120 },
];
const CFG = { plant: '1000', as_of: '2026-11-08' };

test('read as SAP writes it: quoted cells, tabs, German and English numbers, a trailing minus', () => {
  assert.deepEqual(parseDelimited('a,"b, c",d\r\n1,"say ""x""",3\n'), [['a', 'b, c', 'd'], ['1', 'say "x"', '3']]);
  assert.deepEqual(parseDelimited('a\tb\n1,5\t2\n'), [['a', 'b'], ['1,5', '2']]);
  assert.deepEqual(['3,840.00', '1.234,50', '95,00', '12-', ''].map(sapNumber), [3840, 1234.5, 95, -12, null]);
});

test('an extract staged: each file known by its fields, nothing private kept, the same extract the same stage', () => {
  const d = drop('one', { 'materials.csv': MATERIALS, 'info_records.tsv': INFO('9200'), 'valuation.csv': VALUATION, 'notes.md': 'ignored' });
  const m = stage({ drop: d, out: path.join(tmp, 'stages'), as_of: '2026-11-08', now: () => 'test' });
  assert.equal(m.id, 'sap-2026-11-08');
  assert.deepEqual(m.files.map((f) => [f.file, f.kind]), [['info_records.tsv', 'prices'], ['materials.csv', 'materials'], ['valuation.csv', 'valuation']]);
  assert.deepEqual(m.files.find((f) => f.kind === 'materials')!.dropped, ['Bank Account No'], 'a bank column is never loaded');
  const { db } = openStage(path.join(tmp, 'stages', m.id));
  assert.doesNotMatch(JSON.stringify(db.prepare('select * from materials').all()), /1234567890/);
  db.close();
  const again = stage({ drop: d, out: path.join(tmp, 'stages'), as_of: '2026-11-08', now: () => 'test' });
  assert.equal(again.sha256, m.sha256, 'staged twice, the same');
});

test('every row decided by a rule: one price each, at the reference plant, in rupees, for one base unit', () => {
  const { db } = openStage(path.join(tmp, 'stages', 'sap-2026-11-08'));
  const r = decide(db, CFG);
  db.close();
  const rules = (code: string) => r.cases.filter((c) => c.code === code).map((c) => c.rule).sort();
  assert.equal(r.materials.get('10099999')?.name, 'EDGE BAND 0.8*22 FROSTY WHITE', 'leading zeros taken off');
  assert.equal(r.materials.get('10099999')?.hsn, '39169090');
  assert.equal(r.materials.get('10022222')?.plant, '1000', "the reference plant's row wins");
  assert.ok(r.cases.some((c) => c.rule === 'sap.code.dup' && c.code === '10022222'));
  assert.ok(r.cases.some((c) => c.rule === 'sap.code.blank'));
  assert.equal(r.materials.get('10033333')?.state, 'deleted');
  assert.equal(r.materials.get('10044444')?.state, 'blocked');
  assert.equal(r.materials.get('20000001')?.kind, 'module');
  assert.ok(!r.prices.has('10033333') && !r.prices.has('10044444'), 'no price from a deleted or blocked material');
  // the hinge: 9,200 per 100 from V1 beats V2's 95; V3 expired, V4 another plant, V5 in dollars
  const h = r.prices.get('10011111')!;
  assert.deepEqual([h.value, h.basis, h.vendor, h.unit], [92, 'info record', 'V1', 'piece']);
  assert.deepEqual(rules('10011111'), ['sap.price.currency', 'sap.price.plant', 'sap.price.validity', 'sap.price.vendors']);
  assert.equal(r.other_plants.get('10011111')?.[0].value, 70, "another plant's price kept for the cities");
  // the edge band: its moving average, 6.00, wins over its info record, 500 per 100
  assert.deepEqual([r.prices.get('10099999')!.value, r.prices.get('10099999')!.basis], [6, 'moving average']);
  assert.deepEqual([r.prices.get('10022222')!.value, r.prices.get('10022222')!.unit], [3840, 'sheet']);
});

test("each material matched to the cost it prices: by its code, by its words only when asked; its price in the cost's unit", () => {
  const { db, manifest } = openStage(path.join(tmp, 'stages', 'sap-2026-11-08'));
  const r = decide(db, CFG);
  db.close();
  const x = crosswalk(r.materials.values(), KEYS, [{ code: '10099999', key: 'edge_band.thin', why: 'the RM list', by: 'a test', at: '2026-11-08' }]);
  assert.deepEqual([...x.matches.values()].map((m) => [m.code, m.key, m.basis]).sort(), [
    ['10099999', 'edge_band.thin', 'known'], ['10011111', 'hardware.hinge', 'words'], ['10022222', 'boards.bwp-plywood.18', 'words'],
  ]);
  assert.ok(!x.matches.has('20000001'), 'a module made here is not a part');
  const known = keyPrices({ materials: r.materials, prices: r.prices, matches: x.matches, keys: KEYS });
  assert.deepEqual(known.keys.map((k) => [k.key, k.value, k.change_pct]), [['edge_band.thin', 6, 20]], 'only known matches price, by default');
  const all = keyPrices({ materials: r.materials, prices: r.prices, matches: x.matches, keys: KEYS, bases: ['known', 'nucleus', 'words'] });
  const board = all.keys.find((k) => k.key === 'boards.bwp-plywood.18')!;
  assert.equal(board.value, +(3840 / ((2440 * 1220) / 92903.04)).toFixed(2), "a sheet's price over its 2440 x 1220 area");
  assert.equal(all.keys.find((k) => k.key === 'hardware.hinge')!.value, 92);
  const rows = costRows(manifest.id, all.keys);
  assert.match(rows.find((x2) => x2.key === 'edge_band.thin')!.source, /^SAP sap-2026-11-08: 10099999 EDGE BAND/);
});

test("Bangalore's two modular factories are the reference, the lower of their prices; the custom factory kept apart, never a city's", () => {
  // PD, 8 Nov 2026: MA Interiors and Avayukta make modular in Bangalore; DC Factory makes custom work for all India (codes made up)
  const d = drop('plants', {
    'materials.csv': 'MATNR,MAKTX,MTART,MEINS,WERKS\n10066666,PVC EDGE BAND 0.8*22 TEAK,ROH,M,1000\n',
    'valuation.csv': 'MATNR,BWKEY,VPRSV,VERPR,STPRS,PEINH\n10066666,1000,V,5.00,0,1\n10066666,1100,V,4.80,0,1\n10066666,3000,V,6.00,0,1\n10066666,2000,V,4.00,0,1\n',
  });
  const m = stage({ drop: d, out: path.join(tmp, 'stages-plants'), as_of: '2026-11-08', now: () => 'test' });
  const { db } = openStage(path.join(tmp, 'stages-plants', m.id));
  const r = decide(db, { plant: ['1000', '1100'], custom: ['3000'], as_of: '2026-11-08' });
  db.close();
  const p = r.prices.get('10066666')!;
  assert.deepEqual([p.value, p.plant, p.basis], [4.8, '1100', 'moving average'], "the lower of Bangalore's two plants");
  assert.ok(!p.assumed.some((a) => /plant/.test(a)), 'a plant given: nothing assumed about it');
  assert.ok(r.cases.some((c) => c.rule === 'sap.price.plant' && /2 Bangalore plants: the lower/.test(c.detail)), 'said so');
  assert.deepEqual(r.other_plants.get('10066666')?.map((x) => [x.plant, x.value]), [['2000', 4]], "another city's price kept for the cities");
  assert.deepEqual(r.custom.get('10066666')?.map((x) => [x.plant, x.value]), [['3000', 6]], "the custom factory's kept apart, not a city's");
  assert.ok(r.cases.some((c) => c.rule === 'sap.price.custom' && c.code === '10066666'));
});

test('an extract against the last: what was added, blocked and moved', () => {
  const d2 = drop('two', { 'materials.csv': MATERIALS.replace('10011111,"HINGE SOFT CLOSE 0 CRANK, HETTICH",ROH,EA,,,1000,,', '10011111,"HINGE SOFT CLOSE 0 CRANK, HETTICH",ROH,EA,,Z1,1000,,') + '\r\n10055555,NEW DOWEL 8X40,ROH,EA,,,1000,,', 'info_records.tsv': INFO('9600'), 'valuation.csv': VALUATION.replace('6.00', '6.10') });
  const m2 = stage({ drop: d2, out: path.join(tmp, 'stages2'), as_of: '2026-11-08', now: () => 'test' });
  const one = openStage(path.join(tmp, 'stages', 'sap-2026-11-08')), two = openStage(path.join(tmp, 'stages2', m2.id));
  const s = diffDecisions(decide(one.db, CFG), decide(two.db, CFG));
  one.db.close(); two.db.close();
  assert.deepEqual(s.added, ['10055555']);
  assert.deepEqual(s.state, [{ code: '10011111', from: 'live', to: 'blocked' }]);
  assert.deepEqual(s.lost_price, ['10011111'], 'a blocked hinge has no price');
  assert.deepEqual(s.moved.map((x) => [x.code, x.from, x.to]), [['10099999', 6, 6.1]]);
});

test("HomeLane's own ways: NO(S) and SET(S), fixings never matched by their words, a kit priced as its sum, a set of runners as their pair", () => {
  const d = drop('hl', { 'prices.csv': [
    'Material,Material Description,Base Unit of Measure,Net Price,Price Unit,Currency',
    'RM10000011,Fitting - Joinery_THMC00001_TYROX - MINIFIX CAM,NO(S),2.00,1,INR',
    'RM10000012,Fitting - Joinery_THMTD0001_TYROX - MINIFIX TWISTER DOWEL,NO(S),1.00,1,INR',
    'RM10000013,Fitting - Joinery_THMS00001_TYROX - MINIFIX SOCKET,NO(S),1.00,1,INR',
    'RM10000014,Channel - Soft-Close_931819700_HETTICH - SOFT CLOSE TELE RUNNER 500MM,SET(S),400,1,INR',
    'RM10000001,Fitting - Screw_-_TYROX - HANDLE FIXING SCREW M4 X 24,NO(S),1.00,1,INR',
    'RM10000015,Fitting - Wardrobe_WR_RAIL_CH_3660MM_TYROX - WARDROBE RAIL,NO(S),366,1,INR',
  ].join('\n') });
  const m = stage({ drop: d, out: path.join(tmp, 'stages-hl'), as_of: '2026-02-05', now: () => 'test' });
  const { db } = openStage(path.join(tmp, 'stages-hl', m.id));
  const r = decide(db, { plant: null, as_of: '2026-02-05' });
  db.close();
  assert.equal(r.materials.get('RM10000011')?.unit, 'piece');
  assert.equal(r.materials.get('RM10000014')?.unit, 'set');
  const keys: CostKey[] = [
    { key: 'hardware.minifix', unit: 'set', label: 'Minifix cam + bolt', value: 4 }, { key: 'hardware.drawer_runner', unit: 'pair', label: 'runner', value: 400 },
    { key: 'hardware.handle', unit: 'piece', label: 'handle', value: 100 }, { key: 'hardware.hanging_rail_m', unit: 'm', label: 'rail', value: 100 },
  ];
  const x = crosswalk(r.materials.values(), keys, []);
  assert.ok(!x.matches.has('RM10000001'), 'a handle-fixing screw is not a handle');
  const k = keyPrices({ materials: r.materials, prices: r.prices, matches: x.matches, keys, bases: ['words'] }).keys;
  assert.deepEqual(k.map((y) => [y.key, y.value]), [['hardware.drawer_runner', 400], ['hardware.hanging_rail_m', 100], ['hardware.minifix', 4]]);
  assert.match(k.find((y) => y.key === 'hardware.minifix')!.assumed.join(' '), /a kit: the sum/);
});

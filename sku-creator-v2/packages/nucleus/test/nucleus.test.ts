// The Nucleus ingest's stage N0, offline: a made-up dump in Nucleus's own format, with one planted case for each rule,
// is staged and the rules run on it. The credentials table's rows are malformed on purpose: if they were ever parsed the
// stage would fail. Nothing here reads the real dump.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { dimSizing, moduleSizing, openStage, runRules, sameStage, stage, tuples, type Cell } from '../src/index.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-nucleus-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const lit = (v: Cell) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`);
function dump(db: 'config' | 'prices', table: string, cols: string[], rows: Cell[][], raw?: string) {
  const dir = path.join(tmp, db);
  fs.mkdirSync(dir, { recursive: true });
  const body = [
    '-- MySQL dump 10.13  Distrib 8.0.42, for Win64 (x86_64)', '--', `-- Host: localhost    Database: nucleus_${db}_preprod_8080`, '',
    `CREATE TABLE \`${table}\` (`, ...cols.map((c) => `  \`${c}\` varchar(100) DEFAULT NULL,`), `  PRIMARY KEY (\`${cols[0]}\`)`, ') ENGINE=InnoDB;',
    raw ?? (rows.length ? `INSERT INTO \`${table}\` VALUES ${rows.map((r) => `(${r.map(lit).join(',')})`).join(',')};` : ''),
    '', '-- Dump completed on 2026-11-06  8:42:57', '',
  ];
  fs.writeFileSync(path.join(dir, `nucleus_${db}_preprod_8080_${table}.sql`), body.join('\n'));
}

// modules: id, name, enabled, brands, end, modified, construction, then width, height, depth (min, max, allow, step)
const MOD = ['CSubTID', 'Name', 'IsEnabled', 'Brands', 'EndDate', 'ModifiedDate', 'CCTID',
  'MinWidth', 'MaxWidth', 'AllowNonStdWidth', 'NSWidthStep', 'MinHeight', 'MaxHeight', 'AllowNonStdHeight', 'NSHeightStep', 'MinDepth', 'MaxDepth', 'AllowNonStdDepth', 'NSDepthStep'];
const HL = 'HOMELANE|LUXE';
const fixed = (w: number, h: number, d: number) => [w, w, 0, 0, h, h, 0, 0, d, d, 0, 0];
const mods: Cell[][] = [
  [1, 'B1S', 1, HL, null, '2026-05-01', 1, 300, 600, 1, 1, 720, 720, 0, 0, 560, 560, 0, 0],
  [2, 'OLD', 0, HL, null, '2026-01-01', 1, ...fixed(600, 720, 560)],
  [3, 'ENDED', 1, HL, '2025-01-01 12:00:00', '2025-01-01', 1, ...fixed(600, 720, 560)],
  [4, 'B1S-DC', 1, 'DC', null, '2026-01-01', 1, ...fixed(600, 720, 560)],
  [5, 'b1s ', 1, HL, null, '2026-01-01', 1, ...fixed(600, 720, 560)],
  [6, 'NOSTEP', 1, HL, null, '2026-01-01', 1, 450, 750, 1, 0, 720, 720, 0, 0, 560, 560, 0, 0],
  [7, 'NOSIZE', 1, HL, null, '2026-01-01', 1, 300, 600, 0, 0, 720, 720, 0, 0, 560, 560, 0, 0],
  [8, 'KIT', 1, HL, null, '2026-01-01', 2, ...fixed(600, 720, 560)],
  [9, 'EMPTY', 1, HL, null, '2026-01-01', 3, ...fixed(600, 720, 560)],
  [10, 'NOMARKUP', 1, HL, null, '2026-01-01', 1, ...fixed(600, 720, 560)],
  [11, 'MULTI', 1, HL, null, '2026-01-01', 1, ...fixed(600, 720, 560)],
  [12, 'HIGH', 1, HL, null, '2026-01-01', 1, ...fixed(600, 720, 560)],
  [13, 'SENT', 1, HL, null, '2026-01-01', 1, ...fixed(600, 720, 560)],
  [14, 'COMBO', 1, HL, null, '2026-01-01', 1, 400, 600, 0, 0, 700, 800, 0, 0, 560, 560, 0, 0],
  [15, 'CORE', 1, HL, null, '2026-01-01', 1, ...fixed(600, 720, 560)],
];
const listed: Cell[][] = [[1, 1, 300, 720, 560], [2, 6, 450, 720, 560], [3, 6, 600, 720, 560], [4, 6, 750, 720, 560], [5, 14, 400, 700, 560], [6, 14, 600, 800, 560],
  ...[2, 3, 4, 5, 8, 9, 10, 11, 12, 13, 15].map((m, i) => [10 + i, m, 600, 720, 560])];
// markups (Bengaluru unless said): module, product, markup
const vm: [number, number, number, number?][] = [[1, 1, 3.5], [5, 1, 3.5], [6, 1, 3.5], [8, 1, 3.5], [9, 1, 3.5], [11, 1, 3.0], [11, 2, 3.8], [11, 3, 3.2],
  [11, 2, 999, 10002], [12, 1, 12], [13, 1, 999], [14, 1, 3.5], [15, 1, 3.5]];

dump('config', 'cities', ['CityID', 'CityName'], [[10001, 'Bengaluru'], [10002, 'Mysuru']]);
dump('config', 'cabinetsubtypes', MOD, mods);
dump('config', 'cabinetsubtypesizes', ['CSTWID', 'CSubTID', 'Width', 'Height', 'Depth'], listed);
dump('config', 'products', ['PRID', 'Name', 'Brands', 'IsEnabled'], [[1, 'Floor Standing', 'HOMELANE|LUXE', 1], [2, 'Suspended', 'HOMELANE', 1], [3, 'DC Base', 'DC', 1]]);
dump('config', 'cabinetconstructiontypeassemblies', ['CTAID', 'CCTID', 'CMID'], [[1, 1, 1]]);
dump('config', 'cabinetconstructiontypehardwares', ['CTHID', 'CCTID', 'HID'], [[1, 1, 3], [2, 2, 1]]);
dump('config', 'cabinetconstructiontypehardwareassemblies', ['CTHAID', 'CCTID', 'HID'], []);
dump('config', 'finishtypes', ['FTID', 'Name', 'AppToNonStdSize', 'IsEnabled'], [[1, 'Prelam', 0, 1], [2, 'PU', 1, 1]]);
dump('config', 'finishtypeseries', ['FTSID', 'FTID'], [[1, 1], [2, 1]]);
dump('config', 'finishtypeseriesshades', ['FTSSID', 'Name', 'FTSID', 'Make', 'MfgCode', 'IsEnabled', 'RefFTSSID'], [
  [1, 'Frosty White', 1, 'Merino', 'MR-1', 1, null], [2, 'Frosty white', 1, 'Merino', '', 1, null], [3, 'Walnut', 1, '', '', 1, null],
  [4, 'Frosty White 0.8', 1, 'Merino', 'MR-9', 1, 1], [5, 'Teak', 1, 'Greenlam', 'GL-5', 1, null], [6, 'Ash', 2, 'Greenlam', 'GL-6', 1, null], [7, 'Teak', 1, 'Greenlam', 'GL-5G', 1, null]]);
dump('config', 'cabinetfinishseriestypes', ['CFTSID', 'CSubTID', 'FTSID'], [[1, 1, 1]]);
dump('config', 'modulecores', ['MCID', 'CSubTID', 'CMID'], [[1, 1, 1]]);
dump('config', 'corematerialrates', ['CMRID', 'CMID', 'Color', 'Thickness', 'IsEnabled'], [[1, 1, 'White', 18, 1], [2, 2, 'Oak', 18, 1], [3, 1, 'Grey', 18, 1]]);
dump('config', 'hardwares', ['HID', 'Name', 'Make', 'IsEnabled'], [[1, 'Hinge', 'Hettich', 1], [2, 'Dummy Hinge', 'Hettich', 1], [3, 'Channel', '', 1]]);
dump('config', 'shuttersubtypehardware', ['STSHID', 'STSID', 'HID'], []);
dump('config', 'subassemblies', ['ParentType', 'ParentID', 'HID'], []);
dump('config', 'handles', ['HandleID', 'Name', 'IsDiscontinued'], [[1, 'Bar', 0]]);
dump('config', 'edgebandings', ['EBID', 'EBName', 'IsEnabled'], [[1, 'Thin band', 1]]);
dump('config', 'glasses', ['GId', 'Name'], [[1, 'Clear']]);
dump('config', 'legs', ['LegID', 'Name', 'IsEnabled'], [[1, 'Leg 100', 1]]);
dump('config', 'reports', ['ReportId', 'ReportName', 'ApiToken'], [[1, "Zero markups, it's daily\n", 'tok-1']]);
dump('config', 'users', ['UID', 'Password'], [], "INSERT INTO `users` VALUES (1,'never parsed),(((;");
dump('config', 'publish_credentials', ['PPID', 'PPass'], [], "INSERT INTO `publish_credentials` VALUES (1,'never parsed);");
const pv = (rows: Cell[][]) => rows.flatMap((r) => [[10123, ...r], [10128, ...r]]);
dump('prices', 'priceversions', ['PVID', 'PVName', 'PVState'], [[10123, 'Apr - 2026', 'Old'], [10128, 'Oct - 2026', 'Latest']]);
dump('prices', 'variantmarkups', ['PVID', 'RID', 'PRID', 'CSubTID', 'CityID', 'Markup'], pv(vm.map(([m, p, k, c]) => [1, p, m, c ?? 10001, k])));
dump('prices', 'corematerialmarkups', ['PVID', 'RID', 'PRID', 'CSubTID', 'CMID', 'CityID', 'Markup'], pv(vm.map(([m, p, k, c]) => [1, p, m, 1, c ?? 10001, m === 15 ? 3.6 : k])));
dump('prices', 'variantprices', ['PVID', 'FTSID', 'FTSSID', 'BasePrice'], [[10128, 1, 1, 100], [10128, 1, 2, 100], [10128, 1, 3, 100], [10128, 1, 4, 999.99], [10123, 1, 5, 80], [10128, 1, 7, 100]]);
dump('prices', 'corematerialprices', ['PVID', 'CMRID', 'BasePrice'], [[10128, 1, 150]]);
dump('prices', 'hardwareprices', ['PVID', 'HID', 'BasePrice', 'CustomerPrice'], [[10128, 1, 40, 40], [10128, 2, 1, 1]]);
dump('prices', 'handleprices', ['PVID', 'HandleID', 'BasePrice'], []);
dump('prices', 'edgebandprices', ['PVID', 'EBID', 'BasePrice'], [[10128, 1, 9]]);
dump('prices', 'glassprices', ['PVID', 'GID', 'BasePrice'], [[10128, 1, 300]]);
dump('prices', 'legprices', ['PVID', 'LegID', 'BasePrice'], [[10128, 1, 50]]);
dump('prices', 'price_db_vars', ['NPVID', 'NPVKey', 'NPVValue'], [], "INSERT INTO `price_db_vars` VALUES (1,'never parsed);");

test('a VALUES list is read as MySQL wrote it: escapes, doubled quotes, NULL and numbers', () => {
  const rows: Cell[][] = [];
  tuples(`(1,'it\\'s','a''b',NULL,-2.5,'x),(y'),(2,'\\\\n',_binary 'b',0x1F,'')`, 0, (r) => rows.push(r));
  assert.deepEqual(rows, [[1, "it's", "a'b", null, -2.5, 'x),(y'], [2, '\\n', 'b', '0x1F', '']]);
});

test('one sizing: non-standard sizes become standard, every listed size is kept, and each choice names its rule', () => {
  assert.deepEqual(dimSizing({ min: 300, max: 600, allow: true, step: 1, listed: [300, 450, 610] }), { kind: 'grid', min: 300, max: 600, step: 1, extra: [610], rules: ['nx.size.one', 'nx.size.outside'] });
  assert.deepEqual(dimSizing({ min: 450, max: 750, allow: true, step: 0, listed: [450, 600, 750] }), { kind: 'grid', min: 450, max: 750, step: 150, extra: [], rules: ['nx.size.no-step', 'nx.size.one'] });
  assert.deepEqual(dimSizing({ min: 450, max: 750, allow: true, step: null, listed: [450, 600] }), { kind: 'list', values: [450, 600], rules: ['nx.size.no-step'] });
  assert.deepEqual(dimSizing({ min: 500, max: 920, allow: true, step: 50, listed: [] }), { kind: 'grid', min: 500, max: 900, step: 50, extra: [], rules: ['nx.size.one', 'nx.size.step-range'] });
  assert.deepEqual(dimSizing({ min: 300, max: 600, allow: false, step: 0, listed: [300, 400, 500, 600] }), { kind: 'grid', min: 300, max: 600, step: 100, extra: [], rules: ['nx.size.compress'] });
  assert.deepEqual(dimSizing({ min: 300, max: 600, allow: false, step: 0, listed: [] }), { kind: 'none', rules: ['nx.size.none'] });
  assert.deepEqual(dimSizing({ min: 718.5, max: 718.5, allow: false, step: 0, listed: [] }), { kind: 'list', values: [718.5], rules: [] });
  const s = moduleSizing({ W: { min: 400, max: 600, allow: false, step: 0 }, H: { min: 700, max: 800, allow: false, step: 0 }, D: { min: 560, max: 560, allow: false, step: 0 } }, [[400, 700, 560], [600, 800, 560]]);
  assert.deepEqual(s.combos, [[400, 700], [600, 800]], 'two listed widths and heights, but only two of their four combinations');
});

test('stage N0: credentials never read, prices kept for the Latest version only, and the same dump stages the same', async () => {
  const out = path.join(tmp, 'stages');
  const m = await stage({ config: path.join(tmp, 'config'), prices: path.join(tmp, 'prices'), out });
  assert.equal(m.id, 'preprod-2026-11-06');
  const t = (name: string) => m.tables.find((x) => x.table === name)!;
  for (const s of ['users', 'publish_credentials', 'price_db_vars']) assert.deepEqual([t(s).loaded, typeof t(s).skipped], [null, 'string'], `${s} is never read`);
  assert.deepEqual(t('reports').dropped, ['ApiToken'], 'a column named like a secret is dropped');
  assert.equal(t('variantmarkups').loaded, vm.length);
  assert.deepEqual(t('variantmarkups').byVersion, { 10123: vm.length, 10128: vm.length });
  const { db } = openStage(path.join(out, m.id));
  assert.equal((db.prepare("select count(*) n from sqlite_master where name in ('users', 'publish_credentials')").get() as { n: number }).n, 0);
  assert.equal((db.prepare('select ReportName from reports').get() as { ReportName: string }).ReportName, "Zero markups, it's daily\n");
  assert.deepEqual(Object.keys(db.prepare('select * from reports').get()!), ['ReportId', 'ReportName']);
  db.close();
  const again = await stage({ config: path.join(tmp, 'config'), prices: path.join(tmp, 'prices'), out });
  assert.deepEqual(sameStage(m, again), []);
});

test('the rules decide every planted case, and decide it the same way twice', () => {
  const dir = path.join(tmp, 'stages', 'preprod-2026-11-06');
  const r = runRules(dir);
  const out = new DatabaseSync(path.join(dir, 'decisions.sqlite'), { readOnly: true });
  const fate = Object.fromEntries((out.prepare('select name, fate, rule from module').all() as { name: string; fate: string; rule: string }[]).map((x) => [x.name.trim(), `${x.fate} ${x.rule}`]));
  assert.deepEqual(fate, {
    B1S: 'in in', OLD: 'leave-out nx.disabled', ENDED: 'leave-out nx.ended', 'B1S-DC': 'later nx.brand', b1s: 'merge nx.dup-name', NOSTEP: 'in in',
    NOSIZE: 'leave-out nx.size.none', KIT: 'in in', EMPTY: 'hold nx.construction.empty', NOMARKUP: 'hold nx.markup.missing', MULTI: 'in in',
    HIGH: 'hold nx.markup.missing', SENT: 'hold nx.markup.missing', COMBO: 'in in', CORE: 'hold nx.markup.missing',
  });
  const by = (rule: string) => (out.prepare('select name, decision, detail from cases where rule = ? order by rowid').all(rule) as { name: string; decision: string; detail: string }[]).map((c) => `${c.name.trim()}: ${c.decision}: ${c.detail}`);
  assert.deepEqual(by('nx.secrets'), ['publish_credentials: skip: not read: credentials (a table named like one)', 'ApiToken: skip: dropped: named like a secret', 'users: skip: not read: credentials (a table named like one)', 'price_db_vars: skip: not read: credentials (a table named like one)']);
  assert.deepEqual(by('nx.dup-name'), ['b1s: merge: alias of B1S (1)']);
  assert.deepEqual(by('nx.size.no-step'), ['NOSTEP: derive: W 450-750 at 150, H 720, D 560']);
  assert.deepEqual(by('nx.size.combos'), ['COMBO: keep: W 400/600, H 700/800, D 560, 2 combinations']);
  assert.deepEqual(by('nx.construction.empty'), ['KIT: keep: construction 2 has hardware only: a kit', 'EMPTY: hold: construction 3 has no panels and no hardware']);
  assert.deepEqual(by('nx.markup.product'), ['MULTI under DC Base: later: product not enabled for HOMELANE']);
  assert.deepEqual(by('nx.markup.sentinel'), ['SENT under Floor Standing: not-sold: 999: not sold in Bengaluru']);
  assert.deepEqual(by('nx.markup.high'), ['HIGH under Floor Standing: hold: markup 12']);
  assert.deepEqual(by('nx.markup.core'), ['CORE under Floor Standing: hold: finish 3.5, core 3.6']);
  assert.deepEqual(by('nx.markup.by-product'), ['MULTI: keep: 3 to 3.8 under 2 products']);
  assert.deepEqual(by('nx.size.std-flag'), ['Prelam: keep: flag off; every size kept']);
  assert.deepEqual(by('nx.price.placeholder'), ['Frosty White 0.8: hold: price 999.99: treated as no price']);
  assert.deepEqual(by('nx.price.missing'), [
    '2 Oak 18: leave-out: no HomeLane module uses it', '1 Grey 18: hold: a HomeLane module uses it: its options wait',
    'Frosty White 0.8: hold: a HomeLane module uses it: its options wait', 'Teak: hold: a HomeLane module uses it: its options wait',
    'Ash: leave-out: no HomeLane module uses it', 'Channel: hold: a HomeLane module uses it: its options wait', 'Bar: hold: use not traced yet',
  ]);
  assert.deepEqual(by('nx.shade.same'), ['Frosty white: merge: same as 1: no code of its own: the one coded shade of its name, maker and finish', 'Frosty White 0.8: merge: same as 1: Nucleus\'s own link to the shade it copies']);
  assert.deepEqual(by('nx.shade.no-maker'), ['Walnut: agent: no maker: for the Librarian']);
  assert.deepEqual(by('nx.hardware.dummy'), ['Dummy Hinge: leave-out: named Dummy']);
  assert.deepEqual(by('nx.hardware.no-maker'), ['Channel: agent: no maker: for the Librarian']);
  assert.equal(r.shades.shades, 5, '7 shade rows are 5 shades: Teak GL-5 and GL-5G share a name, maker and finish but not a code');
  assert.equal(r.rules.find((x) => x.code === 'nx.none')!.cases, 0, 'every case has a rule');
  out.close();
  assert.equal(runRules(dir).hash, r.hash, 'the same stage and rules give the same decisions');
});

test("N3: a sizing as V2's setting, DesignCafe's mark, and the drafting's check", async () => {
  const { asSetting, lessDc, specDiff } = await import('../src/index.ts');
  assert.deepEqual(asSetting({ kind: 'grid', min: 300, max: 600, step: 1, extra: [], rules: [] }), { min_value: 300, max_value: 600, step: 1 });
  assert.equal(asSetting({ kind: 'grid', min: 300, max: 600, step: 50, extra: [610], rules: [] }), null, 'a listed size off the grid: V2 cannot hold it yet');
  assert.deepEqual(asSetting({ kind: 'list', values: [720], rules: [] }), { min_value: 720, max_value: 720, step: 1 });
  assert.equal(asSetting({ kind: 'list', values: [450, 600], rules: [] }), null);
  assert.deepEqual(['B1S-DC', 'DC-B1S', 'B1S DC', 'Gola-B1S'].map(lessDc), ['b1s', 'b1s', 'b1s', 'gola-b1s']);
  const front = (name: string, type = 'PS') => ({ name, type, w: 'W-2', h: 'H-2', x: '1', y: '-D', z: '1' });
  const spec = { source: 'nucleus' as const, id: 1, code: 'OW', name: 'Open wall', module_class: 'Kitchen Wall Modules', construction: 'Open', front_combo: 'NS', flags: { wall: true, tall: false, base: false, gola: false, suspended: false, alu_frame: false, legs: false, corner: false, countertop: false, no_hinge_holes: false }, skirt_mm: null, fronts: [front('No Shutter', 'NS')], exported: 'x' };
  assert.deepEqual(specDiff(spec, { ...spec, fronts: [front('No Shutter', 'NS'), front('No Shutter', 'NS'), front('NS', 'NS')] }), [], 'a "no shutter" row is no front, however many V2 holds');
  assert.deepEqual(specDiff(spec, { ...spec, front_combo: 'KIT-NS' }), ['front_combo: "KIT-NS" in V2, "NS" drafted']);
});

test("N4: Nucleus's construction rows evaluated, compared, and built by V2's generator as the same panels", async () => {
  const { evaluate, compare } = await import('../src/index.ts');
  const { getGenerator } = await import('@v2/geometry');
  // B2S as Nucleus keeps it: two full sides, two top rippers, a bottom between the sides, a 9 mm back set in, four legs
  const r = (name: string, type: string, thickness: number, w: string, h: string, d: string, x: string, y: string, z: string, more = {}) => ({ name, type, thickness, w, h, d, x, y, z, leg: false, symbol: false, shutter_finish: false, exposed: false, internal: false, glass: false, section: null, core: null, ...more });
  const rows = [
    r('Side Panel Left', 'Left Side', 18, 'T', 'H', 'D', '0', '0', '0', { symbol: true }), r('Side Panel Right', 'Right Side', 18, 'T', 'H', 'D', 'W-T', '0', '0'),
    r('Top Horizontal Ripper Rear', 'Top Ripper Back', 18, 'W-(2*T)', 'T', '100', 'T', '0', 'H-T'), r('Top Horizontal Ripper Front', 'Top Ripper Front', 18, 'W-(2*T)', 'T', '100', 'T', '-D+100', 'H-T'),
    r('Bottom Panel', 'Bottom', 18, 'W-(2*T)', 'T', 'D', 'T', '0', '0'), r('Back Panel', 'Back Panel', 9, 'W-26', 'H-26', 'T', '13', '-28+T', '13'),
    r('Leg 1', 'NA', 18, '0', '0', '0', '70', '-70', '0', { leg: true }),
  ];
  const n = evaluate(rows, { W: 800, H: 720, D: 560 });
  assert.deepEqual(n.panels.map((p) => p.name), ['Side Panel Left', 'Side Panel Right', 'Top Horizontal Ripper Rear', 'Top Horizontal Ripper Front', 'Bottom Panel', 'Back Panel'], 'a leg is hardware; a shaped ("symbol") side is a panel');
  const spec = { source: 'nucleus', id: 10005, code: 'B2S', name: 'Base Cabinet 2 Shutter', module_class: 'Kitchen Base Modules', construction: 'Base Cabinet with Horizontal Ripper Top', front_combo: 'KIT-2S',
    flags: { wall: false, tall: false, base: true, gola: false, suspended: false, alu_frame: false, legs: true, corner: false, countertop: false, no_hinge_holes: false }, skirt_mm: 110,
    fronts: [{ name: 'Plain Shutter Left', type: 'PS', w: '(W/2)-2', h: 'H-2', x: '1', y: '-D', z: '1' }, { name: 'Plain Shutter Right', type: 'PS', w: '(W/2)-2', h: 'H-2', x: '(W/2)+1', y: '-D', z: '1' }] };
  const parts = (s: unknown) => (getGenerator('nucleus.module@1')!.build({ dims: {}, params: { width_mm: 800, height_mm: 720, depth_mm: 560 }, spec: s }).parts as { cut?: { name: string; group: string }; size: number[]; slot?: string }[])
    .filter((p) => p.cut && ['carcass', 'back', 'shelf'].includes(p.cut.group)).map((p) => ({ name: p.cut!.name, size: p.size }));
  const today = compare(n.panels, parts(spec));
  assert.equal(today.exact, false, "V2's own B2S is not Nucleus's (an 8 mm back, a shelf of its own)");
  const fromRows = compare(n.panels, parts({ ...spec, panels: rows }));
  assert.deepEqual([fromRows.exact, fromRows.matched], [true, 6], `built from the rows it is Nucleus's, panel by panel: ${fromRows.nucleus_only.join(', ')} | ${fromRows.v2_only.join(', ')}`);
  assert.ok(parts({ ...spec, panels: rows }).some((p) => p.name === 'Side Panel Left (shaped)'), 'a shaped panel says so');
});

test('N8: a second dump with planted changes gives exactly those changes, each with the stage that would propose it', async () => {
  const { diffStages } = await import('../src/index.ts');
  const b = path.join(tmp, 'b');
  for (const db of ['config', 'prices']) fs.cpSync(path.join(tmp, db), path.join(b, db), { recursive: true });
  const edit = (db: string, table: string, from: string, to: string) => {
    const f = path.join(b, db, `nucleus_${db}_preprod_8080_${table}.sql`);
    const s = fs.readFileSync(f, 'utf8');
    assert.ok(s.includes(from), `${table} holds ${from}`);
    fs.writeFileSync(f, s.replace(from, to));
  };
  edit('config', 'cabinetsubtypes', "(6,'NOSTEP',1,", "(6,'NOSTEP',0,");                // disabled in Nucleus
  edit('prices', 'hardwareprices', '(10128,1,40,40)', '(10128,1,44,44)');               // a hinge's price
  edit('prices', 'variantmarkups', '(10128,1,1,1,10001,3.5)', '(10128,1,1,1,10001,3.6)'); // B1S's markup in Bengaluru,
  edit('prices', 'corematerialmarkups', '(10128,1,1,1,1,10001,3.5)', '(10128,1,1,1,1,10001,3.6)'); // finish and core together
  edit('config', 'finishtypeseriesshades', "(6,'Ash',2,'Greenlam','GL-6',1,NULL)", "(6,'Ash',2,'Greenlam','GL-6',1,NULL),(8,'Oak',1,'Greenlam','GL-8',1,NULL)");
  const outA = path.join(tmp, 'stages'), outB = path.join(tmp, 'stages-b');
  const mb = await stage({ config: path.join(b, 'config'), prices: path.join(b, 'prices'), out: outB });
  runRules(path.join(outB, mb.id));
  const ch = diffStages(path.join(outA, mb.id), path.join(outB, mb.id));
  assert.deepEqual(ch.map((c) => `${c.kind} ${c.name}: ${c.was} to ${c.now}`).sort(), [
    'markup B1S: 3.5 to 3.6', 'module NOSTEP: in (in) to leave-out (nx.disabled)', 'new shade Oak: null to enabled', 'price hardware 1: 40 to 44',
  ]);
  assert.match(ch.find((c) => c.kind === 'price')!.proposes, /^N2/);
});

test("N5: Nucleus's own bill for B1S, rebuilt from its construction, kit and rates, comes to the sample's total to the paisa", async () => {
  const { boq, REFERENCE } = await import('../src/index.ts');
  const sample = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/nucleus-b1s.json', import.meta.url), 'utf8'));
  const r = (name: string, type: string, thickness: number, w: string, h: string, d: string, x: string, y: string, z: string, more = {}) => ({ name, type, thickness, w, h, d, x, y, z, leg: false, symbol: false, shutter_finish: false, exposed: false, internal: false, glass: false, section: null, core: null, ...more });
  const rows = [
    r('Side Panel Left', 'Left Side', 18, 'T', 'H', 'D', '0', '0', '0'), r('Side Panel Right', 'Right Side', 18, 'T', 'H', 'D', 'W-T', '0', '0'),
    r('Top Horizontal Ripper Rear', 'Top Ripper Back', 18, 'W-(2*T)', 'T', '100', 'T', '0', 'H-T'), r('Top Horizontal Ripper Front', 'Top Ripper Front', 18, 'W-(2*T)', 'T', '100', 'T', '-D+100', 'H-T'),
    r('Bottom Panel', 'Bottom', 18, 'W-(2*T)', 'T', 'D', 'T', '0', '0'), r('Back Panel', 'Back Panel', 9, 'W-26', 'H-26', 'T', '13', '-28+T', '13'),
    ...[1, 2, 3, 4].map((n) => r(`Leg ${n}`, 'NA', 18, '0', '0', '0', '70', '-70', '0', { leg: true })),
  ];
  const hw = new Map<number, number>(), handle = new Map<number, number>(), leg = new Map<number, number>();
  for (const h of sample.hardware) (String(h.id).startsWith('24') ? handle : String(h.id).startsWith('27') ? leg : hw).set(h.id % 100000, h.unit_price);
  const kitParts = sample.hardware.filter((h: { id: number; sub: number }) => h.sub >= 5 && h.sub <= 12).map((h: { id: number; qty: number }) => ({ HID: h.id % 100000, Qty: h.qty, Formula: null }));
  const d = {
    rate: new Map([['10002|frosty white|18', { CMRID: 10002, EBID: 11391 }], ['10030|frosty white+hazel cambric|7.3', { CMRID: 10207 }]]),
    anyColour: new Map(), sel: new Map([['10002|frosty white|back panel', { UseCMID: 10030, UsePanelColour: 'Frosty White+Hazel Cambric', UseThickness: 7.3, UseEBID: null }]]),
    // made-up base prices and markup in this public copy (the real ones are the B1S sample fixture's, not published)
    markup: new Map([['10002|10011', 3.5]]), kit: new Map([[11159, kitParts]]), cctHw: new Map([[10073, [{ HID: 11159, Qty: 1, Formula: null }]]]),
    core: new Map([[10002, 100], [10207, 50], [10071, 90]]), series: new Map([[10003, 60], [10078, 20]]),
    eb: new Map([[11391, 30], [10157, 30]]), hw, handle, leg, hwName: new Map(),
  };
  // the sample charges two hinges on its 648 mm shutter, as V2's hinge rule counts them
  const b = boq(d as never, { id: 10002, cctid: 10073, rows: rows as never, fronts: [{ name: 'Plain Shutter', type: 'PS', w: 'W-2', h: 'H-2' }], product: 10011 }, { W: 450, H: 650, D: 560 }, REFERENCE);
  assert.deepEqual(b.missing, []);
  assert.deepEqual([b.total, b.hardware, b.markup], [sample.totals.module, sample.totals.hardware, 3.5], `₹${b.total} against the sample's ₹${sample.totals.module}`);
});

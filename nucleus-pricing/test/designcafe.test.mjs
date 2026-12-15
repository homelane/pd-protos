// Nucleus Pricing: DesignCafe's price export comes in by header, in HomeLane's shape; every column is accounted for and
// what cannot be placed is listed; placeholder markups are counted apart; the workbooks are read in isolated Python.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { designcafe, readWorkbooks, fileDate } from '../src/designcafe.mjs';

const SRC = path.join(import.meta.dirname, '../src');
const quiet = () => {};
// a config with no names in it unless a test puts some there
const config = (seed = {}) => new Proxy({ ...seed }, { get: (t, k) => t[k] ?? (t[k] = new Map()) });
const sheet = (file, name, header, rows) => ({ file, sheet: name, title: name, header, rows });
const markupHeader = ['CID', 'SCID', 'ModuleID', 'FTSID', 'DesignID', 'CityID', 'Category', 'Sub-category', 'Verticality', 'Handle', 'Construction Type', 'Module', 'Description', 'Brand', 'Lifestyle', 'Family', 'Variant', 'Design', 'City', 'Markup'];
const markupRow = (module, city, cityName, m) => [10015, 10107, module, 0, 0, city, 'Kitchen-DC', 'Floor Standing-DC', 'Base', 'With Handle', 'Kitchen Base Modules-DC', `MOD-${module}-DC`, 'a module', 'Regular', 'All', 'Any', 'Any', 'Any', cityName, m];

test('a file’s own date comes from its name', () => {
  assert.equal(fileDate('City Markups - 30-11-26 0701.xlsx'), '2026-11-30');
  assert.equal(fileDate('Families Variants and Shades - 13-02-26 1013.xlsx'), '2026-02-13');
  assert.equal(fileDate('notes.xlsx'), null);
});

test('input prices are placed by header, named from the config first, and every other column is accounted for', async () => {
  const N = config({ hardware: new Map([['11022', { HID: 11022, Name: 'HINGE (config name)', UOM: 'set', Make: 'Hettich', Category: 'Hinge' }]]) });
  // columns in another order than the real file, an unnamed column with values, an empty one and one nobody knows
  const hw = sheet('Hardware Prices - 30-11-26 0659.xlsx', 'Hardware', ['Price', 'HID', 'Name', 'Customer', 'IsEnabled', 'Nucleus ID', 'Mystery', null, 'UOM', 'Make', 'Category'],
    [[100, 11022, 'HINGE (workbook name)', 120, 'Yes', null, 'x', 7, 'set(s)', 'Hettich', 'Hinge'],
     [0.01, 15145, 'NEW THING', 0.01, 'No', null, 'y', 8, 'no(s)', 'Local', 'Dummy']]);
  const dc = await designcafe(N, [hw], quiet);
  const items = dc.inputs.find((i) => i.key === 'hardware').items;
  const known = items.find((i) => i.id === '11022'), fresh = items.find((i) => i.id === '15145');
  assert.equal(known.name, 'HINGE (config name)');
  assert.deepEqual(known.prices, [100]); assert.deepEqual(known.customer, [120]); assert.equal(known.off, undefined);
  assert.equal(fresh.name, 'NEW THING', 'an id the config lacks keeps the workbook’s name');
  assert.equal(fresh.off, true, 'IsEnabled No marks it switched off');
  const f = dc.files.find((x) => x.sheet === 'Hardware'), place = Object.fromEntries(f.columns.map((c) => [c.name, c.place]));
  assert.equal(place.Price, 'placed'); assert.equal(place.HID, 'placed'); assert.equal(place.Customer, 'placed'); assert.equal(place.IsEnabled, 'placed');
  assert.equal(place['Nucleus ID'], 'empty');
  assert.equal(place.Mystery, 'unplaced');
  assert.equal(place['(no header)'], 'unplaced');
  assert.deepEqual(f.names, { config: 1, workbook: 1, renamed: 1, repeated: 0, noPrice: 0, off: 1 });
  assert.ok(dc.missing.includes('Family Variant Markups'), 'files that are not there are listed');
});

test('a sheet missing a column the snapshot needs stops it, naming the file', async () => {
  const bad = sheet('Leg Prices - 30-11-26 0659.xlsx', 'Legs', ['LegID', 'Name', 'Enabled'], [[10010, 'PVC LEG', 'Yes']]);
  await assert.rejects(() => designcafe(config(), [bad], quiet), /Leg Prices.*no column "Price"/);
});

test('markups: placeholders (below 1x or above 10x) are counted apart and never in a median; one version, its cities and brands', async () => {
  const vm = sheet('Family Variant Markups - 30-11-26 0701.xlsx', 'Family Variant Markups', markupHeader,
    [markupRow(1, 10001, 'Bengaluru', 3), markupRow(1, 10002, 'Hyderabad', 3.5), markupRow(2, 10001, 'Bengaluru', 999), markupRow(2, 10002, 'Hyderabad', 0.5), [10022, 10117, 3, 0, 0, 10001, 'Kitchen-QP', 'Floor Standing-QP', 'Base', 'With Handle', 'Kitchen Base Modules-QP', 'MOD-3-QP', '', 'Regular', 'All', 'Any', 'Any', 'Any', 'Bengaluru', 2]]);
  const cm = sheet('Core Material Markups - 30-11-26 0702.xlsx', 'Core Material Markups',
    ['CID', 'SCID', 'ModuleID', 'CMID', 'CityID', 'Category', 'Sub-category', 'Verticality', 'Handle', 'Construction Type', 'Module', 'Description', 'Brand', 'Lifestyle', 'Core material', 'City', 'Markup'],
    vm.rows.map((r, i) => [r[0], r[1], r[2], 0, r[5], r[6], r[7], r[8], r[9], r[10], r[11], r[12], r[13], r[14], 'Any', r[18], i === 1 ? 3.6 : r[19]]));
  const city = sheet('City Markups - 30-11-26 0701.xlsx', 'City Markups', ['CityID', 'City', 'Markup'], [[10001, 'Bengaluru', 1], [10002, 'Hyderabad', 1]]);
  const dc = await designcafe(config(), [vm, cm, city], quiet);
  const t = dc.markups.variant.trend[0];
  assert.equal(t.placeholders, 2);
  assert.equal(t.n, 3); assert.equal(t.median, 3); assert.equal(t.max, 3.5);
  const mod2 = dc.markups.variant.latest.module.find((m) => m.key === '2');
  assert.equal(mod2.n, 0); assert.equal(mod2.placeholders, 2); assert.equal(mod2.raw.max, 999);
  assert.equal(dc.markups.variant.latest.module.find((m) => m.key === '1').name, 'MOD-1-DC', 'the workbook’s name where the config lacks the module');
  assert.equal(dc.markups.variant.latest.finish[0].name, 'Any');
  assert.equal(dc.versions.length, 1); assert.equal(dc.latest, 0);
  assert.equal(dc.versions[0].created, '2026-11-30');
  assert.deepEqual(dc.versions[0].cities, ['Bengaluru', 'Hyderabad']);
  assert.deepEqual(dc.versions[0].brands, ['DC', 'QP']);
  assert.deepEqual({ same: dc.facts.boardVsModule.same, differ: dc.facts.boardVsModule.differ }, { same: 4, differ: 1 });
  assert.deepEqual(dc.facts.byCity, { keys: 3, vary: 2 });
  for (const f of dc.files) assert.equal(f.columns.filter((c) => c.place === 'unplaced').length, 0, `${f.file}: every column placed`);
});

test('a file the snapshot does not know, and the families listing, are listed whole as not placed', async () => {
  const fam = sheet('Families Variants and Shades - 13-02-26 1013.xlsx', 'Shades', ['FTSSID', 'Shade', 'Cities'], [[1, 'Grey', 'Bengaluru']]);
  const odd = sheet('Something Else - 30-11-26 0700.xlsx', 'Sheet1', ['A', 'B'], [[1, 2]]);
  const dc = await designcafe(config(), [fam, odd], quiet);
  const f = dc.files.find((x) => x.sheet === 'Shades'), o = dc.files.find((x) => x.sheet === 'Sheet1');
  assert.equal(f.became, null); assert.match(f.why, /not prices/);
  assert.equal(o.became, null); assert.match(o.why, /not a file the snapshot knows/);
  assert.deepEqual(o.columns.map((c) => c.place), ['unplaced', 'unplaced']);
});

test('the workbooks are read by isolated Python from this project, never run from their folder', () => {
  const js = fs.readFileSync(path.join(SRC, 'designcafe.mjs'), 'utf8'), py = fs.readFileSync(path.join(SRC, 'dc_read.py'), 'utf8');
  assert.match(js, /\['-I', READER, dir\]/);
  assert.match(js, /cwd: ROOT/);
  assert.match(py, /read_only=True, data_only=True/);
  assert.doesNotMatch(py, /\b(exec|eval|subprocess|os\.system)\s*\(/);
});

test('the reader turns a real workbook into title, header and rows', (t) => {
  try { execFileSync('python3', ['-I', '-c', 'import site,sys; sys.path.append(site.getusersitepackages()); import openpyxl'], { stdio: 'ignore' }); } catch { return t.skip('python3 with openpyxl is not on this machine'); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'np-dc-'));
  try {
    execFileSync('python3', ['-I', '-c', `import site,sys; sys.path.append(site.getusersitepackages()); import openpyxl
wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'Legs'
for r in [['Legs'], ['LegID', 'Name', 'Price'], [10010, 'PVC LEG 100MM', 10.5], [None, None, None], [10011, 'PVC LEG 150MM', 20.0]]: ws.append(r)
wb.save(sys.argv[1])`, path.join(dir, 'Leg Prices - 30-11-26 0659.xlsx')]);
    const [s] = readWorkbooks(dir);
    assert.equal(s.title, 'Legs'); assert.deepEqual(s.header, ['LegID', 'Name', 'Price']);
    assert.deepEqual(s.rows, [[10010, 'PVC LEG 100MM', 10.5], [10011, 'PVC LEG 150MM', 20]]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the snapshot keeps HomeLane at its top (Catalogue Consolidation reads it there) and DesignCafe beside it', (t) => {
  const f = path.join(import.meta.dirname, '../.data/pricing.json');
  if (!fs.existsSync(f)) return t.skip('no snapshot yet: npm run snapshot');
  const P = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const k of ['versions', 'latest', 'inputs', 'markups']) assert.ok(k in P, `HomeLane's ${k} at the top`);
  if (!P.designcafe) return t.skip('this snapshot has no DesignCafe export');
  const D = P.designcafe;
  assert.equal(D.versions.length, 1);
  assert.deepEqual(D.inputs.map((i) => i.key), P.inputs.map((i) => i.key), 'the same eight kinds of input');
  for (const m of [D.markups.variant, D.markups.board, D.markups.wardrobe]) for (const s of m.trend) if (s.n) assert.ok(s.min >= 1 && s.max <= 10, 'no placeholder in a figure');
  for (const file of D.files) for (const c of file.columns) assert.ok(['placed', 'named', 'described', 'empty', 'unplaced'].includes(c.place), `${file.file}: ${c.name} accounted for`);
});

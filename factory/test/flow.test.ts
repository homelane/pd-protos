// The run flow: the sample cut list (synthetic, in the planners' format) read back as the projects it was made from; a run
// from a cut list writes every final file, checked by the cut rules and the saw file's replay; the zip opens.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'factory-flow-'));
process.env.FACTORY_DATA = tmp;
const { sampleCutList } = await import('../src/sample.ts');
const { importCutList } = await import('../src/compare.ts');
const { makeFileRun, projectsIn, saveUpload, readUpload, runZip, listRuns } = await import('../src/filerun.ts');
const { empty } = await import('../src/store.ts');
const { TEST_PROJECTS } = await import('../src/seed.ts');

test('the sample cut list: synthetic, nameless, read back as its projects', () => {
  const text = sampleCutList(), imp = importCutList(text, { ids: true });
  assert.equal(imp.projects.length, TEST_PROJECTS.length);
  assert.ok(imp.projects.every((p) => /^Ben-T-30200001\d\d$/.test(p)), 'the Ben-T test series only');
  assert.ok(imp.parts.length > 300);
  const head = text.split('\r\n')[0].split(','), name = head.indexOf('customerName');
  assert.ok(text.split('\r\n').slice(1).filter(Boolean).every((l) => (l.split(',')[name] ?? '') === ''), 'no customer names');
  // the comparison letters projects instead
  assert.deepEqual(importCutList(text).projects.slice(0, 2), ['Project A', 'Project B']);
});

test('a run from an uploaded cut list writes every file, every rule held, and its zip opens', async () => {
  const { id, imp } = saveUpload('planner-export.csv', sampleCutList());
  const ps = projectsIn(imp);
  const run = await makeFileRun(empty(), readUpload(id, ''), { projects: ps.slice(0, 3).map((p) => p.id), machine: 'av-saw-1' });
  assert.deepEqual(run.projects, ps.slice(0, 3).map((p) => p.id));
  assert.equal(run.parts, ps.slice(0, 3).reduce((a, p) => a + p.parts, 0));
  assert.ok(run.sheets > 0 && run.sheets <= run.sheets_alone && run.cycles <= run.sheets);
  for (const f of [`${run.id}.ptx`, 'cutting-list.csv', 'labels.csv', 'sheets.html', 'README.txt', 'run.json']) assert.ok(run.files.includes(f), f);
  assert.match(run.rules, /all 14 cut rules hold/);
  assert.equal(listRuns()[0].id, run.id);
  const z = path.join(tmp, 'run.zip');
  fs.writeFileSync(z, runZip(run.id));
  assert.match(execFileSync('unzip', ['-t', z]).toString(), /No errors detected/);
  // a file that is not a cut list, and a run with nothing picked, say so
  assert.throws(() => saveUpload('wrong.csv', 'name,price\nchair,10'), /customerId/);
  await assert.rejects(makeFileRun(empty(), readUpload(id, ''), { projects: ['Ben-T-0'], machine: 'av-saw-1' }), /Pick at least one project/);
});

test('a BOM beside the cut list: the boards counted from the nest, written back in its own columns; without one, made from the cut list', async () => {
  const { attachBom } = await import('../src/filerun.ts');
  const { csvRows } = await import('../src/compare.ts');
  const { id, imp } = saveUpload('planner-export.csv', sampleCutList());
  const [a, b] = imp.projects;
  // a BOM as an ERP might export it (synthetic): a board line each, one board left out for b, and a hinge
  const bomText = ['Sales Order,Material Code,Material Description,Req Qty,UoM',
    `${a},BWR PLYWOOD_FROSTY WHITE (PRELAM)_18,BWR ply prelam 18 mm,9,NOS`,
    `${a},HNG-110,Soft-close hinge,24,NOS`,
    `${b},BWR PLYWOOD_FROSTY WHITE (PRELAM)_18,BWR ply prelam 18 mm,7,NOS`,
    'Ben-T-3020009999,BWR PLYWOOD_FROSTY WHITE (PRELAM)_18,another project,3,NOS'].join('\r\n');
  const info = attachBom(id, 'bom.csv', bomText);
  assert.equal(info.lines, 4); assert.equal(info.board_lines, 3); assert.ok(info.by_project);
  const run = await makeFileRun(empty(), readUpload(id, ''), { projects: [a, b], machine: 'av-saw-1' });
  assert.ok(run.files.includes('bom.csv') && run.files.includes('cutlist-placed.csv'));
  assert.equal(run.bom!.boards_counted, 2);
  assert.ok(run.bom!.boards_added >= 4, 'the boards the BOM lacked are added');
  const rows = csvRows(fs.readFileSync(path.join(tmp, 'runs', run.id, 'bom.csv'), 'utf8'));
  assert.deepEqual(rows[0].slice(0, 5), ['Sales Order', 'Material Code', 'Material Description', 'Req Qty', 'UoM']);
  assert.ok(rows.some((r) => r[1] === 'HNG-110' && r[3] === '24'), 'a line that is not a board goes through as it came');
  assert.ok(!rows.some((r) => r[0] === 'Ben-T-3020009999'), 'a project not in the run is left out');
  const line = rows.find((r) => r[0] === a && r[1] === 'BWR PLYWOOD_FROSTY WHITE (PRELAM)_18')!;
  assert.equal(line[4], 'SHEET'); assert.equal(line[5], '9', 'its first quantity kept beside it');
  const own = run.by_project.find((x) => x.project === a)!;
  assert.ok(Number(line[3]) > 0 && Number(line[3]) <= own.sheets_share);
  // the shares add up to the run's sheets, and no project shares more than it would take alone
  assert.ok(Math.abs(run.by_project.reduce((s, x) => s + x.sheets_share, 0) - run.sheets) < 0.05);
  for (const x of run.by_project) assert.ok(x.sheets_share <= x.sheets_alone + 1e-9, `${x.project}: ${x.sheets_share} shared, ${x.sheets_alone} alone`);
  // the cut list written back: its own columns, one row a piece, each with its sheet
  const cl = csvRows(fs.readFileSync(path.join(tmp, 'runs', run.id, 'cutlist-placed.csv'), 'utf8'));
  assert.deepEqual(cl[0].slice(0, imp.table.head.length), imp.table.head);
  const placed = cl.slice(1).filter((r) => r[imp.table.head.length]);
  assert.equal(placed.length, run.parts);
  // without a BOM: one made from the cut list, with the run's whole sheets
  const { id: id2 } = saveUpload('planner-export.csv', sampleCutList());
  const run2 = await makeFileRun(empty(), readUpload(id2, ''), { projects: [a], machine: 'av-saw-1' });
  const r2 = csvRows(fs.readFileSync(path.join(tmp, 'runs', run2.id, 'bom.csv'), 'utf8'));
  assert.equal(run2.bom, null);
  assert.equal(r2.filter((r) => r[0] === 'Run total').reduce((s, r) => s + Number(r[5]), 0), run2.sheets);
  assert.ok(r2.some((r) => r[1] === 'Edge band' && Number(r[5]) > 0));
  assert.throws(() => attachBom(id2, 'x.csv', 'a,b\n1,2'), /no quantity column/);
});

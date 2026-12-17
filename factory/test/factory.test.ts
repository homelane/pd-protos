// The factory planner, offline: V2's own fixture (B2S drawn by V2's geometry), projects made here, a store in a temporary
// folder. The parts are V2's panels with their holes; the nest keeps every part on its sheet and every hole on its part;
// the combined programs carry every face A hole once and cut every part out, the drilling centre's programs the rest; the
// day goes highest priority first, within each machine's room and the boards on hand; the new BOM shares each sheet out
// whole and goes to Homebook as the next version, with stable ids.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'factory-test-'));
process.env.FACTORY_DATA = tmp;
process.env.FACTORY_CATALOGUE = path.join(tmp, 'no-catalogue.json'); // V2's fixture
const { fixtureCatalogue, useCatalogue } = await import('../src/catalogue.ts');
useCatalogue(fixtureCatalogue());
const { partsOf } = await import('../src/parts.ts');
const { nestParts, onSheet } = await import('../src/nesting.ts');
const { sheetMpr, sheetCix, drillingPrograms } = await import('../src/programs.ts');
const { plan, addDays } = await import('../src/planner.ts');
const { makeBatch, writesFor } = await import('../src/batch.ts');
const { empty, dayCapacity, makeDays } = await import('../src/store.ts');
const { dueOf, programmeOf } = await import('../src/planner.ts');
const { SHEET } = await import('../src/v2.ts');
type Project = import('../src/parts.ts').Project;

const TODAY = '2026-09-12';
const proj = (n: number, o: Partial<Project> = {}, lines = 2, w = 800): Project => ({
  id: `Ben-T-30200000${String(n).padStart(2, '0')}`, city: 'Bengaluru', status: 'r2p_done', r2p: addDays(TODAY, -3), moveIn: addDays(TODAY, 30), dispatchDue: null,
  factory: null, designVersion: 1, bomVersion: 1, started: false,
  lines: Array.from({ length: lines }, (_, i) => ({ uid: `k-${i + 1}`, code: 'B2S', label: 'Base 2 shutter', room: 'Kitchen', w, h: 720, d: 560, qty: 1, picks: {} })),
  ...o,
});
/** The store with nesting machines where the factories now have saws: the nesting programs' tests. */
const nesting = () => {
  const st = empty();
  for (const f of st.factories) f.machines = f.machines.map((m) => m.type !== 'beam-saw' ? m : m.make === 'biesse'
    ? { ...m, id: 'av-nest-1', name: 'Biesse nesting CNC', type: 'nesting-cnc', format: 'cix' as const, per_hour: 2.5, efficiency_pct: 80 }
    : { ...m, id: 'ma-nest-1', name: 'Homag nesting CNC', type: 'nesting-cnc', format: 'mpr' as const, per_hour: 2, efficiency_pct: 85 });
  return st;
};
const stockFor = (projects: Project[], sheets = 100) => [...new Set(projects.flatMap((p) => partsOf(p).parts.map((x) => x.board)))].map((board) => ({ board, sap: null, kind: 'msl' as const, on_hand: sheets, msl: 2, max: 200, lead_days: 5, arrivals: [] }));

test("a project's parts are V2's panels, one per piece, with every hole V2 drills; PVC skirting is not cut here", () => {
  const { parts, notCut, modules } = partsOf(proj(1, {}, 1));
  assert.equal(modules, 1);
  assert.ok(parts.length >= 6);
  assert.ok(parts.every((p) => p.board.split('|').length === 3 && !/not stated|not set/.test(p.board)));
  assert.ok(notCut.length >= 1 && notCut.every((x) => /skirting/i.test(x.name)), JSON.stringify(notCut));
  const drilled = parts.filter((p) => p.drilled);
  assert.equal(drilled.reduce((n, p) => n + p.ops.length, 0), parts.reduce((n, p) => n + p.ops.length, 0));
  assert.ok(drilled.length >= 4 && parts.reduce((n, p) => n + p.ops.length, 0) > 20);
  assert.equal(new Set(parts.map((p) => p.id)).size, parts.length);
  assert.ok(parts.every((p) => p.id.startsWith('P01-')));
});

test('the nest: every part on its sheet, none overlapping, every hole on its part, grain along the sheet', () => {
  const parts = [proj(1), proj(2, {}, 3, 600)].flatMap((p) => partsOf(p).parts);
  const { sheets, oversize } = nestParts(parts);
  assert.equal(oversize.length, 0);
  assert.equal(sheets.reduce((n, s) => n + s.placed.length, 0), parts.length);
  for (const s of sheets) {
    assert.ok(s.placed.every((p) => p.part.board === s.board));
    for (const p of s.placed) {
      assert.ok(p.x >= SHEET.trim && p.y >= SHEET.trim && p.x + p.w <= SHEET.length - SHEET.trim + 0.01 && p.y + p.h <= SHEET.width - SHEET.trim + 0.01, `${p.part.id} on the sheet`);
      assert.deepEqual([p.w, p.h].sort((a, b) => a - b), [p.part.length, p.part.width].sort((a, b) => a - b));
      if (p.part.grain === 'length') assert.equal(p.turned, false, `${p.part.id} keeps its grain`);
      for (const o of p.part.ops.filter((x) => x.side === 'A')) {
        const [x, y] = onSheet(p, o.x, o.y);
        assert.ok(x >= p.x - 0.01 && x <= p.x + p.w + 0.01 && y >= p.y - 0.01 && y <= p.y + p.h + 0.01, `${p.part.id} hole on its part`);
      }
      for (const q of s.placed) if (q !== p) assert.ok(p.x + p.w <= q.x + 0.01 || q.x + q.w <= p.x + 0.01 || p.y + p.h <= q.y + 0.01 || q.y + q.h <= p.y + 0.01, `${p.part.id} and ${q.part.id} overlap`);
    }
  }
  // a turned part's frame lands rotated, not mirrored: its length runs up the sheet from its own origin
  const t = sheets.flatMap((s) => s.placed).find((p) => p.turned);
  if (t) { assert.deepEqual(onSheet(t, 0, 0), [t.x + t.part.width, t.y]); assert.deepEqual(onSheet(t, t.part.length, t.part.width), [t.x, t.y + t.part.length]); }
});

test('a sheet program carries every face A hole once and cuts every part out; the drilling centre gets the rest', () => {
  const parts = [proj(1), proj(2)].flatMap((p) => partsOf(p).parts);
  const { sheets } = nestParts(parts);
  let faceA = 0, vert = 0, bg = 0, routs = 0, contours = 0, mprCuts = 0;
  for (const s of sheets) {
    const holes = s.placed.reduce((n, p) => n + p.part.ops.filter((o) => o.side === 'A').length, 0);
    faceA += holes;
    const m = sheetMpr(s, SHEET), c = sheetCix(s, SHEET);
    assert.ok(m.endsWith('!\r\n') && !/[^\r]\n/.test(m) && /^[\x20-\x7e\r\n]*$/.test(m));
    assert.match(m, new RegExp(`LA="${SHEET.length}"\\r\\nBR="${SHEET.width}"\\r\\nDI="${s.thickness}"`));
    vert += (m.match(/<102 \\BohrVert\\/g) ?? []).length;
    contours += (m.match(/^\]\d+\r$/gm) ?? []).length;
    mprCuts += (m.match(/<105 \\Konturfraesen\\/g) ?? []).length;
    bg += (c.match(/NAME=BG\r/g) ?? []).length;
    routs += (c.match(/NAME=ROUTG\r/g) ?? []).length;
    assert.equal((m.match(/<105 /g) ?? []).length, s.placed.length);
  }
  assert.equal(vert, faceA); assert.equal(bg, faceA);
  assert.equal(contours, parts.length); assert.equal(mprCuts, parts.length); assert.equal(routs, parts.length);
  const rest = parts.reduce((n, p) => n + p.ops.filter((o) => o.side !== 'A').length, 0);
  const progs = parts.flatMap((p) => drillingPrograms(p, 'mpr'));
  assert.equal(progs.reduce((n, p) => n + p.holes, 0), rest, 'edge and face B holes, each in one drilling program');
  assert.ok(progs.every((p) => /^P0\d-\d{3}-[AB]\.mpr$/.test(p.name)), progs.map((p) => p.name).join(' '));
});

test('the day: highest priority first, within each machine\'s room and the boards on hand; the rest say why', () => {
  const st = nesting();
  const late = proj(1, { moveIn: addDays(TODAY, 8) }), soon = proj(2, { moveIn: addDays(TODAY, 20) }), later = proj(3, { moveIn: addDays(TODAY, 60) });
  const notReady = proj(4, { r2p: null }), held = proj(5), escalated = proj(6, { moveIn: addDays(TODAY, 70) }), started = proj(7, { started: true });
  const all = [late, soon, later, notReady, held, escalated, started];
  st.stock = stockFor(all);
  st.overrides[held.id] = { priority: 'hold', note: 'site', by: 'Test', at: '' };
  st.overrides[escalated.id] = { priority: 'escalated', note: '', by: 'Test', at: '' };
  // one factory, its nest with room for two of these projects (4 sheets alone, 8 together): 1 sheet an hour, 8 hours
  st.factories = [{ ...st.factories[0], working: { days_per_week: 6, shifts: 1, hours_per_shift: 8 }, machines: st.factories[0].machines.map((m) => m.type === 'nesting-cnc' ? { ...m, per_hour: 1, efficiency_pct: 100 } : { ...m, per_hour: 100 }) }];
  st.rules.reserve_pct = 0;
  const p = plan(all, st, TODAY), d = Object.fromEntries(p.decisions.map((x) => [x.project, x]));
  assert.equal(d[notReady.id].status, 'not ready');
  assert.equal(d[held.id].status, 'on hold');
  assert.equal(d[started.id].status, 'in production');
  assert.ok(d[late.id].score > d[soon.id].score && d[soon.id].score > d[later.id].score);
  assert.ok(d[late.id].late_cost >= 0 && /Late/.test(d[late.id].why.join(' ')));
  assert.equal(d[late.id].due!.binding, 'move-in');
  assert.ok(d[escalated.id].score > d[later.id].score, 'escalated goes ahead of one with the same wait');
  assert.equal(d[late.id].status, 'chosen');
  const chosen = p.decisions.filter((x) => x.status === 'chosen');
  assert.ok(p.loads[0].sheets <= 8);
  assert.deepEqual(chosen.map((x) => x.project).sort(), [late.id, escalated.id].sort(), 'the late one, then the escalated one ahead of one due sooner');
  assert.ok(p.decisions.some((x) => x.status === 'deferred' && /No room today/.test(x.why.join(' '))));
});

test('a board not here holds a project and raises a purchase; one arriving tomorrow says so; an MSL board drawn low is topped up', () => {
  const st = nesting(), a = proj(1), b = proj(2, {}, 1, 600);
  st.stock = stockFor([a, b], 0);
  const shutter = partsOf(a).parts.find((x) => x.group === 'front')!.board;
  st.stock = st.stock.map((r) => r.board === shutter ? { ...r, kind: 'jit', on_hand: 0, arrivals: [{ sheets: 20, on: addDays(TODAY, 1), ref: 'PO' }] } : { ...r, on_hand: 50, msl: 49 });
  const p = plan([a, b], st, TODAY);
  const d = p.decisions.find((x) => x.project === a.id)!;
  assert.equal(d.status, 'deferred');
  assert.ok(d.short?.some((s) => s.board === shutter && s.earliest === addDays(TODAY, 1)), JSON.stringify(d.short));
  assert.ok(!p.purchases.some((x) => x.board === shutter), 'already on order: no new purchase');
  st.stock = st.stock.map((r) => r.board === shutter ? { ...r, arrivals: [] } : r);
  const q = plan([a, b], st, TODAY);
  assert.ok(q.purchases.some((x) => x.board === shutter && x.kind === 'jit' && x.for.includes(a.id)));
  // the carcass board was at 50 with a minimum of 49: nothing drawn, no top-up; drawn below, a top-up
  st.stock = st.stock.map((r) => r.board === shutter ? { ...r, on_hand: 30 } : r);
  const r = plan([a, b], st, TODAY);
  assert.ok(r.decisions.filter((x) => x.status === 'chosen').length === 2);
  assert.ok(r.purchases.some((x) => x.kind === 'msl top-up'), JSON.stringify(r.purchases));
});

test('the batch: files kept, each sheet shared out whole, the next BOM version for each project, sent with stable ids', () => {
  const st = nesting(), projects = [proj(1), proj(2, { factory: 'MA Interiors', bomVersion: 3 }, 3, 650), proj(3, {}, 1)];
  st.stock = stockFor(projects);
  st.factories = st.factories.slice(0, 1);
  const p = plan(projects, st, TODAY);
  assert.equal(p.decisions.filter((x) => x.status === 'chosen').length, 3);
  const b = makeBatch(st, p, projects, { ledger: 'http://x', made: '2026-09-12T10:00:00Z' });
  assert.equal(b.id, 'B20260912-1');
  assert.ok(b.sheets < b.sheets_alone || b.sheets === b.sheets_alone);
  const m = b.machines[0];
  assert.equal(m.format, 'mpr');
  assert.ok(b.files.filter((f) => /\/sheets\/MA-S\d{3}\.mpr$/.test(f)).length === m.sheets);
  assert.ok(b.files.includes('README.txt') && b.files.some((f) => f.endsWith('labels.csv')));
  for (const f of b.files) assert.ok(fs.existsSync(path.join(tmp, 'batches', b.id, f)), f);
  // the sheets drawn for a person: every sheet, every part once, coloured by its project
  const page = fs.readFileSync(path.join(tmp, 'batches', b.id, `${m.factory}/${m.machine}/sheets.html`), 'utf8');
  assert.equal((page.match(/<figure class="sheet"/g) ?? []).length, m.sheets);
  assert.equal((page.match(/<g class="part"/g) ?? []).length, m.parts);
  for (const pid of m.projects) assert.ok(page.includes(`class="key" data-project="${pid}"`), pid);
  // each sheet shared out whole among the projects on it
  assert.ok(Math.abs(b.projects.reduce((a, x) => a + x.sheets_share, 0) - m.sheets) < 0.05, `${b.projects.map((x) => x.sheets_share)} vs ${m.sheets}`);
  const two = b.boms.find((x) => x.project === projects[1].id)!;
  assert.equal(two.version, '4');
  const data = two.data as { cutList: { sheet: string; drilling: string[] }[]; cutPlan: { groups: { layouts: { placed: unknown[] }[] }[]; advice: string[] }; notCut: unknown[]; source: string; designVersion: number };
  assert.equal(data.source, 'factory'); assert.equal(data.designVersion, 1);
  assert.equal(data.cutList.length, p.parts[projects[1].id].length);
  assert.ok(data.cutList.every((r) => /^MA-S\d{3}$/.test(r.sheet)));
  assert.equal(data.cutPlan.groups.flatMap((g) => g.layouts).reduce((n, l) => n + l.placed.length, 0), data.cutList.length);
  assert.ok(Array.isArray(data.cutPlan.advice), "Homebook's file maker reads advice as a list");
  assert.ok(data.notCut.length >= 3, 'its skirting, by the run');
  // the store: planned, boards drawn, never planned twice
  assert.ok(projects.every((x) => st.planned[x.id] === b.id));
  assert.ok(plan(projects, st, TODAY).decisions.every((x) => x.status === 'already planned'));
  // a later batch the same day gets only the machine time left
  const after = plan([proj(9)], st, TODAY).loads[0];
  assert.equal(after.earlier, m.sheets);
  assert.equal(after.usable, Math.floor(after.capacity * 0.9) - m.sheets);
  const w = writesFor(b, projects, st);
  assert.equal(w.filter((x) => x.event.type === 'bom.version').length, 3);
  assert.equal(w.filter((x) => x.event.type === 'factory.assigned').length, 2, 'only where Homebook holds another factory');
  assert.equal(w.filter((x) => x.event.type === 'factory_file.synced').length, 12);
  assert.equal(new Set(w.map((x) => x.event.id)).size, w.length);
  assert.deepEqual(writesFor(b, projects, st).map((x) => x.event.id), w.map((x) => x.event.id), 'the same ids every time: a push made twice is filed once');
});

test('the forms refuse what makes no sense', async () => {
  const { serve } = await import('../src/server.ts');
  const s = await serve(0), url = `http://127.0.0.1:${(s.address() as { port: number }).port}`;
  const post = (p: string, b: object) => fetch(url + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  try {
    assert.equal((await post('/api/stock', { board: 'Plywood 18', kind: 'msl' })).status, 400);
    assert.equal((await post('/api/stock', { board: 'BWR Plywood|18|Jade Black (Laminate)', kind: 'msl', msl: 10, max: 5 })).status, 400);
    assert.equal((await post('/api/stock', { board: 'BWR Plywood|18|Jade Black (Laminate)', kind: 'jit', lead_days: 6 })).status, 200);
    assert.equal((await post('/api/stock/arrival', { board: 'BWR Plywood|18|Jade Black (Laminate)', sheets: 0, on: TODAY })).status, 400);
    assert.equal((await post('/api/stock/arrival', { board: 'BWR Plywood|18|Jade Black (Laminate)', sheets: 12, on: TODAY, ref: 'PO-1' })).status, 200);
    assert.equal((await post('/api/factories/ma-interiors/machines', { name: 'x', type: 'nesting-cnc', make: 'homag', format: 'cix' })).status, 400, 'a Homag reads MPR');
    assert.equal((await post('/api/factories/ma-interiors/machines', { name: 'x', type: 'no-such-type', make: 'homag' })).status, 400);
    assert.equal((await post('/api/factories/ma-interiors/machines', { name: 'x', type: 'edge-bander', make: 'kdt', efficiency_pct: 120 })).status, 400);
    const mc = await (await post('/api/factories/ma-interiors/machines', { name: 'Second Homag nest', type: 'nesting-cnc', make: 'homag', per_hour: 2, efficiency_pct: 80 })).json() as { format: string; per_day: number };
    assert.equal(mc.format, 'mpr'); assert.equal(mc.per_day, Math.floor(2 * 8 * 2 * 0.8));
    assert.equal((await post('/api/factories/ma-interiors/route', { route: [{ stage: 'drilling', lead_days: 1 }] })).status, 400, 'a route starts with cutting');
    assert.equal((await post('/api/factories/ma-interiors/route', { route: [{ stage: 'cutting', lead_days: 1 }, { stage: 'drilling', lead_days: 2 }, { stage: 'edge banding', lead_days: 1 }] })).status, 200);
    assert.equal((await post('/api/factories', { name: 'Night shift works', shifts: 4 })).status, 400);
    assert.equal((await post('/api/factories', { name: 'Test Works', city: 'Bengaluru', shifts: 3, hours_per_shift: 8 })).status, 200);
    assert.equal((await post('/api/machine-types', { name: 'Panel saw', stage: 'cutting' })).status, 400, 'a cutting type says how it cuts');
    assert.equal((await post('/api/machine-types', { name: 'Panel saw', stage: 'cutting', cut: 'saw', programs: false, per_hour: 4 })).status, 200);
    assert.equal((await post('/api/projects/Ben-T-3020000002/priority', { priority: 'normal', programme: 60, by: 'Test' })).status, 400, 'a programme is 45, 55 or 75');
    assert.equal((await post('/api/projects/Ben-T-3020000002/priority', { priority: 'normal', programme: 75, by: 'Test' })).status, 200);
    assert.equal((await post('/api/rules', { programme: { short: 60 } })).status, 400, 'short to long');
    assert.equal((await post('/api/projects/Ben-T-3020000001/priority', { priority: 'hold' })).status, 400, 'a hold says who');
    assert.equal((await post('/api/projects/Ben-T-3020000001/priority', { priority: 'hold', by: 'Test', note: 'site' })).status, 200);
    const st = await (await fetch(`${url}/api/state`)).json() as { stock: { arrivals: unknown[] }[]; overrides: Record<string, { programme?: number }>; machineTypes: { id: string }[] };
    assert.equal(st.stock[0].arrivals.length, 1);
    assert.ok(st.overrides['Ben-T-3020000001']);
    assert.equal(st.overrides['Ben-T-3020000002'].programme, 75);
    assert.ok(st.machineTypes.some((t) => t.id === 'panel-saw'));
    const cfg = await (await fetch(`${url}/api/config`)).json() as { factories: { id: string; route: { stage: string }[]; make_days: number; stages: { stage: string; per_day: number }[] }[] };
    const ma = cfg.factories.find((f) => f.id === 'ma-interiors')!;
    assert.deepEqual(ma.route.map((r) => r.stage), ['cutting', 'edge banding', 'drilling'], 'stages run in their own order');
    assert.equal(ma.make_days, 4);
    assert.ok(cfg.factories.some((f) => f.id === 'test-works'));
  } finally { s.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
});

test("the programme: by work mix, set by a person, and the earliest of its end, the promise told and move-in sets the handover", () => {
  const st = nesting();
  const other = (n: number) => Array.from({ length: n }, (_, i) => ({ uid: `o-${i}`, code: `SVC-${i}`, label: 'Service', room: 'Living', w: 0, h: 0, d: 0, qty: 1, picks: {} }));
  const p45 = proj(1, { r2p: addDays(TODAY, -10), moveIn: null });
  const p55 = { ...proj(2, { r2p: addDays(TODAY, -10), moveIn: null }) }; p55.lines = [...p55.lines, ...other(1)];
  const p75 = { ...proj(3, { r2p: addDays(TODAY, -10), moveIn: null }) }; p75.lines = [...p75.lines, ...other(6)];
  assert.equal(programmeOf(p45, st).days, 45); assert.equal(programmeOf(p55, st).days, 55); assert.equal(programmeOf(p75, st).days, 75);
  st.overrides[p45.id] = { priority: 'normal', note: '', by: 'Test', at: '', programme: 55 };
  assert.equal(programmeOf(p45, st).days, 55);
  delete st.overrides[p45.id];
  const f = st.factories[0], make = makeDays(f, st.rules);
  assert.equal(make, f.route.reduce((n, r) => n + r.lead_days, 0));
  // 45 days from 10 days ago: handover in 35, dispatch 10 before, start the route's days before that
  const u = dueOf(p45, st, TODAY, f)!;
  assert.deepEqual([u.handover, u.binding, u.dispatch_by, u.latest_start, u.day], [addDays(TODAY, 35), 'programme', addDays(TODAY, 25), addDays(TODAY, 25 - make), 10]);
  assert.equal(u.slack, 25 - make); assert.equal(u.state, 'on track');
  // the customer was told sooner: that binds
  const told = dueOf({ ...p45, promised: addDays(TODAY, 12) }, st, TODAY, f)!;
  assert.equal(told.binding, 'promise told'); assert.equal(told.slack, 2 - make); assert.equal(told.state, 'late');
  // move-in close: it binds less its buffer
  const mi = dueOf({ ...p45, moveIn: addDays(TODAY, 20) }, st, TODAY, f)!;
  assert.equal(mi.binding, 'move-in'); assert.equal(mi.handover, addDays(TODAY, 17)); assert.equal(mi.slack, 7 - make);
  assert.equal(mi.state, mi.slack < 0 ? 'late' : mi.slack <= st.rules.start_now_days ? 'start now' : 'at risk');
  assert.equal(dueOf({ ...p45, r2p: null }, st, TODAY, f), null, 'not started before All-Set-Go');
});

test("every stage of the route has room or the project waits, saying where; a stage left out of the route asks nothing", () => {
  const st = nesting(), a = proj(1), b = proj(2);
  st.stock = stockFor([a, b]);
  st.factories = [st.factories[0]];
  // three modules a day of assembly (rate x hours x shifts x efficiency): the first project's two fit, the second's don't
  st.factories[0].machines = st.factories[0].machines.map((m) => m.type === 'assembly' ? { ...m, per_hour: 3 / 16, efficiency_pct: 100 } : m);
  st.rules.reserve_pct = 0;
  assert.equal(dayCapacity(st.factories[0], st.factories[0].machines.find((x) => x.type === 'assembly')!), 3);
  const p = plan([a, b], st, TODAY);
  const dd = Object.fromEntries(p.decisions.map((x) => [x.project, x]));
  assert.equal(p.decisions.filter((x) => x.status === 'chosen').length, 1);
  const waiting = p.decisions.find((x) => x.status === 'deferred')!;
  assert.match(waiting.why.join(' '), /assembly 2 of 3 modules \(it needs 2\)/);
  assert.equal(p.stages.find((x) => x.stage === 'assembly')!.used, 2);
  // take assembly out of the route: both go
  st.factories[0].route = st.factories[0].route.filter((r) => r.stage !== 'assembly');
  const q = plan([a, b], st, TODAY);
  assert.equal(q.decisions.filter((x) => x.status === 'chosen').length, 2);
  assert.ok(!q.stages.some((x) => x.stage === 'assembly'));
  assert.equal(dd[a.id].demand.assembly, 2);
});

test("a beam-saw route: cutting patterns instead of sheet programs, and every hole goes to the drilling centre", () => {
  const st = empty(), a = proj(1);
  st.stock = stockFor([a]);
  st.factories = [st.factories[0]];
  const p = plan([a], st, TODAY);
  assert.equal(p.decisions[0].status, 'chosen');
  const all = p.parts[a.id].filter((x) => x.ops.length).length;
  assert.equal(p.decisions[0].demand.drilling, all, 'every drilled part, top holes too');
  const b = makeBatch(st, p, [a], { ledger: 'http://x', made: '2026-09-12T10:00:00Z' });
  assert.equal(b.machines[0].format, 'ptx'); assert.equal(b.machines[0].drilling_format, 'mpr');
  assert.ok(b.files.some((f) => /saw\/B\d{8}-\d+-MA\.ptx$/.test(f)) && b.files.some((f) => f.endsWith('saw/check.txt')) && b.files.some((f) => f.endsWith('saw/cutting-list.csv')));
  assert.ok(!b.files.some((f) => /sheets\/.*\.(mpr|cix)$/.test(f)), 'no nesting programs on a saw route');
  assert.equal(b.machines[0].holes_on_nest, 0);
  const holes = p.parts[a.id].reduce((n, x) => n + x.ops.length, 0);
  const dir = path.join(tmp, 'batches', b.id);
  const progs = b.files.filter((f) => f.includes('/drilling/')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8'));
  assert.equal(progs.reduce((n, t) => n + (t.match(/<10[23] /g) ?? []).length, 0), holes);
});

test("buffer rules: a project waits for its own factory up to wait_days, then moves if it hands over sooner; another region only as allowed", async () => {
  const { forecast } = await import('../src/schedule.ts');
  const setup = (downTo: number) => {
    const st = empty(), a = proj(1, { factory: 'MA Interiors' });
    st.stock = stockFor([a]);
    st.factories[0].machines.find((m) => m.type === 'beam-saw')!.down = [{ from: TODAY, to: addDays(TODAY, downTo), note: 'test' }];
    return { st, a };
  };
  // its own factory down five days (first room on the 17th): it moves to Avayukta today, home to the same city
  { const { st, a } = setup(4); const f = forecast([a], st, TODAY), s = f.slots[0];
    assert.equal(s.home_slot?.date, addDays(TODAY, 5));
    assert.equal(s.factory, 'avayukta'); assert.equal(s.date, TODAY);
    assert.match(s.moved!.rule, /more than 2 days away/);
    assert.equal(s.handover, addDays(TODAY, makeDays(st.factories[1], st.rules) + st.rules.site_days));
    assert.equal(f.today.decisions[0].status, 'chosen'); }
  // down only today (and Sunday off): its own factory has room on the 14th, within the two days it waits
  { const { st, a } = setup(0); const f = forecast([a], st, TODAY), s = f.slots[0];
    assert.equal(s.factory, 'ma-interiors'); assert.equal(s.date, addDays(TODAY, 2)); assert.equal(s.moved, null);
    assert.match(f.today.decisions[0].why.join(' '), /Not moved: its own factory has a slot on 2026-09-14, within the 2 days it waits/);
    assert.match(f.today.decisions[0].why.join(' '), /HOLZMA beam saw is down/); }
  // a mover must gain enough
  { const { st, a } = setup(4); st.rules.buffer.min_gain_days = 10; const s = forecast([a], st, TODAY).slots[0];
    assert.equal(s.factory, 'ma-interiors'); assert.equal(s.date, addDays(TODAY, 5)); }
  // the other factory in another region, a day further: not for a project on time at home, unless the rule says always
  { const { st, a } = setup(4); Object.assign(st.factories[1], { region: 'West', serves: ['Pune'], city: 'Pune', reach: [{ city: 'Bengaluru', extra_days: 1 }] });
    const s = forecast([a], st, TODAY).slots[0];
    assert.equal(s.factory, 'ma-interiors');
    st.rules.buffer.cross_region = 'always';
    const t = forecast([a], st, TODAY).slots[0];
    assert.equal(t.factory, 'avayukta'); assert.equal(t.moved!.extra_days, 1);
    assert.equal(t.handover, addDays(TODAY, makeDays(st.factories[1], st.rules) + 1 + st.rules.site_days));
    st.rules.buffer.max_extra_days = 0;
    assert.equal(forecast([a], st, TODAY).slots[0].factory, 'ma-interiors', 'never further than max_extra_days'); }
});

test("the reserve opens to a late or escalated project only", () => {
  const st = nesting(), a = proj(1), b = proj(2, { r2p: addDays(TODAY, -40) });
  st.stock = stockFor([a, b]);
  st.factories = [st.factories[0]];
  const nest = st.factories[0].machines.find((m) => m.type === 'nesting-cnc')!;
  // a day of 10 sheets, 1 of them the reserve: one sheet's worth more than the usable day for each project's demand
  nest.per_hour = 10 / 16; nest.efficiency_pct = 100;
  const need = (p: Project) => nestParts(partsOf(p).parts).sheets.length;
  st.rules.reserve_pct = 100 * (1 - (need(a) - 1) / 10) + 0.01;
  const pl = plan([a, b], st, TODAY), d = Object.fromEntries(pl.decisions.map((x) => [x.project, x]));
  assert.equal(d[b.id].status, 'chosen', 'late: takes the reserve');
  assert.match(d[b.id].why.join(' '), /Uses the reserve: late/);
  st.rules.buffer.reserve_for_urgent = false;
  assert.equal(plan([b], st, TODAY).decisions[0].status, 'deferred');
});

test("orders: once a day per board, what the waiting projects need less what is left and on its way; an MSL board back to its top-up", () => {
  const st = nesting(), a = proj(1), b = proj(2);
  st.stock = stockFor([a, b]);
  const main = [...new Set(partsOf(a).parts.map((x) => x.board))][0];
  // a just-in-time board with nothing here and 1 sheet arriving tomorrow: both projects wait, the order is the gap
  st.stock = st.stock.map((r) => r.board === main ? { ...r, kind: 'jit' as const, on_hand: 0, msl: 0, max: 0, arrivals: [{ sheets: 1, on: addDays(TODAY, 1), ref: 'PO-1' }] } : r);
  const p = plan([a, b], st, TODAY);
  const need = p.decisions.flatMap((d) => d.short ?? []).filter((s) => s.board === main).reduce((n, s) => n + s.need, 0);
  assert.equal(p.decisions.filter((d) => d.short?.some((s) => s.board === main)).length, 2, 'both wait for it');
  assert.equal(p.purchases.find((x) => x.board === main)?.sheets, need - 1, 'their need, less the sheet on its way');
  // the same board held as MSL (minimum 10, top-up 30), none on hand: ordered so that it is back at 30 once they take theirs
  st.stock = st.stock.map((r) => r.board === main ? { ...r, kind: 'msl' as const, msl: 10, max: 30, arrivals: [] } : r);
  const q = plan([a, b], st, TODAY);
  const need2 = q.decisions.flatMap((d) => d.short ?? []).filter((s) => s.board === main).reduce((n, s) => n + s.need, 0);
  assert.equal(q.purchases.find((x) => x.board === main)?.sheets, need2 + 30);
  assert.equal(q.purchases.find((x) => x.board === main)?.kind, 'msl top-up');
});

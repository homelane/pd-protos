// Step 2, the module calls: the front variants, a box's presets by configuration, each rule, and the built file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { frontKind, configOf, presetsOf, callOf, RULES } from '../src/calls.mjs';

test('front variants: G-profile, push-to-open, glass; Gola is a box of its own', () => {
  assert.equal(frontKind('GP-B1S'), 'a G-profile front');
  assert.equal(frontKind('W1AGS'), 'an aluminium glass front');
  assert.equal(frontKind('S1DRPO-430D'), 'a push-to-open front');
  assert.equal(frontKind('Gola Glass B1S'), 'a glass front');
  assert.equal(frontKind('Gola-B1S'), null); assert.equal(frontKind('B1S'), null);
});

const mk = (id, code, pieces, inner = [], drawers = 0, fronts = ['PS']) => ({ id, code, innerSet: inner, drawers, frontSet: fronts, use: { pieces, homes: pieces, h2: pieces } });
test('presets are a box\'s most chosen configurations, under their plain code', () => {
  const box = [mk(1, 'B1S', 100), mk(2, 'GP-B1S', 50), mk(3, 'B2S', 80, [], 0, ['2 x PS']), mk(4, 'B2DR', 60, [], 2, ['2 x DF']), mk(5, 'B5DR', 2, [], 5, ['5 x DF'])];
  assert.equal(configOf(box[0]), configOf(box[1]), 'a front variant is the same configuration');
  const p = presetsOf(box);
  assert.ok(p.ids.has(1) && !p.ids.has(2), 'B1S is the preset of its configuration, GP-B1S folds into it');
  assert.ok(p.ids.has(3) && p.ids.has(4) && !p.ids.has(5), 'the rare configuration is not a preset');
});

test('the rules, in order', () => {
  const ps = presetsOf([mk(1, 'B1S', 100), mk(2, 'GP-B1S', 50), mk(5, 'B5DR', 2, [], 5, ['5 x DF'])]);
  const ctx = { set: 'kitchen', brandHomes: 1000, boxMates: 3, presets: ps, presetCodes: ['B1S'] };
  assert.equal(callOf({ ...mk(9, 'X', 0), use: null }, { ...ctx, created: '2021-01-01' }).call, 'Discontinue');
  assert.equal(callOf({ ...mk(9, 'X', 0), use: null }, { ...ctx, created: '2026-10-01' }).call, 'Keep', 'too new to judge');
  assert.equal(callOf({ ...mk(1, 'B1S', 100), box: 'b' }, ctx).call, 'Keep');
  assert.deepEqual([callOf({ ...mk(2, 'GP-B1S', 50), box: 'b' }, ctx).call, callOf({ ...mk(2, 'GP-B1S', 50), box: 'b' }, ctx).into], ['Merge', 'B1S']);
  assert.equal(callOf({ ...mk(5, 'B5DR', 2, [], 5, ['5 x DF']), box: 'b' }, ctx).rule, 'box');
  const w = { ...mk(7, 'W1S', 10), box: 'x', alsoBox: [{ set: 'kitchen', scope: 'kitchen units', codes: ['W1S'] }] };
  assert.equal(callOf(w, { ...ctx, set: 'wardrobes' }).rule, 'other-set', 'storage merges into the kitchen');
  assert.notEqual(callOf({ ...w, alsoBox: [{ set: 'wardrobes', scope: 'w', codes: ['W1S'] }] }, { ...ctx, set: 'kitchen', boxMates: 1 }).rule, 'other-set', 'never the other way');
  assert.equal(callOf({ ...mk(8, 'OWN', 1), use: { homes: 1, h2: 0, pieces: 1 } }, { ...ctx, boxMates: 1 }).call, 'Close to new designs');
  assert.equal(callOf({ ...mk(8, 'OWN', 1), use: { homes: 1, h2: 1, pieces: 1 } }, { ...ctx, boxMates: 1, brandHomes: 10000 }).call, 'Review', 'under 0.1% of the brand\'s homes');
  assert.equal(callOf({ ...mk(8, 'OWN', 5), use: { homes: 5, h2: 2, pieces: 5 } }, { ...ctx, boxMates: 1 }).call, 'Keep');
  assert.equal(RULES.lowShare, 0.001);
});

const F = path.resolve(import.meta.dirname, '../.data/calls.json');
test('the built calls, when built', { skip: !fs.existsSync(F) }, () => {
  const r = JSON.parse(fs.readFileSync(F, 'utf8')), all = Object.values(r.sets).flatMap((s) => Object.values(s.modules));
  assert.ok(all.length > 3500 && r.checks.every((c) => c.ok !== false));
  assert.ok(all.every((x) => x.call !== 'Discontinue' || x.homes === 0), 'nothing homes chose is discontinued');
  const b1s = all.find((x) => x.code === 'B1S' && x.brand === 'HL'), gp = all.find((x) => x.code === 'GP-B1S' && x.brand === 'HL');
  assert.equal(b1s.call, 'Keep'); assert.equal(gp.into, 'B1S');
});

// Project Atom: the shared words and the knock-on
import { inputCall, knockOn } from '../src/atom.mjs';
test('input drafts in the shared words; kit parts follow their modules', () => {
  assert.equal(inputCall({ action: 'Keep for now' }), 'Keep'); assert.equal(inputCall({ action: 'Decide later' }), 'Review');
  assert.equal(inputCall({ action: 'Move' }), 'Merge'); assert.equal(inputCall({ action: 'Not decided here' }), null);
  assert.equal(knockOn([]).call, 'Review');
  assert.equal(knockOn([{ code: 'A', call: 'Discontinue', pieces: 0 }, { code: 'B', call: 'Discontinue', pieces: 0 }]).call, 'Discontinue');
  assert.equal(knockOn([{ code: 'A', call: 'Discontinue', pieces: 0 }, { code: 'B', call: 'Keep', pieces: 9 }]).call, 'Keep');
});
const FA = path.resolve(import.meta.dirname, '../.data/atom.json');
test('the built recommendation, when built', { skip: !fs.existsSync(FA) }, () => {
  const r = JSON.parse(fs.readFileSync(FA, 'utf8')), all = Object.values(r.items).flat();
  assert.ok(all.length > 10000 && all.every((x) => r.calls.includes(x.call)), 'every item one call, in the shared words');
  assert.ok(all.filter((x) => x.kind === 'module' && x.call === 'Discontinue').every((x) => x.pieces === 0), 'no module a home chose is discontinued');
  assert.ok(r.checks.every((c) => c.ok !== false));
});

import { MODULE_RULES } from '../src/atom.mjs';
test('the rulebook: every recommendation names its rule; prelam is its own area', { skip: !fs.existsSync(FA) }, () => {
  const r = JSON.parse(fs.readFileSync(FA, 'utf8')), all = Object.values(r.items).flat();
  assert.equal(new Set(MODULE_RULES.map((x) => x.id)).size, MODULE_RULES.length, 'module rule ids are unique');
  assert.ok(all.every((x) => x.rule), 'every recommendation names its rule');
  for (const x of all) { const sec = /^[CU]\d$/.test(x.rule) ? 'line' : /^T\d$/.test(x.rule) ? 'tiers' : ['kitchen', 'wardrobes', 'other'].includes(x.area) ? 'modules' : x.area; assert.ok(r.rulebook.find((s) => s.id === sec)?.rules.some((q) => q.id === x.rule), `${x.area} ${x.name}: rule ${x.rule} is in the rulebook`); }
  assert.ok(r.items.prelam.length > 50 && r.items.prelam.every((x) => !r.items.shades.some((y) => y.key === x.key)), 'prelam apart from laminates');
  assert.ok(r.items.prelam.filter((x) => x.boards?.length).length > 50, 'most prelam colours carry their boards');
  const same = r.items.kitchen.filter((x) => x.rule === 'K3');
  assert.ok(same.length && same.every((x) => x.intoIds?.[0]?.code === x.into), 'a module the same as a preset knows the preset it merges into, to draw both');
});

import { applySettings } from '../src/server.mjs';
test('cutoff lines: per area, breadth 0 to 50% of homes, depth 50 to 100% of value, on value or cost', () => {
  const s = applySettings({}, { cat: 'cutoffs', cutoffs: { area: 'boards', breadth: 0.1, depth: 95, basis: 'net' } });
  assert.deepEqual({ ...s.cutoffs.boards, at: 0 }, { breadth: 0.1, depth: 95, basis: 'net', at: 0 });
  const t = applySettings(s, { cat: 'cutoffs', cutoffs: { area: 'handles', breadth: 1, depth: 90, basis: 'cost' } });
  assert.ok(t.cutoffs.boards && t.cutoffs.handles, 'each area keeps its own lines');
  for (const bad of [{ breadth: 60, depth: 95, basis: 'net' }, { breadth: 0.1, depth: 40, basis: 'net' }, { breadth: 0.1, depth: 95, basis: 'list' }]) assert.throws(() => applySettings({}, { cat: 'cutoffs', cutoffs: { area: 'boards', ...bad } }));
});

test('depth: every used input carries quantity and value; prelam board value goes to the colour homes chose', { skip: !fs.existsSync(FA) }, () => {
  const r = JSON.parse(fs.readFileSync(FA, 'utf8'));
  for (const id of ['boards', 'prelam', 'handles', 'kitchen']) assert.ok(r.areas[id].depth?.HL?.net > 0, `${id}: area value`);
  const used = r.items.boards.filter((x) => x.homes.HL > 0);
  assert.ok(used.filter((x) => x.depth?.HL?.net > 0).length / used.length > 0.9, 'most used boards have their value');
  const top = [...r.items.boards].sort((a, b) => (b.depth?.HL?.net ?? 0) - (a.depth?.HL?.net ?? 0))[0];
  assert.equal(top.depth.HL.u, 'sq ft'); assert.ok(top.depth.HL.cost < top.depth.HL.net, 'buying cost under what homes paid');
  const sh = r.items.boards.reduce((a, x) => a + (x.depth?.HL?.share ?? 0), 0); assert.ok(Math.abs(sh - 1) < 0.01, 'shares of an area add to 1');
  const dup = r.items.prelam.find((x) => x.name === 'Frosty White 100');
  if (dup) assert.ok(!(dup.depth?.HL?.net > 0), 'a duplicate colour no home chose takes none of its board\'s value');
});

const FR = path.resolve(import.meta.dirname, '../.data/r2p.json');
test('materials on R2P projects add up: every line once, every project, the categories to the whole', { skip: !fs.existsSync(FR) }, () => {
  const r = JSON.parse(fs.readFileSync(FR, 'utf8'));
  for (const b of ['HL', 'DC']) {
    const B = r.brands[b], items = r.items.filter((it) => it.by[b]);
    const itemCost = items.reduce((a, it) => a + it.by[b].cost, 0);
    assert.ok(Math.abs(itemCost - B.cost) / B.cost < 0.001, `${b}: items add up to the quotes' cost`);
    const catCost = r.cats.filter((c) => !c.service).reduce((a, c) => a + c[b].cost, 0);
    assert.ok(Math.abs(catCost - B.material) / B.material < 0.001, `${b}: categories add up to material cost`);
    const st = r.overall[b].steps.map((s) => s.items);
    assert.ok(st.every((n, i) => !i || n >= st[i - 1]) && st.at(-1) === r.overall[b].items, `${b}: items for 50 to 100% rise to every item`);
    if (r.homes) { const hs = r.homes.rows.filter((h) => h.br === b); assert.equal(hs.length, B.homes, `${b}: every project`); assert.ok(Math.abs(hs.reduce((a, h) => a + h.cost, 0) - B.cost) / B.cost < 0.001, `${b}: projects add up to the same cost`); }
    const M = r.match[b]; assert.ok(M.live / (M.live + M.off + M.none) > 0.9, `${b}: most material cost on live baseline items`);
  }
  assert.ok(r.brands.HL.homes <= r.brands.HL.r2pHomes && r.brands.DC.homes <= r.brands.DC.r2pHomes, 'no home outside R2P');
});

const FC = path.resolve(import.meta.dirname, '../.data/cube/meta.json');
test('simulations run on this Mac and match what Snowflake gave for the same cut', { skip: !fs.existsSync(FC) }, async () => {
  const { simulate } = await import('../src/simulate.mjs');
  const r = simulate({ moduleLine: 0.99, materialLine: 0.99, breadth: 0.01, moduleBreadth: 0.01, palette: [], withDiscontinued: true });
  const cut = Object.values(r.modules.stat).reduce((a, s) => a + s.cut, 0);
  assert.ok(cut > 0, 'cabinets past the 99% line, less those 1% of a set\'s homes chose (the figure the Snowflake run gave is left out of this public copy)');
  assert.ok(r.freed.keys >= 0, 'inputs only cut cabinets carried');
  // the alternates read each module's preset from the recommendation, which since 28 Nov 2026 is the kit's
  assert.deepEqual(Object.keys(r.modules.alternates).sort(), ['none', 'preset', 'sameBox', 'sameKind']);
  const p = simulate({ palette: ['laminates', 'handles'] });
  for (const b of ['HL', 'DC']) { assert.equal(p.material[b].laminates.cut, 0, `${b}: the palette decides laminates`); assert.equal(p.material[b].handles.cut, 0, `${b}: the palette decides handles`); assert.ok(p.material[b].laminates.palette > 0); }
  const d = simulate({});
  for (const b of ['HL', 'DC']) assert.ok(d.alreadyDiscontinued.record[b].modules > 0 && d.alreadyDiscontinued.record[b].materials > 0, `${b}: what is already discontinued is recorded apart`);
  assert.ok(!d.modules.cut.some((m) => d.alreadyDiscontinued.modules.some((x) => x.id === m.id && x.br === m.br)), 'nothing already discontinued is in the cut list');
  assert.ok(!d.materialCut.some((x) => x.off), 'no switched-off material is in the material cuts');
  const loose = simulate({ moduleLine: 0.95 }); assert.ok(Object.values(loose.modules.stat).reduce((a, s) => a + s.cut, 0) > cut, 'a lower line cuts more');
});

test('the cost line shows where an item sits by cost and changes no call (PD, 29 Nov 2026: the split)', { skip: !fs.existsSync(FA) || !fs.existsSync(FC) }, () => {
  const r = JSON.parse(fs.readFileSync(FA, 'utf8')), all = Object.values(r.items).flat();
  assert.ok(r.line, 'the recommendation carries the cost line');
  assert.equal(r.line.settings.moduleLine, 1, 'no cabinet is cut by the cost line: the kit decides modules');
  assert.ok(all.filter((x) => x.kind === 'input' && x.line).length > 1000, 'materials show where they sit by cost');
  assert.ok(!all.some((x) => /^[CU]\d$/.test(x.rule ?? '')), 'no call comes from the cost line or the old guard: the categories set them');
  assert.ok(!r.rulebook.some((sec) => sec.id === 'line'), 'the cost line is out of the rulebook');
  for (const b of ['HL', 'DC']) assert.ok(r.line.alreadyDiscontinued.record[b].modules > 0, `${b}: already discontinued kept on its record`);
});

import { simOptions, simView, withQuantities } from '../src/server.mjs';
test('try other lines: settings from the page, checked; the quantity line only keeps more', { skip: !fs.existsSync(FC) }, async () => {
  const o = simOptions(new URLSearchParams('ml=95&xl=97.5&ql=99&mb=0.5&xb=2&pal=handles&cab=0&new=2026-01-01&disc=1'));
  assert.deepEqual([o.moduleLine, o.materialLine, o.quantityLine, o.moduleBreadth, o.breadth, o.palette, o.cabinetsOnly, o.newSince, o.withDiscontinued], [0.95, 0.975, 0.99, 0.005, 0.02, ['handles'], false, '2026-01-01', true]);
  assert.equal(simOptions(new URLSearchParams('')).moduleLine, 0.99, 'nothing set is the recommendation\'s own');
  for (const bad of ['ml=40', 'xl=101', 'mb=30', 'pal=sofas', 'new=yesterday', 'ql=-1']) assert.throws(() => simOptions(new URLSearchParams(bad)), bad);
  const { simulate } = await import('../src/simulate.mjs');
  const d = simulate({}), q = simulate({ quantityLine: 0.99 }), cutOf = (r) => ['HL', 'DC'].reduce((a, b) => a + Object.values(r.material[b]).reduce((x, y) => x + y.cut, 0), 0);
  assert.ok(cutOf(q) <= cutOf(d), 'a quantity line can only keep more');
  assert.ok(d.materialCut.every((x) => x.q == null || x.q >= 0) && d.materialCut.some((x) => x.q > 0), 'cut materials carry their quantity');
  const v = simView(d, 50);
  assert.equal(v.totals.cabinets, Object.values(d.modules.stat).reduce((a, x) => a + x.cut, 0));
  assert.ok(v.modules.cut.rows.length <= 50 && v.modules.cut.n === d.modules.cut.length, 'long lists cut to their first rows, with their full count');
  assert.ok(!('status' in v), 'the page is not sent the per-item status');
});

test('quotes: every item with its quantity in its own unit', () => {
  const q = withQuantities({ items: [{ br: 'HL', type: 'Hardware', nid: 2511778, homes: 2, value: 10 }, { br: 'HL', type: 'Core Material', nid: 4510144, homes: 1, value: 5 }, { br: 'DC', type: 'Hardware', nid: 1, homes: 1, value: 1 }] },
    { rows: { HL: { id: { 'Hardware|2511778': [2, 120, 'no(s)'], 'Core Material|4510144': [1, 500.5, null] } }, DC: { id: {} } } });
  assert.deepEqual([q.items[0].q, q.items[0].u, q.items[1].q, q.items[1].u, q.items[2].q], [120, 'pieces', 500.5, 'sq ft', undefined]);
  assert.deepEqual(q.typeQty.HL, { Hardware: { pieces: 120 }, 'Core Material': { 'sq ft': 500.5 } });
});

import { kitOptions } from '../src/server.mjs';
test('the module kit: every cabinet one outcome; presets on kit parts; out names what is missing', { skip: !fs.existsSync(FA) || !fs.existsSync(FC) }, async () => {
  const { kit, KIT_DEFAULTS } = await import('../src/kit.mjs');
  const r = kit(), cabs = r.mods.filter((x) => x.cab);
  assert.ok(cabs.length > 3000 && cabs.every((x) => ['preset', 'same', 'buildable', 'out'].includes(x.outcome)), 'every live cabinet has one outcome');
  assert.ok(cabs.filter((x) => x.outcome === 'out').every((x) => x.missing.length), 'an out module has a part not in the kit');
  assert.ok(cabs.filter((x) => x.outcome !== 'out').every((x) => !x.missing.length), 'a preset, same or buildable module has all its parts in the kit');
  assert.equal(KIT_DEFAULTS.presetMax, 0, 'no cap on presets unless a page sets one');
  for (const list of kit({ presetMax: 6 }).byStructure.values()) assert.ok(list.filter((f) => f.preset).length <= 6, 'a cap, when set, holds');
  const lead = new Map(cabs.filter((x) => x.outcome === 'preset').map((x) => [x.m.id, x]));
  assert.ok(cabs.filter((x) => x.outcome === 'same').every((x) => { const p = lead.get(x.to.id); return p && ['structure', 'inner', 'facade'].every((t) => p.parts[t] === x.parts[t]); }), 'a module the same as a preset has the preset\'s three parts');
  for (const s of Object.values(r.sets)) assert.ok(s.piecesKept / s.pieces > 0.95, 'the kit still makes nearly every piece homes chose');
  const all = kit({ structureLine: 1, innerLine: 1, facadeLine: 1, breadth: 0 });
  for (const s of Object.values(all.sets)) assert.equal(s.usedOut, 0, 'at 100% lines, nothing homes chose is out');
  const tight = kit({ structureLine: 0.9 });
  assert.ok(tight.kit.structure < r.kit.structure, 'a lower structures line keeps fewer structures');
  const o = kitOptions(new URLSearchParams('basis=homes&sl=95&il=97&fl=98.5&b=0.5&ps=70&pm=4'));
  assert.deepEqual([o.basis, o.structureLine, o.innerLine, o.facadeLine, o.breadth, o.presetShare, o.presetMax], ['homes', 0.95, 0.97, 0.985, 0.005, 0.7, 4]);
  assert.equal(kitOptions(new URLSearchParams('pm=0')).presetMax, 0, 'pm=0 is no cap');
  for (const bad of ['basis=value', 'sl=40', 'b=30', 'pm=-1', 'ps=5']) assert.throws(() => kitOptions(new URLSearchParams(bad)), bad);
});

test('lines the leaders save: checked, kept on their click, and back to the platform\'s', () => {
  const s = applySettings({}, { cat: 'lines', lines: { which: 'materials', values: { xl: 97, xb: 1, ql: 0, pal: 'laminates,handles', new: '2026-05-28' } } });
  assert.equal(s.lines.materials.values.xl, '97'); assert.ok(s.lines.materials.at && s.lines.materials.by, 'who and when');
  const k = applySettings(s, { cat: 'lines', lines: { which: 'kit', values: { basis: 'pieces', sl: 95, ps: 99, pm: 0 } } });
  assert.ok(k.lines.materials && k.lines.kit, 'each set of lines kept apart');
  assert.ok(!applySettings(k, { cat: 'lines', lines: { which: 'materials', values: null } }).lines.materials, 'null goes back to the platform\'s lines');
  for (const bad of [{ which: 'other', values: {} }, { which: 'materials', values: { xl: 20 } }, { which: 'kit', values: { basis: 'value' } }]) assert.throws(() => applySettings({}, { cat: 'lines', lines: bad }));
});

test('the recommendation at other lines, and back to the platform\'s exactly', { skip: !fs.existsSync(FA) || !fs.existsSync(FC) }, async () => {
  const { relabel } = await import('../src/atom.mjs'), { load } = await import('../src/simulate.mjs');
  const built = JSON.parse(fs.readFileSync(FA, 'utf8')), rec = JSON.parse(fs.readFileSync(FA, 'utf8')), D = load();
  relabel(rec, { aLine: 0.9, bLine: 0.95 }, D);
  const take = (r) => Object.values(r.areas).filter((a) => a.kind === 'inputs').reduce((x, a) => x + a.byCall['Close to new designs'].n + a.byCall.Discontinue.n, 0);
  assert.ok(take(rec) > take(built), 'a lower B line takes more out');
  const inA = (r) => Object.values(r.items).flat().filter((x) => x.kind === 'input' && x.tier.cat === 'A').length;
  assert.ok(inA(rec) < inA(built), 'a lower A line keeps fewer in A');
  relabel(rec, {}, D);
  assert.deepEqual(rec.line.byRule, built.line.byRule, 'back at the platform\'s lines, the same calls as built');
  assert.equal(JSON.stringify(Object.values(rec.items).flat().map((x) => x.call)), JSON.stringify(Object.values(built.items).flat().map((x) => x.call)));
});

test('every module\'s call comes from the kit, and a person\'s call can be Keep, Merge or Discard', { skip: !fs.existsSync(FA) || !fs.existsSync(FC) }, async () => {
  const r = JSON.parse(fs.readFileSync(FA, 'utf8')), mods = ['kitchen', 'wardrobes', 'other'].flatMap((a) => r.items[a]);
  assert.ok(mods.every((x) => /^K[2-6]$/.test(x.rule) || (x.rule === 'T3' && x.ruleKey === 'follows')), 'every module is decided by a kit rule (a filler, end panel or shelf in Category C closes)');
  const by = (rule, call) => mods.filter((x) => x.rule === rule).every((x) => call.includes(x.call));
  assert.ok(by('K2', ['Keep']) && by('K3', ['Merge']) && by('K4', ['Merge']) && by('K5', ['Close to new designs', 'Discontinue', 'Review']), 'preset keeps, same and buildable merge, out is taken out');
  assert.ok(mods.filter((x) => x.rule === 'K5' && x.call === 'Discontinue').every((x) => !x.pieces), 'a module homes chose is never discontinued, only closed to new designs');
  assert.ok(r.rulebook.find((sec) => sec.id === 'modules').rules.every((x) => /^K\d$/.test(x.id)), 'the rulebook\'s module rules are the kit\'s');
  for (const v of ['A', 'B', 'C']) assert.equal(applySettings({}, { cat: 'modules', endState: { keys: ['module:10002'], value: v } }).endState.modules['module:10002'].value, v, `a person can set ${v}`);
  const s = applySettings({}, { cat: 'modules', endState: { keys: ['module:10002'], value: 'merge' } });
  assert.equal(s.endState.modules['module:10002'].value, 'merge');
  assert.throws(() => applySettings({}, { cat: 'modules', endState: { keys: ['module:10002'], value: 'maybe' } }));
});

import { isPrelam } from '../src/r2p.mjs';
test('prelam is one area, a row a colour with its boards beneath (PD, 28 Nov 2026: "Merge PreLam boards and PreLam colours")', { skip: !fs.existsSync(FA) }, () => {
  const r = JSON.parse(fs.readFileSync(FA, 'utf8')), inputs = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../.data/inputs.json'), 'utf8'));
  const type = new Map(inputs.categories.boards.items.map((i) => [i.key, i.type?.name]));
  assert.ok(!r.items.prelamboards && !r.areas.prelamboards, 'no separate prelam boards page');
  assert.ok(r.items.boards.every((x) => !isPrelam(type.get(x.key))), 'no prelam board on the Boards page');
  const live = inputs.categories.boards.items.filter((i) => i.live && isPrelam(i.type?.name)), inRows = new Set(r.items.prelam.flatMap((x) => x.boards.map((b) => b.key)));
  assert.ok(live.every((b) => inRows.has(b.key)), 'every live prelam board sits under a colour');
  assert.equal(new Set(r.items.prelam.map((x) => x.name.toLowerCase())).size, r.items.prelam.length, 'one row a colour: no colour twice');
  assert.ok(r.items.prelam.filter((x) => x.boards.some((b) => b.default)).every((x) => x.boards.filter((b) => b.default).length === 1), 'a colour has one default board');
  assert.ok(['Prelam BWR Ply', 'PLPB', 'PL MFC', 'Prelam-EW-BSL'].every(isPrelam) && !['MDF', 'Postlam PB-Junior', 'HDHMR-BSL'].some(isPrelam), 'prelam by its type: Prelam, PLPB or PL MFC; postlam is not');
});

test('high use on either brand, or both together, is never taken out (PD, 28 Nov 2026; held by the categories since 29 Nov)', { skip: !fs.existsSync(FA) || !fs.existsSync(FC) }, () => {
  const r = JSON.parse(fs.readFileSync(FA, 'utf8')), H2 = r.line.homes, b = r.tierLines.breadth;
  const high = (x) => (x.homes?.HL ?? 0) / H2.HL >= b || (x.homes?.DC ?? 0) / H2.DC >= b || ((x.homes?.HL ?? 0) + (x.homes?.DC ?? 0)) / (H2.HL + H2.DC) >= b;
  const inputs = Object.values(r.items).flat().filter((x) => x.kind === 'input');
  assert.ok(!inputs.some((x) => ['Discontinue', 'Close to new designs'].includes(x.call) && high(x)), 'nothing a brand uses widely is taken out');
  assert.ok(inputs.filter((x) => high(x) && x.call !== 'Merge').every((x) => x.tier.cat !== 'C'), 'what a brand uses widely is never C');
  const ply = r.items.boards.find((x) => x.name === 'Gold Commercial Ply, Raw, 16 mm, 8X4');
  if (ply) assert.ok(['Keep', 'Merge'].includes(ply.call), 'DesignCafe\'s commercial ply (half its homes) is never taken out, though HomeLane does not use it (it may merge into the one commercial ply board)');
});

test('the boards page grade by grade: the team\'s 13 first, every plain board under one grade', { skip: !fs.existsSync(FA) }, () => {
  const r = JSON.parse(fs.readFileSync(FA, 'utf8')), G = r.areas.boards.grades;
  assert.equal(G.filter((g) => g.team).length, 13, 'the category team\'s 13 grades');
  assert.ok(G.findIndex((g) => !g.team) > G.filter((g) => g.team).length - 1, 'the team\'s grades come first');
  const keys = new Set(G.map((g) => g.key));
  assert.ok(r.items.boards.every((x) => keys.has(x.variant) && x.thickness != null && x.board), 'every plain board under one grade, with its thickness and physical board');
  assert.equal(r.items.boards.filter((x) => G.find((g) => g.key === x.variant)?.team).length, 60, '60 plain boards fall under the team\'s grades');
});

test('boards: five grades for both brands, one board at each kept thickness (PD, 28 Nov 2026)', { skip: !fs.existsSync(FA) }, () => {
  const r = JSON.parse(fs.readFileSync(FA, 'utf8')), plan = r.areas.boards.plan, rows = new Map(r.items.boards.map((x) => [x.key, x]));
  assert.deepEqual(plan.map((g) => g.name), ['HDHMR', 'BWP ply', 'MDF-R', 'Commercial ply', 'BWR ply'], 'the five grades, commercial ply kept');
  assert.ok(plan.find((g) => g.name === 'BWR ply').prelamOnly, 'BWR ply is bought only as prelam, decided on Prelam boards');
  for (const g of plan) for (const t of g.thicknesses) assert.equal(rows.get(t.key)?.call, 'Keep', `${g.name} ${t.t} mm: its one board stays`);
  const mdf16 = plan.find((g) => g.name === 'MDF-R').thicknesses.find((t) => t.t === 16);
  assert.ok(/MDF-R/i.test(mdf16.name) && !mdf16.missing, 'MDF-R is the one MDF at 16 mm');
  const graded = r.items.boards.filter((x) => plan.some((g) => g.thicknesses.some((t) => t.key === x.key)) || x.rule === 'B10');
  assert.ok(graded.filter((x) => x.rule === 'B10' && x.call === 'Merge').every((x) => x.into), 'every merged board names the one board it merges into');
  assert.ok(r.rulebook.find((s2) => s2.id === 'boards').rules.some((x) => x.id === 'B10'), 'the boards rule is in the rulebook');
});

test('prelam by where it goes: outside (customers see it) or inside the carcass (PD, 28 Nov 2026)', { skip: !fs.existsSync(FA) }, () => {
  const r = JSON.parse(fs.readFileSync(FA, 'utf8')), by = (n) => r.items.prelam.find((x) => x.name === n);
  assert.ok(r.items.prelam.every((x) => ['outside', 'inside', 'both', 'none'].includes(x.faces?.side)), 'every colour has a side');
  if (by('Frosty White')) assert.equal(by('Frosty White').faces.side, 'inside', 'Frosty White is a carcass colour');
  if (by('Hazel Cambric')) assert.equal(by('Hazel Cambric').faces.side, 'inside', 'Hazel Cambric is a carcass colour');
  if (by('Peanut')) assert.equal(by('Peanut').faces.side, 'outside', 'Peanut is a colour customers see');
  assert.ok(r.items.prelam.filter((x) => x.faces.side !== 'none').every((x) => x.faces.outside + x.faces.inside > 0), 'a side comes from quantity cut on R2P quotes');
});

test('laminates by where they go, and the carcass colour as one decision across prelam and liners (PD, 28 Nov 2026)', { skip: !fs.existsSync(FA) }, () => {
  const r = JSON.parse(fs.readFileSync(FA, 'utf8'));
  assert.ok(r.items.shades.every((x) => ['outside', 'inside', 'both', 'none'].includes(x.faces?.side)), 'every laminate has a side');
  const C = r.carcass?.brands; assert.ok(C?.HL?.colours?.length && C?.DC?.colours?.length, 'the carcass colours, brand by brand');
  assert.equal(C.HL.colours[0].name, 'Frosty White', 'Frosty White is HomeLane\'s carcass');
  assert.ok(C.HL.colours[0].prelam > 0 && C.HL.colours[0].laminate > 0, 'it comes both as prelam and as a liner laminate, counted together');
  assert.equal(C.DC.colours[0].name, 'Vanilla White', 'Vanilla White is DesignCafe\'s carcass');
  for (const b of ['HL', 'DC']) { const s = C[b].colours.reduce((a, x) => a + x.share, 0); assert.ok(Math.abs(s - 1) < 1e-6, `${b}: shares add to the whole`); }
});

test('Category A, B and C for each brand: quantity sets the bands, SAP how easy A is to keep (PD, 29 Nov 2026)', { skip: !fs.existsSync(FA) || !fs.existsSync(FC) }, () => {
  const r = JSON.parse(fs.readFileSync(FA, 'utf8')), all = Object.values(r.items).flat(), L = r.tierLines;
  assert.deepEqual([L.aLine, L.aFloor, L.bLine], [0.95, 0.9, 0.97], 'A to 95% of the quantity, never under 90%; B to 97%');
  assert.ok(all.every((x) => ['A', 'B', 'C'].includes(x.tier?.cat) && /^T[1-5]$/.test(x.tier.rule)), 'every item has one category and the rule that set it');
  for (const [id, a] of Object.entries(r.areas)) for (const b of ['HL', 'DC']) { const m = a.tiers[b].main; if (m?.tot) assert.ok(m.A.share >= L.aFloor - 1e-9, `${b} ${id}: A carries ${m.A.share} of its ${m.u}`); }
  const merged = all.filter((x) => x.call === 'Merge' && /merges into/.test(Object.values(x.tier.by)[0]?.why ?? ''));
  assert.ok(merged.length > 100 && merged.every((x) => Object.values(x.tier.by).every((y) => ['A', 'B', 'C'].includes(y.c))), 'a merge takes its target\'s category');
  const c = all.filter((x) => x.kind === 'input' && x.tier.cat === 'C' && x.call !== 'Merge' && !x.knock);
  assert.ok(c.every((x) => ['Close to new designs', 'Review', 'Discontinue'].includes(x.call)), 'Category C is taken out by default');
  assert.ok(c.filter((x) => x.call === 'Discontinue').every((x) => !(x.homes?.HL || x.homes?.DC)), 'C that homes chose closes to new designs (or goes to the palette), never discontinues');
  assert.ok(c.filter((x) => x.call === 'Review' && x.rule === 'T3').every((x) => ['shades', 'handles'].includes(x.area)), 'only laminates and handles go to the palette');
  const ab = all.filter((x) => x.kind === 'input' && x.tier.cat !== 'C' && x.call !== 'Merge' && !x.knock);
  assert.ok(ab.every((x) => x.call === 'Keep'), 'A and B are what we run as a business: they stay');
  const H = r.line.homes; assert.ok(!all.some((x) => x.kind === 'input' && x.call !== 'Merge' && x.tier.cat === 'C' && ((x.homes?.HL ?? 0) / H.HL >= 0.01 || (x.homes?.DC ?? 0) / H.DC >= 0.01)), 'nothing 1% of a brand\'s homes chose is C');
  assert.ok(all.filter((x) => x.tier.rule === 'T4').every((x) => /JIT|maker/.test(x.tier.issue ?? '')), 'only how SAP buys an item moves it from A: a stock-out today is flagged, never a move');
  assert.ok(all.filter((x) => x.tier.stock).length > 0 && all.filter((x) => x.tier.stock).every((x) => x.tier.cat !== 'C'), 'stock-outs are flagged on what stays');
  for (const set of ['kitchen', 'wardrobes']) { const out = r.items[set].filter((x) => x.ruleKey === 'out'); assert.ok(out.length && out.every((x) => x.tier.cat === 'C'), `${set}: a module needing a part outside the kit is C`); assert.ok(r.items[set].filter((x) => x.ruleKey === 'preset').every((x) => x.tier.cat !== 'C'), `${set}: a preset is never C`); }
  assert.ok(r.items.edgebands.every((x) => { const cs = (x.colours ?? []).flatMap((k) => [...r.items.shades.filter((y) => y.key === k), ...r.items.prelam.filter((y) => (y.listings ?? []).includes(k))]); return ['HL', 'DC'].every((b) => !x.tier.by[b] || cs.every((y) => !y.tier.by[b] || y.tier.by[b].c >= x.tier.by[b].c)); }), 'an edge band is never below the colour it edges');
  assert.ok(r.rulebook.find((s2) => s2.id === 'tiers')?.rules.map((x) => x.id).join() === 'T1,T2,T3,T4,T5', 'the categories in the rulebook');
  const o = simOptions(new URLSearchParams('al=90&af=85&bl=98'));
  assert.deepEqual([o.aLine, o.aFloor, o.bLine], [0.9, 0.85, 0.98], 'the leaders can try other lines');
  assert.throws(() => simOptions(new URLSearchParams('al=101')));
});

import { offerOf, computeOffers, ethosOf, applyEquivalents, ETHOS_DEFAULTS } from '../src/atom.mjs';
import { lab, dE, finishFamily, handleKind } from '../src/equiv.mjs';
test('stock and offer: one stock list, and each brand offers from it by its ethos (PD, 29 Nov 2026: "build the split")', { skip: !fs.existsSync(FA) || !fs.existsSync(FC) }, () => {
  const r = JSON.parse(fs.readFileSync(FA, 'utf8')), all = Object.values(r.items).flat();
  assert.deepEqual(r.tierLines.ethos, { HL: { wide: [], ownB: false }, DC: { wide: ['shades', 'prelam', 'handles'], ownB: true } }, 'HomeLane tight; DesignCafe wider in finishes and handles, its own B too');
  assert.ok(all.every((x) => ['HL', 'DC'].every((b) => [null, 'default', 'request'].includes(x.offer?.[b] ?? null))), 'every item: by default, on request or not offered');
  assert.ok(all.filter((x) => x.call === 'Merge' || x.tier.cat === 'C').every((x) => !x.offer.HL && !x.offer.DC), 'C and merged items are not offered');
  assert.ok(all.filter((x) => x.call !== 'Merge' && x.tier.cat !== 'C').every((x) => x.offer.HL && x.offer.DC), 'everything in stock is offered by both brands, by default or on request');
  const sh = r.items.shades.filter((x) => x.call !== 'Merge');
  assert.ok(sh.filter((x) => x.offer.HL === 'default').every((x) => x.tier.by.HL?.c === 'A'), 'HomeLane shows its own A laminates by default, nothing else');
  assert.ok(sh.filter((x) => x.tier.cat === 'A').every((x) => x.offer.DC === 'default'), 'DesignCafe shows every stocked A laminate by default');
  assert.ok(sh.filter((x) => x.offer.DC === 'default').length > 2 * sh.filter((x) => x.offer.HL === 'default').length, 'DesignCafe\'s default range of laminates is more than twice HomeLane\'s');
  const hw = r.items.hardware.filter((x) => x.call !== 'Merge');
  assert.ok(hw.filter((x) => x.offer.DC === 'default').every((x) => x.tier.by.DC?.c === 'A'), 'outside its wider kinds DesignCafe shows its own A, as HomeLane does');
  // an item only HomeLane chose, in stock A: DesignCafe shows it by default in a wider kind, on request elsewhere
  const x = { area: 'shades', tier: { by: { HL: { c: 'A' } } } }, E = ethosOf({});
  assert.deepEqual([offerOf(x, 'HL', 'A', E), offerOf(x, 'DC', 'A', E), offerOf({ ...x, area: 'hardware' }, 'DC', 'A', E), offerOf(x, 'DC', 'C', E)], ['default', 'default', 'request', null]);
  const y = { area: 'handles', tier: { by: { DC: { c: 'B' } } } };
  assert.deepEqual([offerOf(y, 'DC', 'B', E), offerOf(y, 'DC', 'B', ethosOf({ ownBDC: false })), offerOf(y, 'HL', 'B', E)], ['default', 'request', 'request'], 'its own B by default only where its ethos says so');
  // an edge band is offered as widely as the colour it edges
  const eb = r.items.edgebands.filter((e) => e.call !== 'Merge' && (e.colours ?? []).some((k) => r.items.shades.find((s2) => s2.key === k)?.offer?.DC === 'default'));
  assert.ok(eb.length && eb.every((e) => e.offer.DC === 'default'), 'the edge band of a colour DesignCafe shows by default is in its default range too');
});

test('same look, another maker: proposed pairs, merged only when a person says so (PD, 29 Nov 2026)', { skip: !fs.existsSync(FA) || !fs.existsSync(FC) }, async () => {
  const r = JSON.parse(fs.readFileSync(FA, 'utf8'));
  assert.ok(r.equiv.shades.length > 5 && r.equiv.handles.length > 50, 'pairs proposed for laminates and handles');
  for (const k of ['shades', 'handles']) assert.ok(r.equiv[k].every((p) => ['strong', 'likely'].includes(p.level) && p.why.length && p.a !== p.b), `${k}: each pair says how sure and why`);
  const byKey = new Map(r.items.shades.map((x) => [x.key, x]));
  assert.ok(r.equiv.shades.every((p) => (byKey.get(p.a).depth?.HL?.q ?? 0) > 0 && !(byKey.get(p.b).depth?.HL?.q) && (byKey.get(p.b).depth?.DC?.q ?? 0) > 0), 'a pair is one item only HomeLane chose against one only DesignCafe chose');
  assert.ok(!Object.values(r.items).flat().some((x) => x.rule === 'D1'), 'nothing merges on the platform\'s word alone');
  assert.ok(dE(lab('#ffffff'), lab('#fefefe')) < 1 && dE(lab('#ffffff'), lab('#000000')) > 90, 'colour distance in Lab');
  assert.deepEqual([finishFamily('PVD Rose Gold Matt'), finishFamily('Black Matt'), finishFamily('Anodised Silver'), handleKind('Tunes KN-90582 Knob', {}), handleKind('G profile 3m', {})], ['rose gold', 'black', 'aluminium', 'knob', 'profile']);
  // a person says the first pair is the same: the one fewer homes chose merges into the other, its quantity with it
  const { relabel } = await import('../src/atom.mjs'), { load } = await import('../src/simulate.mjs');
  const rec = JSON.parse(fs.readFileSync(FA, 'utf8')), p = rec.equiv.shades[0];
  relabel(rec, {}, load(), null, [{ area: 'shades', a: p.a, b: p.b }]);
  const [a, b] = [p.a, p.b].map((k) => rec.items.shades.find((x) => x.key === k)), h = (x) => (x.homes.HL ?? 0) + (x.homes.DC ?? 0), [keep, gone] = h(a) >= h(b) ? [a, b] : [b, a];
  assert.equal(gone.call, 'Merge'); assert.equal(gone.rule, 'D1'); assert.equal(gone.intoKey, keep.key);
  assert.equal(rec.equivApplied, 1);
  assert.ok(keep.tier.by.HL && keep.tier.by.DC && keep.offer.HL && keep.offer.DC, 'the one that stays carries both brands\' need and both offer it');
  const s2 = applySettings({}, { cat: 'equiv', equivalents: { pairs: [`shades~${p.a}~${p.b}`], value: 'same' } });
  assert.equal(s2.equivalents[`shades~${p.a}~${p.b}`].value, 'same');
  assert.throws(() => applySettings({}, { cat: 'equiv', equivalents: { pairs: ['boards~a~b'], value: 'same' } }));
  assert.throws(() => applySettings({}, { cat: 'equiv', equivalents: { pairs: [`shades~${p.a}~${p.b}`], value: 'maybe' } }));
  const o = simOptions(new URLSearchParams('dw=shades,handles&db=0&hw=handles&hb=1'));
  assert.deepEqual([o.wideDC, o.ownBDC, o.wideHL, o.ownBHL], [['shades', 'handles'], false, ['handles'], true], 'the leaders can try each brand\'s range');
  assert.throws(() => simOptions(new URLSearchParams('dw=sofas')));
});

test('the module system for each brand: structures, inner sets and facades in A, B or C (PD, 29 Nov 2026)', { skip: !fs.existsSync(FC) }, async () => {
  const { kit, KIT_DEFAULTS, kitBrandTiers } = await import('../src/kit.mjs');
  const r = kit(KIT_DEFAULTS), t = kitBrandTiers(r, { aLine: 0.95 });
  for (const set of ['kitchen', 'wardrobes', 'other']) for (const ty of ['structure', 'inner', 'facade']) {
    const ps = t[set][ty];
    assert.ok(ps.every((x) => ['HL', 'DC'].every((b) => (x.c[b] === null) === !(x.pieces[b] > 0))), `${set} ${ty}: a brand has a category for exactly the parts its cabinets used`);
    assert.ok(ps.filter((x) => !x.inKit).every((x) => !['A', 'B'].includes(x.c.HL) && !['A', 'B'].includes(x.c.DC)), `${set} ${ty}: a part outside the kit is C for both`);
    for (const b of ['HL', 'DC']) { const used = ps.filter((x) => x.c[b]), a = used.filter((x) => x.c[b] === 'A'); if (used.length) assert.ok(a.length && a.length <= used.filter((x) => x.inKit).length, `${set} ${ty} ${b}: A is a part of the kit`); }
  }
  const s = t.kitchen.structure.filter((x) => x.c.HL === 'A' && x.c.DC === 'A');
  assert.ok(s.length > 10, 'one kit: many kitchen structures are A for both brands');
  assert.ok(t.kitchen.structure.filter((x) => x.presets.length).every((x) => x.inKit), 'presets sit only on structures in the kit');
});

test('presets are called configurations wherever people read them', async () => {
  const { KIT_RULES } = await import('../src/kit.mjs');
  const text = KIT_RULES.map((r) => `${r.t} ${r.say}`).join(' ');
  assert.ok(/configuration/.test(text) && !/\bpresets?\b/i.test(text), 'the kit rules say configuration, not preset');
  assert.equal(KIT_RULES.find((r) => r.id === 'K2').key, 'preset', 'the rule keys stay as they were, so saved calls still match');
});

// The studio's own rules: which looks an item has, that nothing priced leaves V2 for the studio, and that any bed can be
// dressed (offline: no V2, no Claude).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getGenerator } from '../geometry/index.ts';
import { looksOf } from '../src/server.ts';
import { dressBed, frameColour, isBed, paletteFor } from '../real/beds/dress.ts';

const row = (o: object) => ({ sku_id: 's', version_id: 'v', code: 'C', name: 'N', category_code: 'x', generator_key: null, route: 'none', status: 'none', why: '', model: null, ...o });

test('the studio makes beds only, in the real look (PD, 18 Nov 2026: "keep the models that we are creating right now and nothing else")', () => {
  assert.deepEqual(looksOf(row({ route: 'designed', generator_key: 'furniture.hlBed@1' })), ['real']);
  assert.deepEqual(looksOf(row({ route: 'designed', generator_key: 'furniture.bedRecipe@1' })), ['real']);
  assert.deepEqual(looksOf(row({ route: 'designed', generator_key: 'furniture.hlSofa@1' })), []);
  assert.deepEqual(looksOf(row({ route: 'modular', generator_key: 'nucleus.module@1' })), []);
  assert.ok(isBed('furniture.bedRecipe@1') && !isBed('furniture.hlSofa@1'));
});
test('the studio keeps no price, cost or margin of an item it reads from V2', () => {
  const src = fs.readFileSync(path.join(import.meta.dirname, '../src/v2.ts'), 'utf8');
  assert.match(src, /cost\|price\|margin\|mrp\|rate\|bill/);
  assert.doesNotMatch(src, /\/api\/(prices|costs|versions\/[^`']*\/check)/);
});
test('any bed is dressed: a made bed with its bedding, in metres, with real fabric sheen', () => {
  const g = getGenerator('furniture.hlBed@1');
  assert.ok(g, 'the bed design type');
  const params = (g!.parameters ?? []).map((p: { key: string; default_value: unknown }) => ({ key: p.key, default_value: p.default_value }));
  const version = { generator_key: 'furniture.hlBed@1', parameters: params, slots: [], width_mm: 1560, depth_mm: 2065, height_mm: 350 };
  const { glb, rules } = dressBed(version, 'TEST-BED', 'A test queen bed', paletteFor(frameColour(version)));
  const musts = rules.filter((x) => x.severity === 'must' && !x.ok && !(x.id.startsWith('bed.fabric') || x.id === 'bed.frame.fabric' || x.id === 'bed.mattress.sheet' || x.id === 'bed.pillow.shape'));
  assert.deepEqual(musts.map((x) => `${x.id}: ${x.what}`), [], 'every structural must holds (fabric rules need the scans)');
  assert.equal(Buffer.from(glb).readUInt32LE(0), 0x46546c67, 'a GLB');
  const json = JSON.parse(Buffer.from(glb).subarray(20, 20 + Buffer.from(glb).readUInt32LE(12)).toString());
  const names = json.nodes.map((n: { name: string }) => n.name);
  for (const want of ['Mattress in its fitted sheet', 'Comforter', 'Pillow 1', 'Cushion 1']) assert.ok(names.includes(want), want);
  assert.ok(json.extensionsUsed.includes('KHR_materials_sheen'));
});

// ---- the bed rulebook (real/beds/rules.ts) ----
import { BED_RULES_VERSION, checkBed, RULES, type BedFacts } from '../real/beds/rules.ts';
import { bedRulesDoc, DOC } from '../real/beds/doc.ts';

test('docs/bed-rules.md is the rulebook as it stands (npm run rules:doc)', () => {
  assert.equal(fs.readFileSync(DOC, 'utf8'), bedRulesDoc());
});
test('every rule is checked, once, and a bed that breaks a must fails it', () => {
  assert.equal(new Set(RULES.map((r) => r.id)).size, RULES.length, 'rule ids unique');
  const ok: BedFacts = {
    rules: BED_RULES_VERSION, code: 'T', double: true, kids: false, floorY: 0,
    frame: { fromV2: true, restyled: false, upholstery: ['velour_velvet'], platformW: 1520, platformD: 1980 },
    mattress: { w: 1520, d: 1980, thick: 202, fabric: 'stretch_poplin', colour: '#e3dacb' },
    comforter: { clearOfFrame: 8, drop: 240, hemAboveFloor: 160, turnDownAt: 0.3, quiltMm: 260, colour: '#cdbca2', printed: false, fabric: 'terlenka' },
    pillows: [0, 1].map(() => ({ w: 700, h: 400, t: 180, lean: 66, pipingOnSeam: true, creases: true, hollow: true, fabric: 'stretch_poplin', colour: '#e8dfd0' })),
    cushions: [{ w: 460, fabric: 'velour_velvet', colour: '#8e4a2b' }, { w: 460, fabric: 'velour_velvet', colour: '#b1822f' }, { w: 380, fabric: 'curly_teddy_natural', colour: '#8e4a2b' }],
    throw: { fromFoot: 620, depth: 440, overComforter: true, fabric: 'chunky knit (generated)' },
    fabrics: [{ part: 'Frame headboard', scan: 'velour_velvet', tileMm: 284, scanMm: 284, sheen: true }, { part: 'Pillow 1', scan: 'stretch_poplin', tileMm: 291, scanMm: 291, sheen: true }],
    shading: { baked: true, smoothed: true }, triangles: 400_000, bytes: 30e6, styling: true,
  };
  const all = checkBed(ok, '#3a2a20');
  assert.equal(all.length, RULES.length);
  assert.deepEqual(all.filter((x) => !x.ok).map((x) => `${x.id}: ${x.what}`), []);
  const broken = checkBed({ ...ok, comforter: { ...ok.comforter, clearOfFrame: 0 }, pillows: ok.pillows.slice(0, 1), mattress: { ...ok.mattress, colour: '#ffffff' } }, '#3a2a20');
  assert.deepEqual(broken.filter((x) => !x.ok).map((x) => x.id).sort(), ['bed.comforter.clear', 'bed.mattress.sheet', 'bed.pillow.count']);
});
test('the dressing takes its numbers from the rulebook, never its own copies', () => {
  const src = fs.readFileSync(path.join(import.meta.dirname, '../real/beds/dress.ts'), 'utf8');
  assert.match(src, /from '\.\/rules\.ts'/);
  for (const old of ['240 : 200', '230 : 260', '520 : 620', '[mw, 202, md]', 'w: 460', 'w: 380']) assert.ok(!src.includes(old), `dress.ts has its own ${old}`);
});

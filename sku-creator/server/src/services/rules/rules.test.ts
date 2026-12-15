// Guardrails for the no-AI rules. Run: npm test -w server
// The parser must apply what it is sure of and hand everything else to Claude:
// a message it half-understands must come back not understood.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getGenerator, type Parameter, type SkuKind } from '@sku/core';
import { parseChatEdits, parseVariants, type EditTarget } from './chatEdits.js';
import { skuStatus } from './status.js';
import { numberStated, phraseStated } from './verify.js';

const SHADES = [
  { code: 'prelam-frosty-white', name: 'Frosty White' },
  { code: 'lam-walnut', name: 'Walnut' },
  { code: 'prelam-walnut', name: 'Walnut' },
  { code: 'fabric-charcoal', name: 'Charcoal' },
];

function target(generator: string, kind: SkuKind, codes = ['MOD-GPB', 'MOD-GPT']): EditTarget {
  const g = getGenerator(generator)!;
  return { kind, parameters: structuredClone(g.params) as Parameter[], slots: g.slots.map((s) => ({ slot_key: s.slot_key, label: s.label })), shades: SHADES, codes };
}
const base = () => target('modular.baseUnit@1', 'parametric');
const tall = () => target('modular.tallUnit@1', 'parametric');
const sofa = () => target('proxy.sofa@1', 'fixed', ['LF-TIA']);

const params = (r: ReturnType<typeof parseChatEdits>) => Object.fromEntries(r.params.map((p) => [p.key, p.value]));
const values = (r: ReturnType<typeof parseChatEdits>) => Object.fromEntries(r.values.map((v) => [v.field_path, v.value]));

test('sizes on a module go to its parameters', () => {
  const r = parseChatEdits('make the width 900, depth 600', base());
  assert.ok(r.understood);
  assert.deepEqual(params(r), { width_mm: '900', depth_mm: '600' });
});

test('cm converts to mm', () => {
  assert.deepEqual(params(parseChatEdits('width is 90 cm', base())), { width_mm: '900' });
});

test('"height" on a base unit is not guessed as carcass height', () => {
  const r = parseChatEdits('height 720', base());
  assert.equal(r.understood, false);
});

test('a parameter by its own name', () => {
  assert.deepEqual(params(parseChatEdits('carcass height 720', base())), { carcass_height_mm: '720' });
  assert.deepEqual(params(parseChatEdits('plinth: 100mm', base())), { plinth_mm: '100' });
  assert.deepEqual(params(parseChatEdits('niche height to 600', tall())), { niche_height_mm: '600' });
});

test('counts', () => {
  assert.deepEqual(params(parseChatEdits('3 drawers', base())), { drawer_count: '3' });
  assert.deepEqual(params(parseChatEdits('2 drawers', tall())), { drawer_count: '2' });
  assert.deepEqual(params(parseChatEdits('3-seater', sofa())), { seats: '3' });
});

test('options by label, value or synonym', () => {
  assert.deepEqual(params(parseChatEdits('bar handle', base())), { handle: 'bar' });
  assert.deepEqual(params(parseChatEdits('handleless', base())), { handle: 'gola' });
  assert.deepEqual(params(parseChatEdits('G-profile handle', base())), { handle: 'gola' });
  assert.deepEqual(params(parseChatEdits('drawer over shutters', base())), { front: 'drawer_shutter' });
  assert.deepEqual(params(parseChatEdits('rolled arms', sofa())), { arm_style: 'rolled' });
  assert.deepEqual(params(parseChatEdits('no worktop', base())), { worktop: 'false' });
});

test('prices and rates', () => {
  assert.deepEqual(values(parseChatEdits('MRP ₹98,000', sofa())), { 'pricing.mrp': '98000' });
  assert.deepEqual(values(parseChatEdits('price 1,25,000', sofa())), { 'pricing.mrp': '125000' });
  assert.deepEqual(values(parseChatEdits('price 65k', sofa())), { 'pricing.mrp': '65000' });
  assert.deepEqual(values(parseChatEdits('rate ₹1,800 per rft', base())), { 'pricing.rate_per_rft': '1800' });
  assert.deepEqual(values(parseChatEdits('₹95/sqft', base())), { 'pricing.rate_per_sqft': '95' });
});

test('a bare number is not a price', () => {
  assert.equal(parseChatEdits('98000', sofa()).understood, false);
});

test('W x D x H on a loose item', () => {
  assert.deepEqual(values(parseChatEdits('2100 x 900 x 820 mm', sofa())), { width_mm: '2100', depth_mm: '900', height_mm: '820' });
});

test('finishes, and a shade name two finishes share is left to Claude', () => {
  const r = parseChatEdits('shutters in Frosty White', base());
  assert.deepEqual(r.finishes, [{ slot_key: 'shutter', shade_code: 'prelam-frosty-white', quote: 'shutters in Frosty White' }]);
  assert.equal(parseChatEdits('carcass in walnut', base()).understood, false);
});

test('a SKU of the chat named by code', () => {
  const r = parseChatEdits('MOD-GPT: width 750', tall());
  assert.equal(r.sku_code, 'MOD-GPT');
  assert.deepEqual(params(r), { width_mm: '750' });
});

test('a longer code is not mistaken for its prefix', () => {
  const r = parseChatEdits('MOD-KBU-900: 3 drawers', target('modular.baseUnit@1', 'parametric', ['MOD-KBU', 'MOD-KBU-900']));
  assert.equal(r.sku_code, 'MOD-KBU-900');
  assert.ok(r.understood);
});

test('anything the rules do not understand goes to Claude whole', () => {
  for (const m of [
    'lets do Base Unit',
    'Can you do the tall unit next?',
    'width 900 and make it look like the photo',
    'You can use the dimensions you have found. The rate, you can leave blank for now.',
    'what is missing?',
    'Next: a built-in oven, 595 x 560 x 595 mm',
  ]) assert.equal(parseChatEdits(m, base()).understood, false, m);
});

test('width variants', () => {
  assert.deepEqual(parseVariants('make 450 and 900 wide versions')?.widths, [450, 900]);
  assert.deepEqual(parseVariants('same in 600, 800 and 900')?.widths, [600, 800, 900]);
  assert.equal(parseVariants('width 900, same depth'), null);
  assert.equal(parseVariants('make it 800 wide'), null);
  assert.ok(parseChatEdits('also make 450 and 600 versions', base()).variants);
});

test('status separates file values, your values and template defaults', () => {
  const p = structuredClone(getGenerator('modular.tallUnit@1')!.params) as Parameter[];
  const s = skuStatus({
    sku: { code: 'MOD-GPT', name: 'Tall unit', kind: 'parametric' },
    version: {
      parameters: p,
      evidence: [
        { field_path: 'param.handle', value: 'gola', reference_id: 'ref-1', method: 'ai_extracted' },
        { field_path: 'param.width_mm', value: 600, reference_id: null, method: 'manual', confirmed_by: 'pd' },
        { field_path: 'height_mm', value: 2100, method: 'derived' },
      ],
    },
    validation: [{ level: 'error', code: 'E_PRICE', field: 'pricing', message: 'Add a rate' }],
  });
  assert.deepEqual(s.from_files, ['Handle gola']);
  assert.deepEqual(s.from_you, ['Width 600']);
  assert.ok(s.defaults.includes('Height 2100'));
  assert.ok(!s.defaults.some((d) => d.startsWith('Width')));
  assert.equal(s.to_confirm, 1);
  assert.deepEqual(s.to_fix, ['Add a rate']);
});

test('a value cited to a PDF must be in its text', () => {
  const pdf = { pages: ['G profile kitchen', 'Installation Detail Base 2 drawer unit 100mm reaper Step 2: 18mm thick', '160 390 541 600'] };
  assert.ok(numberStated(pdf, 600, 'p.3'));
  assert.ok(numberStated(pdf, 18, ''));
  assert.equal(numberStated(pdf, 720, ''), false);
  assert.equal(numberStated(pdf, 600, 'p.2'), false, 'on the wrong page');
  assert.ok(phraseStated(pdf, ['Handleless (G-profile / Gola)', 'G-profile']));
  assert.equal(phraseStated(pdf, ['Frosty White']), false);
  assert.ok(phraseStated(pdf, ['Drawers']), 'plural of a stated word');
  assert.ok(phraseStated(pdf, ['Drawer over shutters', 'drawer_shutter']) === false, 'shutter is not in this text');
});

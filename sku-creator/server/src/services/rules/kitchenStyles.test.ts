// Kitchen styles (packages/core/src/kitchenStyles.ts) and the styles taken from homelane.com designs
// (catalogues/kitchen-styles-homelane-com-2026-10.json). No database.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { canvasStyle, COUNTER_LINE_PER_RFT, finishesNotOffered, marbleBallpark, MARKET_RATES, STYLE_MOODS, styleProblems, styleShade, type KitchenStyle, type StyleShade } from '@sku/core';

const shades: StyleShade[] = [
  { code: 'laminate-a', finish_code: 'laminate', name: 'A', status: 'current' },
  { code: 'high-gloss-b', finish_code: 'high-gloss', name: 'B', status: 'current' },
  { code: 'stone-c', finish_code: 'stone', name: 'C', status: 'current' },
  { code: 'laminate-old', finish_code: 'laminate', name: 'Old', status: 'discontinued' },
];
const style = (over: Partial<KitchenStyle> = {}): KitchenStyle => ({
  code: 'x', name: 'X', description: '', base_shade: 'high-gloss-b', wall_shade: 'laminate-a', counter_shade: 'stone-c', handles: 'handleless',
  open_shelves: false, glass_shelves: false, moods: ['bold'], source_title: 'A HomeLane design', source_url: 'https://www.homelane.com/x', ...over,
});

test('lofts follow the wall units and tall units the base units, unless the style says', () => {
  const s = style();
  assert.equal(styleShade(s, 'loft'), 'laminate-a');
  assert.equal(styleShade(s, 'tall'), 'high-gloss-b');
  assert.equal(styleShade(style({ tall_shade: 'laminate-a' }), 'tall'), 'laminate-a');
  assert.equal(styleShade(s, 'accent'), null);
});

test('a style is refused a shade that is unknown, retired or in the wrong place, and needs a source and a mood', () => {
  assert.deepEqual(styleProblems(style(), shades), []);
  assert.match(styleProblems(style({ base_shade: 'nope' }), shades).join(), /Base units: no shade nope/);
  assert.match(styleProblems(style({ wall_shade: 'laminate-old' }), shades).join(), /discontinued/);
  assert.match(styleProblems(style({ base_shade: 'stone-c' }), shades).join(), /Base units: C is stone/);
  assert.match(styleProblems(style({ counter_shade: 'laminate-a' }), shades).join(), /Counter: A is laminate, not stone/);
  assert.match(styleProblems(style({ source_url: '' }), shades).join(), /No source/);
  assert.match(styleProblems(style({ moods: [] }), shades).join(), /No moods/);
});

test('a glossy style says kitchen units don\'t offer high-gloss on their shutters yet', () => {
  assert.deepEqual(finishesNotOffered(style(), shades, ['acrylic', 'laminate', 'pu']), ['high-gloss']);
  assert.deepEqual(finishesNotOffered(style({ base_shade: 'laminate-a' }), shades, ['acrylic', 'laminate', 'pu']), []);
});

test('the homelane.com styles: every shade is there and in its place, each new shade says where it is from, each style cites its design', () => {
  const file = path.resolve(import.meta.dirname, '../../../../catalogues/kitchen-styles-homelane-com-2026-10.json');
  const doc = JSON.parse(fs.readFileSync(file, 'utf8')) as { shades: (StyleShade & { preview_hex: string; source: string; source_url: string })[]; styles: KitchenStyle[] };
  const known: StyleShade[] = [...doc.shades, { code: 'stone-black-granite', finish_code: 'stone' }, { code: 'stone-white-quartz', finish_code: 'stone' }];
  assert.equal(doc.styles.length, 20);
  for (const sh of doc.shades) {
    assert.match(sh.source, /homelane\.com designs \(code pending\)/, sh.code);
    assert.match(sh.source_url, /^https:\/\/www\.homelane\.com\/interior-design\/modular-kitchen-design\/.+-cid-HLKT\d+$/, sh.code);
    assert.match(sh.preview_hex, /^#[0-9a-f]{6}$/, sh.code);
    assert.ok(sh.code.startsWith(`${sh.finish_code}-`), `${sh.code} is named after its finish`);
  }
  const used = new Set<string>();
  for (const s of doc.styles) {
    assert.deepEqual(styleProblems(s, known), [], s.code);
    assert.ok(s.source_ref && s.source_url.endsWith(`-cid-${s.source_ref}`), `${s.code} cites its design`);
    assert.ok(s.moods.every((m) => STYLE_MOODS.includes(m)), s.code);
    for (const k of ['base_shade', 'wall_shade', 'loft_shade', 'tall_shade', 'accent_shade', 'counter_shade'] as const) if (s[k]) used.add(s[k]!);
  }
  assert.deepEqual(doc.shades.filter((sh) => !used.has(sh.code)).map((sh) => sh.code), [], 'every new shade is used by a style');
});

test('SpaceCraft gets colours only (no handles), and a marble counter with its ballpark price', () => {
  const sh: Record<string, StyleShade> = {
    'laminate-a': { code: 'laminate-a', finish_code: 'laminate', name: 'A', preview_hex: '#eeeeee', source: 'homelane.com designs (code pending)' },
    'high-gloss-b': { code: 'high-gloss-b', finish_code: 'high-gloss', name: 'B', preview_hex: '#111111' },
    'stone-white-marble': { code: 'stone-white-marble', finish_code: 'stone', name: 'White Marble', preview_hex: '#eeebe6' },
    'stone-black-granite': { code: 'stone-black-granite', finish_code: 'stone', name: 'Black Granite', preview_hex: '#2a2a2c' },
  };
  const c = canvasStyle(style({ counter_shade: 'stone-white-marble' }), sh);
  assert.ok(!('handles' in c), 'a style does not say handles or Gola');
  assert.deepEqual([c.base?.gloss, c.wall?.gloss, c.wall?.code_pending, c.loft?.code, c.tall?.code], [true, false, true, 'laminate-a', 'high-gloss-b']);
  assert.equal(c.counter?.stone, 'marble');
  assert.equal(c.counter?.ballpark?.counter_per_rft.typical, marbleBallpark('white').counter_per_rft.typical);
  const g = canvasStyle(style({ counter_shade: 'stone-black-granite' }), sh);
  assert.equal(g.counter?.stone, 'granite');
  assert.equal(g.counter?.ballpark, undefined, 'granite keeps the counter line as it is');
});

test('marble ballpark: the counter line scaled by the slab price against granite, the wall at 1.6-2.1 times the slab', () => {
  const st = MARKET_RATES.stone!, g = st['granite-black'].typical;
  for (const [kind, key] of [['white', 'marble-white'], ['black', 'marble-black']] as const) {
    const b = marbleBallpark(kind), m = st[key];
    assert.equal(b.counter_per_rft.typical, Math.round((COUNTER_LINE_PER_RFT * m.typical) / g / 10) * 10, kind);
    assert.equal(b.wall_per_sqft.typical, Math.round((m.typical * 1.85) / 10) * 10, kind);
    assert.ok(b.counter_per_rft.low < b.counter_per_rft.typical && b.counter_per_rft.typical < b.counter_per_rft.high, kind);
    assert.ok(b.sources.length >= 2 && b.sources.every((u) => /^https:\/\//.test(u)), kind);
    assert.match(b.basis, /not HomeLane rate-card prices/);
  }
  assert.ok(marbleBallpark('black').counter_per_rft.typical > marbleBallpark('white').counter_per_rft.typical);
});

test('wardrobe styles: the loft follows the shutters, a layout needs its second colour, glass and mirror are flagged', () => {
  const sh: StyleShade[] = [
    { code: 'laminate-a', finish_code: 'laminate', name: 'A', status: 'current' },
    { code: 'mirror-m', finish_code: 'mirror', name: 'Mirror', status: 'current' },
    { code: 'glass-g', finish_code: 'glass', name: 'Glass', status: 'current' },
    { code: 'metal-k', finish_code: 'metal', name: 'Black', status: 'current' },
  ];
  const w = style({ room: 'wardrobe', base_shade: 'glass-g', wall_shade: null, insert_shade: 'mirror-m', profile_shade: 'metal-k', counter_shade: null, pattern: 'plain' });
  assert.deepEqual(styleProblems(w, sh), []);
  assert.equal(styleShade(w, 'loft'), 'glass-g');
  assert.equal(styleShade(w, 'base'), null, 'a wardrobe has no base units');
  assert.match(styleProblems({ ...w, pattern: 'band' }, sh).join(), /band layout needs a second colour/);
  assert.match(styleProblems({ ...w, profile_shade: 'laminate-a' }, sh).join(), /Profile and frame: A is laminate, not metal/);
  assert.deepEqual(finishesNotOffered(w, sh, ['acrylic', 'laminate', 'pu']).sort(), ['glass', 'mirror']);
  const c = canvasStyle(w, Object.fromEntries(sh.map((x) => [x.code, x])));
  assert.equal(c.room, 'wardrobe');
  assert.equal(c.id, 'ws_x');
  assert.equal(c.pattern, 'plain');
  assert.deepEqual([c.shutter?.glass, c.insert?.mirror, c.profile?.finish, c.loft?.code, c.second], [true, true, 'metal', 'glass-g', null]);
  assert.ok(!('base' in c) && !('counter' in c), 'only a wardrobe\'s places');
});

test('the homelane.com wardrobe styles: shades in their places, new shades sourced and used, each style cites its design', () => {
  const read = (f: string) => JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../../../../catalogues', f), 'utf8')) as {
    shades: (StyleShade & { preview_hex: string; source: string; source_url: string })[]; styles: KitchenStyle[] };
  const kitchen = read('kitchen-styles-homelane-com-2026-10.json'), doc = read('wardrobe-styles-homelane-com-2026-10.json');
  const existing: StyleShade[] = [
    ...kitchen.shades,
    ...['mirror-plain-mirror:mirror', 'glass-tinted-glass:glass', 'metal-matte-black:metal', 'metal-brushed-steel:metal', 'laminate-mahogany:laminate']
      .map((x) => ({ code: x.split(':')[0], finish_code: x.split(':')[1] })),
  ];
  const known = [...doc.shades, ...existing];
  assert.equal(doc.styles.length, 19);
  for (const sh of doc.shades) {
    assert.match(sh.source, /homelane\.com designs \(code pending\)/, sh.code);
    assert.match(sh.source_url, /^https:\/\/www\.homelane\.com\/interior-design\/wardrobe-design\/.+-cid-HLKT\d+$/, sh.code);
    assert.ok(sh.code.startsWith(`${sh.finish_code}-`), sh.code);
    assert.ok(!existing.some((x) => x.code === sh.code), `${sh.code} is new`);
  }
  const used = new Set<string>();
  for (const s of doc.styles) {
    assert.equal(s.room, 'wardrobe', s.code);
    assert.deepEqual(styleProblems(s, known), [], s.code);
    assert.ok(s.source_ref && s.source_url.endsWith(`-cid-${s.source_ref}`), s.code);
    for (const k of ['base_shade', 'wall_shade', 'loft_shade', 'accent_shade', 'insert_shade', 'profile_shade'] as const) if (s[k]) used.add(s[k]!);
  }
  assert.deepEqual(doc.shades.filter((sh) => !used.has(sh.code)).map((sh) => sh.code), [], 'every new shade is used');
});

test('shutter finishes cost by family: high-gloss as high-gloss, lacquered glass as lacquered glass, not clear float glass', async () => {
  const { finishFamily } = await import('@sku/core');
  assert.equal(finishFamily('Steel Blue (High Gloss)'), 'high-gloss');
  assert.equal(finishFamily('Ocean Blue Lacquered Glass (Glass)'), 'glass-lacquered');
  assert.equal(finishFamily('Planilaque White (Saint Gobain LG)'), 'glass-lacquered');
  assert.equal(finishFamily('Clear Glass (Glass)'), 'glass');
  assert.equal(finishFamily('Plain Mirror (Mirror)'), 'mirror');
  assert.ok(MARKET_RATES.finishes['glass-lacquered'] && MARKET_RATES.finishes['high-gloss'] && MARKET_RATES.finishes.mirror);
});

test('the homelane.com TV unit styles: shades in their places, new shades sourced and used, each style cites its design', () => {
  const read = (f: string) => JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../../../../catalogues', f), 'utf8')) as {
    shades: (StyleShade & { preview_hex: string; source: string; source_url: string })[]; styles: KitchenStyle[] };
  const before = [...read('kitchen-styles-homelane-com-2026-10.json').shades, ...read('wardrobe-styles-homelane-com-2026-10.json').shades,
    ...['glass-clear-glass:glass', 'metal-brushed-steel:metal'].map((x) => ({ code: x.split(':')[0], finish_code: x.split(':')[1] }))];
  const doc = read('tv-styles-homelane-com-2026-10.json');
  assert.equal(doc.styles.length, 17);
  for (const sh of doc.shades) {
    assert.match(sh.source, /homelane\.com designs \(code pending\)/, sh.code);
    assert.match(sh.source_url, /^https:\/\/www\.homelane\.com\/interior-design\/living-room-design\/.+-cid-HLKT\d+$/, sh.code);
    assert.ok(!before.some((x) => x.code === sh.code), `${sh.code} is new`);
  }
  const used = new Set<string>();
  for (const s of doc.styles) {
    assert.equal(s.room, 'tv', s.code);
    assert.deepEqual(styleProblems(s, [...doc.shades, ...before]), [], s.code);
    assert.ok(s.source_ref && s.source_url.endsWith(`-cid-${s.source_ref}`), s.code);
    for (const k of ['base_shade', 'wall_shade', 'tall_shade', 'accent_shade', 'insert_shade', 'profile_shade'] as const) if (s[k]) used.add(s[k]!);
  }
  assert.deepEqual(doc.shades.filter((sh) => !used.has(sh.code)).map((sh) => sh.code), []);
  const c = canvasStyle(doc.styles.find((s) => s.code === 'tv-calypso')!, Object.fromEntries([...doc.shades, ...before].map((x) => [x.code, x])));
  assert.equal(c.id, 'ts_tv_calypso');
  assert.deepEqual([c.base?.code, c.wall?.code, c.insert?.glass, c.profile?.finish], ['laminate-ash-grey', 'laminate-blonde-wood', true, 'metal']);
});

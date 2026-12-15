// The Core Finish Sheet as shades (services/coreFinish.ts, xlsx.ts) and the Next page's own files (catalogues/): codes
// are unique and from the sheet, discontinued shades never come in as current, a colour comes from HomeLane's image
// or a RAL code and never from a guess, an image whose file names another shade is not used, and the Townhall themes
// cite their decks.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { bmpAverage, codeColour, coreShades, matchImages, RAL_CLASSIC, ralDesignHex, type CoreShade } from '../coreFinish.js';
import { readXlsx } from '../xlsx.js';
import { canvasStyle, texMm, type KitchenStyle } from '@sku/core';

const ROOT = path.resolve(import.meta.dirname, '../../../..');
const SHEET = path.resolve(ROOT, '../../HLCatalog/HomeLane Designers_ Folder/1. HL- Design/Spacecraft-Pro/4. All Finishes-Colors - Carcass & Shutters/Core finish sheet _ Across.xlsx');
const haveSheet = fs.existsSync(SHEET);

const shade = (o: Partial<CoreShade>): CoreShade => ({
  code: 'cfs-x', finish_code: 'laminate', name: 'X', hl_code: null, erp_code: null, shade_no: null, vendor: null, family: null, surface: null,
  use_on: ['shutter'], status: 'current', availability: 'all_cities', colour: null, image: null, sheet: { tabs: [{ tab: 'Laminate', row: 2 }], status_text: '' }, ...o,
});

test('a RAL Design code turns into its colour; anything else gives none', () => {
  const hex = ralDesignHex('170 50 55')!;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  assert.ok(g > r && b > r, `170 50 55 is a turquoise, got ${hex}`);
  assert.equal(ralDesignHex('Absinthe'), null);
  assert.deepEqual(codeColour(shade({ finish_code: 'glass', shade_no: 'SG RAL 3003' })), { hex: RAL_CLASSIC[3003], from: 'ral', ref: 'RAL 3003' });
  assert.equal(codeColour(shade({ shade_no: '7254 SD' })), null, 'a vendor number names no colour standard');
});

test('an image whose file names another shade is a conflict, not a swatch; a shade number alone needs the names to agree', () => {
  const dusk = shade({ code: 'cfs-dusk', name: 'Dusk Decussate', hl_code: 'LW-SD-H-7234 VNW' });
  const rosa = shade({ code: 'cfs-rosa', name: 'Rosa Walnut', finish_code: 'prelam', hl_code: 'PLMDF-W-1133', shade_no: '1133' });
  const ruby = shade({ code: 'cfs-ruby', name: 'Ruby Red', finish_code: 'pu', hl_code: 'PU-18-Matt-T-3003', shade_no: '3003' });
  const r = matchImages([dusk, rosa, ruby], ['Laminates (Shutter Finishes)/Wooden SU /Heritage/Blaze Decussate_LW-SD-H-7234 VNW.jpg',
    'Prelam HGP/Action Tesa/PLHDHMR-S-1133_Pastel Orange.jpeg', 'PU Finish/PU_Ruby Red_diff.jpg']);
  assert.equal(dusk.image, null);
  assert.deepEqual(r.conflicts.map((c) => c.code), ['cfs-dusk']);
  assert.equal(rosa.image, null, 'shade number 1133 is another decor (Pastel Orange)');
  assert.equal(ruby.image, 'PU Finish/PU_Ruby Red_diff.jpg');
});

test('the average of a small BMP is its colour', () => {
  // 2 x 1, 24-bit, rows padded to 4 bytes: one pure red pixel, one pure blue
  const px = Buffer.from([0, 0, 255, 255, 0, 0, 0, 0]), head = Buffer.alloc(54);
  head.write('BM'); head.writeUInt32LE(54 + px.length, 2); head.writeUInt32LE(54, 10); head.writeUInt32LE(40, 14);
  head.writeInt32LE(2, 18); head.writeInt32LE(1, 22); head.writeUInt16LE(1, 26); head.writeUInt16LE(24, 28);
  assert.equal(bmpAverage(Buffer.concat([head, px])), '#bc00bc', 'red and blue average to purple in linear light');
});

test('the Core Finish Sheet reads in: unique codes, every current shade has a finish, no discontinued one current, PU once per colour and surface', { skip: !haveSheet && 'the Core Finish Sheet is not on this machine' }, () => {
  const shades = coreShades(readXlsx(SHEET));
  assert.ok(shades.length > 500, `${shades.length} shades`);
  assert.equal(new Set(shades.map((s) => s.code)).size, shades.length, 'codes are unique');
  assert.equal(new Set(shades.filter((s) => s.hl_code).map((s) => s.hl_code)).size, shades.filter((s) => s.hl_code).length, 'HL codes are unique');
  for (const s of shades) {
    assert.match(s.code, /^cfs-[a-z0-9-]+$/);
    assert.ok(['laminate', 'high-gloss', 'thermo-laminate', 'acrylic', 'membrane', 'pu', 'prelam', 'glass', 'mirror'].includes(s.finish_code), `${s.code}: ${s.finish_code}`);
    if (/^discontinued|temporarily discontinued|not available/i.test(s.sheet.status_text)) assert.equal(s.status, 'discontinued', `${s.code} is ${s.sheet.status_text}`);
  }
  const pu = shades.filter((s) => s.finish_code === 'pu' && s.sheet.tabs[0].tab === 'Pu Finish');
  assert.equal(new Set(pu.map((s) => `${s.name}|${s.surface}`)).size, pu.length, 'one PU shade per colour and surface, both thicknesses on it');
  for (const ral of new Set(shades.map((s) => /RAL\s*(\d{4})/.exec(s.shade_no ?? '')?.[1]).filter(Boolean))) assert.ok(RAL_CLASSIC[ral!], `RAL ${ral} has a colour`);
});

test('the Townhall themes each cite a deck and find something; the quote file reads', () => {
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalogues/direction-townhalls-2026.json'), 'utf8')) as { themes: { id: string; decks: unknown[]; words?: string[]; finishes?: string[]; shades?: string[]; says: string }[] };
  assert.equal(new Set(doc.themes.map((t) => t.id)).size, doc.themes.length);
  for (const t of doc.themes) {
    assert.ok(t.decks.length && t.says.length > 20, `${t.id} cites its deck`);
    assert.ok((t.words?.length ?? 0) + (t.finishes?.length ?? 0) + (t.shades?.length ?? 0) > 0, `${t.id} has something to match`);
    assert.ok(!/[–—]/.test(t.says), `${t.id}: no em or en dashes`);
  }
  // (the Next page's readers open the database, so the quote file is checked here as it is read: a header and module lines)
  const lines = fs.readFileSync(path.join(ROOT, 'catalogues/quote-prices-2026-04.csv'), 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('"#'));
  assert.match(lines[0], /module_code,module_name,module_class.*unit_price_inr/);
  assert.ok(lines.length > 400, `${lines.length} lines`);
});

test('a style colour given its sheet code carries the sheet shade\'s image to SpaceCraft, at a sheet\'s width when the image is one', () => {
  assert.equal(texMm([512, 1024]), 1220, 'a 1 : 2 image is a whole laminate sheet');
  assert.equal(texMm([1024, 1024]), 600);
  assert.equal(texMm(null), 600);
  const style = { code: 'x', name: 'X', room: 'kitchen', base_shade: 'laminate-blonde-wood', wall_shade: 'laminate-champagne', handles: 'handleless', moods: [],
    open_shelves: false, glass_shelves: false, source_title: 't', source_url: 'https://www.homelane.com' } as unknown as KitchenStyle;
  const out = canvasStyle(style, {
    'laminate-blonde-wood': { code: 'laminate-blonde-wood', finish_code: 'laminate', name: 'Straight Pine', preview_hex: '#9c8162', hl_code: 'LW-SU-S-7254SD', tex: 'ab/cd.jpg', tex_px: [512, 1024] },
    'laminate-champagne': { code: 'laminate-champagne', finish_code: 'laminate', name: 'Champagne', preview_hex: '#ede2c3', source: 'homelane.com designs (code pending)' },
  }) as unknown as Record<string, { tex?: string; tex_mm?: number; hl_code?: string; code_pending: boolean }>;
  assert.deepEqual([out.base.tex, out.base.tex_mm, out.base.hl_code, out.base.code_pending], ['ab/cd.jpg', 1220, 'LW-SU-S-7254SD', false]);
  assert.equal(out.wall.tex, undefined, 'a colour with no sheet code carries no image');
  assert.equal(out.wall.code_pending, true);
});

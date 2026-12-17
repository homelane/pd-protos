// Reads the Core Finish Sheet and HomeLane's finish images into SKU Creator's shades (asked for by PD, 17 Oct 2026:
// "a core finish board ... so that we can use that to construct other elements also in the future").
// Every shade on the sheet comes in with its codes, surface, status and the sheet's other columns; a discontinued
// one is kept as discontinued (never offered). Its swatch: HomeLane's own finish image (made a 1024 px JPEG texture,
// its average colour the preview colour), else the colour its RAL code stands for, else none (the board says it
// needs a swatch). The record of what was read goes to catalogues/core-finish-sheet-<date>.json.
//
// Usage: npm run add:core-finishes -w server               reads the sheet and images, writes the record, shows counts
//        npm run add:core-finishes -w server -- --send     imports them into SKU Creator (the server on :4100)
//   CORE_FINISH_DIR overrides the folder (HLCatalog > ... > 4. All Finishes-Colors - Carcass & Shutters). macOS: sips makes the textures.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PROJECT_ROOT } from '../config.js';
import { bmpAverage, codeColour, coreShades, listImages, matchImages, type CoreShade } from '../services/coreFinish.js';
import { readXlsx } from '../services/xlsx.js';
import { call } from './lib/api.js';

const send = process.argv.includes('--send');
const DIR = path.resolve(PROJECT_ROOT, process.env.CORE_FINISH_DIR
  ?? '../../HLCatalog/HomeLane Designers_ Folder/1. HL- Design/Spacecraft-Pro/4. All Finishes-Colors - Carcass & Shutters');
const SHEET = path.join(DIR, 'Core finish sheet _ Across.xlsx'), IMAGES = path.join(DIR, '2. Digital Images of All Finishes');
const SHEET_LABEL = 'HLCatalog > Spacecraft-Pro > 4. All Finishes-Colors - Carcass & Shutters > Core finish sheet _ Across.xlsx';
const TODAY = new Date().toISOString().slice(0, 10);

if (!fs.existsSync(SHEET)) { console.error(`No Core Finish Sheet at ${SHEET}`); process.exit(1); }
const shades = coreShades(readXlsx(SHEET));
const images = listImages(IMAGES);
const { unused, conflicts } = matchImages(shades, images);

// colours: the image's average (in linear light, from a 16 x 16 copy), else the code's
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'core-finish-'));
const sips = (args: string[]) => execFileSync('sips', args, { stdio: ['ignore', 'ignore', 'pipe'] });
for (const s of shades) {
  if (s.image) {
    const bmp = path.join(tmp, 'avg.bmp');
    sips(['-s', 'format', 'bmp', '-z', '16', '16', path.join(IMAGES, s.image), '--out', bmp]);
    s.colour = { hex: bmpAverage(fs.readFileSync(bmp)), from: 'image', ref: `2. Digital Images of All Finishes/${s.image}` };
  } else s.colour = codeColour(s);
}

const current = shades.filter((s) => s.status === 'current');
const count = (f: (s: CoreShade) => string) => current.reduce<Record<string, number>>((o, s) => ({ ...o, [f(s)]: (o[f(s)] ?? 0) + 1 }), {});
const record = {
  read: TODAY, source: SHEET_LABEL, images: '2. Digital Images of All Finishes (except 1. DISCONTINUED and ARCHIVE)',
  note: 'Every shade on the sheet with its codes and columns; colour.from says where its swatch colour comes from: image = the average of HomeLane\'s finish image, ral / ral-design = the colour its RAL code stands for (screen approximation), none = no swatch yet.',
  counts: { all: shades.length, current: current.length, by_finish: count((s) => s.finish_code), swatch: count((s) => s.colour?.from ?? 'none') },
  conflicts, unused_images: unused,
  shades: shades.map(({ image, ...s }) => ({ ...s, image: image ? `2. Digital Images of All Finishes/${image}` : null })),
};
const out = path.join(PROJECT_ROOT, 'catalogues', `core-finish-sheet-${TODAY}.json`);
fs.writeFileSync(out, JSON.stringify(record, null, 1) + '\n');
console.log(`${shades.length} shades on the sheet, ${current.length} current. Swatches:`, record.counts.swatch);
console.log('By finish:', record.counts.by_finish);
for (const c of conflicts) console.log(`  not used: ${c.image} (${c.why})`);
console.log(`Written ${path.relative(PROJECT_ROOT, out)}.`);
if (!send) { console.log('Run with --send to import them into SKU Creator.'); process.exit(0); }

const res = await call<Record<string, number>>('POST', '/api/shades/import', {
  file: SHEET_LABEL, complete: true,
  shades: shades.map(({ image, ...s }) => s),
});
console.log('Imported:', res);
let sent = 0;
for (const s of shades.filter((x) => x.image && x.status === 'current')) {
  const jpg = path.join(tmp, 'tex.jpg');
  sips(['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', '-Z', '1024', path.join(IMAGES, s.image!), '--out', jpg]);
  await call('POST', `/api/shades/${s.code}/texture`, { file_name: path.basename(s.image!), data: fs.readFileSync(jpg).toString('base64'), hex: s.colour!.hex, ref: s.colour!.ref });
  sent++;
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${sent} finish images stored as textures.`);

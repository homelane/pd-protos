// The three realistic beds PD asked for on 16 Nov 2026, made again from the studio (a bed's own palette chosen by
// hand here; the studio's screens dress any bed with paletteFor its frame's colour).
//   npm run real:beds              all three, into exports/beds-real/
//   npm run real:beds -- <code>    one bed by its code, its bedding chosen to go with its frame
import fs from 'node:fs';
import path from 'node:path';
import * as v2 from '../../src/v2.ts';
import { dressBed, frameColour, paletteFor, type Palette } from './dress.ts';

const OUT = path.resolve(import.meta.dirname, '../../exports/beds-real');
fs.mkdirSync(OUT, { recursive: true });
const BEDS: { code: string; file: string; palette?: Palette }[] = [
  { code: 'HLS-FUR-0102-000156-039', file: 'bruno-queen-savannah-904-earthy-brown',
    palette: { sheet: '#e3dacb', comforter: '#cdbca2', comforterBack: '#e0d4c1', pillow: '#e8dfd0', cushions: ['#8e4a2b', '#b1822f'], throw: '#94512f' } },
  { code: 'HLS-FUR-0102-000151-000', file: 'halo-queen-savannah-901-pastel-light-brown',
    palette: { sheet: '#ebe4d9', comforter: '#e2cdbd', comforterBack: '#ede1d4', pillow: '#eee6db', cushions: ['#c99f97', '#a7b39a'], throw: '#aab49d' } },
  { code: 'HLS-FUR-0096-000035-000', file: 'boston-twin-kids-single-blue',
    palette: { sheet: '#dde7ef', comforter: '#ffffff', comforterBack: '#e9eef2', pillow: '#f0e3b8', cushions: ['#2f4a7a', '#e2b24a'], throw: '#e0ad48', kids: true } },
];
const asked = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const list = asked.length ? asked.map((code) => BEDS.find((b) => b.code === code) ?? { code, file: code.toLowerCase() }) : BEDS;
for (const bed of list) {
  const r = await v2.row(bed.code);
  if (!r) throw new Error(`${bed.code} is not live in V2`);
  const version = await v2.version(r.sku_id);
  const palette = bed.palette ?? paletteFor(frameColour(version), /kid|junior|single/i.test(r.name) || /\.kids\b/.test(r.category_code));
  console.log(`== ${r.code} ${r.name}`);
  const { glb, rules } = dressBed(version, r.code, r.name, palette, console.log);
  const f = path.join(OUT, `${bed.file}.glb`); fs.writeFileSync(f, glb);
  const failed = rules.filter((x) => !x.ok);
  console.log(`  ${(glb.length / 1e6).toFixed(1)} MB -> ${path.relative(process.cwd(), f)}; rules: ${rules.length - failed.length} of ${rules.length} pass`);
  for (const x of failed) console.log(`    ${x.severity === 'must' ? 'MUST' : 'should'} ${x.id}: ${x.what}`);
}

// The bed rulebook across V2's live beds (rules.ts): each bed dressed in memory and checked, nothing kept.
//   npm run real:check              a sample of 24 beds, spread over the catalogue
//   npm run real:check -- --all     every live bed (about 10 s each)
//   npm run real:check -- <code>    one bed
import * as v2 from '../../src/v2.ts';
import { dressBed, frameColour, isBed, paletteFor } from './dress.ts';
import { RULES } from './rules.ts';

const argv = process.argv.slice(2), all = argv.includes('--all'), codes = argv.filter((a) => !a.startsWith('--'));
let beds: v2.Row[] = [];
if (codes.length) beds = (await Promise.all(codes.map((c) => v2.row(c)))).filter((r): r is v2.Row => !!r);
else {
  for (let o = 0; ; o += 1000) { const j = await v2.items({ route: 'designed', limit: 1000, offset: o }); beds.push(...j.rows.filter((r) => isBed(r.generator_key))); if (o + 1000 >= j.total) break; }
  if (!all) { const step = beds.length / 24; beds = Array.from({ length: Math.min(24, beds.length) }, (_, i) => beds[Math.floor(i * step)]); }
}
const fails = new Map<string, string[]>(); let ok = 0, broke = 0;
for (const r of beds) {
  try {
    const version = await v2.version(r.sku_id);
    const kids = /kid|junior|single/i.test(r.name) || /\.kids\b/.test(r.category_code);
    const { rules } = dressBed(version, r.code, r.name, paletteFor(frameColour(version), kids));
    const bad = rules.filter((x) => !x.ok);
    if (!bad.some((x) => x.severity === 'must')) ok++;
    for (const x of bad) (fails.get(x.id) ?? fails.set(x.id, []).get(x.id)!).push(`${r.code}: ${x.what}`);
    console.log(`${bad.length ? '✗' : '✓'} ${r.code} ${r.name.slice(0, 60)}${bad.length ? `  [${bad.map((x) => x.id).join(', ')}]` : ''}`);
  } catch (e) { broke++; console.log(`! ${r.code}: ${(e as Error).message}`); }
}
console.log(`\n${beds.length} beds: ${ok} meet every must, ${broke} could not be dressed`);
for (const x of RULES) { const f = fails.get(x.id); if (f) console.log(`  ${x.severity} ${x.id}: ${f.length} bed(s), e.g. ${f.slice(0, 3).join(' | ')}`); }

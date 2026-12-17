// Each sofa design's fabrics, read off its variants' photos by Haiku (PD, 9 Nov 2026: "adding different fabrics to it as
// options is something that we should be able to do with Haiku ... The most important thing is to translate real colours
// to this"). For every variant of every family a design draws: its first photo, the store's name for its colour, every
// colour the family is sold in, and the photo's own colours measured from its pixels (most of it first). Haiku says which
// of the family's colours the photo shows (the store's names and colour fields disagree now and then), the upholstery's
// colour under even light, its weave, and any second fabric on the product itself. Readings of the same colour are
// pooled (the median), so one odd photo doesn't set a fabric. On V2's own key, inside its $20 cap; this run at most $1.
//
// Writes packages/geometry/src/generators/sofadesigns/fabrics.ts (generated) and designs/sofa-fabrics.json (every reading).
// Usage: npx tsx designs/scripts/sofa-fabrics.ts [design ...]   (V2's server must be running: photos come through it)
import fs from 'node:fs';
import path from 'node:path';
import { SOFA_DESIGNS, SOFA_FABRICS, type DesignFabric } from '@v2/geometry';
import { spent } from '@v2/agents';
import { CAP_TOTAL, ROOT, apart, get, medianHex, most, pool, read, runSpent, slug, titled, type Reading } from './lib/photo-colour.ts';

/**
 * Which of the family's colours each photo shows. Haiku names one, but a dark grey it may call the family's grey when the
 * store sells a darker shade under another name (Bae's Woody Brown), so a name alone moves nothing: a variant keeps the
 * store's colour unless its photo's colour sits clearly nearer the photos of a colour that Haiku or the variant's own name
 * points to (Yolo's 2 seater listed Coco Brown, named and photographed Berry Blue).
 */
function settle(readings: Reading[], colours: string[]): void {
  const own = (r: Reading) => colours.find((c) => c.toLowerCase() === r.store_colour.toLowerCase()) ?? r.store_colour;
  const centre = new Map<string, string>();
  for (const c of colours) {
    const all = readings.filter((r) => own(r) === c), agree = all.filter((r) => r.shows.toLowerCase() === c.toLowerCase());
    if (all.length) centre.set(c, medianHex((agree.length ? agree : all).map((r) => r.hex)));
  }
  for (const r of readings) {
    const home = own(r), named = colours.find((c) => r.name.toLowerCase().includes(c.toLowerCase()) && c !== home);
    const options = [home, r.shows, named].filter((c, i, xs): c is string => !!c && centre.has(c) && xs.indexOf(c) === i);
    const dist = (c: string) => apart(r.hex, centre.get(c)!);
    const best = options.reduce((a, c) => (dist(c) < dist(a) ? c : a), home);
    r.shows = best !== home && dist(best) + 8 < dist(home) ? best : home;
  }
}

const argv = process.argv.slice(2), fresh = argv.includes('--read'), want = argv.filter((x) => !x.startsWith('--'));
const reportFile = path.join(ROOT, 'designs/sofa-fabrics.json');
const report: Record<string, Reading[]> = fs.existsSync(reportFile) ? JSON.parse(fs.readFileSync(reportFile, 'utf8')) : {};
const fabrics: Record<string, DesignFabric[]> = { ...SOFA_FABRICS };
for (const d of SOFA_DESIGNS.filter((x) => !want.length || want.includes(x.spec.id))) {
  const variants: { sku_id: string; code: string; name: string; cells: Record<string, string> }[] = [];
  for (const fam of d.spec.families) {
    const r = await get(`/api/catalogue/family/${encodeURIComponent(`s:${fam}`)}`);
    if (r) variants.push(...((await r.json()) as { variants: { rows: typeof variants } }).variants.rows);
  }
  const colours = [...new Set(variants.map((v) => v.cells.color ?? v.cells.colour ?? '').filter(Boolean))];
  // read once; later runs pool the same readings again unless --read
  const had = new Map((report[d.spec.id] ?? []).map((r) => [r.code, r]));
  const readings = (await pool(variants, 6, (v) => (!fresh && had.has(v.code) ? Promise.resolve({ ...had.get(v.code)!, haiku: had.get(v.code)!.haiku ?? had.get(v.code)!.shows }) : read(d.spec.id, v, colours)).catch((e) => { console.error(`  ${v.code}: ${(e as Error).message}`); return null; }))).filter((x): x is Reading => !!x);
  for (const r of readings) r.haiku ??= r.shows;
  settle(readings, colours);
  report[d.spec.id] = readings;
  // one sofa line is one cloth: its weave is the one most of its photos show
  const weave = most(readings.map((r) => r.kind))!;
  const byColour = new Map<string, Reading[]>();
  for (const r of readings) byColour.set(r.shows, [...(byColour.get(r.shows) ?? []), r]);
  fabrics[d.spec.id] = [...byColour].map(([colour, rs]) => {
    const acc = rs.filter((r) => r.accent);
    return {
      id: `${d.spec.id}.${slug(colour)}`, name: titled(colour), hex: medianHex(rs.map((r) => r.hex)), kind: weave,
      accent: acc.length * 2 > rs.length ? { hex: medianHex(acc.map((r) => r.accent!.hex)), kind: most(acc.map((r) => r.accent!.kind))! } : null,
      skus: rs.map((r) => r.code),
    };
  });
  const moved = readings.filter((r) => r.shows.toLowerCase() !== r.store_colour.toLowerCase());
  console.log(`${d.spec.id}: ${readings.length} photos read, ${fabrics[d.spec.id].length} fabrics (${fabrics[d.spec.id].map((f) => `${f.name} ${f.hex} ${f.kind}${f.accent ? ` + ${f.accent.hex}` : ''}`).join('; ')})${moved.length ? `; photo shows another colour than the store says: ${moved.map((r) => `${r.code} ${r.store_colour} -> ${r.shows}`).join(', ')}` : ''}`);
}

fs.writeFileSync(reportFile, JSON.stringify(report, null, 1));
const body = Object.entries(fabrics).map(([id, fs2]) => `  ${JSON.stringify(id)}: [\n${fs2.map((f) => `    ${JSON.stringify(f)},`).join('\n')}\n  ],`).join('\n');
fs.writeFileSync(path.join(ROOT, 'packages/geometry/src/generators/sofadesigns/fabrics.ts'),
  `// Generated by designs/scripts/sofa-fabrics.ts: each design's fabrics as Haiku read them off its variants' photos (every\n// reading in designs/sofa-fabrics.json). Do not edit by hand.\nimport type { DesignFabric } from './types.js';\n\nexport const SOFA_FABRICS: Record<string, DesignFabric[]> = {\n${body}\n};\n`);
console.log(`Haiku: $${runSpent().toFixed(3)} on V2's key (V2's agents: $${spent().total.toFixed(2)} of $${CAP_TOTAL})`);

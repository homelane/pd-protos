// Fills the image library (routes/images.ts) from gathered pictures: each manifest lists a picture per input (a shade,
// handle, fitting by make and part number, board, edge, profile, glass or accessory) with where it came from. Where two
// manifests have one for the same input, HomeLane's own picture wins over the maker's, and a picture of the thing itself
// over one of its range or of its kind (one a person gave first of all, a drawn placeholder last). Records the chosen
// list, without the pictures, in catalogues/images-<month>.json (added to what that month's record holds already), so the
// library can be made again.
//
// Usage: npm run add:images -w server -- <manifest.json> [<manifest.json> ...] [--dry]
//   each manifest: [{ ref, file (beside the manifest), source, source_ref, page?, title, match, make?, code?, kind? }]

import fs from 'node:fs';
import path from 'node:path';
import { call } from './lib/api.js';

interface Entry { ref: string; file: string; source: string; source_ref: string; page?: string | null; title: string; match: string; make?: string | null; code?: string | null; kind?: string | null; note?: string }
const args = process.argv.slice(2), dry = args.includes('--dry'), files = args.filter((a) => !a.startsWith('--'));
if (!files.length) { console.error('Usage: npm run add:images -w server -- <manifest.json> [...] [--dry]'); process.exit(1); }

const REF = /^(shade|finish|board|edge|hardware|handle|profile|glass|model|accessory):[A-Za-z0-9._-]{1,120}$/;
const SOURCE_RANK: Record<string, number> = { person: 0, homelane: 1, maker: 2, vendor: 3, store: 4, drawn: 9 };
const MATCH_RANK: Record<string, number> = { exact: 0, extra: 0, 'same-range': 1, 'name-only': 2, representative: 3, placeholder: 9 };
const best = new Map<string, Entry & { abs: string }>(), refused: string[] = [];
for (const f of files) {
  const dir = path.dirname(path.resolve(f));
  for (const e of JSON.parse(fs.readFileSync(f, 'utf8')) as Entry[]) {
    const abs = path.resolve(dir, e.file);
    if (!REF.test(e.ref ?? '')) { refused.push(`${e.ref}: not an input the library keeps`); continue; }
    if (!fs.existsSync(abs)) { refused.push(`${e.ref}: ${e.file} is missing`); continue; }
    if (!(e.source in SOURCE_RANK)) { refused.push(`${e.ref}: source ${e.source}`); continue; }
    const was = best.get(e.ref), rank = (x: Entry) => MATCH_RANK[x.match] * 10 + SOURCE_RANK[x.source];
    if (!was || rank(e) < rank(was)) best.set(e.ref, { ...e, abs });
  }
}
const by: Record<string, number> = {};
let added = 0;
for (const e of best.values()) {
  by[e.ref.split(':')[0]] = (by[e.ref.split(':')[0]] ?? 0) + 1;
  if (dry) continue;
  try {
    await call('POST', '/api/images', { ref: e.ref, file_name: path.basename(e.abs), data: fs.readFileSync(e.abs).toString('base64'), source: e.source,
      source_ref: e.source_ref, page: e.page ?? null, title: String(e.title).slice(0, 300), match: e.match === 'extra' ? 'exact' : e.match,
      make: e.make ?? null, code: e.code ?? null, kind: e.kind ?? null });
    added++;
  } catch (err) { refused.push(`${e.ref}: ${(err as Error).message}`); }
}
if (!dry) {
  const out = path.resolve(import.meta.dirname, `../../../catalogues/images-${new Date().toISOString().slice(0, 7)}.json`);
  const added = [...best.values()].filter((e) => !refused.some((r) => r.startsWith(`${e.ref}:`))).map(({ abs: _abs, file: _file, ...e }) => e);
  const was: Omit<Entry, 'file'>[] = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')).items ?? [] : [];
  const kept = [...new Map([...was, ...added].map((e) => [e.ref, e])).values()].sort((a, b) => a.ref.localeCompare(b.ref));
  fs.writeFileSync(out, JSON.stringify({ name: 'Image library', basis: 'Pictures of the catalogue inputs: HomeLane\'s own documents first, else the maker\'s own site (PD, 7 Nov 2026); drawn placeholders are not listed, scripts/draw-swatches.ts draws them again', items: kept }, null, 1) + '\n');
  console.log(`recorded ${added.length} (${kept.length} in all) -> ${path.relative(process.cwd(), out)}`);
}
console.log(`${dry ? 'would add' : 'added'} ${dry ? best.size : added} pictures`, by);
if (refused.length) console.log(`refused ${refused.length}:\n  ${refused.join('\n  ')}`);

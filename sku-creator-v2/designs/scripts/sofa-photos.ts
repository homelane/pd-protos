// Each sofa design's store photos on this Mac, to model it from (PD, 9 Nov 2026: "It has to be 100% accurate to the image
// that is being provided"): for every family a design draws, every photo of one variant per configuration, and the first
// photo of every variant (its colour), with what the store states. Read through V2's own catalogue (it keeps a copy of
// each photo in its media), so the server must be running. Written to .data/sofa-photos/<design>/ with an index.md.
//
// Usage: npx tsx designs/scripts/sofa-photos.ts [design ...]
import fs from 'node:fs';
import path from 'node:path';
import { SOFA_DESIGNS } from '@v2/geometry';

const ROOT = path.resolve(import.meta.dirname, '../..'), BASE = process.env.V2_URL ?? 'http://127.0.0.1:4192';
const token = fs.readFileSync(path.join(ROOT, '.data/token'), 'utf8').trim();
const get = async (p: string) => { const r = await fetch(BASE + p, { headers: { authorization: `Bearer ${token}` } }); return r.ok ? r : null; };
const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
interface Row { sku_id: string; code: string; name: string; cells: Record<string, string>; size: string | null }

const want = process.argv.slice(2);
for (const d of SOFA_DESIGNS.filter((x) => !want.length || want.includes(x.spec.id))) {
  const dir = path.join(ROOT, '.data/sofa-photos', d.spec.id);
  fs.mkdirSync(dir, { recursive: true });
  const lines = [`# ${d.spec.name} by ${d.spec.maker}`, ''];
  for (const fam of d.spec.families) {
    const r = await get(`/api/catalogue/family/${encodeURIComponent(`s:${fam}`)}`);
    if (!r) { lines.push(`(family ${fam} not found)`); continue; }
    const j = await r.json() as { details?: { label: string; value: string }[]; links?: { store?: string }; variants: { rows: Row[] } };
    lines.push(`## ${fam}`, `Store page: ${j.links?.store ?? ''}`, '', ...(j.details ?? []).map((x) => `- ${x.label}: ${x.value}`), '', '### Variants', '');
    const seen = new Set<string>();
    for (const v of j.variants.rows) {
      const seat = v.cells.seating_capacity ?? v.cells.size ?? '', colour = v.cells.color ?? v.cells.colour ?? '';
      const first = `${v.code}-0.jpg`;
      const ph = await get(`/api/catalogue/photo/${encodeURIComponent(v.sku_id)}/0.jpg`);
      if (ph) fs.writeFileSync(path.join(dir, first), Buffer.from(await ph.arrayBuffer()));
      lines.push(`- ${v.code} | ${seat} | ${colour} | stated ${v.size ?? 'no size'} | ${v.name} | photo ${ph ? first : 'none'}`);
      // every photo of one variant per configuration: the angles, the close-ups, a drawing if the store has one
      if (seen.has(seat)) continue;
      seen.add(seat);
      const got: string[] = [];
      for (let n = 1; n < 12; n++) {
        const p = await get(`/api/catalogue/photo/${encodeURIComponent(v.sku_id)}/${n}.jpg`);
        if (!p) break;
        const f = `${slug(seat) || 'piece'}-${v.code}-${n}.jpg`;
        fs.writeFileSync(path.join(dir, f), Buffer.from(await p.arrayBuffer()));
        got.push(f);
      }
      lines.push(`  - every photo of ${seat || 'it'}: ${[first, ...got].join(', ')}`);
    }
    lines.push('');
  }
  fs.writeFileSync(path.join(dir, 'index.md'), lines.join('\n'));
  console.log(`${d.spec.id}: ${fs.readdirSync(dir).filter((f) => f.endsWith('.jpg')).length} photos in ${path.relative(ROOT, dir)}`);
}

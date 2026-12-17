// V2's modular catalogue, kept here as a copy: every live module V2 draws (generator nucleus.module@1), its slots,
// parameters and the vocabulary that names its boards and shades. Pulled from V2's no-cost snapshot
// (GET /snapshot/latest: no costs, no auth), so nothing here holds a cost or a token. Pulled again by `npm run catalogue`.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, V2_DIR, V2_URL } from './paths.ts';
import type { CutListVocab, VersionFull } from './v2.ts';

export interface Module { sku_id: string; version_id: string; code: string; name: string; category: string; version: VersionFull }
export interface Catalogue { id: string; source: string; pulled_at: string; vocab: CutListVocab; modules: Record<string, Module> }

// kept apart from the store, so a demo or a test store reads the same copy
const FILE = () => process.env.FACTORY_CATALOGUE ?? path.join(ROOT, '.data/catalogue.json');

/** Pull V2's live modular catalogue from its server and keep it. */
export async function pullCatalogue(url = V2_URL): Promise<Catalogue> {
  const r = await fetch(`${url}/snapshot/latest`);
  if (!r.ok) throw new Error(`V2 answered ${r.status} at ${url}/snapshot/latest`);
  const s = await r.json() as { id: string; vocab: CutListVocab; items: Record<string, { code: string; name: string; category_code: string; version: VersionFull & { sku_id: string; id: string } }> };
  const modules: Record<string, Module> = {};
  for (const [k, it] of Object.entries(s.items)) {
    if (it.version?.generator_key !== 'nucleus.module@1') continue;
    const [sku_id, version_id] = k.split('|');
    modules[it.code] = { sku_id, version_id, code: it.code, name: it.name, category: it.category_code, version: it.version };
  }
  const cat: Catalogue = { id: s.id, source: `SKU Creator V2 ${url}, price version ${s.id}`, pulled_at: new Date().toISOString(), vocab: s.vocab, modules };
  fs.mkdirSync(path.dirname(FILE()), { recursive: true });
  fs.writeFileSync(FILE(), JSON.stringify(cat));
  cached = cat;
  return cat;
}

/** V2's own offline fixture (B2S and two non-modular items): what the tests run on, and the fallback with no copy here. */
export function fixtureCatalogue(): Catalogue {
  const fx = JSON.parse(fs.readFileSync(path.join(V2_DIR, 'packages/engine/fixtures/v1-items.json'), 'utf8')) as { vocab: CutListVocab; items: Record<string, { code: string; name: string; category_code?: string; version: VersionFull & { sku_id: string; id: string } }> };
  const modules: Record<string, Module> = {};
  for (const it of Object.values(fx.items)) if (it.version.generator_key === 'nucleus.module@1') modules[it.code] = { sku_id: it.version.sku_id, version_id: it.version.id, code: it.code, name: it.name, category: it.category_code ?? 'kitchen', version: it.version };
  return { id: 'fixture', source: "SKU Creator V2's offline fixture", pulled_at: '', vocab: fx.vocab, modules };
}

let cached: Catalogue | null = null;
export function catalogue(): Catalogue {
  if (cached) return cached;
  cached = fs.existsSync(FILE()) ? JSON.parse(fs.readFileSync(FILE(), 'utf8')) as Catalogue : fixtureCatalogue();
  return cached;
}
export function useCatalogue(c: Catalogue) { cached = c; }

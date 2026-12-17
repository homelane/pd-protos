// Phase 4: masters become rows in v2's store, once, from the copy of v1 (phase0 clone on :4191, never v1): its board
// materials, finishes, hardware makes and every shade on the Core Finish board with what the sheet says of it and its
// look (the colour, the surface, a texture image copied into the store's media folder). The vocabulary items are
// configured with then comes from these rows; it must come out the same as the one the seed kept, so no price moves.
// Latest's snapshot is made again (the vocabulary's order changes) and the difference goes on the feed.
//   npm run phase4:masters      (v2's own server stopped: it holds the store)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { canonical, refreshLatest, seedMasters, Store, vocabOf, type MasterData, type MasterKind, type MasterState } from '@v2/store';
import { ROOT, STORE_DIR } from '../../phase2/scripts/lib.ts';

const API = process.env.CLONE_API ?? 'http://127.0.0.1:4191';
const MEDIA = path.join(path.dirname(STORE_DIR), 'media');
const get = async <T>(u: string): Promise<T> => { const r = await fetch(API + u); if (!r.ok) throw new Error(`${API}${u}: ${r.status}`); return r.json() as Promise<T>; };
interface V1Shade {
  code: string; finish_code: string; name: string; preview_hex: string | null; status: string; source: string | null; source_url: string | null;
  hl_code: string | null; erp_code: string | null; shade_no: string | null; vendor: string | null; family: string | null; surface: string | null;
  use_on: string[] | null; availability: string | null; colour_source: string | null; colour_ref: string | null; texture_url: string | null;
}
const t0 = performance.now();
const meta = await get<{ materials: { code: string; name: string; family?: string }[]; finishes: { code: string; name: string }[]; hardware: { code: string; name: string }[] }>('/api/meta');
const { shades } = await get<{ shades: V1Shade[] }>('/api/shades');

// each texture copied once, named by its content
fs.mkdirSync(MEDIA, { recursive: true });
let textures = 0, bytes = 0;
const textureOf = async (url: string | null) => {
  if (!url) return null;
  const r = await fetch(API + url);
  if (!r.ok) return null;
  const b = Buffer.from(await r.arrayBuffer());
  const ext = (r.headers.get('content-type') ?? '').includes('png') ? 'png' : 'jpg';
  const file = `${crypto.createHash('sha256').update(b).digest('hex').slice(0, 16)}.${ext}`;
  if (!fs.existsSync(path.join(MEDIA, file))) { fs.writeFileSync(path.join(MEDIA, file), b); bytes += b.length; }
  textures++;
  return file;
};

const from = 'the copy of v1 (phase0 clone, :4191)';
const rows: { kind: MasterKind; code: string; data: MasterData; state: MasterState; source: string }[] = [
  ...meta.materials.map((m) => ({ kind: 'material' as const, code: m.code, data: { name: m.name, ...(m.family ? { family: m.family } : {}) }, state: 'live' as const, source: from })),
  ...meta.finishes.map((m) => ({ kind: 'finish' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: from })),
  ...meta.hardware.map((m) => ({ kind: 'hardware' as const, code: m.code, data: { name: m.name }, state: 'live' as const, source: from })),
];
for (const s of shades) rows.push({
  kind: 'shade', code: s.code, state: s.status === 'current' ? 'live' : 'discontinued',
  source: s.source_url ?? (s.colour_ref ? `Core Finish Sheet; colour ${s.colour_source}: ${s.colour_ref}` : 'Core Finish Sheet'),
  data: {
    name: s.name, finish_code: s.finish_code, hex: s.preview_hex, surface: s.surface || null, texture: await textureOf(s.texture_url),
    hl_code: s.hl_code, erp_code: s.erp_code, shade_no: s.shade_no, vendor: s.vendor, family: s.family, use_on: s.use_on ?? [], availability: s.availability,
  },
});

const store = await Store.open(STORE_DIR);
try {
  // the vocabulary from these rows must be the one items were configured with
  const kept = await store.get<{ materials: { code: string; name: string }[]; shades: { code: string; name: string; finish_code: string }[]; finishes: { code: string; name: string }[]; hardware?: { code: string; name: string }[] }>('vocab');
  const sorted = (v: NonNullable<typeof kept>) => canonical(Object.fromEntries(Object.entries(v).map(([k, xs]) => [k, [...(xs as { code: string }[])].sort((a, b) => a.code.localeCompare(b.code))])));
  const made = vocabOf(rows);
  if (!kept || sorted(kept) !== sorted(made)) throw new Error('the vocabulary from these masters is not the one the seed kept: nothing written');
  await seedMasters(store, rows, { by: 'import', evidence: `${from}: /api/meta and /api/shades (the Core Finish board)`, reason: 'masters become rows (phase 4)' });
  const refreshed = await refreshLatest(store, { by: 'import', reason: 'masters became rows: the vocabulary is read from them' });
  const out = {
    store: STORE_DIR, seconds: +((performance.now() - t0) / 1000).toFixed(1),
    masters: Object.fromEntries(['material', 'finish', 'shade', 'hardware'].map((k) => [k, rows.filter((r) => r.kind === k).length])),
    shades: { live: rows.filter((r) => r.kind === 'shade' && r.state === 'live').length, discontinued: rows.filter((r) => r.kind === 'shade' && r.state === 'discontinued').length, with_colour: rows.filter((r) => r.kind === 'shade' && r.data.hex).length, with_texture: textures },
    media: { folder: path.relative(ROOT, MEDIA), mb: +(bytes / 1e6).toFixed(1) },
    vocabulary_same: true, latest_snapshot: refreshed,
  };
  fs.writeFileSync(path.join(ROOT, 'phase4/results/seed-masters.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
} finally {
  await store.close();
}

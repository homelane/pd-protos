// Every live item's photo copied from the HomeLane Store into V2's own media ahead of being shown (PD, 7 Nov 2026: "it's
// taking time to load"; the store is to be retired): each at a card's size, as the server copies one when a card first
// shows it (platform.ts copyPhoto), so the Module Platform never waits on the store. Gentle on the store: a few at a time.
// Done ones are passed over, so a run that stops goes on from where it was. Reads V2's store, writes only .data/media.
//   npm run hlstore:photos                       V2's own store (on its Postgres)
//   npm run hlstore:photos -- --at 2             two at a time (default 3)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { VersionFull } from '@v2/geometry';
import { Store } from '@v2/store';
import { copyPhoto, photoOf } from '../../packages/server/src/platform.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const opt = (a: string) => { const i = process.argv.indexOf(a); return i >= 0 ? process.argv[i + 1] : null; };
const AT = Math.max(1, Math.min(6, Number(opt('--at') ?? 3)));
const store = await Store.open(process.env.V2_DATABASE_URL ?? fs.readFileSync(path.join(ROOT, '.data/pg.url'), 'utf8').trim());
const { live } = await store.liveItems();
const urls = [...new Set(live.map((x) => photoOf(x.version as VersionFull)).filter((u): u is string => !!u))];
await store.close();
const t0 = performance.now();
let next = 0, copied = 0, held = 0, failed = 0;
await Promise.all(Array.from({ length: AT }, async () => {
  for (let i = next++; i < urls.length; i = next++) {
    const r = await copyPhoto(urls[i]).catch(() => null);
    if (!r) failed++; else if (r.fetched) copied++; else held++;
    if ((copied + held + failed) % 500 === 0) console.log(JSON.stringify({ done: copied + held + failed, of: urls.length, copied, held, failed, min: Math.round((performance.now() - t0) / 60000) }));
  }
}));
console.log(JSON.stringify({ photos: urls.length, copied, held, failed, min: Math.round((performance.now() - t0) / 60000) }));

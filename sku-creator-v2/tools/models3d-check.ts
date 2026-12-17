// npm run models:check: every live modular and designed item's model built and checked on a throwaway copy of V2's store
// (its Postgres cloned, dropped after), with no thumbnails and nothing kept: how many pass the 3D platform's checks, and
// what fails, grouped, with examples (docs/3d-platform.md). Reads only; spends nothing. Run before changing a check.
import crypto from 'node:crypto';
import { Store, routeOf } from '@v2/store';
import { cloneDb, dropDb, realUrl } from './pg-lib.ts';
import { models3d } from '../packages/server/src/models3d.ts';
import { buildModel } from '../packages/server/src/models3d-build.ts';
import { masters } from '@v2/store';
const name = `v2c_${crypto.randomBytes(5).toString('hex')}`;
const c = await cloneDb(realUrl()!, name);
const store = await Store.open(c.url);
try {
  const m = models3d(store, { dir: null, rev: 'calib' });
  const hex = Object.fromEntries((await masters(store, 'shade')).map((x) => [x.code, (x.data as { hex?: string }).hex ?? null]));
  const { live } = await store.liveItems();
  const todo = live.filter((it) => ['modular', 'designed'].includes(routeOf(it.version.generator_key)));
  const fails: Record<string, { n: number; eg: string[] }> = {}; let ok = 0, n = 0; const t0 = performance.now();
  for (const it of todo) {
    n++;
    try {
      const t = await m.target(it);
      const out = await buildModel({ code: it.code, version: t.drawn, setting: {}, hex, thumbs: false });
      if (out.ok) { ok++; continue; }
      for (const ch of out.checks.filter((x) => !x.ok)) { const k = `${it.version.generator_key} ${ch.id} ${ch.what.replace(/\d+/g, '#').slice(0, 60)}`; const f = (fails[k] ??= { n: 0, eg: [] }); f.n++; if (f.eg.length < 4) f.eg.push(`${it.code}: ${ch.what}`); }
    } catch (e) { const k = `${it.version.generator_key} threw ${(e as Error).message.slice(0, 60)}`; const f = (fails[k] ??= { n: 0, eg: [] }); f.n++; if (f.eg.length < 3) f.eg.push(it.code); }
  }
  console.log(JSON.stringify({ items: n, passed: ok, failed: n - ok, ms: Math.round(performance.now() - t0) }));
  for (const [k, f] of Object.entries(fails).sort((a, b) => b[1].n - a[1].n)) console.log(f.n, k, '|', f.eg.join(' ; '));
} finally { await store.close(); await dropDb(c.url, name); }

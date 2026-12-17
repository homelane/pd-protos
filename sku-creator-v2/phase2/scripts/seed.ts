// Phase 2: v2's own store, seeded once from the copy of v1 (phase0 clone on :4191). The market card (what SpaceCraft
// prices by today) becomes the first price version, each live item's own costs become its rows, and every live item is
// published from it. After this, v2 reads only its own store.
//   npm run phase2:seed [-- --fresh]     (--fresh replaces a store already there)
import fs from 'node:fs';
import { MARKET_RATES } from '@v2/geometry';
import { Store, seedFromCard } from '@v2/store';
import { exportVersion, fromClone, STORE_DIR, writeLatestSnapshot } from './lib.ts';

if (fs.existsSync(STORE_DIR)) {
  if (!process.argv.includes('--fresh')) throw new Error(`${STORE_DIR} is already there: npm run phase2:seed -- --fresh to replace it`);
  if (fs.existsSync(`${STORE_DIR}.lock`)) throw new Error(`${STORE_DIR} is open (its lock is there): close it first`);
  fs.rmSync(STORE_DIR, { recursive: true });
}
const t0 = performance.now();
const { vocab, items } = await fromClone();
const store = await Store.open(STORE_DIR);
try {
  const id = `pv-${MARKET_RATES.id}`;
  const r = await seedFromCard(store, {
    card: MARKET_RATES, vocab, items, id,
    reason: `v1's rate card at the fork (${MARKET_RATES.id}): market estimates, as SpaceCraft prices today`,
    source: 'the copy of v1 (phase0 clone, :4191)',
  }, { by: 'import', evidence: `v1 core at 0257a92 (packages/geometry/ORIGIN.md); v1's catalogue through its read-only snapshot` });
  const live = items.filter((x) => x.live).length;
  console.log(JSON.stringify({
    store: STORE_DIR, seconds: +((performance.now() - t0) / 1000).toFixed(1),
    items: items.length, live, parts_only: items.length - live,
    own_rows: r.own_rows, conflicts: r.conflicts,
    check: { ok: r.check.ok, priced: r.check.priced, lost_price: r.check.lost_price, selling_differs: r.check.selling_differs.length },
    published: r.published,
  }, null, 1));
  if (r.published) {
    console.log('wrote', await exportVersion(store, id));
    console.log('snapshot', await writeLatestSnapshot(store));
  }
} finally {
  await store.close();
}

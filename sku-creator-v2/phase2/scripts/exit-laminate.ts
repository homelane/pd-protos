// Phase 2's exit test (docs/v2-architecture.md): a laminate cost change makes a new price version with its difference,
// and no SKU is re-versioned. Run on a copy of the store (phase2/work/, thrown away after), so the test version never
// reaches the real one. Also: saved lines keep their prices through the release, and old snapshots still rebuild them.
//   npm run phase2:exit
import fs from 'node:fs';
import path from 'node:path';
import { priceOnSnapshot, rebuild, requote, type LineSpec } from '@v2/engine';
import { catalogue, checkVersion, publishVersion, snapshotOf } from '@v2/store';
import { configure } from '@v2/engine';
import { copyStore, ROOT, STORE_DIR } from './lib.ts';

// a copy of V2's store: its Postgres cloned while its server runs (dropped on close), or its PGlite folder copied
const COPY = path.join(ROOT, 'phase2/work/exit-store');
const store = await copyStore(COPY);
const ms = (t: number) => Math.round(performance.now() - t);
try {
  const latest = (await store.latestId())!;
  const items = (await store.db.query(`select sku_id, version_id, hash from item order by 1, 2`)).rows;
  const pubs = (await store.db.query(`select * from publication order by 1`)).rows;
  // the cost the live catalogue leans on most (7 Nov 2026: V2's modules are priced by Nucleus's bill, not the old card's
  // laminate): the rate key most live modules use, raised 10%
  const v0 = await store.version(latest), cat = await catalogue(store), held = new Map(v0.rates.map((r) => [r.key, r]));
  const uses = new Map<string, string[]>();
  for (const it of cat.live.filter((x) => x.version.generator_key === 'nucleus.module@1').slice(0, 400)) {
    const c = await configure(it, {}, cat.ctx(v0)).catch(() => null);
    if (c?.boq.price == null) continue;
    for (const k of new Set(c.boq.lines.map((l) => l.key))) if (held.has(k) && !/^(store|item)\./.test(k)) uses.set(k, [...(uses.get(k) ?? []), it.code]);
  }
  const [KEY, users] = [...uses].sort((a, b) => b[1].length - a[1].length)[0];
  const lam = held.get(KEY)!;

  // a design saved on Latest before the change: three live modules that use it, and a store piece that doesn't
  const live = await store.live();
  const pick = (code: string) => { const x = live.find((l) => l.code === code)!; return { id: code, sku_id: x.sku_id, item_version: x.version_id } as LineSpec; };
  const piece = live.find((l) => l.code.startsWith('HLS-'))!.code;
  const before = await snapshotOf(store, (await store.record(latest)).snapshot!);
  const saved = await Promise.all([...users.slice(0, 3), piece].map((c) => priceOnSnapshot(before, pick(c))));

  // a New someone has open on the store copied (there is one at a time) is set aside on the copy only, so the test makes its own
  const open = await store.newId();
  if (open) await store.dropNew(open, { by: 'exit test', reason: `${open}, open on the store copied, set aside on the copy for the test` });
  let t = performance.now();
  await store.newFromLatest('pv-exit-laminate', { by: 'exit test', reason: `${KEY} up 10%: a test on a copy, not a price` });
  await store.setCost('pv-exit-laminate', { key: KEY, value: +(lam.value * 1.1).toFixed(4), city: lam.city, from: '2026-11', source: `the phase 2 exit test: ${KEY} up 10%` }, { by: 'exit test' });
  const tNew = ms(t);
  t = performance.now();
  const check = await checkVersion(store, 'pv-exit-laminate');
  const tCheck = ms(t);
  t = performance.now();
  const pub = await publishVersion(store, 'pv-exit-laminate', { by: 'exit test', reason: 'the exit test' });
  const tPublish = ms(t);

  const itemsAfter = (await store.db.query(`select sku_id, version_id, hash from item order by 1, 2`)).rows;
  const pubsAfter = (await store.db.query(`select * from publication order by 1`)).rows;
  const after = pub.snapshot;
  const r = await requote(saved, [...saved.map(({ id, sku_id, item_version }) => ({ id, sku_id, item_version })), { ...pick(users[0]), id: `${users[0]}-added` }], after);
  const rebuilt = await Promise.all(r.lines.map((l) => rebuild(l, (id) => snapshotOf(store, id))));

  const result = {
    at: new Date().toISOString(), copy_of: STORE_DIR, from: latest,
    change: { key: KEY, used_by: `${users.length} of the 400 modules looked at`, before: lam.value, after: +(lam.value * 1.1).toFixed(4) },
    seconds: { new_and_change: tNew / 1000, check: tCheck / 1000, publish: tPublish / 1000 },
    new_version: { id: 'pv-exit-laminate', state: (await store.record('pv-exit-laminate')).state, snapshot: after.id, previous: { id: latest, state: (await store.record(latest)).state } },
    difference: {
      rates_changed: check.rates_changed, policy_changed: check.policy_changed.length,
      items: check.items, changed: check.summary.changed, unchanged: check.summary.unchanged,
      pct: { p10: check.summary.p10_pct, median: check.summary.median_pct, p90: check.summary.p90_pct }, by_category: check.summary.by_category,
      most: check.moves.slice(-5).reverse().map((m) => `${m.code} ₹${m.before} to ₹${m.after} (+${m.pct}%)`),
    },
    no_sku_reversioned: { items: items.length, same: JSON.stringify(items) === JSON.stringify(itemsAfter), publications: pubs.length, publications_same: JSON.stringify(pubs) === JSON.stringify(pubsAfter) },
    locks: {
      kept: r.kept, priced_on_latest: r.priced,
      saved: saved.map((l) => `${l.code} ₹${l.price} on ${l.priced.version}`),
      added: r.lines.filter((l) => r.priced.includes(l.id)).map((l) => `${l.code} ₹${l.price} on ${l.priced.version}`),
      rebuilt_same: rebuilt.every((x) => x.same),
    },
    passed: false,
  };
  result.passed = check.ok && result.no_sku_reversioned.same && result.no_sku_reversioned.publications_same && check.rates_changed.length === 1 && check.summary.changed > 0
    && result.new_version.state === 'latest' && result.new_version.previous.state === 'old' && result.locks.rebuilt_same && r.kept.length === saved.length;
  fs.mkdirSync(path.join(ROOT, 'phase2/results'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'phase2/results/exit-laminate.json'), JSON.stringify(result, null, 1));
  console.log(JSON.stringify(result, null, 1));
  if (!result.passed) process.exitCode = 1;
} finally {
  await store.close();
  fs.rmSync(COPY, { recursive: true, force: true });
}

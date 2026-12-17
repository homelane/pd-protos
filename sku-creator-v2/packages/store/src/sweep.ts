// The Checker's sweep (docs/v2-architecture.md, "The agents": the Checker keeps up a nightly build and price of the
// whole catalogue). Code, no model: every live item built and priced on Latest at its own setting, and what needs a
// person: an item with no price or a rate missing, one priced under its class's floor at the deepest discount, one
// that breaks a must-have rule on Latest's tiers, one whose own costs are assumed, and a live item with no approved
// ERP mapping. Each sweep is kept, so the next one says what is new.
import { configure } from '@v2/engine';
import { catalogue } from './check.ts';
import { rulesOn } from './rules.ts';
import type { Store } from './store.ts';

export type SweepKind = 'no_price' | 'under_floor' | 'rule_broken' | 'cost_assumed' | 'no_erp';
export interface SweepFinding { kind: SweepKind; code: string; sku_id: string; detail: string }

export async function sweepCatalogue(store: Store, who = 'agent:checker') {
  const t0 = performance.now();
  const latest = (await store.latestId())!;
  const v = await store.version(latest);
  const cat = await catalogue(store);
  const approved = new Set((await store.db.query<{ sku_id: string }>(`select distinct sku_id from erp_mapping where state = 'approved'`)).rows.map((r) => r.sku_id));
  const findings: SweepFinding[] = [];
  for (const it of cat.live) {
    let c;
    try { c = await configure(it, {}, cat.ctx(v)); } catch (e) { findings.push({ kind: 'no_price', code: it.code, sku_id: it.sku_id, detail: `it does not build: ${(e as Error).message}` }); continue; }
    if (c.boq.price == null || c.boq.missing.length) findings.push({ kind: 'no_price', code: it.code, sku_id: it.sku_id, detail: c.boq.missing.length ? `rates missing: ${c.boq.missing.join(', ')}` : (c.missing ?? 'no price') });
    else if (c.boq.window && c.boq.price < c.boq.window.low - 10) findings.push({ kind: 'under_floor', code: it.code, sku_id: it.sku_id, detail: `₹${c.boq.price} is under ₹${Math.round(c.boq.window.low)}, the ${c.class} floor at the deepest discount` });
    try {
      const broken = rulesOn(it, {}, v.policy.rule_params).issues(v.policy.rules ?? {}).filter((x) => x.level === 'error');
      if (broken.length) findings.push({ kind: 'rule_broken', code: it.code, sku_id: it.sku_id, detail: broken.slice(0, 2).map((x) => `${x.code}: ${x.message}`).join('; ') });
    } catch { /* an item the rules can't read is the build check's */ }
    if (c.own.some((r) => /assumed/i.test(`${r.label ?? ''} ${r.source}`))) findings.push({ kind: 'cost_assumed', code: it.code, sku_id: it.sku_id, detail: 'its cost is assumed (from its MRP at the class floor), until procurement gives one' });
    if (!approved.has(it.sku_id)) findings.push({ kind: 'no_erp', code: it.code, sku_id: it.sku_id, detail: 'no approved ERP mapping' });
  }
  const counts = findings.reduce((a, f) => ({ ...a, [f.kind]: (a[f.kind] ?? 0) + 1 }), {} as Record<string, number>);
  const prev = (await store.db.query<{ findings: SweepFinding[] }>(`select findings from sweep order by id desc limit 1`)).rows[0];
  const before = new Set((prev?.findings ?? []).map((f) => `${f.kind}|${f.sku_id}`));
  const fresh = findings.filter((f) => !before.has(`${f.kind}|${f.sku_id}`));
  const ms = Math.round(performance.now() - t0);
  const id = (await store.db.query<{ id: number }>(`insert into sweep (at, version_id, ms, items, counts, findings, by) values ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7) returning id`,
    [store.now(), latest, ms, cat.live.length, JSON.stringify(counts), JSON.stringify(findings), who])).rows[0].id;
  await store.log(store.db, { who, action: 'checker.sweep', version: latest, subject: `${cat.live.length} items`, after: { sweep: id, counts, new: fresh.length, ms } });
  return { id, version: latest, items: cat.live.length, ms, counts, new: fresh.length, findings };
}

export async function sweeps(store: Store, limit = 20) {
  return (await store.db.query<{ id: number; at: string; version_id: string; ms: number; items: number; counts: Record<string, number>; by: string }>(`select id, at, version_id, ms, items, counts, by from sweep order by id desc limit $1`, [limit])).rows;
}
export async function sweepFindings(store: Store, id: number) {
  return (await store.db.query<{ findings: SweepFinding[] }>(`select findings from sweep where id = $1`, [id])).rows[0]?.findings ?? [];
}

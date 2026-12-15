// One code per family (PD, 19 Oct 2026; packages/core/src/families.ts). The library-module SKUs grouped by their
// family code; in each, the one SKU that carries it (live first, the one most quoted, then the plainest code) and the
// others, which go back: a live duplicate is proposed for closing to new designs (the Category team makes the switch),
// a draft or one in review is listed for the Category team to send back. Re-coding keeps every old code as an alias.

import { familyCode, familyName, rangeText, type Parameter } from '@sku/core';
import fs from 'node:fs';
import path from 'node:path';
import { one, rows } from '../db.js';
import { HttpError, loadVersion } from './repo.js';

export interface FamilyMember {
  id: string; code: string; name: string; status: string; state: string; module: string; own_top: boolean;
  width_mm: number | null; height_mm: number | null; depth_mm: number | null; price: number | null; quoted: number;
  ranges: { width: string | null; height: string | null; depth: string | null };
}
export interface Family { code: string; name: string; module: string; primary: FamilyMember; others: FamilyMember[]; recode: boolean }

const quotedCount = (() => {
  let m: Map<string, number> | null = null;
  return () => {
    if (m) return m;
    m = new Map();
    try {
      const f = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../../../catalogues/starter.json'), 'utf8')) as { items: { sku_id: string; seen_in_quotes?: number }[] };
      for (const it of f.items) m.set(it.sku_id, it.seen_in_quotes ?? 0);
    } catch { /* no manifest: nothing counted */ }
    return m;
  };
})();

/** Every library-module SKU, by family. */
export async function families(): Promise<Family[]> {
  const list = await rows<{ id: string; code: string; name: string; status: string; vid: string; state: string }>(
    `select s.id, s.code, s.name, s.status::text as status, v.id as vid, v.state::text as state
       from sku s join lateral (select id, state from sku_version where sku_id = s.id order by (id = s.current_version_id) desc, version_no desc limit 1) v on true
      where s.status <> 'discontinued'`);
  const by = new Map<string, FamilyMember[]>();
  for (const r of list) {
    const v = await loadVersion(r.vid);
    const m = (v.geometry as { module?: { code?: string; own_top?: boolean; construction?: string; module_class?: string } } | null)?.module;
    if (v.generator_key !== 'nucleus.module@1' || !m?.code) continue;
    const p = (k: string) => v.parameters.find((x: Parameter) => x.key === k);
    const frameLoft = /frame and shutter|frame & shutter/i.test(m.construction ?? '') && /loft/i.test(`${m.module_class ?? ''} ${m.construction ?? ''}`);
    const fam = familyCode({ code: m.code, own_top: m.own_top }, { frameLoft, bay_mm: Number(p('bay_mm')?.default_value ?? NaN) || null });
    const member: FamilyMember = { id: r.id, code: r.code, name: r.name, status: r.status, state: r.state, module: m.code, own_top: !!m.own_top,
      width_mm: v.width_mm ?? null, height_mm: v.height_mm ?? null, depth_mm: v.depth_mm ?? null, price: (v.pricing as { mrp?: number } | null)?.mrp ?? null, quoted: quotedCount().get(r.id) ?? 0,
      ranges: { width: rangeText(p('width_mm'), 'wide'), height: rangeText(p('height_mm'), 'high'), depth: rangeText(p('depth_mm'), 'deep') } };
    by.set(fam, [...(by.get(fam) ?? []), member]);
  }
  // the SKU already carrying the family code keeps it (it was chosen, or swapped to it); else live first, the one most
  // quoted, then the plainest code
  const rank = (x: FamilyMember, fam: string) => [x.code === fam ? 0 : 1, x.status === 'current' ? 0 : 1, -x.quoted, /-\d$/.test(x.code) ? 1 : 0, x.code.length, x.code] as const;
  const cmp = (fam: string) => (a: FamilyMember, b: FamilyMember) => { const ra = rank(a, fam), rb = rank(b, fam); for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] < rb[i] ? -1 : 1; return 0; };
  return [...by.entries()].map(([code, ms]) => {
    const sorted = [...ms].sort(cmp(code)), primary = sorted[0];
    return { code, name: familyName(primary.name), module: primary.module, primary, others: sorted.slice(1), recode: primary.code !== code || familyName(primary.name) !== primary.name };
  }).sort((a, b) => a.code.localeCompare(b.code));
}

/** The family a library module's new SKU would join, and the SKU that carries it, if there is one. */
export async function familyHolder(code: string): Promise<{ id: string; code: string; status: string } | null> {
  return (await one<{ id: string; code: string; status: string }>(
    `select id, code, status::text as status from sku where id = sku_by_code($1) and status <> 'discontinued'`, [code])) ?? null;
}

/** Re-code one SKU to its family code and name, keeping the old code as an alias (recode_sku). */
export async function recode(skuId: string, code: string, name: string | null, actor: string, reason: string) {
  if (!/^[A-Z0-9][A-Z0-9-]{2,39}$/.test(code)) throw new HttpError(400, `${code} is not a SKU code`);
  await one(`select recode_sku($1, $2, $3, $4, $5)`, [skuId, code, name, actor, reason]);
  return one<{ id: string; code: string; name: string }>(`select id, code, name from sku where id = $1`, [skuId]);
}

/** A name with its width back in it, for a SKU that gives up its family's code: "Hinged Wardrobe With 1 Shutter (HW-1S)"
 *  at 510 wide is "Hinged Wardrobe With 1 Shutter, 510 wide (HW-1S)". */
const withWidth = (name: string, w: number | null) => {
  if (!w || /\b\d{3,4} wide\b/.test(name)) return name;
  const m = /^(.*?)(\s*\([^)]*\))$/.exec(name);
  return m ? `${m[1]}, ${Math.round(w)} wide${m[2]}` : `${name}, ${Math.round(w)} wide`;
};

/** Move a family's code to another of its SKUs (swap_family): the one asked for takes the code and the family name, the
 *  one that had it goes back to its code from before, with its width in its name again. Its open switches go with it. */
export async function swapCarrier(family: string, carrierCode: string, actor: string, reason: string) {
  const f = (await families()).find((x) => x.code === family);
  if (!f) throw new HttpError(404, `No family ${family}`);
  const carrier = [f.primary, ...f.others].find((m) => m.code === carrierCode);
  if (!carrier) throw new HttpError(404, `${carrierCode} is not in ${family}`);
  if (carrier.code === family) return { family, carrier: carrier.code, unchanged: true };
  const now = f.primary.code === family ? f.primary : null;
  if (!now) {
    await recode(carrier.id, family, familyName(carrier.name), actor, reason);
    return { family, carrier: carrier.code };
  }
  const before = (await one<{ code: string }>(`select code from sku_alias where sku_id = $1 and code <> $2 order by created_at, code limit 1`, [now.id, family]))?.code;
  if (!before) throw new HttpError(422, `${now.code} has no code from before to go back to`);
  await one(`select swap_family($1, $2, $3, $4, $5, $6, $7)`, [carrier.id, familyName(carrier.name), now.id, before, withWidth(now.name, now.width_mm), actor, reason]);
  return { family, carrier: carrier.code, was: { id: now.id, code: before } };
}

// ---- one SKU per product (rules/standards.ts policy.one-product): a bought-in piece is one SKU for each of its sizes
const productKey = (r: { category_code: string; name: string; w: number | null; d: number | null; h: number | null }) =>
  `${r.category_code}|${r.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}|${r.w ?? '-'}x${r.d ?? '-'}x${r.h ?? '-'}`;

/** Live bought-in SKUs (fixed) offered for new designs that are another one again: the same name, category and size.
 *  Each is listed with the others it repeats; the first made is the one the others repeat. */
export async function productTwins(closed: Set<string> = new Set()): Promise<{ id: string; code: string; twins: string[] }[]> {
  const live = await rows<{ id: string; code: string; name: string; category_code: string; w: number | null; d: number | null; h: number | null; created_at: string }>(
    `select s.id, s.code, s.name, c.code as category_code, v.width_mm as w, v.depth_mm as d, v.height_mm as h, s.created_at::text as created_at
       from sku s join category c on c.id = s.category_id join sku_version v on v.id = s.current_version_id
      where s.status = 'current' and s.kind = 'fixed' order by s.created_at, s.code`);
  const by = new Map<string, typeof live>();
  for (const r of live.filter((x) => !closed.has(x.code))) by.set(productKey(r), [...(by.get(productKey(r)) ?? []), r]);
  return [...by.values()].filter((g) => g.length > 1).flatMap((g) => g.slice(1).map((r) => ({ id: r.id, code: r.code, twins: g.filter((x) => x !== r).map((x) => x.code) })));
}

/** For the system check: the live SKU a bought-in version would repeat (same name, category and size), if any. */
export async function productTwinOf(sku: { id: string; kind: string; name: string; category_code: string }, v: { width_mm?: number | null; depth_mm?: number | null; height_mm?: number | null }): Promise<string | null> {
  if (sku.kind !== 'fixed') return null;
  // closed to new designs or discontinued by their latest switch: no longer offered, so no longer a twin
  const closed = new Set((await rows<{ ref: string; state: string }>(`select distinct on (ref) ref, state from catalogue_switch where status = 'made' and ref like 'sku:%' order by ref, decided_at desc, id desc`))
    .filter((r) => r.state !== 'live').map((r) => r.ref.slice(4)));
  const key = productKey({ category_code: sku.category_code, name: sku.name, w: v.width_mm ?? null, d: v.depth_mm ?? null, h: v.height_mm ?? null });
  const others = await rows<{ code: string; name: string; category_code: string; w: number | null; d: number | null; h: number | null }>(
    `select s.code, s.name, c.code as category_code, cv.width_mm as w, cv.depth_mm as d, cv.height_mm as h
       from sku s join category c on c.id = s.category_id join sku_version cv on cv.id = s.current_version_id
      where s.status = 'current' and s.kind = 'fixed' and s.id <> $1`, [sku.id]);
  return others.find((o) => !closed.has(o.code) && productKey(o) === key)?.code ?? null;
}

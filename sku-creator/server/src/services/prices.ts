// Price lists by date and city (core pricelist.ts, db/migrations/042; PD's list, 20 Oct 2026). The price owner makes a
// list (a city or every city, from a date), adds surcharges and a SKU's own price where the city needs one, sends it for
// approval, and a price owner approves it (the approval path's price.publish step), or sends it back. A line under its
// unit's margin floor is refused when it is sent and when it is approved. The catalogue's list prices stay the Category
// team's; a list in force adjusts them in its city.

import { listInForce, priceCheck, priceListIssues, resolvePrice, type PriceListLine, type PriceListLive, type PriceSurcharge, type VersionFull } from '@sku/core';
import { one, rows, tx } from '../db.js';
import { assertApprover } from './approvals.js';
import { rateCard } from './rates.js';
import { HttpError, loadVersion } from './repo.js';

export type PriceStatus = 'draft' | 'in_review' | 'published' | 'retired';
interface ListRow {
  id: number; name: string; city: string | null; effective_from: string; effective_to: string | null; status: PriceStatus; notes: string | null;
  created_by: string; created_at: string; edited_by: string[]; submitted_by: string | null; submitted_at: string | null;
  approved_by: string | null; approved_at: string | null; retired_by: string | null; retired_at: string | null; comment: string | null;
}
const COLS = `id, name, city, effective_from::text as effective_from, effective_to::text as effective_to, status, notes, created_by, created_at,
  edited_by, submitted_by, submitted_at, approved_by, approved_at, retired_by, retired_at, comment`;

async function full(id: number) {
  const l = await one<ListRow>(`select ${COLS} from price_list where id = $1`, [id]);
  if (!l) throw new HttpError(404, 'No such price list');
  const surcharges = await rows<PriceSurcharge & { id: number }>(`select id, applies_to, pct::float as pct, flat::float as flat, reason from price_list_surcharge where price_list_id = $1 order by id`, [id]);
  const lines = await rows<PriceListLine & { code: string; name: string; base: number | null }>(
    `select l.sku_id, l.mrp::float as mrp, l.reason, s.code, s.name, (v.pricing ->> 'mrp')::float as base
       from price_list_line l join sku s on s.id = l.sku_id left join sku_version v on v.id = s.current_version_id
      where l.price_list_id = $1 order by s.code`, [id]);
  return { ...l, surcharges, lines };
}

/** Every price list, newest first, with its surcharges and lines; the price owners. */
export async function priceLists() {
  const ids = await rows<{ id: number }>(`select id from price_list order by (status = 'retired'), effective_from desc, id desc`);
  return {
    lists: await Promise.all(ids.map((r) => full(r.id))),
    owners: await rows<{ name: string; self_approve: boolean }>(`select name, self_approve from price_owner order by lower(name)`),
  };
}

const makers = (l: ListRow) => [l.created_by, ...l.edited_by, l.submitted_by].filter(Boolean).map((x) => x!.trim().toLowerCase());
async function editable(id: number, actor: string) {
  const l = await one<ListRow>(`select ${COLS} from price_list where id = $1`, [id]);
  if (!l) throw new HttpError(404, 'No such price list');
  if (l.status !== 'draft') throw new HttpError(409, `This list is ${l.status === 'in_review' ? 'waiting for approval' : l.status}: only a draft changes.`);
  await one(`update price_list set edited_by = array(select distinct unnest(edited_by || $2::text)) where id = $1 returning id`, [id, actor]);
  return l;
}

export interface ListInput { name?: string; city?: string | null; effective_from?: string; effective_to?: string | null; notes?: string | null }
export async function createList(b: Required<Pick<ListInput, 'name' | 'effective_from'>> & ListInput, actor: string) {
  const r = await one<{ id: number }>(`insert into price_list (name, city, effective_from, effective_to, notes, created_by) values ($1, $2, $3, $4, $5, $6) returning id`,
    [b.name.trim(), b.city?.trim() || null, b.effective_from, b.effective_to || null, b.notes ?? null, actor]);
  return full(r!.id);
}
export async function updateList(id: number, b: ListInput, actor: string) {
  const l = await editable(id, actor);
  await one(`update price_list set name = $2, city = $3, effective_from = $4, effective_to = $5, notes = $6 where id = $1 returning id`,
    [id, (b.name ?? l.name).trim(), b.city === undefined ? l.city : b.city?.trim() || null, b.effective_from ?? l.effective_from, b.effective_to === undefined ? l.effective_to : b.effective_to || null, b.notes === undefined ? l.notes : b.notes]);
  return full(id);
}
export async function setSurcharges(id: number, list: PriceSurcharge[], actor: string) {
  await editable(id, actor);
  await tx(async (t) => {
    await one(`delete from price_list_surcharge where price_list_id = $1`, [id], t);
    for (const s of list) await one(`insert into price_list_surcharge (price_list_id, applies_to, pct, flat, reason) values ($1, $2, $3, $4, $5) returning id`,
      [id, s.applies_to || 'all', s.pct || null, s.flat || null, s.reason ?? ''], t);
  });
  return full(id);
}
/** A SKU's own price in the list, by code (old codes too) or id; a price of 0 or less takes the line out. */
export async function setLine(id: number, ref: string, mrp: number, reason: string | null, actor: string) {
  await editable(id, actor);
  const s = await one<{ id: string }>(`select id from sku where id::text = $1 or id = sku_by_code($1)`, [ref.trim()]);
  if (!s) throw new HttpError(404, `No SKU ${ref}`);
  if (!(mrp > 0)) await one(`delete from price_list_line where price_list_id = $1 and sku_id = $2 returning sku_id`, [id, s.id]);
  else await one(`insert into price_list_line (price_list_id, sku_id, mrp, reason) values ($1, $2, $3, $4)
    on conflict (price_list_id, sku_id) do update set mrp = excluded.mrp, reason = excluded.reason returning sku_id`, [id, s.id, Math.round(mrp), reason]);
  return full(id);
}

/** What stops the list: its own issues, and each line under its unit's margin floor (at the deepest discount). */
async function problems(id: number) {
  const l = await full(id);
  const out = priceListIssues(l);
  const card = rateCard(), policy = card.pricing.policy;
  if (policy) {
    const { costVersion } = await import('./costing.js');
    for (const line of l.lines) {
      try {
        const v = await one<{ id: string }>(`select current_version_id as id from sku where id = $1`, [line.sku_id]);
        if (!v?.id) { out.push(`${line.code} is not live.`); continue; }
        const cost = await costVersion(await loadVersion(v.id) as VersionFull);
        const pc = priceCheck(line.mrp, cost.full, policy, card.gst_pct);
        if (pc.status === 'under') out.push(`${line.code} at ₹${line.mrp.toLocaleString('en-IN')} is under its margin floor (at least ₹${pc.window.low.toLocaleString('en-IN')}).`);
      } catch { /* no cut list (bought-in): no cost to measure against */ }
    }
  }
  return { list: l, issues: out };
}

export async function submitList(id: number, actor: string) {
  await editable(id, actor);
  const p = await problems(id);
  if (p.issues.length) throw new HttpError(422, p.issues.join(' '));
  await one(`update price_list set status = 'in_review', submitted_by = $2, submitted_at = now(), comment = null where id = $1 returning id`, [id, actor]);
  return full(id);
}
export async function publishList(id: number, actor: string, comment: string | null = null) {
  const l = await one<ListRow>(`select ${COLS} from price_list where id = $1`, [id]);
  if (!l) throw new HttpError(404, 'No such price list');
  if (l.status !== 'in_review') throw new HttpError(409, 'Only a list sent for approval can be approved.');
  await assertApprover('price.publish', actor, makers(l).includes(actor.trim().toLowerCase()));
  const p = await problems(id);
  if (p.issues.length) throw new HttpError(422, p.issues.join(' '));
  await one(`update price_list set status = 'published', approved_by = $2, approved_at = now(), comment = $3 where id = $1 returning id`, [id, actor, comment]);
  return full(id);
}
export async function sendBackList(id: number, actor: string, comment: string) {
  const l = await one<ListRow>(`select ${COLS} from price_list where id = $1`, [id]);
  if (!l) throw new HttpError(404, 'No such price list');
  if (l.status !== 'in_review') throw new HttpError(409, 'Only a list sent for approval can be sent back.');
  await assertApprover('price.publish', actor, false);
  await one(`update price_list set status = 'draft', comment = $2 where id = $1 returning id`, [id, comment]);
  return full(id);
}
export async function retireList(id: number, actor: string, comment: string) {
  const l = await one<ListRow>(`select ${COLS} from price_list where id = $1`, [id]);
  if (!l) throw new HttpError(404, 'No such price list');
  if (l.status !== 'published' && l.status !== 'draft') throw new HttpError(409, 'Only a live list or a draft can be retired.');
  if (l.status === 'published') await assertApprover('price.publish', actor, false);
  await one(`update price_list set status = 'retired', retired_by = $2, retired_at = now(), comment = $3 where id = $1 returning id`, [id, actor, comment]);
  return full(id);
}

/** The price lists in force (published), as the resolution and the export read them. */
export async function liveLists(): Promise<PriceListLive[]> {
  const ids = await rows<{ id: number }>(`select id from price_list where status = 'published' order by id`);
  return Promise.all(ids.map(async (r) => { const l = await full(r.id); return { id: l.id, name: l.name, city: l.city, effective_from: l.effective_from, effective_to: l.effective_to,
    surcharges: l.surcharges.map(({ applies_to, pct, flat, reason }) => ({ applies_to, pct, flat, reason })), lines: l.lines.map(({ sku_id, mrp, reason }) => ({ sku_id, mrp, reason })) }; }));
}

/** A SKU's price in a city on a day, and how it was reached. */
export async function quote(ref: string, city: string | null, on: string) {
  const s = await one<{ id: string; code: string; name: string; category_code: string; base: number | null }>(
    `select s.id, s.code, s.name, c.code as category_code, (v.pricing ->> 'mrp')::float as base
       from sku s join category c on c.id = s.category_id left join sku_version v on v.id = s.current_version_id
      where s.id::text = $1 or s.id = sku_by_code($1)`, [ref.trim()]);
  if (!s) throw new HttpError(404, `No SKU ${ref}`);
  if (!(s.base && s.base > 0)) throw new HttpError(422, `${s.code} has no list price on its live version.`);
  const lists = await liveLists();
  return { sku: { id: s.id, code: s.code, name: s.name }, city, on, in_force: listInForce(lists, city, on)?.name ?? null, ...resolvePrice(s.base, { id: s.id, category_code: s.category_code }, lists, city, on) };
}

/** The price owners: a price owner adds or removes one (anyone while there are none); one is always left. */
export async function setOwner(name: string, add: boolean, actor: string) {
  const owners = await rows<{ name: string }>(`select name from price_owner`);
  if (owners.length && !owners.some((o) => o.name.toLowerCase() === actor.trim().toLowerCase())) throw new HttpError(403, 'Only a price owner can change who owns prices.');
  if (add) await one(`insert into price_owner (name, added_by) values ($1, $2) on conflict do nothing returning name`, [name.trim(), actor]);
  else {
    if (owners.length <= 1) throw new HttpError(409, 'Prices need at least one owner.');
    await one(`delete from price_owner where lower(name) = lower($1) returning name`, [name.trim()]);
  }
  return rows<{ name: string; self_approve: boolean }>(`select name, self_approve from price_owner order by lower(name)`);
}

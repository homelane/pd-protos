// Presets: live SKUs put together as one unit (a TV unit with its wall panel, a wardrobe with a study table or a
// dresser, a tall unit with its built-in oven). A part is a SKU's live version as it was approved; the preset keeps
// that definition, so it is built the same way until someone refreshes it. Saving a preset takes each part's
// definition and price from the database again (the client is never trusted for them), and the preset rules work
// out the price and check the fit.

import {
  buildGeometry, computePrice, getGenerator, PRESET_KEY, toDraft,
  type MaterialSlot, type PresetComponent, type PresetFit, type PresetLive, type PresetPlace, type PresetSpec, type VersionBody, type VersionFull,
} from '@sku/core';
import fs from 'node:fs';
import path from 'node:path';
import { one, rows } from '../db.js';
import { costVersion } from './costing.js';
import { createSku, getBundle, HttpError, loadVersion, saveDraft } from './repo.js';

const priceOf = (v: VersionFull): number | null => {
  if (v.pricing_model === 'fixed') return v.pricing?.mrp ?? null;
  const ir = buildGeometry(v);
  const p = computePrice(v.pricing_model, v.pricing ?? {}, ir?.metrics ?? {});
  return p.complete ? p.total : null;
};

export type PartSize = { width_mm?: number; height_mm?: number; depth_mm?: number };

/** A part's size here, checked against its ranges: a library unit is one code for its family, made to measure inside
 *  them (PD, 19 Oct 2026). Only the sizes that differ from its own are kept. */
function sizeOf(code: string, v: VersionFull, size?: PartSize | null): Record<string, number> | undefined {
  const out: Record<string, number> = {}, bad: string[] = [];
  for (const [k, x] of Object.entries(size ?? {}) as [keyof PartSize, number | undefined][]) {
    if (x == null) continue;
    const p = v.parameters.find((q) => q.key === k);
    if (!p) { bad.push(`${k.replace('_mm', '')} is not made to measure`); continue; }
    if ((p.min_value != null && x < p.min_value) || (p.max_value != null && x > p.max_value)) { bad.push(`${k.replace('_mm', '')} ${x} is outside ${p.min_value} to ${p.max_value} mm`); continue; }
    const at = p.step && p.step > 1 && p.min_value != null ? p.min_value + Math.round((x - p.min_value) / p.step) * p.step : x;
    if (at !== Number(p.default_value)) out[k] = at;
  }
  if (bad.length) throw new HttpError(422, `${code}: ${bad.join('; ')}.`);
  return Object.keys(out).length ? out : undefined;
}

/** Its price at that size: its own price scaled by what it costs to make there against what it costs at its own size
 *  (as SpaceCraft prices a unit made to measure); its own price when it has no cut list. */
async function priceAtSize(v: VersionFull, params?: Record<string, number>): Promise<number | null> {
  const own = priceOf(v);
  if (!own || !params) return own;
  if (v.pricing_model !== 'fixed') {
    const p = computePrice(v.pricing_model, v.pricing ?? {}, buildGeometry(v, params)?.metrics ?? {});
    return p.complete ? p.total : own;
  }
  try {
    const [a, b] = [await costVersion(v), await costVersion(v, params)];
    return a.mrp > 0 ? Math.round((own * b.mrp) / a.mrp) : own;
  } catch { return own; }
}

async function componentOf(sku: { id: string; code: string; name: string; kind: PresetComponent['kind'] }, v: VersionFull, place: PresetPlace, y?: number, size?: PartSize | null, keep?: Record<string, unknown>): Promise<PresetComponent> {
  const params = keep ? sizeOf(sku.code, v, keep as PartSize) : sizeOf(sku.code, v, size);
  return {
    sku_id: sku.id, code: sku.code, name: sku.name, kind: sku.kind, version_id: v.id, version_no: v.version_no,
    build: { generator_key: v.generator_key ?? null, parameters: v.parameters, geometry: v.geometry ?? null, width_mm: v.width_mm ?? null, depth_mm: v.depth_mm ?? null, height_mm: v.height_mm ?? null },
    interfaces: v.interfaces.filter((i) => i.role === 'requires'),
    price: await priceAtSize(v, params), place, ...(y != null ? { y } : {}), ...(params ? { params } : {}),
  };
}

/** A part for a preset: the live version of a SKU (by code or id), or, for a SKU still being made (a draft or in
 *  Category check), the version being made. A preset with such a part can be put together and built, but it goes
 *  live only once every part is live at that version (rule ps.live). */
export async function liveComponent(ref: string, place: PresetPlace = { at: 'start' }, y?: number, size?: PartSize | null): Promise<PresetComponent> {
  const s = await one<{ id: string; code: string; name: string; kind: PresetComponent['kind']; status: string; current_version_id: string | null; open_version_id: string | null; category: string }>(
    `select s.id, s.code, s.name, s.kind, s.status, s.current_version_id, c.code as category,
            (select o.id from sku_version o where o.sku_id = s.id and o.state in ('draft', 'in_review') order by o.version_no desc limit 1) as open_version_id
       from sku s join category c on c.id = s.category_id where s.id::text = $1 or s.id = sku_by_code($1)`, [ref.trim()]);
  if (!s) throw new HttpError(404, `No SKU ${ref}`);
  // a wardrobe's internals are in the wardrobe, a swap on its bays, never a part on their own (PD, 21 Oct 2026)
  if (s.category === INTERNALS) throw new HttpError(422, `${s.code} is a wardrobe internal: it goes in a wardrobe's bay as a swap (the wardrobe's Bay settings), not as a part of its own`);
  if (s.status === 'discontinued') throw new HttpError(422, `${s.code} is discontinued; it can't go into a preset`);
  const versionId = s.status === 'current' && s.current_version_id ? s.current_version_id : s.open_version_id;
  if (!versionId) throw new HttpError(422, `${s.code} has no version to use`);
  const v = await loadVersion(versionId);
  if (v.generator_key === PRESET_KEY) throw new HttpError(422, `${s.code} is a preset itself; put its parts in instead`);
  return componentOf(s, v, place, y, size);
}

/** Each part's SKU as it is live now, for the rules. */
export async function presetLive(spec?: PresetSpec | null): Promise<Record<string, PresetLive | null>> {
  const ids = [...new Set((spec?.components ?? []).map((c) => c.sku_id))];
  if (!ids.length) return {};
  const live = await rows<{ id: string; status: string; version_id: string | null; version_no: number | null }>(
    `select s.id, s.status, v.id as version_id, v.version_no from sku s left join sku_version v on v.id = s.current_version_id where s.id::text = any($1)`, [ids]);
  const out: Record<string, PresetLive | null> = Object.fromEntries(ids.map((id) => [id, null]));
  for (const r of live) {
    if (!r.version_id) continue;
    out[r.id] = { version_id: r.version_id, version_no: r.version_no!, status: r.status, price: priceOf(await loadVersion(r.version_id)) };
  }
  return out;
}

/** On save: each part's definition, fit and price again from its pinned version; finish slots for new parts. */
export async function rehydratePreset(body: VersionBody): Promise<VersionBody> {
  const spec = body.geometry?.preset;
  if (!spec) return body;
  const components: PresetComponent[] = [];
  for (const c of spec.components ?? []) {
    const s = await one<{ id: string; code: string; name: string; kind: PresetComponent['kind'] }>(`select id, code, name, kind from sku where id::text = $1`, [c.sku_id]);
    const v = s && await one<{ id: string }>(`select id from sku_version where id::text = $1 and sku_id = $2`, [c.version_id, s.id]);
    if (!s || !v) throw new HttpError(400, `${c.code}: that version isn't in the catalogue`);
    components.push(await componentOf(s, await loadVersion(v.id), c.place, c.y, null, c.params));
  }
  const slots = [...body.slots];
  for (const c of components) {
    for (const sl of (await loadVersion(c.version_id)).slots) {
      if (slots.some((x) => x.slot_key === sl.slot_key)) continue;
      slots.push({ ...sl, sort_order: slots.length } as MaterialSlot);
    }
  }
  return { ...body, generator_key: PRESET_KEY, mount: 'floor', parameters: [], slots, geometry: { ...body.geometry, preset: { ...spec, components } } };
}

// what the design canvas uses each SKU for (room, group, role), from the catalogue manifests: "TV unit" finds B2SPO-S-900
const root = path.resolve(import.meta.dirname, '../../..');
let usesCache: Map<string, string> | null = null;
function usesOf(): Map<string, string> {
  if (usesCache) return usesCache;
  usesCache = new Map();
  const dir = path.join(root, 'catalogues');
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith('.json')) : []) {
    try {
      const m = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as { items?: { sku_code?: string; code?: string; room?: string; group?: string; role?: string; type?: string }[] };
      for (const it of m.items ?? []) {
        const code = it.sku_code ?? it.code;
        if (code) usesCache.set(code, [it.room, it.group, it.type, it.role?.replace(/([a-z])([A-Z0-9])/g, '$1 $2')].filter(Boolean).join(' ').toLowerCase());
      }
    } catch { /* not a manifest */ }
  }
  return usesCache;
}

/** SKUs a preset can take, for a search: code, name, what it is, size and price. Live ones by default; with
 *  inProgress, also SKUs still being made (drafts and versions in Category check), marked live: false. */
/** wardrobe internals: a swap on a wardrobe's bays, not a part (searchLive leaves them out, liveComponent refuses them) */
const INTERNALS = 'bedroom-wardrobe.wardrobe-internals';

export async function searchLive(q: string, limit = 12, inProgress = false) {
  const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  const list = await rows<{ id: string; code: string; name: string; kind: string; category_name: string; width_mm: number | null; depth_mm: number | null; height_mm: number | null; pricing: { mrp?: number } | null; generator_key: string | null; live: boolean; state: string; category_code: string }>(
    `select s.id, s.code, s.name, s.kind, c.name as category_name, v.width_mm, v.depth_mm, v.height_mm, v.pricing, v.generator_key,
            (s.status = 'current' and v.id = s.current_version_id) as live, v.state, c.code as category_code
       from sku s join category c on c.id = s.category_id
       join sku_version v on v.id = case when s.status = 'current' and s.current_version_id is not null then s.current_version_id
         else (select o.id from sku_version o where o.sku_id = s.id and o.state in ('draft', 'in_review') order by o.version_no desc limit 1) end
      where s.status = 'current' or ($1 and s.status = 'draft') order by s.code`, [inProgress]);
  const uses = usesOf();
  // whole words count double: "tv" is the TV unit, not every name with "tv" inside a word
  const score = (r: (typeof list)[number]) => {
    const text = `${r.code} ${r.name} ${r.category_name} ${uses.get(r.code) ?? ''}`.toLowerCase();
    return words.reduce((a, w) => a + (new RegExp(`\\b${w.replace(/[^a-z0-9]/g, '')}`).test(text) ? 2 : text.includes(w) ? 1 : 0), 0);
  };
  return list.filter((r) => r.generator_key !== PRESET_KEY && r.category_code !== INTERNALS && (!words.length || score(r) > 0))
    .sort((a, b) => score(b) - score(a)).slice(0, limit)
    .map((r) => ({ code: r.code, name: r.name, kind: r.kind, category: r.category_name, used_as: uses.get(r.code) ?? null, size_mm: [r.width_mm, r.depth_mm, r.height_mm], price: r.pricing?.mrp ?? null,
      ...(r.live ? {} : { live: false, state: r.state }) }));
}

/** Each part's approved version is a source of the preset: a link to its page in the app. */
export async function partReferences(skuId: string, parts: PresetComponent[], actor: string) {
  for (const c of parts) {
    const url = `/sku/${c.sku_id}?v=${c.version_id}`;
    if (await one(`select 1 from reference_doc where sku_id = $1 and url = $2`, [skuId, url])) continue;
    await one(`insert into reference_doc (sku_id, ref_type, title, url, notes, added_by) values ($1, 'other', $2, $3, $4, $5) returning id`,
      [skuId, `${c.code} v${c.version_no} (live part)`, url, `Part of this preset: ${c.name}. Its definition and price come from this approved version.`, actor]);
  }
}

export interface PresetInput {
  name: string; code?: string; category_code?: string; room?: string; role?: string; brand?: string | null;
  parts: { sku: string; place: PresetPlace; y?: number; size?: PartSize }[];
  /** how it fits the wall it is laid on (foyer presets) */
  fit?: PresetFit;
}

const ROOM_CATEGORY: Record<string, string> = { living: 'presets.living', bedroom: 'presets.bedroom', kitchen: 'presets.kitchen', bathroom: 'presets.bathroom', foyer: 'presets.foyer' };

/** A new preset draft from live SKUs, with a reference that names its parts; the rules price it on save. */
export async function createPreset(input: PresetInput, actor: string, comment: string) {
  const parts: PresetComponent[] = [];
  for (const p of input.parts) parts.push(await liveComponent(p.sku, p.place, p.y, p.size));
  const room = (input.room ?? '').toLowerCase();
  const category = input.category_code || ROOM_CATEGORY[room] || 'presets';
  // a code that says what is in it: PRE-HW-STPDR, PRE-B2SPO-LINEA; from the name when it has no parts yet
  const fromParts = [...new Set(parts.map((c) => c.code.split('-')[0]))].join('-');
  let base = (input.code || `PRE-${fromParts || input.name.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 4).map((w) => (/^\d+$/.test(w) ? w : w[0])).join('')}`).toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 36);
  if (base.length < 3) base = 'PRE-NEW';
  let code = base, n = 2;
  while (await one(`select 1 where sku_by_code($1) is not null`, [code])) code = `${base}-${n++}`;
  const skuId = await createSku({ code, name: input.name, kind: 'parametric', category_code: category, generator_key: PRESET_KEY, brand: input.brand ?? null }, actor, comment);
  await partReferences(skuId, parts, actor);
  const b = await getBundle(skuId);
  const d = toDraft(b.sku, b.version);
  d.body.geometry = { preset: { ...(input.room ? { room: input.room } : {}), ...(input.role ? { role: input.role } : {}), components: parts, ...(input.fit ? { fit: input.fit } : {}) } };
  await saveDraft(b.version.id, d.sku, d.body, actor);
  return getBundle(skuId);
}

export const isPreset = (body: { generator_key?: string | null }) => body.generator_key === PRESET_KEY && !!getGenerator(PRESET_KEY);

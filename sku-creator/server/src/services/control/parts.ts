// What the catalogue is made of: every input (boards, surface finishes, shades, edge band, hardware, profiles, glass,
// hardware brands) and, for every live SKU, which inputs it is built with, which it offers, and its parts list.
// Built-with comes from the SKU's own cut list and drilling, priced on the market rate card (the costing): the same
// lines its estimate is made of. Offered comes from its finish slots and handle options. Nothing here is guessed:
// an input no live SKU uses shows as unused, and a part the costing does not price (the aluminium frame of a glass
// shutter) is listed from what the module library states, marked so.

import fs from 'node:fs';
import path from 'node:path';
import { buildGeometry, costSku, cutList, cutListContext, drilling, factsFor, hardwareOf, hasCutList, makeCode, type SkuKind, type VersionFull } from '@sku/core';
import { libraryHardware } from '../rulebook.js';
import { rateCard } from '../rates.js';
import { PROJECT_ROOT } from '../../config.js';
import { rows } from '../../db.js';
import { liveFingerprint } from '../catalogue.js';
import { vocab } from '../costing.js';
import { loadVersion } from '../repo.js';

export type InputClass = 'board' | 'finish' | 'glass' | 'shade' | 'edge' | 'hardware' | 'handle' | 'profile' | 'brand';
export const CLASS_LABEL: Record<InputClass, string> = {
  board: 'Boards', finish: 'Surface finishes', glass: 'Glass and mirror', shade: 'Shades', edge: 'Edge band',
  hardware: 'Hardware', handle: 'Handles', profile: 'Profiles and frames', brand: 'Hardware brands',
};
export interface InputDef {
  ref: string; cls: InputClass; label: string; unit: string | null;
  /** the market rate card's line, where it has one */
  rate_key: string | null; rate: number | null;
  /** a shade's finish, colour and image */
  finish?: string | null; hex?: string | null; texture_url?: string | null; hl_code?: string | null; on_sheet?: boolean;
  /** the input's own status where it has one (a shade: current or discontinued) */
  own_status?: string | null;
  note?: string;
  /** a maker's handle model (catalogues/handles-*.json) */
  handle?: HandleModel;
}
export interface HandleModel {
  make: string; make_label: string; order_no: string; model: string; type: 'bar' | 'knob' | 'profile' | 'insert'; style: string | null; cc_mm: number | null;
  l_mm: number | null; w_mm: number | null; h_mm: number | null; material: string | null; finish: string; url: string;
  /** the handle option on a unit it can stand for, and how many live units offer that option */
  fits: 'bar' | 'long' | 'knob' | null; fits_units: number;
}

// the handle ranges, a maker's models by order number (PD, 26 Oct 2026: "we should have a part list" of handles)
const HANDLES_DIR = path.join(PROJECT_ROOT, 'catalogues');
const handleFiles = () => { try { return fs.readdirSync(HANDLES_DIR).filter((f) => /^handles-.+\.json$/.test(f)).sort(); } catch { return []; } };
const handlesStamp = () => handleFiles().map((f) => `${f}:${fs.statSync(path.join(HANDLES_DIR, f)).mtimeMs}`).join(',');
const HANDLE_TYPE: Record<HandleModel['type'], string> = { bar: 'handle', knob: 'handle', profile: 'handle profile', insert: 'insert handle profile' };
export type How = 'built' | 'offered' | 'default' | 'stated';
export interface Use { ref: string; how: How; qty: number | null; unit: string | null; component?: string }
export interface BomLine { ref: string | null; group: string; item: string; qty: number; unit: string; rate: number; amount: number }
export interface SkuInfo {
  sku_id: string; version_id: string; code: string; name: string; kind: string; category_code: string; category_name: string;
  generator_key: string; width_mm: number | null; height_mm: number | null; depth_mm: number | null; mount: string | null;
  module_code: string | null; module_id: number | null; module_combo: string | null; module_class: string | null; flags: Record<string, boolean>; product_line: string | null; brand: string | null;
  /** the SKU's own status: current (live, or closed to new designs here), or discontinued */
  status: 'current' | 'discontinued';
  price: number | null; thumbnail: string | null;
  /** shutter finishes offered, and the default */
  shutter_finishes: string[]; default_shutter: string | null; default_shade: string | null; handles: string[];
  uses: Use[]; bom: BomLine[] | null; costed: boolean;
}
export interface StyleUse { ref: string; style: string; name: string; room: string; role: string }
export interface Parts { at: string; fingerprint: string; inputs: InputDef[]; skus: SkuInfo[]; styles: StyleUse[] }

// a cost line's rate key to the input it is
const RATE_REF: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^boards\.(.+)$/, (m) => `board:${m[1]}`],
  [/^finishes\.(glass.*|mirror|saint-gobain.*)$/, (m) => `glass:${m[1]}`],
  [/^finishes\.(.+)$/, (m) => `finish:${m[1]}`],
  [/^liner$/, () => 'finish:liner'],
  [/^edge_band\.(.+)$/, (m) => `edge:${m[1]}`],
  [/^hardware\.(gola_m|gola_c_m)$/, (m) => `profile:${m[1].replace(/_/g, '-')}`],
  [/^hardware\.(.+)$/, (m) => `hardware:${m[1].replace(/_/g, '-')}`],
];
export const refOfRate = (key: string | undefined | null) => {
  if (!key) return null;
  for (const [re, f] of RATE_REF) { const m = key.match(re); if (m) return f(m); }
  return null;
};
const GLASSY = /^(glass|mirror|saint-gobain)/;
/** a slot's finish option to its input */
export const refOfFinish = (f: string) => (GLASSY.test(f) ? `glass:${f}` : `finish:${f}`);
/** a handle option (the module's `handle` parameter) to its input */
export const HANDLE_REF: Record<string, string> = { bar: 'hardware:handle', long: 'hardware:handle-long', knob: 'hardware:knob' };

let cache: Parts | null = null;
let building: Promise<Parts> | null = null;

/** The registry, worked out again when the live catalogue changes (a new version, a style, a sheet code). */
export async function parts(): Promise<Parts> {
  const fp = `${await liveFingerprint()}|${handlesStamp()}`;
  if (cache && cache.fingerprint === fp) return cache;
  building ??= build(fp).finally(() => { building = null; });
  cache = await building;
  return cache;
}

async function build(fingerprint: string): Promise<Parts> {
  const card = rateCard();
  const inputs = new Map<string, InputDef>();
  const put = (d: InputDef) => { if (!inputs.has(d.ref)) inputs.set(d.ref, d); };
  const strip = (s: string) => s.replace(/\s*\(\+\d+% wastage\)/, '');
  for (const [mat, by] of Object.entries(card.boards)) for (const [t, r] of Object.entries(by))
    put({ ref: `board:${mat}.${t}`, cls: 'board', label: r.label, unit: r.unit, rate_key: `boards.${mat}.${t}`, rate: r.typical });
  for (const [k, r] of Object.entries(card.finishes)) {
    const ref = refOfRate(`finishes.${k}`)!;
    put({ ref, cls: ref.startsWith('glass:') ? 'glass' : 'finish', label: r.label, unit: r.unit, rate_key: `finishes.${k}`, rate: r.typical });
  }
  put({ ref: 'finish:liner', cls: 'finish', label: card.liner.label, unit: card.liner.unit, rate_key: 'liner', rate: card.liner.typical });
  for (const [k, r] of Object.entries(card.edge_band)) put({ ref: `edge:${k}`, cls: 'edge', label: r.label, unit: r.unit, rate_key: `edge_band.${k}`, rate: r.typical });
  for (const [k, r] of Object.entries(card.hardware)) {
    const ref = refOfRate(`hardware.${k}`)!;
    put({ ref, cls: ref.startsWith('profile:') ? 'profile' : 'hardware', label: r.label, unit: r.unit, rate_key: `hardware.${k}`, rate: r.typical });
  }
  put({ ref: 'profile:alu-frame', cls: 'profile', label: 'Aluminium frame for glass shutters', unit: null, rate_key: null, rate: null,
    note: 'The module library states it (alu_frame); the costing has no line for it, so it is not in these modules\' estimates.' });

  const [finishes, shadeRows, brandRows, catalogue, hwRows, styleRows] = await Promise.all([
    rows<{ code: string; name: string }>(`select code, name from finish`),
    rows<{ code: string; name: string; finish_code: string; preview_hex: string | null; status: string; hl_code: string | null; sheet: unknown; texture_url: string | null }>(
      `select s.code, s.name, s.finish_code, s.preview_hex, s.status::text as status, s.hl_code, s.sheet,
              case when a.storage_key is null then null else '/files/' || a.storage_key end as texture_url
         from shade s left join asset a on a.id = s.texture_asset_id`),
    rows<{ code: string; name: string }>(`select code, name from hardware order by name`),
    rows<{ sku_id: string; version_id: string; code: string; name: string; kind: string; category_code: string; category_name: string; generator_key: string;
      width_mm: number | null; height_mm: number | null; depth_mm: number | null; mount: string | null; geometry: Record<string, any> | null;
      slots: { slot_key: string; default_shade: string | null; options: { finish: string; shade: string | null }[] }[] | null;
      parameters: { key: string; options: { value: string }[] | null }[] | null; product_line_code: string | null; brand: string | null; pricing: Record<string, number> | null; thumb: string | null }>(
      `select c.sku_id, c.version_id, c.code, c.name, c.kind::text as kind, c.category_code, c.category_name, c.generator_key, c.width_mm, c.height_mm, c.depth_mm,
              c.mount::text as mount, c.geometry, c.slots, c.parameters, c.product_line_code, c.brand, c.pricing,
              (select f.storage_key from sku_version_asset a join asset f on f.id = a.asset_id where a.version_id = c.version_id and a.role = 'thumbnail' limit 1) as thumb
         from v_catalogue c order by c.category_code, c.code`),
    rows<{ version_id: string; hardware_code: string; component: string }>(`select version_id, hardware_code, component from sku_hardware`),
    rows<{ code: string; name: string; room: string; role: string; shade: string }>(
      `select k.code, k.name, k.room, r.role, r.shade from kitchen_style k,
              lateral (values ('base', k.base_shade), ('wall', k.wall_shade), ('loft', k.loft_shade), ('tall', k.tall_shade), ('accent', k.accent_shade),
                              ('counter', k.counter_shade), ('insert', k.insert_shade), ('profile', k.profile_shade)) r(role, shade)
        where k.status <> 'retired' and r.shade is not null`),
  ]);
  for (const f of finishes) put({ ref: refOfFinish(f.code), cls: GLASSY.test(f.code) ? 'glass' : 'finish', label: f.name, unit: null, rate_key: null, rate: null,
    note: 'Offered on modules; the rate card prices it under another line or not at all.' });
  // a finish named in the rate card takes the finish table's name for display, keeping the rate card's line
  for (const f of finishes) { const d = inputs.get(refOfFinish(f.code)); if (d && d.rate_key) d.label = `${f.name}: ${d.label}`; }
  for (const b of brandRows) put({ ref: `brand:${b.code}`, cls: 'brand', label: b.name, unit: null, rate_key: null, rate: null });
  for (const s of shadeRows) put({ ref: `shade:${s.code}`, cls: 'shade', label: s.name, unit: null, rate_key: null, rate: null, finish: s.finish_code,
    hex: s.preview_hex, texture_url: s.texture_url, hl_code: s.hl_code, on_sheet: s.sheet != null, own_status: s.status });

  // every live SKU: its parts from its own costing, what it offers, what it states
  const voc = await vocab();
  const hwBy = new Map<string, { hardware_code: string; component: string }[]>();
  for (const h of hwRows) hwBy.set(h.version_id, [...(hwBy.get(h.version_id) ?? []), h]);
  const skus: SkuInfo[] = [];
  for (const c of catalogue) {
    const mod = c.geometry?.module ?? null;
    const flags: Record<string, boolean> = mod?.flags ?? {};
    const shutter = (c.slots ?? []).find((s) => s.slot_key === 'shutter');
    const uses: Use[] = [];
    const add = (u: Use) => {
      const same = uses.find((x) => x.ref === u.ref && x.how === u.how && x.component === u.component);
      if (same) { if (u.qty != null) same.qty = Math.round(((same.qty ?? 0) + u.qty) * 100) / 100; } else uses.push(u);
    };
    let bom: BomLine[] | null = null;
    let defaultShutter: string | null = null;
    try {
      const v: VersionFull = await loadVersion(c.version_id);
      const ir = buildGeometry(v, {});
      if (ir && hasCutList(ir)) {
        const cl = cutList(ir, cutListContext(voc, v.slots, {}, v.hardware));
        const cost = costSku(ir, cl, drilling(ir), card, { tier: 'typical' });
        bom = cost.lines.filter((l) => !['Fabrication', 'Delivery'].includes(l.group)).map((l) => ({
          ref: refOfRate(l.rate_key), group: l.group, item: strip(l.item), qty: l.qty, unit: l.unit, rate: l.rate, amount: l.amount,
        }));
        for (const l of bom) {
          if (!l.ref) continue;
          add({ ref: l.ref, how: 'built', qty: l.qty, unit: l.unit });
          if (/outer face of fronts/.test(l.item) && !defaultShutter) defaultShutter = l.ref;
        }
      }
      // its fittings by make and model (rules/hardware.ts), from the module library: a brand switch-off reaches it
      const modId = Number(v.geometry && (v.geometry as { module?: { id?: number } }).module?.id);
      if (modId) {
        const f = factsFor({ code: c.code, kind: c.kind as SkuKind, category_code: c.category_code }, v, await libraryHardware(modId));
        for (const h of f ? hardwareOf(f) : []) {
          const make = makeCode(h.make);
          if (make) add({ ref: `brand:${make}`, how: 'built', qty: h.qty, unit: h.unit, component: `${h.component}: ${h.model}` });
        }
      }
    } catch { /* no model to cost: furniture, appliances, surfaces */ }
    for (const s of c.slots ?? []) {
      for (const o of s.options ?? []) add({ ref: refOfFinish(o.finish), how: 'offered', qty: null, unit: null, component: s.slot_key });
      if (s.default_shade) add({ ref: `shade:${s.default_shade}`, how: 'default', qty: null, unit: null, component: s.slot_key });
    }
    const handleParam = (c.parameters ?? []).find((p) => p.key === 'handle');
    const handles = (handleParam?.options ?? []).map((o) => o.value);
    for (const h of handles) if (HANDLE_REF[h]) add({ ref: HANDLE_REF[h], how: 'offered', qty: null, unit: null, component: 'handle' });
    if (flags.alu_frame) add({ ref: 'profile:alu-frame', how: 'stated', qty: null, unit: null, component: 'glass shutter frame' });
    for (const h of hwBy.get(c.version_id) ?? []) add({ ref: `brand:${h.hardware_code}`, how: 'stated', qty: null, unit: null, component: h.component });
    skus.push({
      sku_id: c.sku_id, version_id: c.version_id, code: c.code, name: c.name, kind: c.kind, category_code: c.category_code, category_name: c.category_name,
      generator_key: c.generator_key, width_mm: c.width_mm, height_mm: c.height_mm, depth_mm: c.depth_mm, mount: c.mount,
      module_code: mod?.code ?? null, module_id: mod?.id ?? null, module_combo: mod?.front_combo ?? null, module_class: mod?.module_class ?? null, flags, product_line: c.product_line_code, brand: c.brand, status: 'current',
      price: c.pricing?.mrp ?? null, thumbnail: c.thumb ? `/files/${c.thumb}` : null,
      shutter_finishes: (shutter?.options ?? []).map((o) => o.finish), default_shutter: defaultShutter ? defaultShutter.split(':')[1] : null,
      default_shade: shutter?.default_shade ?? null, handles, uses, bom, costed: bom != null,
    });
  }
  // discontinued SKUs at the version they last went out at: in their group, to be put back from there; no parts list
  const gone = await rows<{ sku_id: string; version_id: string; code: string; name: string; kind: string; category_code: string; category_name: string; generator_key: string;
    width_mm: number | null; height_mm: number | null; depth_mm: number | null; mount: string | null; geometry: Record<string, any> | null; product_line_code: string | null; brand: string | null;
    pricing: Record<string, number> | null; thumb: string | null }>(
    `select s.id as sku_id, v.id as version_id, s.code, s.name, s.kind::text as kind, c.code as category_code, c.name as category_name, v.generator_key,
            v.width_mm, v.height_mm, v.depth_mm, v.mount::text as mount, v.geometry, s.product_line_code, s.brand, v.pricing,
            (select f.storage_key from sku_version_asset a join asset f on f.id = a.asset_id where a.version_id = v.id and a.role = 'thumbnail' limit 1) as thumb
       from sku s join sku_version v on v.id = s.current_version_id join category c on c.id = s.category_id
      where s.status = 'discontinued' order by c.code, s.code`);
  for (const c of gone) {
    const mod = c.geometry?.module ?? null;
    skus.push({ sku_id: c.sku_id, version_id: c.version_id, code: c.code, name: c.name, kind: c.kind, category_code: c.category_code, category_name: c.category_name,
      generator_key: c.generator_key, width_mm: c.width_mm, height_mm: c.height_mm, depth_mm: c.depth_mm, mount: c.mount, module_code: mod?.code ?? null, module_id: mod?.id ?? null, module_combo: mod?.front_combo ?? null,
      module_class: mod?.module_class ?? null, flags: mod?.flags ?? {}, product_line: c.product_line_code, brand: c.brand, status: 'discontinued', price: c.pricing?.mrp ?? null,
      thumbnail: c.thumb ? `/files/${c.thumb}` : null, shutter_finishes: [], default_shutter: null, default_shade: null, handles: [], uses: [], bom: null, costed: false });
  }
  // the handle models, after the SKUs: what each fits is counted on the live units that offer that handle option
  const live = skus.filter((x) => x.status === 'current');
  const fitsUnits = { bar: live.filter((x) => x.handles.includes('bar')).length, knob: live.filter((x) => x.handles.includes('knob')).length,
    long: live.filter((x) => x.uses.some((u) => u.ref === 'hardware:handle-long' && u.how === 'built')).length };
  for (const f of handleFiles()) {
    const doc = JSON.parse(fs.readFileSync(path.join(HANDLES_DIR, f), 'utf8')) as { make: string; items: Omit<HandleModel, 'make' | 'make_label' | 'fits_units'>[] };
    const makeLabel = brandRows.find((b) => b.code === doc.make)?.name ?? doc.make;
    for (const it of doc.items) {
      const size = it.cc_mm && it.type !== 'profile' ? `${it.cc_mm} mm` : `${it.l_mm} mm`;
      put({ ref: `handle:${doc.make}-${it.order_no}`, cls: 'handle', label: `${makeLabel} ${it.model} ${HANDLE_TYPE[it.type]}, ${size}, ${it.finish} (${it.order_no})`, unit: 'piece',
        rate_key: null, rate: null, note: `${makeLabel} India states no price: units are costed on the rate card's handle lines.`,
        handle: { ...it, make: doc.make, make_label: makeLabel, fits_units: it.fits ? fitsUnits[it.fits] : 0 } });
    }
  }
  const styles = styleRows.map((s) => ({ ref: `shade:${s.shade}`, style: s.code, name: s.name, room: s.room, role: s.role }));
  return { at: new Date().toISOString(), fingerprint, inputs: [...inputs.values()], skus, styles };
}

/** The 3D close-ups a SKU has (web/src/three/CloseUp.tsx), from what it is built with. */
export function closeupsOf(s: SkuInfo): string[] {
  const has = (r: string) => s.uses.some((u) => u.ref === r && (u.how === 'built' || u.how === 'stated'));
  const out: string[] = [];
  if (has('hardware:hinge')) out.push('hinge');
  if (has('hardware:drawer-runner')) out.push('runner');
  if (has('hardware:handle') || has('hardware:handle-long')) out.push('handle');
  if (has('hardware:knob')) out.push('knob');
  if (has('profile:gola-m') || has('profile:gola-c-m')) out.push('gola');
  if (s.uses.some((u) => u.how === 'built' && u.ref.startsWith('glass:glass'))) out.push('glass');
  return out;
}

/** Readable name for any ref. */
export function labelOf(p: Parts, ref: string): string {
  if (ref.startsWith('sku:')) { const s = p.skus.find((x) => x.code === ref.slice(4)); return s ? s.name : ref.slice(4); }
  return p.inputs.find((i) => i.ref === ref)?.label ?? ref;
}

// Data access for SKUs. Every rule that matters (immutability, one live
// version, publish checks) lives in db/schema.sql; this layer shapes rows
// into the API types and keeps derived values in sync with the geometry.

import {
  buildGeometry, CATALOGUE_INFO, currentRuleSet, getGenerator, type CatalogueLine, type Evidence, type HardwareLine, type InterfaceLine, type InterfaceMatch, type MaterialSlot, type Parameter,
  type ReferenceDoc, type ReviewEvent, type Sku, type SkuKind, type SkuOrigin, type ValidationIssue, type VersionAsset,
  type VersionBody, type VersionFull, type MountType, type PricingModel, type Part,
} from '@sku/core';
import { db, one, rows, tx, type Queryable } from '../db.js';
import { scaleCheck } from './glb.js';
import { productTwinOf } from './families.js';
import { rulesFor, ruleErrors, withRules } from './rulebook.js';
import { buildIssues, evaluateRules, factsFor, PRESET_KEY, RULEBOOK, ruleIssues, toDraft } from '@sku/core';

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// ------------------------------------------------------------------ reads --

export async function loadVersion(id: string, on: Queryable = db): Promise<VersionFull> {
  const v = await one<VersionFull>(`select * from sku_version where id = $1`, [id], on);
  if (!v) throw new HttpError(404, 'Version not found');
  const [parameters, slots, hardware, interfaces, evidence, assets] = await Promise.all([
    rows<Parameter>(`select key, label, type, scope, unit, min_value, max_value, step, options, default_value, sort_order
                     from sku_parameter where version_id = $1 order by sort_order, key`, [id], on),
    rows<MaterialSlot>(`select m.slot_key, m.label, m.substrate_code, m.default_shade_code, m.sort_order,
                          coalesce(jsonb_agg(jsonb_build_object('finish_code', o.finish_code, 'shade_code', o.shade_code))
                                   filter (where o.finish_code is not null), '[]') as options
                        from sku_material_slot m
                        left join sku_slot_option o on o.version_id = m.version_id and o.slot_key = m.slot_key
                        where m.version_id = $1 group by m.version_id, m.slot_key order by m.sort_order`, [id], on),
    rows<HardwareLine>(`select hardware_code, component, qty_rule, model, part_no from sku_hardware where version_id = $1 order by hardware_code, component`, [id], on),
    rows<InterfaceLine>(`select interface_code, role, spec from sku_interface where version_id = $1 order by role, interface_code`, [id], on),
    rows<Evidence>(`select field_path, value, reference_id, locator, quote, method, confidence, agent_run_id, confirmed_by, confirmed_at
                    from field_evidence where version_id = $1 order by field_path`, [id], on),
    rows<VersionAsset>(`select a.role, a.asset_id, f.storage_key, f.file_name, f.mime_type
                        from sku_version_asset a join asset f on f.id = a.asset_id where a.version_id = $1`, [id], on),
  ]);
  return { ...v, parameters, slots, hardware, interfaces, evidence, assets } as VersionFull;
}

export async function getSku(id: string, on: Queryable = db): Promise<Sku> {
  // its old codes (sku_alias: a SKU re-coded to its family code keeps the codes it was known by), oldest first
  const s = await one<Sku>(`select s.*, c.code as category_code, c.name as category_name,
                                   coalesce((select array_agg(a.code order by a.created_at, a.code) from sku_alias a where a.sku_id = s.id), '{}') as aliases
                            from sku s join category c on c.id = s.category_id where s.id = $1`, [id], on);
  if (!s) throw new HttpError(404, 'SKU not found');
  return s;
}

export async function getBundle(skuId: string, versionId?: string) {
  const sku = await getSku(skuId);
  const versions = await rows<{ id: string; version_no: number; state: string; published_at: string | null }>(
    `select id, version_no, state, published_at, created_at from sku_version where sku_id = $1 order by version_no desc`, [skuId]);
  const pick = versionId
    ? versions.find((v) => v.id === versionId)
    : versions.find((v) => v.state === 'draft' || v.state === 'in_review') ?? versions.find((v) => v.id === sku.current_version_id) ?? versions[0];
  if (!pick) throw new HttpError(404, 'Version not found');
  const [version, references, events, validation, matches] = await Promise.all([
    loadVersion(pick.id),
    listReferences(skuId),
    rows<ReviewEvent>(`select e.id, e.action, e.actor, e.comment, e.created_at, v.version_no
                       from review_event e left join sku_version v on v.id = e.version_id
                       where e.sku_id = $1 order by e.created_at desc, e.id desc limit 50`, [skuId]),
    rows<ValidationIssue>(`select level, code, field, message from validate_sku_version($1)`, [pick.id]),
    interfaceMatches(pick.id),
  ]);
  // the construction rulebook: what it works out for this SKU, and what it finds (part of the system check)
  const ran = await rulesFor(sku, version).catch(() => null);
  if (ran) validation.push(...ruleIssues(ran.outcome).map((i) => ({ level: i.level, code: i.code, field: i.field, message: i.message }) as ValidationIssue));
  // the build check: a part of no size at any setting it is offered (core buildCheck.ts)
  validation.push(...buildIssues(version));
  // the price rule: what it costs us times its markup, by what each part of it is; a price under the margin floor at the
  // deepest discount fails (services/priceRule.ts, PD 21 Oct 2026)
  let priceError: string | null = null;
  const priced = await import('./priceRule.js').then((m) => m.priceRuleCheck(sku, version)).catch((e: Error) => { priceError = e.message; return null; });
  if (priced) validation.push(...priced.issues);
  else validation.push({ level: 'warning', code: 'W_PRICE_NO_COST', field: 'pricing', message: `The price rule could not run: ${priceError}` } as ValidationIssue);
  return { sku, versions, version, references, events, validation, matches, rules: ran?.outcome ?? null, rule_context: ran?.context ?? null, price_rule: priced?.rule ?? null };
}

export async function listReferences(skuId: string, on: Queryable = db): Promise<ReferenceDoc[]> {
  return rows<ReferenceDoc>(`select r.*, a.storage_key, a.mime_type, a.file_name, a.byte_size, a.meta ->> 'pages' as pages
                             from reference_doc r left join asset a on a.id = r.asset_id
                             where r.sku_id = $1 order by r.created_at`, [skuId], on);
}

async function interfaceMatches(versionId: string): Promise<InterfaceMatch[]> {
  const found = await rows<InterfaceMatch & { other_version_no: number }>(`
    select m.interface_code, 'requires' as role, ov.sku_id as other_sku_id, s.code as other_code, s.name as other_name,
           ov.state as other_state, ov.version_no as other_version_no, m.fits, m.detail
      from v_interface_match m
      join sku_version ov on ov.id = m.provider_version_id
      join sku s on s.id = ov.sku_id
     where m.requirer_version_id = $1 and ov.state <> 'superseded' and s.status not in ('discontinued', 'archived')
    union all
    select m.interface_code, 'provides', ov.sku_id, s.code, s.name, ov.state, ov.version_no, m.fits, m.detail
      from v_interface_match m
      join sku_version ov on ov.id = m.requirer_version_id
      join sku s on s.id = ov.sku_id
     where m.provider_version_id = $1 and ov.state <> 'superseded' and s.status not in ('discontinued', 'archived')`, [versionId]);
  // one row per other SKU: its newest live-or-open version
  const best = new Map<string, InterfaceMatch & { other_version_no: number }>();
  for (const m of found) {
    const k = `${m.role}|${m.interface_code}|${m.other_sku_id}`;
    if (!best.has(k) || best.get(k)!.other_version_no < m.other_version_no) best.set(k, m);
  }
  return [...best.values()];
}

// The system check's error count for each version, kept (PD, 20 Oct 2026: the catalogue loads very slowly): a list ran
// the whole check on every SKU each time. A count is kept against the version as it was when counted (its last save and
// how many references its SKU has), so a save or a new reference counts it again and nothing else does.
const errorCounts = new Map<string, number>();

/** Every SKU as the cards show it. A card draws its model from its parameters' values, so each parameter comes with its
 *  value and range only, not the option lists the editor offers (they were three quarters of the list). */
export async function listLibrary(f: { kind?: string; q?: string; status?: string; catalogue?: string }) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (f.kind) { params.push(f.kind); where.push(`l.kind = $${params.length}::sku_kind`); }
  const line = CATALOGUE_INFO[f.catalogue as CatalogueLine];
  if (line) { params.push(line.kinds); where.push(`l.kind = any($${params.length}::sku_kind[])`); }
  if (f.status) { params.push(f.status); where.push(`l.status = $${params.length}::sku_status`); }
  if (f.q) { params.push(`%${f.q}%`); where.push(`(l.code ilike $${params.length} or l.name ilike $${params.length} or l.category_name ilike $${params.length})`); }
  const paramsOf = (v: string) => `coalesce((select jsonb_agg(jsonb_build_object('key', p.key, 'type', p.type, 'default_value', p.default_value,
      'min_value', p.min_value, 'max_value', p.max_value, 'step', p.step) order by p.sort_order) from sku_parameter p where p.version_id = ${v}.id), '[]')`;
  const list = await rows<Record<string, unknown> & { latest_version_id: string; version_touched: string; reference_count: number }>(`
    select l.*, v.updated_at::text as version_touched,
      jsonb_build_object(
        'generator_key', v.generator_key, 'geometry', v.geometry, 'width_mm', v.width_mm, 'depth_mm', v.depth_mm, 'height_mm', v.height_mm,
        'parameters', ${paramsOf('v')},
        'shades', coalesce((select jsonb_object_agg(m.slot_key, m.default_shade_code) from sku_material_slot m where m.version_id = v.id), '{}')
      ) as build,
      -- the live version's definition, so a card can draw the live model; when it is the version above, the card draws that
      case when cv.id is null or cv.id = v.id then null else jsonb_build_object(
        'generator_key', cv.generator_key, 'geometry', cv.geometry, 'width_mm', cv.width_mm, 'depth_mm', cv.depth_mm, 'height_mm', cv.height_mm,
        'parameters', ${paramsOf('cv')},
        'shades', coalesce((select jsonb_object_agg(m.slot_key, m.default_shade_code) from sku_material_slot m where m.version_id = cv.id), '{}')
      ) end as live_build,
      -- maker-checker: who made the open version, who sent it, and the last word from a Category checker
      v.created_by as maker, v.edited_by, v.submitted_at,
      (select e.actor from review_event e where e.version_id = v.id and e.action = 'submitted' order by e.created_at desc limit 1) as submitted_by,
      (v.state = 'draft' and (select e.action from review_event e where e.version_id = v.id and e.action in ('submitted', 'rejected')
        order by e.created_at desc limit 1) = 'rejected') as sent_back,
      (select jsonb_build_object('actor', e.actor, 'comment', e.comment, 'at', e.created_at) from review_event e
        where e.version_id = v.id and e.action = 'rejected' order by e.created_at desc limit 1) as last_sent_back,
      -- the live version, when there is one
      cv.version_no as live_version_no, cv.published_at as live_at, cv.pricing_model as live_pricing_model, cv.pricing as live_pricing,
      cv.width_mm as live_width_mm, cv.depth_mm as live_depth_mm, cv.height_mm as live_height_mm,
      (select f.storage_key from sku_version_asset a join asset f on f.id = a.asset_id where a.version_id = cv.id and a.role = 'thumbnail') as live_thumbnail_key,
      (select e.actor from review_event e where e.version_id = cv.id and e.action = 'published' order by e.created_at desc limit 1) as approved_by
    from v_sku_library l
    join sku_version v on v.id = l.latest_version_id
    left join sku_version cv on cv.id = l.current_version_id
    ${where.length ? `where ${where.join(' and ')}` : ''}
    order by l.updated_at desc`, params);
  const keyOf = (r: { latest_version_id: string; version_touched: string; reference_count: number }) => `${r.latest_version_id}|${r.version_touched}|${r.reference_count}`;
  const miss = list.filter((r) => !errorCounts.has(keyOf(r)));
  if (miss.length) {
    const counted = await rows<{ id: string; n: number }>(`select v.id::text as id, (select count(*) filter (where level = 'error') from validate_sku_version(v.id))::int as n
      from sku_version v where v.id = any($1::uuid[])`, [miss.map((r) => r.latest_version_id)]);
    const by = new Map(counted.map((c) => [c.id, c.n]));
    for (const r of miss) errorCounts.set(keyOf(r), by.get(r.latest_version_id) ?? 0);
  }
  return list.map((r) => { const { version_touched: _t, ...row } = r; return { ...row, error_count: errorCounts.get(keyOf(r)) ?? 0 }; });
}

// ------------------------------------------------------------------ writes --

const DEFAULT_SLOT_FINISHES: Record<string, string[]> = {
  // shutters: high-gloss laminate and glass as well since 11 Oct 2026 (kitchen and wardrobe styles use them); laminate stays first, the default
  shutter: ['laminate', 'high-gloss', 'acrylic', 'pu', 'glass'], carcass: ['prelam'], worktop: ['stone'], ceiling: ['paint'],
  upholstery: ['fabric'], legs: ['veneer', 'metal'], top: ['veneer', 'stone'], body: ['laminate'], surface: ['paint'],
};

const MOUNT_FOR: Record<string, MountType> = { 'modular.wallUnit@1': 'wall', 'ceiling.falseCeiling@1': 'hosted' };
const DEFAULT_MOUNT: Record<SkuKind, MountType> = { parametric: 'floor', hosted: 'hosted', fixed: 'floor', surface: 'none', site: 'floor' };
const DEFAULT_PRICING: Record<SkuKind, PricingModel> = { parametric: 'per_length', hosted: 'composite', fixed: 'fixed', surface: 'per_area', site: 'fixed' };

export interface CreateSkuInput {
  code: string; name: string; kind: SkuKind; category_code: string;
  generator_key?: string | null; brand?: string | null; product_line_code?: string | null;
  param_defaults?: Record<string, string | number | boolean>;
  /** concept: made from an outside photo (see SkuOrigin) */
  origin?: SkuOrigin;
}

export async function createSku(input: CreateSkuInput, actor: string, comment?: string): Promise<string> {
  const g = getGenerator(input.generator_key);
  if (input.generator_key && !g) throw new HttpError(400, `Unknown generator ${input.generator_key}`);
  if (g && !g.kinds.includes(input.kind)) throw new HttpError(400, `${g.label} does not make ${input.kind} SKUs`);
  return tx(async (t) => {
    const cat = await one<{ id: number; product_line_code: string | null }>(`select id, product_line_code from category where code = $1`, [input.category_code], t);
    if (!cat) throw new HttpError(400, `Unknown category ${input.category_code}`);
    const sku = (await one<{ id: string }>(
      `insert into sku (code, name, kind, category_id, product_line_code, brand, created_by, origin)
       values (upper($1), $2, $3, $4, $5, $6, $7, $8) returning id`,
      [input.code.trim(), input.name.trim(), input.kind, cat.id, input.product_line_code ?? cat.product_line_code, input.brand || null, actor, input.origin ?? 'catalogue'], t))!;
    const ver = (await one<{ id: string }>(
      `insert into sku_version (sku_id, version_no, generator_key, mount, pricing_model, created_by)
       values ($1, 1, $2, $3, $4, $5) returning id`,
      [sku.id, g?.key ?? null, (g?.mountFor?.(Object.fromEntries(resolveDefaults(g.params, input.param_defaults).map((p) => [p.key, p.default_value])))) ?? (g && MOUNT_FOR[g.key]) ?? DEFAULT_MOUNT[input.kind], DEFAULT_PRICING[input.kind], actor], t))!;
    if (g) {
      for (const [i, p] of resolveDefaults(g.params, input.param_defaults).entries()) await insertParam(ver.id, p, i, t);
      const shades = await rows<{ code: string; finish_code: string }>(`select code, finish_code from shade where status = 'current' order by code`, [], t);
      for (const [i, sl] of g.slots.entries()) {
        // a wardrobe's shutters can be mirror too (sliding wardrobes with mirror panels)
        const finishes = [...(sl.finishes ?? DEFAULT_SLOT_FINISHES[sl.slot_key] ?? ['laminate']),
          ...(!sl.finishes && sl.slot_key === 'shutter' && input.category_code.startsWith('bedroom-wardrobe') ? ['mirror'] : [])];
        const def = (sl.default_shade && shades.some((sh) => sh.code === sl.default_shade) ? sl.default_shade : null)
          ?? shades.find((sh) => sh.finish_code === finishes[0])?.code ?? null;
        await one(`insert into sku_material_slot (version_id, slot_key, label, substrate_code, default_shade_code, sort_order) values ($1,$2,$3,$4,$5,$6)`,
          [ver.id, sl.slot_key, sl.label, sl.substrate_code ?? null, def, i], t);
        for (const f of finishes) await one(`insert into sku_slot_option (version_id, slot_key, finish_code) values ($1,$2,$3)`, [ver.id, sl.slot_key, f], t);
      }
    }
    await one(`insert into review_event (sku_id, version_id, action, actor, comment) values ($1, $2, 'created', $3, $4)`, [sku.id, ver.id, actor, comment ?? null], t);
    return sku.id;
  });
}

/** A new made-to-measure draft saved once, so what its generator and the rules work out (its size, a price estimate
 *  and the source it cites) is there from the start instead of being asked for. Library modules and presets are
 *  saved by their own makers once their definition is in. */
export async function settleNewDraft(skuId: string, actor: string) {
  const b = await getBundle(skuId);
  const g = b.version.generator_key;
  if (b.version.state !== 'draft' || b.sku.kind !== 'parametric' || !g || g === PRESET_KEY || g === 'nucleus.module@1') return;
  const d = toDraft(b.sku, b.version);
  await saveDraft(b.version.id, d.sku, d.body, actor);
}

async function insertParam(versionId: string, p: Parameter, i: number, t: Queryable) {
  await one(`insert into sku_parameter (version_id, key, label, type, scope, unit, min_value, max_value, step, options, default_value, sort_order)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [versionId, p.key, p.label, p.type, p.scope ?? 'sku', p.unit ?? null, p.min_value ?? null, p.max_value ?? null, p.step ?? null,
     p.type === 'enum' ? JSON.stringify(p.options ?? []) : null, JSON.stringify(p.default_value), i], t);
}

export interface SkuPatch {
  name: string; category_code: string; brand?: string | null; family_code?: string | null;
  product_line_code?: string | null; ontology_id?: string | null;
}

const DERIVED = { method: 'derived' as const, locator: 'Generated from parameter defaults', confidence: 'high' as const };

/** Replace a draft's whole body. Derived values are recomputed, never trusted from the client. */
export async function saveDraft(versionId: string, patch: SkuPatch, body: VersionBody, actor: string) {
  // the rulebook's values go in first (outside the transaction: it may add the references they cite)
  const pre = await one<{ sku_id: string; state: string }>(`select sku_id, state from sku_version where id = $1`, [versionId]);
  if (pre?.state === 'draft') body = await withRules(await getSku(pre.sku_id), body, actor);
  return tx(async (t) => {
    const v = await one<{ sku_id: string; state: string }>(`select sku_id, state from sku_version where id = $1 for update`, [versionId], t);
    if (!v) throw new HttpError(404, 'Version not found');
    if (v.state !== 'draft') throw new HttpError(422, `This version is ${v.state.replace('_', ' ')}; only drafts can be edited`);
    const sku = await getSku(v.sku_id, t);
    const cat = await one<{ id: number }>(`select id from category where code = $1`, [patch.category_code], t);
    if (!cat) throw new HttpError(400, `Unknown category ${patch.category_code}`);
    const g = getGenerator(body.generator_key);
    if (body.generator_key && !g) throw new HttpError(400, `Unknown generator ${body.generator_key}`);
    if (g && !g.kinds.includes(sku.kind)) throw new HttpError(400, `${g.label} does not make ${sku.kind} SKUs`);

    let evidence = body.evidence.filter((e) => e.field_path);
    let interfaces = body.interfaces;
    let { width_mm, depth_mm, height_mm } = body;

    // Slots a generator restricts (pre-lam internals) take only their allowed finishes.
    for (const sl of body.slots) {
      const allowed = g?.slots.find((t) => t.slot_key === sl.slot_key)?.finishes;
      const bad = allowed ? sl.options.filter((o) => !allowed.includes(o.finish_code)) : [];
      if (bad.length) throw new HttpError(400, `${sl.label} takes only ${allowed!.join(', ')} finishes, not ${[...new Set(bad.map((o) => o.finish_code))].join(', ')}`);
    }

    // Hosted internals derive what bay they need from the geometry.
    if (sku.kind === 'hosted' && g) {
      const ir = buildGeometry({ ...body, parameters: body.parameters });
      for (const di of ir?.interfaces ?? []) {
        interfaces = [...interfaces.filter((i) => !(i.interface_code === di.interface_code && i.role === di.role)), di];
        const path = `interface.${di.interface_code}.${di.role}`;
        evidence = [...evidence.filter((e) => e.field_path !== path), { field_path: path, value: di.spec, ...DERIVED }];
      }
    }

    // Parametric: nominal size and provided interfaces come from the geometry.
    if (sku.kind === 'parametric' && g) {
      const ir = buildGeometry({ ...body, parameters: body.parameters });
      if (ir) {
        width_mm = Math.round(ir.bounds.w * 10) / 10;
        depth_mm = Math.round(ir.bounds.d * 10) / 10;
        height_mm = Math.round(ir.bounds.h * 10) / 10;
        const dimEv = (['width_mm', 'depth_mm', 'height_mm'] as const).map((f) => ({ field_path: f, value: { width_mm, depth_mm, height_mm }[f], ...DERIVED }));
        evidence = [...evidence.filter((e) => !dimEv.some((d) => d.field_path === e.field_path)), ...dimEv];
        for (const di of ir.interfaces ?? []) {
          interfaces = [...interfaces.filter((i) => !(i.interface_code === di.interface_code && i.role === di.role)), di];
          const path = `interface.${di.interface_code}.${di.role}`;
          evidence = [...evidence.filter((e) => e.field_path !== path), { field_path: path, value: di.spec, ...DERIVED }];
        }
      }
    }

    // Keep the uploaded model's scale check in step with the stated size.
    const geometry = { ...body.geometry };
    if (geometry.model) {
      geometry.model = { ...geometry.model, ...scaleCheck(geometry.model, { w: width_mm, h: height_mm, d: depth_mm }, geometry.model.rot_y_deg ?? 0) };
    }

    await one(`update sku set name = $2, category_id = $3, brand = $4, family_code = $5, product_line_code = $6, ontology_id = $7 where id = $1`,
      [sku.id, patch.name.trim(), cat.id, patch.brand || null, patch.family_code || null, patch.product_line_code || null, patch.ontology_id || null], t);
    await one(`update sku_version set label = $2, generator_key = $3, mount = $4, width_mm = $5, depth_mm = $6, height_mm = $7,
                 placement = $8, geometry = $9, pricing_model = $10, pricing = $11, notes = $12,
                 edited_by = case when lower($13) = any(select lower(x) from unnest(edited_by) x) then edited_by else edited_by || $13 end
               where id = $1`,
      [versionId, body.label || null, g?.key ?? null, body.mount, width_mm ?? null, depth_mm ?? null, height_mm ?? null,
       body.placement ?? {}, geometry, body.pricing_model ?? null, body.pricing ?? {}, body.notes || null, actor], t);

    for (const table of ['sku_parameter', 'sku_material_slot', 'sku_hardware', 'sku_interface', 'field_evidence'])
      await t.query(`delete from ${table} where version_id = $1`, [versionId]);
    for (const [i, p] of body.parameters.entries()) await insertParam(versionId, p, i, t);
    for (const [i, sl] of body.slots.entries()) {
      await one(`insert into sku_material_slot (version_id, slot_key, label, substrate_code, default_shade_code, sort_order) values ($1,$2,$3,$4,$5,$6)`,
        [versionId, sl.slot_key, sl.label, sl.substrate_code || null, sl.default_shade_code || null, i], t);
      const seen = new Set<string>();
      for (const o of sl.options) {
        const k = `${o.finish_code}|${o.shade_code ?? ''}`;
        if (seen.has(k)) continue;
        seen.add(k);
        await one(`insert into sku_slot_option (version_id, slot_key, finish_code, shade_code) values ($1,$2,$3,$4)`, [versionId, sl.slot_key, o.finish_code, o.shade_code || null], t);
      }
    }
    for (const h of body.hardware) {
      // a make the library names that the brands don't list yet (hardware by make and model) is added as a brand
      await one(`insert into hardware (code, name) values ($1, $2) on conflict do nothing`, [h.hardware_code, h.hardware_code.replace(/(^|-)([a-z])/g, (_, a, c) => `${a ? ' ' : ''}${c.toUpperCase()}`)], t);
      await one(`insert into sku_hardware (version_id, hardware_code, component, qty_rule, model, part_no) values ($1,$2,$3,$4,$5,$6) on conflict do nothing`,
        [versionId, h.hardware_code, h.component.trim(), h.qty_rule || null, h.model || null, h.part_no || null], t);
    }
    for (const i of interfaces)
      await one(`insert into sku_interface (version_id, interface_code, role, spec) values ($1,$2,$3,$4) on conflict do nothing`,
        [versionId, i.interface_code, i.role, i.spec ?? {}], t);
    for (const e of evidence) {
      const confirmed = Boolean(e.confirmed_by);
      await one(`insert into field_evidence (version_id, field_path, value, reference_id, locator, quote, method, confidence,
                   agent_run_id, confirmed_by, confirmed_at)
                 values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) on conflict (version_id, field_path) do nothing`,
        [versionId, e.field_path, JSON.stringify(e.value ?? null), e.reference_id || null, e.locator || null, e.quote || null, e.method,
         e.confidence || null, e.agent_run_id ?? null, confirmed ? e.confirmed_by : null,
         confirmed ? (e.confirmed_at ?? new Date().toISOString()) : null], t);
    }
    void actor;
    return sku.id;
  });
}

export async function runWorkflow(action: 'submit' | 'reject' | 'publish' | 'recall', versionId: string, actor: string, comment?: string | null) {
  const fn = { submit: 'submit_sku_version', reject: 'reject_sku_version', publish: 'publish_sku_version', recall: 'recall_sku_version' }[action];
  // the system check includes the construction rulebook: an error-level finding stops it going on
  if (action === 'submit' || action === 'publish') {
    const v = await loadVersion(versionId);
    const sku = await getSku(v.sku_id);
    const errs = await ruleErrors(sku, v);
    // the build check: a piece drawn inside out at a setting it is offered goes no further (PD, 21 Oct 2026)
    errs.push(...buildIssues(v).filter((i) => i.level === 'error').map((i) => i.message));
    // the price rule: a price under the margin floor goes no further (PD, 21 Oct 2026)
    const priced = await import('./priceRule.js').then((m) => m.priceRuleCheck(sku, v));
    errs.push(...priced.issues.filter((i) => i.level === 'error').map((i) => i.message));
    // one SKU per product (policy.one-product): a bought-in piece that repeats a live one goes no further
    const twin = await productTwinOf(sku, v);
    if (twin) errs.push(`${sku.code} is the same product as ${twin} (same name, category and size): one SKU per product. Use ${twin}, or close one.`);
    if (errs.length) throw new HttpError(422, `The system check fails: ${errs.join('; ')}`);
  }
  // the rule set the check ran is kept with the version (rules/ruleset.ts), written as it goes on: a published version
  // is frozen, so it is set in the same step, before the state changes
  await db.transaction(async (t) => {
    if (action === 'submit' || action === 'publish') await t.query(`update sku_version set ${action === 'submit' ? 'submitted_rules' : 'published_rules'} = $2 where id = $1`, [versionId, currentRuleSet().version]);
    await t.query(`select ${fn}($1, $2, $3)`, [versionId, actor, comment ?? null]);
  });
  const v = await one<{ sku_id: string }>(`select sku_id from sku_version where id = $1`, [versionId]);
  return v!.sku_id;
}

/** Discard a version that never went live (a draft, or one waiting for check): it and what hangs on it go; the live
 *  version stays as it is. (21 Oct 2026: versions a bulk job made by mistake, of SKUs it should not have touched.) */
export async function discardVersion(versionId: string, actor: string): Promise<string> {
  const v = await one<{ sku_id: string; state: string; current: string | null; code: string }>(
    `select v.sku_id, v.state, s.current_version_id as current, s.code from sku_version v join sku s on s.id = v.sku_id where v.id = $1`, [versionId]);
  if (!v) throw new HttpError(404, 'Version not found');
  if (v.current === versionId || !['draft', 'in_review'].includes(v.state)) throw new HttpError(422, `${v.code}: only a version that never went live can be discarded`);
  await db.query(`delete from sku_version where id = $1`, [versionId]);
  void actor;
  return v.sku_id;
}

/** The Category checker confirms sizes estimated from a photo (all, or the fields named): recorded under their name. */
export async function confirmEstimates(versionId: string, actor: string, fields?: string[] | null): Promise<number> {
  const r = await one<{ n: number }>(`select confirm_estimates($1, $2, $3) as n`, [versionId, actor, fields?.length ? fields : null]);
  return r?.n ?? 0;
}

export async function startNewVersion(skuId: string, actor: string): Promise<string> {
  const r = await one<{ id: string }>(`select start_new_version($1, $2) as id`, [skuId, actor]);
  return r!.id;
}

export async function deleteDraftSku(skuId: string) {
  const live = await one(`select 1 from sku_version where sku_id = $1 and state in ('published', 'superseded') limit 1`, [skuId]);
  if (live) throw new HttpError(422, 'This SKU has been published. Discontinue it instead of deleting it.');
  await db.query(`delete from sku where id = $1`, [skuId]);
}

// ----------------------------------------------------------------- colours --

export async function shadeColors(): Promise<Map<string, string>> {
  const rs = await rows<{ code: string; preview_hex: string | null }>(`select code, preview_hex from shade`);
  return new Map(rs.filter((r) => r.preview_hex).map((r) => [r.code, r.preview_hex!]));
}

export function colorResolver(slots: MaterialSlot[], colors: Map<string, string>, pick: Record<string, string> = {}) {
  return (p: Part) => {
    if (!p.slot) return p.color ?? '#c8ccd1';
    const shade = pick[p.slot] ?? slots.find((s) => s.slot_key === p.slot)?.default_shade_code;
    return (shade && colors.get(shade)) || '#d8d2c8';
  };
}

/** Starting values for a new SKU's parameters, kept only when valid for the parameter. */
function resolveDefaults(params: Parameter[], overrides: Record<string, string | number | boolean> = {}): Parameter[] {
  return params.map((p) => {
    const v = overrides[p.key];
    if (v === undefined) return p;
    const ok = p.type === 'enum' ? p.options?.some((o) => o.value === v)
      : p.type === 'number' ? typeof v === 'number' && (p.min_value == null || v >= p.min_value) && (p.max_value == null || v <= p.max_value)
      : p.type === 'boolean' ? typeof v === 'boolean' : typeof v === 'string';
    return ok ? { ...p, default_value: v } : p;
  });
}

// ----------------------------------------------------------- model check --

/** Every live library-module SKU with what the construction rules find on its live model: the Live page's
 *  Model check. The model is built now, from the approved definition, so a generator change shows here. */
export async function modelCheck() {
  const live = await rows<{ sku_id: string; version_id: string; latest_state: string }>(
    `select s.id as sku_id, s.current_version_id as version_id,
            (select v2.state from sku_version v2 where v2.sku_id = s.id order by v2.version_no desc limit 1) as latest_state
       from sku s join sku_version v on v.id = s.current_version_id
      where s.status = 'current' and v.generator_key in ('nucleus.module@1', 'preset.assembly@1') order by s.code`);
  const out = [];
  for (const r of live) {
    const [sku, v] = await Promise.all([getSku(r.sku_id), loadVersion(r.version_id)]);
    // a preset: its own rules, against its parts as they are live now
    const preset = v.generator_key === 'preset.assembly@1';
    const facts = preset ? null : factsFor(sku, v, {});
    if (!preset && !facts) continue;
    const o = preset ? (await rulesFor(sku, v)).outcome : evaluateRules(facts, RULEBOOK);
    const ir = preset ? buildGeometry(v) : facts!.ir;
    const counter = o.results.find((x) => x.rule.id === 'mc.counter-top')?.derived[0]?.display ?? null;
    out.push({
      sku_id: sku.id, code: sku.code, name: sku.name, version_id: v.id, version_no: v.version_no, latest_state: r.latest_state,
      module_class: preset ? 'Preset' : (v.geometry as { module?: { module_class?: string } }).module?.module_class ?? null,
      size: ir ? [ir.bounds.w, ir.bounds.d, ir.bounds.h].map(Math.round) : null,
      build: { generator_key: v.generator_key, geometry: v.geometry, parameters: v.parameters, width_mm: v.width_mm, depth_mm: v.depth_mm, height_mm: v.height_mm,
        shades: Object.fromEntries(v.slots.map((sl) => [sl.slot_key, sl.default_shade_code])) },
      findings: ruleIssues(o).map((x) => ({ ...x, rule: o.results.find((y) => `R:${y.rule.id}` === x.code)?.rule.title ?? x.code })),
      counter_top: counter,
    });
  }
  return out;
}

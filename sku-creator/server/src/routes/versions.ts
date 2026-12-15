import { buildGeometry, cutList, cutListContext, cutListCsv, drilling, drillingCsv, drillingDxf, drillingReviewHtml, elevationSvg, hasCutList, planSvg, type ParamValue, type Tier, type VersionBody, type VersionFull } from '@sku/core';
import { rateCard } from '../services/rates.js';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db, one, rows } from '../db.js';
import { applyCosting, boardCosts, costVersion, vocab } from '../services/costing.js';
import { runExtraction } from '../services/extract/index.js';
import { inspectGlb, irToGlb, scaleCheck } from '../services/glb.js';
import { colorResolver, confirmEstimates, getBundle, getSku, HttpError, loadVersion, runWorkflow, saveDraft, shadeColors, discardVersion } from '../services/repo.js';
import { readStored, storeBuffer } from '../services/storage.js';
import { actorOf } from '../util.js';

const num = z.number().finite().nullable().optional();
const Param = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]*$/), label: z.string().min(1), type: z.enum(['number', 'enum', 'boolean', 'text']),
  scope: z.enum(['sku', 'host']).default('sku'), unit: z.string().nullish(), min_value: num, max_value: num, step: num,
  options: z.array(z.object({ value: z.string(), label: z.string() })).nullish(),
  default_value: z.union([z.number(), z.string(), z.boolean()]), sort_order: z.number().optional(),
});
const SaveBody = z.object({
  sku: z.object({
    name: z.string().min(1).max(160), category_code: z.string().min(1), brand: z.string().nullish(),
    family_code: z.string().nullish(), product_line_code: z.string().nullish(), ontology_id: z.string().nullish(),
  }),
  version: z.object({
    label: z.string().nullish(), generator_key: z.string().nullish(),
    mount: z.enum(['floor', 'wall', 'ceiling', 'countertop', 'hosted', 'none']),
    width_mm: num, depth_mm: num, height_mm: num,
    placement: z.record(z.unknown()).default({}), geometry: z.record(z.unknown()).default({}),
    pricing_model: z.enum(['fixed', 'per_length', 'per_area', 'composite']).nullish(),
    pricing: z.record(z.unknown()).default({}), notes: z.string().nullish(),
    parameters: z.array(Param), slots: z.array(z.object({
      slot_key: z.string().regex(/^[a-z][a-z0-9_]*$/), label: z.string().min(1), substrate_code: z.string().nullish(),
      default_shade_code: z.string().nullish(), options: z.array(z.object({ finish_code: z.string(), shade_code: z.string().nullable() })),
    })),
    hardware: z.array(z.object({ hardware_code: z.string(), component: z.string().min(1), qty_rule: z.string().nullish() })),
    interfaces: z.array(z.object({ interface_code: z.string(), role: z.enum(['provides', 'requires']), spec: z.record(z.number()) })),
    evidence: z.array(z.object({
      field_path: z.string().min(1), value: z.unknown().optional(), reference_id: z.string().uuid().nullish(),
      locator: z.string().nullish(), quote: z.string().nullish(),
      method: z.enum(['ai_extracted', 'heuristic', 'manual', 'derived', 'default', 'estimated']),
      confidence: z.enum(['high', 'medium', 'low']).nullish(), agent_run_id: z.number().int().nullish(),
      confirmed_by: z.string().nullish(), confirmed_at: z.string().nullish(),
    // a size estimated from a photo (PD, 12 Oct 2026), as the chat records it: only a width, depth or height, saying
    // what it was measured against; the Category checker confirms it before the version can be approved
    }).refine((e) => e.method !== 'estimated' || (/^(width|depth|height)_mm$/.test(e.field_path) && !!e.quote?.trim()),
      { message: 'only a width, depth or height can be estimated, and it says in quote what it was measured against' })),
  }),
});

async function versionOwner(id: string) {
  const v = await one<{ sku_id: string }>(`select sku_id from sku_version where id = $1`, [id]);
  if (!v) throw new HttpError(404, 'Version not found');
  return v.sku_id;
}

export default async function versionRoutes(app: FastifyInstance) {
  app.put('/api/versions/:id', async (req) => {
    const { id } = req.params as { id: string };
    const body = SaveBody.parse(req.body);
    const skuId = await saveDraft(id, body.sku, body.version as unknown as VersionBody, actorOf(req));
    return getBundle(skuId, id);
  });

  // a Category checker approving several at once: each goes through the same checks as one approval (maker-checker
  // in the database, the system check); parts before presets, so a preset finds its parts live. Says how each went.
  app.post('/api/versions/publish-many', async (req) => {
    const { version_ids, comment } = z.object({ version_ids: z.array(z.string().uuid()).min(1).max(200), comment: z.string().max(500).nullish() }).parse(req.body);
    const actor = actorOf(req);
    const list = await rows<{ id: string; code: string; preset: boolean }>(
      `select v.id, s.code, coalesce(v.generator_key = 'preset.assembly@1', false) as preset
         from sku_version v join sku s on s.id = v.sku_id where v.id::text = any($1)`, [version_ids]);
    list.sort((a, b) => Number(a.preset) - Number(b.preset));
    const results: { version_id: string; code: string; ok: boolean; error?: string }[] = [];
    for (const v of list) {
      try { await runWorkflow('publish', v.id, actor, comment ?? null); results.push({ version_id: v.id, code: v.code, ok: true }); }
      catch (e) { results.push({ version_id: v.id, code: v.code, ok: false, error: (e as Error).message.replace(/^.*?ERROR:\s*/, '') }); }
    }
    return { approved: results.filter((r) => r.ok).length, results };
  });

  for (const action of ['submit', 'reject', 'publish', 'recall'] as const) {
    app.post(`/api/versions/:id/${action}`, async (req) => {
      const { id } = req.params as { id: string };
      const { comment } = z.object({ comment: z.string().nullish() }).parse(req.body ?? {});
      const skuId = await runWorkflow(action, id, actorOf(req), comment);
      return getBundle(skuId, id);
    });
  }

  // a version that never went live discarded (a draft, or one waiting for check)
  app.delete('/api/versions/:id', async (req) => { const skuId = await discardVersion((req.params as { id: string }).id, actorOf(req)); return getBundle(skuId); });

  // the Category checker confirms sizes estimated from a photo, so the version can be approved
  app.post('/api/versions/:id/confirm-estimates', async (req) => {
    const { id } = req.params as { id: string };
    const { fields } = z.object({ fields: z.array(z.string()).max(20).nullish() }).parse(req.body ?? {});
    await confirmEstimates(id, actorOf(req), fields ?? null);
    return getBundle(await versionOwner(id), id);
  });

  app.post('/api/versions/:id/extract', async (req) => {
    const { id } = req.params as { id: string };
    const body = z.object({ mode: z.enum(['ai', 'heuristic']), text: z.string().max(200_000).optional(), text_reference_id: z.string().uuid().nullish() }).parse(req.body);
    return runExtraction(id, body.mode, { text: body.text, text_reference_id: body.text_reference_id });
  });

  // 3D model upload: stored, measured, and checked against the stated size.
  app.post('/api/versions/:id/model', async (req) => {
    const { id } = req.params as { id: string };
    const file = await req.file();
    if (!file) throw new HttpError(400, 'No file');
    if (!/\.glb$/i.test(file.filename)) throw new HttpError(400, 'Upload a .glb file (binary glTF)');
    const buf = await file.toBuffer();
    const info = await inspectGlb(buf).catch(() => { throw new HttpError(400, 'That file is not a readable GLB'); });
    const asset = await storeBuffer(buf, file.filename, 'model/gltf-binary', { ...info });
    const v = await loadVersion(id);
    if (v.state !== 'draft') throw new HttpError(422, 'Only drafts can take a new model');
    await db.query(`insert into sku_version_asset (version_id, role, asset_id) values ($1, 'model', $2)
                    on conflict (version_id, role) do update set asset_id = excluded.asset_id`, [id, asset.id]);
    const check = scaleCheck(info, { w: v.width_mm, h: v.height_mm, d: v.depth_mm }, 0);
    await db.query(`update sku_version set geometry = geometry || $2 where id = $1`, [id, { model: { asset_id: asset.id, storage_key: asset.storage_key, ...check } }]);
    return getBundle(await versionOwner(id), id);
  });

  app.delete('/api/versions/:id/assets/:role', async (req) => {
    const { id, role } = req.params as { id: string; role: string };
    await db.query(`delete from sku_version_asset where version_id = $1 and role = $2::asset_role`, [id, role]);
    if (role === 'model') await db.query(`update sku_version set geometry = geometry - 'model' where id = $1`, [id]);
    return getBundle(await versionOwner(id), id);
  });

  // Thumbnail captured from the 3D preview in the browser.
  app.post('/api/versions/:id/thumbnail', async (req) => {
    const { id } = req.params as { id: string };
    const { data_url } = z.object({ data_url: z.string().startsWith('data:image/png;base64,') }).parse(req.body);
    const asset = await storeBuffer(Buffer.from(data_url.split(',')[1], 'base64'), 'thumbnail.png', 'image/png');
    await db.query(`insert into sku_version_asset (version_id, role, asset_id) values ($1, 'thumbnail', $2)
                    on conflict (version_id, role) do update set asset_id = excluded.asset_id`, [id, asset.id]);
    return getBundle(await versionOwner(id), id);
  });

  // Exports the room builder can consume: the uploaded model, or geometry baked from the generator.
  // ?origin=bottom puts a wall unit's origin at its own underside (the room builder sets the height).
  app.get('/api/versions/:id/model.glb', async (req, reply) => {
    const { id } = req.params as { id: string };
    const originAtBottom = (req.query as { origin?: string }).origin === 'bottom';
    const v = await loadVersion(id);
    const sku = await getSku(v.sku_id);
    const uploaded = v.assets.find((a) => a.role === 'model');
    reply.header('content-type', 'model/gltf-binary').header('content-disposition', `attachment; filename="${sku.code}-v${v.version_no}.glb"`);
    if (uploaded) return reply.send(readStored(uploaded.storage_key));
    const ir = buildGeometry(v);
    if (!ir) throw new HttpError(404, 'No model or generator for this version');
    return reply.send(Buffer.from(await irToGlb(ir, colorResolver(v.slots, await shadeColors()), sku.code, { originAtBottom })));
  });

  app.get('/api/rates', async () => rateCard());

  // Indicative cost and price from what the configured unit uses, at market rates. ?slot.<key>=<shade code> costs it
  // with another shade in a slot (the SpaceCraft export costs a unit in each shutter finish it offers this way).
  app.get('/api/versions/:id/costing.json', async (req) => {
    const q = req.query as Record<string, string>;
    const loaded = await loadVersion((req.params as { id: string }).id);
    const sku = await getSku(loaded.sku_id);
    const swap = Object.entries(q).filter(([k]) => k.startsWith('slot.')).map(([k, x]) => [k.slice(5), x] as const);
    // board.<slot>=<material>: its cost on another board (the board options the standards allow, rules/standards.ts)
    const boards = Object.entries(q).filter(([k]) => k.startsWith('board.')).map(([k, x]) => [k.slice(6), x] as const);
    const v = swap.length || boards.length ? { ...loaded, slots: loaded.slots.map((s) => {
      const x = swap.find(([k]) => k === s.slot_key), b = boards.find(([k]) => k === s.slot_key);
      return { ...s, ...(x ? { default_shade_code: x[1] } : {}), ...(b ? { substrate_code: b[1] } : {}) };
    }) } : loaded;
    const c = configured(v, q, sku.code);
    const tier = (['low', 'typical', 'high'].includes(q.tier) ? q.tier : 'typical') as Tier;
    return { sku: sku.code, version: v.version_no, parameters: c.overrides, ...(swap.length ? { slots: Object.fromEntries(swap) } : {}), ...(boards.length ? { boards: Object.fromEntries(boards) } : {}), ...(await costVersion(v, c.overrides, tier)) };
  });

  // Its price and make cost on each board its zone allows (services/costing.ts boardCosts): the SpaceCraft export sends
  // it, so the configurator prices a unit by the board chosen
  app.get('/api/versions/:id/boards.json', async (req) => {
    const q = req.query as Record<string, string>;
    const tier = (['low', 'typical', 'high'].includes(q.tier) ? q.tier : 'typical') as Tier;
    const b = await boardCosts(await loadVersion((req.params as { id: string }).id), tier);
    if (!b) throw new HttpError(404, 'Board options are worked out for library modules.');
    return b;
  });

  // Use the estimate as the SKU's price, cited to the rate card, for someone to confirm.
  app.post('/api/versions/:id/apply-costing', async (req) => {
    const { tier } = z.object({ tier: z.enum(['low', 'typical', 'high']).default('typical') }).parse(req.body ?? {});
    return applyCosting((req.params as { id: string }).id, tier, actorOf(req));
  });

  /** A configured instance: ?width_mm=900&drawer_count=4 overrides the defaults. */
  function configured(v: VersionFull, q: Record<string, string>, code: string) {
    const overrides: Record<string, ParamValue> = {};
    for (const p of v.parameters) if (q[p.key] !== undefined) overrides[p.key] = p.type === 'number' ? Number(q[p.key]) : p.type === 'boolean' ? q[p.key] === 'true' : q[p.key];
    const config = Object.entries(overrides).map(([k, x]) => `${k} ${x}`).join(', ');
    return { ir: buildGeometry(v, overrides), overrides, config, title: `${code} v${v.version_no}${config ? ` (${config})` : ''}` };
  }

  // Drawings. Elevation with ?holes=1 shows the hinges and any drilling issues.
  for (const view of ['plan', 'elevation'] as const) {
    app.get(`/api/versions/:id/${view}.svg`, async (req, reply) => {
      const { id } = req.params as { id: string };
      const q = req.query as Record<string, string>;
      const v = await loadVersion(id);
      const { ir } = configured(v, q, '');
      if (!ir) throw new HttpError(404, 'No generator for this version');
      const colorFor = colorResolver(v.slots, await shadeColors());
      reply.header('content-type', 'image/svg+xml');
      if (view === 'plan') return planSvg(ir, { colorFor });
      return elevationSvg(ir, { colorFor, drilling: q.holes && hasCutList(ir) ? drilling(ir) : null });
    });
  }

  // A printable review pack: elevation with hinges, hinge schedule, issues, one sheet per panel.
  app.get('/api/versions/:id/drilling.html', async (req, reply) => {
    const { id } = req.params as { id: string };
    const v = await loadVersion(id);
    const sku = await getSku(v.sku_id);
    const c = configured(v, req.query as Record<string, string>, sku.code);
    if (!c.ir || !hasCutList(c.ir)) throw new HttpError(404, 'This SKU has no drilling. Drilling comes from modular and internal generators.');
    const d = drilling(c.ir);
    const colorFor = colorResolver(v.slots, await shadeColors());
    reply.header('content-type', 'text/html; charset=utf-8');
    return drillingReviewHtml({
      title: c.title, drilling: d, configuration: c.config, generated: new Date().toISOString().slice(0, 16).replace('T', ' '),
      elevationSvg: elevationSvg(c.ir, { colorFor, drilling: d }),
    });
  });

  // Cut list for a configured instance: /cutlist.csv?width_mm=900&drawer_count=4 (defaults when omitted).
  for (const fmt of ['csv', 'json'] as const) {
    app.get(`/api/versions/:id/cutlist.${fmt}`, async (req, reply) => {
      const { id } = req.params as { id: string };
      const q = req.query as Record<string, string>;
      const v = await loadVersion(id);
      const sku = await getSku(v.sku_id);
      const { ir, overrides, title } = configured(v, q, sku.code);
      if (!ir || !hasCutList(ir)) throw new HttpError(404, 'This SKU has no cut list. Cut lists come from modular generators.');
      const cl = cutList(ir, cutListContext(await vocab(), v.slots, {}, v.hardware));
      if (fmt === 'json') return { sku: sku.code, version: v.version_no, parameters: overrides, ...cl };
      reply.header('content-type', 'text/csv; charset=utf-8').header('content-disposition', `attachment; filename="${sku.code}-v${v.version_no}-cutlist.csv"`);
      return cutListCsv(cl, title);
    });
  }

  // Drilling for a configured instance: /drilling.dxf?width_mm=900 (defaults when omitted).
  for (const fmt of ['json', 'csv', 'dxf'] as const) {
    app.get(`/api/versions/:id/drilling.${fmt}`, async (req, reply) => {
      const { id } = req.params as { id: string };
      const q = req.query as Record<string, string>;
      const v = await loadVersion(id);
      const sku = await getSku(v.sku_id);
      const { ir, overrides, title } = configured(v, q, sku.code);
      if (!ir || !hasCutList(ir)) throw new HttpError(404, 'This SKU has no drilling. Drilling comes from modular and internal generators.');
      const d = drilling(ir);
      if (fmt === 'json') return { sku: sku.code, version: v.version_no, parameters: overrides, ...d };
      const name = `${sku.code}-v${v.version_no}-drilling.${fmt}`;
      reply.header('content-type', fmt === 'csv' ? 'text/csv; charset=utf-8' : 'application/dxf').header('content-disposition', `attachment; filename="${name}"`);
      return fmt === 'csv' ? drillingCsv(d, title) : drillingDxf(d, title);
    });
  }
}

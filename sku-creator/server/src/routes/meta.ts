import { CATALOGUE_INFO, catalogueOf, type CatalogueLine, type Meta, type SkuKind } from '@sku/core';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from '../config.js';
import { db, rows } from '../db.js';
import { modelInfo } from '../services/ai.js';
import { HttpError, modelCheck } from '../services/repo.js';
import { actorOf } from '../util.js';

export default async function metaRoutes(app: FastifyInstance) {
  app.get('/api/meta', async (): Promise<Meta> => {
    const [categories, product_lines, materials, finishes, shades, hardware, interface_types] = await Promise.all([
      rows<Meta['categories'][number]>(`select c.id, c.code, c.name, c.parent_id, p.code as parent_code, c.product_line_code, c.default_kind, c.ontology_id
                                        from category c left join category p on p.id = c.parent_id order by c.sort_order, c.code`),
      rows<Meta['product_lines'][number]>(`select code, name from product_line order by name`),
      rows<Meta['materials'][number]>(`select code, name, family from material order by name`),
      rows<Meta['finishes'][number]>(`select code, name, ontology_id from finish order by name`),
      rows<Meta['shades'][number]>(`select code, finish_code, name, preview_hex, status, source, source_url from shade where status = 'current' order by finish_code, name`),
      rows<Meta['hardware'][number]>(`select code, name from hardware order by name`),
      rows<Meta['interface_types'][number]>(`select code, name, description, spec_keys from interface_type order by code`),
    ]);
    return {
      ai: {
        enabled: config.ai.enabled, model: config.ai.enabled ? config.ai.model : null, reason: config.ai.reason,
        ...(config.ai.enabled ? modelInfo() : { model_label: null, price: null }), chat_budget_usd: config.ai.chatBudgetUsd,
      },
      categories, product_lines, materials, finishes, shades, hardware, interface_types,
    };
  });

  // What a room builder reads: current SKUs, live version only.
  // the room-builder feed: live SKUs, each tagged with its catalogue (Nucleus, the one catalogue since 20 Oct 2026); ?catalogue= filters
  app.get('/api/catalogue', async (req) => {
    const line = (req.query as { catalogue?: string }).catalogue as CatalogueLine | undefined;
    const all = (await rows<Record<string, unknown> & { kind: SkuKind }>(`select * from v_catalogue order by category_code, code`))
      .map((r) => ({ catalogue: catalogueOf(r.kind), ...r }));
    return line && line in CATALOGUE_INFO ? all.filter((r) => r.catalogue === line) : all;
  });

  // the Category team: the people who can approve a version into the live catalogue (maker-checker).
  // Anyone can add the first member; after that only Category checkers change the team.
  app.get('/api/team', async () => rows(`select name, added_by, created_at, self_approve from category_checker order by lower(name)`));
  app.post('/api/team', async (req) => {
    const name = z.object({ name: z.string().trim().min(2).max(60) }).parse(req.body).name.replace(/[^\p{L}\p{N} .@_-]/gu, '');
    await guardTeam(actorOf(req));
    await db.query(`insert into category_checker (name, added_by) values ($1, $2) on conflict do nothing`, [name, actorOf(req)]);
    return rows(`select name, added_by, created_at, self_approve from category_checker order by lower(name)`);
  });
  // whether a checker may approve versions they worked on (db/migrations/013); only the team changes it
  app.patch('/api/team/:name', async (req) => {
    const { self_approve } = z.object({ self_approve: z.boolean() }).parse(req.body);
    await guardTeam(actorOf(req));
    await db.query(`update category_checker set self_approve = $2 where lower(name) = lower($1)`, [(req.params as { name: string }).name, self_approve]);
    return rows(`select name, added_by, created_at, self_approve from category_checker order by lower(name)`);
  });
  app.delete('/api/team/:name', async (req) => {
    await guardTeam(actorOf(req));
    await db.query(`delete from category_checker where lower(name) = lower($1)`, [(req.params as { name: string }).name]);
    return rows(`select name, added_by, created_at, self_approve from category_checker order by lower(name)`);
  });

  // counts for the tabs: what is being made, what waits for a Category check (and how much of it this person may check), what is live
  app.get('/api/pipeline', async (req) => {
    const actor = actorOf(req);
    const [r] = await rows<Record<string, number | boolean>>(`
      select count(*) filter (where l.latest_state = 'draft')::int as drafts,
             count(*) filter (where l.latest_state = 'in_review')::int as in_check,
             count(*) filter (where l.current_version_id is not null and l.status = 'current')::int as live,
             count(*) filter (where l.latest_state = 'draft' and lower($1) = any(version_makers(l.latest_version_id)))::int as my_drafts,
             count(*) filter (where l.latest_state = 'in_review' and (can_self_approve($1) or not lower($1) = any(version_makers(l.latest_version_id))))::int as checkable,
             is_category_checker($1) as checker
        from v_sku_library l`, [actor]);
    return { ...r, to_check: r.checker ? r.checkable : 0 };
  });

  // every live library module, its model as built now and what the construction rules find on it
  app.get('/api/model-check', async () => modelCheck());
  app.get('/api/health', async () => ({ ok: true }));
}

async function guardTeam(actor: string) {
  const team = await rows<{ name: string }>(`select name from category_checker`);
  if (team.length && !team.some((m) => m.name.toLowerCase() === actor.toLowerCase()))
    throw new HttpError(403, 'Only someone on the Category team can change the team.');
}

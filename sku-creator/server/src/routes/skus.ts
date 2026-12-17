import { SKU_KINDS } from '@sku/core';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { actorOf } from '../util.js';
import {
  createSku, deleteDraftSku, getBundle, getSku, listLibrary, settleNewDraft, startNewVersion,
} from '../services/repo.js';
import { switchNow } from '../services/control/model.js';

const CreateBody = z.object({
  code: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9-]{2,39}$/, 'Code: 3-40 letters, digits or hyphens'),
  name: z.string().min(1).max(160),
  kind: z.enum(SKU_KINDS as [string, ...string[]]),
  category_code: z.string().min(1),
  generator_key: z.string().nullish(),
  brand: z.string().max(80).nullish(),
  origin: z.enum(['catalogue', 'concept']).optional(),
  param_defaults: z.record(z.union([z.string(), z.number(), z.boolean()])).optional(),
});

export default async function skuRoutes(app: FastifyInstance) {
  app.get('/api/skus', async (req) => {
    const q = req.query as { kind?: string; q?: string; status?: string; catalogue?: string };
    return listLibrary({ kind: q.kind || undefined, q: q.q || undefined, status: q.status || undefined, catalogue: q.catalogue || undefined });
  });

  app.post('/api/skus', async (req, reply) => {
    const body = CreateBody.parse(req.body);
    const id = await createSku({ ...body, kind: body.kind as (typeof SKU_KINDS)[number] }, actorOf(req));
    await settleNewDraft(id, actorOf(req));
    reply.code(201);
    return getBundle(id);
  });

  app.get('/api/skus/:id', async (req) => {
    const { id } = req.params as { id: string };
    const { version } = req.query as { version?: string };
    return getBundle(id, version || undefined);
  });

  app.delete('/api/skus/:id', async (req, reply) => {
    await deleteDraftSku((req.params as { id: string }).id);
    reply.code(204);
  });

  app.post('/api/skus/:id/new-version', async (req) => {
    const { id } = req.params as { id: string };
    const vid = await startNewVersion(id, actorOf(req));
    return getBundle(id, vid);
  });

  // discontinue a SKU, or put it back: a switch made at once, with Catalogue control's checks (in flight, approval
  // path), never around them
  app.post('/api/skus/:id/discontinue', async (req) => {
    const { id } = req.params as { id: string };
    const body = z.object({ discontinued: z.boolean(), comment: z.string().nullish(), source: z.enum(['sim', 'data']).default('sim') }).parse(req.body);
    const sku = await getSku(id);
    await switchNow(`sku:${sku.code}`, body.discontinued ? 'discontinued' : 'live', body.comment ?? null, actorOf(req), body.source);
    return getBundle(id);
  });
}

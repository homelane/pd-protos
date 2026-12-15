// The HomeLane Store as a source (services/store.ts, db/migrations/045): read it, make SKUs from it, browse what was read.
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { makeFromStore, readStore, resizeFromStore, restyleFromStore, storeJob, storeRows, storeSummary } from '../services/store.js';
import { actorOf } from '../util.js';

export default async function storeRoutes(app: FastifyInstance) {
  app.get('/api/store', async (req) => {
    const q = z.object({ q: z.string().max(100).optional(), section: z.string().max(120).optional(), category: z.string().max(80).optional(),
      state: z.enum(['made', 'new', 'skipped']).optional(), limit: z.coerce.number().int().min(1).max(500).optional(), offset: z.coerce.number().int().min(0).optional() }).parse(req.query);
    return storeRows(q);
  });
  app.get('/api/store/summary', async () => storeSummary());
  app.get('/api/store/job', async () => storeJob());
  app.post('/api/store/read', async (req) => readStore(z.object({ sections: z.array(z.string().max(120)).max(30).nullish() }).parse(req.body ?? {}).sections ?? null, actorOf(req)));
  app.post('/api/store/make', async (req) => {
    const b = z.object({ sections: z.array(z.string().max(120)).max(30).nullish(), limit: z.number().int().min(1).max(100000).nullish(), send: z.boolean().optional() }).parse(req.body ?? {});
    return makeFromStore(b, actorOf(req));
  });
  // every row's size read again; a SKU whose size that changes gets a new version at it, sent for check with send
  app.post('/api/store/resize', async (req) => resizeFromStore(z.object({ send: z.boolean().optional() }).parse(req.body ?? {}), actorOf(req)));
  // each SKU made from the store drawn as what it is, in the store's colours, its photo its picture (with send, sent for check)
  app.post('/api/store/restyle', async (req) => restyleFromStore(z.object({ send: z.boolean().optional(), limit: z.number().int().min(1).max(100000).nullish(), only: z.string().max(40).nullish() }).parse(req.body ?? {}), actorOf(req)));
}

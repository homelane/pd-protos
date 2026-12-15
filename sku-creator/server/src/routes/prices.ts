// Price lists by date and city (services/prices.ts, db/migrations/042): the price owner makes and sends them, a price
// owner approves them; a SKU's price in a city on a day.
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createList, priceLists, publishList, quote, retireList, sendBackList, setLine, setOwner, setSurcharges, submitList, updateList } from '../services/prices.js';
import { actorOf } from '../util.js';

const Id = z.object({ id: z.coerce.number().int().positive() });
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const List = z.object({ name: z.string().min(1).max(120).optional(), city: z.string().max(60).nullable().optional(), effective_from: Day.optional(), effective_to: Day.nullable().optional(), notes: z.string().max(2000).nullable().optional() });

export default async function priceRoutes(app: FastifyInstance) {
  app.get('/api/prices', async () => priceLists());
  const Owner = z.string().trim().min(2).max(60).transform((x) => x.replace(/[^\p{L}\p{N} .@_-]/gu, ''));
  app.post('/api/prices/owners', async (req) => setOwner(z.object({ name: Owner }).parse(req.body ?? {}).name, true, actorOf(req)));
  app.delete('/api/prices/owners/:name', async (req) => setOwner(Owner.parse((req.params as { name: string }).name), false, actorOf(req)));
  app.get('/api/prices/quote', async (req) => {
    const q = z.object({ sku: z.string().min(1), city: z.string().max(60).optional(), on: Day.optional() }).parse(req.query);
    return quote(q.sku, q.city?.trim() || null, q.on ?? new Date().toISOString().slice(0, 10));
  });
  app.post('/api/prices', async (req) => {
    const b = List.required({ name: true, effective_from: true }).parse(req.body ?? {});
    return createList(b, actorOf(req));
  });
  app.patch('/api/prices/:id', async (req) => updateList(Id.parse(req.params).id, List.parse(req.body ?? {}), actorOf(req)));
  app.put('/api/prices/:id/surcharges', async (req) => {
    const b = z.array(z.object({ applies_to: z.string().min(1).max(60), pct: z.number().nullable(), flat: z.number().nullable(), reason: z.string().max(300) })).max(50).parse(req.body ?? []);
    return setSurcharges(Id.parse(req.params).id, b, actorOf(req));
  });
  app.put('/api/prices/:id/lines', async (req) => {
    const b = z.object({ sku: z.string().min(1).max(80), mrp: z.number(), reason: z.string().max(300).nullable().optional() }).parse(req.body ?? {});
    return setLine(Id.parse(req.params).id, b.sku, b.mrp, b.reason ?? null, actorOf(req));
  });
  const note = z.object({ comment: z.string().max(1000).optional() });
  app.post('/api/prices/:id/submit', async (req) => submitList(Id.parse(req.params).id, actorOf(req)));
  app.post('/api/prices/:id/publish', async (req) => publishList(Id.parse(req.params).id, actorOf(req), note.parse(req.body ?? {}).comment ?? null));
  app.post('/api/prices/:id/send-back', async (req) => sendBackList(Id.parse(req.params).id, actorOf(req), note.parse(req.body ?? {}).comment ?? 'Sent back'));
  app.post('/api/prices/:id/retire', async (req) => retireList(Id.parse(req.params).id, actorOf(req), note.parse(req.body ?? {}).comment ?? 'Retired'));
}

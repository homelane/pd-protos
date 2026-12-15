import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { families, recode, swapCarrier } from '../services/families.js';
import { actorOf } from '../util.js';

export default async function familyRoutes(app: FastifyInstance) {
  // the library-module SKUs by family: the one that carries each family's code and the duplicates that go back
  app.get('/api/families', async () => families());
  // re-code a SKU to its family code (its old code stays an alias)
  app.post('/api/families/recode', async (req) => {
    const b = z.object({ sku_id: z.string().uuid(), code: z.string().trim().toUpperCase(), name: z.string().trim().min(1).nullish(), reason: z.string().trim().max(300).default('one code per family (PD, 19 Oct 2026)') }).parse(req.body);
    return recode(b.sku_id, b.code, b.name ?? null, actorOf(req), b.reason);
  });
  // move a family's code to another of its SKUs (the one it had goes back to its code from before)
  app.post('/api/families/swap', async (req) => {
    const b = z.object({ family: z.string().trim().toUpperCase(), carrier: z.string().trim().toUpperCase(), reason: z.string().trim().max(300).default('the family carried by its standard, priced, most-used SKU (PD, 19 Oct 2026)') }).parse(req.body);
    return swapCarrier(b.family, b.carrier, actorOf(req), b.reason);
  });
}

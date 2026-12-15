import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from '../config.js';
import { importNucleus, lastImport } from '../services/nucleus/import.js';
import { createSkuFromModule, getModule, moduleClasses, searchModules } from '../services/nucleus/index.js';
import { isNucleusDir } from '../services/nucleus/read.js';
import { HttpError } from '../services/repo.js';
import { actorOf } from '../util.js';

export default async function moduleRoutes(app: FastifyInstance) {
  // the module library (Nucleus): search, one module, and SKUs built from it
  app.get('/api/modules', async (req) => {
    const q = z.object({
      q: z.string().optional(), brand: z.string().optional(), module_class: z.string().optional(), category: z.string().optional(),
      limit: z.coerce.number().int().min(1).max(200).optional(), offset: z.coerce.number().int().min(0).optional(),
    }).parse(req.query);
    return searchModules(q);
  });
  app.get('/api/modules/classes', async (req) => moduleClasses((req.query as { brand?: string }).brand));
  app.get('/api/modules/status', async () => ({ dir: config.nucleusDir, available: isNucleusDir(config.nucleusDir), last: await lastImport() }));
  app.get('/api/modules/:id', async (req) => getModule(Number((req.params as { id: string }).id), (req.query as { combo?: string }).combo ?? null));
  app.post('/api/modules/:id/skus', async (req) => {
    const body = z.object({
      width_mm: z.number().positive().optional(), height_mm: z.number().positive().optional(), depth_mm: z.number().positive().optional(),
      name: z.string().max(160).optional(), code: z.string().max(40).optional(),
      own_top: z.boolean().optional(), category_code: z.string().max(80).optional(), front_combo: z.string().max(80).optional(),
    }).parse(req.body ?? {});
    const sized = body.width_mm != null || body.height_mm != null || body.depth_mm != null;
    return createSkuFromModule(Number((req.params as { id: string }).id), { ...body, sized_by: sized ? 'user' : null }, actorOf(req));
  });
  app.post('/api/modules/import', async (req) => {
    const { dir } = z.object({ dir: z.string().optional() }).parse(req.body ?? {});
    const d = dir ?? config.nucleusDir;
    if (!isNucleusDir(d)) throw new HttpError(400, `No Nucleus export in ${d} (needs All_Cabinets.csv and Shutter_combinations.csv).`);
    return importNucleus(d);
  });
}

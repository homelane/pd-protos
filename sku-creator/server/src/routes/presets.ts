import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createPreset, liveComponent, searchLive } from '../services/presets.js';
import { actorOf } from '../util.js';

const Place = z.discriminatedUnion('at', [
  z.object({ at: z.literal('start') }),
  z.object({ at: z.enum(['right', 'left']), of: z.number().int().min(0), gap: z.number().min(0).max(2000).optional() }),
  z.object({ at: z.literal('above'), of: z.number().int().min(0), to: z.number().int().min(0).optional(), gap: z.number().min(0).max(2000).optional(), dx: z.number().optional() }),
  z.object({ at: z.literal('wall'), of: z.number().int().min(0), to: z.number().int().min(0).optional(), dx: z.number().optional() }),
  z.object({ at: z.literal('inside'), of: z.number().int().min(0), dx: z.number().optional() }),
  z.object({ at: z.literal('on'), of: z.number().int().min(0), dx: z.number().optional() }),
]);
// the size a part is made at in the preset, inside its ranges (a library unit is one code for its family)
const PartSize = z.object({ width_mm: z.number().positive().optional(), height_mm: z.number().positive().optional(), depth_mm: z.number().positive().optional() });
// how a preset fits the wall it is laid on: a run of one fixed-width box, as many as the wall takes (core PresetFit)
const Fit = z.object({
  run: z.array(z.number().int().min(0)).min(1), widths: z.array(z.number().positive()).min(1).max(4),
  min: z.number().int().min(1), max: z.number().int().min(1).max(12),
  over: z.array(z.object({ part: z.number().int().min(0), follow: z.enum(['centre', 'span', 'each']) })).optional(),
  filler_max_mm: z.number().min(0).max(300), wall_mm: z.object({ min: z.number().positive(), max: z.number().positive() }),
});
export const PresetBody = z.object({
  name: z.string().trim().min(2).max(160), code: z.string().max(40).optional(), category_code: z.string().optional(),
  room: z.string().max(40).optional(), role: z.string().max(40).optional(),
  parts: z.array(z.object({ sku: z.string().min(1), place: Place, y: z.number().min(0).max(3000).optional(), size: PartSize.optional() })).max(12),
  fit: Fit.optional(),
});

export default async function presetRoutes(app: FastifyInstance) {
  // a SKU's live version as a preset part (the editor adds it, then places it)
  app.get('/api/presets/part/:ref', async (req) => {
    const q = req.query as Record<string, string | undefined>, n = (k: string) => (q[k] ? Number(q[k]) : undefined);
    return liveComponent((req.params as { ref: string }).ref, { at: 'start' }, undefined, { width_mm: n('width_mm'), height_mm: n('height_mm'), depth_mm: n('depth_mm') });
  });
  // live SKUs a preset can take
  // parts for a preset: live SKUs, and with in_progress=1 SKUs still being made (they go live first, then the preset)
  app.get('/api/presets/parts', async (req) => { const q = req.query as { q?: string; in_progress?: string }; return searchLive(q.q ?? '', 30, q.in_progress === '1'); });
  // a new preset draft from live SKUs
  app.post('/api/presets', async (req) => createPreset(PresetBody.parse(req.body), actorOf(req), 'Put together in the preset builder'));
}

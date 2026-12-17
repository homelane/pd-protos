import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { approveStyles, editStyle, importStyles, listStyles, setStyleStatus, STYLE_FIELDS } from '../services/kitchenStyles.js';
import { actorOf } from '../util.js';

const ShadeCode = z.string().regex(/^[a-z0-9][a-z0-9-]*$/);
const StyleBody = z.object({
  code: z.string().regex(/^[a-z0-9][a-z0-9-]{1,59}$/), name: z.string().min(1).max(120), description: z.string().max(600).default(''),
  room: z.enum(['kitchen', 'wardrobe', 'tv']).default('kitchen'),
  base_shade: ShadeCode, wall_shade: ShadeCode.nullish(), loft_shade: ShadeCode.nullish(), tall_shade: ShadeCode.nullish(),
  accent_shade: ShadeCode.nullish(), counter_shade: ShadeCode.nullish(), insert_shade: ShadeCode.nullish(), profile_shade: ShadeCode.nullish(),
  pattern: z.enum(['plain', 'outer', 'band', 'split', 'blocks', 'frame']).default('plain'),
  handles: z.enum(['handleless', 'profile', 'handles']), doors: z.enum(['sliding', 'hinged', 'open']).nullish(), backsplash: z.string().max(120).nullish(),
  open_shelves: z.boolean().default(false), glass_shelves: z.boolean().default(false), moods: z.array(z.string()).max(8),
  source_title: z.string().min(1).max(200), source_url: z.string().url(), source_ref: z.string().max(40).nullish(),
});
const ImportBody = z.object({
  shades: z.array(z.object({
    code: ShadeCode, finish_code: z.string().min(1), name: z.string().min(1).max(80), preview_hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    source: z.string().min(3).max(120), source_url: z.string().url().nullish(),
  })).max(200).default([]),
  styles: z.array(StyleBody).min(1).max(200),
});
const PatchBody = StyleBody.omit({ code: true, room: true, source_title: true, source_url: true, source_ref: true }).partial();

export default async function kitchenStyleRoutes(app: FastifyInstance) {
  app.get('/api/kitchen-styles', async (req) => {
    const { status, room } = req.query as { status?: string; room?: string };
    return { ...(await listStyles(status && ['proposed', 'approved', 'retired'].includes(status) ? status : undefined,
      room === 'kitchen' || room === 'wardrobe' || room === 'tv' ? room : undefined)), fields: STYLE_FIELDS };
  });
  app.post('/api/kitchen-styles/import', async (req) => importStyles(ImportBody.parse(req.body), actorOf(req)));
  app.patch('/api/kitchen-styles/:code', async (req) => editStyle((req.params as { code: string }).code, PatchBody.parse(req.body ?? {}), actorOf(req)));
  app.post('/api/kitchen-styles/approve', async (req) => {
    const { codes } = z.object({ codes: z.array(z.string()).min(1).max(200) }).parse(req.body ?? {});
    return { results: await approveStyles(codes, actorOf(req)) };
  });
  app.post('/api/kitchen-styles/:code/retire', async (req) => setStyleStatus((req.params as { code: string }).code, 'retired', actorOf(req)));
  app.post('/api/kitchen-styles/:code/reinstate', async (req) => setStyleStatus((req.params as { code: string }).code, 'proposed', actorOf(req)));
}

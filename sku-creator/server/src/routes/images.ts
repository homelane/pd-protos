// The image library: a real image of each input a unit is made with (db/migrations/053_input_images.sql), for the material
// deck SpaceCraft shows a customer room by room. Each is kept once by content (asset) with where it came from and who added
// it; the SpaceCraft export sends each one a design can show (HL_CATALOGUE.media). Images go in through here only, and
// every one names its source: HomeLane's own documents first, else the maker's or laminate maker's own site, or one a
// person gave. Where none is found, a swatch drawn in the material's form and colour stands in (054_image_placeholders.sql,
// scripts/draw-swatches.ts): never over a real picture, and replaced by the first real one added.
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one, rows } from '../db.js';
import { HttpError } from '../services/repo.js';
import { storeBuffer } from '../services/storage.js';
import { actorOf } from '../util.js';

const Ref = z.string().regex(/^(shade|finish|board|edge|hardware|handle|profile|glass|model|accessory):[A-Za-z0-9._-]{1,120}$/);
const Body = z.object({
  ref: Ref,
  file_name: z.string().min(3).max(200),
  data: z.string().min(16).max(8_000_000),            // base64, a JPEG or a PNG
  source: z.enum(['homelane', 'maker', 'vendor', 'store', 'person', 'drawn']),
  source_ref: z.string().min(3).max(600),
  page: z.string().max(600).nullish(),
  title: z.string().min(1).max(300),
  match: z.enum(['exact', 'same-range', 'representative', 'name-only', 'placeholder']),
  make: z.string().max(80).nullish(), code: z.string().max(80).nullish(), kind: z.string().max(40).nullish(),
});

/** an image's width and height, from a JPEG's frame header or a PNG's IHDR */
function sizeOf(b: Buffer): [number, number] | null {
  if (b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1], len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + len;
  }
  return null;
}

export default async function imageRoutes(app: FastifyInstance) {
  // the library: every image, its source and who added it
  app.get('/api/images', async () => {
    const list = await rows<Record<string, unknown>>(
      `select i.ref, i.source, i.source_ref, i.page, i.title, i.match, i.make, i.code, i.kind, i.added_by, i.added_at,
              '/files/' || a.storage_key as url, a.meta->'size' as size, a.byte_size
         from input_image i join asset a on a.id = i.asset_id order by i.ref`);
    const by: Record<string, number> = {};
    for (const x of list) { const k = String(x.ref).split(':')[0]; by[k] = (by[k] ?? 0) + 1; }
    return { images: list, by };
  });

  // add or replace one
  app.post('/api/images', async (req) => {
    const b = Body.parse(req.body);
    if ((b.source === 'drawn') !== (b.match === 'placeholder')) throw new HttpError(400, 'A drawn swatch is a placeholder, and only a drawn one is');
    if (b.source === 'drawn') {
      const was = await one<{ source: string }>(`select source from input_image where ref = $1`, [b.ref]);
      if (was && was.source !== 'drawn') throw new HttpError(409, `${b.ref} has a real picture; a drawn swatch never replaces one`);
    }
    const buf = Buffer.from(b.data, 'base64');
    const jpeg = buf[0] === 0xff && buf[1] === 0xd8, png = buf[0] === 0x89 && buf.toString('latin1', 1, 4) === 'PNG';
    if (buf.length < 256 || !(jpeg || png)) throw new HttpError(400, 'Send the image as a JPEG or a PNG');
    const size = sizeOf(buf);
    if (size && Math.max(...size) < 120) throw new HttpError(400, `The image is ${size[0]} x ${size[1]} px: too small to show`);
    const name = b.file_name.replace(/[^\w .()-]+/g, '_').replace(/\.\w+$/, '') + (jpeg ? '.jpg' : '.png');
    const asset = await storeBuffer(buf, name, jpeg ? 'image/jpeg' : 'image/png', { image_of: b.ref, size });
    const row = await one<Record<string, unknown>>(
      `insert into input_image (ref, asset_id, source, source_ref, page, title, match, make, code, kind, added_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       on conflict (ref) do update set asset_id = excluded.asset_id, source = excluded.source, source_ref = excluded.source_ref,
         page = excluded.page, title = excluded.title, match = excluded.match, make = excluded.make, code = excluded.code,
         kind = excluded.kind, added_by = excluded.added_by, added_at = now()
       returning ref, source, title, match, added_by, added_at`,
      [b.ref, asset.id, b.source, b.source_ref, b.page ?? null, b.title, b.match, b.make ?? null, b.code ?? null, b.kind ?? null, actorOf(req)]);
    return { ...row, url: `/files/${asset.storage_key}`, size };
  });

  app.delete('/api/images/:ref', async (req) => {
    const ref = Ref.parse((req.params as { ref: string }).ref);
    const gone = await one<{ ref: string }>(`delete from input_image where ref = $1 returning ref`, [ref]);
    if (!gone) throw new HttpError(404, 'No image for that');
    return { ref, removed: true };
  });
}

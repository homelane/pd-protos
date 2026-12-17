// The Core Finish board: every shade with what the Core Finish Sheet says about it, its swatch and where it is used;
// the import that reads the sheet in (npm run add:core-finishes -w server), and each shade's finish image.
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one, rows, tx } from '../db.js';
import { HttpError } from '../services/repo.js';
import { storeBuffer } from '../services/storage.js';
import { actorOf } from '../util.js';

const Code = z.string().regex(/^[a-z0-9][a-z0-9-]{1,79}$/);
const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/).transform((s) => s.toLowerCase());
const SheetShade = z.object({
  code: Code.refine((c) => c.startsWith('cfs-'), 'a Core Finish Sheet shade code starts cfs-'),
  finish_code: z.string().min(1), name: z.string().min(1).max(120),
  hl_code: z.string().max(60).nullable(), erp_code: z.string().max(40).nullable(), shade_no: z.string().max(40).nullable(),
  vendor: z.string().max(80).nullable(), family: z.string().max(40).nullable(), surface: z.string().max(40).nullable(),
  use_on: z.array(z.enum(['shutter', 'carcass', 'board', 'glass'])).min(1),
  status: z.enum(['current', 'discontinued']), availability: z.enum(['all_cities', 'select_cities', 'ending']).nullable(),
  colour: z.object({ hex: Hex, from: z.enum(['image', 'ral', 'ral-design']), ref: z.string().max(200) }).nullable(),
  sheet: z.record(z.unknown()),
});
const ImportBody = z.object({ file: z.string().min(3).max(300), shades: z.array(SheetShade).min(1).max(1500), complete: z.boolean().default(false) });
const TextureBody = z.object({ file_name: z.string().min(3).max(200), data: z.string().min(16).max(8_000_000), hex: Hex, ref: z.string().max(200) });

/** a JPEG's width and height, from its frame header */
function jpegSize(b: Buffer): [number, number] | null {
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1], len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + len;
  }
  return null;
}

export default async function shadeRoutes(app: FastifyInstance) {
  // the board: every shade (current first), its swatch, what the sheet says and how many live SKUs and styles use it
  app.get('/api/shades', async () => {
    const [shades, finishes, used, styled, last] = await Promise.all([
      rows(`select s.code, s.finish_code, s.name, s.preview_hex, s.status::text as status, s.source, s.source_url, s.hl_code, s.erp_code, s.shade_no,
                   s.vendor, s.family, s.surface, s.use_on, s.availability, s.colour_source, s.colour_ref, s.sheet,
                   s.sheet_code, s.sheet_code_by, s.sheet_code_at::text as sheet_code_at,
                   case when a.storage_key is null then null else '/files/' || a.storage_key end as texture_url
              from shade s left join asset a on a.id = s.texture_asset_id
             order by (s.status = 'current') desc, s.finish_code, s.name`),
      rows(`select code, name from finish order by name`),
      rows<{ code: string; n: number }>(`select m.default_shade_code as code, count(distinct v.sku_id)::int as n
              from sku_material_slot m join sku_version v on v.id = m.version_id join sku s on s.current_version_id = v.id
             where m.default_shade_code is not null group by 1`),
      rows<{ code: string; n: number }>(`select code, count(*)::int as n from (
              select unnest(array[base_shade, wall_shade, loft_shade, tall_shade, accent_shade, counter_shade, insert_shade, profile_shade]) as code
                from kitchen_style where status <> 'retired') x where code is not null group by 1`),
      one<{ at: string | null; by: string | null; file: string | null }>(`select max(imported_at)::text as at,
              (array_agg(imported_by order by imported_at desc))[1] as by, (array_agg(sheet->>'file' order by imported_at desc))[1] as file
              from shade where sheet is not null`),
    ]);
    const u = new Map(used.map((r) => [r.code, r.n])), st = new Map(styled.map((r) => [r.code, r.n]));
    return {
      shades: shades.map((s) => ({ ...s, used_by_skus: u.get(s.code as string) ?? 0, used_by_styles: st.get(s.code as string) ?? 0 })),
      finishes, imported: last?.at ? last : null,
    };
  });

  // the sheet's shades, added or refreshed; with complete, a sheet shade no longer on it is marked discontinued.
  // Shades not from the sheet (source set: colours read off homelane.com designs) are never touched.
  app.post('/api/shades/import', async (req) => {
    const body = ImportBody.parse(req.body), actor = actorOf(req);
    const finishes = new Set((await rows<{ code: string }>(`select code from finish`)).map((f) => f.code));
    const bad = body.shades.filter((s) => !finishes.has(s.finish_code));
    if (bad.length) throw new HttpError(400, `Unknown finish ${[...new Set(bad.map((s) => s.finish_code))].join(', ')}`);
    const out = { added: 0, refreshed: 0, retired: 0, removed: 0, kept_texture: 0 };
    await tx(async (t) => {
      for (const s of body.shades) {
        const was = await one<{ sheet: unknown; colour_source: string | null }>(`select sheet, colour_source from shade where code = $1`, [s.code], t);
        if (was && was.sheet == null) throw new HttpError(409, `${s.code} exists and is not a Core Finish Sheet shade`);
        // a swatch from HomeLane's image is kept until the image is sent again; a code colour can replace it only if there was none
        const keep = was?.colour_source === 'image' && s.colour?.from !== 'image';
        if (keep) out.kept_texture++;
        const vals = [s.code, s.finish_code, s.name, keep ? null : s.colour?.hex ?? null, s.status, s.hl_code, s.erp_code, s.shade_no, s.vendor, s.family,
          s.surface, s.use_on, s.availability, keep ? null : s.colour?.from ?? null, keep ? null : s.colour?.ref ?? null,
          { ...s.sheet, file: body.file }, actor, keep];
        await one(`insert into shade (code, finish_code, name, preview_hex, status, hl_code, erp_code, shade_no, vendor, family, surface, use_on,
                     availability, colour_source, colour_ref, sheet, imported_at, imported_by)
                   values ($1, $2, $3, $4, $5::sku_status, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, now(), $17)
                   on conflict (code) do update set finish_code = excluded.finish_code, name = excluded.name, status = excluded.status,
                     hl_code = excluded.hl_code, erp_code = excluded.erp_code, shade_no = excluded.shade_no, vendor = excluded.vendor,
                     family = excluded.family, surface = excluded.surface, use_on = excluded.use_on, availability = excluded.availability,
                     sheet = excluded.sheet, imported_at = now(), imported_by = excluded.imported_by,
                     preview_hex = case when $18 then shade.preview_hex else excluded.preview_hex end,
                     colour_source = case when $18 then shade.colour_source else excluded.colour_source end,
                     colour_ref = case when $18 then shade.colour_ref else excluded.colour_ref end`, vals, t);
        if (was) out.refreshed++; else out.added++;
      }
      if (body.complete) {
        // a sheet shade no longer on it: removed if nothing uses it, else discontinued (kept for what uses it, never offered)
        const keep = body.shades.map((s) => s.code);
        const gone = await t.query(`delete from shade s where s.sheet is not null and not (s.code = any($1))
            and not exists (select 1 from sku_material_slot m where m.default_shade_code = s.code)
            and not exists (select 1 from sku_slot_option o where o.shade_code = s.code)
            and not exists (select 1 from kitchen_style k where s.code in (k.base_shade, k.wall_shade, k.loft_shade, k.tall_shade, k.accent_shade, k.counter_shade, k.insert_shade, k.profile_shade))`, [keep]);
        const r = await t.query(`update shade set status = 'discontinued' where sheet is not null and status = 'current' and not (code = any($1))`,
          [body.shades.filter((s) => s.status === 'current').map((s) => s.code)]);
        out.removed = gone.affectedRows ?? 0;
        out.retired = r.affectedRows ?? 0;
      }
    });
    return out;
  });

  // a colour not on the sheet said to be one of the sheet's shades (or no longer): the Category team's call, recorded
  app.post('/api/shades/:code/sheet-code', async (req) => {
    const code = Code.parse((req.params as { code: string }).code), actor = actorOf(req);
    const { sheet_code } = z.object({ sheet_code: Code.nullable() }).parse(req.body);
    if (!(await one<{ ok: boolean }>(`select is_category_checker($1) as ok`, [actor]))?.ok)
      throw new HttpError(403, 'Which sheet shade a colour is, is a call for the Category team: switch to someone on the team.');
    const sh = await one<{ finish_code: string; sheet: unknown }>(`select finish_code, sheet from shade where code = $1`, [code]);
    if (!sh) throw new HttpError(404, 'No such shade');
    if (sh.sheet != null) throw new HttpError(409, 'This shade is on the Core Finish Sheet already');
    if (sheet_code) {
      const t = await one<{ finish_code: string; sheet: unknown; status: string }>(`select finish_code, sheet, status::text as status from shade where code = $1`, [sheet_code]);
      if (!t || t.sheet == null) throw new HttpError(400, `${sheet_code} is not a Core Finish Sheet shade`);
      if (t.status !== 'current') throw new HttpError(400, `${sheet_code} is discontinued`);
      const glassy = (f: string) => (f === 'glass' || f === 'saint-gobain-lg' ? 'glass' : f);
      if (glassy(t.finish_code) !== glassy(sh.finish_code)) throw new HttpError(400, `${sheet_code} is ${t.finish_code}; this colour is ${sh.finish_code}`);
    }
    await one(`update shade set sheet_code = $2, sheet_code_by = $3, sheet_code_at = case when $2::text is null then null else now() end where code = $1 returning code`,
      [code, sheet_code, sheet_code ? actor : null]);
    return { code, sheet_code, by: sheet_code ? actor : null };
  });

  // HomeLane's finish image for a sheet shade: stored once (by content), the shade's texture; its average colour is the swatch colour
  app.post('/api/shades/:code/texture', async (req) => {
    const code = Code.parse((req.params as { code: string }).code), body = TextureBody.parse(req.body);
    const sh = await one<{ sheet: unknown }>(`select sheet from shade where code = $1`, [code]);
    if (!sh) throw new HttpError(404, 'No such shade');
    if (sh.sheet == null) throw new HttpError(409, 'Only a Core Finish Sheet shade takes a finish image here');
    const buf = Buffer.from(body.data, 'base64');
    if (buf.length < 64 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new HttpError(400, 'Send the image as a JPEG');
    const size = jpegSize(buf);
    const asset = await storeBuffer(buf, body.file_name.replace(/[^\w .()-]+/g, '_').replace(/\.\w+$/, '') + '.jpg', 'image/jpeg', { shade: code, source: body.ref, size });
    if (size) await one(`update asset set meta = meta || $2 where id = $1 returning id`, [asset.id, { size }]);   // an image stored before sizes were kept
    await one(`update shade set texture_asset_id = $2, preview_hex = $3, colour_source = 'image', colour_ref = $4, imported_by = $5 where code = $1`,
      [code, asset.id, body.hex, body.ref, actorOf(req)]);
    return { code, texture_url: `/files/${asset.storage_key}`, hex: body.hex };
  });
}

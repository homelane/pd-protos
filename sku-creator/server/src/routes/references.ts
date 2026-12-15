import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db, one } from '../db.js';
import { readCatalogueDoc } from '../services/extract/index.js';
import { pdfPageCount } from '../services/pdf.js';
import { getBundle, getSku, HttpError } from '../services/repo.js';
import { mimeFor, storeBuffer } from '../services/storage.js';
import { actorOf } from '../util.js';

const REF_TYPES = ['cid', 'pid', 'spec_sheet', 'photo', 'brochure', 'drawing', 'url', 'catalogue_doc', 'sample', 'other'] as const;

function guessType(fileName: string, mime: string): (typeof REF_TYPES)[number] {
  if (/^image\//.test(mime)) return 'photo';
  if (/\bcid\b/i.test(fileName)) return 'cid';
  if (/\bpid\b/i.test(fileName)) return 'pid';
  if (/\.(dwg|dxf)$/i.test(fileName)) return 'drawing';
  if (mime === 'application/pdf') return 'spec_sheet';
  return 'other';
}

export default async function referenceRoutes(app: FastifyInstance) {
  app.post('/api/skus/:id/references/upload', async (req) => {
    const { id } = req.params as { id: string };
    await getSku(id);
    const file = await req.file();
    if (!file) throw new HttpError(400, 'No file');
    const buf = await file.toBuffer();
    const mime = file.mimetype && file.mimetype !== 'application/octet-stream' ? file.mimetype : mimeFor(file.filename);
    const field = (k: string) => { const f = file.fields[k] as { value?: string } | undefined; return f?.value?.trim() || undefined; };
    const pages = mime === 'application/pdf' ? await pdfPageCount(buf) : undefined;
    const asset = await storeBuffer(buf, file.filename, mime, pages ? { pages } : {});
    const refType = (REF_TYPES as readonly string[]).includes(field('ref_type') ?? '') ? field('ref_type')! : guessType(file.filename, mime);
    await one(`insert into reference_doc (sku_id, asset_id, ref_type, title, notes, added_by) values ($1, $2, $3, $4, $5, $6)`,
      [id, asset.id, refType, field('title') ?? file.filename, field('notes') ?? null, actorOf(req)]);
    return getBundle(id);
  });

  app.post('/api/skus/:id/references', async (req) => {
    const { id } = req.params as { id: string };
    const body = z.object({
      ref_type: z.enum(REF_TYPES), title: z.string().min(1).max(200),
      url: z.string().url().nullish(), source_path: z.string().nullish(), notes: z.string().nullish(),
    }).refine((b) => b.url || b.source_path, 'Give a URL or a catalogue path').parse(req.body);
    if (body.ref_type === 'catalogue_doc' && body.source_path && !readCatalogueDoc(body.source_path))
      throw new HttpError(400, `No catalogue doc at ${body.source_path}`);
    await one(`insert into reference_doc (sku_id, ref_type, title, url, source_path, notes, added_by) values ($1,$2,$3,$4,$5,$6,$7)`,
      [id, body.ref_type, body.title, body.url ?? null, body.source_path ?? null, body.notes ?? null, actorOf(req)]);
    return getBundle(id);
  });

  app.delete('/api/references/:id', async (req) => {
    const { id } = req.params as { id: string };
    const r = await one<{ sku_id: string }>(`select sku_id from reference_doc where id = $1`, [id]);
    if (!r) throw new HttpError(404, 'Reference not found');
    try {
      await db.query(`delete from reference_doc where id = $1`, [id]);
    } catch (err) {
      if ((err as { code?: string }).code === 'P0001')
        throw new HttpError(422, 'A version in review or published cites this reference, so it has to stay.');
      throw err;
    }
    return getBundle(r.sku_id);
  });
}

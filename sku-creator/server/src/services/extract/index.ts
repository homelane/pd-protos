// Runs an extraction over a SKU's references and records it as an agent_run.

import type { ExtractionResult } from '@sku/core';
import fs from 'node:fs';
import path from 'node:path';
import { config, PROJECT_ROOT } from '../../config.js';
import { one, rows } from '../../db.js';
import { pdfPages } from '../pdf.js';
import { getSku, HttpError, listReferences } from '../repo.js';
import { readStored } from '../storage.js';
import { claudeExtract, ExtractionError, type ClaudeSource } from './claude.js';
import { heuristicExtract, type TextSegment } from '../rules/specText.js';

/** Catalogue KB docs are read from this root only. */
export const CATALOGUE_KB_ROOT = path.resolve(process.env.SKU_CATALOGUE_KB ?? path.resolve(PROJECT_ROOT, '../../homelane-catalogue-kb'));

export function readCatalogueDoc(sourcePath: string): string | null {
  const full = path.resolve(CATALOGUE_KB_ROOT, sourcePath);
  if (!full.startsWith(CATALOGUE_KB_ROOT + path.sep) || !fs.existsSync(full)) return null;
  return fs.readFileSync(full, 'utf8');
}

const IMAGE = /^image\/(jpeg|png|gif|webp)$/;
const TEXT = /^text\//;

export async function runExtraction(
  versionId: string, mode: 'ai' | 'heuristic', opts: { text?: string; text_reference_id?: string | null } = {},
): Promise<ExtractionResult> {
  const v = await one<{ sku_id: string; state: string }>(`select sku_id, state from sku_version where id = $1`, [versionId]);
  if (!v) throw new HttpError(404, 'Version not found');
  if (mode === 'ai' && !config.ai.enabled) throw new HttpError(412, config.ai.reason);
  if (mode === 'ai' && config.ai.fake) throw new HttpError(412, 'The scripted test model cannot read files. Use a real API key for extraction.');
  const sku = await getSku(v.sku_id);
  const refs = await listReferences(v.sku_id);
  const run = (await one<{ id: number }>(
    `insert into agent_run (sku_id, version_id, agent, status, model, input) values ($1, $2, 'extract', 'running', $3, $4) returning id`,
    [v.sku_id, versionId, mode === 'ai' ? config.ai.model : 'heuristic@1', { mode, reference_ids: refs.map((r) => r.id), pasted_chars: opts.text?.length ?? 0 }],
  ))!;

  try {
    let result: Omit<ExtractionResult, 'agent_run_id'>;
    let usage = { input_tokens: 0, output_tokens: 0, cost_usd: 0 };
    let model = 'heuristic@1';

    if (mode === 'heuristic') {
      const segments: TextSegment[] = [];
      if (opts.text?.trim()) segments.push({ reference_id: opts.text_reference_id ?? null, locator: 'pasted text', text: opts.text });
      for (const r of refs) {
        if (r.storage_key && r.mime_type === 'application/pdf') {
          const pages = await pdfPages(readStored(r.storage_key)).catch(() => []);
          pages.forEach((t, i) => segments.push({ reference_id: r.id, locator: `${r.title}, p.${i + 1}`, text: t }));
        } else if (r.storage_key && r.mime_type && TEXT.test(r.mime_type)) {
          segments.push({ reference_id: r.id, locator: r.title, text: readStored(r.storage_key).toString('utf8') });
        } else if (r.ref_type === 'catalogue_doc' && r.source_path) {
          const t = readCatalogueDoc(r.source_path);
          if (t) segments.push({ reference_id: r.id, locator: r.source_path, text: t });
        }
      }
      const h = heuristicExtract(segments);
      result = { method: 'heuristic', fields: h.fields, notes: segments.length ? h.notes : ['No readable text found. Paste spec text, or upload a PDF with a text layer.'] };
    } else {
      const sources: ClaudeSource[] = [];
      refs.forEach((r, i) => {
        const base = { label: `R${i + 1}`, reference_id: r.id, title: r.title, ref_type: r.ref_type };
        if (r.storage_key && r.mime_type === 'application/pdf') sources.push({ ...base, kind: 'pdf', data: readStored(r.storage_key) });
        else if (r.storage_key && r.mime_type && IMAGE.test(r.mime_type)) sources.push({ ...base, kind: 'image', mime: r.mime_type, data: readStored(r.storage_key) });
        else if (r.storage_key && r.mime_type && TEXT.test(r.mime_type)) sources.push({ ...base, kind: 'text', text: readStored(r.storage_key).toString('utf8') });
        else if (r.ref_type === 'catalogue_doc' && r.source_path) {
          const t = readCatalogueDoc(r.source_path);
          if (t) sources.push({ ...base, kind: 'text', text: t });
        } else if (r.url) sources.push({ ...base, kind: 'url', url: r.url });
      });
      if (opts.text?.trim()) {
        const ref = refs.find((r) => r.id === opts.text_reference_id);
        sources.push({ label: `R${sources.length + 1}`, reference_id: ref?.id ?? refs[0]?.id ?? '', title: `Pasted text${ref ? ` from ${ref.title}` : ''}`, ref_type: 'other', kind: 'text', text: opts.text });
      }
      const categories = await rows<{ code: string; name: string; default_kind: string | null }>(`select code, name, default_kind from category order by code`);
      const out = await claudeExtract(sources, { sku: { code: sku.code, name: sku.name, kind: sku.kind, category_code: sku.category_code, brand: sku.brand }, categories });
      result = out.result;
      usage = out.usage;
      model = out.model;
    }

    await one(`update agent_run set status = 'succeeded', output = $2, input_tokens = $3, output_tokens = $4, model = $5, cost_usd = $6, finished_at = now() where id = $1`,
      [run.id, result, usage.input_tokens || null, usage.output_tokens || null, model, usage.cost_usd ? Math.round(usage.cost_usd * 10000) / 10000 : null]);
    return { agent_run_id: run.id, ...result };
  } catch (err) {
    await one(`update agent_run set status = 'failed', error = $2, finished_at = now() where id = $1`, [run.id, String((err as Error).message ?? err)]);
    if (err instanceof ExtractionError) throw new HttpError(422, err.message);
    throw err;
  }
}

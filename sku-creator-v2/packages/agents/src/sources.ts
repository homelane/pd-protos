// A source an agent reads: a drawing or a product sheet as a PDF (only the pages asked for, so a 60-page CID costs what
// its 4 pages do), a photo, or text. Only files under the source folders are read: HomeLane's catalogue folder and V2's
// own inbox (V2_SOURCES, colon-separated, to change them).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type Anthropic from '@anthropic-ai/sdk';
import { PDFDocument } from 'pdf-lib';

export interface Source { path?: string; pages?: string; text?: string; title?: string }
/** where a file a person uploads goes (a vendor's shade card, say): V2's own inbox */
export const INBOX = process.env.V2_INBOX ?? path.resolve(import.meta.dirname, '../../../.data/inbox');
export const SOURCE_ROOTS = (process.env.V2_SOURCES ?? [path.join(os.homedir(), 'Downloads/HLCatalog'), INBOX].join(':')).split(':').filter(Boolean);

/** "3-5,8" as page numbers from 1; every page when not given. */
export function pageList(spec: string | undefined, count: number): number[] {
  if (!spec) return Array.from({ length: count }, (_, i) => i + 1);
  const out = new Set<number>();
  for (const part of spec.split(',').map((x) => x.trim()).filter(Boolean)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!m) throw new Error(`pages are like 3-5,8: not ${part}`);
    const a = Number(m[1]), b = Number(m[2] ?? m[1]);
    for (let p = Math.min(a, b); p <= Math.max(a, b); p++) if (p >= 1 && p <= count) out.add(p);
  }
  if (!out.size) throw new Error(`no page in ${spec} of ${count}`);
  return [...out].sort((x, y) => x - y);
}

/** The file's real path, only when it is under a source folder. */
export function allowed(p: string) {
  const real = fs.realpathSync(p);
  if (!SOURCE_ROOTS.some((r) => fs.existsSync(r) && real.startsWith(fs.realpathSync(r) + path.sep))) throw new Error(`${p} is not under a source folder (${SOURCE_ROOTS.join(', ')})`);
  return real;
}

/** The source as content blocks for the model, and what was read (for the run's record). */
export async function loadSource(s: Source): Promise<{ blocks: Anthropic.Beta.BetaContentBlockParam[]; read: { file?: string; pages?: number[]; bytes?: number; chars?: number } }> {
  if (s.text) return { blocks: [{ type: 'text', text: `${s.title ? `${s.title}\n\n` : ''}${s.text}` }], read: { chars: s.text.length } };
  if (!s.path) throw new Error('a source is a file path or text');
  const file = allowed(s.path);
  const ext = path.extname(file).toLowerCase();
  const title = s.title ?? path.basename(file);
  if (ext === '.pdf') {
    const src = await PDFDocument.load(fs.readFileSync(file), { ignoreEncryption: true, updateMetadata: false });
    const pages = pageList(s.pages, src.getPageCount());
    const out = await PDFDocument.create();
    for (const p of await out.copyPages(src, pages.map((n) => n - 1))) out.addPage(p);
    const data = Buffer.from(await out.save()).toString('base64');
    return {
      blocks: [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data }, title: `${title}${s.pages ? `, pages ${s.pages}` : ''}` }],
      read: { file: path.basename(file), pages, bytes: Math.round(data.length * 0.75) },
    };
  }
  const media = ({ '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' } as const)[ext as '.jpg'];
  if (media) {
    const data = fs.readFileSync(file).toString('base64');
    return { blocks: [{ type: 'image', source: { type: 'base64', media_type: media, data } }, { type: 'text', text: `The photo above: ${title}` }], read: { file: path.basename(file), bytes: Math.round(data.length * 0.75) } };
  }
  if (['.txt', '.md', '.csv'].includes(ext)) { const text = fs.readFileSync(file, 'utf8'); return { blocks: [{ type: 'text', text: `${title}\n\n${text}` }], read: { file: path.basename(file), chars: text.length } }; }
  throw new Error(`can't read a ${ext} file yet: PDF, a photo or text`);
}

/** How many pages a PDF under a source folder has. */
export async function pdfPages(p: string) {
  return (await PDFDocument.load(fs.readFileSync(allowed(p)), { ignoreEncryption: true, updateMetadata: false })).getPageCount();
}

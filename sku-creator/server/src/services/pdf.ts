// PDFs without AI: page text for the rules, and page subsets so Claude looks
// only at the pages it needs instead of the whole file on every call.

import { PDFDocument } from 'pdf-lib';
import { readStored, storeBuffer } from './storage.js';

/** Page-by-page text. Scanned drawings with no text layer come back empty. */
export async function pdfPages(buf: Buffer, maxPages = 30): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: true, isEvalSupported: false, verbosity: 0 }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    pages.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ').trim());
  }
  await doc.destroy();
  return pages;
}

export async function pdfPageCount(buf: Buffer): Promise<number | null> {
  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, verbosity: 0 }).promise;
    const n = doc.numPages;
    await doc.destroy();
    return n;
  } catch { return null; }
}

export interface PdfIndex { pages: number; text: string[] }

// Same file, same index, every call: the text sent to Claude must not change
// between calls or the prompt cache misses.
const indexes = new Map<string, Promise<PdfIndex>>();

/** Page count and text layer of a stored PDF, read once per process. */
export function pdfIndex(storageKey: string): Promise<PdfIndex> {
  let p = indexes.get(storageKey);
  if (!p) {
    p = (async () => {
      const buf = readStored(storageKey);
      const pages = (await pdfPageCount(buf)) ?? 0;
      const text = await pdfPages(buf, 200).catch(() => [] as string[]);
      return { pages, text };
    })();
    indexes.set(storageKey, p);
  }
  return p;
}

/** True when the text layer is too thin to tell pages apart (a scan or an image-only export). */
export const isScanned = (ix: PdfIndex) => ix.text.join('').length < 20 * Math.max(1, ix.pages);

/** A PDF of just these pages (1-based), stored once; returns its storage key. */
export async function pdfSubset(storageKey: string, fileName: string, pages: number[]): Promise<string> {
  const src = await PDFDocument.load(readStored(storageKey), { updateMetadata: false, ignoreEncryption: true });
  const out = await PDFDocument.create({ updateMetadata: false });
  for (const p of await out.copyPages(src, pages.map((n) => n - 1))) out.addPage(p);
  const buf = Buffer.from(await out.save());
  const stem = fileName.replace(/\.pdf$/i, '');
  return (await storeBuffer(buf, `${stem} p${pages.join('-')}.pdf`, 'application/pdf', { subset_of: storageKey, pages })).storage_key;
}

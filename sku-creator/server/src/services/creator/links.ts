// Links pasted in a chat message (or read by the read_page tool). Each page is read once and kept in the chat as a
// file (R-labelled, like an upload): its text, the product data shops put in the page (its options, every variant's
// price, the colours with their swatches) and up to six of its photos, the main colour's angles first. A size or price taken
// from a link is then cited to that file and checked against its text, like a PDF's. Pages change and go away;
// the snapshot is what the value was read from. The reading itself is in linkPage.ts.

import { createHash } from 'node:crypto';
import { storeBuffer } from '../storage.js';
import { fetchPage, get, linksIn, MAX_IMAGE, slug, tag, type Page } from './linkPage.js';
import { attach, attachments, type AttachmentView } from './session.js';

export { linksIn };

/** Read one link into the chat: the page (or the photo or PDF it points at), and its photos. */
export async function readLink(sessionId: string, url: string, actor: string, photos = 6): Promise<{ added: string[]; page: Page }> {
  const base = `link ${slug(new URL(url))} ${tag(url)}`;
  const page = await fetchPage(url);
  const added: string[] = [];
  if (page.kind === 'file') {
    const ext = page.type === 'application/pdf' ? 'pdf' : page.type.split('/')[1].replace('jpeg', 'jpg');
    const a = await storeBuffer(page.buf, `${base}.${ext}`, page.type, { url });
    await attach(sessionId, a, actor); added.push(a.id);
    return { added, page };
  }
  const a = await storeBuffer(Buffer.from(page.snapshot, 'utf8'), `${base}.txt`, 'text/plain', { url, title: page.title });
  await attach(sessionId, a, actor); added.push(a.id);
  // its photos, so the look is in the chat too: fetched together, kept in the page's order
  const got = await Promise.all(page.photos.map(async (u) => {
    try {
      const p = await get(u, MAX_IMAGE);
      return /^image\/(jpeg|png|webp)$/.test(p.type) ? { u, p } : null;
    } catch { return null; }           // the page text is what matters; a photo that won't load is skipped
  }));
  let n = 0;
  const seen = new Set<string>();
  for (const g of got) {
    if (!g || n >= photos) continue;
    const sha = createHash('sha1').update(g.p.buf).digest('hex');
    if (seen.has(sha)) continue;
    seen.add(sha);
    const ia = await storeBuffer(g.p.buf, `${base} photo ${++n}.${g.p.type.split('/')[1].replace('jpeg', 'jpg')}`, g.p.type, { url: g.u, page: url });
    await attach(sessionId, ia, actor); added.push(ia.id);
  }
  return { added, page };
}

/** Read every link in a message into the chat. Returns the files to send with the message, and what failed. */
export async function attachLinks(sessionId: string, text: string, actor: string, progress: (t: string) => void) {
  const failed: { url: string; reason: string }[] = [];
  const ids: string[] = [];
  const before = await attachments(sessionId);
  for (const url of linksIn(text)) {
    // a link already read in this chat is not read again
    const known = before.filter((a) => a.file_name.includes(tag(url)));
    if (known.length) { ids.push(...known.map((a) => a.asset_id)); continue; }
    progress(`Reading ${new URL(url).hostname.replace(/^www\./, '')}`);
    try { ids.push(...(await readLink(sessionId, url, actor)).added); }
    catch (e) { failed.push({ url, reason: (e as Error).name === 'TimeoutError' ? 'the site took too long' : (e as Error).message }); }
  }
  const all = await attachments(sessionId);
  const added: AttachmentView[] = ids.map((id) => all.find((a) => a.asset_id === id)).filter((a): a is AttachmentView => !!a);
  return { added, failed };
}

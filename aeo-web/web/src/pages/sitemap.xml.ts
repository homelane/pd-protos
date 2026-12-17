import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { getImage } from 'astro:assets';
import { render, reviewerReal } from '../lib/shared';

// lastmod is the page's real review date, not the build date. Each page lists its main
// image (answer engines show images beside answers), and reviewer pages are included.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const GET: APIRoute = async ({ site }) => {
  const pages = (await getCollection('pages')).filter((p) => p.data.indexable).sort((a, b) => a.data.path.localeCompare(b.data.path));
  const looks = await getCollection('looks');
  // reviewer pages of real, approved reviewers only: a placeholder's page is not indexed (lib/shared.ts)
  const people = (await getCollection('people')).filter((p) => reviewerReal(p.data));
  const urls: string[] = [];
  for (const p of pages) {
    const imgs: { loc: string; title: string }[] = [];
    for (const b of p.data.blocks as any[]) {
      if ((b.type === 'hero' || b.type === 'pageHead') && b.image) {
        const img = String(b.image).startsWith('http') ? { src: b.image } : await getImage({ src: render(b.image), width: 1200, format: 'jpg' });
        imgs.push({ loc: new URL(img.src, site).href, title: b.imageAlt ?? '' });
      }
      if (b.type === 'gallery') for (const l of looks.filter((x) => x.data.room === b.room)) imgs.push({ loc: l.data.img, title: l.data.name });
    }
    const image = imgs.slice(0, 10).map((i) => `<image:image><image:loc>${esc(i.loc)}</image:loc>${i.title ? `<image:title>${esc(i.title)}</image:title>` : ''}</image:image>`).join('');
    urls.push(`  <url><loc>${new URL(p.data.path, site)}</loc><lastmod>${p.data.reviewedOn}</lastmod>${image}</url>`);
  }
  for (const r of people) {
    const last = pages.filter((p) => p.data.reviewedBy.id === r.id).map((p) => p.data.reviewedOn).sort().pop();
    urls.push(`  <url><loc>${new URL(`/reviewers/${r.id}`, site)}</loc>${last ? `<lastmod>${last}</lastmod>` : ''}</url>`);
  }
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>\n`, {
    headers: { 'content-type': 'application/xml; charset=utf-8' },
  });
};

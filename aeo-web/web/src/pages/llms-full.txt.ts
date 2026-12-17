import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { pageMarkdown } from '../lib/markdown';

// Every indexable page as markdown, in one file, most-asked topics first.
const ORDER = ['/', '/cost/home-interiors', '/estimate', '/plan-your-move-in', '/what-do-i-pay-and-when', '/is-my-home-ready', '/how-it-works'];
export const GET: APIRoute = async () => {
  const pages = (await getCollection('pages')).filter((p) => p.data.indexable);
  const rank = (path: string) => (ORDER.includes(path) ? ORDER.indexOf(path) : ORDER.length);
  pages.sort((a, b) => rank(a.data.path) - rank(b.data.path) || a.data.path.localeCompare(b.data.path));
  const parts = await Promise.all(pages.map(pageMarkdown));
  return new Response(parts.join('\n---\n\n'), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
};

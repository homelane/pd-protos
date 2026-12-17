import type { APIRoute } from 'astro';
import { getCollection, type CollectionEntry } from 'astro:content';
import { pageMarkdown } from '../lib/markdown';

// /estimate.md, /cost/2bhk.md, /index.md: each indexable page as markdown for AI readers.
export async function getStaticPaths() {
  const pages = (await getCollection('pages')).filter((p) => p.data.indexable);
  return pages.map((p) => ({ params: { slug: p.data.path === '/' ? 'index' : p.data.path.slice(1) }, props: { entry: p } }));
}

export const GET: APIRoute = async ({ props }) =>
  new Response(await pageMarkdown((props as { entry: CollectionEntry<'pages'> }).entry), { headers: { 'content-type': 'text/markdown; charset=utf-8' } });

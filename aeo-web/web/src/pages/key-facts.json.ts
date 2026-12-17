import type { APIRoute } from 'astro';
import { BRAND } from '../brand';
import { getCollection } from 'astro:content';
import { abs } from '../lib/schema';

// HomeLane's facts as data: only approved ones, each with where it was checked and when.
export const GET: APIRoute = async () => {
  const facts = (await getCollection('facts')).filter((f) => f.data.status === 'approved');
  return Response.json({
    publisher: BRAND.name,
    url: abs('/key-facts.json'),
    facts: facts.map((f) => ({ id: f.id, label: f.data.label, value: f.data.display, ...(f.data.note ? { note: f.data.note } : {}), ...(f.data.sourceUrl ? { source: f.data.sourceUrl } : {}), checked: f.data.checked })),
  });
};

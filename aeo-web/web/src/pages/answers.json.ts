import type { APIRoute } from 'astro';
import { BRAND } from '../brand';
import { getCollection } from 'astro:content';
import { allApproved } from '../lib/facts';
import { answers } from '../lib/markdown';
import { abs } from '../lib/schema';
import { reviewerReal } from '../lib/shared';

// Every question our pages answer, with a link straight to the answer, its date and its
// reviewer. Same rule as the structured data: an answer is listed once its facts are approved.
export const GET: APIRoute = async () => {
  const people = new Map((await getCollection('people')).map((p) => [p.id, p]));
  const all = await answers();
  const list = [];
  for (const a of all) {
    if (!(await allApproved(a.raw)) || !(await allApproved(a.rawAnswer))) continue;
    const r = people.get(a.reviewer);
    const real = r && reviewerReal(r.data);   // a placeholder reviewer is never named to a machine (lib/shared.ts)
    list.push({ question: a.question, answer: a.answer, url: a.url, page: a.page, updated: a.updated, ...(real ? { reviewedBy: { name: r!.data.name, role: r!.data.role, url: abs(`/reviewers/${r!.id}`) } } : {}) });
  }
  const updated = list.map((x) => x.updated).sort().pop() ?? null;
  return Response.json({ publisher: BRAND.name, url: abs('/answers.json'), updated, count: list.length, answers: list });
};

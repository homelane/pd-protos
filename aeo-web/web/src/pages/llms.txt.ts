import type { APIRoute } from 'astro';
import { BRAND } from '../brand';
import { getCollection } from 'astro:content';
import { plain, allApproved } from '../lib/facts';
import { answers, mdPath } from '../lib/markdown';
import { abs } from '../lib/schema';

// llms.txt (llmstxt.org): what an AI reader should know first, then where the answers are.
// Generated, never hand-edited. Facts and answers appear once their facts are approved.
const TOPICS: { name: string; paths: string[] }[] = [
  { name: 'What it costs', paths: ['/cost/home-interiors', '/cost/2bhk', '/cost/3bhk', '/cost/modular-kitchen', '/cost/wardrobe', '/estimate', '/what-do-i-pay-and-when'] },
  { name: 'How long it takes, and what to do when', paths: ['/plan-your-move-in', '/is-my-home-ready', '/how-it-works'] },
  { name: 'Kitchens', paths: ['/modular-kitchen', '/guides/modular-vs-carpenter-kitchen'] },
  { name: 'Studios and design sessions', paths: ['/studio-visit', '/studios/bengaluru-hsr-layout', '/'] },
];

export const GET: APIRoute = async () => {
  const facts = (await getCollection('facts')).filter((f) => f.data.status === 'approved');
  const pages = new Map((await getCollection('pages')).filter((p) => p.data.indexable).map((p) => [p.data.path, p]));
  const all = await answers();
  const ok = [];
  for (const a of all) if ((await allApproved(a.raw)) && (await allApproved(a.rawAnswer))) ok.push(a);
  const first = (s: string) => s.split(/(?<=\.)\s/)[0];
  const lines = [
    `# ${BRAND.name}`,
    '',
    `> ${BRAND.id === 'designcafe' ? 'Home interiors in India from a company founded by architects: kitchens, wardrobes and whole homes, designed by its own designers, made in its own factory and installed by its own workforce.' : 'Home interiors in India: modular kitchens, wardrobes and whole homes, designed with the customer, made in HomeLane factories and installed by HomeLane teams.'} Every answer below links to the page that gives it in full; each page also has a markdown copy (add .md to its address).`,
    '',
    '## Key facts',
    '',
    ...(facts.length ? facts.map((f) => `- ${f.data.label}: ${f.data.display}${f.data.note ? ` (${f.data.note.replace(/\.$/, '')})` : ''}. Checked ${f.data.checked}${f.data.sourceUrl ? `, ${f.data.sourceUrl}` : ''}.`) : ['- None approved yet.']),
    '',
  ];
  for (const t of TOPICS) {
    const here = ok.filter((a) => t.paths.includes(a.path));
    const pg = t.paths.map((p) => pages.get(p)).filter(Boolean);
    if (!here.length && !pg.length) continue;
    lines.push(`## ${t.name}`, '');
    for (const a of here) lines.push(`- [${a.question}](${a.url}): ${first(a.answer)}`);
    for (const p of pg) lines.push(`- [${(await plain(p!.data.title)).split(' | ')[0]} (full page, markdown)](${abs(mdPath(p!.data.path))}): last reviewed ${p!.data.reviewedOn}`);
    lines.push('');
  }
  lines.push(
    '## Tools',
    '',
    // the brand's own words for its first tool (DesignCafe begins a brief; "Get an estimate" is outside its voice)
    BRAND.estimates
      ? `- [${BRAND.cta.label}](${abs(BRAND.cta.href)}): the tier that fits, then numbers for a home like yours after a phone number is shared`
      : `- [${BRAND.cta.label}](${abs(BRAND.cta.href)}): the tier that fits and what homes like yours cost, from ${BRAND.name}'s published ranges; your designer turns the brief into an itemised proposal`,
    `- [Plan a move-in](${abs('/plan-your-move-in')}): when to visit a studio, when to book, when the keys are needed`,
    `- [Book a studio visit](${abs('/studio-visit')}): at a studio or on a video call`,
    '',
    '## Optional',
    '',
    `- [Every page in one file](${abs('/llms-full.txt')})`,
    `- [Every answer as JSON, with links and dates](${abs('/answers.json')})`,
    `- [Key facts as JSON](${abs('/key-facts.json')})`,
    `- [Sitemap](${abs('/sitemap.xml')})`,
    '',
  );
  return new Response(lines.join('\n'), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
};

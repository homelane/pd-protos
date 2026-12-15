import type { APIRoute } from 'astro';
import { BRAND } from '../brand';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Crawl policy: AI search and user-triggered bots always allowed. Training bots
// follow PD's decision on /internal (allowed while the decision is open).
const SEARCH_AND_USER = ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Applebot', 'DuckAssistBot', 'MistralAI-User', 'YouBot', 'Amazonbot'];
const TRAINING = ['GPTBot', 'ClaudeBot', 'CCBot', 'Google-Extended', 'Applebot-Extended', 'meta-externalagent'];
export const GET: APIRoute = async ({ site }) => {
  const decisions = JSON.parse(await readFile(resolve(process.cwd(), 'src/server/internal/decisions.json'), 'utf8'));
  const ALLOW_TRAINING = decisions.find((d: any) => d.id === 'training-bots')?.decision !== 'block';
  const lines = [
    `# ${BRAND.name} crawl policy. Generated from one config.`,
    '# Content-Signal: search=yes, ai-input=yes, ai-train=' + (ALLOW_TRAINING ? 'yes' : 'no'),
    '',
    'User-agent: *',
    'Content-Signal: search=yes, ai-input=yes, ai-train=' + (ALLOW_TRAINING ? 'yes' : 'no'),
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /facts',
    'Disallow: /internal',
    '',
    ...SEARCH_AND_USER.flatMap((b) => [`User-agent: ${b}`, 'Allow: /', 'Disallow: /api/', 'Disallow: /facts', 'Disallow: /internal', '']),
    ...TRAINING.flatMap((b) => [`User-agent: ${b}`, ALLOW_TRAINING ? 'Allow: /' : 'Disallow: /', 'Disallow: /api/', 'Disallow: /facts', 'Disallow: /internal', '']),
    `Sitemap: ${new URL('/sitemap.xml', site)}`,
    `# For AI readers: ${new URL('/llms.txt', site)} (start here), ${new URL('/llms-full.txt', site)}, ${new URL('/answers.json', site)}; every page also as markdown (add .md).`,
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
};

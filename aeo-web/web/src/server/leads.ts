// Mock lead API store. Production: a separate Node.js (Fastify) service that
// hands off to the CRM. Here: a local JSON file outside src/.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { dataFile } from './datadir';

const FILE = dataFile('leads.json');

export type LeadEvent = {
  at: string;
  kind: 'gate-start' | 'gate-verified' | 'booking' | 'plan-reminder' | 'callback';
  phoneLast4: string;
  whatsapp?: boolean;
  page?: string;
  source?: { referrer?: string; utm?: Record<string, string>; ai?: string | null };
  detail?: Record<string, unknown>;
};

export async function record(e: LeadEvent) {
  await mkdir(dirname(FILE), { recursive: true });
  let all: LeadEvent[] = [];
  try {
    all = JSON.parse(await readFile(FILE, 'utf8'));
  } catch {}
  all.push(e);
  await writeFile(FILE, JSON.stringify(all, null, 2));
}

const AI_HOSTS: [RegExp, string][] = [
  [/chatgpt\.com|chat\.openai\.com/, 'ChatGPT'],
  [/perplexity\.ai/, 'Perplexity'],
  [/gemini\.google\.com/, 'Gemini'],
  [/copilot\.microsoft\.com|bing\.com\/chat/, 'Copilot'],
  [/claude\.ai/, 'Claude'],
];

/** Tag AI-assistant referrals so qualified leads can be traced back to them. */
export function aiSource(referrer = '', utmSource = ''): string | null {
  for (const [re, name] of AI_HOSTS) if (re.test(referrer) || re.test(utmSource)) return name;
  return null;
}

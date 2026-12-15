// The assistant in its own words, from what HomeLane has published and approved. When a typed question isn't one our
// pages answer word for word, Claude answers it from the approved facts and the closest published answers, and names
// the page it came from. What they don't answer comes back as no answer, and the assistant offers a designer's call.
// Needs ANTHROPIC_API_KEY in the website's .env (never committed); without it the assistant works as before.
import hlFacts from '../content/data/facts.json';
import dcFacts from '../content/designcafe/data/facts.json';
import { BRAND } from '../brand';
const facts = BRAND.id === 'designcafe' ? dcFacts : hlFacts;

const env = (k: string): string | undefined => (import.meta.env as any)[k] ?? process.env[k];
export const aiReady = () => Boolean(env('ANTHROPIC_API_KEY'));

type QA = { q: string; a: string; path: string; title: string };
const STOP = new Set(
  'the and for you your what how does can are with will this that from have much many when who why which about into our its was not any there their they them did get got also want need'.split(' ')
);
const words = (t: string) => (t.toLowerCase().match(/[a-z0-9₹]+/g) ?? []).filter((w) => w.length > 2 && !STOP.has(w));

function closest(question: string, qa: QA[], n = 8): QA[] {
  const q = new Set(words(question));
  return qa
    .map((x) => ({ x, s: words(`${x.q} ${x.a}`).filter((w) => q.has(w)).length }))
    .filter((z) => z.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((z) => z.x);
}

const ABOUT = BRAND.id === 'designcafe'
  ? "DesignCafe is a home interiors company in India, founded by architects: its own designers, its own factory and its own workforce design, make and install kitchens, wardrobes, storage and whole homes. Speak like a thoughtful designer across a table: considered, quiet, never salesy; never use the words free, easy, deal or discount."
  : 'HomeLane designs, makes and installs home interiors in India: modular kitchens, wardrobes, storage and whole homes.';
const SYSTEM = `You answer questions on ${BRAND.name}'s website, as its assistant. ${ABOUT}
Answer only from the approved facts and the published answers you are given. Plain Indian English, warm and short: at most 70 words, no headings, no lists unless the question needs one.
Never give a price, a duration or a promise that is not in them. ${BRAND.estimates ? "A price for the customer's own home comes only from the estimate, after they confirm their phone number." : "A price for the customer's own home comes only from their designer's proposal."} Never ask the customer to choose a material, a finish or a brand by name: they tell us how they live and say yes or no to photos of our designs.
If they don't answer the question, reply with exactly NONE.
End with the source you used in square brackets: the number of a published answer, like [2], or [F] for the facts.`;

export async function ask(question: string, qa: QA[]): Promise<{ a: string; path: string; title: string } | null> {
  const key = env('ANTHROPIC_API_KEY');
  if (!key || !question.trim()) return null;
  const sources = closest(question, qa);
  const approved = (facts as any[])
    .filter((f) => f.status === 'approved')
    .map((f) => `- ${f.label}: ${f.display}${f.note ? ` (${f.note})` : ''}`)
    .join('\n');
  const pages = sources.map((x, i) => `[${i + 1}] ${x.title} (${x.path})\nQ: ${x.q}\nA: ${x.a}`).join('\n\n');
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: env('ANTHROPIC_MODEL') ?? 'claude-sonnet-5-5',
        max_tokens: 400,
        system: SYSTEM,
        messages: [{ role: 'user', content: `Approved facts:\n${approved}\n\nPublished answers:\n${pages || '(none close)'}\n\nThe customer asks: ${question.slice(0, 500)}` }],
      }),
    });
    if (!r.ok) return null;
    const out = await r.json();
    const text = String((out.content ?? []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('')).trim();
    if (!text || /^NONE\b/.test(text)) return null;
    const ref = text.match(/\[(\d+|F)\]\s*$/);
    const src = ref && ref[1] !== 'F' ? sources[Number(ref[1]) - 1] : null;
    // An answer from the approved facts has no one customer page to send the visitor to, so it goes without a link
    // (never to the internal page that keeps the facts)
    return { a: text.replace(/\s*\[(\d+|F)\]\s*$/, ''), path: src ? src.path : '', title: src ? src.title : '' };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

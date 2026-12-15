// Rules, no AI: checks a value Claude cites to a PDF against that PDF's own
// text layer, so an invented value is refused by the server instead of
// trusted. Cheaper models need this most. Photos and scans have no text to
// check against; their values still need a person's confirmation in the
// editor, like every value read from a file.

const norm = (s: string) => s.toLowerCase().replace(/[-_/]/g, ' ').replace(/[^a-z0-9.₹ ]/g, ' ').replace(/\s+/g, ' ').trim();
const numbers = (s: string) => [...s.replace(/(\d),(?=\d)/g, '$1').matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));

export interface PdfText { pages: string[] }

/** The pages a locator names ("p.4", "page 22", "pp. 4-5"), or all pages. */
function pagesFor(text: PdfText, locator: string): string[] {
  const m = /\bp(?:age|p)?\.?\s*(\d+)(?:\s*[-–]\s*(\d+))?/i.exec(locator);
  if (!m) return text.pages;
  const a = Number(m[1]), b = Number(m[2] ?? m[1]);
  const picked = text.pages.slice(Math.max(0, a - 1), Math.max(a, b));
  return picked.length ? picked : text.pages;
}

/** A number the file states: it must appear in the cited page's text (or anywhere, if the page has none). */
export function numberStated(text: PdfText, value: number, locator = ''): boolean {
  // as written, in cm, or in inches or feet (shops often list sizes in inches), to the nearest mm
  const near = (xs: number[]) => xs.some((n) => Math.abs(n - value) < 0.01 || Math.abs(n * 10 - value) < 0.01
    || (n > 0 && (Math.abs(n * 25.4 - value) <= Math.max(1, value * 0.005) || Math.abs(n * 304.8 - value) <= Math.max(1, value * 0.005))));
  const pages = pagesFor(text, locator);
  if (near(pages.flatMap(numbers))) return true;
  return pages.every((p) => !p.trim()) && near(text.pages.flatMap(numbers));
}

const stem = (w: string) => (w.length >= 4 ? w.replace(/s$/, '') : w);
const words = (s: string) => norm(s).split(' ').filter((w) => w.length >= 3).map(stem);

/**
 * A word or phrase the file states, e.g. a shade name, a handle type or a spec
 * fact: every word of one of the phrases appears in the file ("Drawer over
 * shutters" matches "2 drawer unit ... shutter"). Plurals count as the same word.
 */
export function phraseStated(text: PdfText, phrases: string[]): boolean {
  const all = new Set(words(text.pages.join(' ')));
  return phrases.map(words).some((ws) => ws.length > 0 && ws.every((w) => all.has(w)));
}

/** Plain-language reason for a refused citation. */
export function notStated(label: string, what: string): string {
  return `${label}'s text never states ${what}. Record a value only if the file states it; otherwise leave it unset, or ask the person.`;
}

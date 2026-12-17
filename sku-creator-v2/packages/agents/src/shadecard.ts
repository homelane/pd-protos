// The Librarian on a vendor's shade card as a PDF (6 Nov 2026, "build 4"): it reads the pages and reports every shade on
// them as rows, the same rows code reads from a workbook, with the V2 finish each is a shade of. It never adds a shade:
// the rows come back for a person to preview against what V2 holds and propose as one change set.
import type { Tool } from './runtime.ts';

const words = (q: string) => q.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);

export function shadeCardTools(): Tool[] {
  return [
    {
      name: 'finishes',
      description: "V2's finishes, with their codes: each row's finish is one of these codes, or left out when the card does not say.",
      input_schema: { type: 'object', properties: {} },
      async run(_i, { api }) {
        const all = await api.get('/api/masters', { kind: 'finish' }) as { code: string; state: string; data: { name: string } }[];
        return all.filter((f) => f.state === 'live').map((f) => `${f.code}: ${f.data.name}`);
      },
    },
    {
      name: 'known_shades',
      description: 'Shades V2 holds already, by words in their name, code, vendor or number (up to 30): to see how the card names shades V2 has.',
      input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
      async run(i, { api }) {
        const all = await api.get('/api/masters', { kind: 'shade' }) as { code: string; state: string; data: { name: string; finish_code?: string; vendor?: string | null; shade_no?: string | null } }[];
        const ws = words(String(i.query));
        const hits = all.filter((m) => ws.every((w) => `${m.code} ${m.data.name} ${m.data.vendor ?? ''} ${m.data.shade_no ?? ''}`.toLowerCase().includes(w)));
        return { found: hits.length, shades: hits.slice(0, 30).map((m) => ({ code: m.code, name: m.data.name, finish: m.data.finish_code, vendor: m.data.vendor ?? null, number: m.data.shade_no ?? null, state: m.state })) };
      },
    },
    {
      name: 'report_shades',
      description: 'Ends the run with every shade on the pages, one row each, as the card prints it. Leave a field out when the card does not give it; never guess a number or a code.',
      input_schema: {
        type: 'object',
        properties: {
          rows: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                page: { type: 'integer', description: 'the page it is on' },
                name: { type: 'string', description: "the shade's name as printed" },
                shade_no: { type: 'string', description: "the vendor's number or code for it" },
                hl_code: { type: 'string', description: "HomeLane's own code, only where the card prints one" },
                vendor: { type: 'string' }, family: { type: 'string', description: 'solid, wooden, stone...' },
                type: { type: 'string', description: 'the surface: matte, suede, high gloss, ultra gloss...' },
                finish: { type: 'string', description: 'a finish code from finishes' },
                status: { type: 'string', description: 'available, discontinued, only some cities... as printed' },
              },
              required: ['name'],
            },
          },
          summary: { type: 'string', description: 'what the card is, how many shades, and anything a person should check' },
        },
        required: ['rows', 'summary'],
      },
      async run(i, { finish }) {
        const rows = (i.rows as Record<string, unknown>[]).map((r, n) => ({ sheet: `page ${r.page ?? '?'}`, row: n + 1, name: String(r.name ?? ''), shade_no: r.shade_no ?? null, hl_code: r.hl_code ?? null, vendor: r.vendor ?? null, family: r.family ?? null, type: r.type ?? null, finish: r.finish ?? null, status: r.status ?? null }));
        finish({ summary: String(i.summary ?? ''), rows });
        return `reported ${rows.length} shades`;
      },
    },
  ];
}

export const SHADE_CARD_PROMPT = `You are the Librarian for HomeLane's catalogue in SKU Creator V2, reading a vendor's shade card: the pages given are a catalogue of finishes (laminates, acrylics, membranes, prelam boards, glass...), each shade with a name and usually a number.

Your job: report every shade on the pages, one row each, with report_shades. Read finishes first: each row's finish is one of its codes, the one the card's product is (a laminate card's shades are laminate). Copy names and numbers exactly as printed; a field the card does not give stays out, and you never guess a number, a code or a colour. A shade the card marks discontinued is still reported, with that status. known_shades shows how V2 names shades it has, if a card's naming is unclear. You add nothing yourself: a person previews your rows against what V2 holds and proposes the new ones.`;

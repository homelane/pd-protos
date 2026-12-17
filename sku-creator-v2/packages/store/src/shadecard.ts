// A vendor's shade card read into shades (PD, 6 Nov 2026, "build 4": import a vendor's shade card, every new shade
// proposed as one batch). A workbook's sheets are read in code: each sheet's header row found by its "Shade Name"
// column, each row below it a shade with its number, HomeLane code, vendor, family, type and status. A PDF is read by
// the Librarian into the same rows. Each sheet is given its finish (guessed from its name and categories, a person
// confirms). Each row is then matched against the shades V2 holds: by HomeLane code, by vendor and number, by finish
// and name (where the numbers agree or one side has none). What matches nothing is new; a row the card marks discontinued is never added.
import { masters, type Master, type MasterData } from './masters.ts';
import type { Store } from './store.ts';

/** One row of a card, as read: the sheet (or page) it is on, and what its columns said. */
export interface CardRow {
  sheet: string; row: number; name: string;
  shade_no?: string | null; hl_code?: string | null; vendor?: string | null; family?: string | null; type?: string | null;
  category?: string | null; status?: string | null; remarks?: string | null;
  /** the V2 finish it is a shade of: the sheet's, or what the Librarian read */
  finish?: string | null;
}
/** a sheet of a card; its finish is for the rows that do not name their own */
export interface CardSheet { name: string; header: string[]; rows: CardRow[]; categories: string[]; finish: string | null }
/** A row matched against the shades V2 holds. */
export interface MatchedRow extends CardRow {
  state: 'new' | 'known' | 'skip';
  /** the code it is known as, or would be added as */
  code: string | null;
  why: string;
  data?: MasterData;
}

const COLS: [keyof CardRow, RegExp][] = [
  ['name', /^(shade|colou?r)\s*name$|^name$/i], ['shade_no', /^(shade|colou?r)\s*(no\.?|number|code)$|^vendor'?s? (no|code)/i], ['hl_code', /hl\s*code/i],
  ['vendor', /^vendor|^brand|^make/i], ['family', /^family$/i], ['type', /^type$|^finish$|^texture$/i], ['category', /^category$/i],
  ['status', /^status$/i], ['remarks', /^remarks/i],
];
const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
/** "1146.0" from a workbook is 1146 on the card */
const num = (s: string) => s.replace(/^(\d+)\.0$/, '$1');

/** A workbook's sheets as rows: each sheet's header found by a name column in its first rows; sheets without one are
 *  not shade lists (a nomenclature, a city list) and are left out. */
export function cardSheets(book: Record<string, string[][]>, finishes: { code: string; name: string }[]): CardSheet[] {
  const out: CardSheet[] = [];
  for (const [name, rows] of Object.entries(book)) {
    const at = rows.slice(0, 8).findIndex((r) => (r ?? []).some((c) => COLS[0][1].test(clean(c))));
    if (at < 0) continue;
    const header = (rows[at] ?? []).map((c) => clean(c));
    const col = new Map<keyof CardRow, number>();
    for (const [k, re] of COLS) { const i = header.findIndex((h) => re.test(h)); if (i >= 0 && !col.has(k)) col.set(k, i); }
    const sheetRows: CardRow[] = [];
    for (let r = at + 1; r < rows.length; r++) {
      const cells = rows[r] ?? [];
      const nm = clean(cells[col.get('name')!]);
      if (!nm || /^note\b/i.test(nm)) continue;
      const get = (k: keyof CardRow) => (col.has(k) ? num(clean(cells[col.get(k)!])) || null : null);
      // a row whose category names a finish keeps it (a sheet may mix prelam and lacquered glass); the rest take the sheet's
      const category = get('category');
      sheetRows.push({ sheet: name, row: r + 1, name: nm, shade_no: get('shade_no'), hl_code: get('hl_code'), vendor: get('vendor'), family: get('family'), type: get('type'), category, status: get('status'), remarks: get('remarks'), finish: category ? guessFinish(category, finishes) : null });
    }
    if (!sheetRows.length) continue;
    const categories = [...new Set(sheetRows.map((x) => x.category).filter(Boolean) as string[])];
    // the sheet's finish: the one most of its rows name, else what its name and types say
    const named = new Map<string, number>();
    for (const x of sheetRows) if (x.finish) named.set(x.finish, (named.get(x.finish) ?? 0) + 1);
    const most = [...named].sort((p, q) => q[1] - p[1])[0]?.[0];
    out.push({ name, header, rows: sheetRows, categories, finish: most ?? guessFinish(`${name} ${[...new Set(sheetRows.map((x) => x.type))].join(' ')}`, finishes) });
  }
  return out;
}

/** The V2 finish a sheet's words name, when one is plain: its name and categories ("Prelam HDHMR", "Acrylic"). */
export function guessFinish(words: string, finishes: { code: string; name: string }[]): string | null {
  const w = words.toLowerCase();
  const has = (c: string) => finishes.some((f) => f.code === c);
  const tries: [RegExp, string][] = [
    // lacquered glass is a glass shade in V2 (cfs-lg-...), not a finish of its own; Saint Gobain LG holds none
    [/acr[yl]+ic/, 'acrylic'], [/membrane/, 'membrane'], [/lacquered glass|saint[ -]?gobain/, 'glass'], [/prelam|plpb|plmdf|plhdhmr|pre-lam/, 'prelam'],
    [/thermo/, 'thermo-laminate'], [/laminate/, 'laminate'], [/mirror/, 'mirror'], [/glass/, 'glass'], [/\bpu\b|polyurethane/, 'pu'], [/veneer/, 'veneer'],
    [/\bral\b/, 'ral'], [/paint/, 'paint'], [/metal/, 'metal'], [/fabric/, 'fabric'], [/stone/, 'stone'], [/wallpaper/, 'wallpaper'], [/suede/, 'suede'],
  ];
  for (const [re, code] of tries) if (re.test(w) && has(code)) return code;
  return null;
}

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const key = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** a name without the finish words V2 adds to some ("Almond Green lacquered glass" is the card's "Almond Green") */
const nameKey = (s: string | null | undefined) => key((s ?? '').replace(/\b(lacquered glass|laminate|acrylic|membrane|prelam|veneer|glass|finish)\b/gi, ''));
/** a vendor column that holds where it is sold, not who makes it (a quirk of some sheets) */
const notVendor = (s: string | null | undefined) => !!s && /available|select cities|only|discontinu/i.test(s);
const vendorKey = (s: string | null | undefined) => key((s ?? '').split(/\s+/)[0]);

/** Each row against the shades V2 holds: known (by HomeLane code, vendor and number, or finish and name), new (with the
 *  code it would be added as and its data), or passed over (the card says discontinued, no finish, said twice). */
export async function matchCard(store: Store, rows: CardRow[], source: string): Promise<MatchedRow[]> {
  const all = (await masters(store)).filter((m) => m.kind === 'shade' || m.kind === 'finish');
  const finishes = new Map(all.filter((m) => m.kind === 'finish').map((m) => [m.code, m]));
  const shades = all.filter((m) => m.kind === 'shade');
  const byCode = new Map(shades.map((m) => [m.code, m]));
  const byHl = new Map<string, Master>(), byNo = new Map<string, Master>(), byName = new Map<string, Master>();
  for (const m of shades) {
    if (m.data.hl_code) byHl.set(key(m.data.hl_code), m);
    if (m.data.shade_no) byNo.set(`${vendorKey(m.data.vendor)}|${key(String(m.data.shade_no))}`, m);
    byName.set(`${m.data.finish_code}|${nameKey(m.data.name)}`, m);
  }
  const seen = new Set<string>(), seenName = new Set<string>();
  return rows.map((r0): MatchedRow => {
    const r = notVendor(r0.vendor) ? { ...r0, vendor: null, status: r0.status ?? r0.vendor } : r0;
    // by name only where the numbers agree or one side has none: two numbers are two shades (gloss and matte of one
    // colour share a name), 6 Nov 2026
    const named = r.finish ? byName.get(`${r.finish}|${nameKey(r.name)}`) : undefined;
    const known = (r.hl_code && (byHl.get(key(r.hl_code)) ?? byCode.get(`cfs-${slug(r.hl_code)}`)))
      || (r.shade_no && r.vendor && byNo.get(`${vendorKey(r.vendor)}|${key(r.shade_no)}`))
      || (named && (!r.shade_no || !named.data.shade_no || key(String(named.data.shade_no)) === key(r.shade_no)) ? named : null) || null;
    const gone = /discontinu/i.test(`${r.status ?? ''} ${r.remarks ?? ''}`);
    if (known) return { ...r, state: 'known', code: known.code, why: `in V2 as ${known.code}${known.state !== 'live' ? `, ${known.state}` : ''}${gone && known.state === 'live' ? ': the card says discontinued, so retire it with a replacement' : ''}` };
    if (gone) return { ...r, state: 'skip', code: null, why: 'the card says discontinued' };
    if (!r.finish) return { ...r, state: 'skip', code: null, why: 'no finish for it: give its sheet one' };
    const fin = finishes.get(r.finish);
    if (!fin || fin.state !== 'live') return { ...r, state: 'skip', code: null, why: `${r.finish} is not a live finish` };
    const code = (r.hl_code ? `cfs-${slug(r.hl_code)}` : `${r.finish}-${slug(r.vendor ?? r.sheet).split('-')[0]}-${slug(r.shade_no || r.name)}`).slice(0, 80);
    const nk = `${r.finish}|${nameKey(r.name)}|${r.shade_no ? key(r.shade_no) : ''}`;
    if (seen.has(code) || seenName.has(nk)) return { ...r, state: 'skip', code, why: 'on the card twice' };
    seen.add(code); seenName.add(nk);
    const data: MasterData = {
      name: r.name, finish_code: r.finish, vendor: r.vendor ?? null, shade_no: r.shade_no ?? null, hl_code: r.hl_code ?? null, family: r.family ?? null,
      surface: r.type ?? null, availability: r.status && !/^available$/i.test(r.status) ? r.status : null, card: `${source} > ${r.sheet}, row ${r.row}`,
    };
    return { ...r, state: 'new', code, why: `new ${fin.data.name.toLowerCase()} shade`, data };
  });
}

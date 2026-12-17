// A simulated order book for the catalogue: made-up projects booked over six months, each with the live SKUs its
// design uses, its shutter finish and shade, its handles, and where it stands (designing, booked, in production, being
// installed, handed over, cancelled). It exists so the page can show what the catalogue team would see with real
// order lines; it is NOT HomeLane data, and every screen that uses it says so. HomeLane's own order lines replace it.
//
// How the picks are made (assumptions, all of them; the file lists them):
// - rooms by home size, and each room's units by how often such a unit is in a home (the PICKS table below);
// - within a pool, common widths more often (600 before 450 and 900, 150 and 200 rarely), and each SKU a fixed
//   popularity from its code, about one in eight close to never; a second live SKU of the same module and width
//   (a code ending -2 or -3) is rarely picked, as a designer picks the first;
// - shutter finish by a fixed mix, shade by a fixed popularity within the finish (styles' shades more often), never a
//   white or whitewash look (PD, 15 Oct 2026);
// - stage from the booking date and the 45, 55 or 75-day programme Timeline promises (Timeline Alterego), some late.
//
// Usage: npm run simulate:book -w server   (API must be running; writes catalogues/simulated-book-<as of>.json)
import fs from 'node:fs';
import path from 'node:path';
import { API } from './lib/api.js';

const AS_OF = process.env.AS_OF ?? '2026-10-17';
const BOOKED = 720, DESIGNS = 180, DAYS = 182;
const OUT = path.resolve(import.meta.dirname, `../../../catalogues/simulated-book-${AS_OF}.json`);

interface Item { code: string; name: string; category_code: string; width_mm: number | null; geometry: { module?: { flags?: Record<string, boolean> } } | null;
  slots: { slot_key: string; options: { finish: string }[] }[] | null }
interface Shade { code: string; name: string; finish_code: string; status: string; used_by_styles: number }

async function get<T>(url: string): Promise<T> {
  const r = await fetch(API + url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json() as Promise<T>;
}

// one fixed stream of numbers, so the book is the same every time it is made from the same catalogue
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a += 0x6d2b79f5; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const R = rng(20261017);
const chance = (p: number) => R() < p;
const between = (a: number, b: number) => a + Math.floor(R() * (b - a + 1));
const weighted = <T>(pairs: [T, number][]): T | null => {
  const tot = pairs.reduce((s, [, w]) => s + w, 0);
  if (!(tot > 0)) return null;
  let x = R() * tot;
  for (const [v, w] of pairs) { x -= w; if (x <= 0) return v; }
  return pairs[pairs.length - 1][0];
};
const hash = (s: string) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };

const [catalogue, board] = await Promise.all([get<Item[]>('/api/catalogue'), get<{ shades: Shade[] }>('/api/shades')]);

// how often a designer picks a SKU from its pool: its width, its own fixed popularity, a near-duplicate rarely
const WIDTH: Record<number, number> = { 600: 3, 450: 2, 900: 2.2, 800: 1.6, 1000: 1.3, 950: 1.2, 1050: 1, 1150: 0.8, 750: 1, 650: 1, 525: 1, 300: 1, 1200: 0.8, 200: 0.35, 150: 0.3 };
const popularity = (it: Item) => {
  const u = hash(it.code);
  const own = u < 0.12 ? 0.03 : 0.4 + 1.6 * u;
  const dup = /-[23]$/.test(it.code) ? 0.05 : 1;
  const w = it.width_mm ? (WIDTH[it.width_mm] ?? 0.7) : 1;
  return own * dup * w;
};
const flags = (it: Item) => it.geometry?.module?.flags ?? {};
const inCat = (prefix: string) => (it: Item) => it.category_code === prefix || it.category_code.startsWith(`${prefix}.`);
const named = (re: RegExp) => (it: Item) => re.test(it.name);
const not = (f: (it: Item) => boolean) => (it: Item) => !f(it);
const and = (...fs: ((it: Item) => boolean)[]) => (it: Item) => fs.every((f) => f(it));
const pool = (f: (it: Item) => boolean) => catalogue.filter(f);
const FILLER = named(/filler/i);

const kitchen = inCat('kitchen');
const gola = (it: Item) => !!flags(it).gola || /^GOLA-|^GBF/.test(it.code);
const P = {
  base: { handle: pool(and(kitchen, (i) => !!flags(i).base, (i) => !flags(i).corner, (i) => !flags(i).tall, not(FILLER), not(gola), not(named(/sink|hob|pelmet/i)))),
    gola: pool(and(kitchen, (i) => !!flags(i).base, (i) => !flags(i).corner, (i) => !flags(i).tall, not(FILLER), gola, not(named(/sink|hob/i)))) },
  sink: { handle: pool(and(kitchen, named(/sink/i), not(gola))), gola: pool(and(kitchen, named(/sink/i), gola)) },
  hobUnit: { handle: pool(and(kitchen, named(/hob/i), not(gola))), gola: pool(and(kitchen, named(/hob/i), gola)) },
  wall: { handle: pool(and(kitchen, (i) => !!flags(i).wall, (i) => !flags(i).corner, not(FILLER), not(gola))),
    gola: pool(and(kitchen, (i) => !!flags(i).wall, (i) => !flags(i).corner, not(FILLER), gola)) },
  cornerBase: { handle: pool(and(kitchen, (i) => !!flags(i).base && (!!flags(i).corner || /blind corner/i.test(i.name)), not(gola))),
    gola: pool(and(kitchen, (i) => !!flags(i).base && (!!flags(i).corner || /blind corner/i.test(i.name)), gola)) },
  cornerWall: { handle: pool(and(kitchen, (i) => !!flags(i).wall && (!!flags(i).corner || /blind corner/i.test(i.name)), not(gola))),
    gola: pool(and(kitchen, (i) => !!flags(i).wall && !!flags(i).corner, gola)) },
  tall: { handle: pool(and(kitchen, (i) => !!flags(i).tall, not(gola))), gola: pool(and(kitchen, (i) => !!flags(i).tall, gola)) },
  filler: { handle: pool(and(kitchen, FILLER, not(gola))), gola: pool(and(kitchen, FILLER)) },
  pelmet: pool(and(kitchen, named(/pelmet/i))),
  kitchenLoft: pool(and(inCat('loft'), named(/kitchen loft/i))),
  loft: pool(and(inCat('loft'), named(/^Loft Frame/i), (i) => !/-T$/.test(i.code))),
  loftTall: pool(and(inCat('loft'), (i) => /-T$/.test(i.code))),
  loftTrim: pool(and(inCat('loft'), named(/side panel|top filler/i))),
  hinged: pool(and(inCat('bedroom-wardrobe.hinged-wardrobes'), not(FILLER), not(named(/dresser/i)))),
  hingedFiller: pool(and(inCat('bedroom-wardrobe.hinged-wardrobes'), FILLER)),
  dresser: pool(and(inCat('bedroom-wardrobe'), named(/dresser/i))),
  sliding: pool(and(inCat('bedroom-wardrobe.sliding-wardrobes'), not(FILLER), not(named(/entertainment/i)))),
  slidingFiller: pool(and(inCat('bedroom-wardrobe.sliding-wardrobes'), FILLER)),
  internals: pool(inCat('bedroom-wardrobe.wardrobe-internals')),
  tvUnit: pool(and((i) => inCat('storage-other-modules')(i) || inCat('bedroom-wardrobe.sliding-wardrobes')(i), named(/entertainment/i))),
  tvPanel: pool(and(inCat('ceiling.wall-panelling'), named(/salvis|TV/i))),
  wallPanel: pool(and((i) => inCat('ceiling.wall-panelling')(i) || inCat('storage-other-modules')(i), named(/wall panel/i), not(named(/salvis/i)))),
  crockery: pool(and(inCat('storage-other-modules'), named(/crockery|mondrian|glass shutter/i))),
  shoe: pool(and(inCat('storage-other-modules'), named(/shoe/i))),
  pooja: pool((i) => inCat('storage-other-modules.pooja-units')(i) || inCat('furniture.mandirs')(i)),
  partition: pool((i) => inCat('storage-other-modules.storage-partition-units')(i) || inCat('site-work.partitions')(i)),
  study: pool((i) => inCat('storage-other-modules.study-and-wfh-modules')(i) || /desk/i.test(i.name)),
  storage: pool(and((i) => i.category_code === 'storage-other-modules', not(named(/entertainment|crockery|mondrian|shoe|wall panel|mirror/i)))),
  mirror: pool(and(inCat('storage-other-modules'), named(/mirror/i))),
  vanity: pool(inCat('vanity')),
  bed: pool(inCat('furniture.beds')),
  bedside: pool(and((i) => inCat('miscellaneous-hardware.hl-beds')(i) || /side table/i.test(i.name), not(inCat('furniture.coffee-tables')))),
  sofa: pool(inCat('furniture.sofas')),
  coffee: pool(inCat('furniture.coffee-tables')),
  dining: pool(inCat('furniture.dining-tables')),
  chair: pool(inCat('furniture.chairs')),
  decor: pool(inCat('furniture.decor')),
  tv: pool(and(inCat('furniture'), named(/\bTV\b/))),
  hob: pool(inCat('appliances.hobs')), chimney: pool(inCat('appliances.chimneys')), oven: pool(inCat('appliances.built-in-ovens')),
  microwave: pool(inCat('appliances.microwaves')), fridge: pool(inCat('appliances.refrigerators')),
  wallpaper: pool(inCat('surfaces.wallpaper')), paint: pool(inCat('surfaces.paint')), ceiling: pool(inCat('ceiling.false-ceiling')),
  siteWall: pool(inCat('site-work.wall-panelling')), jaali: pool(inCat('miscellaneous-hardware.jaali-offerings')),
  e3: pool(inCat('miscellaneous-hardware.e3-wall-panelling-pid')), siteOther: pool(inCat('site-work.other')),
  presetBed: pool(inCat('presets.bedroom')), presetKitchen: pool(inCat('presets.kitchen')), presetLiving: pool(inCat('presets.living')),
  curtains: pool((i) => /curtain|pelmet/i.test(i.name) && !inCat('kitchen')(i)),
};
const pick = (list: Item[]) => weighted(list.map((it) => [it, popularity(it)] as [Item, number]));

// shutter finishes by a fixed mix, and the shades of each by a fixed popularity (styles' shades more often)
const FINISH_MIX: [string, number][] = [['laminate', 45], ['acrylic', 15], ['high-gloss', 12], ['pu', 8], ['membrane', 6], ['thermo-laminate', 6]];
const WHITE = /white|whitewash|ivory|snow|frost/i;
const shadesOf = new Map<string, [string, number][]>();
for (const f of FINISH_MIX.map(([f]) => f)) {
  const list = board.shades.filter((s) => s.finish_code === f && s.status === 'current' && !WHITE.test(s.name))
    .map((s) => ({ s, u: hash(s.code) })).sort((a, b) => a.u - b.u);
  shadesOf.set(f, list.map(({ s }, i) => [s.code, (1 / Math.pow(i + 1, 0.9)) * (s.used_by_styles > 0 ? 4 : 1)]));
}

type Stage = 'designing' | 'booked' | 'production' | 'installation' | 'handed' | 'cancelled';
interface Project { id: string; started: string; booked: string | null; stage: Stage; programme_days: number | null; install_by: string | null;
  bhk: number; finish: string; shade: string | null; handle: 'bar' | 'long' | 'knob' | 'gola'; lines: [string, number][] }
const day = (offset: number) => new Date(Date.parse(`${AS_OF}T00:00:00Z`) - offset * 864e5).toISOString().slice(0, 10);

function design(): Pick<Project, 'bhk' | 'finish' | 'shade' | 'handle' | 'lines'> {
  const lines = new Map<string, number>();
  const add = (it: Item | null, n = 1) => { if (it) lines.set(it.code, (lines.get(it.code) ?? 0) + n); };
  const some = (list: Item[], p: number, lo = 1, hi = 1) => { if (list.length && chance(p)) for (let i = between(lo, hi); i > 0; i--) add(pick(list)); };
  const bhk = weighted<number>([[2, 3], [3, 5], [4, 2]])!;
  const line = P.base.gola.length && chance(0.25) ? 'gola' : 'handle';
  if (chance(0.95)) {
    const K = <T extends { handle: Item[]; gola: Item[] }>(x: T) => (x[line].length ? x[line] : x.handle);
    some(K(P.sink), 1); some(K(P.hobUnit), 0.7); some(K(P.base), 1, 3, 6); some(K(P.wall), 1, 3, 6);
    some(K(P.cornerBase), 0.7); some(K(P.cornerWall), 0.45); some(K(P.tall), 0.6, 1, 2); some(K(P.filler), 0.8, 1, 3);
    some(P.pelmet, 0.25); some(P.kitchenLoft, 0.35, 1, 2); some(P.loftTall, 0.2);
    some(P.hob, 0.45); some(P.chimney, 0.45); some(P.oven, 0.15); some(P.microwave, 0.1); some(P.fridge, 0.08); some(P.presetKitchen, 0.04);
  }
  for (let b = 0; b < bhk; b++) {
    if (chance(0.9)) {
      if (chance(0.65)) { some(P.hinged, 1, 1, 2); some(P.hingedFiller, 0.4); } else { some(P.sliding, 1); some(P.slidingFiller, 0.35); }
      some(P.loft, 0.5, 1, 2); some(P.loftTrim, 0.25); some(P.internals, 0.25); some(P.dresser, 0.18);
    }
    some(P.bed, 0.35); some(P.bedside, 0.12); some(P.presetBed, 0.05); some(P.curtains, 0.15);
  }
  some(P.tvUnit, 0.8); some(P.tvPanel, 0.4); some(P.wallPanel, 0.25); some(P.crockery, 0.35); some(P.shoe, 0.35); some(P.pooja, 0.3);
  some(P.partition, 0.12); some(P.study, 0.25); some(P.storage, 0.3, 1, 2); some(P.mirror, 0.15); some(P.presetLiving, 0.05);
  some(P.vanity, 0.4, 1, bhk > 2 ? 2 : 1);
  some(P.sofa, 0.35); some(P.coffee, 0.25); some(P.dining, 0.2); some(P.chair, 0.15, 1, 2); some(P.decor, 0.15); some(P.tv, 0.3);
  some(P.wallpaper, 0.25, 1, 2); some(P.paint, 0.1); some(P.ceiling, 0.35); some(P.siteWall, 0.1); some(P.jaali, 0.08); some(P.e3, 0.05); some(P.siteOther, 0.05);
  const finish = weighted(FINISH_MIX)!;
  const shade = weighted(shadesOf.get(finish) ?? []);
  const handle = line === 'gola' ? 'gola' : weighted<'bar' | 'long' | 'knob'>([['bar', 65], ['long', 20], ['knob', 15]])!;
  return { bhk, finish, shade, handle, lines: [...lines] };
}

const projects: Project[] = [];
for (let i = 0; i < BOOKED; i++) {
  // bookings spread over six months, more in recent ones (60% even, 40% leaning recent)
  const ago = Math.min(DAYS - 1, Math.floor(chance(0.6) ? R() * DAYS : DAYS * (1 - Math.sqrt(R()))));
  const programme = weighted<number>([[45, 50], [55, 35], [75, 15]])!;
  const late = chance(0.2) ? between(3, 25) : 0;
  const into = ago / (programme + late);
  const stage: Stage = chance(0.04) ? 'cancelled' : into < 0.3 ? 'booked' : into < 0.7 ? 'production' : into <= 1 ? 'installation' : 'handed';
  const started = ago + between(10, 35);
  projects.push({ id: `SIM-${String(i + 1).padStart(4, '0')}`, started: day(started), booked: day(ago), stage, programme_days: programme,
    install_by: day(ago - programme - late), ...design() });
}
for (let i = 0; i < DESIGNS; i++) {
  const ago = between(0, 75);
  projects.push({ id: `SIM-D${String(i + 1).padStart(3, '0')}`, started: day(ago), booked: null, stage: 'designing', programme_days: null, install_by: null, ...design() });
}
projects.sort((a, b) => (b.booked ?? b.started).localeCompare(a.booked ?? a.started));

const book = {
  simulated: true,
  title: 'Simulated order book (made up, not HomeLane data)',
  as_of: AS_OF, window_days: DAYS, made_at: new Date().toISOString(), catalogue_skus: catalogue.length,
  note: 'Made-up projects so the catalogue can show usage, project stages and the switch-off checks before HomeLane order lines are connected. Replace with real order lines; never quote these numbers.',
  assumptions: [
    `${BOOKED} bookings over ${DAYS} days, more in recent months; ${DESIGNS} designs started in the last 75 days, not booked yet`,
    'Rooms by home size (2, 3 or 4 bedrooms) and each unit by how often such a unit is in a home: the PICKS in server/src/scripts/simulate-book.ts',
    'Common widths picked more often; each SKU a fixed popularity from its code, about one in eight close to never; a second SKU of the same module and width (code ending -2 or -3) rarely',
    `Shutter finish mix: ${FINISH_MIX.map(([f, w]) => `${f} ${w}`).join(', ')}; shades by a fixed popularity, styles' shades more often, never a white look`,
    "Stage from the booking date and Timeline's 45, 55 or 75-day programme (one in five up to 25 days late); 4% cancelled",
  ],
  stages: { designing: 'designed, not booked', booked: 'booked, design being finalised', production: 'in the factory', installation: 'delivered, being installed', handed: 'handed over', cancelled: 'cancelled' },
  projects,
};
fs.writeFileSync(OUT, JSON.stringify(book, null, 0).replace(/\{"id"/g, '\n{"id"'));
const by = projects.reduce<Record<string, number>>((m, p) => ({ ...m, [p.stage]: (m[p.stage] ?? 0) + 1 }), {});
const used = new Set(projects.flatMap((p) => p.lines.map(([c]) => c)));
console.log(`${projects.length} simulated projects (${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(', ')})`);
console.log(`${used.size} of ${catalogue.length} live SKUs used at least once -> ${path.relative(process.cwd(), OUT)}`);

// HomeLane's studio network: src/data/studio-network.json, generated from homelane.com's store locator
// by scripts/homelane-studios.mjs. Shared by the blocks, the page's structured data and the assistant.
import homelane from '../data/studio-network.json';
import designcafe from '../data/designcafe/studio-network.json';
import { BRAND_ID } from '../brand';

const network = (BRAND_ID === 'designcafe' ? designcafe : homelane) as typeof homelane;
export type NetStudio = (typeof homelane.studios)[number] & { features?: string[] };

export const NETWORK = network;
export const STUDIOS: NetStudio[] = network.studios;

// Our city pages, and the studio cities each one covers (HomeLane's locator puts Belapur under Mumbai;
// DesignCafe lists Navi Mumbai separately).
export const CITY_PAGES: Record<string, { name: string; label: string; path: string; cities: string[] }> = {
  bengaluru: { name: 'Bengaluru', label: 'Bengaluru', path: '/cities/bengaluru', cities: ['bengaluru'] },
  mumbai: { name: 'Mumbai', label: 'Mumbai, Thane and Navi Mumbai', path: '/cities/mumbai', cities: ['mumbai', 'thane', 'navi-mumbai'] },
};

/** The studios in our city page's cities, or in locator cities given by slug. */
export function studiosIn(cities: string[]): NetStudio[] {
  const slugs = cities.flatMap((c) => CITY_PAGES[c]?.cities ?? [c]);
  return STUDIOS.filter((s) => slugs.includes(s.citySlug));
}

/** Cities with studios, most studios first. */
export function citiesByCount(): { slug: string; name: string; region: string; studios: NetStudio[] }[] {
  const by = new Map<string, { slug: string; name: string; region: string; studios: NetStudio[] }>();
  for (const s of STUDIOS) {
    const x = by.get(s.citySlug) ?? { slug: s.citySlug, name: s.city, region: s.region, studios: [] };
    x.studios.push(s);
    by.set(s.citySlug, x);
  }
  return [...by.values()].sort((a, b) => b.studios.length - a.studios.length || a.name.localeCompare(b.name));
}

export const REGIONS = ['South', 'West', 'North', 'Central and East'];

const t12 = (hhmm: string | null) => {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h >= 12 ? 'pm' : 'am'}`;
};
const ALL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** "Open every day, 11am to 8pm" or "Closed Tuesdays, open 11am to 8pm". */
export function hoursText(s: Pick<NetStudio, 'days' | 'opens' | 'closes'>): string {
  const closed = ALL.filter((d) => !s.days.includes(d));
  const time = s.opens && s.closes ? `${t12(s.opens)} to ${t12(s.closes)}` : '';
  if (!closed.length) return `Open every day${time ? `, ${time}` : ''}`;
  return `Closed ${closed.map((d) => d + 's').join(' and ')}${time ? `; open ${time}` : ''}`;
}

/** Areas each city's studios serve, from homelane.com's locality pages. */
export function areasIn(cities: string[]): string[] {
  const slugs = cities.flatMap((c) => CITY_PAGES[c]?.cities ?? [c]);
  const areas = network.areas as Record<string, string[]>;
  return [...new Set(slugs.flatMap((c) => areas[c] ?? []))].sort();
}

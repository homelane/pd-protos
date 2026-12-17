// Whose prices (PD, 9 Nov 2026): a brand and a city in the top bar. The catalogue, the Items list and the Configurator
// show that brand's prices in that city; the base is HomeLane's in Bengaluru. Kept in this browser.
import { useEffect, useMemo, useState } from 'react';
import { BASE_AT, get, isBase, onChange, pricesAt, setPricesAt, type PricesAt } from './api';
import { Icon } from './icons';
import { listsFor, stackFactor, type PriceLists } from '../../engine/src/lists';
import { useData } from './ui';

/** The brand and city chosen, kept up to date as it changes. */
export function usePricesAt(): PricesAt & { key: string; base: boolean } {
  const [x, setX] = useState(pricesAt());
  useEffect(() => onChange(() => setX(pricesAt())), []);
  return { ...x, key: `${x.brand}|${x.city}`, base: isBase(x) };
}
export const BRAND_NAME: Record<string, string> = { homelane: 'HomeLane', designcafe: 'DesignCafe' };
/** "DesignCafe, Hyderabad" */
export const pricesSaid = (x: PricesAt) => `${BRAND_NAME[x.brand] ?? x.brand}, ${x.city}`;

/** The top bar's pick: whose prices every screen shows. */
export function PricesPick() {
  const now = usePricesAt();
  const { data } = useData(() => get<{ brands: { key: string; name: string }[]; cities: string[]; lists: { brand?: string; city?: string; state: string }[] }>('/pricebook'), []);
  const brands = data?.brands ?? [{ key: 'homelane', name: 'HomeLane' }, { key: 'designcafe', name: 'DesignCafe' }];
  const cities = data?.cities ?? [BASE_AT.city];
  // a city a brand has a list for, live or in New, is marked
  const listed = new Set((data?.lists ?? []).filter((l) => l.brand === now.brand && l.state !== 'removed').map((l) => l.city));
  return (
    <div className={`prices-pick ${now.base ? '' : 'away'}`} title="Whose prices the screens show: a brand in a city. The standard is Bengaluru's, HomeLane the default brand." data-testid="prices-pick">
      <Icon name="tag" size={15} stroke={2} />
      <select value={now.brand} onChange={(e) => setPricesAt({ ...now, brand: e.target.value })} aria-label="Brand" data-testid="prices-brand">
        {brands.map((b) => <option key={b.key} value={b.key}>{b.name}</option>)}
      </select>
      <select value={now.city} onChange={(e) => setPricesAt({ ...now, city: e.target.value })} aria-label="City" data-testid="prices-city">
        {cities.map((c) => <option key={c} value={c}>{c}{c === BASE_AT.city ? ' (standard)' : listed.has(c) ? '' : ' (no list)'}</option>)}
      </select>
      {!now.base && <button className="ghost sm" onClick={() => setPricesAt(BASE_AT)} title="Back to HomeLane in Bengaluru">HomeLane, Bengaluru</button>}
    </div>
  );
}

interface Book { brands: { key: string; factor: number | null }[]; live_lists: PriceLists; gst_pct: number }
/** A brand's price in a city from an item's listed price (the standard with every brand's lists everywhere), as the
 *  engine prices it: times the brand's layer and the lists at its other levels in Latest (its brand in every city, every
 *  brand in its city, its brand in its city; each its SKU's, else its category's, else everything's), multiplied. The
 *  Configurator prices exactly; this is the same to within a rupee. */
export function useAtPrice() {
  const now = usePricesAt();
  const { data } = useData(() => get<Book>('/pricebook'), []);
  return useMemo(() => {
    const said = now.base ? null : pricesSaid(now);
    if (!data) return { price: (x: number | null, _code?: string, _category?: string) => x, margin: (_p: number | null, _c: number | null, m: number | null) => m, said };
    const stack = listsFor(data.live_lists, { brand: now.brand, city: now.city === BASE_AT.city ? undefined : now.city }).filter((x) => x.level !== 'everywhere');
    const b = data.brands.find((x) => x.key === now.brand)?.factor ?? 1;
    if (!stack.length && b === 1) return { price: (x: number | null, _code?: string, _category?: string) => x, margin: (_p: number | null, _c: number | null, m: number | null) => m, said: said && `${said} (no list, so the standard)` };
    return {
      price: (p: number | null, code = '', category = '') => (p == null ? null : Math.round(p * b * stackFactor(stack, { code, category_code: category }) * 100) / 100),
      margin: (p: number | null, cost: number | null, _m: number | null) => (p == null || cost == null ? null : Math.round((1 - cost / (p / (1 + data.gst_pct / 100))) * 1000) / 10),
      said: said ?? `${pricesSaid(now)}, its lists`,
    };
  }, [now.key, data]); // eslint-disable-line react-hooks/exhaustive-deps
}

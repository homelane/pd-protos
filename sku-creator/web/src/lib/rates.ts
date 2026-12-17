// The rate card costing uses: the server's active one (an ingested procurement card, or the built-in market card),
// fetched once; the built-in card stands in until it arrives (server services/rates.ts).
import { MARKET_RATES, type RateCard } from '@sku/core';
import { useEffect, useState } from 'react';

let card: RateCard = MARKET_RATES;
let loading: Promise<RateCard> | null = null;

export function useRateCard(): RateCard {
  const [c, setC] = useState<RateCard>(card);
  useEffect(() => {
    loading ??= fetch('/api/rates').then((r) => (r.ok ? r.json() as Promise<RateCard> : MARKET_RATES)).catch(() => MARKET_RATES);
    let live = true;
    loading.then((x) => { card = x; if (live) setC(x); });
    return () => { live = false; };
  }, []);
  return c;
}

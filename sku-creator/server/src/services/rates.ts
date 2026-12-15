// The rate card costing uses (PD, 19 Oct 2026: "we will only ingest ... the right numbers can be ingested very simply").
// An ingested card is a JSON file in catalogues/rates/, written by `npm run rates:ingest -w server -- <file.csv>` after it
// passes the units-of-cost contract (core rates/contract.ts); catalogues/rates/active.json names the one in use. With
// none active, the built-in market card (core rates/market-2026-10.ts) is used. A card that fails the contract is never
// used: the market card stands in and the server says why.

import fs from 'node:fs';
import path from 'node:path';
import { MARKET_RATES, validateRateCard, type RateCard } from '@sku/core';
import { PROJECT_ROOT } from '../config.js';

export const RATES_DIR = path.join(PROJECT_ROOT, 'catalogues', 'rates');
const ACTIVE = path.join(RATES_DIR, 'active.json');

let cache: { key: string; card: RateCard } | null = null;
const mtime = (f: string) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };

/** The id of the active ingested card, or null for the built-in market card. */
export function activeRateId(): string | null {
  try { const id = JSON.parse(fs.readFileSync(ACTIVE, 'utf8')).id; return typeof id === 'string' && id ? id : null; } catch { return null; }
}

/** The card in use: the active ingested one, when it exists and passes the contract; else the market card. */
export function rateCard(): RateCard {
  const id = activeRateId();
  if (!id) return MARKET_RATES;
  const file = path.join(RATES_DIR, `${id}.json`);
  const key = `${id}|${mtime(ACTIVE)}|${mtime(file)}`;
  if (cache?.key === key) return cache.card;
  let card: RateCard = MARKET_RATES;
  try {
    const read = JSON.parse(fs.readFileSync(file, 'utf8')) as RateCard;
    const errors = validateRateCard(read).filter((x) => x.level === 'error');
    if (errors.length) console.warn(`Rate card ${id} fails the units-of-cost contract (${errors.length}): ${errors.slice(0, 3).map((e) => e.message).join(' ')} Using ${MARKET_RATES.id}.`);
    else card = read;
  } catch (e) { console.warn(`Rate card ${id} could not be read (${(e as Error).message}); using ${MARKET_RATES.id}.`); }
  cache = { key, card };
  return card;
}

/** Where a card lives, for a SKU's reference. */
export const rateCardPath = (card: RateCard) => (card.id === MARKET_RATES.id ? `packages/core/src/rates/${card.id}.ts` : `catalogues/rates/${card.id}.json`);

/** Every card on file, newest first, with the active one marked. */
export function rateCards(): { id: string; title: string; compiled: string; effective_from: string | null; active: boolean }[] {
  const active = activeRateId();
  const files = fs.existsSync(RATES_DIR) ? fs.readdirSync(RATES_DIR).filter((f) => f.endsWith('.json') && f !== 'active.json') : [];
  const list = files.flatMap((f) => {
    try { const c = JSON.parse(fs.readFileSync(path.join(RATES_DIR, f), 'utf8')) as RateCard; return [{ id: c.id, title: c.title, compiled: c.compiled, effective_from: c.effective_from ?? null, active: c.id === active }]; }
    catch { return []; }
  });
  return [{ id: MARKET_RATES.id, title: MARKET_RATES.title, compiled: MARKET_RATES.compiled, effective_from: null, active: !active }, ...list.sort((a, b) => (b.effective_from ?? b.compiled).localeCompare(a.effective_from ?? a.compiled))];
}

/** Make a card the one in use (null: back to the market card). */
export function setActiveRates(id: string | null) {
  fs.mkdirSync(RATES_DIR, { recursive: true });
  if (!id) { try { fs.unlinkSync(ACTIVE); } catch { /* none */ } }
  else fs.writeFileSync(ACTIVE, JSON.stringify({ id, since: new Date().toISOString() }, null, 1) + '\n');
  cache = null;
}

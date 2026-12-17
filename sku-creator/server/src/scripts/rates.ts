// Ingest a rate card (PD, 19 Oct 2026: "we will only ingest ... the right numbers can be ingested very simply").
//   npm run rates -w server -- template [file.csv]           the card in use as a CSV to fill in (one row a rate, with its unit)
//   npm run rates -w server -- check [file.csv]              a CSV, or the card in use, against the units-of-cost contract
//   npm run rates -w server -- ingest <file.csv> --id <id> --title "<title>" [--effective 2026-11-01] [--activate]
//   npm run rates -w server -- use <id | market>             which card costing uses
// A CSV row replaces that rate; rows left out keep the card in use's. A wrong unit, an unknown rate or a bad range is
// refused and nothing is written. The server picks the active card up on its next costing; prices already approved on
// a version do not change until someone re-prices that version.

import fs from 'node:fs';
import path from 'node:path';
import { rateCardFromCsv, rateCardToCsv, validateRateCard, type RateIssue } from '@sku/core';
import { rateCard, rateCards, RATES_DIR, setActiveRates } from '../services/rates.js';

const [cmd, ...rest] = process.argv.slice(2);
const flag = (name: string) => { const i = rest.indexOf(`--${name}`); return i >= 0 ? rest[i + 1] : undefined; };
const has = (name: string) => rest.includes(`--${name}`);
const today = new Date().toISOString().slice(0, 10);
const show = (issues: RateIssue[]) => { for (const x of issues) console.log(`  ${x.level === 'error' ? 'ERROR' : 'warn '} ${x.message}`); };

if (cmd === 'template') {
  const out = path.resolve(rest[0] ?? path.join(RATES_DIR, `template-${today}.csv`));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const card = rateCard();
  fs.writeFileSync(out, rateCardToCsv(card));
  console.log(`Wrote ${out}: ${card.title}, one row a rate. Fill in low, typical and high in each row's unit (the "per" column says what one unit is), then ingest it.`);
} else if (cmd === 'check') {
  const file = rest[0];
  const base = rateCard();
  const issues = file ? rateCardFromCsv(fs.readFileSync(file, 'utf8'), base, { id: 'check', title: 'check', compiled: today }).issues : validateRateCard(base);
  const errors = issues.filter((x) => x.level === 'error');
  console.log(file ? `${file} over ${base.id}:` : `${base.id} (${base.title}):`);
  show(issues);
  console.log(errors.length ? `${errors.length} error${errors.length === 1 ? '' : 's'}: not usable.` : `Passes the units-of-cost contract${issues.length ? ` (${issues.length} warning${issues.length === 1 ? '' : 's'})` : ''}.`);
  process.exitCode = errors.length ? 1 : 0;
} else if (cmd === 'ingest') {
  const file = rest[0], id = flag('id'), title = flag('title');
  if (!file || !id || !title) { console.error('Usage: rates ingest <file.csv> --id <id> --title "<title>" [--effective YYYY-MM-DD] [--activate]'); process.exit(2); }
  if (!/^[a-z0-9][a-z0-9-]{2,60}$/.test(id) || id === 'market-2026-10') { console.error(`${id}: use lower-case letters, digits and dashes, not the market card's id.`); process.exit(2); }
  const base = rateCard();
  const { card, issues, replaced } = rateCardFromCsv(fs.readFileSync(file, 'utf8'), base, { id, title, compiled: today, effective_from: flag('effective') ?? today });
  show(issues);
  const errors = issues.filter((x) => x.level === 'error');
  if (errors.length) { console.error(`${errors.length} error${errors.length === 1 ? '' : 's'}: nothing written.`); process.exit(1); }
  fs.mkdirSync(RATES_DIR, { recursive: true });
  const out = path.join(RATES_DIR, `${id}.json`);
  fs.writeFileSync(out, JSON.stringify(card, null, 1) + '\n');
  console.log(`Wrote ${out}: ${replaced} rate${replaced === 1 ? '' : 's'} from ${path.basename(file)}, the rest kept from ${base.id}; in effect from ${card.effective_from}.`);
  if (has('activate')) { setActiveRates(id); console.log(`Costing now uses ${id}.`); }
  else console.log(`Not in use yet: npm run rates -w server -- use ${id}`);
} else if (cmd === 'use') {
  const id = rest[0];
  if (!id) { console.error('Usage: rates use <id | market>'); process.exit(2); }
  if (id === 'market' || id === 'market-2026-10') { setActiveRates(null); console.log('Costing uses the built-in market card.'); }
  else {
    if (!fs.existsSync(path.join(RATES_DIR, `${id}.json`))) { console.error(`No card ${id} in ${RATES_DIR}.`); process.exit(1); }
    setActiveRates(id);
    const now = rateCard();
    console.log(now.id === id ? `Costing uses ${id}.` : `${id} fails the contract; costing stays on ${now.id}.`);
  }
} else {
  console.log('Rate cards:');
  for (const c of rateCards()) console.log(`  ${c.active ? '*' : ' '} ${c.id.padEnd(28)} ${c.title}${c.effective_from ? `, from ${c.effective_from}` : `, compiled ${c.compiled}`}`);
  console.log('\nCommands: template [file.csv] | check [file.csv] | ingest <file.csv> --id <id> --title "<title>" [--effective YYYY-MM-DD] [--activate] | use <id | market>');
}

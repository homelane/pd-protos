// Nucleus Pricing: the snapshot (PD, 27 Nov 2026: "lay it out in a separate local dashboard, just whatever data or details
// on pricing that we have, as cleanly, as simply, as clearly as possible"). Two brands, one shape (src/shape.mjs):
//   HomeLane: Nucleus's pricing dump (MySQL, 15 tables, 1.9 GB, read-only, streamed once).
//   DesignCafe (30 Nov 2026): DesignCafe's Nucleus price export, Excel workbooks read by src/designcafe.mjs.
// Names behind the ids come from the config dump as SKU Creator V2 staged it (read-only; never a login or credential
// table). Writes .data/pricing.json, which is all the server reads: HomeLane at its top (as Catalogue Consolidation reads
// it), DesignCafe under `designcafe`.
//   Input prices: every item's base price in every price version.
//   Markups (multipliers on cost): summarised as medians and ranges, by version, city, product, finish, board, module,
//   design and wardrobe line, since the raw markup tables hold 18.5 million rows.
// This data is HomeLane's and DesignCafe's costs and margins: it stays on this Mac (127.0.0.1 only; .data is not in git,
// never deployed).
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';
import { names, inputKinds, markupLabels, summarise, nameKeys, nm } from './shape.mjs';
import { designcafe, DC } from './designcafe.mjs';

export { stat } from './shape.mjs';
const ROOT = path.resolve(import.meta.dirname, '..');
export const DUMP = process.env.NP_DUMP ?? path.resolve(ROOT, '../Nucleus Pricing Database Dump');
export const STAGE = process.env.NP_STAGE ?? path.resolve(ROOT, '../SKU Creator V2/.data/nucleus/preprod-2026-11-06/staging.sqlite');
export const OUT = path.join(ROOT, '.data/pricing.json');
const PREFIX = 'nucleus_prices_preprod_8080_';
const CREDENTIAL = /user|token|auth|secret|password|session|credential|apikey|sapkeyvalue/i;

/** each tuple of a table's INSERT lines, as an array of raw fields (strings unquoted, NULL as null) */
export async function* rows(table) {
  if (CREDENTIAL.test(table)) throw new Error(`${table} is a credential table and is never read`);
  const rl = readline.createInterface({ input: fs.createReadStream(path.join(DUMP, `${PREFIX}${table}.sql`), { encoding: 'utf8', highWaterMark: 1 << 22 }), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.startsWith('INSERT INTO')) continue;
    const body = line.slice(line.indexOf('VALUES') + 7).replace(/;\s*$/, '');
    yield* parseValues(body);
  }
}
/** MySQL VALUES (a,'b',NULL),(c,...) to arrays; handles quotes and escapes */
export function* parseValues(s) {
  let i = 0;
  while (i < s.length) {
    if (s[i] !== '(') { i++; continue; }
    i++;
    const row = [];
    let field = '', quoted = false, inQ = false;
    for (; i < s.length; i++) {
      const c = s[i];
      if (inQ) {
        if (c === '\\') { field += s[++i]; continue; }
        if (c === "'") { inQ = false; continue; }
        field += c;
      } else if (c === "'") { inQ = true; quoted = true; }
      else if (c === ',' || c === ')') {
        row.push(!quoted && field === 'NULL' ? null : field);
        field = ''; quoted = false;
        if (c === ')') { i++; break; }
      } else field += c;
    }
    yield row;
  }
}

/** HomeLane: the pricing dump's price versions, input prices and markups */
async function homelane(N) {
  // price versions, oldest first
  const versions = [];
  for await (const r of rows('priceversions')) {
    const [id, name, desc, , , state, created, , , , published, , cityIds, brands] = r;
    versions.push({ id: Number(id), name: name.replace(/\s*-\s*/, ' ').replace(/\s+/g, ' ').trim(), desc, state, created: created?.slice(0, 10), published: published?.slice(0, 10) ?? null, cities: (cityIds ?? '').split(',').filter(Boolean).map((c) => nm(N.city, c, (x) => x.CityName) ?? `city ${c}`), brands: (brands ?? '').split('|').filter(Boolean) });
  }
  versions.sort((a, b) => a.id - b.id);
  const vi = new Map(versions.map((v, i) => [String(v.id), i]));
  const V = versions.length;

  // input prices: every item, its price in each version (null where the version has none)
  const inputs = [];
  for (const I of inputKinds(N)) {
    const items = new Map();
    for await (const r of rows(I.table)) {
      const v = vi.get(r[0]); if (v == null) continue;
      const k = I.sub != null ? `${r[I.id]}:${r[I.sub]}` : r[I.id];
      let it = items.get(k);
      if (!it) {
        it = { id: k, name: I.name(r[I.id], I.sub != null ? r[I.sub] : null) ?? `id ${r[I.id]} (not in the config dump)`, group: I.group(r[I.id]) ?? '', prices: Array(V).fill(null) };
        for (const e of Object.keys(I.extra ?? {})) it[e] = Array(V).fill(null);
        items.set(k, it);
      }
      it.prices[v] = Number(r[I.price]);
      for (const [e, col] of Object.entries(I.extra ?? {})) it[e][v] = r[col] == null ? null : Number(r[col]);
    }
    inputs.push({ key: I.key, label: I.label, items: [...items.values()].sort((a, b) => a.name.localeCompare(b.name)) });
    console.log(`  ${I.label}: ${items.size} items`);
  }

  // markups: by version, and in the latest version by each of their keys
  const latest = versions.findIndex((v) => v.state === 'Latest');
  const L = latest >= 0 ? latest : V - 1;
  async function* byVersion(table) { for await (const r of rows(table)) { const v = vi.get(r[0]); if (v != null) yield [v, r]; } }
  const vm = await summarise(byVersion('variantmarkups'), { markup: 7, city: 6, product: 2, module: 3, finish: 4, design: 5 }, V, L);
  console.log(`  variant markups: ${vm.rows} rows`);
  const cm = await summarise(byVersion('corematerialmarkups'), { markup: 6, city: 5, product: 2, core: 4 }, V, L);
  console.log(`  board markups: ${cm.rows} rows`);
  const wm = await summarise(byVersion('wismarkups'), { markup: 6, city: 5, line: [1, 2], lifestyle: 3, core: 4 }, V, L);
  console.log(`  wardrobe markups: ${wm.rows} rows`);
  const cityRows = [];
  for await (const r of rows('citymarkups')) { const v = vi.get(r[0]); if (v != null) cityRows.push({ v, city: nm(N.city, r[1], (x) => x.CityName) ?? `city ${r[1]}`, markup: Number(r[2]) }); }
  nameKeys([vm, cm, wm], markupLabels(N));

  return {
    label: 'HomeLane', source: { dump: 'nucleus_prices_preprod_8080 (MySQL dump, 6 Nov 2026)', names: 'Nucleus config dump, as SKU Creator V2 staged it (6 Nov 2026)' },
    versions, latest: L, inputs,
    markups: { variant: vm, board: cm, wardrobe: wm, city: cityRows },
  };
}

export async function snapshot() {
  const t0 = Date.now(), N = names(STAGE);
  console.log('HomeLane:');
  const hl = await homelane(N);
  console.log(`DesignCafe (${DC}):`);
  const dc = fs.existsSync(DC) ? await designcafe(N) : null;
  if (!dc) console.log('  no DesignCafe export there: left out');
  // HomeLane stays at the top, where Catalogue Consolidation reads it; DesignCafe beside it, in the same shape
  const out = { made: new Date().toISOString(), ...hl, designcafe: dc };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out));
  console.log(`${OUT}: ${(fs.statSync(OUT).size / 1048576).toFixed(1)} MB in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await snapshot();

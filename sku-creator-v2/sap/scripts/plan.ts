// Stages S1 to S3 on the newest SAP stage (PD, 8 Nov 2026): every row decided by its rules, each material matched to the
// V2 cost it prices, and the cost rows SAP's prices give, against Latest. Reads V2 (its cost rows; V2_API, default its
// own :4192) and writes nothing to it: the report and its tables go beside the stage (plan.md, materials.csv, cases.csv,
// matches.csv, keys.json). npm run sap:propose puts the rows in New.
//   npm run sap:plan [sap-YYYY-MM-DD]
import fs from 'node:fs';
import path from 'node:path';
import { SAP_RULES, crosswalk, decide, keyPrices, openStage, type CostKey, type NucleusCode } from '@v2/sap';
import { NUCLEUS_CODES, call, config, csv, known, plantsSaid, stageDir } from './lib.ts';

const API = process.env.V2_API ?? 'http://127.0.0.1:4192';
const dir = stageDir();
const { db, manifest } = openStage(dir);
const cfg = config(manifest.as_of);
const r = decide(db, cfg);
db.close();

// V2's cost rows on Latest, but each item's own, the store's prices and Nucleus's base prices (SAP prices none of them)
const costs = (await call<{ version: { id: string }; rows: { key: string; value: number; unit: string; label?: string; city?: string }[] }>(API, '/api/costs')).rows;
const keys: CostKey[] = [...new Map(costs.filter((x) => !/^(item|store|nx)\./.test(x.key) && (x.city ?? '*') === '*').map((x) => [x.key, { key: x.key, unit: x.unit, label: x.label ?? x.key, value: x.value }])).values()];
const nx = new Map<string, NucleusCode>();
if (fs.existsSync(NUCLEUS_CODES)) for (const c of JSON.parse(fs.readFileSync(NUCLEUS_CODES, 'utf8')).codes as NucleusCode[]) nx.set(c.code, c);
const x = crosswalk(r.materials.values(), keys, known(), nx);
const priced = keyPrices({ materials: r.materials, prices: r.prices, matches: x.matches, keys });
const proposed = keyPrices({ materials: r.materials, prices: r.prices, matches: x.matches, keys, bases: ['known', 'nucleus', 'words'] });

const live = [...r.materials.values()].filter((m) => m.state === 'live');
const byRule = new Map<string, number>();
for (const c of r.cases) byRule.set(c.rule, (byRule.get(c.rule) ?? 0) + 1);
const by = (b: string) => [...x.matches.values()].filter((m) => m.basis === b).length;
fs.writeFileSync(path.join(dir, 'materials.csv'), csv([['code', 'name', 'type', 'kind', 'unit', 'sap_unit', 'hsn', 'plant', 'state', 'price', 'basis', 'vendor', 'match', 'match_basis', 'source'],
  ...[...r.materials.values()].map((m) => { const p = r.prices.get(m.code), mt = x.matches.get(m.code); return [m.code, m.name, m.type, m.kind, m.unit, m.sap_unit, m.hsn, m.plant, m.state, p?.value.toFixed(4), p?.basis, p?.vendor, mt?.key, mt?.basis, m.source]; })]));
fs.writeFileSync(path.join(dir, 'cases.csv'), csv([['rule', 'code', 'detail', 'source'], ...[...r.cases, ...priced.cases.map((c) => ({ ...c, source: '' }))].map((c) => [c.rule, c.code, c.detail, c.source])]));
fs.writeFileSync(path.join(dir, 'matches.csv'), csv([['code', 'key', 'basis', 'why'], ...[...x.matches.values()].map((m) => [m.code, m.key, m.basis, m.why])]));
fs.writeFileSync(path.join(dir, 'keys.json'), JSON.stringify({ stage: manifest.id, made: new Date().toISOString(), against: API, keys: priced.keys, would_with_words: proposed.keys.filter((k) => !priced.keys.some((p) => p.key === k.key)) }, null, 2) + '\n');

const pct = (n: number | null) => (n == null ? 'new' : `${n > 0 ? '+' : ''}${n}%`);
const md = [
  `# SAP ${manifest.id}: what it gives V2`, '',
  `*From ${manifest.files.length} files (${Object.entries(manifest.tables).filter(([, n]) => n).map(([k, n]) => `${n} ${k} rows`).join(', ')}), staged ${manifest.staged_at}. ${plantsSaid(cfg)}; price order: ${(cfg.basis ?? ['moving average', 'info record', 'standard']).join(', then ')}${cfg.decided ? ` (${cfg.decided})` : ' (the default, until PD decides)'}.*`, '',
  `- **Materials:** ${r.materials.size} (${live.length} live, ${r.materials.size - live.length} deleted or blocked); parts ${live.filter((m) => m.kind === 'part').length}, modules ${live.filter((m) => m.kind === 'module').length}, traded goods ${live.filter((m) => m.kind === 'traded').length}, other ${live.filter((m) => m.kind === 'other').length}.`,
  `- **Prices:** ${r.prices.size} materials with one buying price at Bangalore's modular factories; ${r.other_plants.size} with prices at other plants, kept for the cities; ${r.custom.size} at the custom factory, kept for custom work.`,
  `- **Matched to V2's costs:** ${by('known')} by a code people agreed, ${by('nucleus')} by Nucleus's code, ${by('words')} by their names (proposals); ${x.none.length} live parts match nothing.`,
  `- **Cost rows SAP prices:** ${priced.keys.length} from agreed or Nucleus matches (these go to New); ${proposed.keys.length - priced.keys.length} more once the name matches are agreed.`, '',
  '## Cost rows', '', '| Cost | Latest | SAP | Change | From |', '|---|--:|--:|--:|---|',
  ...priced.keys.map((k) => `| ${k.key} (${k.label}) | ${k.latest ?? ''} | ${k.value} a ${k.unit} | ${pct(k.change_pct)} | ${k.materials.length} material${k.materials.length > 1 ? 's' : ''}${k.outliers.length ? `, ${k.outliers.length} outlying` : ''}${k.assumed.length ? `; assumed: ${k.assumed.join('; ')}` : ''} |`),
  '', '## Once the name matches are agreed', '', '| Cost | Latest | SAP | Change | From |', '|---|--:|--:|--:|---|',
  ...proposed.keys.filter((k) => !priced.keys.some((p) => p.key === k.key)).map((k) => `| ${k.key} | ${k.latest ?? ''} | ${k.value} a ${k.unit} | ${pct(k.change_pct)} | ${k.materials.map((m) => m.code).slice(0, 4).join(', ')}${k.materials.length > 4 ? ' ...' : ''} |`),
  '', '## Cases, by rule', '', '| Rule | What it decides | Rows |', '|---|---|--:|',
  ...SAP_RULES.map((x2) => `| ${x2.code}${x2.pds ? ' (PD\'s)' : ''} | ${x2.decides} | ${byRule.get(x2.code) ?? 0} |`),
  `| sap.cost.unit | a price whose unit can't be made the cost's | ${proposed.cases.length} |`,
  '', '## Live parts that match nothing', '', ...x.none.slice(0, 40).map((m) => `- ${m.code} ${m.name} (${m.unit})`), x.none.length > 40 ? `- and ${x.none.length - 40} more (materials.csv)` : '',
].join('\n');
fs.writeFileSync(path.join(dir, 'plan.md'), md + '\n');
console.log(md.split('\n## Once')[0]);
console.log(`\nWritten beside the stage: ${path.relative(process.cwd(), dir)}/plan.md, materials.csv, cases.csv, matches.csv, keys.json`);

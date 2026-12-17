// The live catalogue against the standards on record (GET /api/standards): each rule with how many live library modules
// and presets fail it, must-haves first. Exits 1 while a must-have fails, so it can stand in a check before a release.
//   npm run check:standards -w server                 the summary, and the SKUs failing each must-have
//   npm run check:standards -w server -- --all        every failing SKU, good-to-haves too
//   npm run check:standards -w server -- --report     the same, but always exits 0
import { call } from './lib/api.js';

interface Failing { code: string; sku_id: string; message: string }
interface RegRule { id: string; title: string; tier: 'must' | 'good' | 'sets' | string; domain: string; checked: number; failing: Failing[] }
interface Register { adopted: string; rules: RegRule[]; survey: { at: string | null; updating: boolean; stale: boolean; closed?: string[] } }

const args = process.argv.slice(2), all = args.includes('--all'), report = args.includes('--report');
const reg = await call<Register>('GET', '/api/standards?wait=1');
const failing = reg.rules.filter((r) => r.failing.length);
const must = failing.filter((r) => r.tier === 'must'), good = failing.filter((r) => r.tier === 'good');
const skus = (rs: RegRule[]) => new Set(rs.flatMap((r) => r.failing.map((f) => f.sku_id))).size;

console.log(`Standards on record (adopted ${reg.adopted}), checked ${reg.survey.at ?? 'now'}${reg.survey.stale ? ' (catalogue changed since: rechecking)' : ''}`);
if (reg.survey.closed?.length) console.log(`  not checked: ${reg.survey.closed.length} SKUs closed to new designs`);
console.log(`  must-haves: ${must.length ? `${must.reduce((a, r) => a + r.failing.length, 0)} findings on ${skus(must)} live SKUs` : 'none failing'}`);
console.log(`  good-to-haves: ${good.length ? `${good.reduce((a, r) => a + r.failing.length, 0)} findings on ${skus(good)} live SKUs` : 'none failing'}`);
for (const r of [...must, ...good]) {
  console.log(`\n${r.tier === 'must' ? 'MUST' : 'good'}  ${r.id}  ${r.title}: ${r.failing.length} of ${r.checked}`);
  const show = r.tier === 'must' || all ? r.failing : r.failing.slice(0, 3);
  for (const f of show) console.log(`      ${f.code.padEnd(26)} ${f.message}`);
  if (show.length < r.failing.length) console.log(`      ... ${r.failing.length - show.length} more (--all)`);
}
if (must.length && !report) process.exit(1);

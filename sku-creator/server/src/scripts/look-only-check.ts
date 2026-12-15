// Crawl a running SKU Creator, look only (src/lookOnly.ts), and fail on anything a colleague should not get from it: a
// cost, rate, margin or markup, the price rule, made-up usage, who made or approved what, a discontinued item, a change
// accepted, or a file it should not send. Every SKU and part it lists is opened, and every storefront card read.
//   npm run lookonly:check -w server -- [http://127.0.0.1:5299]
// npm run lookonly:stage runs it on each new copy before it replaces the one colleagues see (lookOnlyCheck).
import { pathToFileURL } from 'node:url';

// keys that carry what look only never sends (non-null), and words that say it in a sentence
const KEYS = new Set(['cost', 'costs', 'full', 'margin', 'markup', 'price_rule', 'by_class', 'window', 'why', 'checks', 'offer_margin', 'deepest', 'discount_max',
  'approved_by', 'created_by', 'edited_by', 'maker', 'submitted_by', 'proposed_by', 'decided_by', 'sheet_code_by', 'erp_code', 'calibration', 'buying', 'transfer_price']);
const NONZERO = new Set(['rate', 'amount', 'projects', 'in_flight', 'designs', 'units']);
const WORDS = /costs? us|\bmargin\b|\bmarkup\b|buying price|price rule|transfer price/i;

export async function lookOnlyCheck(at: string): Promise<{ reads: number; problems: string[] }> {
const BASE = at.replace(/\/$/, '');
const problems: string[] = [];
let reads = 0;
function scan(where: string, v: unknown, key = '', inPricing = false): void {
  if (Array.isArray(v)) { v.forEach((x) => scan(where, x, key, inPricing)); return; }
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>, pricing = inPricing || key === 'pricing' || key === 'live_pricing';
    if ((o.state === 'discontinued' || o.status === 'discontinued') && !('own_status' in o && o.own_status === 'current')) problems.push(`${where}: a discontinued item (${String(o.code ?? o.ref ?? '')})`);
    for (const [k, x] of Object.entries(o)) {
      if (KEYS.has(k) && x != null && x !== false && !(Array.isArray(x) && !x.length)) problems.push(`${where}: "${k}" sent`);
      if (NONZERO.has(k) && typeof x === 'number' && x !== 0 && key !== 'handle' && !(k === 'units' && where.includes('/storefront/'))) problems.push(`${where}: "${k}" ${x}`);
      if (pricing && k === 'inputs' && Array.isArray(x) && x.length) problems.push(`${where}: a price's cost inputs sent`);
      scan(where, x, k, pricing);
    }
    return;
  }
  if (typeof v === 'string' && WORDS.test(v)) problems.push(`${where}: says "${v.match(WORDS)![0]}" (${v.slice(0, 80)})`);
}

async function get(p: string, expect = 200) {
  const r = await fetch(BASE + p); reads++;
  if (r.status !== expect) { problems.push(`${p}: ${r.status}, expected ${expect}`); return null; }
  if (expect !== 200 || !/json/.test(r.headers.get('content-type') ?? '')) return null;
  const j = await r.json(); scan(p, j); return j;
}

const up = await fetch(`${BASE}/api/meta`).catch(() => null);
if (!up?.ok) return { reads, problems: [`no look-only SKU Creator at ${BASE}`] };

for (const p of ['/api/meta', '/api/auth/me', '/api/team', '/api/pipeline', '/api/skus', '/api/skus?q=hinge', '/api/shades', '/api/kitchen-styles', '/api/catalogue/sync']) await get(p);
const ov = await get('/api/control?source=sim') as { skus: { code: string; sku_id: string; version_id: string }[]; inputs: { ref: string; cls: string }[] } | null;
if (ov) {
  const refs = [...ov.skus.map((s) => `sku:${s.code}`), ...ov.inputs.filter((i) => i.cls !== 'shade').map((i) => i.ref), ...ov.inputs.filter((i) => i.cls === 'shade').slice(0, 40).map((i) => i.ref)];
  for (const r of refs) await get(`/api/control/item?ref=${encodeURIComponent(r)}&source=sim`);
  for (const s of ov.skus.slice(0, 25)) await get(`/api/versions/${s.version_id}/model.glb`);
  for (const s of ov.skus.slice(0, 60)) await get(`/api/skus/${s.sku_id}`);
}
const sf = await get('/storefront/data/index.json') as { cards: { code: string }[] } | null;
for (const c of sf?.cards ?? []) await get(`/storefront/data/cards/${encodeURIComponent(c.code)}.json`);

// what it refuses: every change, and what look only does not answer
for (const [m, p, code] of [['POST', '/api/control/switches/bulk', 403], ['POST', '/api/skus', 403], ['PUT', '/api/versions/x', 403], ['DELETE', '/api/references/1', 403]] as const) {
  const r = await fetch(BASE + p, { method: m, headers: { 'content-type': 'application/json' }, body: '{}' }); reads++;
  if (r.status !== code) problems.push(`${m} ${p}: ${r.status}, expected ${code}`);
}
for (const p of ['/api/library', '/api/catalogue', '/api/prices', '/api/control/closed', '/api/next', '/api/standards', '/api/approvals', '/api/store', '/api/modules', '/api/storefront',
  '/storefront/data/catalogue.txt', '/files/nothing-here.pdf', '/sku/x', '/create', '/insights', '/api/versions/00000000-0000-0000-0000-000000000000/model.glb']) await get(p, 404);

return { reads, problems: [...new Set(problems)] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const at = process.argv[2] ?? 'http://127.0.0.1:5299', { reads, problems } = await lookOnlyCheck(at);
  console.log(`${reads} reads of ${at}: ${problems.length ? `${problems.length} problem(s)` : 'nothing look only should not send'}`);
  for (const p of problems.slice(0, 40)) console.log(`  ✗ ${p}`);
  process.exit(problems.length ? 1 : 0);
}

// Bring live SKUs up to the standards on record (PD, 19 Oct 2026: "make sure we're correcting our system and the SKUs
// based on [the standards]"). Each fix is a new version of the SKU, sent for Category check; the Category team approves
// it. A SKU with a version already open is left alone and listed.
//   npm run apply:standards -w server -- wet-zone [--dry]     sink and vanity carcasses to BWP plywood (std.wet-zone)
// The value set cites the rule it comes from (method derived), not a person: the checker sees where it came from.

import { toDraft, upsertEv, type Sku, type VersionFull } from '@sku/core';
import { ACTOR, call } from './lib/api.js';

interface Row { id: string; code: string; status: string; latest_state: string; latest_version_no: number }
interface Bundle { sku: Sku; version: VersionFull }
interface RegRule { id: string; failing: { code: string; sku_id: string; message: string }[] }

const [fix, ...rest] = process.argv.slice(2);
const dry = rest.includes('--dry');
const FIXES: Record<string, { rule: string; why: string; apply: (b: Bundle) => string | null }> = {
  'wet-zone': {
    rule: 'std.wet-zone',
    why: 'A sink or vanity unit stands in water: its carcass is BWP plywood (IS 303 BWP or IS 710), a must-have on the standards on record (PD, 19 Oct 2026).',
    apply: (b) => {
      const d = toDraft(b.sku, b.version);
      const s = d.body.slots.find((x) => x.slot_key === 'carcass');
      if (!s || s.substrate_code === 'bwp-plywood') return null;
      const was = s.substrate_code;
      s.substrate_code = 'bwp-plywood';
      upsertEv(d.body, { field_path: 'slot.carcass.substrate', value: 'bwp-plywood', reference_id: null, locator: 'rule std.wet-zone',
        quote: 'Standards on record: IS 303:2024 BWP or IS 710:2024 marine plywood in wet zones', method: 'derived', confidence: 'high', agent_run_id: null, confirmed_by: null, confirmed_at: null });
      (b as unknown as { draft: unknown }).draft = d;
      return `${was ?? 'unstated'} -> bwp-plywood`;
    },
  },
};

const f = FIXES[fix];
if (!f) { console.error(`Usage: apply-standards <${Object.keys(FIXES).join(' | ')}> [--dry]`); process.exit(2); }
const reg = await call<{ rules: RegRule[] }>('GET', '/api/standards?wait=1');
const failing = reg.rules.find((r) => r.id === f.rule)?.failing ?? [];
const rows = await call<Row[]>('GET', '/api/skus?limit=1000');
const done: string[] = [], left: string[] = [];
for (const x of failing) {
  const row = rows.find((r) => r.id === x.sku_id);
  if (!row || row.status !== 'current') { left.push(`${x.code} (not live)`); continue; }
  if (row.latest_state !== 'published') { left.push(`${x.code} (v${row.latest_version_no} ${row.latest_state.replace('_', ' ')} already open)`); continue; }
  if (dry) { done.push(`${x.code} (dry run)`); continue; }
  try {
    const b = await call<Bundle>('POST', `/api/skus/${row.id}/new-version`);
    const what = f.apply(b);
    if (!what) { left.push(`${x.code} (nothing to change)`); continue; }
    const d = (b as unknown as { draft: ReturnType<typeof toDraft> }).draft;
    await call('PUT', `/api/versions/${b.version.id}`, { sku: d.sku, version: d.body });
    await call('POST', `/api/versions/${b.version.id}/submit`, { comment: `${f.why} ${what}.` });
    done.push(`${x.code}: ${what}, v${b.version.version_no} sent for Category check`);
  } catch (e) { left.push(`${x.code}: ${(e as Error).message}`); }
}
console.log(`${f.rule}: ${failing.length} live SKU${failing.length === 1 ? '' : 's'} failing, acting as ${ACTOR}`);
for (const d of done) console.log('  ', d);
if (left.length) { console.log('Left:'); for (const l of left) console.log('  ', l); }

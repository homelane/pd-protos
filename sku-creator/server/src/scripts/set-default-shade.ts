// Moves the default shade of one finish slot across the live catalogue, by new versions sent for Category check (the
// Category team approves them; nothing goes live from here). First use (17 Oct 2026, PD: "the grey texture makes it
// look very dull ... move it to brown ... the standard laminate shade, something that feels like it's actually a
// wooden product"): every live unit whose fronts default to a grey laminate (Chalk Board, Ash Grey) moves to the Core
// Finish Sheet's Straight Pine (LW-SU-S-7254SD). Only the default moves: every shade a unit offered stays offered, and
// the new one is added to its options when it wasn't there. A unit with a version already open (a draft, or one in
// Category check) is left as it is and listed, so nobody's work in progress is touched.
//
// Usage: npm run set:default-shade -w server -- --slot shutter --from laminate-chalk-board,laminate-ash-grey --to cfs-lw-su-s-7254sd \
//          --quote "PD's words" [--dry]          (API must be running; ACTOR defaults to "PD via Claude")
import { toDraft, upsertEv, type Sku, type VersionFull } from '@sku/core';
import { ACTOR, call } from './lib/api.js';

const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined; };
const slotKey = arg('slot') ?? 'shutter', from = new Set((arg('from') ?? '').split(',').filter(Boolean)), to = arg('to'), quote = arg('quote') ?? null;
const dry = process.argv.includes('--dry');
if (!to || !from.size) { console.error('Usage: --slot shutter --from <shade,shade> --to <shade> [--quote "..."] [--dry]'); process.exit(1); }

interface Bundle { sku: Sku; version: VersionFull; validation: { level: string; message: string }[] }

const shades = await call<{ code: string; name: string; finish_code: string; status: string }[] | { shades: { code: string; name: string; finish_code: string; status: string }[] }>('GET', '/api/shades');
const all = Array.isArray(shades) ? shades : shades.shades;
const target = all.find((s) => s.code === to);
if (!target || target.status !== 'current') { console.error(`No current shade ${to}`); process.exit(1); }
const nameOf = (c: string) => all.find((s) => s.code === c)?.name ?? c;

const list = await call<{ id: string; code: string; live_version_no: number | null; latest_state: string; latest_version_no: number }[]>('GET', '/api/skus');
let moved = 0;
const left: string[] = [], skipped: string[] = [];
for (const row of list) {
  if (row.live_version_no == null) continue;
  const live = await call<Bundle>('GET', `/api/skus/${row.id}`);
  if (live.sku.status === 'discontinued') continue;
  const slot = live.version.slots.find((s) => s.slot_key === slotKey);
  if (!slot?.default_shade_code || !from.has(slot.default_shade_code)) continue;
  if (row.latest_state !== 'published') { left.push(`${row.code} (v${row.latest_version_no} ${row.latest_state.replace('_', ' ')})`); continue; }
  if (slot.options.length && !slot.options.some((o) => o.finish_code === target.finish_code)) { skipped.push(`${row.code} (its ${slotKey} takes no ${target.finish_code})`); continue; }
  if (dry) { moved++; console.log(`${row.code.padEnd(28)} ${nameOf(slot.default_shade_code)} -> ${target.name} (dry run)`); continue; }
  try {
    const b = await call<Bundle>('POST', `/api/skus/${row.id}/new-version`);
    const d = toDraft(b.sku, b.version);
    const s = d.body.slots.find((x) => x.slot_key === slotKey)!;
    const was = s.default_shade_code!;
    if (!s.options.some((o) => o.finish_code === target.finish_code && (!o.shade_code || o.shade_code === target.code)))
      s.options = [...s.options, { finish_code: target.finish_code, shade_code: target.code }];
    s.default_shade_code = target.code;
    const now = new Date().toISOString();
    upsertEv(d.body, {
      field_path: `slot.${slotKey}`, value: target.code, reference_id: null, locator: 'chat', quote,
      method: 'manual', confidence: 'high', agent_run_id: null, confirmed_by: ACTOR, confirmed_at: now,
    });
    await call('PUT', `/api/versions/${b.version.id}`, { sku: d.sku, version: d.body });
    await call('POST', `/api/versions/${b.version.id}/submit`, { comment: `Default ${slotKey} shade ${nameOf(was)} -> ${target.name} (the catalogue's units in a standard wood laminate, not grey). Every shade it offered stays offered.` });
    moved++;
    console.log(`${row.code.padEnd(28)} ${nameOf(was)} -> ${target.name}, v${b.version.version_no} sent for Category check`);
  } catch (e) { skipped.push(`${row.code}: ${(e as Error).message}`); }
}
console.log(`\n${moved} SKUs ${dry ? 'would move' : 'moved, waiting for Category check'}; ${left.length} left with a version already open${left.length ? `: ${left.join(', ')}` : ''}${skipped.length ? `\nnot moved (${skipped.length}): ${skipped.slice(0, 5).join('; ')}${skipped.length > 5 ? ' ...' : ''}` : ''}`);

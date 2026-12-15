// Live units made to measure onto the 5 mm steps (PD, 7 Nov 2026: "we allow step jumps of 5 mm for most modules wherever
// possible, unless it's not possible"; core sizes.ts SIZE_STEPS). Each live SKU whose width, height or depth is made over
// a range in a step finer than 100 mm but coarser than 5 (the old standard's 50, 50 and 10 mm from 28 Oct 2026, a foyer
// box's 50 mm depths) gets a new version made in 5 mm steps there, nothing else changed (its price held), sent for
// Category check, and published by CHECKER when one is named. One made in a few sizes by design (a step of 100 mm or
// more: 900 or 1200), in one size, or cut to the site (a filler, a panel) keeps its own; one with a version already open
// is left alone and listed; one whose new version the system check refuses for something else (a family's second code,
// a price under the margin floor) keeps its live version, the new one discarded, and is listed.
//   npm run size:steps -w server -- [--dry]
//   ACTOR is the maker (default "PD via Claude"), CHECKER who publishes (as the other catalogue scripts)

import { CUT_TO_SITE, SIZE_STEPS, toDraft, type Sku, type VersionFull } from '@sku/core';
import { ACTOR, call } from './lib/api.js';

interface Row { id: string; code: string; name: string; kind: string; status: string; latest_state: string }
interface Bundle { sku: Sku; version: VersionFull }
const dry = process.argv.includes('--dry'), CHECKER = process.env.CHECKER;
const KEYS = ['width_mm', 'height_mm', 'depth_mm'] as const;
const word = (k: string) => k.replace('_mm', '');

/** the size parameters a version should step anew: [key, was] */
const toStep = (v: VersionFull, name: string) => CUT_TO_SITE.test(name) ? [] : KEYS.flatMap((k) => {
  const p = v.parameters.find((x) => x.key === k);
  return p && p.min_value != null && p.max_value != null && p.max_value > p.min_value && p.step != null && p.step < 100 && p.step !== SIZE_STEPS[k] && p.step % SIZE_STEPS[k] === 0
    && (p.max_value - p.min_value) % SIZE_STEPS[k] === 0 ? [[k, p.step] as const] : [];
});

const rows = (await call<Row[]>('GET', '/api/skus')).filter((r) => r.kind === 'parametric' && r.status === 'current');
const done: string[] = [], left: string[] = [];
let looked = 0;
for (const r of rows) {
  const live = await call<Bundle>('GET', `/api/skus/${r.id}`);
  looked++;
  const keys = toStep(live.version, r.name);
  if (!keys.length) continue;
  const what = keys.map(([k, was]) => `${word(k)} ${was} → ${SIZE_STEPS[k]} mm`).join(', ');
  if (r.latest_state !== 'published') { left.push(`${r.code} (${what}; a version already open: ${r.latest_state.replace('_', ' ')})`); continue; }
  if (dry) { done.push(`${r.code}: ${what} (dry run)`); continue; }
  let vid: string | null = null;
  try {
    const b = await call<Bundle>('POST', `/api/skus/${r.id}/new-version`); vid = b.version.id;
    const d = toDraft(b.sku, b.version);
    for (const [k] of keys) { const p = d.body.parameters.find((x) => x.key === k); if (p) p.step = SIZE_STEPS[k]; }
    await call('PUT', `/api/versions/${b.version.id}`, { sku: d.sku, version: d.body });
    await call('POST', `/api/versions/${b.version.id}/submit`, { comment: `Made in 5 mm steps (PD, 7 Nov 2026: "allow step jumps of 5 mm for most modules wherever possible"): ${what}. Nothing else changes; its price holds.` });
    if (CHECKER) await call('POST', `/api/versions/${b.version.id}/publish`, { comment: `PD's decision of 7 Nov 2026 (5 mm steps), published by Claude on his instruction.` }, CHECKER);
    done.push(`${r.code}: ${what}, v${b.version.version_no} ${CHECKER ? 'live' : 'sent for Category check'}`);
  } catch (e) {
    // refused at submit (a check that fails for something else): its live version stands, the new one goes
    let gone = '';
    if (vid) try { await call('DELETE', `/api/versions/${vid}`); gone = ' (its new version discarded; the live one stands)'; } catch { gone = ' (its new version is still open)'; }
    left.push(`${r.code}: ${(e as Error).message}${gone}`);
  }
}
console.log(`5 mm steps: ${looked} live made-to-measure units looked at, ${done.length} ${dry ? 'to step anew' : 'stepped anew'}, acting as ${ACTOR}${CHECKER ? `, published as ${CHECKER}` : ''}`);
for (const d of done) console.log('  ', d);
if (left.length) { console.log('Left:'); for (const l of left) console.log('  ', l); }

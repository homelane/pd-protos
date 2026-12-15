// Refreshes presets onto their parts' live versions, the preset builder's "Refresh to vN" for many at once. A part
// approved in a new version (17 Oct 2026: units moved from grey fronts to Straight Pine) leaves every preset that pins
// the old one failing its check ("has a newer live version: refresh it"). For each preset named: a version waiting
// for Category check is taken back first (only its sender can, so ACTOR must be who sent it), each part with a newer
// live version is swapped for it in the same place, the preset is saved (its price is worked out again from the parts)
// and sent for Category check. A live preset needs a draft open (start one in the editor); nothing goes live from here.
//
// --front <shade>: also move the preset's own fronts (what its 3D is coloured by) off a grey laminate (Chalk Board, Ash
// Grey) to that shade, as set:default-shade did for the units.
//
// Usage: ACTOR="PD via Claude" npm run refresh:presets -w server -- [--front <shade>] PRE-HW-STPDR PRE-T1BS1TSO-APL ...   (API must be running)
import { toDraft, type PresetComponent, type Sku, type VersionFull } from '@sku/core';
import { call } from './lib/api.js';

const args = process.argv.slice(2), fi = args.indexOf('--front'), front = fi >= 0 ? args[fi + 1] : null;
const codes = args.filter((a, i) => !(fi >= 0 && (i === fi || i === fi + 1)));
const GREY = new Set(['laminate-chalk-board', 'laminate-ash-grey']);
if (!codes.length) { console.error('Usage: npm run refresh:presets -w server -- <preset code> ...'); process.exit(1); }

interface Bundle { sku: Sku; version: VersionFull; validation: { level: string; message: string }[] }

const list = await call<{ id: string; code: string }[]>('GET', '/api/skus');
for (const code of codes) {
  const row = list.find((x) => x.code === code);
  if (!row) { console.log(`${code.padEnd(24)} no such SKU`); continue; }
  try {
    let b = await call<Bundle>('GET', `/api/skus/${row.id}`);
    if (b.version.state === 'in_review') b = await call<Bundle>('POST', `/api/versions/${b.version.id}/recall`, { comment: 'Taken back to refresh its parts onto their live versions' });
    if (b.version.state !== 'draft') { console.log(`${code.padEnd(24)} v${b.version.version_no} is ${b.version.state}: open a draft first`); continue; }
    const d = toDraft(b.sku, b.version);
    const comps = (d.body.geometry?.preset?.components ?? []) as PresetComponent[];
    const moved: string[] = [];
    for (const [i, c] of comps.entries()) {
      const fresh = await call<PresetComponent>('GET', `/api/presets/part/${encodeURIComponent(c.code)}`);
      if (fresh.version_id === c.version_id) continue;
      // the part's live version, kept where and as the preset has it: its place, height and its own sizes and handle
      // (params; 7 Nov 2026: a refresh that dropped them set a foyer preset's 450 mm boxes back to 600 and its mirror to
      // its default size)
      comps[i] = { ...fresh, place: c.place, ...(c.y != null ? { y: c.y } : {}), ...(c.params ? { params: c.params } : {}) };
      moved.push(`${c.code} v${c.version_no} -> v${fresh.version_no}`);
    }
    d.body.geometry = { ...d.body.geometry, preset: { ...(d.body.geometry?.preset ?? {}), components: comps } };
    const fs = front ? d.body.slots.find((x) => x.slot_key === 'shutter') : null;
    if (fs && fs.default_shade_code && GREY.has(fs.default_shade_code)) {
      if (!fs.options.some((o) => o.finish_code === 'laminate' && (!o.shade_code || o.shade_code === front))) fs.options = [...fs.options, { finish_code: 'laminate', shade_code: front! }];
      fs.default_shade_code = front!; moved.push(`fronts -> ${front}`);
    }
    await call('PUT', `/api/versions/${b.version.id}`, { sku: d.sku, version: d.body });
    await call('POST', `/api/versions/${b.version.id}/submit`, { comment: `Parts refreshed onto their live versions${moved.length ? `: ${moved.join(', ')}` : ''}` });
    console.log(`${code.padEnd(24)} ${moved.length ? moved.join(', ') : 'parts already live, saved'}; v${b.version.version_no} sent for Category check`);
  } catch (e) { console.log(`${code.padEnd(24)} not refreshed: ${(e as Error).message.slice(0, 300)}`); }
}

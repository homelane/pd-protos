// SKU Creator V3: every HomeLane and DesignCafe module mapped to what V3 does with it (PD, 11 Dec 2026: "take HomeLane and
// DesignCafe's existing modules and map our created modules against each one for the ones that we chose. All the ones
// that we deprecated, which had less than 10 houses, we call them out, saying we deprecated them in our design").
//
// Joins the module map (.data/module-map.json, scripts/module-map.py: every module of the Nucleus dump of 6 Nov 2026 with
// its homes and pieces last year and the construct it is built from) with each loop's own call on its modules (each
// loop's coverage(): covered, covered with a difference, or not covered and why). Counts only: no cost or price.
//
// Each module gets one verdict:
//   built            a V3 loop builds it (the loop, the V3 entry, any difference from today's module)
//   built-differently a V3 loop builds it with a difference it states
//   not-yet          chosen (10 or more homes) but no loop builds it yet: the loop that looked at it and why, or no loop yet
//   part, site, panel, special, outside   chosen, but not a box V3 builds (a run part, a site-built frame, panelling...)
//   deprecated       fewer than 10 homes last year: deprecated in V3's design, not built
//   ended            already ended or disabled in Nucleus, or a showroom display unit
//
//   node --no-warnings scripts/catalogue-map.mjs      writes .data/catalogue-map.json and .csv and docs/catalogue-map.md
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOOPS, readLive } from '../src/loop.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAP = JSON.parse(fs.readFileSync(path.join(ROOT, '.data/module-map.json'), 'utf8'));
const live = new Set(readLive().loops.map((l) => l.id));
// layers over another loop's box (they cover a module the box loop covers, for one more thing: its internals, its front)
const LAYERS = { WI: 'internals', WF: 'front types', FX: 'front types' };

// every loop's call on each module it looked at
const byModule = new Map();
for (const [id, L] of Object.entries(LOOPS)) {
  let cov = [];
  try { cov = L.coverage(); } catch (e) { console.error(`${id}: coverage failed: ${e.message}`); }
  for (const c of cov) {
    const xs = byModule.get(c.id) ?? []; xs.push({ loop: id, title: L.title, layer: LAYERS[id] ?? null, status: c.status, why: c.why ?? null, diffs: c.diffs ?? [], layout: c.layout ?? null, opening: c.opening ?? null });
    byModule.set(c.id, xs);
  }
}

const CALL_WORDS = { part: 'a part of the run', site: 'fronts on a site-built frame', panel: 'panelling', special: 'a special shape', outside: 'outside V3: furniture, bought or display', unread: 'a cabinet whose box could not be read' };
const rows = MAP.rows.map((m) => {
  const looks = byModule.get(m.id) ?? [];
  const boxes = looks.filter((x) => !x.layer), layers = looks.filter((x) => x.layer && x.status !== 'not covered');
  const by = boxes.find((x) => x.status === 'covered') ?? boxes.find((x) => x.status === 'covered with a difference');
  let verdict, loop = null, why;
  if (m.call === 'not-doing') { verdict = 'ended'; why = m.why; }
  else if (m.call === 'out-of-scope') { verdict = 'deprecated'; why = `deprecated in V3's design: ${m.homes_last_year} home${m.homes_last_year === 1 ? '' : 's'} last year, under 10`; }
  else if (by) { verdict = by.status === 'covered' ? 'built' : 'built-differently'; loop = by.loop; why = by.diffs.length ? by.diffs.join('; ') : `built by ${by.loop}, ${by.title}`; }
  else if (boxes.length) { verdict = 'not-yet'; loop = boxes[0].loop; why = `${boxes[0].loop} looked at it: ${boxes[0].why ?? 'not covered'}`; }
  else if (m.call === 'built' || m.call === 'unread') { verdict = 'not-yet'; why = `chosen, no loop builds its box yet (${m.construct ?? 'box to confirm'})`; }
  else { verdict = m.call; why = CALL_WORDS[m.call] ?? m.why; }
  return {
    id: m.id, code: m.code, name: m.name, brand: m.brand, status: m.status, room: m.room, type: m.type, homes: m.homes_last_year ?? 0, pieces: m.pieces_last_year ?? 0,
    construct: m.construct ?? null, verdict, loop, loopLive: loop ? live.has(loop) : false, layers: [...layers.map((x) => x.loop), ...(loop && LOOPS.FX?.BASES?.[loop] && verdict.startsWith('built') ? ['FX'] : [])], entry: by ? [by.layout, by.opening].filter(Boolean).join(' ') : null, why,
  };
});

// ---- summaries
const VERDICTS = ['built', 'built-differently', 'not-yet', 'part', 'site', 'panel', 'special', 'outside', 'deprecated', 'ended'];
const VWORDS = { built: 'Built in V3', 'built-differently': 'Built in V3, with a stated difference', 'not-yet': 'Chosen, not built yet', part: 'A part of the run', site: 'Fronts on a site-built frame', panel: 'Panelling', special: 'A special shape', outside: 'Outside V3 (furniture, bought, display)', deprecated: 'Deprecated in V3: fewer than 10 homes', ended: 'Already ended or disabled in Nucleus' };
const sum = (xs) => ({ modules: xs.length, homes: xs.reduce((a, r) => a + r.homes, 0), pieces: xs.reduce((a, r) => a + r.pieces, 0) });
const table = Object.fromEntries(VERDICTS.map((v) => [v, { HL: sum(rows.filter((r) => r.verdict === v && r.brand === 'HL')), DC: sum(rows.filter((r) => r.verdict === v && r.brand === 'DC')) }]));
const byLoop = Object.fromEntries(Object.keys(LOOPS).map((id) => [id, { title: LOOPS[id].title, live: live.has(id), HL: rows.filter((r) => r.loop === id && r.verdict.startsWith('built') && r.brand === 'HL').length, DC: rows.filter((r) => r.loop === id && r.verdict.startsWith('built') && r.brand === 'DC').length, notYet: rows.filter((r) => r.loop === id && r.verdict === 'not-yet').length, layerOn: rows.filter((r) => r.layers.includes(id)).length }]));

fs.writeFileSync(path.join(ROOT, '.data/catalogue-map.json'), JSON.stringify({ made: new Date().toISOString(), source: MAP.source, table, byLoop, rows }, null, 0));
const esc = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
fs.writeFileSync(path.join(ROOT, '.data/catalogue-map.csv'), ['id,code,name,brand,nucleus_status,room,type,homes_last_year,pieces_last_year,verdict,v3_loop,v3_loop_live,v3_entry,layers,why', ...rows.map((r) => [r.id, esc(r.code), esc(r.name), r.brand, r.status, esc(r.room), esc(r.type), r.homes, r.pieces, r.verdict, r.loop ?? '', r.loopLive, esc(r.entry), r.layers.join(' '), esc(r.why)].join(','))].join('\n'));

// ---- the doc
const n = (x) => x.toLocaleString('en-IN'), pct = (a, b) => (b ? `${Math.round((a / b) * 1000) / 10}%` : '');
const tot = { HL: sum(rows.filter((r) => r.brand === 'HL')), DC: sum(rows.filter((r) => r.brand === 'DC')) };
const chosen = (b) => sum(rows.filter((r) => r.brand === b && !['deprecated', 'ended'].includes(r.verdict)));
const builtB = (b) => sum(rows.filter((r) => r.brand === b && r.verdict.startsWith('built')));
const notYet = rows.filter((r) => r.verdict === 'not-yet').sort((a, b) => b.homes - a.homes);
const reasons = {}; for (const r of notYet) { const k = r.loop ? `${r.loop}: ${r.why.replace(/^\S+ looked at it: /, '')}` : r.why; (reasons[k] ??= []).push(r); }
const dep = rows.filter((r) => r.verdict === 'deprecated');
const depBy = {}; for (const r of dep) { const k = `${r.brand}|${r.room ?? 'Other'}`; (depBy[k] ??= []).push(r); }
const md = [
  '# Every HomeLane and DesignCafe module, mapped to V3',
  '',
  `*SKU Creator V3, PD's prototype. Made by \`scripts/catalogue-map.mjs\` on ${new Date().toISOString().slice(0, 10)} from the module map (every module in the Nucleus dump of 6 Nov 2026; homes and pieces on R2P quotes, the 12 months to 28 Nov 2026) and each V3 loop's own call on its modules. One row a module, with its verdict and why, in \`.data/catalogue-map.csv\`. Counts only.*`,
  '',
  `**V3 builds ${n(builtB('HL').modules)} of HomeLane's modules (${pct(builtB('HL').pieces, tot.HL.pieces)} of its pieces last year) and ${n(builtB('DC').modules)} of DesignCafe's (${pct(builtB('DC').pieces, tot.DC.pieces)}). ${n(dep.filter((r) => r.brand === 'HL').length)} HomeLane and ${n(dep.filter((r) => r.brand === 'DC').length)} DesignCafe modules are deprecated in V3's design: each had fewer than 10 homes last year, ${n(dep.reduce((a, r) => a + r.pieces, 0))} pieces between them.**`,
  '',
  'A loop that is not live yet is built and tested but waits for PD\'s review; the verdict says what V3 does with the module once its loop is live.',
  '',
  '## Where every module goes',
  '',
  '| | HomeLane modules | homes | pieces | DesignCafe modules | homes | pieces |',
  '|---|---:|---:|---:|---:|---:|---:|',
  ...VERDICTS.map((v) => `| ${VWORDS[v]} | ${n(table[v].HL.modules)} | ${n(table[v].HL.homes)} | ${n(table[v].HL.pieces)} | ${n(table[v].DC.modules)} | ${n(table[v].DC.homes)} | ${n(table[v].DC.pieces)} |`),
  `| **All** | **${n(tot.HL.modules)}** | | **${n(tot.HL.pieces)}** | **${n(tot.DC.modules)}** | | **${n(tot.DC.pieces)}** |`,
  '',
  'Homes are counted once per module, so a home that chose several modules counts in each.',
  '',
  '## The modules each V3 loop builds',
  '',
  '| Loop | | Live | HomeLane | DesignCafe | Chosen, not built (looked at) | Layer on |',
  '|---|---|---|---:|---:|---:|---:|',
  ...Object.entries(byLoop).map(([id, x]) => `| ${id} | ${x.title} | ${x.live ? 'live' : 'built, in review'} | ${x.HL} | ${x.DC} | ${x.notYet} | ${x.layerOn || ''} |`),
  '',
  'WI (internals), WF (front types on the lofts and wardrobes) and FX (front types on the kitchen and storage units) are layers: they add to modules a box loop builds, so their modules are counted under the box loop and in the last column.',
  '',
  '## Chosen, not built yet',
  '',
  `${n(notYet.length)} modules that 10 or more homes chose are not built by any loop yet (${n(notYet.reduce((a, r) => a + r.pieces, 0))} pieces). By reason, the most-chosen first:`,
  '',
  ...Object.entries(reasons).sort((a, b) => b[1].reduce((s, r) => s + r.homes, 0) - a[1].reduce((s, r) => s + r.homes, 0)).map(([k, xs]) => `- **${k}** (${xs.length} module${xs.length === 1 ? '' : 's'}, ${n(xs.reduce((s, r) => s + r.homes, 0))} homes): ${xs.slice(0, 6).map((r) => `${r.code} (${r.brand}, ${r.homes})`).join(', ')}${xs.length > 6 ? ', ...' : ''}`),
  '',
  '## Deprecated in V3: fewer than 10 homes last year',
  '',
  "PD, 10 Dec 2026: the modules fewer than 10 homes chose last year are kept out of V3's design. Each is called out here by brand and room; every one is in the CSV with its homes. None is switched off in Nucleus by this: deprecating a module there is the Category team's call, and nothing a project between booking and installation uses goes.",
  '',
  '| Brand | Room | Modules | Homes | Pieces | Most chosen of them |',
  '|---|---|---:|---:|---:|---|',
  ...Object.entries(depBy).sort((a, b) => b[1].length - a[1].length).map(([k, xs]) => { const [b, room] = k.split('|'); const top = [...xs].sort((a, c) => c.homes - a.homes).slice(0, 4); return `| ${b === 'HL' ? 'HomeLane' : 'DesignCafe'} | ${room} | ${n(xs.length)} | ${n(xs.reduce((s, r) => s + r.homes, 0))} | ${n(xs.reduce((s, r) => s + r.pieces, 0))} | ${top.map((r) => `${r.code} (${r.homes})`).join(', ')} |`; }),
  '',
];
fs.writeFileSync(path.join(ROOT, 'docs/catalogue-map.md'), md.join('\n'));

// ---------- every HomeLane and DesignCafe module with the V3 module closest to it (PD, 11 Dec 2026: "maintain a list of
// all the HomeLane and DesignCafe modules with a link to our module, which serves as the closest ... In the case that we
// are not building it, just mention against it: deprecated with the reason that it covers 9 or fewer homes"), kept apart
// in data/module-links.json and shown on its own tab (/modules.html). Counts only: no cost, price or margin.
{
  const labelOf = {}, layoutsOf = (L) => { try { return (typeof L.layouts === 'function' ? L.layouts() : L.layouts) ?? []; } catch { return []; } };
  for (const [id, L] of Object.entries(LOOPS)) for (const l of layoutsOf(L)) labelOf[`${id}|${l.box ?? ''}|${l.key}`] ??= l.label, labelOf[`${id}||${l.key}`] ??= l.label;
  // loop K5's layouts repeat across its families: the family from the module's name
  const k5fam = (n) => (/cylinder/i.test(n) ? 'cylinder' : /F&S|frame/i.test(n) ? (/skirting/i.test(n) ? 'frameSkirt' : 'frame') : /sink/i.test(n) ? (/NBB|no bottom/i.test(n) ? 'sinkNbb' : 'sink') : 'nbb');
  const OPENINGS = ['Handle', 'G-profile', 'Gola', 'Push', 'None', 'Inset', 'Overlay'];
  const say = { part: 'a part of the run in V3 (filler, panel, skirting or the counter), placed by the run solver', site: 'fronts on a frame built on site: not a V3 module', panel: 'panelling: not a V3 module', special: 'a special shape: made to order, not a V3 module', outside: 'outside V3 (loose furniture, bought in or display)' };
  const links = rows.map((r) => {
    const base = { id: r.id, brand: r.brand, code: r.code, name: r.name, room: r.room ?? null, type: r.type ?? null, homes: r.homes, pieces: r.pieces, nucleus: r.status ?? null };
    if (r.verdict === 'deprecated') return { ...base, v3: 'deprecated', why: `deprecated: it covers ${r.homes} home${r.homes === 1 ? '' : 's'} last year, 9 or fewer` };
    if (r.verdict === 'ended') return { ...base, v3: 'ended', why: `already ended in Nucleus (${(r.why ?? '').replace(/^Not doing: /, '')}); not built in V3` };
    if (r.verdict.startsWith('built') && r.loop) {
      const ws = String(r.entry ?? '').split(' '), op = OPENINGS.includes(ws.at(-1)) ? ws.pop() : null, key = ws.join(' ');
      const fam = r.loop === 'K5' ? k5fam(r.name) : null, lkey = fam ? `${fam}~${key}` : key;
      const label = (fam ? labelOf[`K5|${fam}|${key}`] : labelOf[`${r.loop}||${key}`]) ?? key;
      const href = r.loop === 'K13' ? '/run.html' : `/#${r.loop}/${encodeURIComponent(lkey)}${op ? `/${op}` : ''}`;
      return { ...base, v3: r.verdict === 'built' ? 'built' : 'built with a difference', module: { loop: r.loop, live: r.loopLive, title: LOOPS[r.loop].title, layout: key || null, label, opening: op, layers: r.layers, href }, why: r.verdict === 'built' ? (r.why ?? null) : r.why };
    }
    if (r.verdict === 'part') return { ...base, v3: 'part of the run', module: { loop: 'K13', title: LOOPS.K13.title, href: '/run.html' }, why: say.part };
    if (say[r.verdict]) return { ...base, v3: 'not a V3 module', why: say[r.verdict] };
    return { ...base, v3: 'not built yet', why: `chosen by ${r.homes} homes, not built yet: ${r.why}` };
  });
  const n = (v) => links.filter((x) => x.v3 === v).length;
  fs.writeFileSync(path.join(ROOT, 'data/module-links.json'), JSON.stringify({ made: new Date().toISOString(), source: 'scripts/catalogue-map.mjs (the module map and every loop\'s coverage)', counts: Object.fromEntries(['built', 'built with a difference', 'not built yet', 'part of the run', 'not a V3 module', 'deprecated', 'ended'].map((v) => [v, n(v)])), modules: links }));
  console.log(`data/module-links.json: ${links.length} modules; built ${n('built') + n('built with a difference')}, deprecated ${n('deprecated')}, not built yet ${n('not built yet')}`);
}
console.log(`built HL ${builtB('HL').modules} (${pct(builtB('HL').pieces, tot.HL.pieces)} of pieces), DC ${builtB('DC').modules} (${pct(builtB('DC').pieces, tot.DC.pieces)}); not yet ${notYet.length}; deprecated HL ${dep.filter((r) => r.brand === 'HL').length}, DC ${dep.filter((r) => r.brand === 'DC').length}`);
for (const v of VERDICTS) console.log(`  ${v.padEnd(18)} HL ${String(table[v].HL.modules).padStart(5)}  DC ${String(table[v].DC.modules).padStart(5)}`);

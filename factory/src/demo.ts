// The test batch end to end, on throwaway copies (PD, 12 Nov 2026): a Homebook sandbox of its own on a spare port (the
// shared one on 5280 is never touched), the ten synthetic modular projects put in it as SpaceCraft and Homebook would
// (design, BOM version 1, ready to produce, move-in dates), the stock and priorities entered through the app's own forms,
// the day planned, the batch made with its combined machine programs, and each project's new BOM and cut list sent back
// to Homebook and read back from it.
//   npm run demo             run it, report, take the copies away
//   npm run demo -- --keep   leave the sandbox and the planner running (on 5270) to look at; Ctrl-C ends both
import fs from 'node:fs';
import path from 'node:path';
import { catalogue, pullCatalogue } from './catalogue.ts';
import { PORT, ROOT } from './paths.ts';
import { TEST_PROJECTS, eventsFor, testStock } from './seed.ts';

const keep = process.argv.includes('--keep');
// its own store, wiped each run (FACTORY_DATA puts it elsewhere, so two runs never share one)
const DATA = process.env.FACTORY_DATA ?? path.join(ROOT, '.data/demo');
fs.rmSync(DATA, { recursive: true, force: true });
process.env.FACTORY_DATA = DATA;

const { makeWorld } = await import('../../tools/release/world.mjs') as { makeWorld: (o?: object) => Promise<{ startSandbox: () => Promise<string>; stop: () => Promise<void> }> };
const log = (s = '') => console.log(s);

// V2's live modular catalogue: the copy kept here, else pulled from V2 now
if (catalogue().id === 'fixture') {
  try { const c = await pullCatalogue(); log(`Catalogue pulled from SKU Creator V2: ${Object.keys(c.modules).length} modules (${c.id}).`); }
  catch (e) { log(`SKU Creator V2 isn't answering (${(e as Error).message}): the test projects need its modules. Start V2 (npm run serve:pg) or run npm run catalogue once.`); process.exit(1); }
}
const cat = catalogue();
log(`Catalogue: ${cat.source}, ${Object.keys(cat.modules).length} modules.`);

const world = await makeWorld();
let stopping = false;
const stopAll = async (server?: { close: () => void }) => { if (stopping) return; stopping = true; server?.close(); await world.stop(); };
try {
  const ledger = await world.startSandbox();
  process.env.FACTORY_LEDGER = ledger;
  log(`Throwaway Homebook sandbox: ${ledger}`);
  const hb = await import('./homebook.ts');
  const today = await hb.today(ledger);
  log(`Homebook's day: ${today}`);

  // 1. the ten projects, into Homebook
  const ids: Record<string, string> = {};
  for (const [i, t] of TEST_PROJECTS.entries()) {
    const r = await fetch(`${ledger}/api/homes`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ source: 'website', phone: `90000031${String(i).padStart(2, '0')}`, brief: { config: null, signals: {} } }) }).then((x) => x.json()) as { ok: boolean; id: string; reason?: string };
    if (!r.ok) throw new Error(`Homebook made no home: ${r.reason}`);
    ids[t.key] = r.id;
    const w = await hb.post(eventsFor(r.id, t, today, (code) => cat.modules[code]?.sku_id ?? null), ledger);
    if (w.errors.length) throw new Error(w.errors.join('\n'));
  }
  log(`Ten test projects in Homebook: ${TEST_PROJECTS.map((t) => `${t.key} ${ids[t.key]}`).join(', ')}.`);

  // 2. the planner, and the forms filled as a person would
  const { serve } = await import('./server.ts');
  const server = await serve(keep ? PORT : 0).catch((e) => { throw new Error(`${(e as Error).message}: is the planner already running? FACTORY_PORT picks another port`); });
  const app = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  process.on('SIGINT', () => { void stopAll(server).then(() => process.exit(0)); });
  const form = async (p: string, b: object) => { const r = await fetch(app + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); const j = await r.json() as Record<string, unknown>; if (!r.ok) throw new Error(`${p}: ${j.error}`); return j; };
  const { partsOf } = await import('./parts.ts');
  const projects = await hb.projects(ledger);
  const boards = projects.filter((p) => Object.values(ids).includes(p.id)).flatMap((p) => partsOf(p).parts.map((x) => x.board));
  for (const row of testStock(boards, today)) {
    await form('/api/stock', { board: row.board, kind: row.kind, on_hand: row.on_hand, msl: row.msl, max: row.max, lead_days: row.lead_days, sap: row.sap });
    for (const a of row.arrivals) await form('/api/stock/arrival', { board: row.board, ...a });
  }
  for (const t of TEST_PROJECTS.filter((x) => x.override)) await form(`/api/projects/${ids[t.key]}/priority`, { priority: t.override, note: t.overrideNote, by: 'Test planner' });
  // a backup factory in another region, entered through the forms: synthetic, to try the buffer rules
  await form('/api/factories', { name: 'Test factory Pune', city: 'Pune', region: 'West', serves: 'Pune', reach: 'Bengaluru: 2', shifts: 1, hours_per_shift: 8, days_per_week: 6, note: 'Synthetic: a backup in another region for the test batch. No such HomeLane factory.' });
  for (const [type, name, make, per_hour] of [['beam-saw', 'KDT beam saw', 'kdt', 6], ['edge-bander', 'KDT edge bander', 'kdt', 40], ['drilling-centre', 'KDT drilling centre', 'kdt', 30], ['assembly', 'Assembly, 2 benches', 'other', 4], ['packing', 'Packing', 'other', 6]] as const)
    await form('/api/factories/test-factory-pune/machines', { type, name, make, per_hour, efficiency_pct: 80 });
  log('Backup factory entered: Test factory Pune (West, synthetic), reaches Bengaluru with 2 extra days on the road.');
  // MA Interiors' saw down for three days from the day after tomorrow: its own projects can't wait that long
  const { addDays } = await import('./planner.ts');
  await form('/api/factories/ma-interiors/machines/ma-saw-1/down', { from: addDays(today, 2), to: addDays(today, 4), note: 'spindle repair (synthetic)' });
  log(`MA Interiors' HOLZMA beam saw marked down ${addDays(today, 2)} to ${addDays(today, 4)}.`);
  log(`Stock entered: ${new Set(boards).size} boards. Priorities set: ${TEST_PROJECTS.filter((x) => x.override).map((t) => `${t.key} ${t.override}`).join(', ')}.`);

  // 3. the day planned
  const pl = await (await fetch(`${app}/api/plan`)).json() as { date: string; decisions: { project: string; status: string; score: number; why: string[]; factory?: string; nesting?: string; panels: number; holes: number; due: { programme: number; day: number; handover: string; binding: string; state: string; slack: number } | null }[]; loads: { name: string; sheets: number; usable: number; projects: string[] }[]; stages: { factory: string; stage: string; used: number; usable: number; unit: string }[]; purchases: { board: string; sheets: number; for: string[]; arrives: string; kind: string }[] };
  const key = Object.fromEntries(Object.entries(ids).map(([k, v]) => [v, k]));
  log(`\nPlan for ${pl.date}:`);
  for (const d of [...pl.decisions].filter((x) => key[x.project]).sort((a, b) => b.score - a.score)) {
    log(`  ${key[d.project].padEnd(3)} ${d.project}  ${d.status.padEnd(15)} score ${String(d.score).padStart(4)}  ${d.due ? `day ${d.due.day} of ${d.due.programme}, handover ${d.due.handover} (${d.due.binding}), ${d.due.state}` : 'programme not started'}  ${d.panels} panels${d.factory ? `  -> ${d.factory} ${d.nesting}` : ''}`);
    for (const w of d.why) log(`        ${w}`);
  }
  for (const l of pl.loads) log(`  ${l.name}: ${l.sheets} of ${l.usable} sheets, ${l.projects.map((x) => key[x] ?? x).join(' ')}`);
  for (const x of pl.stages) log(`    ${x.factory} ${x.stage}: ${x.used} of ${x.usable} ${x.unit}`);
  type FSlot = { project: string; status: string; date: string | null; factory: string | null; moved: { rule: string; extra_days: number } | null; dispatch: string | null; handover: string | null; due: string | null; slip: number; cost: number; home_slot: { date: string } | null };
  const fc = (pl as unknown as { forecast: { from: string; horizon: number; slots: FSlot[] } }).forecast;
  log(`\nForecast, ${fc.horizon} days from ${fc.from} (buffer rules):`);
  for (const x of fc.slots.filter((y) => key[y.project]).sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'))) {
    log(`  ${key[x.project].padEnd(3)} ${x.status === 'slotted' ? `cut ${x.date} at ${x.factory}${x.moved ? ' (moved)' : ''}${x.home_slot && x.moved ? `, own factory's first room ${x.home_slot.date}` : ''}; dispatch ${x.dispatch}, handover ${x.handover} against ${x.due}${x.slip ? `: ${x.slip} day${x.slip === 1 ? "" : "s"} late, ₹${x.cost.toLocaleString('en-IN')}` : ': on time'}` : x.status}`);
    if (x.moved) log(`        ${x.moved.rule}`);
  }
  for (const p of pl.purchases) log(`  To order: ${p.sheets} sheets of ${p.board} (${p.kind}), here by ${p.arrives}${p.for.length ? ` for ${p.for.map((x) => key[x] ?? x).join(' ')}` : ''}`);

  // 4. the batch, and its BOMs to Homebook
  const made = await form('/api/optimise', { push: true }) as { batch: { id: string; sheets: number; sheets_alone: number; files: string[]; pushed: { ok: number; skipped: number; errors: string[] }; machines: { factory_name: string; name: string; format: string; sheets: number; yield_pct: number; parts: number; holes_on_nest: number; drill_programs: number; projects: string[] }[]; projects: { id: string; sheets_alone: number; sheets_share: number; bom_version: string }[] } };
  const b = made.batch;
  log(`\nBatch ${b.id}: ${b.sheets} sheets cut together against ${b.sheets_alone} cut project by project; ${b.files.length} files.`);
  for (const m of b.machines) log(`  ${m.factory_name}, ${m.name} (${m.format}): ${m.sheets} sheets at ${m.yield_pct}% yield, ${m.parts} parts, ${m.holes_on_nest} holes on the nest, ${m.drill_programs} drilling programs; ${m.projects.map((x) => key[x]).join(' ')}`);
  log(`  Sent to Homebook: ${b.pushed.ok} events, ${b.pushed.skipped} already there${b.pushed.errors.length ? `, errors: ${b.pushed.errors.join('; ')}` : ''}.`);

  // 5. read back from Homebook: each project's new BOM version, its factory and the files filed
  log('\nIn Homebook now:');
  const back: Record<string, unknown>[] = [];
  for (const p of b.projects) {
    const s = await (await fetch(`${ledger}/api/orders/${p.id}?full=1`)).json() as { factory?: { primary: string }; artefacts: { boms: { version: string; source: string; records: number }[]; factoryFiles: { type: string }[] } };
    // Homebook files its own BOM and cut list for a new version a moment after it lands
    let events: { type: string; data: { name?: string; kind?: string; path?: string } }[] = [];
    for (let i = 0; i < 20; i++) {
      const ev = await (await fetch(`${ledger}/api/orders/${p.id}/events`)).json() as { events?: typeof events } | typeof events;
      events = Array.isArray(ev) ? ev : ev.events ?? [];
      if (events.some((e) => e.type === 'file.stored' && /BOM 2/.test(JSON.stringify(e.data)))) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    const last = s.artefacts.boms[s.artefacts.boms.length - 1];
    const stored = events.filter((e) => e.type === 'file.stored' && /[ ,]2[ ,]|v2|BOM 2|Cutting plan 2|Cut list 2/.test(JSON.stringify(e.data))).map((e) => e.data.name ?? e.data.path ?? JSON.stringify(e.data).slice(0, 80));
    back.push({ project: p.id, key: key[p.id], bom: last, factory: s.factory?.primary, factoryFiles: s.artefacts.factoryFiles.map((f) => f.type), stored });
    log(`  ${key[p.id].padEnd(3)} ${p.id}: BOM ${last.version} from ${last.source} (${last.records} parts; ${p.sheets_share} sheets' share against ${p.sheets_alone} alone), factory ${s.factory?.primary}, files ${s.artefacts.factoryFiles.map((f) => f.type).join(', ')}${stored.length ? `; Homebook filed ${stored.join(', ')}` : ''}`);
  }
  fs.writeFileSync(path.join(DATA, 'demo-report.json'), JSON.stringify({ ledger, today, ids, plan: pl, batch: b, homebook: back }, null, 1));
  log(`\nReport: ${path.join(DATA, 'demo-report.json')}. Batch files: ${path.join(DATA, 'batches', b.id)}`);

  if (keep) { log(`\nPlanner: ${app}/  Homebook sandbox: ${ledger}/  (Ctrl-C ends both)`); await new Promise(() => {}); }
  await stopAll(server);
} catch (e) {
  await stopAll();
  console.error(e);
  process.exit(1);
}

// The planner from a terminal.
//   npm run catalogue                       copy V2's live modules (its no-cost snapshot) to .data/catalogue.json; V2 must run
//   npm run optimise [-- --projects id,id] [--date YYYY-MM-DD] [--send]
//                                           the day's batch: the system picks the projects, or only those named; writes
//                                           the files under .data/batches/, and sends the new BOMs to Homebook with --send
//   npm run plan [-- --date YYYY-MM-DD] [--json]
//                                           the day's plan and the forecast, read from Homebook (FACTORY_LEDGER, the sandbox
//                                           on 5280 by default) and this store; it writes nothing: a batch is made and sent
//                                           by a person on the Today and Batches screens
import { catalogue, pullCatalogue } from './catalogue.ts';
import * as hb from './homebook.ts';
import { DATA, LEDGER, V2_URL } from './paths.ts';
import { optimise } from './optimise.ts';
import { forecast } from './schedule.ts';
import { batchDir, load } from './store.ts';

const [cmd, ...args] = process.argv.slice(2);
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i < 0 ? undefined : args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : 'true'; };
const out = (s = '') => process.stdout.write(`${s}\n`);

async function catalogueCmd() {
  const c = await pullCatalogue().catch((e: Error) => { throw new Error(`${e.message}. Is SKU Creator V2 running at ${V2_URL}? (FACTORY_V2 points elsewhere)`); });
  out(`Copied ${Object.keys(c.modules).length} modules from ${c.source}.`);
}

async function planCmd() {
  const down = (e: Error) => { throw new Error(`${e.message}. Is Homebook running at ${LEDGER()}? (FACTORY_LEDGER points elsewhere)`); };
  const date = flag('date') ?? await hb.today().catch(down);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`--date ${date}: give it as YYYY-MM-DD`);
  const st = load(), ps = await hb.projects().catch(down), f = forecast(ps, st, date), p = f.today;
  if (flag('json')) { const { parts: _p, ...lean } = p; out(JSON.stringify({ ...lean, forecast: { from: f.from, horizon: f.horizon, slots: f.slots } }, null, 1)); return; }
  const name = (id?: string | null) => st.factories.find((x) => x.id === id)?.name ?? id ?? '';
  const cat = catalogue();
  out(`Plan for ${date} · Homebook ${LEDGER()} · ${ps.length} active projects · catalogue ${cat.id === 'fixture' ? "V2's offline fixture (npm run catalogue for the live modules)" : `${Object.keys(cat.modules).length} modules`} · store ${DATA()}`);
  out();
  const order = ['chosen', 'deferred', 'on hold', 'already planned', 'in production', 'not ready', 'no modular work'];
  for (const d of [...p.decisions].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.score - a.score)) {
    const u = d.due;
    out(`${d.project}  ${d.status.padEnd(15)} score ${String(d.score).padStart(4)}  ${u ? `day ${u.day} of ${u.programme}, handover due ${u.handover}, ${u.state}` : 'programme not started'}${d.factory ? `  -> ${name(d.factory)}` : ''}`);
    if (d.status === 'chosen' || d.status === 'deferred' || d.status === 'on hold') for (const w of d.why.slice(1)) out(`    ${w}`);
  }
  out();
  for (const l of p.loads) out(`${l.name}: ${l.sheets} of ${l.usable} sheets${l.working ? '' : ' (not working today)'}${l.projects.length ? `, ${l.projects.join(' ')}` : ''}`);
  for (const pr of p.purchases) out(`To order: ${pr.sheets} sheets of ${pr.board.replace(/\|/g, ', ')} (${pr.kind}), here by ${pr.arrives}${pr.for.length ? ` for ${pr.for.join(' ')}` : ''}`);
  out();
  out(`Forecast, ${f.horizon} days from ${f.from}:`);
  for (const x of f.slots.filter((y) => !['not ready', 'no modular work', 'in production'].includes(y.status)).sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'))) {
    out(`  ${x.project}  ${x.status === 'slotted' ? `cut ${x.date} at ${name(x.factory)}${x.moved ? ' (moved)' : ''}, dispatch ${x.dispatch}, handover ${x.handover} against ${x.due}${x.slip ? `: ${x.slip} day${x.slip === 1 ? '' : 's'} late, ₹${x.cost.toLocaleString('en-IN')}` : ': on time'}` : x.status}`);
  }
  out();
  out('Nothing was written. Make and send the batch on the Today screen (npm start).');
}

async function optimiseCmd() {
  const down = (e: Error) => { throw new Error(`${e.message}. Is Homebook running at ${LEDGER()}? (FACTORY_LEDGER points elsewhere)`); };
  const date = flag('date') ?? await hb.today().catch(down), only = flag('projects')?.split(',').map((x) => x.trim()).filter(Boolean);
  const st = load(), r = await optimise(st, await hb.projects().catch(down), { date, only, push: args.includes('--send'), ledger: LEDGER() });
  for (const x of r.left) out(`Not today: ${x.project} (${x.status}): ${x.why}`);
  if (!r.batch) { out(only?.length ? 'None of those projects can go to production today.' : 'Nothing can go to production today.'); process.exitCode = 1; return; }
  const b = r.batch;
  out(`Batch ${b.id} for ${date}: ${b.projects.map((x) => x.id).join(' ')}`);
  for (const m of b.machines) out(`  ${m.factory_name}, ${m.name}: ${m.sheets} sheets at ${m.yield_pct}% yield, ${m.parts} parts`);
  out(`  ${b.sheets} sheets cut together against ${b.sheets_alone} project by project; ${b.files.length} files in ${batchDir(b.id)}`);
  out(b.pushed ? `  Sent to Homebook: ${b.pushed.ok} events${b.pushed.errors.length ? `, ${b.pushed.errors.length} errors` : ''}` : '  Not sent to Homebook (add --send).');
}

const cmds: Record<string, () => Promise<void>> = { catalogue: catalogueCmd, plan: planCmd, optimise: optimiseCmd };
if (!cmd || !cmds[cmd]) { console.error('Use: npm run catalogue | npm run optimise [-- --projects id,id] [--date YYYY-MM-DD] [--send] | npm run plan [-- --date YYYY-MM-DD] [--json]'); process.exit(2); }
cmds[cmd]().catch((e: Error) => { console.error(e.message); process.exit(1); });

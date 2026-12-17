// V2's shades against HomeLane's own catalogue (PD, 7 Nov 2026: decisions 19 and 20 in docs/nucleus-ingest.md). Reads
// the stage and V2's shades and items (V2_API); writes shades.csv and shades.md beside the stage; writes to a store only
// when asked, and to V2's own only with --real:
//   npm run nucleus:shades                    what it would do: each live shade kept or retired, by rule, with the
//                                             replacement for one an item uses; the new families' default shades
//   npm run nucleus:shades -- --propose       on a copy (V2_API, default :4199): the new families' defaults as one change
//                                             set; then each retired shade an item uses as a retire set of its own (with
//                                             its replacement), and the rest closed as one masters set
//   npm run nucleus:shades -- --trial         and each set checked, approved and published as a test approver (copy only)
//   --real --as "<name>"                      on V2's own store, each set approved and published under that name: only
//                                             when PD has said to run it (7 Nov 2026)
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { VersionFull } from '@v2/geometry';
import { dumpShades, familyDefault, moduleShades, openStage, SHADE_RULES, shadeBreadth, shadeFates, shadelessFinishes, type ShadeIn } from '@v2/nucleus';
import { ROOT, stageDir } from './lib.ts';

const arg = (a: string) => process.argv.includes(a);
const trial = arg('--trial'), propose = arg('--propose') || trial, real = arg('--real');
const API = process.env.V2_API ?? (propose ? 'http://127.0.0.1:4199' : 'http://127.0.0.1:4192');
if (propose && /:4192\b/.test(API) && !real) throw new Error("this writes V2's own store: run it on a copy (V2_API), or say --real once PD has reviewed the copy");
if (trial && /:4192\b/.test(API)) throw new Error('a trial publishes as a test approver: only on a copy');
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
const BY = 'Nucleus ingest (Claude)', TESTER = 'Test approver (copy)';
const AS = (() => { const i = process.argv.indexOf('--as'); return i >= 0 ? process.argv[i + 1] : null; })();
if (AS && !real) throw new Error("--as approves on V2's own store: it goes with --real");
const APPROVER = trial ? TESTER : AS;
const SAID = trial ? 'trial on a copy' : 'PD, 7 Nov 2026: "run the ingest on the real store"';
async function call<T>(p: string, body?: object, by = BY): Promise<T> {
  const r = await fetch(API + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: body ? JSON.stringify({ by, ...body }) : undefined, signal: AbortSignal.timeout(3_600_000) });
  const j = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(`${p}: ${j.error ?? r.status}`);
  return j;
}
type Check = { pass: number; no_worse: number; fail: { code: string; stops: string[] }[] };
async function run(kind: string, spec: object, reason: string): Promise<string> {
  const s = await call<{ set: number; items: number; skipped: unknown[] }>('/api/sets', { kind, spec, reason });
  const ck = await call<Check>(`/api/sets/${s.set}/check`, {});
  let line = `change set #${s.set} (${kind}): ${s.items} in it, ${ck.pass} pass${ck.no_worse ? `, ${ck.no_worse} no worse` : ''}${ck.fail.length ? `, ${ck.fail.length} fail (${ck.fail.slice(0, 3).map((f) => `${f.code}: ${f.stops[0]}`).join('; ')})` : ''}`;
  if (APPROVER && (ck.pass || ck.no_worse)) {
    await call(`/api/sets/${s.set}/approve`, { reason: SAID }, APPROVER);
    await call(`/api/sets/${s.set}/publish`, { reason: SAID }, APPROVER);
    line += trial ? ', published (trial)' : `, approved and published by ${APPROVER}`;
  }
  return line;
}

const dir = stageDir();
const { db: stage, manifest } = openStage(dir);
const crosswalk = new DatabaseSync(path.join(dir, 'crosswalk.sqlite'), { readOnly: true });
const layer = JSON.parse(fs.readFileSync(path.join(dir, 'pricing-layer.json'), 'utf8')) as { carcass: Record<string, { colours: string[]; common: string }> };
const source = `Nucleus ${manifest.id} and the HomeLane Store`;
const lines: string[] = [`# V2's shades against HomeLane's own catalogue, on ${manifest.id}`, '', 'PD, 7 Nov 2026: shades in neither the dump nor the store retired (decision 19); a new family\'s default shades are Nucleus\'s own (decision 20).', ''];

async function load() {
  const shades = await call<ShadeIn[]>('/api/masters?kind=shade');
  const finishes = await call<{ code: string; data: { name: string } }[]>('/api/masters?kind=finish');
  const fates = shadeFates(shades, {
    dump: dumpShades(crosswalk), shadeless: shadelessFinishes(stage), finishNames: new Map(finishes.map((f) => [f.code, f.data.name])),
    carcassColours: new Set(Object.values(layer.carcass).flatMap((b) => b.colours.map((c) => c.trim().toLowerCase()))),
  });
  return { shades, fates };
}

// the new families' default shades (decision 20): every live library item that went in as a new family, from its
// template's default each time, so the rule gives the same answer however often it runs
async function defaults(shades: ShadeIn[], kept: Set<string>) {
  const offered = moduleShades(stage, crosswalk), breadth = shadeBreadth(offered), byCode = new Map(shades.map((m) => [m.code, m]));
  const listed = (await call<{ rows: { sku_id: string; kind: string | null }[] }>('/api/items')).rows.filter((r) => r.kind === 'nucleus.module@1');
  const all = new Map<string, { sku_id: string; code: string; version: VersionFull }>();
  for (const r of listed) { const x = await call<{ code: string; version: VersionFull }>(`/api/items/${r.sku_id}/version`); all.set(x.code, { sku_id: r.sku_id, ...x }); }
  const edits: Record<string, { slots: Record<string, { default_shade_code: string }> }> = {}, why = new Map<string, number>();
  let families = 0;
  for (const x of all.values()) {
    const tpl = x.version.evidence.find((e) => e.field_path === 'slots' && /^nx\.family\.template/.test(e.locator ?? ''));
    if (!tpl) continue;
    families++;
    const t = all.get(String(tpl.value));
    const id = Number((x.version.geometry as { module?: { id: number } }).module?.id);
    for (const sl of x.version.slots) {
      const from = t?.version.slots.find((y) => y.slot_key === sl.slot_key)?.default_shade_code ?? sl.default_shade_code ?? null;
      const d = familyDefault({ key: sl.slot_key, current: from, finishes: [...new Set(sl.options.map((o) => o.finish_code))], board: sl.substrate_code ?? null }, { module: id, offered, shades: byCode, kept, carcass: layer.carcass, breadth });
      if (!d.code || d.code === sl.default_shade_code) continue;
      (edits[x.sku_id] ??= { slots: {} }).slots[sl.slot_key] = { default_shade_code: d.code };
      const k = `${sl.slot_key}: ${d.detail.replace(/^[^:]+: /, '')}`;
      why.set(k, (why.get(k) ?? 0) + 1);
    }
  }
  return { families, edits, why };
}

let { shades, fates } = await load();
const kept = new Set(fates.filter((f) => f.keep).map((f) => f.code));
const d = await defaults(shades, kept);
lines.push(`**The new families' default shades** (\`nx.family.default-shade\`): ${d.families} live new families; ${Object.keys(d.edits).length} take another default as Nucleus offers them.`, '',
  ...[...d.why].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => `- ${n}: ${k}`), '');
if (propose && Object.keys(d.edits).length) {
  lines.push(`- ${await run('bulk', { skus: Object.keys(d.edits), edit: {}, edits: d.edits, title: "New families' default shades as Nucleus offers them (decision 20)" }, "PD, 7 Nov 2026: a new family's default finishes are Nucleus's own shades (decision 20)")}`, '');
  if (!APPROVER) lines.push('The retire sets wait for this set to publish (they change the same items): run again then.', '');
}
const waitDefaults = propose && !APPROVER && Object.keys(d.edits).length > 0;
if (APPROVER) ({ shades, fates } = await load());

const keptN = fates.filter((f) => f.keep), out = fates.filter((f) => !f.keep), used = out.filter((f) => f.uses), unused = out.filter((f) => !f.uses);
const tally = (xs: typeof fates) => [...xs.reduce((m, x) => m.set(x.why, (m.get(x.why) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([w, n]) => `${n} ${w}`).join('; ');
lines.push(`**${fates.length} live shades:** ${keptN.length} kept (${tally(keptN)}); ${out.length} retired (${tally(out)}).`, '',
  `**Retired, used by live items** (each a retire set with its replacement, \`nx.shade.replace\`): ${used.length}.`, '',
  ...used.map((f) => `- ${f.name} (${f.code}, ${f.finish}), ${f.uses} item${f.uses === 1 ? '' : 's'}: ${f.replacement ? `replaced by ${shades.find((m) => m.code === f.replacement)?.data.name} (${f.replacement})` : 'no kept shade of its finish: stays live, for the team'}`), '',
  `**Retired, used by none:** ${unused.length}, closed as one masters set.`, '');
if (propose && !waitDefaults) {
  for (const f of used.filter((x) => x.replacement)) lines.push(`- ${f.code}: ${await run('retire', { kind: 'shade', code: f.code, replacement: f.replacement, state: 'closed' }, `PD, 7 Nov 2026: a shade in neither the dump nor the HomeLane Store is retired (decision 19); ${f.why}`)}`);
  if (unused.length) lines.push(`- ${await run('masters', { source, close: unused.map((f) => ({ kind: 'shade', code: f.code, why: f.why })) }, 'PD, 7 Nov 2026: shades in neither the dump nor the HomeLane Store are closed to new designs (decision 19)')}`);
  lines.push('');
}
lines.push('**Rules:**', '', ...SHADE_RULES.map((r) => `- \`${r.code}\` ${r.title}: ${r.decides}.`));
const q = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
fs.writeFileSync(path.join(dir, 'shades.csv'), ['code,name,finish,uses,keep,rule,why,replacement', ...fates.map((f) => [f.code, f.name, f.finish, f.uses, f.keep, f.rule, f.why, f.replacement ?? ''].map(q).join(','))].join('\n') + '\n');
fs.writeFileSync(path.join(dir, 'shades.md'), lines.join('\n') + '\n');
console.log(lines.join('\n'));

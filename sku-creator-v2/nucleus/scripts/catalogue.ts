// Stage N10: one catalogue for modular (PD, 6 Nov 2026: all of V2's modular furniture from the Nucleus dumps, "no point
// in having non-homogeneity in V2"; decisions 9 to 13 in docs/nucleus-ingest.md). Reads the stage and V2's items (V2_API),
// writes catalogue-*.csv and n10.md beside the stage; writes to a store only when asked, and to V2's own only with --real:
//   npm run nucleus:catalogue                       what it would do: rebase, folds, items to close, new families
//   npm run nucleus:catalogue -- --propose          on a copy (V2_API, default :4199): V2's library items rebased on the dump
//                                                   as one change set, checked
//   npm run nucleus:catalogue -- --new kitchen      and the new families of a top category (or all) as change sets, by
//                                                   V2 subcategory, checked
//   npm run nucleus:catalogue -- --trial            on the copy: each set approved and published as a test approver, the
//                                                   variants folded, and the faults V2's standards find listed
//   npm run nucleus:catalogue -- --internals        and every live wardrobe's internal sets from the dump as one change set
//                                                   (each section's plainest that fits, every other it is offered listed)
//   npm run nucleus:catalogue -- --withdraw         and V2's own designs, in neither the dump nor the HomeLane Store (with
//                                                   any store item the store no longer lists, from hlstore:prices), withdrawn
//                                                   as one change set
//   npm run nucleus:catalogue -- --close            and every item New's check finds without a price, closed to new designs
//                                                   as one change set, each with the rule that says why, with the items on
//                                                   modules Nucleus ended or disabled (decisions 12 and 18); New is checked
//                                                   first, every time
//   --real --as "<name>"                            on V2's own store, each set approved and published (and the variants
//                                                    folded) under that name: only when PD has said to run it (7 Nov 2026)
//   npm run nucleus:catalogue -- --report           every N10 change set on the store: what went in, what failed and why,
//                                                   the faults V2's standards find (reads only, any server)
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { VersionFull } from '@v2/geometry';
import { baseRates, CATALOGUE_RULES, constructionRows, draftSpecs, dumpShades, familyDefault, moduleShades, nucleusPricing, oneCatalogue, openStage, shadeBreadth, shadeFates, shadelessFinishes, SHADE_RULES, type ModuleSizing, type ShadeIn } from '@v2/nucleus';
import { ROOT, stageDir } from './lib.ts';

const arg = (a: string) => process.argv.includes(a), opt = (a: string) => { const i = process.argv.indexOf(a); return i >= 0 ? process.argv[i + 1] : null; };
const trial = arg('--trial'), newCat = opt('--new'), propose = arg('--propose') || trial || !!newCat, real = arg('--real');
const API = process.env.V2_API ?? (propose ? 'http://127.0.0.1:4199' : 'http://127.0.0.1:4192');
if (propose && /:4192\b/.test(API) && !real) throw new Error("this writes V2's own store: run it on a copy (V2_API), or say --real once PD has reviewed the copy");
if (trial && /:4192\b/.test(API)) throw new Error('a trial publishes and folds as a test approver: only on a copy');
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
const BY = 'Nucleus ingest (Claude)', TESTER = 'Test approver (copy)';
// who approves and publishes each set as it goes: a test approver on a copy; on V2's own store only a name given with --as
// (PD, 7 Nov 2026: "run the ingest on the real store"), never by default
const AS = opt('--as');
if (AS && !real) throw new Error('--as approves on V2\'s own store: it goes with --real');
const APPROVER = trial ? TESTER : AS ?? null;
const SAID = trial ? 'trial on a copy' : 'PD, 7 Nov 2026: "run the ingest on the real store"';
async function call<T>(p: string, body?: object, by = BY): Promise<T> {
  const r = await fetch(API + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: body ? JSON.stringify({ by, ...body }) : undefined });
  const j = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(`${p}: ${j.error ?? r.status}`);
  return j;
}
type Check = { pass: number; no_worse: number; fail: { code: string; stops: string[]; no_worse: boolean }[]; ms: number };
/** a set's check, waited for: a big one outlasts a request, so its state is read until it is checked */
async function check(id: number): Promise<Check> {
  try { return await call<Check>(`/api/sets/${id}/check`, {}); } catch (e) {
    if (!/fetch failed|timeout|terminated/i.test(String((e as Error).message) + String((e as { cause?: unknown }).cause ?? ''))) throw e;
    for (;;) { await new Promise((r) => setTimeout(r, 15000)); const s = await call<{ state: string; check_result: Check | null }>(`/api/sets/${id}`); if (s.state === 'checked' && s.check_result) return s.check_result; }
  }
}

const dir = stageDir();
const { db: stage, manifest } = openStage(dir);
const crosswalk = new DatabaseSync(path.join(dir, 'crosswalk.sqlite'), { readOnly: true });
const decisions = new DatabaseSync(path.join(dir, 'decisions.sqlite'), { readOnly: true });
const source = `Nucleus ${manifest.id}, price version ${manifest.latest.pvid} (${manifest.latest.name})`;
const exported = manifest.id.replace(/^[a-z]+-/, '');
const t0 = performance.now();

// the dump: families, specs, sizing, rows, and N9's kits, drawer systems and products
const families = fs.readFileSync(path.join(dir, 'families.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.match(/"((?:[^"]|"")*)"/g)!.map((c) => c.slice(1, -1).replace(/""/g, '"')))
  .map(([id, , state, family, category]) => ({ id: Number(id), state, family: family || null, category: category || null }));
const fates = new Map((decisions.prepare('select id, fate, rule, detail from module').all() as { id: number; fate: string; rule: string; detail: string }[]).map((r) => [Number(r.id), r]));
const sizing = new Map((decisions.prepare('select id, sizing from module where sizing is not null').all() as { id: number; sizing: string }[]).map((r) => [Number(r.id), JSON.parse(r.sizing) as ModuleSizing]));
const ids = new Set(families.filter((f) => f.state === 'known' || f.state === 'new').map((f) => f.id));
const cr = constructionRows(stage);
const cct = new Map((stage.prepare('select CSubTID, CCTID from cabinetsubtypes').all() as { CSubTID: number; CCTID: number }[]).map((r) => [Number(r.CSubTID), Number(r.CCTID)]));
const rows = (id: number) => (cr.get(cct.get(id)!) ?? []).map(({ section, exposed: _e, glass: _g, core, ...r }) => ({ ...r, ...(core ? { core } : {}), ...(section ? { section } : {}) }));

// V2: its live items (library items whole, to rebase and to clone from), its shades' finishes
type Listed = { sku_id: string; code: string; kind: string | null; category: string };
const listed = (await call<{ rows: Listed[] }>('/api/items')).rows;
const v2 = [];
for (const r of listed.filter((x) => x.kind === 'nucleus.module@1')) {
  const x = await call<{ code: string; name: string; category_code: string; version: VersionFull }>(`/api/items/${r.sku_id}/version`);
  v2.push({ sku_id: r.sku_id, version_id: x.version.id, code: x.code, name: x.name, category_code: x.category_code, version: x.version });
}
const shadeRows = await call<ShadeIn[]>('/api/masters?kind=shade');
const shadeFinish = new Map(shadeRows.map((m) => [m.code, m.data.finish_code ?? '']));
const finishOf = new Map((crosswalk.prepare(`select nucleus, v2 from xwalk where kind = 'finish' and state in ('known', 'new')`).all() as { nucleus: string; v2: string }[]).map((r) => [Number(r.nucleus), r.v2]));
const v2ids = v2.map((x) => Number((x.version.geometry as { module: { id: number } }).module.id));
const specs = draftSpecs(stage, new Set([...ids, ...v2ids]), manifest.id);
const combos = new Map([...specs].map(([id, s]) => [id, s.front_combo]));
const categories = new Map(families.filter((f) => f.category).map((f) => [f.id, f.category!]));
const named = v2.flatMap((x) => x.version.hardware.filter((h) => h.component === 'hinge' && h.part_no).map((h) => ({ make: h.hardware_code, part_no: h.part_no! })));
const pricing = nucleusPricing(stage, crosswalk, decisions, { source, base: baseRates(stage, crosswalk, { source }), categories, named, combos, modules: v2ids });

const priceable = new Set(Object.values(pricing.layer.fixed.front_types ?? {}).map((t) => t.name));
// a new family's default shades: Nucleus's own, as it offers the module, of the shades V2 keeps (decisions 19 and 20)
const finishRows = await call<{ code: string; data: { name: string } }[]>('/api/masters?kind=finish');
const kept = new Set(shadeFates(shadeRows, { dump: dumpShades(crosswalk), shadeless: shadelessFinishes(stage), finishNames: new Map(finishRows.map((f) => [f.code, f.data.name])),
  carcassColours: new Set(Object.values(pricing.layer.carcass).flatMap((b) => b.colours.map((c) => c.trim().toLowerCase()))) }).filter((f) => f.keep).map((f) => f.code));
const offeredShades = moduleShades(stage, crosswalk), breadth = shadeBreadth(offeredShades), shadeBy = new Map(shadeRows.map((m) => [m.code, m]));
const defaults = (module: number, sl: VersionFull['slots'][number]) => familyDefault({ key: sl.slot_key, current: sl.default_shade_code ?? null, finishes: [...new Set(sl.options.map((x) => x.finish_code))], board: sl.substrate_code ?? null },
  { module, offered: offeredShades, shades: shadeBy, kept, carcass: pricing.layer.carcass, breadth });
const plan = oneCatalogue(stage, { source, exported, v2, specs, sizing, fates, families, rows, pricing, finishOf, shadeFinish, priceable, defaults });
const q = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
fs.writeFileSync(path.join(dir, 'catalogue-items.csv'), ['code,name,category,module,why', ...plan.items.map((x) => [x.code, x.name, x.category_code, x.module, x.why].map(q).join(','))].join('\n') + '\n');
fs.writeFileSync(path.join(dir, 'catalogue-cases.csv'), ['rule,code,detail', ...plan.cases.map((c) => [c.rule, c.code, c.detail].map(q).join(','))].join('\n') + '\n');
const byTop = new Map<string, number>();
for (const x of plan.items) byTop.set(x.category_code.split('.')[0], (byTop.get(x.category_code.split('.')[0]) ?? 0) + 1);
const held = plan.cases.filter((c) => c.rule === 'nx.family.template');
const lines = [
  `# Nucleus ingest N10: one catalogue for modular, on ${manifest.id}`, '',
  `PD, 6 Nov 2026: all of V2's modular furniture from the Nucleus dumps (decisions 9 to 13). ${Math.round(performance.now() - t0)} ms to plan.`, '',
  `**V2's ${v2.length} library items:** ${plan.rebase.size} rebased on the dump (definition, rows, kit, drawer systems, product), built as Nucleus builds it; ${plan.folds.length} variants fold into their family (${[...new Set(plan.folds.map((f) => f.into))].length} families); ${plan.gone.length} on modules Nucleus ended or disabled, closed to new designs with \`--close\` (decisions 12 and 18).`, '',
  `**New families:** ${plan.items.length} ready (${[...byTop].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}); ${held.length} held (${[...new Set(held.map((c) => c.detail.replace(/ in .*/, '')))].map((d) => `${held.filter((c) => c.detail.startsWith(d)).length} ${d}`).join('; ')}).`, '',
  '**Rules:**', '', ...[...CATALOGUE_RULES, ...SHADE_RULES.filter((r) => r.code === 'nx.family.default-shade')].map((r) => `- \`${r.code}\` ${r.title}: ${r.decides}.`), '',
  `**Variants folded:** ${plan.folds.map((f) => `${f.code} into ${f.into}`).join(', ') || 'none'}.`, '',
  `**Default shades** (\`nx.family.default-shade\`): ${(() => { const n = new Map<string, number>(); for (const x of plan.items) for (const sl of x.version.slots) { const k = `${sl.slot_key} ${shadeBy.get(sl.default_shade_code ?? '')?.data.name ?? sl.default_shade_code}`; n.set(k, (n.get(k) ?? 0) + 1); } return [...n].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${v} ${k}`).join(', '); })()}.`, '',
  `**Closed by --close:** ${plan.gone.map((g) => `${g.code} (${g.why})`).join(', ') || 'none'}.`,
];

const faults: string[] = [];
async function run(kind: 'bulk' | 'items' | 'withdraw' | 'close', spec: object, reason: string, label: string) {
  const s = await call<{ set: number; items: number; skipped: { code: string; why: string }[] }>('/api/sets', { kind, spec, reason });
  const c = await check(s.set);
  const worse = c.fail.filter((x) => !x.no_worse);
  lines.push(`**${label}, change set #${s.set}:** ${s.items} items (${s.skipped.length} passed over${s.skipped.length ? `: ${s.skipped.slice(0, 3).map((x) => `${x.code} ${x.why}`).join('; ')}` : ''}); its check ${c.pass} pass, ${c.no_worse} no worse, ${worse.length} fail${worse.length ? `: ${worse.slice(0, 4).map((x) => `${x.code} ${x.stops[0]}`).join('; ')}` : ''} (${Math.round(c.ms / 1000)} s).`);
  // the faults V2's standards find in what Nucleus builds, for the Category team
  for (const p of (await call<{ set_id: number | null; code: string; check_result: { rules?: { level: string; code: string; message: string }[] } | null }[]>('/api/proposals')).filter((x) => x.set_id === s.set))
    for (const r of p.check_result?.rules ?? []) if (r.level === 'warning' && r.message.startsWith('As Nucleus builds it')) faults.push([p.code, r.code.replace(/^R:/, ''), r.message.replace(/^As Nucleus builds it \(for the Category team\): /, '')].map(q).join(','));
  if (APPROVER && (c.pass || c.no_worse)) {
    await call(`/api/sets/${s.set}/approve`, { reason: SAID }, APPROVER);
    const pub = await call<{ items: number }>(`/api/sets/${s.set}/publish`, { reason: SAID }, APPROVER);
    lines.push(`${trial ? 'Trial on the copy' : `Approved and published by ${APPROVER}`}: ${pub.items} items.`);
  }
  return s.set;
}

if (propose) {
  lines.push('');
  if (arg('--internals')) {
    // wardrobes live already: their internals (N11), at their own size
    const live = (await call<{ rows: Listed[] }>('/api/items')).rows.filter((x) => x.kind === 'nucleus.module@1');
    const edits: Record<string, object> = {};
    for (const r of live) {
      const x = await call<{ version: VersionFull }>(`/api/items/${r.sku_id}/version`);
      const id = Number((x.version.geometry as { module: { id: number } }).module.id);
      const dv = (k: string, f: number) => { const n = Number(x.version.parameters.find((p) => p.key === k)?.default_value); return Number.isFinite(n) ? n : f; };
      const got = pricing.internals(id, rows(id) as never, { W: dv('width_mm', 600), H: dv('height_mm', 720), D: dv('depth_mm', 560), F: dv('base_mm', 100), S: dv('base_gap_mm', 0) });
      if (got?.internals.length) edits[r.sku_id] = { module: { internals: got.internals, internal_options: got.options } };
    }
    if (Object.keys(edits).length) await run('bulk', { skus: Object.keys(edits), edit: {}, edits, title: `Internals from the Nucleus dump of ${exported}` }, "Nucleus ingest N11: each wardrobe's internal sets from Nucleus, the plainest that fits each section (PD, 6 Nov 2026: \"do the wardrobe internals\")", 'Internals');
    else lines.push('**Internals:** no live wardrobe takes a Nucleus internal set.');
  }
  if (arg('--withdraw')) {
    // PD, 6 Nov 2026: "V2 is only going to be built on HomeLane's actual pre-prod data dump"; everything else from the store
    const live = (await call<{ rows: Listed[] }>('/api/items')).rows;
    const offStore = fs.existsSync(path.join(ROOT, '.data/hlstore/missing.json')) ? new Set<string>(JSON.parse(fs.readFileSync(path.join(ROOT, '.data/hlstore/missing.json'), 'utf8')).codes) : new Set<string>();
    const own = live.filter((x) => x.kind !== 'nucleus.module@1' && (!/^HLS-/.test(x.code) || offStore.has(x.code)));
    if (own.length) await run('withdraw', { skus: own.map((x) => x.sku_id), why: "a V2 design neither in the Nucleus dump nor on the HomeLane Store (PD, 6 Nov 2026)", title: `Withdraw V2's own designs: ${own.length} in neither the Nucleus dump nor the HomeLane Store` },
      "PD, 6 Nov 2026: V2 is built only on HomeLane's pre-prod dump and the HomeLane Store; V2's own designs are withdrawn (kept in its history)", 'Withdrawn');
  }
  if (arg('--close')) {
    // PD, 7 Nov 2026: "close them": every item New can't price, closed to new designs in the same change, each with its
    // rule (decision 18), and the items on modules Nucleus ended or disabled with them (decision 12)
    const vs = await call<{ id: string; state: string }[]>('/api/versions');
    const nv = vs.find((v) => v.state === 'new')?.id;
    if (!nv) throw new Error('no New to close against');
    // checked now: a check is fresh for New's own rows, not for items that went live since, so it is run every time
    await call(`/api/versions/${nv}/check`, {});
    const ck = await call<{ check: { lost_price: { code: string; city: string; missing: string }[] } }>(`/api/versions/${nv}`);
    const ruleOf = (m: string) => /nx\.price\.gone|ended|disabled|DesignCafe/i.test(m) ? 'nx.price.gone' : /construction rows/i.test(m) ? 'nx.family.drawn' : /core rate/i.test(m) ? 'nx.price.core'
      : /drawer system/i.test(m) ? 'nx.price.drawer' : /HomeLane Store/i.test(m) ? 'store.price' : /markup/i.test(m) ? 'nx.price.markup' : /handle/i.test(m) ? 'nx.price.handle' : /no Nucleus price/i.test(m) ? 'nx.price.kit' : 'nx.price.none';
    const live = (await call<{ rows: (Listed & { closed?: unknown })[] }>('/api/items')).rows;
    const byCode = new Map(live.map((x) => [x.code, x]));
    const whys: Record<string, string> = {}, rules: Record<string, string> = {};
    for (const l of ck.check.lost_price) { const x = byCode.get(l.code); if (!x || x.closed || whys[x.sku_id]) continue; whys[x.sku_id] = `no price in ${nv}: ${l.missing.replace(/^no Nucleus price: /, '')}`; rules[x.sku_id] = ruleOf(l.missing); }
    for (const g of plan.gone) { const x = byCode.get(g.code); if (!x || x.closed || whys[x.sku_id]) continue; whys[x.sku_id] = `its Nucleus module: ${g.why}`; rules[x.sku_id] = 'nx.family.gone'; }
    const skus = Object.keys(whys), tally = new Map<string, number>();
    for (const r of Object.values(rules)) tally.set(r, (tally.get(r) ?? 0) + 1);
    if (skus.length) await run('close', { skus, why: "HomeLane's catalogue can't price it now", whys, rules, title: `Close ${skus.length} items to new designs: no price in ${nv} (${[...tally].sort((a, b) => b[1] - a[1]).map(([r, n]) => `${n} ${r}`).join(', ')})` },
      `PD, 7 Nov 2026: "close them": an item New can't price is closed to new designs in the same change, each with the rule that says why (decision 18); opened again when a dump prices it`, 'Closed');
    else lines.push(`**Closed:** none: every live item has a price in ${nv}.`);
  }
  if (!arg('--internals') && !arg('--withdraw') && !arg('--close') && (!newCat || arg('--rebase'))) {
    const edits = Object.fromEntries(plan.rebase);
    await run('bulk', { skus: Object.keys(edits), edit: {}, edits, title: `Rebuilt on the Nucleus dump of ${exported}: definition, rows, kit, drawer systems and product` },
      "Nucleus ingest N10: V2's library items rebuilt on the dump, built as Nucleus builds them (PD, 6 Nov 2026, decisions 9 and 11)", 'Rebased');
    if (APPROVER) {
      let folded = 0;
      for (const f of plan.folds) { try { await call('/api/families/fold', { code: f.code, into: f.into, reason: `a variant of Nucleus module ${f.module} (PD, 6 Nov 2026, decision 10; ${SAID})` }, APPROVER); folded++; } catch (e) { lines.push(`- ${f.code} not folded: ${(e as Error).message}`); } }
      lines.push(`${trial ? 'Trial on the copy' : `Folded by ${APPROVER}`}: ${folded} of ${plan.folds.length} variants.`);
    }
  }
  if (newCat) {
    const pick = plan.items.filter((x) => newCat === 'all' || x.category_code.split('.')[0] === newCat);
    const bySub = new Map<string, typeof pick>();
    for (const x of pick) bySub.set(x.category_code, [...(bySub.get(x.category_code) ?? []), x]);
    for (const [sub, xs] of [...bySub].sort((a, b) => b[1].length - a[1].length)) {
      for (let i = 0; i < xs.length; i += 300) {
        const part = xs.slice(i, i + 300);
        await run('items', { source, title: `New from the Nucleus dump of ${exported}: ${sub}${xs.length > 300 ? ` (${i / 300 + 1})` : ''}`, add: part.map(({ module: _m, ...x }) => x) },
          `Nucleus ingest N10: HomeLane's modules in ${sub} as V2 families (PD, 6 Nov 2026, decision 9)`, `New in ${sub}${xs.length > 300 ? ` (${i / 300 + 1})` : ''}`);
      }
    }
  }
  // only a rebase or new families are built as Nucleus builds them: a withdraw or internals run leaves the list as it was
  const built = newCat || (!arg('--internals') && !arg('--withdraw') && !arg('--close'));
  if (built) fs.writeFileSync(path.join(dir, 'catalogue-faults.csv'), ['code,rule,finding', ...faults].join('\n') + '\n');
  const byRule = new Map<string, number>();
  for (const f of faults) { const r = f.split('","')[1]; byRule.set(r, (byRule.get(r) ?? 0) + 1); }
  if (built) lines.push('', `**Faults V2's standards find in what Nucleus builds** (warnings, for the Category team; catalogue-faults.csv): ${faults.length} on ${new Set(faults.map((f) => f.split('","')[0])).size} items${byRule.size ? `: ${[...byRule].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${n} ${k}`).join(', ')}` : ''}.`);
}

if (arg('--report')) {
  // every N10 set on the store, from its items' own checks
  type SetRow = { id: number; title: string; state: string; items: number; check_result: Check | null };
  const sets = (await call<SetRow[]>('/api/sets')).filter((x) => /^(New from|Rebuilt on) the Nucleus dump/.test(x.title)).sort((a, b) => a.id - b.id);
  const props = await call<{ set_id: number | null; code: string; state: string; check_result: { stops?: string[]; rules?: { level: string; code: string; message: string }[] } | null }[]>('/api/proposals');
  const fails: string[] = [], allFaults: string[] = [];
  let went = 0, proposed = 0;
  for (const x of sets) {
    const mine = props.filter((p) => p.set_id === x.id);
    proposed += mine.length; went += mine.filter((p) => p.state === 'published').length;
    for (const p of mine) {
      if (p.state !== 'published' && p.check_result?.stops?.length) fails.push([x.id, p.code, p.check_result.stops[0]].map(q).join(','));
      for (const r of p.check_result?.rules ?? []) if (r.level === 'warning' && r.message.startsWith('As Nucleus builds it')) allFaults.push([p.code, r.code.replace(/^R:/, ''), r.message.replace(/^As Nucleus builds it \(for the Category team\): /, '')].map(q).join(','));
    }
  }
  fs.writeFileSync(path.join(dir, 'catalogue-faults.csv'), ['code,rule,finding', ...allFaults].join('\n') + '\n');
  fs.writeFileSync(path.join(dir, 'catalogue-fails.csv'), ['set,code,stop', ...fails].join('\n') + '\n');
  const byRule = new Map<string, number>(), byStop = new Map<string, number>();
  for (const f of allFaults) { const r = f.split('","')[1]; byRule.set(r, (byRule.get(r) ?? 0) + 1); }
  for (const f of fails) { const st = f.split('","')[2].replace(/^R:/, '').split(':')[0].replace(/^[A-Z0-9-]+ /, ''); byStop.set(st.slice(0, 60), (byStop.get(st.slice(0, 60)) ?? 0) + 1); }
  lines.push('', `**On the store:** ${sets.length} N10 change sets; ${went} of ${proposed} items went in (${proposed - went} stopped by a check: ${[...byStop].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`).join('; ')}; catalogue-fails.csv).`,
    `**Faults V2's standards find in what Nucleus builds** (warnings, for the Category team; catalogue-faults.csv): ${allFaults.length} on ${new Set(allFaults.map((f) => f.split('","')[0])).size} items: ${[...byRule].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, n]) => `${n} ${k}`).join(', ')}.`);
}

fs.writeFileSync(path.join(dir, 'n10.md'), lines.join('\n') + '\n');
console.log(lines.join('\n'));

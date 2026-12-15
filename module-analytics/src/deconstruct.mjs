// Every Nucleus module taken apart as V2 takes apart its own (PD, 25 Nov 2026: "for each of these modules in V2, we had
// done the complete deconstruction of the panels with the drilling pattern and more, so you can extend every unit like
// that"). Each module is built by V2's own library-module generator from its Nucleus spec and construction rows, at a
// typical size inside its ranges, then drilled by V2's drilling rules, and checked: it builds, at its least and most
// sizes too; V2's model rules (handles, drawers behind facias, tops, fronts inside the unit); the drilling review (holes
// that collide, hinges on shelves); and its panels against Nucleus's own, panel by panel.
//
// QC every 200 modules (PD, 25 Nov 2026: "once you do every 200 units, run a QC check and then move to the next ones"):
// each batch is checked as a whole before the next starts. A batch passes its gate when the code broke on none of its
// modules, a rebuild of a sample of it gives the same model, what was written reads back the same, and no new kind of
// error shows on more than 5 of its modules. A batch that fails its gate stops the run, so it is looked at first;
// `--from <n>` carries on. Every module's own findings are kept, never hidden.
//   npm run deconstruct                 all, in batches of 200
//   npm run deconstruct -- --from 1400  carry on after a stop (--accept: take that batch's new kinds of error as known)
//   npm run deconstruct -- --ids 1,2,3
// (V2's two faults this QC found on 25 Nov 2026, drawers drawn twice and a dowel drilled onto its bolt on short joints,
// were fixed in V2's generator and drilling at PD's word; the first is still checked here.)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { STAGE } from './snapshot.mjs';
import { refSize, V2_DIR } from './construct.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
export const DIR = path.join(ROOT, '.data/deconstruct');
export const SUMMARY = path.join(ROOT, '.data/deconstruct.json');
export const QC_LOG = path.join(ROOT, '.data/qc.log');
const MODULES = path.join(ROOT, '.data/modules.json');
export const BATCH = 200;
/** a new kind of error on more than this many modules of a batch stops the run */
export const NEW_KIND_LIMIT = 5;

const arg = (k) => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1] ?? true; };
/** an error's kind: its words without the numbers and names that change from module to module */
export const kindOf = (msg) => String(msg).replace(/"[^"]*"/g, '"…"').replace(/\d+(\.\d+)?/g, '#').replace(/\s+/g, ' ').trim().slice(0, 140);
const r1 = (n) => Math.round(n * 10) / 10;
const FRONTISH = new Set(['front', 'glass', 'profile', 'hardware', 'worktop']);
/** V2's generator drew a module's drawers twice where its own Nucleus rows give it drawer boxes (found by this QC on 25 Nov
 *  2026, fixed in V2 the same day at PD's word): kept as a check, so it can't come back unseen. */
const METAL_SIDE = /^drawer side \(innotech/i;
const V2_DRAWER = /^drawer (back|bottom)$/i;
/** drawers drawn twice: V2's metal sides beside drawer boxes from the rows (drawer parts V2 doesn't name its own) */
const doubleDrawers = (ir) => !!ir && ir.parts.some((p) => p.cut && METAL_SIDE.test(p.cut.name)) && ir.parts.some((p) => p.cut?.group === 'drawer' && !V2_DRAWER.test(p.cut.name));
/** a model's parts without the running ids the generator gives them, to compare two builds */
const sameParts = (ps) => JSON.stringify((ps ?? []).map(({ id, ...p }) => p));

/** The parts, compact: what the page draws and lists. */
const compactParts = (ir) => ir.parts.filter((p) => !p.context).map((p) => ({
  id: p.id, shape: p.shape, size: p.size.map(r1), at: p.at.map(r1), ...(p.rot ? { rot: p.rot } : {}), ...(p.axis ? { axis: p.axis } : {}),
  ...(p.slot ? { slot: p.slot } : {}), ...(p.of ? { of: p.of } : {}), ...(p.color ? { color: p.color } : {}),
  ...(p.cut ? { cut: { name: p.cut.name, group: p.cut.group, ...(p.cut.band ? { band: p.cut.band } : {}), ...(p.cut.grain ? { grain: p.cut.grain } : {}), ...(p.cut.hinge ? { hinge: p.cut.hinge } : {}) } } : {}),
}));
const compactDrilling = (d) => ({
  hinges: d.hinges, summary: d.summary, notes: d.notes,
  panels: d.panels.map((p) => ({ ref: p.ref, name: p.name, group: p.group, length: r1(p.length), width: r1(p.width), thickness: p.thickness, part: p.part, ops: p.ops.map((o) => [o.purpose, o.side_label, r1(o.x), r1(o.y), o.dia, o.depth, o.at.map(r1)]) })),
  issues: d.issues.map((i) => ({ level: i.level, panel: i.panel, message: i.message, at: i.at.map(r1) })),
});

export async function setup() {
  const imp = (p) => import(pathToFileURL(path.join(V2_DIR, p)).href);
  const G = await imp('packages/geometry/src/index.ts');
  const { MODEL_RULES } = await imp('packages/geometry/src/rules/model.ts');
  const { constructionRows, evaluate, compare } = await imp('packages/nucleus/src/construction.ts');
  const { draftSpecs } = await imp('packages/nucleus/src/families.ts');
  const def = G.getGenerator('nucleus.module@1');
  const { modules } = JSON.parse(fs.readFileSync(MODULES, 'utf8'));
  const st = new DatabaseSync(path.join(STAGE, 'staging.sqlite'), { readOnly: true });
  const cct = new Map(st.prepare('select CSubTID, CCTID from cabinetsubtypes').all().map((r) => [Number(r.CSubTID), Number(r.CCTID)]));
  const rows = constructionRows(st);
  const specs = draftSpecs(st, new Set(modules.map((m) => m.id)), 'preprod-2026-11-06');
  st.close();

  /** One module taken apart and checked. */
  function one(m) {
    const errors = [], warnings = [];
    const spec0 = specs.get(m.id);
    if (!spec0) return { out: null, qc: { status: 'fail', errors: ['no spec could be drafted from the dump'], warnings } };
    const panelRows = rows.get(cct.get(m.id)) ?? [];
    const spec = { ...spec0, ...(panelRows.length ? { panels: panelRows } : {}) };
    if (!panelRows.length) warnings.push('Nucleus gives it no panel rows: drawn by V2\'s standard construction for its kind');
    const body = { generator_key: 'nucleus.module@1', parameters: def.params, geometry: { module: spec }, slots: [], evidence: [] };
    const size = refSize(m);
    const at = { width_mm: size.W, height_mm: size.H, depth_mm: size.D };
    const build = (o) => G.buildGeometry(body, o);
    let ir;
    try { ir = build(at); } catch (e) { return { out: null, qc: { status: 'fail', errors: [`it does not build: ${String(e.message).slice(0, 160)}`], warnings, crashed: true } }; }
    const fault = G.shapeFault(ir);
    if (fault) errors.push(`at ${size.W} x ${size.H} x ${size.D}, ${fault}`);
    // its least and most sizes, all together
    for (const [label, k] of [['least', 0], ['most', 1]]) {
      const o = { width_mm: m.size.w[k], height_mm: m.size.h[k], depth_mm: m.size.d[k] };
      try { const f = G.shapeFault(build(o)); if (f) errors.push(`at its ${label} size (${o.width_mm} x ${o.height_mm} x ${o.depth_mm}), ${f}`); }
      catch (e) { errors.push(`at its ${label} size it does not build: ${String(e.message).slice(0, 120)}`); }
    }
    if (fault) return { out: null, qc: { status: 'fail', errors, warnings } };
    if (doubleDrawers(ir)) errors.push("Drawers drawn twice: V2's metal drawer sides as well as Nucleus's own drawer boxes");
    // V2's model rules, read against the model itself
    const facts = G.factsFor({ code: m.name, kind: 'parametric', category_code: m.kind }, { ...body, parameters: def.params.map((p) => (at[p.key] != null ? { ...p, default_value: at[p.key] } : p)) });
    for (const r of G.evaluateRules(facts, MODEL_RULES).results) for (const f of r.findings) (f.level === 'error' ? errors : warnings).push(`${r.rule.title}: ${f.message}`);
    // the drilling, and its review
    let d;
    try { d = G.drilling(ir); } catch (e) { errors.push(`its drilling does not work out: ${String(e.message).slice(0, 120)}`); d = { panels: [], doors: [], summary: [], hinges: 0, hinge_marks: [], issues: [], notes: [] }; }
    for (const i of d.issues) (i.level === 'error' ? errors : warnings).push(`Drilling: ${i.message}`);
    // its panels against Nucleus's own at the same size
    let parity = null;
    if (panelRows.length) {
      const nuc = evaluate(panelRows, { W: size.W, H: size.H, D: size.D }).panels;
      const v2 = ir.parts.filter((p) => !p.context && p.cut && !FRONTISH.has(p.cut.group) && p.shape === 'box').map((p) => ({ name: p.cut.name, size: p.size }));
      const c = compare(nuc, v2, 2);
      parity = { matched: c.matched, nucleus: nuc.length, nucleus_only: c.nucleus_only, v2_only: c.v2_only };
      if (c.nucleus_only.length) warnings.push(`${c.nucleus_only.length} of Nucleus's ${nuc.length} panels are not cut the same in the model: ${c.nucleus_only.slice(0, 3).join('; ')}`);
    }
    const parts = compactParts(ir), drill = compactDrilling(d);
    const holes = drill.panels.reduce((s, p) => s + p.ops.length, 0);
    const qc = { status: errors.length ? 'fail' : warnings.length ? 'warn' : 'pass', errors, warnings, parts: parts.length, panels: parts.filter((p) => p.cut && p.cut.group !== 'hardware').length, drilled: drill.panels.length, holes, hinges: drill.hinges, parity, bounds: ir.bounds };
    return { out: { id: m.id, name: m.name, size, generator: 'nucleus.module@1', bounds: ir.bounds, notes: ir.notes ?? [], parts, drilling: drill, qc }, qc };
  }
  return { modules, one, G, rebuild: (m) => one(m) };
}

/** The gate a batch must pass before the next starts. */
export function gate(batch, seenKinds, sameOnRebuild, readsBack) {
  const crashed = batch.filter((x) => x.qc.crashed);
  const kinds = new Map();
  for (const x of batch) for (const e of x.qc.errors) { const k = kindOf(e); if (!seenKinds.has(k)) kinds.set(k, (kinds.get(k) ?? 0) + 1); }
  const newKinds = [...kinds].map(([kind, n]) => ({ kind, n }));
  const why = [];
  if (crashed.length) why.push(`the code broke on ${crashed.length} modules (${crashed.slice(0, 3).map((x) => x.name).join(', ')})`);
  if (!sameOnRebuild) why.push('a rebuild of its sample did not give the same model');
  if (!readsBack) why.push('a file written did not read back the same');
  for (const k of newKinds) if (k.n > NEW_KIND_LIMIT) why.push(`a new kind of error on ${k.n} modules: ${k.kind}`);
  return { pass: !why.length, why, newKinds };
}

async function main() {
  const { modules, one } = await setup();
  fs.mkdirSync(DIR, { recursive: true });
  const sum = fs.existsSync(SUMMARY) ? JSON.parse(fs.readFileSync(SUMMARY, 'utf8')) : { made: null, modules: {}, batches: [] };
  const ids = arg('--ids') ? String(arg('--ids')).split(',').map(Number) : null;
  const list = ids ? modules.filter((m) => ids.includes(m.id)) : modules.slice().sort((a, b) => a.id - b.id);
  const from = Number(arg('--from') ?? 0);
  // the kinds of error already seen and passed in earlier batches
  const seen = new Set(sum.batches.filter((b) => b.gate.pass || b.accepted).flatMap((b) => b.kinds ?? []));
  const log = (s) => { console.log(s); fs.appendFileSync(QC_LOG, `${new Date().toISOString()} ${s}\n`); };
  log(`deconstruct: ${list.length} modules from ${from}, batches of ${BATCH}`);
  for (let i = from; i < list.length; i += BATCH) {
    const part = list.slice(i, i + BATCH), batch = [];
    for (const m of part) {
      const { out, qc } = one(m);
      if (out) fs.writeFileSync(path.join(DIR, `${m.id}.json`), JSON.stringify(out));
      sum.modules[m.id] = { ...qc, at: new Date().toISOString() };
      batch.push({ id: m.id, name: m.name, out, qc });
    }
    // QC: 5 of the batch built again must give the same model; 5 files read back the same
    const sample = batch.filter((x) => x.out).filter((_, k, a) => k % Math.max(1, Math.floor(a.length / 5)) === 0).slice(0, 5);
    const same = sample.every((x) => sameParts(one(modules.find((m) => m.id === x.id)).out?.parts) === sameParts(x.out.parts));
    const back = sample.every((x) => JSON.stringify(JSON.parse(fs.readFileSync(path.join(DIR, `${x.id}.json`), 'utf8')).parts) === JSON.stringify(x.out.parts));
    // --accept: the first batch's new kinds of error were looked at and are findings in the data, not faults in the
    // build; they are taken as known. A code break, a rebuild that differs or a file that doesn't read back still stops.
    const accepted = !!arg('--accept') && i === from;
    if (accepted) for (const x of batch) for (const e of x.qc.errors) seen.add(kindOf(e));
    const g = gate(batch, seen, same, back);
    const count = (s) => batch.filter((x) => x.qc.status === s).length;
    const kinds = [...new Set(batch.flatMap((x) => x.qc.errors.map(kindOf)))];
    const b = { n: Math.floor(i / BATCH) + 1, from: i, to: i + part.length - 1, at: new Date().toISOString(), pass: count('pass'), warn: count('warn'), fail: count('fail'), holes: batch.reduce((s, x) => s + (x.qc.holes ?? 0), 0), gate: g, kinds, ...(accepted ? { accepted: true } : {}) };
    // a run over named modules checks them but keeps the batch record as the full run left it
    if (!ids) { sum.batches = sum.batches.filter((x) => x.from !== i); sum.batches.push(b); sum.batches.sort((x, y) => x.from - y.from); }
    sum.made = new Date().toISOString();
    fs.writeFileSync(SUMMARY, JSON.stringify(sum));
    log(`QC batch ${b.n} (modules ${i + 1} to ${i + part.length}): ${b.pass} pass, ${b.warn} with warnings, ${b.fail} with errors; ${b.holes} holes; gate ${g.pass ? 'passed' : `FAILED: ${g.why.join('; ')}`}${g.newKinds.length ? `; new kinds: ${g.newKinds.map((k) => `${k.n} x ${k.kind}`).join(' | ')}` : ''}`);
    if (!g.pass) { log(`stopped before module ${i + part.length + 1}: look at batch ${b.n}, then npm run deconstruct -- --from ${i} --accept to take its kinds as known, or fix and rerun it`); return; }
    for (const k of kinds) seen.add(k);
  }
  const all = Object.values(sum.modules);
  log(`done: ${all.length} modules, ${all.filter((x) => x.status === 'pass').length} pass, ${all.filter((x) => x.status === 'warn').length} with warnings, ${all.filter((x) => x.status === 'fail').length} with errors`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

// The catalogue's working: every input and SKU with its state and use, the groups and coverage, what the system
// raises for the team (flags), one item's detail, and the impact of switching one off: which modules close with it,
// which styles, groups and needs lose it, which designs and projects have it, and whether it may go now.

import { assertApprover } from '../approvals.js';
import { one, rows } from '../../db.js';
import { HttpError } from '../repo.js';
import { CLASS_LABEL, closeupsOf, labelOf, parts, refOfFinish, type InputClass, type InputDef, type Parts, type SkuInfo } from './parts.js';
import { groupKeyOf, groups, NEEDS, type Group } from './groups.js';
import { aggOf, IN_FLIGHT, STAGE_LABEL, usage, type Agg, type Source, type Stage, type Usage } from './usage.js';

export type State = 'live' | 'closed_new' | 'discontinued';
export interface StateOf { state: State; by: string | null; at: string | null; reason: string | null; switch_id: number | null; via?: string }

/** Each ref's state as switched here, a discontinued SKU or shade as it is recorded on it. */
export async function states(): Promise<Map<string, StateOf>> {
  const [made, skus, shades] = await Promise.all([
    rows<{ id: number; ref: string; state: State; decided_by: string; decided_at: string; reason: string | null; via: string }>(
      `select distinct on (ref) id::int as id, ref, state, decided_by, decided_at::text as decided_at, reason, via from catalogue_switch where status = 'made' order by ref, decided_at desc, id desc`),
    rows<{ code: string; status: string }>(`select code, status::text as status from sku where status = 'discontinued'`),
    rows<{ code: string }>(`select code from shade where status = 'discontinued'`),
  ]);
  const m = new Map<string, StateOf>();
  for (const s of skus) m.set(`sku:${s.code}`, { state: 'discontinued', by: null, at: null, reason: null, switch_id: null });
  for (const s of shades) m.set(`shade:${s.code}`, { state: 'discontinued', by: null, at: null, reason: null, switch_id: null });
  for (const r of made) if (r.state !== 'live' || m.has(r.ref)) m.set(r.ref, { state: r.state, by: r.decided_by, at: r.decided_at, reason: r.reason, switch_id: r.id, via: r.via });
  for (const [k, v] of m) if (v.state === 'live') m.delete(k);
  return m;
}
const stateOf = (st: Map<string, StateOf>, ref: string): State => st.get(ref)?.state ?? 'live';

// ------------------------------------------------------------------------------------------ connectedness --
/** The SKUs an input's switch-off would take with it: made with it and nothing else in the catalogue does its job, or
 *  left with no option of their own. A finish, a handle or a shade that is only one option of several moves the
 *  default instead. `closed` holds the refs already off (and the one being switched). */
function cascadeOf(p: Parts, ref: string, closed: Set<string>) {
  const out = { close: [] as SkuInfo[], default_moves: [] as { sku: SkuInfo; to: string | null }[], loses_option: [] as SkuInfo[] };
  const isOff = (r: string) => closed.has(r);
  for (const s of p.skus) {
    const u = s.uses.filter((x) => x.ref === ref);
    if (!u.length) continue;
    const built = u.some((x) => x.how === 'built' || x.how === 'stated');
    const cls = ref.split(':')[0];
    if (cls === 'finish' || cls === 'glass') {
      const left = s.uses.filter((x) => x.how === 'offered' && x.component === 'shutter' && !isOff(x.ref));
      const offered = u.some((x) => x.how === 'offered');
      const isDefault = !!s.default_shutter && refOfFinish(s.default_shutter) === ref;
      if (ref === 'finish:liner' && built) out.close.push(s);
      else if (isDefault || (built && !offered)) (left.length ? out.default_moves.push({ sku: s, to: left[0].ref }) : out.close.push(s));
      else if (offered) (left.length ? out.loses_option.push(s) : out.close.push(s));
      else if (built) out.close.push(s);
    } else if (/^hardware:(handle|handle-long|knob)$/.test(ref)) {
      const left = s.uses.filter((x) => x.how === 'offered' && x.component === 'handle' && !isOff(x.ref));
      if (built) (left.length || s.handles.includes('none') ? out.default_moves.push({ sku: s, to: left[0]?.ref ?? null }) : out.close.push(s));
      else if (left.length) out.loses_option.push(s); else out.close.push(s);
    } else if (cls === 'shade') {
      if (u.some((x) => x.how === 'default')) out.default_moves.push({ sku: s, to: null });
    } else if (cls === 'brand') {
      out.loses_option.push(s);   // a brand stated for a part: another brand can make the part
    } else if (built) out.close.push(s);
  }
  return out;
}

/** The effective state of every SKU: its own, or closed (or discontinued) because an input it can't do without is. */
export function effective(p: Parts, st: Map<string, StateOf>) {
  const eff = new Map<string, { state: State; because: string | null }>();
  for (const s of p.skus) eff.set(s.code, { state: stateOf(st, `sku:${s.code}`), because: null });
  const off = [...st.entries()].filter(([r, v]) => !r.startsWith('sku:') && v.state !== 'live');
  const closed = new Set(off.map(([r]) => r));
  for (const [ref, v] of off) {
    for (const s of cascadeOf(p, ref, closed).close) {
      const e = eff.get(s.code)!;
      if (e.state === 'live' || (e.state === 'closed_new' && v.state === 'discontinued' && e.because)) eff.set(s.code, { state: v.state, because: ref });
    }
  }
  return eff;
}

// ------------------------------------------------------------------------------------------------- rows --
const flagOf = (a: Agg, med: number) => (a.projects === 0 ? 'not_used' : a.projects <= 3 || (med >= 20 && a.projects < med * 0.1) ? 'barely' : null);
const median = (xs: number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const slimAgg = (a: Agg) => ({ projects: a.projects, units: Math.round(a.units * 100) / 100, in_flight: a.in_flight, designs: a.designs, last: a.last, months: a.months,
  by_stage: a.by_stage, last_install_by: a.last_install_by });

export interface Flag { id: string; tone: 'act' | 'review' | 'info'; title: string; detail: string; refs: string[]; basis: 'simulated' | 'real' | 'catalogue' | 'test'; ask: string }

export async function overview(source: Source) {
  const [p, u, st] = await Promise.all([parts(), usage(source), states()]);
  const eff = effective(p, st);
  const gs = groups(p);
  const gOf = new Map(p.skus.map((s) => [s.code, groupKeyOf(s)]));
  const gLabel = new Map(gs.map((g) => [g.key, g.label]));
  const catMed = new Map<string, number>();
  for (const c of new Set(p.skus.map((s) => s.category_code))) catMed.set(c, median(p.skus.filter((s) => s.category_code === c).map((s) => aggOf(u, `sku:${s.code}`).projects)));
  const skus = p.skus.map((s) => {
    const a = aggOf(u, `sku:${s.code}`), e = eff.get(s.code)!;
    return { code: s.code, name: s.name, sku_id: s.sku_id, version_id: s.version_id, category_code: s.category_code, category_name: s.category_name, kind: s.kind, width_mm: s.width_mm,
      module_id: s.module_id, module_combo: s.module_combo, status: s.status, closeups: closeupsOf(s),
      group: gOf.get(s.code)!, group_label: gLabel.get(gOf.get(s.code)!) ?? '', product_line: s.product_line, thumbnail: s.thumbnail, price: s.price,
      state: e.state, because: e.because, because_label: e.because ? labelOf(p, e.because) : null, usage: slimAgg(a),
      flag: e.state === 'live' ? flagOf(a, catMed.get(s.category_code) ?? 0) : null, parts: s.uses.filter((x) => x.how === 'built').length };
  });
  const count = (ref: string, how: string[]) => p.skus.filter((s) => s.uses.some((x) => x.ref === ref && how.includes(x.how))).length;
  const styleN = (ref: string) => p.styles.filter((x) => x.ref === ref).length;
  const inputs = p.inputs.filter((i) => i.cls !== 'shade' || i.own_status === 'current' || count(i.ref, ['default']) || styleN(i.ref) || aggOf(u, i.ref).projects).map((i) => ({
    ...i, state: stateOf(st, i.ref), built: count(i.ref, ['built', 'stated']), offered: count(i.ref, ['offered']), default_of: count(i.ref, ['default']),
    styles: styleN(i.ref), usage: slimAgg(aggOf(u, i.ref)), switched: st.get(i.ref) ?? null,
  }));
  const coverage = NEEDS.map((n) => {
    const all = p.skus.filter(n.match);
    const live = all.filter((s) => eff.get(s.code)!.state === 'live');
    const fin = new Set(live.flatMap((s) => s.shutter_finishes));
    return { id: n.id, room: n.room, label: n.label, why: n.why ?? null, live: live.length, off: all.length - live.length, codes: all.map((s) => s.code),
      finishes: [...fin], projects: live.reduce((t, s) => t + aggOf(u, `sku:${s.code}`).projects, 0),
      status: live.length === 0 ? 'gap' : live.length === 1 ? 'thin' : 'covered' };
  });
  const switches = await rows(`select id::int as id, ref, label, state, reason, proposed_by, proposed_at::text as proposed_at, via, status, decided_by, decided_at::text as decided_at, note,
      impact->'verdict' as verdict, impact->>'source' as source from catalogue_switch order by (status = 'proposed') desc, coalesce(decided_at, proposed_at) desc limit 60`);
  const flags = raise(p, u, st, skus, inputs, gs, coverage, switches as { status: string; ref: string; label: string }[]);
  return {
    at: new Date().toISOString(), source, simulated: u.simulated, as_of: u.as_of, window_days: u.window_days, notes: u.notes,
    stages: STAGE_LABEL, in_flight_stages: IN_FLIGHT, classes: CLASS_LABEL,
    totals: { projects: u.projects.filter((x) => x.stage !== 'cancelled').length, in_flight: u.projects.filter((x) => IN_FLIGHT.includes(x.stage)).length,
      designs: u.projects.filter((x) => x.stage === 'designing').length, skus: p.skus.length, costed: p.skus.filter((s) => s.costed).length },
    flags, skus, inputs, groups: gs.map((g) => ({ ...g, live: g.codes.filter((c) => eff.get(c)?.state === 'live').length })), coverage, switches,
  };
}

type Ov = Awaited<ReturnType<typeof overview>>;
function raise(p: Parts, u: Usage, st: Map<string, StateOf>, skus: Ov['skus'], inputs: Ov['inputs'], gs: Group[], coverage: Ov['coverage'], switches: { status: string; ref: string; label: string }[]): Flag[] {
  const basis = u.simulated ? 'simulated' as const : 'real' as const;
  const out: Flag[] = [];
  const names = (xs: { name: string }[], n = 4) => `${xs.slice(0, n).map((x) => x.name.split(',')[0]).join('; ')}${xs.length > n ? `; and ${xs.length - n} more` : ''}`;
  const waiting = switches.filter((s) => s.status === 'proposed');
  if (waiting.length) out.push({ id: 'proposals', tone: 'act', title: `${waiting.length} switch${waiting.length === 1 ? '' : 'es'} waiting for a Category check`, basis: 'catalogue',
    detail: waiting.slice(0, 3).map((s) => `${s.label}`).join('; '), refs: waiting.map((s) => s.ref), ask: 'What switches are waiting for a check, and is each one safe to make?' });
  const notUsed = skus.filter((s) => s.flag === 'not_used');
  if (notUsed.length) out.push({ id: 'not-used', tone: 'review', basis, title: `${notUsed.length} live SKUs not used in six months`,
    detail: `${names(notUsed)}. Review each: close it to new designs, or keep it for a reason.`, refs: notUsed.map((s) => `sku:${s.code}`),
    ask: 'Which live SKUs have not been used in six months? Group them and say which look safe to close to new designs.' });
  const barely = skus.filter((s) => s.flag === 'barely');
  if (barely.length) out.push({ id: 'barely', tone: 'review', basis, title: `${barely.length} live SKUs barely used`,
    detail: `Three projects or fewer in six months, or under a tenth of their category's usual: ${names(barely)}.`, refs: barely.map((s) => `sku:${s.code}`),
    ask: 'Which live SKUs are barely used, and does each have a same-group alternative that sells?' });
  // the same module at the same size, live twice
  const dupKey = (s: SkuInfo) => (s.module_code ? `${s.module_code}|${s.width_mm}|${s.depth_mm}|${s.height_mm}` : null);
  const dups = new Map<string, SkuInfo[]>();
  for (const s of p.skus.filter((x) => x.status === 'current')) { const k = dupKey(s); if (k) dups.set(k, [...(dups.get(k) ?? []), s]); }
  const twins = [...dups.values()].filter((x) => x.length > 1);
  if (twins.length) out.push({ id: 'twins', tone: 'review', basis: 'catalogue', title: `${twins.length} modules live twice at the same size`,
    detail: twins.slice(0, 4).map((x) => x.map((s) => s.code).join(' and ')).join('; ') + '. Designers pick the first; the second splits its usage and its BOM.',
    refs: twins.flat().map((s) => `sku:${s.code}`), ask: 'Which modules are live twice at the same size, how is usage split between the twins, and which twin should close?' });
  const kitchenSolo = gs.filter((g) => g.category_code.startsWith('kitchen') && !g.key.endsWith('|filler') && g.codes.length === 1);
  if (kitchenSolo.length) out.push({ id: 'no-swap', tone: 'info', basis: 'catalogue', title: `${kitchenSolo.length} kitchen units have no same-width swap`,
    detail: `In the kitchen a unit swaps only for one of the same width, place and line. These stand alone: ${kitchenSolo.slice(0, 4).map((g) => g.label.replace('Kitchen ', '')).join('; ')}.`,
    refs: kitchenSolo.flatMap((g) => g.codes.map((c) => `sku:${c}`)), ask: 'Which kitchen units have no same-width alternative, and which of them sell enough to deserve one?' });
  const gaps = coverage.filter((c) => c.status === 'gap'), thin = coverage.filter((c) => c.status === 'thin');
  if (gaps.length || thin.length) out.push({ id: 'coverage', tone: gaps.length ? 'act' : 'review', basis: 'catalogue',
    title: `${gaps.length} needs of a home with no SKU, ${thin.length} with one`,
    detail: `No SKU: ${gaps.map((g) => `${g.label} (${g.room})`).join(', ') || 'none'}. One only: ${thin.slice(0, 5).map((g) => g.label).join(', ')}${thin.length > 5 ? '…' : ''}.`,
    refs: gaps.map((g) => `need:${g.id}`), ask: 'Where is the catalogue thin or missing for a whole home? Rank the gaps by how much a home needs them.' });
  const unusedInputs = inputs.filter((i) => ['board', 'finish', 'glass', 'hardware', 'profile', 'edge'].includes(i.cls) && i.rate_key && i.built === 0 && i.offered === 0);
  if (unusedInputs.length) out.push({ id: 'inputs-unused', tone: 'info', basis: 'catalogue', title: `${unusedInputs.length} inputs on the rate card no live SKU uses`,
    detail: `${unusedInputs.map((i) => i.label.split(':').pop()!.trim()).slice(0, 5).join('; ')}${unusedInputs.length > 5 ? '…' : ''}. Keep them for what comes next, or drop them.`,
    refs: unusedInputs.map((i) => i.ref), ask: 'Which inputs are on the rate card but used by no live SKU?' });
  const alu = inputs.find((i) => i.ref === 'profile:alu-frame');
  if (alu && alu.built) out.push({ id: 'alu', tone: 'review', basis: 'catalogue', title: `${alu.built} modules have aluminium-framed glass shutters the costing doesn't price`,
    detail: 'The module library states the frame; no cost line carries it, so their estimates are short by the frame.', refs: ['profile:alu-frame'],
    ask: 'Which modules use the aluminium glass-shutter frame, how much are they used, and what does the missing frame cost do to their margin?' });
  // hardware by make and model (rules/hardware.ts): the makes each built SKU's fittings come from, by the module library
  const withMake = p.skus.filter((s) => s.status === 'current' && s.uses.some((x) => x.ref.startsWith('brand:')));
  const stated = p.skus.filter((s) => s.uses.some((x) => x.ref.startsWith('brand:') && x.how === 'stated')).length;
  const costed = p.skus.filter((s) => s.costed).length;
  const makes = [...new Set(withMake.flatMap((s) => s.uses.filter((x) => x.ref.startsWith('brand:')).map((x) => x.ref)))];
  if (makes.length) out.push({ id: 'brands', tone: 'info', basis: 'catalogue', title: `Hardware by make on ${withMake.length} of ${costed} built SKUs, ${makes.length} makes`,
    detail: `Drawer systems, lift-ups and hinges by make and model from the module library (Hettich InnoTech by the CID, the Hepo gas lift, Hettich Onsys hinges), so a brand switch-off says which modules it touches. ${stated} SKUs record theirs on the version; the rest are recorded when next saved.`,
    refs: makes, ask: 'Which hardware makes does each module use, and which modules would a brand switch-off reach?' });
  const sheetIdle = inputs.filter((i) => i.cls === 'shade' && i.on_sheet && i.own_status === 'current' && i.usage.projects === 0 && i.default_of === 0 && i.styles === 0);
  if (sheetIdle.length) out.push({ id: 'shades-idle', tone: 'info', basis, title: `${sheetIdle.length} Core Finish Sheet shades no design used in six months`,
    detail: 'Not a default, in no style, chosen by no project. Candidates to close to new designs when the sheet is next revised.', refs: sheetIdle.slice(0, 200).map((i) => i.ref),
    ask: 'Which finish families have the most shades nobody used in six months?' });
  // closed to new designs: ready to discontinue, or still waiting on projects
  const closed = [...st.entries()].filter(([, v]) => v.state === 'closed_new');
  const ready = closed.filter(([r]) => aggOf(u, r).in_flight === 0), waitingOn = closed.filter(([r]) => aggOf(u, r).in_flight > 0);
  if (ready.length) out.push({ id: 'ready', tone: 'act', basis, title: `${ready.length} closed item${ready.length === 1 ? '' : 's'} ready to discontinue`,
    detail: `No project between booking and installation uses ${ready.slice(0, 3).map(([r]) => labelOf(p, r)).join('; ')}.`, refs: ready.map(([r]) => r),
    ask: 'Which closed items can now be discontinued, and is anything still using them?' });
  if (waitingOn.length) out.push({ id: 'waiting', tone: 'info', basis, title: `${waitingOn.length} closed item${waitingOn.length === 1 ? '' : 's'} still in projects`,
    detail: waitingOn.slice(0, 3).map(([r]) => { const a = aggOf(u, r); return `${labelOf(p, r)}: ${a.in_flight} in flight, the last installed by ${fmtDay(a.last_install_by) ?? 'a date not known'}`; }).join('; '),
    refs: waitingOn.map(([r]) => r), ask: 'Which closed items are still in projects, and when can each be discontinued?' });
  const rank = { act: 0, review: 1, info: 2 };
  return out.sort((a, b) => rank[a.tone] - rank[b.tone]);
}

// --------------------------------------------------------------------------------------------- one item --
function lab(hex: string): [number, number, number] {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const xyz = [(0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2]) / 0.95047, 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], (0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]) / 1.08883];
  const f = xyz.map((t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116));
  return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])];
}
const deltaE = (a: string, b: string) => { const x = lab(a), y = lab(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

function inFlightProjects(u: Usage, a: Agg, n = 12) {
  const ids = new Set(a.flight_ids);
  return u.projects.filter((x) => ids.has(x.id)).sort((x, y) => (y.install_by ?? '').localeCompare(x.install_by ?? '')).slice(0, n)
    .map((x) => ({ id: x.id, stage: x.stage, stage_label: STAGE_LABEL[x.stage], date: x.date, install_by: x.install_by, basis: x.basis }));
}

export async function item(ref0: string, source: Source) {
  // a SKU asked for by an old code (before it was re-coded to its family code) is the SKU it is now
  const ref = ref0.startsWith('sku:') ? `sku:${(await one<{ code: string }>(`select code from sku where id = sku_by_code($1)`, [ref0.slice(4)]))?.code ?? ref0.slice(4)}` : ref0;
  const [p, u, st] = await Promise.all([parts(), usage(source), states()]);
  const eff = effective(p, st);
  const a = aggOf(u, ref);
  const base = { ref, state: ref.startsWith('sku:') ? eff.get(ref.slice(4))?.state ?? stateOf(st, ref) : stateOf(st, ref), switched: st.get(ref) ?? null,
    usage: slimAgg(a), in_flight_projects: inFlightProjects(u, a), simulated: u.simulated, as_of: u.as_of };
  const history = await rows(`select id::int as id, state, reason, proposed_by, proposed_at::text as proposed_at, via, status, decided_by, decided_at::text as decided_at, note
      from catalogue_switch where ref = $1 order by proposed_at desc limit 12`, [ref]);
  if (ref.startsWith('sku:')) {
    const s = p.skus.find((x) => x.code === ref.slice(4));
    if (!s) throw new HttpError(404, `No live SKU ${ref.slice(4)}`);
    const gk = groupKeyOf(s), g = groups(p).find((x) => x.key === gk)!;
    const e = eff.get(s.code)!;
    const siblings = g.codes.filter((c) => c !== s.code).map((c) => { const x = p.skus.find((y) => y.code === c)!; const xa = aggOf(u, `sku:${c}`);
      return { code: c, name: x.name, width_mm: x.width_mm, state: eff.get(c)!.state, projects: xa.projects, in_flight: xa.in_flight, thumbnail: x.thumbnail }; })
      .sort((x, y) => y.projects - x.projects);
    const lab = (r: string) => p.inputs.find((i) => i.ref === r);
    return { ...base, kind: 'sku' as const, label: s.name, because: e.because, because_label: e.because ? labelOf(p, e.because) : null,
      sku: { code: s.code, name: s.name, sku_id: s.sku_id, version_id: s.version_id, status: s.status, closeups: closeupsOf(s), category: s.category_name, kind: s.kind, width_mm: s.width_mm, height_mm: s.height_mm, depth_mm: s.depth_mm,
        module_code: s.module_code, module_class: s.module_class, price: s.price, thumbnail: s.thumbnail, product_line: s.product_line, brand: s.brand,
        shutter_finishes: s.shutter_finishes, default_shutter: s.default_shutter, default_shade: s.default_shade, handles: s.handles, costed: s.costed },
      bom: s.bom?.map((l) => ({ ...l, state: l.ref ? stateOf(st, l.ref) : 'live' })) ?? null,
      offers: s.uses.filter((x) => x.how !== 'built').map((x) => ({ ...x, label: lab(x.ref)?.label ?? x.ref, state: stateOf(st, x.ref), hex: lab(x.ref)?.hex ?? null })),
      group: { key: g.key, label: g.label, rule: g.rule, siblings },
      needs: NEEDS.filter((n) => n.match(s)).map((n) => ({ id: n.id, label: n.label, room: n.room, live: p.skus.filter((x) => n.match(x) && eff.get(x.code)!.state === 'live').length })),
      history };
  }
  const def = p.inputs.find((i) => i.ref === ref);
  if (!def) throw new HttpError(404, `No input ${ref}`);
  const users = p.skus.filter((s) => s.uses.some((x) => x.ref === ref)).map((s) => {
    const us = s.uses.filter((x) => x.ref === ref), sa = aggOf(u, `sku:${s.code}`);
    return { code: s.code, name: s.name, category: s.category_name, how: [...new Set(us.map((x) => x.how))], qty: us.find((x) => x.how === 'built')?.qty ?? null,
      unit: us.find((x) => x.how === 'built')?.unit ?? null, state: eff.get(s.code)!.state, projects: sa.projects, in_flight: sa.in_flight };
  }).sort((x, y) => y.projects - x.projects);
  const styles = p.styles.filter((x) => x.ref === ref);
  const closeup = showcaseOf(p, u, ref);
  let nearest: { ref: string; label: string; hex: string | null; d: number; state: State }[] = [];
  if (def.cls === 'shade' && def.hex) nearest = p.inputs.filter((i) => i.cls === 'shade' && i.ref !== ref && i.finish === def.finish && i.hex && i.own_status === 'current' && stateOf(st, i.ref) === 'live')
    .map((i) => ({ ref: i.ref, label: i.label, hex: i.hex ?? null, d: Math.round(deltaE(def.hex!, i.hex!)), state: 'live' as State })).sort((x, y) => x.d - y.d).slice(0, 5);
  return { ...base, kind: 'input' as const, label: def.label, input: def, users, styles, nearest, closeup, history };
}

/** The unit to see an input on in 3D: the most used live SKU built with it (a module with a parts list). */
const FOCUS_OF: Record<string, string> = { 'hardware:hinge': 'hinge', 'hardware:drawer-runner': 'runner', 'hardware:handle': 'handle', 'hardware:handle-long': 'handle',
  'hardware:knob': 'knob', 'profile:gola-m': 'gola', 'profile:gola-c-m': 'gola', 'profile:alu-frame': 'glass', 'glass:glass': 'glass' };
export function showcaseOf(p: Parts, u: Usage, ref: string): { sku_id: string; version_id: string; code: string; name: string; focus: string } | null {
  const focus = FOCUS_OF[ref];
  if (!focus) return null;
  const best = p.skus.filter((s) => s.status === 'current' && s.costed && s.uses.some((x) => x.ref === ref && (x.how === 'built' || x.how === 'stated')) && closeupsOf(s).includes(focus))
    .sort((a, b) => aggOf(u, `sku:${b.code}`).projects - aggOf(u, `sku:${a.code}`).projects)[0];
  return best ? { sku_id: best.sku_id, version_id: best.version_id, code: best.code, name: best.name, focus } : null;
}

// ------------------------------------------------------------------------------------------------ impact --
export interface Impact {
  ref: string; label: string; to: State; now: State; source: Source; simulated: boolean; as_of: string;
  close: { code: string; name: string; in_flight: number }[]; default_moves: { code: string; name: string; to: string | null }[]; loses_option: { code: string; name: string }[];
  styles: { style: string; name: string; room: string; role: string }[]; groups_emptied: { key: string; label: string }[]; needs_lost: { id: string; label: string; room: string }[];
  usage: ReturnType<typeof slimAgg>; in_flight_projects: ReturnType<typeof inFlightProjects>;
  verdict: { closed_new: { ok: boolean; lines: string[] }; discontinued: { ok: boolean; lines: string[]; after: string | null }; live: { ok: boolean; lines: string[] } };
}
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** 2027-01-05 as 5 Jan 2027 */
const fmtDay = (d: string | null) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : null);

export async function impactOf(ref: string, to: State, source: Source): Promise<Impact> {
  const [p, u, st] = await Promise.all([parts(), usage(source), states()]);
  const isSku = ref.startsWith('sku:');
  if (isSku ? !p.skus.some((s) => `sku:${s.code}` === ref) : !p.inputs.some((i) => i.ref === ref)) throw new HttpError(404, `Nothing in the catalogue is ${ref}`);
  const eff = effective(p, st);
  const now = isSku ? eff.get(ref.slice(4))!.state : stateOf(st, ref);
  const closed = new Set([...st.entries()].filter(([, v]) => v.state !== 'live').map(([r]) => r)).add(ref);
  const cas = isSku ? { close: [p.skus.find((s) => `sku:${s.code}` === ref)!], default_moves: [], loses_option: [] } : cascadeOf(p, ref, closed);
  const closing = new Set(cas.close.map((s) => s.code));
  const stillLive = (code: string) => eff.get(code)!.state === 'live' && !closing.has(code);
  const gs = groups(p);
  const groups_emptied = gs.filter((g) => g.codes.some((c) => closing.has(c)) && !g.codes.some(stillLive) && g.codes.some((c) => eff.get(c)!.state === 'live'))
    .map((g) => ({ key: g.key, label: g.label }));
  const needs_lost = NEEDS.filter((n) => { const m = p.skus.filter(n.match); return m.some((s) => closing.has(s.code)) && !m.some((s) => stillLive(s.code)) && m.some((s) => eff.get(s.code)!.state === 'live'); })
    .map((n) => ({ id: n.id, label: n.label, room: n.room }));
  // a finish family reaches the styles through their shades
  const fam = /^(finish|glass):/.test(ref) ? ref.split(':')[1] : null;
  const shadeFinish = new Map(p.inputs.filter((i) => i.cls === 'shade').map((i) => [i.ref, i.finish]));
  const styles = p.styles.filter((x) => x.ref === ref || (fam && shadeFinish.get(x.ref) === fam)).map(({ style, name, room, role }) => ({ style, name, room, role }));
  const a = aggOf(u, ref);
  const label = labelOf(p, ref);
  const src = u.simulated ? ' (simulated book)' : '';
  const closedNew: string[] = [], disc: string[] = [];
  let discOk = true, after: string | null = null;
  if (to !== 'live') {
    closedNew.push(`SpaceCraft stops offering ${isSku ? 'it' : 'it on new designs'}; ${plural(a.in_flight, 'project')} in flight and ${plural(a.designs, 'design')} not yet booked keep it${src}.`);
    if (!isSku && cas.close.length) closedNew.push(`${plural(cas.close.length, 'live SKU')} close with it: made with it, and nothing else in the catalogue does its job (${cas.close.slice(0, 3).map((s) => s.code).join(', ')}${cas.close.length > 3 ? '…' : ''}).`);
    if (cas.default_moves.length) closedNew.push(`${plural(cas.default_moves.length, 'SKU')} start in another ${ref.startsWith('shade:') ? 'shade' : 'option'} by default.`);
    if (cas.loses_option.length) closedNew.push(`${plural(cas.loses_option.length, 'SKU')} offer one option fewer.`);
    if (styles.length) closedNew.push(`${plural(styles.length, 'style')} use it (${styles.slice(0, 3).map((x) => x.name).join(', ')}): give them another shade, or SpaceCraft paints them without it.`);
    if (groups_emptied.length) closedNew.push(`No swap left in ${plural(groups_emptied.length, 'group')}: ${groups_emptied.slice(0, 3).map((g) => g.label).join('; ')}.`);
    if (needs_lost.length) closedNew.push(`The catalogue would have nothing for: ${needs_lost.map((n) => `${n.label} (${n.room})`).join(', ')}.`);
  }
  if (a.in_flight > 0) {
    discOk = false; after = a.last_install_by;
    disc.push(`Not yet: ${plural(a.in_flight, 'project')} between booking and installation use it${src}, the last due to be installed by ${fmtDay(a.last_install_by) ?? 'a date not known'}. Close it to new designs now; discontinue it once they are installed.`);
  }
  const flightClose = cas.close.filter((s) => aggOf(u, `sku:${s.code}`).in_flight > 0);
  if (!isSku && flightClose.length && a.in_flight === 0) { discOk = false; disc.push(`Not yet: ${plural(flightClose.length, 'SKU')} made with it are in projects in flight.`); }
  if (discOk) disc.push(a.designs ? `${plural(a.designs, 'design')} not yet booked use it: ${isSku ? "SpaceCraft flags it in each and Homebook gets an ask for the designer, as for any discontinued SKU" : 'their designers will need to replace it'}.`
    : 'No project or design uses it. It can go.');
  if (now === 'discontinued' && to === 'discontinued') { discOk = false; disc.unshift('It is discontinued already.'); }
  const live = now === 'live' ? ['It is live.'] : [`Back on offer for new designs${isSku ? '' : ', and the SKUs that closed with it reopen unless something else keeps them off'}.`];
  return {
    ref, label, to, now, source, simulated: u.simulated, as_of: u.as_of,
    close: cas.close.map((s) => ({ code: s.code, name: s.name, in_flight: aggOf(u, `sku:${s.code}`).in_flight })),
    default_moves: cas.default_moves.map((x) => ({ code: x.sku.code, name: x.sku.name, to: x.to })), loses_option: cas.loses_option.map((s) => ({ code: s.code, name: s.name })),
    styles, groups_emptied, needs_lost, usage: slimAgg(a), in_flight_projects: inFlightProjects(u, a),
    verdict: { closed_new: { ok: now !== 'closed_new' && now !== 'discontinued', lines: closedNew }, discontinued: { ok: discOk, lines: disc, after }, live: { ok: now !== 'live', lines: live } },
  };
}

// ---------------------------------------------------------------------------------------------- switches --
export async function propose(ref: string, to: State, reason: string | null, actor: string, source: Source, via: 'page' | 'agent') {
  const imp = await impactOf(ref, to, source);
  const open = await one<{ id: number }>(`select id::int as id from catalogue_switch where ref = $1 and status = 'proposed' limit 1`, [ref]);
  if (open) throw new HttpError(409, `A switch for ${imp.label} is already waiting for a Category check (no. ${open.id}).`);
  if (to === imp.now) throw new HttpError(400, `${imp.label} is ${to.replace('_', ' ')} already.`);
  const r = await one<{ id: number }>(`insert into catalogue_switch (ref, label, state, reason, impact, proposed_by, via) values ($1, $2, $3, $4, $5, $6, $7) returning id::int as id`,
    [ref, imp.label, to, reason, JSON.stringify(imp), actor, via]);
  return { id: r!.id, impact: imp };
}

export async function decide(id: number, decision: 'make' | 'decline' | 'withdraw', actor: string, note: string | null, source: Source) {
  const sw = await one<{ id: number; ref: string; state: State; status: string; proposed_by: string; reason: string | null }>(
    `select id::int as id, ref, state, status, proposed_by, reason from catalogue_switch where id = $1`, [id]);
  if (!sw) throw new HttpError(404, 'No such switch');
  if (sw.status !== 'proposed') throw new HttpError(409, `This switch was ${sw.status} already.`);
  if (decision === 'withdraw') {
    if (sw.proposed_by !== actor && !(await isChecker(actor))) throw new HttpError(403, 'Only who proposed it, or the Category team, can withdraw it.');
    await one(`update catalogue_switch set status = 'withdrawn', decided_by = $2, decided_at = now(), note = $3 where id = $1 returning id`, [id, actor, note]);
    return { id, status: 'withdrawn' };
  }
  // making or declining a switch is a step on the approval path (switch.make)
  await assertApprover('switch.make', actor);
  if (decision === 'decline') {
    await one(`update catalogue_switch set status = 'declined', decided_by = $2, decided_at = now(), note = $3 where id = $1 returning id`, [id, actor, note]);
    return { id, status: 'declined' };
  }
  const imp = await impactOf(sw.ref, sw.state, source);
  if (sw.state === 'discontinued' && !imp.verdict.discontinued.ok) throw new HttpError(409, imp.verdict.discontinued.lines.join(' '));
  if (sw.ref.startsWith('sku:')) {
    const sku = await one<{ id: string; status: string }>(`select id, status::text as status from sku where id = sku_by_code($1)`, [sw.ref.slice(4)]);
    if (!sku) throw new HttpError(404, 'No such SKU');
    if (sw.state === 'discontinued') await one(`select set_sku_discontinued($1, true, $2, $3) as ok`, [sku.id, actor, sw.reason ?? note]);
    else if (sku.status === 'discontinued') await one(`select set_sku_discontinued($1, false, $2, $3) as ok`, [sku.id, actor, sw.reason ?? note]);
  }
  if (sw.ref.startsWith('shade:')) await one(`update shade set status = $2 where code = $1 returning code`, [sw.ref.slice(6), sw.state === 'discontinued' ? 'discontinued' : 'current']);
  await one(`update catalogue_switch set status = 'made', decided_by = $2, decided_at = now(), note = $3, impact = $4 where id = $1 returning id`, [id, actor, note, JSON.stringify(imp)]);
  return { id, status: 'made', impact: imp };
}

/** A switch proposed and made in one step, by someone on the approval path, with the same checks as Catalogue
 *  control: nothing is discontinued while a project between booking and installation uses it (PD, 17 Oct 2026). Refused
 *  before anything is recorded when the impact check or the approval path says no. */
export async function switchNow(ref: string, to: State, reason: string | null, actor: string, source: Source) {
  const imp = await impactOf(ref, to, source);
  if (to === imp.now) return { id: null, status: 'unchanged' as const, impact: imp };
  if (to === 'discontinued' && !imp.verdict.discontinued.ok) throw new HttpError(409, imp.verdict.discontinued.lines.join(' '));
  await assertApprover('switch.make', actor);
  const { id } = await propose(ref, to, reason, actor, source, 'page');
  return decide(id, 'make', actor, reason, source);
}

/** Many items switched in one go (PD, 26 Oct 2026: "If I want to discontinue X number of items together, then I can do
 *  that"): each through its own impact check, exactly as one switch. check_only says what would happen; make (someone on
 *  the approval path) switches at once; else each is proposed for the Category check. One that can't go (a project in
 *  flight has it) is refused, and says whether it can be closed to new designs instead. */
export async function switchMany(refs: string[], to: State, reason: string | null, actor: string, source: Source, opts: { check_only?: boolean; make?: boolean }) {
  if (!opts.check_only && opts.make) await assertApprover('switch.make', actor);
  const results: { ref: string; label: string; now: State | null; ok: boolean; status: 'checked' | 'made' | 'proposed' | 'unchanged' | 'refused'; message: string | null; can_close: boolean }[] = [];
  for (const ref of [...new Set(refs)]) {
    try {
      const imp = await impactOf(ref, to, source), base = { ref, label: imp.label, now: imp.now };
      if (to === imp.now) { results.push({ ...base, ok: true, status: 'unchanged', message: null, can_close: false }); continue; }
      const v = to === 'discontinued' ? imp.verdict.discontinued : to === 'closed_new' ? imp.verdict.closed_new : imp.verdict.live;
      if (!v.ok) { results.push({ ...base, ok: false, status: 'refused', message: v.lines.join(' '), can_close: to === 'discontinued' && imp.now === 'live' }); continue; }
      if (opts.check_only) { results.push({ ...base, ok: true, status: 'checked', message: null, can_close: false }); continue; }
      if (opts.make) { const r = await switchNow(ref, to, reason, actor, source); results.push({ ...base, ok: true, status: r.status === 'made' ? 'made' : 'unchanged', message: null, can_close: false }); }
      else { await propose(ref, to, reason, actor, source, 'page'); results.push({ ...base, ok: true, status: 'proposed', message: null, can_close: false }); }
    } catch (e) { results.push({ ref, label: ref, now: null, ok: false, status: 'refused', message: (e as Error).message, can_close: false }); }
  }
  return { results };
}

export const isChecker = async (actor: string) => !!(await one<{ ok: boolean }>(`select is_category_checker($1) as ok`, [actor]))?.ok;

/** Shades and finishes switched off (closed to new designs or discontinued), for the SpaceCraft export: the styles that
 *  use one, and a unit's finish in a closed family, are not offered for new designs. */
export async function closedInputs(): Promise<{ ref: string; state: State; label: string }[]> {
  const [p, st] = await Promise.all([parts(), states()]);
  return [...st.entries()].filter(([r, v]) => /^(shade|finish|glass):/.test(r) && v.state !== 'live').map(([ref, v]) => ({ ref, state: v.state, label: labelOf(p, ref) }));
}

/** The SKUs closed to new designs (their own switch, or an input they can't do without), for the SpaceCraft export. */
export async function closedToNew(): Promise<{ code: string; because: string | null }[]> {
  const [p, st] = await Promise.all([parts(), states()]);
  return [...effective(p, st)].filter(([, v]) => v.state === 'closed_new').map(([code, v]) => ({ code, because: v.because ? labelOf(p, v.because) : null }));
}

export type { InputDef, InputClass, Stage };

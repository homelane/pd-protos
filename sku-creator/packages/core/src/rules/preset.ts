// The rules for a preset: live SKUs put together as one unit. A preset is only as good as its parts, so the
// rules check the parts are still the approved, live versions, work out the price from theirs, and check
// how they go together: nothing overlaps, an appliance fits the opening it goes into (by the cutout its
// maker states), floor units stand with their faces in line and close up without gaps, fillers are wide enough.

import { arrangePreset, fitProblems, nicheOf, partLabel, PRESET_KEY, type PlacedComponent, type PresetSpec } from '../generators/preset.js';
import { formatINR } from '../pricing.js';
import type { Evidence, VersionBody } from '../types.js';
import { FILLER_RULES } from './spacecraft.js';
import { overrideOf, type Derived, type Finding, type RuleBasis, type RuleContext, type RuleKind, type RuleOutcome, type RuleResult, type RuleSource, type RuleTier } from './engine.js';

export interface PresetFacts { code: string; spec: PresetSpec; placed: PlacedComponent[]; evidence: Evidence[]; context: RuleContext }
export interface PresetRule {
  id: string; kind: RuleKind; basis: RuleBasis; tier?: RuleTier; title: string; why: string; source: RuleSource;
  derive?: (f: PresetFacts) => Derived[];
  check?: (f: PresetFacts) => Finding[];
}

const PARTS: RuleSource = { title: 'The live catalogue', locator: "each part's approved version" };
const mm = (v: number) => `${Math.round(v)} mm`;
const label = (f: PresetFacts, i: number) => partLabel(f.spec, i);
const overlap = (a: PlacedComponent, b: PlacedComponent) => [0, 1, 2].map((k) => Math.min(a.max[k], b.max[k]) - Math.max(a.min[k], b.min[k]));
/** the part's own face: its fronts' front plane (handles stand proud of it) */
const faceOf = (pc: PlacedComponent) => Math.max(...pc.parts.filter((p) => p.cut && p.cut.group !== 'hardware').map((p) => p.at[2] + p.size[2] / 2));
const onFloor = (pc: PlacedComponent) => pc.min[1] < 150;
const CID_V4: RuleSource = { title: 'Floor Standing Handle & Gola Kitchen CID V4', doc: 'catalogue-docs/spacecraft-pro/kitchen/floor-standing-handle-gola-kitchen.md' };
/** the widest filler the module library makes (rules/spacecraft.ts FILLER_RULES, the numbers SpaceCraft's runs use too) */
const FILLER_MAX = { kitchen: FILLER_RULES.maxMm, wardrobe: FILLER_RULES.maxWardrobeMm };
const isWardrobe = (pc: PlacedComponent) => /wardrobe/i.test(pc.c.name);
const isFiller = (pc: PlacedComponent) => /\bfiller\b/i.test(pc.c.name);
/** a tall or medium tall unit with SS baskets, tandem drawers or a pull-out inside */
const isTallWithAccessory = (pc: PlacedComponent) => onFloor(pc) && pc.max[1] - pc.min[1] >= 1200 && /basket|tandem|drawer|pull ?out|pantry|janitor/i.test(pc.c.name);
/** side by side: touching at a side, at a shared height */
const besideOf = (a: PlacedComponent, b: PlacedComponent) => (Math.abs(a.max[0] - b.min[0]) <= 5 || Math.abs(b.max[0] - a.min[0]) <= 5)
  && Math.min(a.max[1], b.max[1]) - Math.max(a.min[1], b.min[1]) > 50 && Math.min(a.max[2], b.max[2]) - Math.max(a.min[2], b.min[2]) >= -5;

export function presetFacts(sku: { code: string }, body: Pick<VersionBody, 'generator_key' | 'geometry' | 'evidence'>, context: RuleContext = {}): PresetFacts | null {
  const spec = body.geometry?.preset;
  if (body.generator_key !== PRESET_KEY || !spec) return null;
  return { code: sku.code, spec, placed: arrangePreset(spec), evidence: body.evidence ?? [], context };
}

export const PRESET_RULES: PresetRule[] = [
  { id: 'ps.live', kind: 'check', basis: 'library', tier: 'must', source: PARTS,
    title: 'Parts are live', why: 'A preset goes live made of live SKUs at their approved versions. Parts still being made can be put together and built, but each is approved first; a part that has changed or gone is refreshed.',
    check: (f) => {
      if (!f.context.preset) return [];
      if (!f.spec.components.length) return [{ level: 'error', message: 'No parts yet: add the SKUs this preset puts together.' }];
      return f.spec.components.flatMap((c, i): Finding[] => {
        const live = f.context.preset![c.sku_id];
        if (!live) return [{ level: 'error', message: `${label(f, i)} isn't live yet: it is approved first, then this preset.` }];
        if (live.status !== 'current') return [{ level: 'error', message: `${label(f, i)} is ${live.status}.` }];
        if (live.version_id !== c.version_id && c.version_no > live.version_no) return [{ level: 'error', message: `${label(f, i)} uses v${c.version_no}, still being made (v${live.version_no} is live): it is approved first, then this preset.` }];
        if (live.version_id !== c.version_id) return [{ level: 'error', message: `${label(f, i)} has a newer live version (v${live.version_no}; this preset has v${c.version_no}): refresh it.` }];
        return [];
      });
    } },
  { id: 'ps.price', kind: 'derive', basis: 'library', tier: 'must', source: { ...PARTS, locator: "each part's approved price" },
    title: 'Price', why: 'A preset costs what its parts cost: the sum of their approved prices.',
    derive: (f) => {
      const prices = f.spec.components.map((c) => f.context.preset?.[c.sku_id]?.price ?? c.price);
      if (!prices.length || prices.some((p) => !p)) return [];
      const total = Math.round(prices.reduce((a, p) => a! + p!, 0)!);
      return [{ field: 'pricing', label: 'Price', value: total,
        display: `${formatINR(total)}: ${f.spec.components.map((c, i) => `${label(f, i)} ${formatINR(prices[i]!)}`).join(' + ')}`,
        locator: `sum of ${f.spec.components.length} parts: ${f.spec.components.map((c, i) => `${label(f, i)} v${c.version_no} ${formatINR(prices[i]!)}`).join(', ')}` }];
    },
    check: (f) => f.spec.components.flatMap((c, i) => ((f.context.preset?.[c.sku_id]?.price ?? c.price) ? [] : [{ level: 'error' as const, message: `${label(f, i)} has no price, so the preset can't be priced.` }])) },
  { id: 'ps.overlap', kind: 'check', basis: 'library', tier: 'must', source: { title: 'The parts\' own models' },
    title: 'Nothing overlaps', why: 'Each part stands in its own space; only an appliance goes inside a unit, into its opening.',
    check: (f) => {
      const out: Finding[] = [];
      for (const a of f.placed) for (const b of f.placed) {
        if (b.index <= a.index) continue;
        // an appliance inside its unit, or a part on the face of another (a TV on its panel), shares its space by design
        const inside = (x: PlacedComponent, y: PlacedComponent) => (x.c.place.at === 'inside' || x.c.place.at === 'on') && x.c.place.of === y.index;
        if (inside(a, b) || inside(b, a)) continue;
        const o = overlap(a, b);
        if (o.every((v) => v > 5)) out.push({ level: 'error', message: `${label(f, a.index)} and ${label(f, b.index)} overlap by ${mm(Math.min(o[0], o[1]))}.` });
      }
      return out;
    } },
  { id: 'ps.fit', kind: 'check', basis: 'library', tier: 'must', source: { title: "The appliance's stated cutout and the unit's opening" },
    title: 'Appliance fits its opening', why: 'A built-in appliance goes into an opening in its unit at least as big as the cutout its maker states.',
    check: (f) => f.placed.filter((pc) => pc.c.place.at === 'inside').flatMap((pc): Finding[] => {
      const p = pc.c.place as { at: 'inside'; of: number };
      const host = f.placed.find((x) => x.index === p.of);
      if (!host) return [{ level: 'error', message: `${label(f, pc.index)} goes inside a part that isn't there.` }];
      const n = nicheOf(host);
      if (!n) return [{ level: 'error', message: `${label(f, host.index)} has no open space in its face to take ${label(f, pc.index)}.` }];
      const nw = n.max[0] - n.min[0], nh = n.max[1] - n.min[1], nd = n.max[2] - n.min[2];
      const cut = pc.c.interfaces?.find((x) => x.role === 'requires' && /^cutout\.|^niche\./.test(x.interface_code))?.spec as { w_mm?: number; h_mm?: number; d_mm?: number } | undefined;
      const need = cut ? { w: cut.w_mm ?? 0, h: cut.h_mm ?? 0, d: cut.d_mm ?? 0 } : { w: pc.max[0] - pc.min[0], h: pc.max[1] - pc.min[1], d: 0 };
      const short = [need.w > nw + 1 && `${mm(need.w)} wide (opening ${mm(nw)})`, need.h > nh + 1 && `${mm(need.h)} high (opening ${mm(nh)})`, need.d > nd + 1 && `${mm(need.d)} deep (opening ${mm(nd)})`].filter(Boolean);
      if (short.length) return [{ level: cut ? 'error' : 'warning', message: `${label(f, pc.index)} needs ${short.join(', ')} in ${label(f, host.index)}${cut ? ' (its stated cutout)' : ''}.` }];
      return [];
    }) },
  // a TV is added on its own, over the TV unit (SpaceCraft lays one on every TV unit), so a TV wall preset is priced as the
  // unit alone (PD, 28 Oct 2026: "in the TV unit presets, detach the TV ... the pricing is basically just the unit itself")
  { id: 'ps.no-tv', kind: 'check', basis: 'policy', tier: 'must', source: { title: 'HomeLane policy: a TV is added on its own' },
    title: 'No TV in a preset', why: 'A TV wall or TV unit preset carries no TV: the TV is added on its own, over the unit, so the preset is priced as the unit alone.',
    check: (f) => f.placed.filter((pc) => /^(LF|HL)-TV\b/i.test(pc.c.code) || /\btelevision\b|\b\d{2}[- ]?inch\b.*\bTV\b/i.test(pc.c.name))
      .map((pc): Finding => ({ level: 'error', message: `${label(f, pc.index)} is a TV: it comes out of the preset and is added on its own, so the preset is priced as the unit alone.` })) },
  // a preset made to fit a wall repeats one fixed-width box along it (PD, 2 Nov 2026: "we fit the number of boxes based
  // on the space available"), so its fit has to hold at both ends of the walls it is for
  { id: 'ps.wall-fit', kind: 'check', basis: 'policy', tier: 'must', source: { title: 'HomeLane policy: presets fitted to the wall by fixed-width boxes' },
    title: 'Fits its walls', why: 'A preset made to fit a wall repeats one box along it, each at one of the box\'s fixed widths, the parts at its ends as they are; it must fit the narrowest and widest walls it is for, leaving no more to close than its widest filler.',
    check: (f) => fitProblems(f.spec).map((p): Finding => ({ level: p.level, message: p.message })) },
  { id: 'ps.loft-ends', kind: 'fit', basis: 'cid', tier: 'good', source: { title: 'Frame and Shutter Loft CID V3', quote: 'Side Panel is fixed towards open end; loft on the support of a bottom unit or a loft base' },
    title: 'Lofts closed', why: 'A loft is a frame and shutters only: an open end takes a loft side panel, and it stands on a unit or a loft base.',
    check: (f) => {
      // a loft frame is LF-S-... or LF-SPO-...; LF- alone is loose furniture's prefix (LF-TV-55, LF-BED-QUEEN)
      const isLoft = (pc: PlacedComponent) => /^LF-S(PO)?-/i.test(pc.c.code) || /loft frame/i.test(pc.c.name);
      const isSide = (pc: PlacedComponent) => /^LSP/i.test(pc.c.code) || /loft side panel/i.test(pc.c.name);
      const out: Finding[] = [];
      const lofts = f.placed.filter(isLoft);
      for (const l of lofts) {
        // something beside it at its height, on each side: another loft or a side panel
        const beside = (side: 'left' | 'right') => f.placed.some((o) => o !== l && Math.min(o.max[1], l.max[1]) - Math.max(o.min[1], l.min[1]) > 50
          && (side === 'left' ? Math.abs(o.max[0] - l.min[0]) <= 5 || (isSide(o) && o.min[0] <= l.min[0] + 5 && o.max[0] > l.min[0]) : Math.abs(o.min[0] - l.max[0]) <= 5 || (isSide(o) && o.max[0] >= l.max[0] - 5 && o.min[0] < l.max[0])));
        const open = (['left', 'right'] as const).filter((sd) => !beside(sd));
        if (open.length) out.push({ level: 'warning', message: `${label(f, l.index)}: its ${open.join(' and ')} end${open.length > 1 ? 's take' : ' takes'} a loft side panel wherever ${open.length > 1 ? 'they meet' : 'it meets'} open room, not a wall.` });
        const under = f.placed.some((o) => o !== l && !isLoft(o) && Math.abs(o.max[1] - l.min[1]) <= 30 && Math.min(o.max[0], l.max[0]) - Math.max(o.min[0], l.min[0]) > (l.max[0] - l.min[0]) * 0.8);
        if (!under) out.push({ level: 'warning', message: `${label(f, l.index)} has no unit under it: it takes a loft base.` });
      }
      return out;
    } },
  { id: 'ps.faces', kind: 'fit', basis: 'cid', tier: 'good', source: { ...CID_V4, locator: 'Generic principles p9 to p17, p24, p77', quote: 'Filler is aligned to shutter' },
    title: 'Faces in line', why: 'Floor units side by side stand with their fronts in one plane: fillers, visible panels and the chimney panel all align to the shutter (CID V4).',
    check: (f) => f.placed.filter((pc) => (pc.c.place.at === 'right' || pc.c.place.at === 'left') && onFloor(pc)).flatMap((pc): Finding[] => {
      const ref = f.placed.find((x) => x.index === (pc.c.place as { of: number }).of);
      if (!ref || !onFloor(ref)) return [];
      const d = faceOf(pc) - faceOf(ref);
      return Math.abs(d) > 10 ? [{ level: 'warning', message: `${label(f, pc.index)} stands ${mm(Math.abs(d))} ${d > 0 ? 'proud of' : 'behind'} ${label(f, ref.index)}.` }] : [];
    }) },
  { id: 'ps.gaps', kind: 'fit', basis: 'cid', tier: 'good',
    source: { ...CID_V4, locator: 'Filler p24; Semi modular kitchen with handle CID V3 p83', quote: 'Filler dimension is minimum 50mm in width; 20 mm open gap ... to be avoided' },
    title: 'No open gaps', why: `Parts side by side close up. A gap of 50 mm or more takes a filler (fillers are at least 50 mm, CID V4), up to the widest the library makes (${FILLER_MAX.kitchen} mm in a kitchen, ${FILLER_MAX.wardrobe} mm beside a wardrobe); a narrower gap closes, a wider one takes a unit.`,
    check: (f) => f.placed.flatMap((pc): Finding[] => {
      const p = pc.c.place;
      if ((p.at !== 'right' && p.at !== 'left') || !p.gap || p.gap < 3) return [];
      const ref = f.placed.find((x) => x.index === p.of);
      const max = [pc, ref].some((x) => x && isWardrobe(x)) ? FILLER_MAX.wardrobe : FILLER_MAX.kitchen;
      const least = FILLER_RULES.leastMm;
      const what = p.gap < least ? `too narrow for a filler (at least ${least} mm): close it up or open it to ${least} mm` : p.gap <= max ? 'it takes a filler' : `an open gap wider than a filler (up to ${max} mm): it takes a unit`;
      return [{ level: 'warning', message: `${mm(p.gap)} between ${label(f, p.of)} and ${label(f, pc.index)}: ${what}.` }];
    }) },
  { id: 'ps.tall-filler', kind: 'fit', basis: 'cid', tier: 'must',
    source: { ...CID_V4, locator: 'Filler p24 to p26; Float Kitchen CID V3 p17 to p19', quote: 'Minimum filler width of 100 mm has to be considered for tall and medium tall unit with accessories [SS Basket and Tandem drawers]' },
    title: 'Fillers wide enough', why: 'A filler is at least 50 mm wide, and 100 mm beside a tall or medium tall unit with SS baskets or tandem drawers, so its door opens clear of them (CID V4, Float Kitchen CID).',
    check: (f) => f.placed.filter(isFiller).flatMap((pc): Finding[] => {
      const w = pc.max[0] - pc.min[0];
      const tall = f.placed.find((o) => o !== pc && !isFiller(o) && besideOf(pc, o) && isTallWithAccessory(o));
      const need = tall ? FILLER_RULES.leastTallMm : FILLER_RULES.leastMm;
      return w < need - 0.5 ? [{ level: 'error', message: `${label(f, pc.index)} is ${mm(w)} wide; ${tall ? `beside ${label(f, tall.index)}, a tall unit with baskets or drawers, a filler is at least ${need} mm` : `a filler is at least ${need} mm`}.` }] : [];
    }) },
];

/** The preset's rules, as the rulebook reports them (convention findings advise; overrides are shown). */
export function evaluatePresetRules(f: PresetFacts | null): RuleOutcome {
  if (!f) return { family: null, line: null, results: [] };
  const results: RuleResult[] = PRESET_RULES.map((r) => {
    const derived = r.derive?.(f) ?? [];
    const overridden = derived.map((d) => ({ d, e: overrideOf(f.evidence, d.field) })).filter((x) => x.e).map((x) => ({ field: x.d.field, reason: x.e!.quote ?? '' }));
    const findings = (r.check?.(f) ?? []).map((x) => (r.basis === 'convention' ? { ...x, level: 'warning' as const } : x));
    for (const o of overridden) findings.push({ level: 'warning', field: o.field, message: `Overrides "${r.title}": ${o.reason || 'no reason given'}` });
    return { rule: { id: r.id, kind: r.kind, basis: r.basis, title: r.title, why: r.why, source: r.source }, derived, allowed: [], findings, overridden };
  });
  return { family: 'preset', line: null, results };
}

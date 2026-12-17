// The pre-review and the approval policy's rules, worked out from a version waiting for check and the SKU's live version
// (PD, 21 Oct 2026: "You set the rules (for example, a price rise to the margin floor within 10% goes through), the agent
// sorts the rest by risk, and only exceptions reach you. The policy stays yours to set"). No database here: the queue
// (reviewQueue.ts) gives it the two versions, their prices and the system check, and keeps what it finds.
//
// What changed is sorted into kinds, and each policy rule lets some kinds through:
//   price      its price (MRP, rates, a composite's base and terms, a wardrobe's swaps)   price_to_rule; boards_stated
//                                                                                          when inside the window
//   cost       its cost inputs, buying price, or that it is bought                         cost_inputs_only
//   look       its colours, shades and finishes on offer, picture, notes; a store piece's
//              drawing (generator, recipe, style settings, mount)                          store_look (HomeLane Store)
//   boards     a board stated on a slot that had none                                     boards_stated
//   size       its width, height, depth or a size it is made at                           none: PD sees it
//   structure  anything else (its parts, fittings, settings, a board changed, its model)   none: PD sees it
// A version is let through when every change it makes is one an enabled rule lets through, and never when its system
// check has an error, it has no live version (a new SKU), it is closed or discontinued, or it is a preset.

import type { Parameter, VersionFull } from '@sku/core';

export type ChangeKind = 'price' | 'cost' | 'look' | 'boards' | 'size' | 'structure';
export interface Change { kind: ChangeKind; what: string }
export type RuleId = 'price_to_rule' | 'cost_inputs_only' | 'store_look' | 'boards_stated';
export interface PolicyRule { id: RuleId; enabled: boolean; params: Record<string, unknown> }
export interface ReviewFacts {
  code: string;
  status: string;
  closed: boolean;
  preset: boolean;
  has_live: boolean;
  errors: number;
  warnings: number;
  /** its price at its own settings, live and waiting (0: none) */
  live_price: number;
  price: number;
  /** the price rule's window for the waiting version, at its own settings */
  window: { low: number; target: number; high: number } | null;
  /** the system check's error messages, the first few */
  error_messages?: string[];
}
export interface Review {
  grade: 'low' | 'medium' | 'high';
  reason: string;
  changes: Change[];
  /** the rules that would let it through if they were on (all of them together) */
  would: RuleId[];
}

const PRICE_KEYS = ['mrp', 'rate_per_rft', 'rate_per_sqft', 'base', 'terms', 'swaps'];
const COST_KEYS = ['inputs', 'buy', 'bought'];
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
// its size: what it is made at (width, height, depth, a curtain's drop); a corner radius or a seat height is its drawing
const sizeKey = (k: string) => /^(width|height|depth|drop|length)_mm$/.test(k);
const STORE = /^HLS-/;
const inr = (x: number) => `₹${Math.round(x).toLocaleString('en-IN')}`;

/** What changed from the live version to the waiting one, by kind. */
export function versionDiff(live: VersionFull, open: VersionFull, code: string): Change[] {
  const out: Change[] = [];
  const store = STORE.test(code);
  const add = (kind: ChangeKind, what: string) => out.push({ kind, what });
  // its price and its cost
  const lp = (live.pricing ?? {}) as Record<string, unknown>, op = (open.pricing ?? {}) as Record<string, unknown>;
  if (live.pricing_model !== open.pricing_model || PRICE_KEYS.some((k) => !same(lp[k], op[k]))) add('price', 'its price');
  if (COST_KEYS.some((k) => !same(lp[k], op[k]))) add('cost', 'its cost inputs');
  const other = [...new Set([...Object.keys(lp), ...Object.keys(op)])].filter((k) => !PRICE_KEYS.includes(k) && !COST_KEYS.includes(k) && !same(lp[k], op[k]));
  if (other.length) add('structure', `its pricing (${other.join(', ')})`);
  // its size
  for (const k of ['width_mm', 'height_mm', 'depth_mm'] as const) if (Number(live[k] ?? 0) !== Number(open[k] ?? 0)) add('size', `its ${k.replace('_mm', '')} ${live[k] ?? '-'} to ${open[k] ?? '-'} mm`);
  // its settings: a size it is made at is its size; a store piece's drawing settings are its look; any other, structure
  const lpar = new Map(live.parameters.map((p) => [p.key, p])), opar = new Map(open.parameters.map((p) => [p.key, p]));
  for (const k of new Set([...lpar.keys(), ...opar.keys()])) {
    const a = lpar.get(k), b = opar.get(k);
    if (a && b && same(a.default_value, b.default_value) && same(defOf(a), defOf(b))) continue;
    if (sizeKey(k)) { if (!a || !b || !same(a.default_value, b.default_value)) add('size', `its ${k.replace(/_mm$/, '').replace(/_/g, ' ')} ${a?.default_value ?? '-'} to ${b?.default_value ?? '-'} mm`); else add(store ? 'look' : 'structure', `the range of its ${k}`); continue; }
    add(store ? 'look' : 'structure', !a ? `a setting added (${k})` : !b ? `a setting dropped (${k})` : same(a.default_value, b.default_value) ? `the choices for its ${k.replace(/_/g, ' ')}` : `its ${k.replace(/_/g, ' ')} ${String(a.default_value)} to ${String(b.default_value)}`);
  }
  // what it is drawn as
  if (live.generator_key !== open.generator_key) add(store ? 'look' : 'structure', `drawn as ${open.generator_key ?? 'nothing'} (was ${live.generator_key ?? 'nothing'})`);
  if (!same(live.geometry, open.geometry)) add(store ? 'look' : 'structure', 'its drawing');
  if (live.mount !== open.mount || !same(live.placement, open.placement)) add(store ? 'look' : 'structure', 'where it is placed');
  // its slots: a board stated where none was; a board changed; its colours and finishes
  const ls = new Map(live.slots.map((s) => [s.slot_key, s])), os = new Map(open.slots.map((s) => [s.slot_key, s]));
  for (const k of new Set([...ls.keys(), ...os.keys()])) {
    const a = ls.get(k), b = os.get(k);
    if (!a || !b) { add(store ? 'look' : 'structure', `${!a ? 'a finish slot added' : 'a finish slot dropped'} (${k})`); continue; }
    if (a.substrate_code !== b.substrate_code) add(!a.substrate_code && b.substrate_code ? 'boards' : 'structure', !a.substrate_code ? `the ${k} board stated (${b.substrate_code})` : `the ${k} board ${a.substrate_code} to ${b.substrate_code ?? 'none'}`);
    if (a.default_shade_code !== b.default_shade_code || !same(optionsOf(a.options), optionsOf(b.options)) || a.label !== b.label) add('look', `its ${k} colour or finishes`);
  }
  if (!same(live.hardware, open.hardware)) add('structure', 'its fittings');
  if (!same(live.interfaces, open.interfaces)) add('structure', 'what it needs to fit');
  // its picture and model; its notes
  const asset = (v: VersionFull, role: string) => v.assets.find((x) => x.role === role)?.asset_id ?? null;
  if (asset(live, 'thumbnail') !== asset(open, 'thumbnail')) add('look', 'its picture');
  if (asset(live, 'model') !== asset(open, 'model')) add('structure', 'its 3D model');
  if ((live.notes ?? '') !== (open.notes ?? '')) add('look', 'its notes');
  return out;
}
const defOf = (p: Parameter) => ({ ...p, default_value: undefined, sort_order: undefined, label: undefined });
const optionsOf = (o: { finish_code: string; shade_code: string | null }[]) => [...o].map((x) => `${x.finish_code}/${x.shade_code ?? ''}`).sort();

const inWindow = (f: ReviewFacts) => !!f.window && f.price > 0 && f.price >= f.window.low - 10 && f.price <= f.window.high + 10;
const risePct = (f: ReviewFacts) => (f.live_price > 0 ? ((f.price - f.live_price) / f.live_price) * 100 : null);

/** Why no rule may let it through, whatever is on: a system-check error, a new SKU, closed or discontinued, a preset. */
export function excluded(f: ReviewFacts): string | null {
  if (f.errors > 0) return `its system check has ${f.errors} error${f.errors > 1 ? 's' : ''}`;
  if (!f.has_live) return 'a new SKU, not yet live';
  if (f.closed) return 'closed to new designs';
  if (f.status === 'discontinued') return 'discontinued';
  if (f.preset) return 'a preset';
  return null;
}

/** The kinds of change a rule lets through for this version, given its settings (none when its conditions fail). */
export function allows(rule: PolicyRule, f: ReviewFacts): ChangeKind[] {
  switch (rule.id) {
    case 'price_to_rule': {
      const max = Number(rule.params.max_rise_pct ?? 10), r = risePct(f);
      return r != null && r >= -0.05 && r <= max + 0.05 && inWindow(f) ? ['price'] : [];
    }
    case 'cost_inputs_only': return ['cost'];
    case 'store_look': return STORE.test(f.code) ? ['look'] : [];
    case 'boards_stated': return inWindow(f) ? ['boards', 'price'] : ['boards'];
  }
}

/** The rules that let every change through (the fewest that do, in order), or null when they don't together. */
export function coveredBy(changes: Change[], f: ReviewFacts, rules: PolicyRule[]): RuleId[] | null {
  if (excluded(f) || !changes.length) return null;
  const kinds = [...new Set(changes.map((c) => c.kind))];
  const on = rules.filter((r) => r.enabled);
  const used: RuleId[] = [];
  for (const k of kinds) {
    // a price change under boards_stated only when a board was stated too
    const r = on.find((x) => allows(x, f).includes(k) && (x.id !== 'boards_stated' || k !== 'price' || kinds.includes('boards')));
    if (!r) return null;
    if (!used.includes(r.id)) used.push(r.id);
  }
  return used;
}

/** A risk grade and a one-line reason, and the rules that would let it through were they on. */
export function preReview(changes: Change[], f: ReviewFacts, rules: PolicyRule[]): Review {
  const kinds = new Set(changes.map((c) => c.kind));
  const r = risePct(f);
  const parts: string[] = [];
  if (kinds.has('price')) parts.push(f.live_price > 0 && f.price > 0 ? `price ${inr(f.live_price)} to ${inr(f.price)} (${r! >= 0 ? '+' : ''}${Math.round(r!)}%)${f.window ? (inWindow(f) ? ', inside its window' : f.price < f.window.low ? ', under its floor' : ', over its ceiling') : ''}` : 'its price');
  if (kinds.has('cost')) parts.push('cost inputs');
  if (kinds.has('boards')) parts.push(changes.filter((c) => c.kind === 'boards').map((c) => c.what).join(', '));
  if (kinds.has('size')) parts.push(changes.filter((c) => c.kind === 'size').slice(0, 2).map((c) => c.what).join(', '));
  if (kinds.has('look')) parts.push(STORE.test(f.code) ? 'its look (colours, picture, drawing, notes)' : changes.filter((c) => c.kind === 'look').slice(0, 2).map((c) => c.what).join(', '));
  if (kinds.has('structure')) parts.push(changes.filter((c) => c.kind === 'structure').slice(0, 2).map((c) => c.what).join(', '));
  const ex = excluded(f);
  let grade: Review['grade'] = 'low';
  const bump = (g: Review['grade']) => { if (g === 'high' || (g === 'medium' && grade === 'low')) grade = g; };
  if (ex && ex !== 'a preset') bump('high');
  if (f.preset) bump('medium');
  if (kinds.has('structure')) bump(changes.some((c) => c.kind === 'structure' && /drawn as|its 3D model|fittings|board .* to/.test(c.what)) ? 'high' : 'medium');
  if (kinds.has('size')) bump('medium');
  if (kinds.has('price')) {
    if (r != null && (r < -0.05 || r > 25)) bump('high');
    else if (r != null && r > 10) bump('medium');
    if (f.window && !inWindow(f)) bump(f.price < f.window.low ? 'high' : 'medium');
  }
  if (kinds.has('look') && !STORE.test(f.code)) bump('medium');
  if (!changes.length) parts.push('no change from the live version');
  const reason = `${ex ? `${ex[0].toUpperCase()}${ex.slice(1)}: ` : ''}${parts.join('; ') || 'changes'}${f.errors && f.error_messages?.length ? ` (${f.error_messages[0].slice(0, 120)})` : ''}`;
  const all = rules.map((x) => ({ ...x, enabled: true }));
  return { grade, reason: reason[0].toUpperCase() + reason.slice(1), changes, would: coveredBy(changes, f, all) ?? [] };
}

/** a policy rule's settings in words, for the approval's record and its review event */
export function ruleWords(id: RuleId, params: Record<string, unknown>): string {
  return id === 'price_to_rule' ? `price_to_rule, rise up to ${Number(params.max_rise_pct ?? 10)}%` : id;
}


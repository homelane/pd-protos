// The standards on record and the rule register, with how the live catalogue stands against each rule (PD, 19 Oct
// 2026: "registered must-haves and good-to-haves"). Every live library module is run through the rules (the same
// rulesFor the editor and the system check use); the result is kept until the live catalogue changes. A SKU closed to
// new designs is not offered any more, so it is not held to the rules: it is counted, not checked (20 Oct 2026).

import { BOARD_ZONES, CATALOGUE_RULES, LISTED_HINGE, makeCode, makeName, SPACECRAFT_REGISTER, SPACECRAFT_RULES, currentRuleSet, FINISH_BOARDS, HL_SPEC, PRESET_RULES, RULE_LOG, ruleSince, RATE_CONTRACT, RULEBOOK, STANDARDS, STANDARDS_ADOPTED, priceWindow, toDraft, validateRateCard, type Rule } from '@sku/core';
import { rows } from '../db.js';
import { liveFingerprint } from './catalogue.js';
import { closedToNew } from './control/model.js';
import { productTwins } from './families.js';
import { rateCard, rateCards } from './rates.js';
import { getBundle } from './repo.js';
import { rulesFor } from './rulebook.js';

type Tier = 'must' | 'good' | 'sets';
const DOMAIN: Record<string, string> = {
  'std.board': 'Materials', 'std.front-board': 'Materials', 'std.wet-zone': 'Materials', 'std.glass': 'Materials',
  'std.hinges': 'Hardware', 'std.system32': 'Manufacturing', 'std.fixing': 'Safety', 'std.shelf-span': 'Strength', 'std.shelf-creep': 'Strength',
  'std.worktop-height': 'Sizes', 'lib.steps': 'Sizes', 'policy.family-code': 'Catalogue', 'policy.one-product': 'Catalogue', 'std.wall-depth': 'Sizes', 'std.plinth': 'Sizes', 'policy.closed': 'Construction', 'policy.price-window': 'Price', 'policy.price-rule': 'Price',
};
const domainOf = (id: string) => DOMAIN[id] ?? (id.startsWith('ps.') ? 'Presets' : id.startsWith('mc.') ? 'Model' : id.startsWith('lib.') ? 'Library' : 'Construction');
const tierOf = (r: Pick<Rule, 'kind' | 'basis' | 'tier'>): Tier => r.tier ?? (r.kind === 'derive' || r.kind === 'allow' ? 'sets' : r.basis === 'convention' ? 'good' : 'must');

export interface RegisterRule {
  id: string; title: string; why: string; tier: Tier; domain: string; basis: string; kind: string; standards: string[]; source: string;
  /** the date its definition took effect (rules/ruleset.ts RULE_LOG) */
  since: string;
  /** live SKUs it was run on, and those with a finding */
  checked: number; failing: { code: string; sku_id: string; message: string }[];
}

let cache: { key: string; at: string; closed: string[]; rules: Map<string, { checked: number; failing: RegisterRule['failing'] }> } | null = null;
let running: Promise<void> | null = null;

async function survey(key: string, closed: Set<string>) {
  const all = await rows<{ id: string; code: string }>(
    `select s.id, s.code from sku s join sku_version v on v.id = s.current_version_id
      where s.status = 'current' and v.generator_key in ('nucleus.module@1', 'preset.assembly@1') order by s.code`);
  const live = all.filter((s) => !closed.has(s.code));
  const out = new Map<string, { checked: number; failing: RegisterRule['failing'] }>();
  for (const s of live) {
    try {
      const b = await getBundle(s.id);
      const d = toDraft(b.sku, b.version);
      const { outcome } = await rulesFor(b.sku, d.body);
      for (const res of outcome.results) {
        const cur = out.get(res.rule.id) ?? { checked: 0, failing: [] };
        cur.checked++;
        const f = res.findings[0];
        if (f) cur.failing.push({ code: s.code, sku_id: s.id, message: f.message });
        out.set(res.rule.id, cur);
      }
    } catch { /* a SKU that cannot be built is reported by its own checks */ }
  }
  // the catalogue rules, over the other SKUs: bought-in SKUs that are another one again
  const fixed = await rows<{ n: number }>(`select count(*)::int as n from sku where status = 'current' and kind = 'fixed'`);
  out.set('policy.one-product', { checked: fixed[0]?.n ?? 0, failing: (await productTwins(closed)).map((t) => ({ code: t.code, sku_id: t.id, message: `The same product as ${t.twins.join(', ')} (same name, category and size): keep one, close the other.` })) });
  cache = { key, at: new Date().toISOString(), closed: all.filter((s) => closed.has(s.code)).map((s) => s.code), rules: out };
}

/** The makes the module library lists for HomeLane, with how many drawer systems, lift-ups and other accessories, and
 *  hinges and runners, it has of each; and the defaults the hardware rules pick. */
async function hardwareRegister() {
  const acc = await rows<{ make: string | null; name: string; brands: string | null; enabled: string | null }>(
    `select make, name, data ->> 'Brands' as brands, data ->> 'IsEnabled' as enabled from nucleus_accessory`);
  const fit = await rows<{ make: string | null; category: string | null; brands: string | null }>(
    `select make, category, data ->> 'Brands' as brands from nucleus_hardware where enabled and (category ilike 'hinge%' or category ilike 'channel%')`);
  const by = new Map<string, { code: string; name: string; drawers: number; lifts: number; other: number; hinges: number; runners: number }>();
  const at = (make: string | null) => { const code = makeCode(make); if (!code) return null;
    return by.get(code) ?? (by.set(code, { code, name: makeName(make), drawers: 0, lifts: 0, other: 0, hinges: 0, runners: 0 }), by.get(code)!); };
  for (const a of acc) {
    if (a.enabled === 'false' || !/HOMELANE/.test(a.brands ?? '')) continue;
    const m = at(a.make); if (!m) continue;
    if (/drawer|slimbox|antaro|tandem|atira|innotech|avantech/i.test(a.name) && !/basket/i.test(a.name)) m.drawers++;
    else if (/lift|flap|fold|aventos/i.test(a.name) && !/shelf/i.test(a.name)) m.lifts++;
    else m.other++;
  }
  for (const h of fit) {
    if (!/HOMELANE/.test(h.brands ?? '')) continue;
    const m = at(h.make); if (!m) continue;
    if (/hinge/i.test(h.category ?? '')) m.hinges++; else m.runners++;
  }
  return {
    makes: [...by.values()].sort((a, b) => (b.drawers + b.lifts + b.other + b.hinges + b.runners) - (a.drawers + a.lifts + a.other + a.hinges + a.runners)),
    defaults: [
      { component: 'Drawer system', pick: 'Hettich InnoTech 470 mm, 30 kg (pot-and-pan for a tall fascia; 350 mm in a shallow unit)', source: 'Floor Standing Handle & Gola Kitchen CID V4: Hardware used, p27' },
      { component: 'Lift-up, top', pick: 'Hepo gas lift', source: 'CID V4 p68; HomeLane moved its gas lift from Tyrox to Hepo (Tyrox and Hepo gas lift comparison)' },
      { component: 'Lift-up, fold', pick: 'Hafele Free Fold at the cabinet height', source: 'CID V4 p68' },
      { component: 'Hinge', pick: `${LISTED_HINGE.make} ${LISTED_HINGE.model} (${LISTED_HINGE.part_no})`, source: "HomeLane's ERP hardware list in the module library" },
      { component: 'Runner', pick: 'Hettich soft-close telescopic runner at the drawer depth, where the library fits no drawer system', source: "The module library's hardware list" },
    ],
  };
}

/** The register, the specification and the live catalogue against each rule. */
export async function standardsRegister(opts: { wait?: boolean } = {}) {
  const closed = new Set((await closedToNew()).map((c) => c.code));
  const key = `${await liveFingerprint()}|${rateCard().id}|${[...closed].sort().join(',')}`;
  if (cache?.key !== key && !running) running = survey(key, closed).finally(() => { running = null; });
  if (opts.wait && running) await running;
  const counts = cache?.key === key ? cache.rules : cache?.rules ?? new Map();
  const stale = cache?.key !== key;
  const reg = (r: Pick<Rule, 'id' | 'title' | 'why' | 'kind' | 'basis' | 'tier' | 'standards' | 'source'>): RegisterRule => {
    const c = counts.get(r.id);
    return { id: r.id, title: r.title, why: r.why, tier: tierOf(r), domain: domainOf(r.id), basis: r.basis, kind: r.kind, standards: r.standards ?? [], since: ruleSince(r.id),
      source: `${r.source.title}${r.source.locator ? `, ${r.source.locator}` : ''}`, checked: c?.checked ?? 0, failing: c?.failing ?? [] };
  };
  const card = rateCard(), policy = card.pricing.policy;
  return {
    adopted: STANDARDS_ADOPTED,
    standards: STANDARDS,
    spec: HL_SPEC,
    // the board rule (core boards.ts): each zone's carcass and front boards, and the boards each front finish goes on
    board_rule: { zones: BOARD_ZONES, finishes: FINISH_BOARDS },
    rules: [...RULEBOOK.map(reg), ...CATALOGUE_RULES.map(reg), ...PRESET_RULES.map((r) => reg(r as unknown as Rule))],
    // hardware by make and model (core hardware.ts, rules/hardware.ts): the makes the module library lists and the defaults
    hardware: await hardwareRegister(),
    // SpaceCraft's rules (core rules/spacecraft.ts): the values it plans with, sent to it in the catalogue
    spacecraft: { rules: SPACECRAFT_REGISTER.map((r) => ({ ...r, since: ruleSince(r.id) })), sent: SPACECRAFT_RULES },
    // the rule set in force and what changed in it (rules/ruleset.ts)
    ruleset: { ...currentRuleSet(), log: RULE_LOG },
    survey: { at: cache?.at ?? null, updating: !!running, stale, closed: cache?.closed ?? [] },
    rates: {
      card: { id: card.id, title: card.title, compiled: card.compiled, effective_from: card.effective_from ?? null },
      cards: rateCards(),
      contract: RATE_CONTRACT.map((s) => ({ path: typeof s.path === 'string' ? s.path : s.path.source, pattern: typeof s.path !== 'string', unit: s.unit, per: s.per, required: !!s.required })),
      issues: validateRateCard(card),
    },
    pricing: policy ? { policy, gst_pct: card.gst_pct, example: { full: 10000, window: priceWindow(10000, policy, card.gst_pct) } } : null,
  };
}

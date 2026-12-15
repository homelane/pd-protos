import { now } from './clock.ts';
// The flow engine: home profile, persona blend and next step. Pure functions, so
// the browser, the /internal simulator and scripts/journeys.mjs all run the same
// rules. Rules arrive as data (src/lib/rules/*.json) and are approved by PD.

export type TypeId = 'saver' | 'analyst' | 'visionary' | 'sprinter';
export type Tier = 'essential' | 'comfort' | 'luxury';

export type Profile = {
  v: 1;
  vid: string; // random id for this device; no personal data
  answers: {
    purpose?: Tier; // what the home is for, as a tier
    bhk?: number;
    rooms?: { kitchen: boolean; wardrobes: number; living: boolean; vanities: number };
    moveIn?: string; // ISO date, or 'asap'
    keys?: string; // 'have' or ISO date
    civil?: boolean;
    loose?: boolean;
    picks?: Record<string, { tier: Tier; vote: 'yes' | 'no' }>;
    visitBy?: string; // from the planner
    ready?: Record<string, 'yes' | 'no' | 'unsure'>; // home readiness check
    visit?: { mode: 'studio' | 'video'; day: string; time: string; people: number };
    floorplan?: string; // a traced SpaceCraft plan id, seen in 3D
    city?: string; // a city page's city (bengaluru, mumbai) or a studio city's slug, from a page or the assistant
    studio?: string; // the studio they chose for a visit (src/data/studio-network.json id)
  };
  seen: { paths: Record<string, string>; deep: string[]; estimate: boolean; reminders: boolean; visit: boolean; phone: boolean; ready?: boolean; payments?: boolean; floorplan?: boolean };
  dismissed: string[];
};

export const emptyProfile = (vid = 'anon'): Profile => ({
  v: 1,
  vid,
  answers: {},
  seen: { paths: {}, deep: [], estimate: false, reminders: false, visit: false, phone: false },
  dismissed: [],
});

type Signal = { id: string; when: string; per: 'visit' | 'time' | 'once'; max?: number; add: Partial<Record<TypeId, number>> };
export type PersonaRules = { types: Record<TypeId, string>; prior: Record<TypeId, number>; signals: Signal[]; situations: Record<string, string> };

export type Rung = {
  id: string;
  level: number;
  widget: string;
  href: string;
  anchor: string;
  available: boolean;
  base: number;
  label: string;
  sub: string;
  affinity: Partial<Record<TypeId, number>>;
  needs?: string[];
};
export type FlowRules = { levels: Record<string, string>; rungs: Rung[] };

const TYPES: TypeId[] = ['saver', 'analyst', 'visionary', 'sprinter'];
const DAY = 86_400_000;

/** How many times each signal fired, from the profile. */
export function signalCounts(p: Profile, today = now()): Record<string, number> {
  const a = p.answers, c: Record<string, number> = {};
  // Unique pages read, by kind: a reload never counts twice.
  const page = (kind: string) => Object.values(p.seen.paths ?? {}).filter((k) => k === kind).length;
  c.page_cost = page('cost');
  c.page_guide = page('guide');
  c.page_service = page('service');
  c.page_tool = page('tool');
  c.page_studio = page('studio');
  c.deep_read = (p.seen.deep ?? []).length;
  c.purpose_essential = a.purpose === 'essential' ? 1 : 0;
  c.purpose_comfort = a.purpose === 'comfort' ? 1 : 0;
  c.purpose_luxury = a.purpose === 'luxury' ? 1 : 0;
  const yes = Object.values(a.picks ?? {}).filter((x) => x.vote === 'yes');
  c.pick_luxury = yes.filter((x) => x.tier === 'luxury').length;
  c.pick_comfort = yes.filter((x) => x.tier === 'comfort').length;
  c.pick_essential = yes.filter((x) => x.tier === 'essential').length;
  const daysToMove = a.moveIn === 'asap' ? 0 : a.moveIn ? (new Date(a.moveIn).getTime() - today.getTime()) / DAY : null;
  c.move_soon = daysToMove !== null && daysToMove <= 122 ? 1 : 0;
  c.move_mid = daysToMove !== null && daysToMove > 122 && daysToMove <= 183 ? 1 : 0;
  c.keys_in_hand = a.keys === 'have' ? 1 : 0;
  const r = a.rooms;
  c.kitchen_only = r && r.kitchen && !r.wardrobes && !r.living && !r.vanities ? 1 : 0;
  c.walls_change = a.civil ? 1 : 0;
  c.furniture_too = a.loose ? 1 : 0;
  return c;
}

export type Blend = { mix: Record<TypeId, number>; top: TypeId; because: { when: string; times: number; add: Partial<Record<TypeId, number>> }[] };

export function blend(p: Profile, rules: PersonaRules, today = now()): Blend {
  const counts = signalCounts(p, today);
  const raw = { ...rules.prior };
  const because: Blend['because'] = [];
  for (const s of rules.signals) {
    const n = Math.min(counts[s.id] ?? 0, s.per === 'once' ? 1 : s.max ?? 99);
    if (!n) continue;
    for (const t of TYPES) raw[t] += (s.add[t] ?? 0) * n;
    because.push({ when: s.when, times: n, add: s.add });
  }
  const total = TYPES.reduce((x, t) => x + raw[t], 0);
  const mix = Object.fromEntries(TYPES.map((t) => [t, raw[t] / total])) as Record<TypeId, number>;
  const top = TYPES.reduce((a, b) => (mix[b] > mix[a] ? b : a), 'analyst' as TypeId);
  return { mix, top, because };
}

export function situation(p: Profile): string {
  const a = p.answers;
  if (a.purpose === 'essential') return 'rent-out';
  const r = a.rooms;
  if (a.keys === 'have' && !a.moveIn && r && r.kitchen && !r.wardrobes) return 'renovate';
  return 'first-home';
}

/** Highest rung reached: 0 reading, 1 told us about the home, 2 dates, 3 how they live, 4 number, 5 plan, 6 visit. */
export function ladder(p: Profile): number {
  const a = p.answers;
  if (p.seen.visit) return 6;
  if (p.seen.floorplan) return 5;
  if (p.seen.phone) return 4;
  if (a.moveIn || a.keys) return 2;
  const picks = Object.keys(a.picks ?? {}).length;
  if ((a.purpose && a.bhk) || picks >= 4) return 1;
  return 0;
}

export function done(p: Profile, id: string): boolean {
  const a = p.answers;
  switch (id) {
    case 'tier': return Boolean(a.bhk && (a.purpose || Object.values(a.picks ?? {}).filter((x) => x.vote === 'yes').length >= 2));
    case 'looks': return Object.keys(a.picks ?? {}).length >= 4;
    case 'plan': return Boolean(a.moveIn || a.keys);
    case 'estimate': return p.seen.estimate;
    case 'reminders': return p.seen.reminders;
    case 'visit': return p.seen.visit;
    case 'ready': return Boolean(p.seen.ready);
    case 'payments': return Boolean(p.seen.payments);
    case 'floorplan': return Boolean(p.seen.floorplan);
    default: return false;
  }
}

export type PageCtx = { path: string; kind: string; widgets: string[] };
export type Next = { rung: Rung; href: string; onPage: boolean; label: string; sub: string; score: number; why: string[] };

/** One next step: one rung above where they are, the best fit for their blend, never something already done. */
export function nextStep(p: Profile, b: Blend, page: PageCtx, flow: FlowRules): Next | null {
  const level = ladder(p);
  // After a visit is booked, only follow-ups are worth offering.
  const AFTER_VISIT = new Set(['reminders', 'payments', 'floorplan']);
  const open = flow.rungs.filter((r) => r.available && !done(p, r.id) && !p.dismissed.includes(r.id) && (r.needs ?? []).every((n) => done(p, n)) && (!p.seen.visit || AFTER_VISIT.has(r.id)));
  if (!open.length) return null;
  const nextLevel = Math.min(...open.filter((r) => r.level > level).map((r) => r.level), 99);
  // One rung up, or anything already on this page: it is right there.
  const onPage = (r: Rung) => page.widgets.includes(r.widget);
  const lowestHere = Math.min(...open.filter(onPage).map((r) => r.level), 99);
  const allowed = open.filter((r) => r.level <= Math.max(nextLevel, level) || (onPage(r) && r.level === lowestHere));
  const scored = allowed
    .map((r) => {
      const fit = TYPES.reduce((s, t) => s + (r.affinity[t] ?? 0) * b.mix[t], 0);
      const catchUp = r.level <= level ? 0.15 : 0; // something skipped on the way up
      const here = page.widgets.includes(r.widget) ? 0.2 : 0;
      return { r, score: r.base + fit + catchUp + here };
    })
    .sort((x, y) => y.score - x.score);
  const best = scored[0];
  if (!best) return null;
  const r = best.r;
  const here = page.widgets.includes(r.widget);
  const a = p.answers;
  let label = r.label, sub = r.sub;
  if (r.id === 'estimate' && a.bhk) label = `See real numbers for your ${a.bhk === 4 ? '4+' : a.bhk}BHK`;
  if (r.id === 'visit' && a.visitBy) sub = `Your plan says visit by ${new Date(a.visitBy).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}. ${r.sub}`;
  const why = [
    `On rung ${level} (${flow.levels[String(level)]}); offering rung ${r.level}.`,
    `Best fit for a ${b.top}-led blend (score ${best.score.toFixed(2)}).`,
    ...scored.slice(1, 3).map((s) => `Next best: ${s.r.id} (${s.score.toFixed(2)}).`),
  ];
  return { rung: r, href: here ? `#${r.anchor}` : r.href, onPage: here, label, sub, score: best.score, why };
}

/** The profile as a SpaceCraft brief, so a designer starts from what the customer told the site. */
export function toSpaceCraftBrief(p: Profile, b: Blend) {
  const a = p.answers;
  const grade = { essential: 'economy', comfort: 'premium', luxury: 'luxe' } as const;
  const mustHaves: string[] = [];
  if (a.purpose === 'essential') mustHaves.push('low-maintenance');
  if (a.civil) mustHaves.push('civil-work');
  return {
    config: a.bhk ? `${a.bhk} BHK` : null,
    rooms: a.rooms ?? null,
    signals: { grade: a.purpose ? grade[a.purpose] : null, mustHaves, wants: a.loose ? ['loose-furniture'] : [] },
    persona: Object.fromEntries(TYPES.map((t) => [t, +b.mix[t].toFixed(2)])),
    situation: situation(p),
    moveIn: a.moveIn ?? null,
    keys: a.keys ?? null,
    likedDesigns: Object.entries(a.picks ?? {}).filter(([, v]) => v.vote === 'yes').map(([id]) => id),
  };
}

/** Which widgets a page carries, from its blocks. */
export function widgetsOf(blocks: { type: string }[]): string[] {
  const map: Record<string, string[]> = {
    estimator: ['tier', 'estimate'],
    gate: ['tier', 'estimate'],
    answerFirst: ['tier', 'estimate'],
    lookPicker: ['looks', 'tier', 'estimate'],
    planner: ['plan'],
    readiness: ['ready'],
    paymentCalendar: ['payments'],
    studioVisit: ['visit'],
    dollhouse: ['floorplan'],
  };
  return [...new Set(blocks.flatMap((b) => map[b.type] ?? []))];
}

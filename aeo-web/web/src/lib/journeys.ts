// The five journeys from PLAN-2, played through the same engine the site runs.
// Used by scripts/journeys.mjs (checks) and /internal (the table you can read).
import { blend, emptyProfile, ladder, nextStep, situation, type FlowRules, type PageCtx, type PersonaRules, type Profile } from './engine.ts';

type Step = { note: string; page: PageCtx; act?: (p: Profile, today: Date) => void };
export type Journey = { id: string; who: string; steps: Step[] };

const iso = (d: Date) => d.toISOString().slice(0, 10);
const plus = (t: Date, days: number) => iso(new Date(t.getTime() + days * 86_400_000));
const pg = (path: string, kind: string, widgets: string[] = []): PageCtx => ({ path, kind, widgets });
const read = (p: Profile, page: PageCtx, deep = false) => {
  p.seen.paths[page.path] = page.kind;
  if (deep && !p.seen.deep.includes(page.path)) p.seen.deep.push(page.path);
};

const PLAN = pg('/plan-your-move-in', 'tool', ['plan']);
const ESTIMATE = pg('/estimate', 'tool', ['tier', 'estimate']);
const COST = pg('/cost/home-interiors', 'cost', ['tier', 'estimate']);
const COST2 = pg('/cost/2bhk', 'cost', ['tier', 'estimate']);
const WARD = pg('/cost/wardrobe', 'cost', ['tier', 'estimate']);
const GUIDE = pg('/guides/modular-vs-carpenter-kitchen', 'guide', ['tier', 'estimate']);
const KITCHEN = pg('/modular-kitchen', 'service', ['tier', 'estimate']);
const KCOST = pg('/cost/modular-kitchen', 'cost', ['tier', 'estimate']);
const LOOKS = pg('/option-c', 'home', ['looks', 'tier', 'estimate']);
const STUDIO = pg('/studios/bengaluru-hsr-layout', 'studio', ['tier', 'estimate', 'visit']);
const READY = pg('/is-my-home-ready', 'tool', ['ready']);
const PAY = pg('/what-do-i-pay-and-when', 'tool', ['payments']);
const VISIT = pg('/studio-visit', 'studio', ['visit']);

export const JOURNEYS: Journey[] = [
  {
    id: 'first-home',
    who: 'First-home couple, keys next month',
    steps: [
      { note: 'Lands on "When should I start?"', page: PLAN, act: (p) => read(p, PLAN) },
      { note: 'Plans: keys in a month, move in about 14 weeks', page: PLAN, act: (p, t) => Object.assign(p.answers, { keys: plus(t, 30), moveIn: plus(t, 100), visitBy: plus(t, 3) }) },
      { note: 'Checks the home is ready', page: READY, act: (p) => { read(p, READY); p.answers.ready = { keys: 'yes', walls: 'yes', points: 'no', society: 'unsure', lift: 'yes' }; p.seen.ready = true; } },
      { note: 'Reads the cost guide to the end', page: COST, act: (p) => read(p, COST, true) },
      { note: 'Estimator: 2BHK, living in it', page: COST, act: (p) => Object.assign(p.answers, { bhk: 2, purpose: 'comfort' }) },
      { note: 'Shares number, sees estimates', page: COST, act: (p) => { p.seen.phone = true; p.seen.estimate = true; } },
      { note: 'Sees payment dates in rupees', page: PAY, act: (p) => { read(p, PAY); p.seen.payments = true; } },
      { note: 'Books a studio visit', page: VISIT, act: (p) => { read(p, VISIT); p.seen.visit = true; } },
    ],
  },
  {
    id: 'upgrading',
    who: 'Family upgrading, wants to understand the numbers',
    steps: [
      { note: 'Lands on the wardrobe cost guide, reads to the end', page: WARD, act: (p) => read(p, WARD, true) },
      { note: 'Reads the modular-or-carpenter guide to the end', page: GUIDE, act: (p) => read(p, GUIDE, true) },
      { note: 'Estimator: 3BHK, living in it', page: ESTIMATE, act: (p) => { read(p, ESTIMATE); Object.assign(p.answers, { bhk: 3, purpose: 'comfort' }); } },
      { note: 'Shares number, sees estimates', page: ESTIMATE, act: (p) => { p.seen.phone = true; p.seen.estimate = true; } },
    ],
  },
  {
    id: 'rent-out',
    who: 'Investor fitting out a flat to rent',
    steps: [
      { note: 'Lands on the 2BHK guide', page: COST2, act: (p) => read(p, COST2) },
      { note: 'Estimator: 2BHK, renting it out', page: COST2, act: (p) => Object.assign(p.answers, { bhk: 2, purpose: 'essential' }) },
      { note: 'Planner: has the keys, as soon as possible', page: PLAN, act: (p, t) => { read(p, PLAN); Object.assign(p.answers, { keys: 'have', moveIn: 'asap', visitBy: plus(t, 0) }); } },
      { note: 'Shares number, sees estimates', page: PLAN, act: (p) => { p.seen.phone = true; p.seen.estimate = true; } },
    ],
  },
  {
    id: 'premium',
    who: 'Premium buyer, design first',
    steps: [
      { note: 'Lands on the kitchens page', page: KITCHEN, act: (p) => read(p, KITCHEN) },
      { note: 'Photo picker: yes to four Luxury designs', page: LOOKS, act: (p) => Object.assign(p.answers, { picks: { a: { tier: 'luxury', vote: 'yes' }, b: { tier: 'luxury', vote: 'yes' }, c: { tier: 'luxury', vote: 'yes' }, d: { tier: 'comfort', vote: 'no' } }, bhk: 3 }) },
      { note: 'Shares number, sees estimates for the looks', page: LOOKS, act: (p) => { p.seen.phone = true; p.seen.estimate = true; } },
      { note: 'Reads the studio page', page: STUDIO, act: (p) => read(p, STUDIO) },
    ],
  },
  {
    id: 'renovate',
    who: 'Renovating the kitchen of a home they live in',
    steps: [
      { note: 'Lands on the kitchen cost guide, reads to the end', page: KCOST, act: (p) => read(p, KCOST, true) },
      { note: 'Estimator: kitchen only, living in it', page: KCOST, act: (p) => Object.assign(p.answers, { bhk: 3, purpose: 'comfort', rooms: { kitchen: true, wardrobes: 0, living: false, vanities: 0 } }) },
      { note: 'Planner: has the keys (lives there)', page: PLAN, act: (p) => { read(p, PLAN); Object.assign(p.answers, { keys: 'have' }); } },
      { note: 'Shares number, sees the kitchen estimate', page: KCOST, act: (p) => { p.seen.phone = true; p.seen.estimate = true; } },
    ],
  },
];

export type Row = { note: string; page: string; level: number; top: string; mix: string; situation: string; next: string | null; nextLevel: number | null; onPage: boolean };

export function play(j: Journey, persona: PersonaRules, flow: FlowRules, today = new Date()): Row[] {
  const p = emptyProfile('journey');
  return j.steps.map((s) => {
    s.act?.(p, today);
    const b = blend(p, persona, today);
    const n = nextStep(p, b, s.page, flow);
    const mix = Object.entries(b.mix).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(', ');
    return { note: s.note, page: s.page.path, level: ladder(p), top: b.top, mix, situation: situation(p), next: n ? n.rung.id : null, nextLevel: n ? n.rung.level : null, onPage: n?.onPage ?? false };
  });
}

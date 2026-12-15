// The assistant's flows: every widget on the site, as one conversation. Each flow
// fills slots in the home profile (so nobody answers twice), asks one thing at a
// time and hands over to the next useful thing. Flows only hold plain data, so the
// panel can keep a conversation across pages (sessionStorage) and pick it up again.
import { blend, nextStep, type FlowRules, type PersonaRules, type Profile, type Tier, type TypeId } from '../../lib/engine';
import { loadProfile, setAnswers, updateProfile } from '../../lib/profile';
import { myPlan, shortDate } from '../../lib/myplan';
import { isoDate, parseDate, type Durations, type PlanResult } from '../../lib/schedule';
import { now } from '../../lib/clock';
import { track } from '../../lib/track';
import personaRules from '../../lib/rules/persona.json';
import { BRAND } from '../../brand';
import flowRules from '../../lib/rules/flow.json';
import readinessRules from '../../lib/rules/readiness.json';
import { PURPOSES, askAI, book, gateStatus, getEstimate, roomsFor, startGate, verifyGate, type Estimate, type Rooms, type TierInfo } from '../islands/api';

export type FlowId = 'menu' | 'estimate' | 'looks' | 'plan' | 'reminders' | 'ready' | 'payments' | 'visit' | 'home3d' | 'callback';
export type PlanDesign = { tier: Tier; title: string; looks: string[]; units: number | null; images: { src: string; alt: string }[] };
export type PlanPick = { id: string; name: string; bhk: number; sqft: number; rooms: number; doors: number; windows: number; sha: string[]; img: string; designs?: PlanDesign[] };
export type Look = { id: string; room: string; name: string; img: string; alt: string; tier: Tier };
export type Data = {
  phone: string;
  gst: number | null;
  published: Record<string, string>;
  tiers: TierInfo[];
  notIncluded: string[];
  durations: Durations;
  shares: { label: string; share: string; starts: string }[];
  studio: { id: string; name: string; area: string; address: string; opens: string; closes: string; map: string; visit: string[] };
  // The studio network (from homelane.com's store locator) and our city pages' published ranges
  studios?: NetStudio[];
  cityList?: { slug: string; name: string; n: number }[];
  cities?: Record<string, { name: string; label: string; members: string[]; published: Record<string, string> }>;
  looks: Look[];
  qa: { q: string; a: string; path: string; title: string }[];
  plans: PlanPick[];
};

export type NetStudio = { id: string; name: string; area: string; city: string; citySlug: string; address: string; days: string[]; opens: string | null; closes: string | null; phone: string; maps: string; hours: string; page: string | null };
export type Opt = { id: string; label: string; alias?: string[] };
export type Ask =
  | { kind: 'chips'; slot: string; options: Opt[] }
  | { kind: 'date'; slot: string; label: string; min: string; options: Opt[] }
  | { kind: 'phone'; slot: 'phone' }
  | { kind: 'code'; slot: 'code'; phone: string }
  | { kind: 'rooms'; slot: 'rooms'; rooms: Rooms }
  | { kind: 'upload'; slot: string; plans: { id: string; name: string; img: string }[] };

export type Card =
  | { kind: 'known'; items: string[] }
  | { kind: 'look'; img: string; alt: string; n: number; of: number }
  | { kind: 'tier'; name: string; line: string; detail: string[]; home: string; notIncluded: string[]; published?: string }
  | { kind: 'estimate'; data: Estimate; home: string; rooms: string }
  | { kind: 'plan'; steps: { id: string; date: string; label: string; detail: string }[]; studio: string }
  | { kind: 'todo'; groups: { label: string; due: string | null; items: { short: string; todo: string; why: string }[] }[]; ready: number; asked: number; rest: string[]; after: string[] }
  | { kind: 'payments'; rows: { label: string; share: string; starts: string; date: string; amount: number | null }[]; note: string }
  | { kind: 'visit'; mode: 'studio' | 'video'; day: string; time: string; studio: { name: string; address: string; map: string }; phone: string; known: string[]; bring: string[] }
  | { kind: 'answer'; q: string; a: string; path: string; title: string }
  | { kind: 'dollhouse'; plan: string; name: string; rooms: number; doors: number; windows: number; design?: PlanDesign | null };

export type Say = string | Card;
export type Flow = { id: FlowId; ctx: Record<string, any> };
export type Turn = { say: Say[]; flow: Flow | null; ask: Ask | null; focus?: boolean };
type Run = { say?: Say[]; ask?: Ask; next?: { id: FlowId; ctx?: Record<string, any> }; end?: boolean; focus?: boolean };
type Def = {
  run: (f: Flow, d: Data) => Promise<Run>;
  apply?: (f: Flow, slot: string, value: any, d: Data) => Promise<void> | void;
  act?: (f: Flow, action: string, d: Data) => Promise<void> | void;
};

export const FLOW_IDS: FlowId[] = ['menu', 'estimate', 'looks', 'plan', 'reminders', 'ready', 'payments', 'visit', 'home3d', 'callback'];
export const isFlow = (x: unknown): x is FlowId => typeof x === 'string' && (FLOW_IDS as string[]).includes(x);

// ---------- words and small helpers ----------

// DesignCafe names its tiers by what the home is for (its facts.json, tier_*)
const TIER_NAME: Record<Tier, string> = BRAND.id === 'designcafe'
  ? { essential: 'Essential', comfort: 'Premium', luxury: 'DC Signature' }
  : { essential: 'Essential', comfort: 'Comfort', luxury: 'Luxury' };
const BASE_LABEL: Record<FlowId, string> = {
  menu: 'What can you help with?',
  estimate: 'What will my home cost?',
  looks: 'Show me homes I might like',
  plan: 'When should I start?',
  reminders: 'Send my dates on WhatsApp',
  ready: 'Is my home ready?',
  payments: 'What do I pay, and when?',
  visit: 'Book a studio visit',
  home3d: 'See my home in 3D',
  callback: 'Ask a designer to call me',
};
const P = BRAND.person;
/** "a designer" or "an architect"; capitalised for the start of a sentence */
const aP = (cap = false) => `${cap ? 'A' : 'a'}${/^[aeiou]/.test(P) ? 'n' : ''} ${P}`;
const LABEL: Record<FlowId, string> = {
  ...BASE_LABEL,
  // DesignCafe's invitational register (src/brand.ts)
  ...(BRAND.id === 'designcafe' ? { estimate: 'Begin a brief', visit: 'Visit a studio', callback: 'Speak with a designer' } : {}),
};
/** Openers by persona: what each kind of customer usually wants first. */
const ORDER: Record<TypeId, FlowId[]> = {
  sprinter: ['plan', 'visit', 'ready', 'estimate', 'payments', 'home3d', 'looks'],
  saver: ['estimate', 'payments', 'plan', 'ready', 'visit', 'home3d', 'looks'],
  analyst: ['estimate', 'plan', 'home3d', 'payments', 'ready', 'visit', 'looks'],
  visionary: ['looks', 'home3d', 'visit', 'estimate', 'plan', 'payments', 'ready'],
};
const RUNG_FLOW: Record<string, FlowId> = { tier: 'estimate', looks: 'looks', plan: 'plan', ready: 'ready', estimate: 'estimate', reminders: 'reminders', payments: 'payments', visit: 'visit', floorplan: 'home3d' };
const READY_ASKED = ['walls', 'points', 'society', 'lift', 'utilities'];

const chips = (slot: string, pairs: [string, string, string[]?][]): Ask => ({ kind: 'chips', slot, options: pairs.map(([id, label, alias]) => ({ id, label, alias })) });
const post = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
export const bhkLabel = (n: number) => `${n === 4 ? '4+' : n}BHK`;
export const t12 = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h >= 12 ? 'pm' : 'am'}`; };
const inMonths = (n: number) => { const x = now(); x.setMonth(x.getMonth() + n); return isoDate(x); };
const BHK_OPTS: [string, string, string[]][] = [1, 2, 3, 4].map((n) => [String(n), n === 4 ? '4+ BHK' : `${n} BHK`, [`${n}bhk`, `${n} bhk`, String(n)]]);

export function roomsText(r: Rooms): string {
  const parts = [r.kitchen && 'kitchen', r.wardrobes && `${r.wardrobes} wardrobe${r.wardrobes > 1 ? 's' : ''}`, r.living && 'living and dining storage', r.vanities && `${r.vanities} vanit${r.vanities > 1 ? 'ies' : 'y'}`].filter(Boolean) as string[];
  return parts.length ? parts.join(', ') : 'no rooms yet';
}

/** The tier: what they said the home is for, else what their yeses to photos point to. */
export function tierOf(p: Profile): Tier | null {
  if (p.answers.purpose) return p.answers.purpose;
  return tierFromPicks(p);
}
function tierFromPicks(p: Profile): Tier | null {
  const yes = Object.values(p.answers.picks ?? {}).filter((x) => x.vote === 'yes');
  if (!yes.length) return null;
  const score = { essential: 0, comfort: 0, luxury: 0 } as Record<Tier, number>;
  yes.forEach((x) => score[x.tier]++);
  return (['luxury', 'comfort', 'essential'] as Tier[]).sort((a, b) => score[b] - score[a])[0];
}

/** What we know, in the customer's words. */
export function known(p: Profile): string[] {
  const a = p.answers, out: string[] = [];
  if (a.bhk) out.push(bhkLabel(a.bhk));
  const tier = tierOf(p);
  if (tier) out.push(`${TIER_NAME[tier]} tier`);
  if (a.rooms) out.push(roomsText(a.rooms).replace(/^./, (c) => c.toUpperCase()));
  if (a.moveIn) out.push(a.moveIn === 'asap' ? 'Moving in as soon as possible' : `Moving in ${shortDate(parseDate(a.moveIn)!)}`);
  if (a.keys) out.push(a.keys === 'have' ? 'Keys in hand' : `Keys on ${shortDate(parseDate(a.keys)!)}`);
  const liked = Object.values(a.picks ?? {}).filter((x) => x.vote === 'yes').length;
  if (liked) out.push(`${liked} design${liked > 1 ? 's' : ''} you liked`);
  if (a.ready && Object.keys(a.ready).length) out.push(`Home readiness: ${Object.values(a.ready).filter((v) => v === 'yes').length} of ${readinessRules.items.length} ready`);
  if (p.seen.visit && a.visit) out.push(`${a.visit.mode === 'studio' ? 'Studio visit' : 'Video session'} ${shortDate(parseDate(a.visit.day)!)}, ${t12(a.visit.time)}`);
  else if (a.visitBy) out.push(`Studio visit by ${shortDate(parseDate(a.visitBy)!)}`);
  if (p.seen.phone) out.push('Number shared');
  return out;
}

function bringList(p: Profile): string[] {
  const a = p.answers;
  const out = [a.bhk ? `The floor plan of your ${bhkLabel(a.bhk)}, or photos of each room with rough measurements` : 'Your floor plan, or photos of each room with rough measurements'];
  out.push('Whoever else is deciding, so choices get made in one visit');
  if (!a.rooms || a.rooms.kitchen) out.push('What you will keep in the kitchen: fridge size, hob, chimney, oven');
  if (a.civil) out.push('Notes on the walls or plumbing you want moved');
  if (a.ready && a.ready.society !== 'yes') out.push("Your society's rules for interior work, if you have them");
  return out;
}

function flowDone(p: Profile, id: FlowId): boolean {
  const a = p.answers;
  switch (id) {
    case 'estimate': return p.seen.estimate;
    case 'looks': return Object.keys(a.picks ?? {}).length >= 4;
    case 'plan': return Boolean(a.moveIn && a.keys);
    case 'reminders': return p.seen.reminders || !(a.moveIn && a.keys);
    case 'ready': return Boolean(p.seen.ready);
    case 'payments': return Boolean(p.seen.payments);
    case 'visit': return p.seen.visit;
    case 'home3d': return Boolean(p.seen.floorplan);
    default: return true;
  }
}

function labelFor(id: FlowId, p: Profile): string {
  const a = p.answers;
  if (id === 'estimate' && a.bhk) return `What will my ${bhkLabel(a.bhk)} cost?`;
  if (id === 'visit' && a.visitBy && !p.seen.visit) return `Book a studio visit, by ${shortDate(parseDate(a.visitBy)!)}`;
  return LABEL[id];
}

/** Chips for what to do next: the persona engine's next step first, then what fits this customer. */
export function suggestions(cur: FlowId | null, max = 3, lead: FlowId[] = []): Opt[] {
  const p = loadProfile(), b = blend(p, personaRules as PersonaRules);
  const n = nextStep(p, b, { path: typeof location !== 'undefined' ? location.pathname : '/', kind: '', widgets: [] }, flowRules as FlowRules);
  const order = [...lead, n ? RUNG_FLOW[n.rung.id] : null, ...ORDER[b.top]].filter(Boolean) as FlowId[];
  const out: Opt[] = [];
  for (const id of order) {
    if (id === cur || out.some((o) => o.id === id) || flowDone(p, id) || (id === 'payments' && !BRAND.payments)) continue;
    out.push({ id, label: labelFor(id, p) });
    if (out.length >= max) break;
  }
  return out;
}

function followUps(cur: FlowId, extra: Opt[] = [], lead = 'What next?', first: FlowId[] = []): Run {
  return { say: [lead], ask: { kind: 'chips', slot: 'next', options: [...suggestions(cur, 3, first), ...extra, { id: 'done', label: "That's all for now" }] } };
}

function sendPersona() {
  const p = loadProfile();
  if (!p.seen.phone) return;
  const a = p.answers;
  const readiness = Object.entries(a.ready ?? {}).map(([item, answer]) => ({ item, answer }));
  fetch('/api/persona', post({ moveIn: a.moveIn ?? null, keys: a.keys ?? null, readiness })).catch(() => {});
}

// ---------- the phone step, shared by every flow that needs it ----------

async function gate(f: Flow, reason: string): Promise<'ok' | 'no' | Run> {
  const g = (f.ctx.g ??= {});
  if (g.ok) return 'ok';
  if (g.no) return 'no';
  if (!g.checked) {
    g.checked = true;
    if (await gateStatus()) { g.ok = true; return 'ok'; }
  }
  if (g.phone) return { ask: { kind: 'code', slot: 'code', phone: g.phone } };
  const say = g.asked ? [] : [reason];
  g.asked = true;
  return { say, ask: { kind: 'phone', slot: 'phone' } };
}

async function applyGate(f: Flow, slot: 'phone' | 'code', v: any): Promise<Say[]> {
  const g = (f.ctx.g ??= {});
  if (slot === 'phone') {
    if (v === 'no') { g.no = true; return []; }
    const r = await startGate(String(v.phone ?? ''), Boolean(v.whatsapp), Boolean(v.consent));
    if (!r.ok) return [r.error ?? "That didn't go through. Try again."];
    g.phone = String(v.phone).replace(/\D/g, '').slice(-10);
    return [`I've sent a 4-digit code to +91 ${g.phone}.`];
  }
  if (v === 'change') { g.phone = null; return []; }
  const r = await verifyGate(g.phone, String(v));
  if (!r.ok) return [r.error ?? "That code didn't match. Check it and try again."];
  g.ok = true;
  g.phone = null;
  updateProfile((p) => { p.seen.phone = true; });
  track('ladder', { level: 4, via: 'phone', flow: f.id });
  if (Object.keys(loadProfile().answers.ready ?? {}).length) sendPersona();
  return ["Thanks, that's confirmed."];
}

// ---------- answers several flows share ----------

function common(f: Flow, slot: string, v: any): boolean {
  const c = f.ctx;
  switch (slot) {
    case 'bhk': {
      const n = Number(v), a = loadProfile().answers;
      setAnswers(!c.scope || c.scope === 'home' ? { bhk: n, rooms: a.bhk === n && a.rooms ? a.rooms : roomsFor('home', n) } : { bhk: n });
      return true;
    }
    case 'purpose': setAnswers({ purpose: v }); c.tier = undefined; return true;
    case 'moveIn': setAnswers({ moveIn: v === 'asap' ? 'asap' : /^m\d+$/.test(v) ? inMonths(Number(v.slice(1))) : v }); return true;
    case 'keys': setAnswers({ keys: v }); return true;
    case 'extras': setAnswers({ civil: v === 'civil' || v === 'both', loose: v === 'loose' || v === 'both' }); return true;
  }
  return false;
}

const askBhk = (q = 'How big is your home?'): Run => ({ say: [q], ask: chips('bhk', BHK_OPTS) });
const askPurpose = (): Run => ({ say: ['What is the home for?'], ask: chips('purpose', PURPOSES.map((o) => [o.id, o.label] as [string, string])) });
function askDates(p: Profile, lead?: string, first?: string): Run | null {
  const a = p.answers, min = isoDate(now());
  const keysQ: Run = { say: ['When do you get the keys?'], ask: { kind: 'date', slot: 'keys', label: 'Or the date you get them', min, options: [{ id: 'have', label: 'I have them', alias: ['have', 'got them', 'already'] }] } };
  if (first === 'keys' && !a.keys) return keysQ;
  if (!a.moveIn) return { say: [lead ?? 'When do you want to move in?'], ask: { kind: 'date', slot: 'moveIn', label: 'Or pick a date', min, options: [{ id: 'm3', label: 'In 3 months' }, { id: 'm4', label: 'In 4 months' }, { id: 'm6', label: 'In 6 months' }, { id: 'asap', label: 'As soon as I can', alias: ['asap', 'soon'] }] } };
  if (!a.keys) return keysQ;
  return null;
}

function roomsOf(f: Flow, p: Profile): Rooms {
  const a = p.answers, scope = f.ctx.scope;
  if (f.ctx.rooms) return f.ctx.rooms;
  if (scope && scope !== 'home') return roomsFor(scope, a.bhk!);
  return a.rooms ?? roomsFor('home', a.bhk!);
}

// ---------- the city and its studios ----------

/** Our city page for a locator city (Thane is on the Mumbai page), else the locator city itself. */
function cityKey(d: Data, citySlug: string): string {
  return Object.entries(d.cities ?? {}).find(([, c]) => c.members.includes(citySlug))?.[0] ?? citySlug;
}
function cityLabel(d: Data, key?: string): string | null {
  if (!key) return null;
  return d.cities?.[key]?.label ?? d.cityList?.find((c) => c.slug === key)?.name ?? null;
}
function studiosFor(d: Data, key?: string): NetStudio[] {
  if (!key || !d.studios) return [];
  const members = d.cities?.[key]?.members ?? [key];
  return d.studios.filter((s) => members.includes(s.citySlug));
}
/** The studio they picked, else the first in their city, else our HSR Layout studio. */
function studioOf(d: Data, p: Profile, id?: string): { id: string; name: string; address: string; map: string; days?: string[]; opens: string; closes: string; hours?: string } {
  const pick = d.studios?.find((s) => s.id === (id ?? p.answers.studio)) ?? studiosFor(d, p.answers.city)[0];
  if (pick && pick.opens && pick.closes) return { id: pick.id, name: pick.name, address: pick.address, map: pick.maps, days: pick.days, opens: pick.opens, closes: pick.closes, hours: pick.hours };
  return { id: d.studio.id, name: d.studio.name, address: d.studio.address, map: d.studio.map, opens: d.studio.opens, closes: d.studio.closes };
}

function planCard(plan: PlanResult, d: Data): Card {
  const st = studioOf(d, loadProfile());
  return { kind: 'plan', steps: plan.steps.map((s) => ({ id: s.id, date: isoDate(s.date), label: s.label, detail: s.detail })), studio: `${st.name}, ${st.address}` };
}

function planLead(plan: PlanResult): string {
  const visit = plan.steps.find((s) => s.id === 'visit')!;
  const by = visit.date.getTime() - now().getTime() > 6 * 86_400_000 ? `by ${shortDate(visit.date)}` : 'this week';
  if (plan.status === 'comfortable') return `You're on track, with about ${Math.max(1, Math.round(plan.slackDays! / 7))} weeks to spare. Visit a studio ${by}.`;
  if (plan.status === 'tight') return `It's tight, with ${plan.slackDays} day${plan.slackDays === 1 ? '' : 's'} to spare. Visit a studio ${by} at the latest, sooner if you can.`;
  if (plan.status === 'late') return `That date is too soon: ${plan.reason === 'keys' ? 'measuring and the final drawings need the keys first' : 'design, making and installing need more time'}. The earliest you could move in is ${shortDate(plan.earliestMoveIn)}, with this plan.`;
  return `Starting now, you could move in by ${shortDate(plan.steps[plan.steps.length - 1].date)}. Visit a studio ${by}.`;
}

// ---------- the flows ----------

const FLOWS: Record<FlowId, Def> = {
  menu: {
    async run(f) {
      const p = loadProfile(), k = known(p);
      const top = blend(p, personaRules as PersonaRules).top;
      if (k.length) {
        return { say: ['Welcome back. Here is what I remember about your home.', { kind: 'known', items: k }, 'What would you like to do?'], ask: { kind: 'chips', slot: 'next', options: [...suggestions(null, 4), { id: 'ask', label: 'Ask a question' }] } };
      }
      // Opened from the launcher: the page's own opening line and one-tap answers (lib/nudges.ts).
      const hello = f.ctx.hello as { line: string; chips: { label: string; flow: string; slot?: string; answer?: string; scope?: string; first?: string }[] } | undefined;
      if (hello?.chips?.length) {
        const go = (c: (typeof hello.chips)[number]) => `go:${c.flow}:${c.slot ?? ''}:${c.answer ?? ''}:${c.scope ?? ''}:${c.first ?? ''}`;
        return { say: [hello.line], ask: { kind: 'chips', slot: 'next', options: [...hello.chips.map((c) => ({ id: go(c), label: c.label })), { id: 'ask', label: 'Ask something else' }] } };
      }
      const opts = ORDER[top].filter((id) => id !== 'payments' || BRAND.payments).slice(0, 4).map((id) => ({ id, label: LABEL[id] }));
      return {
        say: [BRAND.id === 'designcafe' ? 'Hello. I can begin a brief with you, plan your dates, check your home is ready and set up a studio visit, right here. Where would you like to start?' : 'Hi. I can work out what your home will cost, plan your dates, check your home is ready and book a studio visit, right here. What would you like to do?'],
        ask: { kind: 'chips', slot: 'next', options: [...opts, { id: 'ask', label: 'Ask a question' }] },
      };
    },
  },

  estimate: {
    async run(f, d) {
      const c = f.ctx, p = loadProfile(), a = p.answers, say: Say[] = [];
      if (!c.started) {
        c.started = true;
        track('bot', { flow: 'estimate', action: 'start' });
        if (!c.quiet && !(a.bhk && tierOf(p))) say.push(BRAND.assistant.costStart);
      }
      if (!a.bhk) { const r = askBhk(c.scope === 'kitchen' ? 'How big is the home the kitchen is in?' : undefined); return { say: [...say, ...r.say!], ask: r.ask }; }
      const tier = c.tier ?? tierOf(p);
      if (!tier) { const r = askPurpose(); return { say: [...say, ...r.say!], ask: r.ask }; }
      if (c.editRooms) return { say: [...say, `Which rooms should the ${BRAND.estimates ? 'estimate' : 'brief'} cover?`], ask: { kind: 'rooms', slot: 'rooms', rooms: roomsOf(f, p) } };
      const rooms = roomsOf(f, p), info = d.tiers.find((t) => t.id === tier)!;
      const home = `${bhkLabel(a.bhk)}: ${roomsText(rooms)}`;
      if (!c.tierShown) {
        c.tierShown = true;
        // The published range for their city (from a city page or a studio they picked), else Bengaluru's
        const key = a.city && d.cities?.[a.city]?.published?.[String(a.bhk)] ? a.city : 'bengaluru';
        const ranges = d.cities?.[key]?.published ?? d.published;
        const where = d.cities?.[key]?.name ?? 'Bengaluru';
        const pub = (!c.scope || c.scope === 'home') && ranges?.[String(a.bhk)] ? `${BRAND.name}'s published range for a whole ${bhkLabel(a.bhk)} in ${where} is ${ranges[String(a.bhk)]}.` : undefined;
        say.push({ kind: 'tier', name: info.name, line: info.line, detail: info.detail, home, notIncluded: d.notIncluded.map((n) => n.split(':')[0].toLowerCase()), published: pub });
      }
      // A brand without a rate card stops at the published range: the designer prepares the proposal.
      if (!BRAND.estimates) {
        updateProfile((x) => { x.seen.estimate = true; });
        track('bot', { flow: 'estimate', action: 'finish', tier });
        const u = followUps('estimate', [{ id: 'x:rooms', label: 'Change the rooms' }], `Your ${P} turns this brief into a personalised design proposal for your home, from your floor plan. What next?`, ['visit', 'callback']);
        return { say: [...say, ...u.say!], ask: u.ask };
      }
      if (!c.numbers) {
        if (await gateStatus()) { c.numbers = 'yes'; (c.g ??= {}).ok = true; }
        else return { say: [...say, 'Want numbers for your rooms, next to homes like yours that we have designed? I need your mobile number once, and they show here straight away.'], ask: chips('numbers', [['yes', 'Show me the numbers', ['yes', 'numbers', 'show']], ['rooms', 'Change the rooms first'], ['no', 'Not now', ['no', 'later']]]) };
      }
      if (c.numbers === 'no') { c.numbers = undefined; const u = followUps('estimate', [], 'No problem. Ask for the numbers any time. What next?'); return { say: [...say, ...u.say!], ask: u.ask }; }
      const g = await gate(f, 'To show real numbers, I need your mobile number once. They show here as soon as you confirm the code.');
      if (g === 'no') { c.numbers = undefined; c.g = {}; const r = followUps('estimate'); return { say: [...say, 'No problem. Ask for the numbers any time.', ...r.say!], ask: r.ask }; }
      if (g !== 'ok') return { say: [...say, ...(g.say ?? [])], ask: g.ask };
      const r = await getEstimate({ bhk: a.bhk, rooms, tier });
      if (r === 'locked') {
        c.g = { checked: true };
        const again = await gate(f, 'I need your number again to show the numbers.');
        return typeof again === 'object' ? { say: [...say, ...(again.say ?? [])], ask: again.ask } : { say };
      }
      if ('error' in r) { const u = followUps('estimate'); return { say: [...say, r.error, ...u.say!], ask: u.ask }; }
      updateProfile((x) => { x.seen.estimate = true; });
      track('bot', { flow: 'estimate', action: 'finish', tier });
      say.push({ kind: 'estimate', data: r, home: bhkLabel(a.bhk), rooms: roomsText(rooms) });
      const u = followUps('estimate', [{ id: 'x:rooms', label: 'Change the rooms' }], 'Your designer turns this range into one quote once they have your floor plan. What next?', ['visit']);
      return { say: [...say, ...u.say!], ask: u.ask };
    },
    apply(f, slot, v) {
      const c = f.ctx;
      if (slot === 'numbers') { if (v === 'rooms') c.editRooms = true; else c.numbers = v; if (v === 'yes') (c.g ??= {}).asked = true; }
      if (slot === 'rooms') {
        c.editRooms = false;
        if (!c.scope || c.scope === 'home') setAnswers({ rooms: v }); else c.rooms = v;
      }
    },
    act(f, action) {
      if (action === 'rooms') f.ctx.editRooms = true;
    },
  },

  looks: {
    async run(f, d) {
      const c = f.ctx, p = loadProfile(), picks = p.answers.picks ?? {}, say: Say[] = [];
      if (!c.started) {
        c.started = true;
        track('bot', { flow: 'looks', action: 'start' });
        const fresh = !d.looks.some((l) => picks[l.id]) || c.from;
        if (fresh) say.push("Say yes or no to a few of our homes. No catalogue and no material names: I'll match a tier to what you like.");
      }
      const answered = d.looks.filter((l) => picks[l.id]).length;
      const next = d.looks.find((l) => !picks[l.id]);
      if (next && !c.stop) {
        c.current = next.id;
        const opts: [string, string, string[]?][] = [['yes', 'Yes, I like it', ['yes', 'like']], ['no', 'Not for me', ['no', 'nope']]];
        if (answered >= 4) opts.push(['stop', "That's enough"]);
        return { say: [...say, { kind: 'look', img: next.img, alt: next.alt, n: answered + 1, of: d.looks.length }, answered ? 'And this one?' : 'Would you want this in your home?'], ask: chips('look', opts) };
      }
      track('bot', { flow: 'looks', action: 'finish' });
      const tier = tierFromPicks(p);
      if (!tier) return { say: [...say, 'Nothing caught your eye, and that helps too. Tell me how you will use the home instead.'], next: { id: 'estimate', ctx: { quiet: true } } };
      const info = d.tiers.find((t) => t.id === tier)!;
      return { say: [...say, `Your yeses sit mostly in ${info.name}: ${info.line.toLowerCase()}.`], next: { id: 'estimate', ctx: { quiet: true, tier } } };
    },
    apply(f, slot, v, d) {
      if (slot !== 'look') return;
      if (v === 'stop') { f.ctx.stop = true; return; }
      const look = d.looks.find((l) => l.id === f.ctx.current);
      if (!look) return;
      updateProfile((p) => { p.answers.picks = { ...(p.answers.picks ?? {}), [look.id]: { tier: look.tier, vote: v === 'yes' ? 'yes' : 'no' } }; });
    },
  },

  plan: {
    async run(f, d) {
      const c = f.ctx, p = loadProfile(), a = p.answers, say: Say[] = [];
      if (!c.started) {
        c.started = true;
        track('bot', { flow: 'plan', action: 'start' });
        if (!a.moveIn) say.push("Let's plan your dates. I'll work back from when you want to move in.");
      }
      const dates = askDates(p, undefined, c.first);
      if (dates) return { say: [...say, ...dates.say!], ask: dates.ask };
      if (a.civil === undefined) return { say: [...say, 'Anything else in your plans?'], ask: chips('extras', [['civil', 'Moving walls or plumbing'], ['loose', 'Buying furniture from us too'], ['both', 'Both'], ['none', 'Neither', ['no', 'none', 'nothing']]]) };
      const plan = myPlan(p, d.durations)!;
      const visit = plan.steps.find((s) => s.id === 'visit');
      setAnswers({ visitBy: visit ? isoDate(visit.date) : undefined });
      say.push(planLead(plan), planCard(plan, d));
      if (!c.done) { c.done = true; track('bot', { flow: 'plan', action: 'finish', status: plan.status }); sendPersona(); }
      if (c.then) return { say, next: { id: c.then } };
      const u = followUps('plan', [{ id: 'x:redo', label: 'Change my dates' }], 'What next?', ['visit', 'reminders']);
      return { say: [...say, ...u.say!], ask: u.ask };
    },
    act(f, action) {
      if (action === 'redo') { setAnswers({ moveIn: undefined, keys: undefined, civil: undefined, loose: undefined, visitBy: undefined }); f.ctx.done = false; }
    },
  },

  reminders: {
    async run(f, d) {
      const c = f.ctx, p = loadProfile();
      const plan = myPlan(p, d.durations);
      if (!plan) return { say: ['First, your dates.'], next: { id: 'plan', ctx: { then: 'reminders' } } };
      const g = await gate(f, 'Where should we send them? Your mobile number, once.');
      if (g === 'no') { const u = followUps('reminders', [], 'No problem. Your dates stay on this device. What next?'); return u; }
      if (g !== 'ok') return g;
      if (!c.sent) {
        const r = await fetch('/api/plan-reminder', post({ page: location.pathname, plan: plan.steps.map((s) => ({ id: s.id, date: isoDate(s.date) })) }));
        if (r.status === 401) { c.g = { checked: true }; const again = await gate(f, 'I need your number again to send them.'); return typeof again === 'object' ? again : { say: [] }; }
        c.sent = true;
        updateProfile((x) => { x.seen.reminders = true; });
        track('bot', { flow: 'reminders', action: 'finish' });
      }
      return followUps('reminders', [], `Done. We will WhatsApp you these dates from ${d.phone}, and a reminder a week before your studio visit. What next?`);
    },
  },

  ready: {
    async run(f, d) {
      const c = f.ctx, p = loadProfile(), a = p.answers, say: Say[] = [];
      const ans = { ...(a.ready ?? {}) };
      const left = readinessRules.items.filter((i) => READY_ASKED.includes(i.id) && !ans[i.id]);
      if (!c.started) {
        c.started = true;
        track('bot', { flow: 'ready', action: 'start' });
        if (left.length) say.push(`${left.length} quick questions. I'll tell you what to sort out, and by when.`);
      }
      if (left.length) return { say: [...say, left[0].q], ask: chips(`ready:${left[0].id}`, [['yes', 'Yes', ['yes', 'done']], ['no', 'Not yet', ['no', 'not yet']], ['unsure', 'Not sure', ['not sure', 'unsure', 'dont know', 'maybe']]]) };
      if (a.keys && !ans.keys) { ans.keys = 'yes'; setAnswers({ ready: ans }); }
      if (c.send && !c.sent) {
        const g = await gate(f, 'Where should we send the list? Your mobile number, once.');
        if (g === 'no') { c.send = false; c.g = {}; return followUps('ready', [], 'No problem. The list stays here. What next?'); }
        if (g !== 'ok') return { say: [...say, ...(g.say ?? [])], ask: g.ask };
        await fetch('/api/plan-reminder', post({ page: location.pathname, checklist: readinessRules.items.filter((i) => ans[i.id] && ans[i.id] !== 'yes').map((i) => i.id) }));
        c.sent = true;
        sendPersona();
        return followUps('ready', [], `Done. We will WhatsApp you this list from ${d.phone}, with a reminder before each deadline. What next?`);
      }
      if (!c.shown) {
        c.shown = true;
        updateProfile((x) => { x.seen.ready = true; });
        track('bot', { flow: 'ready', action: 'finish' });
        sendPersona();
        const plan = myPlan(loadProfile(), d.durations);
        const due = (stage: string) => (plan ? isoDate(stage === 'measure' ? plan.marks.measure : plan.marks.siteReady) : null);
        const groups = Object.entries(readinessRules.stages).map(([key, st]) => ({
          label: st.label,
          due: due(key),
          items: readinessRules.items.filter((i) => i.stage === key && ans[i.id] && ans[i.id] !== 'yes').map((i) => ({ short: i.short, todo: i.todo.replace(/\bdesigner\b/g, P), why: i.why })),
        })).filter((g) => g.items.length);
        const todo = groups.reduce((n, g) => n + g.items.length, 0);
        say.push(todo ? `${todo} thing${todo > 1 ? 's' : ''} to sort out${plan ? ', with your deadlines' : ''}.` : `Your home looks ready. Your ${P} confirms it at the measurement visit.`);
        say.push({
          kind: 'todo', groups, ready: Object.values(ans).filter((v) => v === 'yes').length, asked: Object.keys(ans).length,
          rest: readinessRules.items.filter((i) => !READY_ASKED.includes(i.id) && i.id !== 'keys').map((i) => i.short), after: readinessRules.after,
        });
      }
      const extra: Opt[] = [];
      if (!myPlan(p, d.durations)) extra.push({ id: 'x:dates', label: 'Put deadlines on this list' });
      if (!c.sent) extra.push({ id: 'x:send', label: 'Send this list on WhatsApp' });
      const u = followUps('ready', extra);
      return { say: [...say, ...u.say!], ask: u.ask };
    },
    apply(f, slot, v) {
      if (!slot.startsWith('ready:')) return;
      const id = slot.slice(6);
      updateProfile((p) => { p.answers.ready = { ...(p.answers.ready ?? {}), [id]: v }; });
    },
    act(f, action) {
      if (action === 'send') f.ctx.send = true;
      if (action === 'dates') f.ctx.goto = { id: 'plan', ctx: { then: 'ready' } };
    },
  },

  payments: {
    async run(f, d) {
      const c = f.ctx, p = loadProfile(), a = p.answers, say: Say[] = [];
      // A brand that doesn't publish payment milestones: they come with the proposal
      if (!BRAND.payments) return followUps('payments', [], `Your payment milestones are set out in your proposal, and your ${P} walks you through them. What next?`, ['callback', 'visit']);
      if (!c.started) {
        c.started = true;
        track('bot', { flow: 'payments', action: 'start' });
        say.push('You pay in four parts, each tied to a step of your home.');
      }
      const dates = askDates(p, 'They follow your dates. When do you want to move in?');
      if (dates) return { say: [...say, ...dates.say!], ask: dates.ask };
      const plan = myPlan(p, d.durations)!, m = plan.marks;
      const when = [m.book, m.designPay, m.signOff, m.dispatch];
      const rows = (amounts?: number[]) => d.shares.map((s, i) => ({ ...s, date: isoDate(when[i]), amount: amounts?.[i] ?? null }));
      const note = `Dates follow your plan: ${plan.status === 'late' ? `the earliest move-in is ${shortDate(plan.earliestMoveIn)}` : `move in ${shortDate(plan.steps[plan.steps.length - 1].date)}`}.`;
      // With the number shared and the home known, go straight to rupees; otherwise shares first.
      if (c.amounts === undefined && !c.shown && a.bhk && tierOf(p) && (await gateStatus())) { c.amounts = 'yes'; c.shown = true; (c.g ??= {}).ok = true; }
      updateProfile((x) => { x.seen.payments = true; });
      if (!c.shown) {
        c.shown = true;
        say.push({ kind: 'payments', rows: rows(), note });
      }
      // A brand without personal estimates (src/brand.ts): the rupee amounts come with the proposal
      if (!BRAND.estimates) { const u = followUps('payments', [], `Your ${P} gives you the amounts in your design proposal. What next?`, ['visit', 'callback']); return { say: [...say, ...u.say!], ask: u.ask }; }
      if (c.amounts === undefined) return { say: [...say, 'Want the amounts in rupees? I need your mobile number once.'], ask: chips('amounts', [['yes', 'Show me the amounts', ['yes', 'rupees', 'amounts']], ['no', 'Not now', ['no', 'later']]]) };
      if (c.amounts === 'yes' && !c.priced) {
        if (!a.bhk) { const r = askBhk(); return { say: [...say, ...r.say!], ask: r.ask }; }
        const tier = tierOf(p);
        if (!tier) { const r = askPurpose(); return { say: [...say, ...r.say!], ask: r.ask }; }
        const g = await gate(f, 'To show rupees, I need your mobile number once.');
        if (g === 'no') { c.amounts = 'no'; }
        else if (g !== 'ok') return { say: [...say, ...(g.say ?? [])], ask: g.ask };
        else {
          const r = await getEstimate({ bhk: a.bhk, rooms: a.rooms ?? roomsFor('home', a.bhk), tier });
          if (r === 'locked') { c.g = { checked: true }; const again = await gate(f, 'I need your number again to show the amounts.'); return typeof again === 'object' ? { say: [...say, ...(again.say ?? [])], ask: again.ask } : { say }; }
          if (!('error' in r)) {
            c.priced = true;
            track('bot', { flow: 'payments', action: 'finish' });
            say.push({ kind: 'payments', rows: rows(r.schedule.map((s) => s.amount)), note: `${note} Amounts are for the made-to-measure units in your ${TIER_NAME[r.tier]} estimate, including ${r.gst}% GST and our design fee, from the middle of your range.` });
          }
        }
      }
      const u = followUps('payments');
      return { say: [...say, ...u.say!], ask: u.ask };
    },
    apply(f, slot, v) {
      if (slot === 'amounts') { f.ctx.amounts = v; if (v === 'yes') (f.ctx.g ??= {}).asked = true; }
    },
  },

  visit: {
    async run(f, d) {
      const c = f.ctx, p = loadProfile(), a = p.answers, say: Say[] = [];
      const s = studioOf(d, p, c.studio);
      if (p.seen.visit && a.visit && !c.change) {
        if (!c.shownBooked) {
          c.shownBooked = true;
          say.push("You're booked.", visitCard(p, d));
        }
        const u = followUps('visit', [{ id: 'x:change', label: 'Pick another day' }]);
        return { say: [...say, ...u.say!], ask: u.ask };
      }
      if (!c.started) {
        c.started = true;
        track('bot', { flow: 'visit', action: 'start' });
        say.push(known(p).length ? `Let's book your visit. Your ${P} will already know what you've told me.` : "Let's book your visit.");
      }
      if (!c.mode && d.studios?.length) {
        // Which city, then which of its studios (or a video call)
        const list = c.pickCity ? [] : studiosFor(d, a.city);
        if (!list.length) {
          const all = c.allCities || c.pickCity === 'all';
          const cities = all ? [...(d.cityList ?? [])].sort((x, y) => x.name.localeCompare(y.name)) : (d.cityList ?? []).slice(0, 8);
          return {
            say: [...say, all ? 'Which city? We have studios in all of these.' : `Which city is your home in? We have ${d.studios.length} studios in ${d.cityList?.length ?? 0} cities.`],
            ask: { kind: 'chips', slot: 'city', options: [...cities.map((x) => ({ id: x.slug, label: x.name, alias: [x.slug.replace(/-/g, ' ')] })), ...(all ? [] : [{ id: 'other', label: 'Another city' }]), { id: 'video', label: 'A video call instead', alias: ['video', 'call', 'online'] }] },
          };
        }
        const where = cityLabel(d, a.city);
        return {
          say: [...say, list.length > 1 ? `Which of our ${list.length} studios in ${where} suits you?` : `Our studio in ${where} is ${list[0].name}. Meet there, or on a video call?`],
          ask: { kind: 'chips', slot: 'mode', options: [...list.map((x) => ({ id: `studio:${x.id}`, label: x.area, alias: [x.area.toLowerCase(), x.name.toLowerCase()] })), { id: 'video', label: 'On a video call', alias: ['video', 'call', 'online'] }, { id: 'x:city', label: 'Another city' }] },
        };
      }
      if (!c.mode) return { say: [...say, 'Where would you like to meet?'], ask: chips('mode', [['studio', `At ${s.name}`, ['studio', 'hsr', 'visit']], ['video', 'On a video call', ['video', 'call', 'online']]]) };
      if (!c.day) {
        const by = a.visitBy ? parseDate(a.visitBy) : null;
        // The next seven days the studio is open (a video call, any day)
        const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const days: Date[] = [];
        for (let i = 1; days.length < 7 && i < 15; i++) { const x = now(); x.setDate(x.getDate() + i); x.setHours(12, 0, 0, 0); if (c.mode !== 'studio' || !s.days || s.days.includes(DAY[x.getDay()])) days.push(x); }
        const lead = c.mode === 'studio' && s.days && s.days.length < 7 ? `${s.name} is ${s.hours?.replace(/^Closed/, 'closed') ?? 'closed one day a week'}. ` : '';
        return { say: [...say, lead + (by && by > now() ? `Your plan says visit by ${shortDate(by)}. Which day suits you?` : 'Which day suits you?')], ask: { kind: 'chips', slot: 'day', options: days.map((x) => ({ id: isoDate(x), label: shortDate(x) })) } };
      }
      if (!c.time) {
        const [oh, om] = s.opens.split(':').map(Number), [ch, cm] = s.closes.split(':').map(Number);
        const times: string[] = [];
        for (let t = oh * 60 + om; t + 90 <= ch * 60 + cm; t += 90) times.push(`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`);
        return { say: [...say, 'What time?'], ask: { kind: 'chips', slot: 'time', options: times.map((t) => ({ id: t, label: t12(t) })) } };
      }
      if (!c.people) return { say: [...say, 'Who is coming?'], ask: chips('people', [['1', 'Just me'], ['2', 'Two of us'], ['3', 'Three or more']]) };
      const g = await gate(f, 'Where should we confirm it? Your mobile number, once.');
      if (g === 'no') {
        c.g = {};
        const u = followUps('visit', [{ id: 'x:retry', label: 'Share my number and book' }], `Without a number we can't hold a slot. You can also call ${d.phone}, or walk in to ${s.name}: ${(s.hours ?? `open every day, ${t12(s.opens)} to ${t12(s.closes)}`).replace(/^Open/, 'open').replace(/^Closed/, 'closed')}.`);
        return { say: [...say, ...u.say!], ask: u.ask };
      }
      if (g !== 'ok') return { say: [...say, ...(g.say ?? [])], ask: g.ask };
      const r = await book({ mode: c.mode, day: c.day, studio: c.mode === 'studio' ? s.id : undefined, context: { time: c.time, people: Number(c.people) } });
      if (!r.ok) {
        c.g = { checked: true };
        const again = await gate(f, 'I need your number again to hold the slot.');
        return typeof again === 'object' ? { say: [...say, ...(again.say ?? [])], ask: again.ask } : { say: [...say, "That didn't go through. Try again?"], ask: chips('next', [['x:retry', 'Try again']]) };
      }
      setAnswers({ visit: { mode: c.mode, day: c.day, time: c.time, people: Number(c.people) }, ...(c.mode === 'studio' ? { studio: s.id } : {}) });
      updateProfile((x) => { x.seen.visit = true; });
      track('ladder', { level: 6, via: 'assistant' });
      track('bot', { flow: 'visit', action: 'finish', mode: c.mode });
      c.change = false;
      c.shownBooked = true;
      const u = followUps('visit');
      return { say: [...say, `Booked: ${shortDate(parseDate(c.day)!)}, ${t12(c.time)}.`, visitCard(loadProfile(), d), ...u.say!], ask: u.ask };
    },
    apply(f, slot, v, d) {
      const c = f.ctx;
      // A studio, from the list here or "Book a visit here" on a city page
      const pickStudio = (id: string) => {
        const st = d?.studios?.find((x) => x.id === id);
        c.mode = 'studio'; c.studio = id; c.pickCity = false;
        setAnswers({ studio: id, ...(st && d ? { city: cityKey(d, st.citySlug) } : {}) });
      };
      if (slot === 'studio') return pickStudio(String(v));
      // "Another city", offered alongside the studios
      if (slot === 'mode' && v === 'x:city') { Object.assign(c, { mode: null, studio: null, pickCity: true }); return; }
      if (slot === 'mode' && typeof v === 'string' && v.startsWith('studio:')) return pickStudio(v.slice(7));
      if (slot === 'city') {
        if (v === 'video') { c.mode = 'video'; return; }
        if (v === 'other') { c.allCities = true; c.pickCity = 'all'; return; }
        c.pickCity = false; c.allCities = false;
        setAnswers({ city: d ? cityKey(d, String(v)) : String(v) });
        return;
      }
      if (['mode', 'day', 'time', 'people'].includes(slot)) c[slot] = v;
    },
    act(f, action) {
      if (action === 'change') { Object.assign(f.ctx, { change: true, mode: null, studio: null, day: null, time: null, people: null, shownBooked: false }); }
      if (action === 'city') { Object.assign(f.ctx, { mode: null, studio: null, pickCity: true }); }
      if (action === 'retry') f.ctx.g = {};
    },
  },

  home3d: {
    async run(f, d) {
      const c = f.ctx, say: Say[] = [];
      if (!c.started) {
        c.started = true;
        track('bot', { flow: 'home3d', action: 'start' });
        if (!c.plan) say.push(`Upload your builder's floor plan and I'll show you your home in 3D, with every room, door and window. Or try one of the plans our ${P}s have already traced.`);
      }
      if (c.unknown) {
        c.unknown = false;
        c.question = 'Please trace my floor plan and show me my home in 3D';
        track('bot', { flow: 'home3d', action: 'not-traced' });
        return {
          say: [...say, `I can only show a plan in 3D once our ${P}s have traced it, so it starts from your real home. That one isn't traced yet. ${aP(true)} can trace it and walk you through it, at the studio or on a video call.`],
          ask: { kind: 'chips', slot: 'next', options: [{ id: 'callback', label: `Ask ${aP()} to trace mine` }, { id: 'x:sample', label: 'Try one of your traced plans' }, ...suggestions('home3d', 2, ['visit']), { id: 'done', label: "That's all for now" }] },
        };
      }
      if (!c.plan) return { say: [...say, 'Which floor plan?'], ask: { kind: 'upload', slot: 'plan', plans: d.plans.map((p) => ({ id: p.id, name: p.name, img: p.img })) } };
      const p = d.plans.find((x) => x.id === c.plan);
      if (!p) { c.plan = null; return { say: [...say, "I couldn't open that plan. Try another?"], ask: { kind: 'upload', slot: 'plan', plans: d.plans.map((x) => ({ id: x.id, name: x.name, img: x.img })) } }; }
      if (!c.shown) {
        c.shown = true;
        // Their own plan tells us the home's size; one of our sample plans does not.
        updateProfile((x) => {
          x.seen.floorplan = true;
          x.answers.floorplan = p.id;
          if (c.mine && p.bhk) { const n = Math.min(4, p.bhk); if (x.answers.bhk !== n) { x.answers.bhk = n; x.answers.rooms = roomsFor('home', n); } }
        });
        track('bot', { flow: 'home3d', action: 'finish', plan: p.id });
        // what their tier pays for on this plan, as our designers laid it out, when we have one
        // The designs on a plan are SpaceCraft's, made on HomeLane's catalogue: shown only on a brand that prices from it
        // (the one with estimates), and named by the brand's own tier name
        const tier = tierOf(loadProfile());
        const design = BRAND.estimates ? (p.designs ?? []).find((x) => x.tier === tier) ?? (p.designs ?? [])[0] ?? null : null;
        const tierName = design ? d.tiers.find((t) => t.id === design.tier)?.name ?? design.tier[0].toUpperCase() + design.tier.slice(1) : '';
        say.push(
          (c.mine ? `That's ${p.name}, one our ${P}s have traced. Here it is in 3D: drag to turn it, scroll or pinch to zoom.` : `Here is ${p.name} in 3D. Drag to turn it, scroll or pinch to zoom.`) +
            (design ? ` Under it, what ${tierName} looks like on this plan, with every unit in place.` : ''),
          { kind: 'dollhouse', plan: p.id, name: p.name, rooms: p.rooms, doors: p.doors, windows: p.windows, design }
        );
      }
      const u = followUps('home3d', [{ id: 'x:another', label: 'Try another plan' }], `${aP(true)} can design your home on this plan with you, at the studio or on a video call. What next?`, ['visit', 'estimate']);
      return { say: [...say, ...u.say!], ask: u.ask };
    },
    apply(f, slot, v, d) {
      if (slot !== 'plan') return;
      // A plan picked from ours, or an uploaded file: opens only if it is one of our traced plans.
      const hit = typeof v === 'string' ? d.plans.find((p) => p.id === v) : d.plans.find((p) => p.sha.includes(String(v?.sha ?? '')));
      if (hit) { f.ctx.plan = hit.id; f.ctx.shown = false; f.ctx.mine = typeof v !== 'string'; } else f.ctx.unknown = true;
    },
    act(f, action) {
      if (action === 'sample' || action === 'another') { f.ctx.plan = null; f.ctx.unknown = false; f.ctx.shown = false; }
    },
  },

  callback: {
    async run(f, d) {
      const c = f.ctx;
      const g = await gate(f, `What number should the ${P} call? Your mobile number, once.`);
      if (g === 'no') return followUps('callback', [], `No problem. You can also call us on ${d.phone}. What next?`);
      if (g !== 'ok') return g;
      if (!c.sent) {
        await fetch('/api/callback', post({ page: location.pathname, question: c.question ?? '' }));
        c.sent = true;
        track('bot', { flow: 'callback', action: 'finish' });
      }
      return followUps('callback', [], `Done. ${aP(true)} will call you from ${d.phone} about it. What next?`);
    },
  },
};

function visitCard(p: Profile, d: Data): Card {
  const v = p.answers.visit!;
  const st = studioOf(d, p);
  return {
    kind: 'visit', mode: v.mode, day: v.day, time: v.time,
    studio: { name: st.name, address: st.address, map: st.map },
    phone: d.phone, known: known(p).filter((k) => !/^(Studio visit|Video session|Number shared)/.test(k)), bring: bringList(p),
  };
}

// ---------- driving the conversation ----------

async function go(f: Flow, d: Data, say: Say[] = []): Promise<Turn> {
  for (let hop = 0; hop < 6; hop++) {
    if (f.ctx.goto) { const g = f.ctx.goto; f.ctx.goto = null; f = { id: g.id, ctx: g.ctx ?? {} }; continue; }
    const r = await FLOWS[f.id].run(f, d);
    say.push(...(r.say ?? []));
    if (r.next) { f = { id: r.next.id, ctx: r.next.ctx ?? {} }; continue; }
    return { say, flow: r.end ? null : f, ask: r.ask ?? null, focus: r.focus };
  }
  return { say, flow: null, ask: null };
}

export function start(id: FlowId, d: Data, ctx: Record<string, any> = {}): Promise<Turn> {
  return go({ id, ctx }, d);
}

export async function answer(f: Flow, slot: string, value: any, d: Data): Promise<Turn> {
  track('bot', { flow: f.id, action: 'answer', slot: slot.split(':')[0] });
  if (slot === 'next') {
    if (value === 'done') return { say: ["Good. I'm here whenever you need me. Your answers stay on this device."], flow: null, ask: null };
    if (value === 'ask') return { say: ['Go ahead, type your question below.'], flow: null, ask: null, focus: true };
    if (value === 'resume' && f.ctx.paused) return go(f.ctx.paused, d);
    if (value === 'callback') return go({ id: 'callback', ctx: { question: f.ctx.question ?? '' } }, d);
    // A page's one-tap answer from the greeting: open that tool with the answer given.
    if (typeof value === 'string' && value.startsWith('go:')) {
      const [, flow, s2, ans, scope, first] = value.split(':');
      if (isFlow(flow)) {
        const ctx = { ...(scope ? { scope } : {}), ...(first ? { first } : {}) };
        return s2 && ans ? answer({ id: flow, ctx }, s2, ans, d) : go({ id: flow, ctx }, d);
      }
    }
    if (typeof value === 'string' && value.startsWith('x:')) { await FLOWS[f.id].act?.(f, value.slice(2), d); return go(f, d); }
    if (isFlow(value)) return go({ id: value, ctx: {} }, d);
  }
  const say: Say[] = [];
  if (slot === 'phone' || slot === 'code') say.push(...(await applyGate(f, slot, value)));
  else if (!common(f, slot, value)) await FLOWS[f.id].apply?.(f, slot, value, d);
  return go(f, d, say);
}

// ---------- typed questions ----------

const STOP = new Set('the and for are does did can could will would should our your you this that what when how much many with from have has get any about into need want there their them they its was were been being also just than then very more most some'.split(' '));
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(ies)$/, 'y').replace(/s$/, ''));
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+ ]/g, ' ').replace(/\s+/g, ' ').trim();

/** A typed reply that matches one of the options on screen. */
export function matchOption(text: string, options: Opt[]): Opt | null {
  const t = norm(text);
  for (const o of options) if ([o.label, ...(o.alias ?? [])].some((x) => norm(x) === t)) return o;
  for (const o of options) if ([o.label, ...(o.alias ?? [])].some((x) => norm(x).length > 3 && t.includes(norm(x)))) return o;
  return null;
}

const INTENTS: [FlowId, RegExp][] = [
  ['callback', /\b(call me|call back|callback|talk to|speak to|human|real person|agent)\b/],
  ['visit', /\b(visit|studio|experience cent|showroom|appointment|meet)\b/],
  ['payments', /\b(pay|paying|payment|payments|instal+ments?|advance|emi|booking amount)\b/],
  ['ready', /\b(ready|readiness|prepare|checklist|society|lift)\b/],
  ['estimate', /\b(cost|costs|price|prices|pricing|budget|estimate|how much|quote|lakh|lakhs|rupees|expensive|cheap|afford)\b|₹/],
  ['plan', /\b(when|how long|timeline|move in|move-in|moving|weeks|schedule|keys|start)\b/],
  ['home3d', /\b(3d|3-d|floor ?plans?|dollhouse|layout of my (home|flat|house))\b/],
  ['looks', /\b(looks?|styles?|photos|pictures|inspiration|ideas)\b/],
];

/** Asking us to do something, rather than asking about it: start that conversation straight away. */
const ACTIONS: [FlowId, RegExp][] = [
  ['visit', /\b(book|schedule|reserve|arrange)\b.{0,30}\b(visit|studio|session|meeting|appointment|call|slot)\b|\bbook (a|my|me)\b/],
  ['estimate', /\b(get|give|show|see|want|need|send|calculate|work out)\b.{0,25}\b(estimate|numbers|prices?|quote|cost)\b/],
  ['plan', /\b(plan|work out|calculate)\b.{0,25}\b(dates?|move|timeline|schedule)\b/],
  ['ready', /\bcheck\b.{0,25}\b(home|house|flat|ready)\b/],
  ['payments', /\b(payment|pay) (dates|calendar|schedule|plan)\b/],
  ['home3d', /\b(upload|show|see|view|build)\b.{0,25}\b(floor ?plan|3d|3-d)\b/],
  ['looks', /\b(show|see)\b.{0,20}\b(designs|homes|kitchens|wardrobes|photos)\b/],
];

export function actionOf(text: string): FlowId | null {
  const t = text.toLowerCase();
  for (const [id, re] of ACTIONS) if (re.test(t)) return id;
  return null;
}

export function intentOf(text: string): FlowId | null {
  const t = text.toLowerCase();
  for (const [id, re] of INTENTS) if (re.test(t)) return id;
  return null;
}

/** The closest question our pages already answer, in our own published words. */
export function bestAnswer(text: string, qa: Data['qa']) {
  const q = [...new Set(words(text))];
  if (!q.length) return null;
  let best: { item: Data['qa'][number]; score: number; inQ: number } | null = null;
  for (const item of qa) {
    const qw = new Set(words(item.q)), aw = new Set(words(item.a));
    const inQ = q.filter((w) => qw.has(w)).length, inA = q.filter((w) => !qw.has(w) && aw.has(w)).length;
    const score = (inQ * 2 + inA) / (2 * q.length);
    if (!best || score > best.score) best = { item, score, inQ };
  }
  return best && best.score >= 0.5 && best.inQ >= 1 ? best.item : null;
}

export async function typed(text: string, cur: { flow: Flow | null; ask: Ask | null }, d: Data): Promise<Turn> {
  const { flow, ask } = cur;
  if (flow && ask && (ask.kind === 'chips' || ask.kind === 'date')) {
    const o = matchOption(text, ask.options);
    if (o) return answer(flow, ask.slot, o.id, d);
  }
  if (flow && ask?.kind === 'upload') {
    const o = matchOption(text, ask.plans.map((p) => ({ id: p.id, label: p.name, alias: [p.name.split(',')[0]] })));
    if (o) return answer(flow, ask.slot, o.id, d);
  }
  const bhk = text.match(/\b([1-4])\s*-?\s*bhk\b/i);
  if (flow && ask?.slot === 'bhk' && bhk) return answer(flow, 'bhk', bhk[1], d);
  track('bot', { flow: flow?.id ?? null, action: 'typed' });

  const act = actionOf(text);
  if (act) {
    if (bhk && act === 'estimate') setAnswers({ bhk: Number(bhk[1]), rooms: roomsFor('home', Number(bhk[1])) });
    return go({ id: act, ctx: {} }, d);
  }
  const intent = intentOf(text);
  const hit = bestAnswer(text, d.qa);
  const paused = flow && ask && ask.slot !== 'next' && flow.id !== 'menu' ? flow : null;
  const back: Opt[] = paused ? [{ id: 'resume', label: `Carry on: ${LABEL[paused.id].replace(/\?$/, '')}` }] : [];
  if (hit) {
    track('bot', { action: 'answered', q: text.slice(0, 200), matched: hit.q.slice(0, 120) });
    const opts: Opt[] = [...back];
    if (intent && intent !== paused?.id && intent !== 'callback') opts.push({ id: intent, label: labelFor(intent, loadProfile()) });
    opts.push({ id: 'callback', label: LABEL.callback }, { id: 'done', label: 'That answers it' });
    return { say: [{ kind: 'answer', ...hit }], flow: { id: 'menu', ctx: { paused, question: text } }, ask: { kind: 'chips', slot: 'next', options: opts } };
  }
  if (intent && intent !== 'callback') {
    if (bhk && intent === 'estimate') setAnswers({ bhk: Number(bhk[1]), rooms: roomsFor('home', Number(bhk[1])) });
    return go({ id: intent, ctx: {} }, d);
  }
  if (intent === 'callback') return go({ id: 'callback', ctx: { question: text } }, d);
  // Not one our pages answer word for word: Claude answers it from what we have published and approved, when a key is
  // set on the server (src/server/ask.ts); otherwise, or when it can't, the designer's call as before.
  const ai = await askAI(text);
  if (ai) {
    track('bot', { action: 'answered-ai', q: text.slice(0, 200), source: ai.path || 'facts' });
    return {
      say: [{ kind: 'answer', q: text, a: ai.a, path: ai.path, title: ai.title }],
      flow: { id: 'menu', ctx: { paused, question: text } },
      ask: { kind: 'chips', slot: 'next', options: [...back, { id: 'callback', label: LABEL.callback }, { id: 'done', label: 'That answers it' }] },
    };
  }
  // Logged for /internal: questions our pages don't answer yet are the content backlog.
  track('bot', { action: 'unanswered', q: text.slice(0, 200) });
  return {
    say: [`I don't have a written answer to that yet. ${aP(true)} can call you back with one.`],
    flow: { id: 'menu', ctx: { paused, question: text } },
    ask: { kind: 'chips', slot: 'next', options: [{ id: 'callback', label: LABEL.callback }, ...back, { id: 'menu', label: 'What can you help with?' }] },
  };
}

/** The words for a reply the customer gave by tapping, as it shows in the conversation. */
export function echo(ask: Ask, value: any): string {
  if (ask.kind === 'chips' || ask.kind === 'date') {
    const o = ask.options.find((x) => x.id === value);
    if (o) return o.label;
    const dt = parseDate(String(value));
    return dt ? shortDate(dt) : String(value);
  }
  if (ask.kind === 'phone') return value === 'no' ? 'Not now' : `+91 ${String(value.phone).replace(/\D/g, '').slice(-10)}`;
  if (ask.kind === 'code') return value === 'change' ? 'Change number' : '••••';
  if (ask.kind === 'rooms') return roomsText(value).replace(/^./, (c) => c.toUpperCase());
  if (ask.kind === 'upload') return typeof value === 'string' ? (ask.plans.find((p) => p.id === value)?.name ?? value) : `Uploaded ${value?.name ?? 'a floor plan'}`;
  return String(value);
}

export { TIER_NAME };

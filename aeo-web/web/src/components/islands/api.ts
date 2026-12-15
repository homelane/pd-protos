// Browser-side calls to the gate and estimate endpoints. No price data lives
// in the browser bundle; it arrives from /api/estimate after the gate.
import { blend, toSpaceCraftBrief, type PersonaRules } from '../../lib/engine';
import { loadProfile } from '../../lib/profile';
import personaRules from '../../lib/rules/persona.json';

export type Tier = 'essential' | 'comfort' | 'luxury';
export type Rooms = { kitchen: boolean; wardrobes: number; living: boolean; vanities: number };
export type TierInfo = { id: string; name: string; line: string; detail: string[] };
export type Estimate = {
  tier: Tier;
  byTier: Record<Tier, { lo: number; hi: number }>;
  split: { room: string; qty: number; lo: number; hi: number }[];
  schedule: { step: string; share: number; amount: number }[];
  basis: number;
  similar: { id: string; bhk: number; sqft: number; tier: string; brief: string; rooms: string[]; unitCount: number; units: number; full: number; image: string }[];
  gst: number;
};

const json = (body: unknown) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export function source() {
  const params = new URLSearchParams(location.search);
  const utm: Record<string, string> = {};
  for (const [k, v] of params) if (k.startsWith('utm_')) utm[k] = v;
  return { page: location.pathname, referrer: document.referrer, utm };
}

export async function gateStatus(): Promise<boolean> {
  try {
    const r = await fetch('/api/gate/status', { cache: 'no-store' });
    return (await r.json()).unlocked === true;
  } catch {
    return false;
  }
}

export async function startGate(phone: string, whatsapp: boolean, consent: boolean) {
  // The home profile goes with the lead as a SpaceCraft brief, so the designer starts from it.
  const p = loadProfile();
  const brief = toSpaceCraftBrief(p, blend(p, personaRules as PersonaRules));
  const r = await fetch('/api/gate/start', json({ phone, whatsapp, consent, brief, ...source() }));
  return (await r.json()) as { ok: boolean; error?: string };
}

export async function verifyGate(phone: string, code: string) {
  const r = await fetch('/api/gate/verify', json({ phone, code, page: location.pathname }));
  const out = (await r.json()) as { ok: boolean; error?: string };
  if (out.ok) sharePlan().catch(() => null); // a plan shared before the number was confirmed goes now
  return out;
}

// The floor plan the customer uploads in the assistant: kept on this page, and sent with their home once their
// number is confirmed, so their designer starts from it.
let pendingPlan: File | null = null;
export function stashPlan(file: File) {
  pendingPlan = file;
  sharePlan().catch(() => null);
}
export async function sharePlan(): Promise<boolean> {
  const file = pendingPlan;
  if (!file || !(await gateStatus())) return false;
  const buf = new Uint8Array(await file.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  const r = await fetch('/api/plan', json({ name: file.name, mime: file.type || 'image/jpeg', data: btoa(bin) }));
  const ok = r.ok && (await r.json()).ok === true;
  if (ok) pendingPlan = null;
  return ok;
}

/** A typed question our pages don't answer word for word, answered in our own words by Claude (when a key is set). */
export async function askAI(q: string): Promise<{ a: string; path: string; title: string } | null> {
  try {
    const r = await fetch('/api/ask', json({ q }));
    const out = await r.json();
    return out.ok ? { a: out.a, path: out.path, title: out.title } : null;
  } catch {
    return null;
  }
}

export async function forgetGate() {
  await fetch('/api/gate/status', { method: 'DELETE' });
}

export async function getEstimate(input: { bhk: number; rooms: Rooms; tier: Tier }): Promise<Estimate | 'locked' | { error: string }> {
  const r = await fetch('/api/estimate', json(input));
  if (r.status === 401) return 'locked';
  return r.json();
}

export async function book(body: { mode: 'studio' | 'video'; day: string; studio?: string; context?: unknown }) {
  const r = await fetch('/api/book', json({ ...body, page: location.pathname }));
  return (await r.json()) as { ok: boolean };
}

export const roomsFor = (scope: 'home' | 'kitchen' | 'wardrobe', bhk: number): Rooms =>
  scope === 'kitchen'
    ? { kitchen: true, wardrobes: 0, living: false, vanities: 0 }
    : scope === 'wardrobe'
      ? { kitchen: false, wardrobes: bhk, living: false, vanities: 0 }
      : { kitchen: true, wardrobes: bhk, living: true, vanities: Math.min(bhk, 2) };

export const PURPOSES: { id: Tier; label: string }[] = [
  { id: 'essential', label: 'I will rent it out' },
  { id: 'comfort', label: 'We will live in it, practical first' },
  { id: 'luxury', label: 'It should feel special' },
];

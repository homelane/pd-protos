// Roster's ledger. When it runs (the sandbox, :5280), a confirmed number becomes a home there under the next
// free test ID, and the estimate and the visit follow it as events, written by the website. When it does not,
// nothing changes for the website. ROSTER_LEDGER=off turns it off; ROSTER_LEDGER=<url> points elsewhere.
// Off on Vercel: the Homebook sandbox lives on this Mac.
const LEDGER = process.env.ROSTER_LEDGER ?? (typeof __DEPLOY__ !== 'undefined' && __DEPLOY__ === 'vercel' ? 'off' : 'http://127.0.0.1:5280');
const ON = LEDGER !== 'off';
type Lead = { brief?: unknown; whatsapp?: boolean; ai?: string | null; page?: string };
const pending = new Map<string, Lead>();
const lastEstimate = new Map<string, string>();

async function call(path: string, body?: unknown, ms = 1500): Promise<any> {
  if (!ON) return null;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(`${LEDGER}${path}`, body === undefined ? { signal: ctl.signal } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
    return await r.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** False only when the ledger answers and has no such home (a save point was restored); true otherwise. */
export async function homeExists(homeId: string): Promise<boolean> {
  if (!ON) return true;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 800);
  try {
    const r = await fetch(`${LEDGER}/api/orders/${encodeURIComponent(homeId)}`, { signal: ctl.signal });
    return r.status !== 404;
  } catch {
    return true;
  } finally {
    clearTimeout(t);
  }
}

/** The sandbox's day, or null when no sandbox ledger answers. */
export async function ledgerDay(): Promise<string | null> {
  const r = await call('/api/clock', undefined, 600);
  return r && r.sandbox && r.today ? String(r.today) : null;
}

/** Kept from "Send code" until the code is confirmed. */
export function rememberLead(phone: string, lead: Lead) {
  pending.set(phone, lead);
}

/** A confirmed number: a new home on the ledger. Returns its customer ID, or null. */
export async function createHome(phone: string): Promise<string | null> {
  const lead = pending.get(phone) ?? {};
  pending.delete(phone);
  const r = await call('/api/homes', { source: 'website', phone, whatsapp: Boolean(lead.whatsapp), brief: lead.brief ?? null, ai: lead.ai ?? null, page: lead.page ?? null });
  return r && r.ok ? String(r.id) : null;
}

async function event(homeId: string, type: string, data: Record<string, unknown>) {
  return call('/api/events', { orderId: homeId, source: 'website', event: { type, actor: 'sys:website', data } });
}

const ROOM = (r: { kitchen: boolean; wardrobes: number; living: boolean; vanities: number }) =>
  [r.kitchen && 'kitchen', r.wardrobes && 'wardrobes', r.living && 'living', r.vanities && 'vanities'].filter(Boolean) as string[];

/** The estimate the customer saw, once per change. */
export async function sendEstimate(homeId: string, input: { bhk: number; rooms: any; tier: string }, est: any) {
  const chosen = est?.byTier?.[input.tier];
  const data = {
    config: `${input.bhk} BHK`,
    tier: input.tier,
    rooms: ROOM(input.rooms),
    wardrobes: input.rooms.wardrobes,
    vanities: input.rooms.vanities,
    range: chosen ? [chosen.lo, chosen.hi] : null,
    budgetBand: chosen ? `₹${(chosen.lo / 1e5).toFixed(1)}–${(chosen.hi / 1e5).toFixed(1)}L` : null,
  };
  const key = JSON.stringify(data);
  if (lastEstimate.get(homeId) === key) return;
  lastEstimate.set(homeId, key);
  await event(homeId, 'lead.estimate', data);
}

const MONTH: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
/** The visit: "2026-09-14" or "Sat, 14 Sep", with a time like "11:00". */
export async function sendVisit(homeId: string, v: { mode: string; day: string; studio?: string | null; time?: string | null }) {
  const today = (await ledgerDay()) ?? new Date().toISOString().slice(0, 10);
  let iso = /^\d{4}-\d{2}-\d{2}/.test(v.day) ? v.day.slice(0, 10) : null;
  if (!iso) {
    const m = v.day.match(/(\d{1,2})\s+([A-Za-z]{3})/);
    if (m && MONTH[m[2].toLowerCase()] != null) {
      const y = Number(today.slice(0, 4));
      iso = `${y}-${String(MONTH[m[2].toLowerCase()] + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
  }
  const time = v.time && /^\d{1,2}:\d{2}$/.test(v.time) ? v.time.padStart(5, '0') : '11:00';
  await event(homeId, 'appointment.booked', { at: iso ? `${iso}T${time}:00` : null, mode: v.mode, studio: v.studio ?? null, with: null, booked: 'website' });
}

/** The floor plan the customer shared in the assistant, kept with their home so the designer starts from it. */
export async function sendPlan(homeId: string, plan: { name: string; mime: string; data: string }) {
  const name = String(plan.name || 'floor plan').replace(/[^\w .,()-]+/g, ' ').trim().slice(0, 80);
  return call(
    '/api/files',
    { orderId: homeId, name: `${homeId} · Floor plan, ${name}`, kind: 'floor_plan', mime: plan.mime, data: plan.data, source: 'website', note: 'Shared by the customer on the website' },
    8000
  );
}

/** Move-in date, keys and readiness answers from the website assistant (customer.persona_updated). */
export async function sendPersona(homeId: string, data: { moveIn?: string | null; keys?: string | null; readiness?: { item: string; answer: string }[] }) {
  const clean: Record<string, unknown> = { from: 'website' };
  if (data.moveIn) clean.moveIn = data.moveIn;
  if (data.keys) clean.keys = data.keys;
  if (data.readiness?.length) clean.readiness = data.readiness;
  if (Object.keys(clean).length === 1) return;
  await event(homeId, 'customer.persona_updated', clean);
}

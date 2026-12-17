// The request flow's rules and routing (discount system step 4; PD, 10 Nov 2026). The numbers a flow starts with (how
// long an approver has, how long a grant lasts, how far a quote may move before a grant is checked again) are
// placeholders: the real ones are PD's. The rule is a row of the price version's `discount` layer (key `flow`); the
// requests, grants and their ledger are state in the store (requests.ts), never rows here.
//
// Routing is arithmetic and nothing else: given the chain of people above the requester and what each may give alone on
// this quote, who gets it. Nobody approves their own request (the chain starts above the requester), and a manager who
// cannot sign in is never the one it is sent to.
export type Routing = 'lowest_able' | 'direct_first';
export interface FlowRule {
  /** lowest_able: straight to the lowest manager whose limit covers it; direct_first: the direct manager first, who may pass it up */
  routing: Routing;
  /** hours an approver has before it goes up a level and is flagged */
  sla_hours: number;
  /** days a grant lasts, unapplied */
  grant_days: number;
  /** how far a quote may move, as a percent of the value a grant was made at, before the grant is checked again */
  tolerance_pct: number;
  /** the short list a champ picks a reason from */
  reasons: string[];
  note?: string;
  decided?: string;
}

export const FLOW_KEY = 'flow';

/** A flow rule as people write it, made whole. */
export function cleanFlow(x: unknown): FlowRule {
  const f = (x ?? {}) as Partial<FlowRule>;
  if (f.routing !== 'lowest_able' && f.routing !== 'direct_first') throw new Error('routing is lowest_able or direct_first');
  const sla = Number(f.sla_hours), days = Number(f.grant_days), tol = Number(f.tolerance_pct);
  if (!Number.isFinite(sla) || sla < 1 || sla > 24 * 30) throw new Error('the time an approver has is from 1 hour to 30 days');
  if (!Number.isFinite(days) || days < 1 || days > 365) throw new Error('a grant lasts from 1 to 365 days');
  if (!Number.isFinite(tol) || tol < 0 || tol > 50) throw new Error('the tolerance is from 0 to 50 percent');
  const reasons = [...new Set((Array.isArray(f.reasons) ? f.reasons : []).map((r) => String(r).trim()).filter(Boolean))];
  if (!reasons.length) throw new Error('give at least one reason a champ can pick');
  return { routing: f.routing, sla_hours: Math.round(sla), grant_days: Math.round(days), tolerance_pct: +tol.toFixed(2), reasons, ...(f.note?.trim() ? { note: f.note.trim() } : {}), ...(f.decided?.trim() ? { decided: f.decided.trim() } : {}) };
}

/** A flow to start from: placeholders, not decisions. */
export function flowStart(): FlowRule {
  return { routing: 'lowest_able', sla_hours: 24, grant_days: 7, tolerance_pct: 5, reasons: ['Competing quote', 'Large order', 'Repeat customer', 'Referral', 'Closing this week', 'Other'], note: 'placeholder numbers until PD sets the flow', decided: 'placeholder (not decided)' };
}

export interface ChainMember {
  id: string; name: string; level: number;
  /** can sign in to V2 to decide (linked to a person who is active) */
  can_sign: boolean;
  /** what they may give alone on this quote, in rupees (their effective limit) */
  limit_rs: number;
}
export type Routed =
  | { kind: 'auto' }
  | { kind: 'route'; to: ChainMember; /** the direct manager was sent it first and may not cover it */ needs_pass_up: boolean }
  | { kind: 'refused'; why: string; ceiling_rs: number };

/** Who gets a request. `own_rs` is what the requester may give alone (a champ's quota and the floor; 0 for a manager, who
 *  never approves their own). `chain` runs from the person just above the requester upwards. */
export function routeRequest(o: { amount: number; own_rs: number; chain: ChainMember[]; routing: Routing }): Routed {
  if (!(o.amount > 0)) return { kind: 'refused', why: 'ask for more than 0', ceiling_rs: 0 };
  if (o.amount <= o.own_rs + 1e-9) return { kind: 'auto' };
  const signers = o.chain.filter((m) => m.can_sign);
  const ceiling = Math.max(o.own_rs, ...o.chain.filter((m) => m.can_sign).map((m) => m.limit_rs), 0);
  if (!signers.length) return { kind: 'refused', why: 'no one above them can sign in to approve it', ceiling_rs: Math.round(o.own_rs) };
  if (o.routing === 'direct_first') {
    const first = signers[0];
    if (!signers.some((m) => m.limit_rs >= o.amount - 1e-9)) return { kind: 'refused', why: `more than anyone in their chain may give on this quote (the most is ₹${Math.round(ceiling).toLocaleString('en-IN')})`, ceiling_rs: Math.round(ceiling) };
    return { kind: 'route', to: first, needs_pass_up: first.limit_rs < o.amount - 1e-9 };
  }
  const able = signers.find((m) => m.limit_rs >= o.amount - 1e-9);
  if (!able) return { kind: 'refused', why: `more than anyone in their chain may give on this quote (the most is ₹${Math.round(ceiling).toLocaleString('en-IN')})`, ceiling_rs: Math.round(ceiling) };
  return { kind: 'route', to: able, needs_pass_up: false };
}

/** The next person up the chain, past `current`, who can sign in and covers the amount; none: null. */
export function nextAbove(chain: ChainMember[], current: string, amount: number): ChainMember | null {
  const i = chain.findIndex((m) => m.id === current);
  return chain.slice(i + 1).find((m) => m.can_sign && m.limit_rs >= amount - 1e-9) ?? null;
}

/** Whether a grant still holds against the quote as it is now: it moved by more than the tolerance, it is checked again. */
export function grantHolds(grantedAt: number, now: number, tolerancePct: number): { holds: boolean; moved_pct: number } {
  const moved = grantedAt > 0 ? Math.abs(now - grantedAt) / grantedAt * 100 : 100;
  return { holds: moved <= tolerancePct + 1e-9, moved_pct: +moved.toFixed(2) };
}

// Who may give how much (discount system step 3; PD, 10 Nov 2026): the authority ladder, the quota rule and the
// effective limit on a quote. Both rules are rows of the price version's `discount` layer (keys `ladder` and `quota`),
// changed in New and published like any price row. What each person has used is the store's ledger (quota.ts), never
// a row here. The numbers a new ladder starts with are placeholders: the real ones are PD's.
//
// Authority is dual: a layer cap (the ladder's row for the level) and a person cap (set per manager, never above their
// layer's); the lower applies. The effective limit on a quote is the lowest of those, the quote's room before its
// margin floor, and the person's quota left.
import type { StandardDiscount } from './discount.ts';

export type ApproverLevel = 2 | 3 | 4;
export const APPROVER_LEVELS: ApproverLevel[] = [2, 3, 4];

export interface LadderRow {
  /** the most additional discount this level may approve on one quote, as a fraction of the quote's MRP */
  pct: number;
  /** and as rupees, whichever is lower; null: no rupee cap */
  rs: number | null;
}
export interface Ladder {
  /** by level: '2' Sales or Business Manager, '3' Business Unit Head, '4' SVP Business. A champ (1) approves nothing */
  levels: Record<string, LadderRow>;
  /** the levels that may take a unit under its floor (off to start: none) */
  floor_override: number[];
  note?: string;
  decided?: string;
}
export type QuotaPeriod = 'month' | 'quarter';
export interface QuotaRule {
  unit: 'rupees';
  period: QuotaPeriod;
  /** the rupees of additional discount each person at a level holds per period, from the first allocation */
  per_level: Record<string, number>;
  /** unused quota carries into the next period (placeholder: no) */
  rollover: boolean;
  note?: string;
  decided?: string;
}
export interface Authority { ladder?: Ladder; quota?: QuotaRule }

const frac = (v: unknown, what: string, max = 0.6) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > max) throw new Error(`${what} is a fraction from 0 to ${max} (0.02 is 2%)`);
  return +n.toFixed(4);
};
const rupees = (v: unknown, what: string) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${what} is 0 rupees or more`);
  return Math.round(n);
};

/** A ladder as people write it, made whole: every approver level has a row, and authority never falls as you go up. */
export function cleanLadder(x: unknown): Ladder {
  const l = (x ?? {}) as Partial<Ladder>;
  const levels: Ladder['levels'] = {};
  for (const lv of APPROVER_LEVELS) {
    const r = (l.levels ?? {})[String(lv)] as Partial<LadderRow> | undefined;
    if (!r) throw new Error(`the ladder needs a row for level ${lv}`);
    levels[String(lv)] = { pct: frac(r.pct, `level ${lv}'s cap`), rs: r.rs == null || (r.rs as unknown) === '' ? null : rupees(r.rs, `level ${lv}'s rupee cap`) };
  }
  for (const lv of [3, 4]) {
    const a = levels[String(lv - 1)], b = levels[String(lv)];
    if (b.pct < a.pct) throw new Error(`authority never falls as you go up: level ${lv} has ${b.pct * 100}%, level ${lv - 1} has ${a.pct * 100}%`);
    if (a.rs != null && (b.rs != null && b.rs < a.rs)) throw new Error(`authority never falls as you go up: level ${lv} has ₹${b.rs}, level ${lv - 1} has ₹${a.rs}`);
    if (a.rs != null && b.rs == null) { /* no rupee cap above a capped level is more authority, not less */ }
    if (a.rs == null && b.rs != null) throw new Error(`authority never falls as you go up: level ${lv} has a rupee cap and level ${lv - 1} has none`);
  }
  const fo = [...new Set((Array.isArray(l.floor_override) ? l.floor_override : []).map(Number))].sort();
  if (fo.some((n) => !APPROVER_LEVELS.includes(n as ApproverLevel))) throw new Error('the floor override names levels 2, 3 or 4');
  return { levels, floor_override: fo, ...(l.note?.trim() ? { note: l.note.trim() } : {}), ...(l.decided?.trim() ? { decided: l.decided.trim() } : {}) };
}

/** A quota rule as people write it. */
export function cleanQuota(x: unknown): QuotaRule {
  const q = (x ?? {}) as Partial<QuotaRule>;
  if (q.period !== 'month' && q.period !== 'quarter') throw new Error('a quota period is month or quarter');
  const per_level: QuotaRule['per_level'] = {};
  for (const lv of [1, 2, 3, 4]) per_level[String(lv)] = rupees((q.per_level ?? {})[String(lv)], `level ${lv}'s quota`);
  return { unit: 'rupees', period: q.period, per_level, rollover: q.rollover === true, ...(q.note?.trim() ? { note: q.note.trim() } : {}), ...(q.decided?.trim() ? { decided: q.decided.trim() } : {}) };
}

export interface LadderProblem { level?: number; member?: string; why: string }
/** What is wrong with a ladder against the people in it: a person's own cap above their layer's (PD, 10 Nov 2026: the
 *  person's cap is never above the layer's). */
export function ladderProblems(ladder: Ladder, members: { id: string; name: string; level: number; cap_pct: number | null; cap_rs: number | null; state: string }[]): LadderProblem[] {
  const out: LadderProblem[] = [];
  for (const m of members) {
    if (m.state !== 'active') continue;
    const row = ladder.levels[String(m.level)];
    if (!row) continue;
    if (m.cap_pct != null && m.cap_pct / 100 > row.pct + 1e-9) out.push({ member: m.id, level: m.level, why: `${m.name}'s cap of ${m.cap_pct}% is above their level's ${+(row.pct * 100).toFixed(2)}%` });
    if (m.cap_rs != null && row.rs != null && m.cap_rs > row.rs) out.push({ member: m.id, level: m.level, why: `${m.name}'s cap of ₹${m.cap_rs} is above their level's ₹${row.rs}` });
  }
  return out;
}

/** The period a date falls in, as the ledger names it: 2026-11 for a month, 2026-Q4 for a quarter. */
export function periodOf(iso: string, p: QuotaPeriod): string {
  const y = iso.slice(0, 4), m = Number(iso.slice(5, 7));
  return p === 'month' ? `${y}-${String(m).padStart(2, '0')}` : `${y}-Q${Math.ceil(m / 3)}`;
}
/** The period before another's. */
export function periodBefore(period: string, p: QuotaPeriod): string {
  if (p === 'month') { const [y, m] = period.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; }
  const [y, q] = period.split('-Q').map(Number);
  return q === 1 ? `${y - 1}-Q4` : `${y}-Q${q - 1}`;
}

export interface LimitInput {
  ladder: Ladder;
  level: number;
  /** the person's own caps (null: none set) */
  person?: { cap_pct: number | null; cap_rs: number | null } | null;
  /** the quote as the schedule priced it */
  quote: StandardDiscount;
  /** the quota the person has left, in rupees; undefined: no quota in force */
  quota_left?: number;
  /** the level may go under a unit's floor */
  override?: boolean;
}
export type Binding = 'level_pct' | 'level_rs' | 'person_pct' | 'person_rs' | 'floor' | 'quota' | 'none';
export interface Limit {
  /** the most additional discount this person may give alone on this quote, in rupees */
  rs: number;
  /** and as a fraction of the quote's MRP */
  pct: number;
  /** what set it: the lowest of the rest */
  binding: Binding;
  /** each limit, in rupees (null: not in play), so a screen can say why */
  parts: { level_pct: number | null; level_rs: number | null; person_pct: number | null; person_rs: number | null; floor: number | null; quota: number | null };
  /** some line has no cost here, so its floor was not checked */
  unchecked: boolean;
}
/** The room left before the floor on a quote, past the standard discount: each costed line's headroom less what the
 *  schedule gives it, in rupees. Lines with no cost are not counted and make the answer unchecked. */
export function floorRoom(q: StandardDiscount): { rs: number; unchecked: boolean } {
  let rs = 0, unchecked = false;
  for (const l of q.lines) {
    if (l.headroom == null) { if (l.mrp > 0) unchecked = true; continue; }
    rs += Math.max(0, l.headroom - l.applied) * l.mrp;
  }
  return { rs: Math.round(rs), unchecked };
}

/** The most a person may give on a quote without asking: the lowest of their level's cap (percent and rupees), their own
 *  cap (percent and rupees), the room before the floor (unless their level may override it) and their quota left.
 *  A champ approves nothing here: their limit is their quota alone, up to the room before the floor. */
export function effectiveLimit(i: LimitInput): Limit {
  const value = i.quote.value, row = i.ladder.levels[String(i.level)];
  const room = floorRoom(i.quote);
  const parts: Limit['parts'] = {
    level_pct: row ? Math.round(row.pct * value) : null, level_rs: row?.rs ?? null,
    person_pct: i.person?.cap_pct != null ? Math.round((i.person.cap_pct / 100) * value) : null, person_rs: i.person?.cap_rs ?? null,
    // a quote with a line of no known cost has no floor to check: the answer says so (unchecked), and a caller that must
    // hold the floor (the entitlement, step 5) refuses it
    floor: i.override || room.unchecked ? null : room.rs, quota: i.quota_left ?? null,
  };
  const cands = (Object.entries(parts) as [keyof Limit['parts'], number | null][]).filter(([, v]) => v != null) as [keyof Limit['parts'], number][];
  // a champ has no level row: nothing but quota and the floor limit them
  const [binding, rs] = cands.length ? cands.reduce((a, b) => (b[1] < a[1] ? b : a)) : (['none', 0] as ['none', number]);
  const r = Math.max(0, Math.min(rs, Number.MAX_SAFE_INTEGER));
  return { rs: r, pct: value > 0 ? +(r / value).toFixed(4) : 0, binding: binding as Binding, parts, unchecked: room.unchecked && !i.override };
}

/** A ladder to start from: placeholders, not decisions. */
export function ladderStart(): Ladder {
  return { levels: { '2': { pct: 0.02, rs: 25000 }, '3': { pct: 0.04, rs: 60000 }, '4': { pct: 0.06, rs: 150000 } }, floor_override: [], note: 'placeholder numbers until PD sets the ladder', decided: 'placeholder (not decided)' };
}
/** A quota rule to start from: placeholders. */
export function quotaStart(): QuotaRule {
  return { unit: 'rupees', period: 'month', per_level: { '1': 10000, '2': 50000, '3': 150000, '4': 400000 }, rollover: false, note: 'placeholder numbers until PD sets the quotas', decided: 'placeholder (not decided)' };
}

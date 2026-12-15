// The customer's own plan, worked out from their saved answers. Shared by the
// planner, the payment calendar, the readiness check and the studio visit.
import type { Profile } from './engine';
import { parseDate, schedule, type Durations, type PlanResult } from './schedule';
import { now } from './clock';

export function myPlan(p: Profile | null, d: Durations): PlanResult | null {
  const a = p?.answers;
  if (!a || (!a.moveIn && !a.keys)) return null;
  const keys = a.keys && a.keys !== 'have' ? parseDate(a.keys) : null;
  const moveIn = a.moveIn && a.moveIn !== 'asap' ? parseDate(a.moveIn) : null;
  return schedule({ today: now(), moveIn, keys, civil: Boolean(a.civil), loose: Boolean(a.loose) }, d);
}

export const shortDate = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
export const longishDate = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

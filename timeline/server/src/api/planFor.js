// The plan for one quote, with the customer it belongs to: the one place that decides which assumptions
// and which "today" a plan uses.
import { makePlan } from '../schedule/plan.js';
import { todayIso } from '../schedule/calendar.js';
import { withContext } from '../roster/context.js';
import { quoteHeader } from './present.js';

export function createPlanFor({ source, rulebook, assumptionStore }) {
  return function planFor({ quoteUuid, moveIn = null, overrides = {}, asOf = null }) {
    const quote = source.getQuote(quoteUuid);
    if (!quote) throw Object.assign(new Error(`Quote ${quoteUuid} not found`), { statusCode: 404 });
    const customer = source.getCustomer(quote.customerId);
    // a Roster home plans with the float Roster's adopted context asks for; everything else as before
    const ctx = customer?.roster && source.context ? withContext(assumptionStore.get(), source.context()) : { assumptions: assumptionStore.get(), applied: [] };
    // a Roster home plans as of Roster's own day (the sandbox clock), as publishing does; "Plan as of" still wins
    const today = asOf || (customer?.roster && source.today ? source.today() : null) || todayIso();
    const plan = makePlan({
      quote, rulebook, assumptions: ctx.assumptions, overrides, moveIn, today,
      actuals: customer?.actuals ?? {}, stage: customer?.stage ?? null, replacement: customer?.replacement ?? null,
    });
    plan.rosterContext = ctx.version ? { version: ctx.version, applied: ctx.applied } : null;
    return { quote: quoteHeader(quote), customer, plan };
  };
}

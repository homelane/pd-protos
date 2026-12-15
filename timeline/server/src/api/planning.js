// Planning: one plan, a comparison of quote versions, and publishing a plan to Roster.
import { planToRoster } from '../roster/map.js';
import { compareBody, planBody, publishBody } from './schemas.js';
import { compareOption } from './present.js';

export function registerPlanningRoutes(app, { source, planFor, rosterUrl }) {
  app.post('/api/plan', { schema: { body: planBody() } }, async (req) => planFor(req.body));

  app.post('/api/compare', { schema: { body: compareBody() } }, async (req, reply) => {
    const { quoteUuids, moveIn = null, asOf = null, overrides = {} } = req.body;
    const results = quoteUuids.map((quoteUuid) => planFor({ quoteUuid, moveIn, asOf, overrides: overrides[quoteUuid] || {} }));
    const ids = new Set(results.map((r) => r.quote.customerId.toLowerCase()));
    if (ids.size > 1) return reply.code(400).send({ error: 'Compare quote versions of one customer at a time' });
    if (results[0].customer && !results[0].customer.comparisonOpen) {
      return reply.code(409).send({ error: 'Comparison closes at All-Set-Go (R2P). The plan now follows the booked quote.' });
    }
    return { customer: results[0].customer, moveIn, options: results.map(compareOption) };
  });

  // Publish: Timeline owns the plan. The plan for this quote becomes the plan of record on Roster, in
  // Roster's task vocabulary, as of Roster's own today. Only for a home that has booked.
  app.post('/api/roster/publish', { schema: { body: publishBody() } }, async (req, reply) => {
    if (!source.refresh) return reply.code(409).send({ error: 'Timeline is not connected to Roster (ROSTER_LEDGER=off).' });
    const health = await fetch(`${rosterUrl}/api/health`).then((r) => r.json()).catch(() => null);
    if (!health) return reply.code(503).send({ error: 'Roster is not running (npm run sandbox in OMS Alterego/oms-console/server).' });
    const q0 = source.getQuote(req.body.quoteUuid);
    const c0 = q0 ? source.getCustomer(q0.customerId) : null;
    // The move-in date is Roster's (its date driver): agreed with the customer at booking, and the plan of record is
    // built against it. A what-if date typed here can't be published; the team moves the date in Roster first.
    const agreed = c0?.moveInDate ?? null;
    const typed = req.body.moveIn ?? null;
    if (agreed && typed && typed !== agreed) {
      return reply.code(409).send({ error: `The move-in date agreed with the customer is ${agreed}. Publish against it, or move it in Roster first.` });
    }
    const { quote, customer, plan } = planFor({ quoteUuid: req.body.quoteUuid, moveIn: agreed ?? typed, overrides: req.body.overrides || {}, asOf: health.today });
    if (!customer?.roster) return reply.code(409).send({ error: 'This quote is not a Roster home.' });
    if (!customer.actuals?.booking) return reply.code(409).send({ error: 'Book first. The plan becomes the plan of record at booking.' });
    const r = planToRoster(plan);
    const body = { orderId: customer.customerId, source: 'timeline', event: { type: 'plan.set', data: { tasks: r.tasks, by: 'timeline', quoteUuid: quote.quoteUuid, tier: r.tier, window: r.window, earliestMoveIn: r.earliestMoveIn, moveIn: r.moveIn, replacement: r.replacement } } };
    const out = await fetch(`${rosterUrl}/api/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((x) => x.json());
    if (!out.ok) return reply.code(422).send({ error: out.reason || 'Roster refused the plan' });
    return { ok: true, customerId: customer.customerId, tasks: r.tasks.length, handover: r.handover, tier: r.tier, seq: out.seq };
  });
}

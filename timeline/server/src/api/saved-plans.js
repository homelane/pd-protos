// Saved plans: a quote, a move-in date and scope changes, kept so the plan can be run again later.
import { savePlanBody } from './schemas.js';
import { lastRunOf, titleCase } from './present.js';

export function registerSavedPlanRoutes(app, { source, planFor, planStore }) {
  app.get('/api/plans', async () => ({ plans: planStore.list() }));

  app.post('/api/plans', { schema: { body: savePlanBody() } }, async (req) => {
    const { id, name, quoteUuid, moveIn = null, overrides = {}, compareWith = [] } = req.body;
    const { quote, customer, plan } = planFor({ quoteUuid, moveIn, overrides });
    const full = source.getQuote(quoteUuid);
    return planStore.save({
      id, name: name || `${titleCase(quote.customerName) || quote.customerId} · ${quote.versionLabel ?? 'quote'}`,
      customerId: quote.customerId, customerName: quote.customerName, quoteUuid, versionLabel: quote.versionLabel, moveIn, overrides, compareWith,
      // Uploaded quotes live only in memory, so keep a copy to re-run the plan later.
      quoteSnapshot: full.source?.kind === 'upload' ? full : null,
      lastRun: lastRunOf(plan, customer),
    });
  });

  app.get('/api/plans/:id', async (req, reply) => {
    const p = planStore.get(req.params.id);
    if (!p) return reply.code(404).send({ error: 'Saved plan not found' });
    if (p.quoteSnapshot) source.rememberQuote(p.quoteSnapshot);
    const { quoteSnapshot, ...rec } = p;
    return rec;
  });

  app.post('/api/plans/:id/rerun', async (req, reply) => {
    const p = planStore.get(req.params.id);
    if (!p) return reply.code(404).send({ error: 'Saved plan not found' });
    if (p.quoteSnapshot) source.rememberQuote(p.quoteSnapshot);
    const result = planFor({ quoteUuid: p.quoteUuid, moveIn: p.moveIn, overrides: p.overrides });
    const saved = planStore.save({ ...p, lastRun: lastRunOf(result.plan, result.customer) });
    const { quoteSnapshot, ...rec } = saved;
    return { saved: rec, ...result, previousRun: p.lastRun };
  });

  app.delete('/api/plans/:id', async (req, reply) => {
    if (!planStore.remove(req.params.id)) return reply.code(404).send({ error: 'Saved plan not found' });
    return { ok: true };
  });
}

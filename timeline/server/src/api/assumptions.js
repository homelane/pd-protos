// The durations every plan uses, and their edits.
import { assumptionsBody } from './schemas.js';

export function registerAssumptionRoutes(app, { assumptionStore }) {
  app.get('/api/assumptions', async () => assumptionStore.get());
  app.put('/api/assumptions', { schema: { body: assumptionsBody() } }, async (req) => assumptionStore.update(req.body.values));
  app.post('/api/assumptions/reset', async () => assumptionStore.reset());
}

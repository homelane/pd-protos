// The approval path (services/approvals.ts, db/migrations/034): read it, and change a step (the Category team).
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { approvalPath, setStep } from '../services/approvals.js';
import { actorOf } from '../util.js';

export default async function approvalRoutes(app: FastifyInstance) {
  app.get('/api/approvals', async () => approvalPath());
  app.patch('/api/approvals/:action', async (req) => {
    const { action } = z.object({ action: z.enum(['sku.publish', 'switch.make', 'release.publish', 'price.publish']) }).parse(req.params);
    const b = z.object({ needs_approval: z.boolean().optional(), own_work: z.enum(['never', 'if_allowed', 'always']).optional() }).parse(req.body ?? {});
    return setStep(action, b, actorOf(req));
  });
}

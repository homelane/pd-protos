// The Category check queue's pre-review and PD's approval policy (services/review/queue.ts, db/migrations/047).
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { agentReview, applyPolicy, policyApprovals, policyRules, refreshReviews, reviewJob, reviewQueue, setPolicyRule, undoPolicyApproval } from '../services/review/queue.js';
import { actorOf } from '../util.js';

export default async function reviewRoutes(app: FastifyInstance) {
  app.get('/api/review/queue', async () => reviewQueue());
  app.get('/api/review/job', async () => reviewJob());
  app.post('/api/review/refresh', async (req) => refreshReviews(z.object({ force: z.boolean().optional() }).parse(req.body ?? {}).force ?? false));
  app.get('/api/review/policy', async () => policyRules());
  app.patch('/api/review/policy/:id', async (req) => {
    const { id } = z.object({ id: z.enum(['price_to_rule', 'cost_inputs_only', 'store_look', 'boards_stated']) }).parse(req.params);
    const b = z.object({ enabled: z.boolean().optional(), params: z.record(z.unknown()).optional(), note: z.string().max(500).nullish() }).parse(req.body ?? {});
    return setPolicyRule(id, b, actorOf(req));
  });
  // a dry run unless the body says dry_run false and how many the checker was shown (expect)
  app.post('/api/review/policy/apply', async (req) => applyPolicy(z.object({ dry_run: z.boolean().optional(), expect: z.number().int().min(0).nullish() }).parse(req.body ?? {}), actorOf(req)));
  app.get('/api/review/policy/approvals', async () => policyApprovals());
  app.post('/api/review/policy/approvals/:id/undo', async (req) => undoPolicyApproval(z.object({ id: z.coerce.number().int() }).parse(req.params).id, actorOf(req)));
  app.post('/api/review/agent', async (req) => agentReview(z.object({ version_ids: z.array(z.string().uuid()).min(1).max(25) }).parse(req.body ?? {}).version_ids, actorOf(req)));
}

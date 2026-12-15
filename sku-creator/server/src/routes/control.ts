// The catalogue: what goes in (inputs) and what comes out (SKUs), how much each is used, the groups and coverage,
// what the system raises for the team, switching an item off (proposed by anyone, Claude too; made by the Category
// team, refused while projects between booking and installation use it), and "Ask the catalogue" (services/control).
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ask } from '../services/control/agent.js';
import { closedInputs, closedToNew, decide, impactOf, item, overview, propose, switchMany } from '../services/control/model.js';
import { actorOf } from '../util.js';

const Src = z.enum(['sim', 'data']).default('sim');
const Ref = z.string().regex(/^(sku|board|finish|shade|edge|hardware|handle|profile|glass|brand):[A-Za-z0-9._-]+$/);
const To = z.enum(['live', 'closed_new', 'discontinued']);

export default async function controlRoutes(app: FastifyInstance) {
  app.get('/api/control', async (req) => overview(Src.parse((req.query as { source?: string }).source)));
  app.get('/api/control/item', async (req) => {
    const q = req.query as { ref?: string; source?: string };
    return item(Ref.parse(q.ref), Src.parse(q.source));
  });
  app.post('/api/control/impact', async (req) => {
    const b = z.object({ ref: Ref, to: To, source: Src }).parse(req.body);
    return impactOf(b.ref, b.to, b.source);
  });
  app.post('/api/control/switches', async (req) => {
    const b = z.object({ ref: Ref, to: To, reason: z.string().trim().max(500).nullish(), source: Src }).parse(req.body);
    return propose(b.ref, b.to, b.reason ?? null, actorOf(req), b.source, 'page');
  });
  // many in one go (PD, 26 Oct 2026), each through its own impact check: the page sends them a chunk at a time
  app.post('/api/control/switches/bulk', async (req) => {
    const b = z.object({ refs: z.array(Ref).min(1).max(200), to: To, reason: z.string().trim().max(500).nullish(), source: Src,
      check_only: z.boolean().optional(), make: z.boolean().optional() }).parse(req.body);
    return switchMany(b.refs, b.to, b.reason ?? null, actorOf(req), b.source, { check_only: b.check_only, make: b.make });
  });
  app.post('/api/control/switches/:id/:decision', async (req) => {
    const { id, decision } = z.object({ id: z.coerce.number().int().positive(), decision: z.enum(['make', 'decline', 'withdraw']) }).parse(req.params);
    const b = z.object({ note: z.string().trim().max(500).nullish(), source: Src }).parse(req.body ?? {});
    return decide(id, decision, actorOf(req), b.note ?? null, b.source);
  });
  app.post('/api/control/ask', async (req) => {
    const b = z.object({ messages: z.array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(8000) })).min(1).max(30), source: Src }).parse(req.body);
    return ask(b.messages, b.source, actorOf(req));
  });
  // the SpaceCraft export: SKUs closed to new designs, by their own switch or an input they can't do without
  app.get('/api/control/closed', async () => closedToNew());
  // ... and the shades and finishes switched off: the export marks the styles that use them and a unit's closed finishes
  app.get('/api/control/closed-inputs', async () => closedInputs());
}

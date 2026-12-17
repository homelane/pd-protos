// The standards on record, the rule register and the live catalogue against it (services/standards.ts).
import type { FastifyInstance } from 'fastify';
import { standardsRegister } from '../services/standards.js';

export default async function standardsRoutes(app: FastifyInstance) {
  app.get('/api/standards', async (req) => standardsRegister({ wait: (req.query as { wait?: string }).wait === '1' }));
}

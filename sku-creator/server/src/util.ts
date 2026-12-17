import type { FastifyRequest } from 'fastify';

/** Who is acting. Login comes with the MyHQ plugin; until then the UI sends a name. */
export function actorOf(req: FastifyRequest): string {
  const raw = String(req.headers['x-actor'] ?? '').trim();
  return raw.replace(/[^\p{L}\p{N} .@_-]/gu, '').slice(0, 60) || 'creator';
}

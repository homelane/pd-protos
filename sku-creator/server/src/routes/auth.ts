// Sign-in (services/auth.ts, db/migrations/044): who is signed in, signing in and out, setting a passphrase.
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { clearPassphrase, me, setPassphrase, signIn, signOut } from '../services/auth.js';

const Name = z.string().trim().min(2).max(60).transform((s) => s.replace(/[^\p{L}\p{N} .@_-]/gu, ''));
export default async function authRoutes(app: FastifyInstance) {
  app.get('/api/auth/me', async (req) => me(req));
  app.post('/api/auth/sign-in', async (req, reply) => { const b = z.object({ name: Name, passphrase: z.string().min(1).max(200) }).parse(req.body ?? {}); return signIn(req, reply, b.name, b.passphrase); });
  app.post('/api/auth/sign-out', async (req, reply) => signOut(req, reply));
  app.post('/api/auth/passphrase', async (req) => { const b = z.object({ name: Name, passphrase: z.string().max(200) }).parse(req.body ?? {}); return setPassphrase(req, b.name, b.passphrase); });
  app.delete('/api/auth/passphrase/:name', async (req) => clearPassphrase(req, Name.parse((req.params as { name: string }).name)));
}

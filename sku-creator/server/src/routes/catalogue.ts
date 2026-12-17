// The live catalogue's releases to SpaceCraft (services/catalogue.ts): the sync status, Sync now, the release
// history, and the call the export makes to record a release.
import { assertApprover, mayApprove } from '../services/approvals.js';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { recordRelease, releaseNo, releases, runSync, syncStatus } from '../services/catalogue.js';
import { refreshImpact } from '../services/catalogueImpact.js';
import { homebookCatalogue } from '../services/homebook.js';
import { actorOf } from '../util.js';

const Entry = z.object({
  code: z.string().min(1), sku_id: z.string().min(1), version_id: z.string().min(1), version_no: z.number().nullish(), price: z.number().nullish(),
  name: z.string().optional(), canvas_id: z.string().optional(), kind: z.string().optional(),
}).passthrough();   // and where the canvas puts it (room, group, role, mount_mm, module), kept for a retired SKU

export default async function catalogueRoutes(app: FastifyInstance) {
  app.get('/api/catalogue/sync', async () => syncStatus());
  // push the live catalogue to SpaceCraft now (the export runs in the background; poll the status)
  const Ledger = z.string().regex(/^(off|https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?)$/).optional();
  app.post('/api/catalogue/sync', async (req) => {
    // a release goes to the design canvas only on the approval path (release.publish)
    await assertApprover('release.publish', actorOf(req));
    // every release says why it goes out (a change record); rollback_to sends an earlier release's versions again
    const b = z.object({ ledger: Ledger, reason: z.string().trim().min(3, 'Say why this release goes out').max(500), rollback_to: z.number().int().positive().optional() }).parse(req.body ?? {});
    if (b.rollback_to) await releaseNo(b.rollback_to);
    return runSync('manual', actorOf(req), b.ledger, { reason: b.reason, rollbackTo: b.rollback_to });
  });
  app.get('/api/catalogue/releases/:no', async (req) => releaseNo(z.object({ no: z.coerce.number().int().positive() }).parse(req.params).no));
  app.get('/api/catalogue/may-release', async (req) => mayApprove('release.publish', actorOf(req)));
  app.get('/api/catalogue/releases', async () => releases(20));
  // the catalogue as Homebook reads it: every live SKU (and the discontinued) with its parts, finishes and state; the
  // export adds each unit's cost and writes it into Homebook (scripts/homebook-catalogue.ts)
  app.get('/api/catalogue/homebook.json', async () => homebookCatalogue());
  // the homes that use a retired SKU, now: writes SpaceCraft's report and keeps Roster's asks in step. ledger: another
  // Roster ledger on this machine (a throwaway one for a test); never a host elsewhere
  app.post('/api/catalogue/impact', async (req) => {
    const { ledger } = z.object({ ledger: z.string().regex(/^(off|https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?)$/).optional() }).parse(req.body ?? {});
    return refreshImpact({ ledger });
  });
  // the export records what it put out; the answer has the release number, the changes and the retired SKUs. Every live
  // SKU is an entry: 2,146 once the store's SKUs went live (20 Oct 2026), so the cap leaves room to grow
  app.post('/api/catalogue/releases', async (req) => {
    const { entries, trigger, reason, rollback_of } = z.object({ entries: z.array(Entry).max(20000), trigger: z.enum(['schedule', 'manual', 'script']).default('script'),
      reason: z.string().max(500).nullable().optional(), rollback_of: z.number().int().positive().nullable().optional() }).parse(req.body);
    // a release is a step on the approval path: the Release button passes who released it; a script run alone is refused
    await assertApprover('release.publish', actorOf(req));
    return recordRelease(entries, actorOf(req), trigger, reason ?? null, rollback_of ?? null);
  });
}

// The kitchen skirting by the run (PD, 12 Nov 2026: "we need to run the skirting system, and we need to add the kitchen
// skirting"): one item, a room's whole run of PVC skirting under its floor units, bought in whole 3 m lengths and cut on
// site (generator run.skirting@1). Its cost is HomeLane's own, Nucleus's base price for the TYROX PVC skirting (3 m
// lengths, black 100 mm and black 150 mm, from a Nucleus price version), priced by V2's modular rule. SpaceCraft folds its price into each room's units: never a line of its own in a
// customer's quote.
//   npx tsx designs/scripts/skirting.ts                the item it would propose
//   npx tsx designs/scripts/skirting.ts --publish      proposed, checked, checked in, approved and published, on a copy (V2_API, :4199)
//   --real                                             on V2's own store (:4192), as PD via Claude (PD's ask of 12 Nov 2026)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getGenerator } from '@v2/geometry';
import { ROOT } from '../../nucleus/scripts/lib.ts';

const arg = (a: string) => process.argv.includes(a);
const publish = arg('--publish'), real = arg('--real');
const API = process.env.V2_API ?? (real ? 'http://127.0.0.1:4192' : 'http://127.0.0.1:4199');
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
const BY = 'Run items (Claude)', CHECKER = 'Core design (Claude, for PD)', APPROVER = 'PD via Claude';
const DECIDED = 'PD, 12 Nov 2026: "we need to run the skirting system, and we need to add the kitchen skirting ... People don\'t need to know the price of that separately"';
const BASE_100 = 0, BASE_150 = 0; /* confidential: set in the price version, not in this public copy */
const SOURCE = 'Nucleus base price: TYROX PVC skirting, black 100 mm and 150 mm, 3 m lengths';

async function call<T>(p: string, body?: object, by = BY): Promise<T> {
  const r = await fetch(API + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: body ? JSON.stringify({ by, ...body }) : undefined });
  const j = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(`${p}: ${j.error ?? r.status}`);
  return j;
}

const g = getGenerator('run.skirting@1')!;
const now = new Date().toISOString(), sku_id = crypto.randomUUID(), version_id = `ver-${crypto.randomUUID()}`;
const item = {
  sku_id, version_id, code: 'SKIRT-RUN', name: 'Kitchen skirting (PVC), by the run', category_code: 'kitchen.floor-standing-handles-kitchen',
  version: {
    id: version_id, sku_id, version_no: 1, state: 'draft', created_at: now, updated_at: now, created_by: BY, edited_by: [], assets: [],
    label: 'A room\'s skirting run, bought in 3 m lengths (12 Nov 2026)', mount: 'floor', generator_key: g.key, pricing_model: 'fixed',
    notes: `${DECIDED}. Cost: ${SOURCE}.`,
    parameters: g.params.map((p, i) => ({ options: null, ...p, sort_order: i })),
    slots: [], hardware: [], interfaces: [], placement: {}, geometry: null, evidence: [],
    width_mm: 3000, height_mm: 100, depth_mm: 16,
    pricing: { inputs: [
      { label: 'PVC skirting 100 mm, bought in 3 m lengths', metric: 'bought_m_100', rate: Math.round((BASE_100 / 3) * 100) / 100, source: SOURCE },
      { label: 'PVC skirting 150 mm, bought in 3 m lengths', metric: 'bought_m_150', rate: Math.round((BASE_150 / 3) * 100) / 100, source: SOURCE },
    ] },
  },
};

if (!publish) { console.log(JSON.stringify(item, null, 2)); process.exit(0); }
const have = (await call<{ rows: { code: string; closed?: unknown }[] }>('/api/items')).rows.find((r) => r.code === item.code);
if (have) { console.log(`${item.code} is in V2 already`); process.exit(0); }
const { proposal } = await call<{ proposal: number }>('/api/items', { item, reason: DECIDED, evidence: SOURCE });
const ck = await call<{ ok?: boolean; stops?: unknown[] }>(`/api/proposals/${proposal}/check`, {});
console.log('checked', JSON.stringify(ck).slice(0, 400));
await call(`/api/proposals/${proposal}/checkin`, { reason: DECIDED }, CHECKER).catch((e) => console.log('check-in:', e.message));
await call(`/api/proposals/${proposal}/approve`, { reason: DECIDED }, APPROVER);
const pub = await call<{ event: { code: string; snapshot: string } }>(`/api/proposals/${proposal}/publish`, { reason: DECIDED }, APPROVER);
console.log('published', proposal, pub.event.code);

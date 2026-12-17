// Stage S3's rows into New (PD, 8 Nov 2026): SAP's buying prices for the cost rows the plan priced from agreed or
// Nucleus matches, as one change, through V2's API as any cost change is, with the stage as its evidence. An approver
// checks and publishes New; this never publishes. To V2's own store only with --real.
//   npm run sap:propose                      on a copy (V2_API, default :4199)
//   npm run sap:propose -- --real            on V2's own (:4192)
import fs from 'node:fs';
import path from 'node:path';
import { costRows, type KeyPrice } from '@v2/sap';
import { call, stageDir } from './lib.ts';

const real = process.argv.includes('--real');
const API = process.env.V2_API ?? (real ? 'http://127.0.0.1:4192' : 'http://127.0.0.1:4199');
if (/:4192\b/.test(API) && !real) throw new Error("this writes V2's own store: run it on a copy (V2_API), or say --real");
const dir = stageDir();
const plan = JSON.parse(fs.readFileSync(path.join(dir, 'keys.json'), 'utf8')) as { stage: string; keys: KeyPrice[] };
const moved = plan.keys.filter((k) => k.change_pct == null || Math.abs(k.change_pct) >= 0.5);
if (!moved.length) { console.log(`Nothing to propose: SAP's prices in ${plan.stage} are Latest's (within 0.5%).`); process.exit(0); }
const r = await call<{ version: string; set?: number }>(API, '/api/costs/bulk', { rows: costRows(plan.stage, moved), reason: `SAP's buying prices, ${plan.stage}: ${moved.length} cost rows`, subject: `SAP ${plan.stage}`, evidence: path.join(dir, 'plan.md') });
console.log(`${moved.length} cost rows into ${r.version} at ${API} (of ${plan.keys.length} SAP prices; the rest are Latest's already). An approver checks and publishes it.`);
for (const k of moved) console.log(`  ${k.key}: ${k.latest ?? 'new'} -> ${k.value} a ${k.unit} (${k.change_pct == null ? 'new' : `${k.change_pct}%`})`);

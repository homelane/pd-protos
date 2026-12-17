// Phase 0: a consistent copy of v1's catalogue, taken through v1's own read-only snapshot endpoint
// (the one look-only staging uses), so v1's database is never opened by a second process.
// Run with v1's tsx: "<v1>/node_modules/.bin/tsx" scripts/snapshot.ts   (v1 must be running on :4100)
import fs from 'node:fs';
import path from 'node:path';
import { API, authHeaders } from '../../../SKU Creator Alterego/server/src/scripts/lib/api.ts';

const out = path.resolve(import.meta.dirname, '../work/v1-snapshot.tar.gz');
const t0 = performance.now();
const r = await fetch(`${API}/api/lookonly/snapshot`, { method: 'POST', headers: authHeaders() });
if (!r.ok) { console.error(`snapshot refused: ${r.status}`); process.exit(1); }
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.from(await r.arrayBuffer()));
console.log(`snapshot ${(fs.statSync(out).size / 1e6).toFixed(1)} MB in ${((performance.now() - t0) / 1000).toFixed(1)} s`);

// Adds kitchen styles from a source file (catalogues/kitchen-styles-*.json): the shades they need (a colour the Core
// Finish Sheet hasn't coded is added with its source, code pending) and the styles, each citing its HomeLane design.
// Styles arrive proposed; a Category checker approves them on the Kitchen styles page. A style already approved is
// left as it is.
//
// Usage: npm run add:styles -w server -- <file.json>      ACTOR defaults to "PD via Claude"

import fs from 'node:fs';
import path from 'node:path';
import { API, ACTOR, authHeaders } from './lib/api.js';

const file = process.argv[2];
if (!file) { console.error('Usage: npm run add:styles -w server -- <file.json>'); process.exit(1); }

const doc = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) as { shades?: unknown[]; styles: unknown[] };
const r = await fetch(`${API}/api/kitchen-styles/import`, {
  method: 'POST', headers: { 'content-type': 'application/json', 'x-actor': ACTOR, ...authHeaders() }, body: JSON.stringify({ shades: doc.shades ?? [], styles: doc.styles }),
});
const out = await r.json().catch(() => ({}));
if (!r.ok) { console.error(`Import refused: ${(out as { error?: string; message?: string }).error ?? (out as { message?: string }).message ?? r.status}`); process.exit(1); }
console.log(out);

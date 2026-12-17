// Deletes the local database and stored files, then rebuilds schema + seed.
// Stop the server first: PGlite allows one process per data directory.
import fs from 'node:fs';
import { config } from '../config.js';

fs.rmSync(config.dataDir, { recursive: true, force: true });
fs.rmSync(config.storageDir, { recursive: true, force: true });

const { applySchema, migrate } = await import('../db.js');
const { buildFresh } = await import('../db/seed.js');
const built = await buildFresh(applySchema, migrate);
console.log(`Built: ${built.applied.length} migrations; sample SKUs`, built.versions);
process.exit(0);

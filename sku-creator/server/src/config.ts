import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(here, '..');
export const PROJECT_ROOT = path.resolve(SERVER_ROOT, '..');

const hasCredential = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
// look only (lookOnly.ts): a snapshot of the catalogue to browse at SpaceCraft's /catalogue, nothing changed, no Claude
const lookOnly = process.env.SKU_LOOK_ONLY === '1';
const aiSetting = lookOnly ? 'off' : (process.env.SKU_AI ?? 'auto').toLowerCase();

export const config = {
  port: Number(process.env.PORT ?? 4100),
  host: process.env.HOST ?? '127.0.0.1',
  dataDir: path.resolve(SERVER_ROOT, process.env.SKU_DATA_DIR ?? '.data/pglite'),
  storageDir: path.resolve(SERVER_ROOT, process.env.SKU_STORAGE_DIR ?? 'storage'),
  schemaFile: path.resolve(PROJECT_ROOT, 'db/schema.sql'),
  migrationsDir: path.resolve(PROJECT_ROOT, 'db/migrations'),
  // the design platform's module export (Nucleus CSVs); imported into the module library on first start
  nucleusDir: path.resolve(PROJECT_ROOT, process.env.SKU_NUCLEUS_DIR ?? '../../HLCatalog/Catalogue Awareness AI - Base Data/Nucleus Dump AI'),
  webDist: path.resolve(PROJECT_ROOT, 'web/dist'),
  lookOnly,
  /** the address look only is reached at (SpaceCraft's /catalogue), for the addresses in what it sends */
  lookBase: (process.env.SKU_LOOK_BASE ?? '').replace(/\/$/, ''),
  /** the catalogue look only shows: a snapshot the master dumped (npm run lookonly:stage), opened in memory */
  lookSnapshot: process.env.SKU_LOOK_SNAPSHOT ?? null,
  maxUploadBytes: 40 * 1024 * 1024,
  ai: {
    enabled: aiSetting === 'fake' || aiSetting === 'on' || (aiSetting === 'auto' && hasCredential),
    /** SKU_AI=fake: a scripted stand-in model for testing the chat flow without API calls */
    fake: aiSetting === 'fake',
    reason: aiSetting === 'fake'
      ? 'Scripted test model: no API calls, for testing the chat flow only'
      : aiSetting === 'off'
        ? 'Turned off (SKU_AI=off)'
        : hasCredential ? 'Claude is connected' : 'Add ANTHROPIC_API_KEY to server/.env to turn on Claude',
    model: aiSetting === 'fake' ? 'test-model (scripted)' : process.env.SKU_AI_MODEL ?? 'claude-sonnet-5-5',
    effort: (process.env.SKU_AI_EFFORT ?? 'medium') as 'low' | 'medium' | 'high' | 'xhigh' | 'max',
    /** a chat stops calling Claude once it has spent this much (USD, list price) */
    chatBudgetUsd: Number(process.env.SKU_CHAT_BUDGET_USD ?? 2),
  },
};

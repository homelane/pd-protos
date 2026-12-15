// Where things are. The app keeps its own store (.data, never in git), reads SKU Creator V2's catalogue and draws with
// V2's own geometry code, and reads and writes Homebook's ledger (the sandbox on 5280 by default, as every app does).
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '..');
export const PROTOS = path.resolve(ROOT, '..');
export const V2_DIR = path.join(PROTOS, 'SKU Creator V2');
export const DATA = () => process.env.FACTORY_DATA ?? path.join(ROOT, '.data');
export const LEDGER = () => process.env.FACTORY_LEDGER ?? 'http://127.0.0.1:5280';
export const V2_URL = process.env.FACTORY_V2 ?? 'http://127.0.0.1:4192';
export const PORT = Number(process.env.FACTORY_PORT ?? 5270);

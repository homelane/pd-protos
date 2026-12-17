import { resolve } from 'node:path';

// Where the website keeps its test leads and funnel events: .data in the project, or SITE_DATA_DIR
// (the Protos story test points it at a throwaway folder, so its runs never touch these files).
// On Vercel only /tmp can be written, and it is wiped between visits: leads there are not kept.
const DEFAULT_DIR = typeof __DEPLOY__ !== 'undefined' && __DEPLOY__ === 'vercel' ? '/tmp/aeo-site-data' : '.data';
export const dataFile = (name: string) => resolve(process.cwd(), process.env.SITE_DATA_DIR ?? DEFAULT_DIR, name);

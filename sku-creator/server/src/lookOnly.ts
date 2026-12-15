// SKU Creator, look only (PD, 26 Oct 2026: "We will go ahead with the look only"; at /catalogue on SpaceCraft's address,
// behind SpaceCraft's sign-in and access list, MRP and offer price shown). The same server, started with SKU_LOOK_ONLY=1
// on a snapshot of the catalogue taken at a live restart: it answers a fixed list of reads and nothing else, and shapes
// each answer to what a colleague may see. Never a cost, a rate, a margin, the price rule, made-up usage, who approved
// what, a draft or anything discontinued; never a write, Claude or a release. The page (web, VITE_LOOK_ONLY) hides the
// making and checking screens; this is what holds when someone asks the server directly.
// npm run lookonly:check -w server crawls a running look-only server and fails on anything that should not be there.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import fs from 'node:fs';
import path from 'node:path';
import { config, PROJECT_ROOT } from './config.js';
import { db, one, rows } from './db.js';
import { identify } from './services/auth.js';

type Obj = Record<string, any>;
const pick = (o: Obj, keys: string[]): Obj => Object.fromEntries(keys.filter((k) => o && k in o).map((k) => [k, o[k]]));
const NO_USE = { projects: 0, units: 0, in_flight: 0, designs: 0, last: null, months: [], by_stage: {}, last_install_by: null };
const gone = (x: { state?: string; status?: string }) => x.state === 'discontinued' || x.status === 'discontinued';

const SKU_FIELDS = ['code', 'name', 'sku_id', 'version_id', 'module_id', 'status', 'closeups', 'category_code', 'category_name', 'kind', 'width_mm', 'group', 'group_label',
  'product_line', 'thumbnail', 'price', 'state', 'because', 'because_label', 'parts'];
const INPUT_FIELDS = ['ref', 'cls', 'label', 'unit', 'finish', 'hex', 'texture_url', 'hl_code', 'on_sheet', 'own_status', 'handle', 'state', 'built', 'offered', 'default_of', 'styles'];
const input = (i: Obj) => ({ ...pick(i, INPUT_FIELDS), rate_key: null, rate: null, usage: NO_USE, switched: null });

/** each read the pages make, and what its answer may carry */
const SHAPE: [RegExp, (b: any) => unknown][] = [
  [/^\/api\/meta$/, (b) => ({ ...b, ai: { enabled: false, reason: 'Look only', model: null } })],
  [/^\/api\/auth\/me$/, () => ({ required: false, name: null, mode: 'look', people: [] })],
  [/^\/api\/team$/, () => []],
  [/^\/api\/pipeline$/, (b) => ({ drafts: 0, in_check: 0, my_drafts: 0, to_check: 0, checker: false, live: b.live })],
  [/^\/api\/control$/, (b) => {
    const skus = b.skus.filter((s: Obj) => !gone(s)), codes = new Set(skus.map((s: Obj) => s.code));
    return { at: b.at, source: b.source, simulated: false, as_of: b.as_of, window_days: b.window_days, notes: [], stages: b.stages, in_flight_stages: b.in_flight_stages,
      classes: b.classes, totals: { projects: 0, in_flight: 0, designs: 0, skus: skus.length, costed: 0 },
      skus: skus.map((s: Obj) => ({ ...pick(s, SKU_FIELDS), usage: NO_USE, flag: null })),
      inputs: b.inputs.filter((i: Obj) => !gone(i)).map(input),
      groups: b.groups.map((g: Obj) => ({ ...g, codes: g.codes.filter((c: string) => codes.has(c)) })).filter((g: Obj) => g.codes.length),
      coverage: [], flags: [], switches: [] };
  }],
  [/^\/api\/control\/item$/, (b) => {
    const base = { ref: b.ref, kind: b.kind, label: b.label, state: b.state, because: b.because ?? null, because_label: b.because_label ?? null,
      switched: null, usage: NO_USE, in_flight_projects: [], simulated: false, as_of: b.as_of, history: [] };
    if (b.kind === 'sku') return { ...base,
      sku: pick(b.sku, ['code', 'name', 'sku_id', 'version_id', 'status', 'closeups', 'category', 'kind', 'width_mm', 'height_mm', 'depth_mm', 'module_code', 'module_class', 'price', 'thumbnail',
        'product_line', 'brand', 'shutter_finishes', 'default_shutter', 'default_shade', 'handles']),
      // what it is made of, by the piece: never what each piece costs
      bom: b.bom ? b.bom.filter((l: Obj) => !gone(l)).map((l: Obj) => ({ ...pick(l, ['ref', 'group', 'item', 'qty', 'unit', 'state']), rate: null, amount: null })) : null,
      offers: (b.offers ?? []).filter((o: Obj) => !gone(o)),
      group: { ...pick(b.group, ['key', 'label', 'rule']), siblings: (b.group?.siblings ?? []).filter((s: Obj) => !gone(s)).map((s: Obj) => ({ ...s, projects: 0, in_flight: 0 })) },
      needs: b.needs ?? [] };
    return { ...base, input: input(b.input), users: (b.users ?? []).filter((u: Obj) => !gone(u)).map((u: Obj) => ({ ...u, projects: 0, in_flight: 0 })),
      styles: b.styles ?? [], nearest: (b.nearest ?? []).filter((n: Obj) => !gone(n)), closeup: b.closeup ?? null };
  }],
  // the SKU list the search and the tiles' pictures read (api.library): live ones, who made or approved them left out
  [/^\/api\/skus$/, (b) => b.filter((r: Obj) => r.status === 'current' && r.current_version_id).map((r: Obj) => ({
    ...pick(r, ['id', 'code', 'name', 'kind', 'status', 'category_code', 'category_name', 'current_version_id', 'live_version_no', 'live_at', 'live_width_mm', 'live_depth_mm', 'live_height_mm',
      'live_thumbnail_key', 'live_build']),
    // the live version's build and picture: live_* when a newer draft exists, else the row's own (the latest is the live one)
    ...(() => { const same = r.latest_version_id === r.current_version_id, build = r.live_build ?? (same ? r.build : null), thumb = r.live_thumbnail_key ?? (same ? r.thumbnail_key : null);
      return { build, live_build: build, thumbnail_key: thumb, live_thumbnail_key: thumb }; })(),
    latest_version_id: r.current_version_id, latest_version_no: r.live_version_no, latest_state: 'published', reference_count: 0, error_count: 0 }))],
  [/^\/api\/shades$/, (b) => ({ finishes: b.finishes, imported: null, shades: b.shades.filter((s: Obj) => s.status === 'current').map((s: Obj) => pick(s, ['code', 'name', 'finish_code',
    'hl_code', 'shade_no', 'preview_hex', 'texture_url', 'family', 'surface', 'use_on', 'availability', 'vendor', 'status', 'colour_source', 'colour_ref', 'sheet', 'sheet_code', 'used_by_skus', 'used_by_styles'])) })],
  [/^\/api\/kitchen-styles$/, (b) => ({ ...b, styles: b.styles.filter((s: Obj) => s.status === 'approved').map((s: Obj) => {
    const { approved_by, created_by, edited_by, problems, ...rest } = s; void approved_by; void created_by; void edited_by; void problems;
    return { ...rest, approved_by: null, created_by: null, edited_by: [], problems: [] }; }) })],
  // a SKU, for its 3D close-up: what it is built from, never its pricing, evidence, references or history
  [/^\/api\/skus\/[0-9a-f-]{36}$/, (b) => ({
    sku: pick(b.sku, ['id', 'code', 'name', 'kind', 'status', 'category_code', 'category_name', 'current_version_id', 'product_line_code', 'brand', 'aliases']),
    version: { ...pick(b.version, ['id', 'sku_id', 'version_no', 'state', 'label', 'generator_key', 'parameters', 'width_mm', 'depth_mm', 'height_mm', 'mount', 'slots', 'geometry', 'hardware',
      'interfaces', 'placement', 'pricing_model']), pricing: {}, evidence: [], notes: null,
      assets: (b.version.assets ?? []).filter((a: Obj) => a.role === 'thumbnail' || a.role === 'model') },
    versions: [], references: [], events: [], validation: [], matches: [], rules: null, rule_context: null, price_rule: null })],
  [/^\/api\/catalogue\/sync$/, (b) => ({ every_min: null, running: false, trigger: null, started_at: null, finished_at: null, last_error: null, output: [], next_check_at: null, up_to_date: true,
    impact: null, last_release: b.last_release ? pick(b.last_release, ['id', 'no', 'at', 'count', 'retired']) : null })],
];
// read without a shape: drawn from a live version, a picture, the storefront's files (its two data files shaped below)
const OPEN: RegExp[] = [/^\/api\/versions\/[0-9a-f-]{36}\/(model\.glb|plan\.svg|elevation\.svg)$/, /^\/files\/[A-Za-z0-9._/-]+$/, /^\/storefront\/.*$/];
// the page's own files and its four screens (web/dist built with VITE_LOOK_ONLY)
const PAGE = /^\/((live|shop|styles|parts)\/?)?$|^\/(assets\/.+|[a-z0-9-]+\.(svg|ico|png))$/;

// a sentence (or a search segment) that speaks of what a piece costs us: left out of what the storefront's text says
const COSTLY = /costs? us|buying price|\bmargin\b|\bmarkup\b|price rule|transfer price/i;
function clean(v: unknown): unknown {
  if (typeof v === 'string') return COSTLY.test(v) ? v.split(/ \| /).map((seg) => seg.split(/(?<=\.)\s+/).filter((x) => !COSTLY.test(x)).join(' ')).filter(Boolean).join(' | ') : v;
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)]));
  return v;
}

/** the storefront's two data files: the index and each card, without what the piece costs us, its checks or its margin */
export function storefrontIndex(d: Obj) { return clean(storefrontIndexRaw(d)) as Obj; }
function storefrontIndexRaw(d: Obj) {
  // the offer every client gets is shown (each class's default discount); its margins, markups and deepest discount are not
  const classes = Object.fromEntries(Object.entries(d.meta?.policy?.classes ?? {}).map(([k, c]: [string, any]) => [k, { label: c.label, discount: { min: c.discount?.min ?? null } }]));
  return { ...d, meta: { ...pick(d.meta, ['built_at', 'release', 'live_skus', 'units', 'design_fee']), offer: pick(d.meta.offer ?? {}, ['label', 'min_order', 'below']),
    policy: { gst_pct: d.meta?.policy?.gst_pct ?? null, classes } },
    cards: (Array.isArray(d.cards) ? d.cards : Object.values(d.cards)).filter((c: Obj) => !gone(c)).map((c: Obj) => { const { fail, warn, ...rest } = c; void fail; void warn; return rest; }) };
}
export function storefrontCard(c: Obj) {
  const { why, checks, text, store_name, ...rest } = c; void why; void checks; void text; void store_name;
  return clean({ ...rest, price: c.price ? pick(c.price, ['mrp', 'unit', 'offer', 'offer_pct', 'min_order', 'small', 'small_pct', 'at']) : null }) as Obj;
}
export const SHAPERS = { SHAPE, storefrontIndex, storefrontCard };

export async function lookOnly(app: FastifyInstance) {
  const base = config.lookBase;
  // the pictures it may send: each live SKU's thumbnail at its live version, and each current shade's texture
  const files = new Set((await rows<{ k: string }>(FILES_SQL)).map((r) => r.k));
  const live = async (versionId: string) => !!(await one(`select 1 as ok from sku where current_version_id = $1 and status = 'current'`, [versionId]));

  app.addHook('onRequest', async (req: FastifyRequest, reply: FastifyReply) => {
    const url = req.url.split('?')[0];
    if (req.method !== 'GET' && req.method !== 'HEAD') return reply.code(403).send({ error: 'Look only: nothing here can be changed.' });
    if (url.startsWith('/files/') && !files.has(decodeURIComponent(url.slice(7)))) return reply.code(404).send({ error: 'Not found' });
    const v = url.match(/^\/api\/versions\/([0-9a-f-]{36})\//);
    if (v && !(await live(v[1]))) return reply.code(404).send({ error: 'Not found' });
    // a SKU only at its live version
    const k = url.match(/^\/api\/skus\/([0-9a-f-]{36})$/);
    if (k) {
      const want = new URLSearchParams(req.url.split('?')[1] ?? '').get('version');
      const r = await one<{ v: string }>(`select current_version_id as v from sku where id = $1 and status = 'current'`, [k[1]]);
      if (!r?.v || (want && want !== r.v)) return reply.code(404).send({ error: 'Not found' });
    }
    if (url === '/storefront/data/catalogue.txt') return reply.code(404).send({ error: 'Not found' });
    if (!SHAPE.some(([re]) => re.test(url)) && !OPEN.some((re) => re.test(url)) && !PAGE.test(url)) return reply.code(404).send({ error: 'Not found' });
  });
  // each answer shaped to what may be seen
  app.addHook('preSerialization', async (req: FastifyRequest, reply: FastifyReply, payload: unknown) => {
    const url = req.url.split('?')[0], s = SHAPE.find(([re]) => re.test(url));
    return s && reply.statusCode < 300 && payload && typeof payload === 'object' ? s[1](payload) : payload;
  });
  // addresses in what it sends, under the address it is reached at (/catalogue on SpaceCraft's)
  if (base) app.addHook('onSend', async (_req: FastifyRequest, reply: FastifyReply, payload: unknown) => {
    const loc = reply.getHeader('location');
    if (typeof loc === 'string' && loc.startsWith('/') && !loc.startsWith(`${base}/`)) reply.header('location', `${base}${loc}`);
    const type = String(reply.getHeader('content-type') ?? '');
    if (typeof payload !== 'string' || !/json/.test(type)) return payload;
    return payload.replace(/"\/(files|api|storefront)\//g, `"${base}/$1/`);
  });
  // the storefront: its page told it is look only, its two data files shaped
  const SITE = process.env.SKU_STOREFRONT_SITE ?? path.join(PROJECT_ROOT, 'storefront', 'site');
  const json = (f: string) => JSON.parse(fs.readFileSync(f, 'utf8'));
  app.get('/storefront/', async (_req, reply) => reply.type('text/html').header('cache-control', 'no-store')
    .send(fs.readFileSync(path.join(SITE, 'index.html'), 'utf8').replace('<head>', '<head><script>window.SF_LOOK = true</script>')));
  app.get('/storefront/data/index.json', async (_req, reply) => reply.header('cache-control', 'no-store').send(storefrontIndex(json(path.join(SITE, 'data', 'index.json')))));
  app.get('/storefront/data/cards/:file', async (req, reply) => {
    const f = (req.params as { file: string }).file;
    if (!/^[A-Za-z0-9._-]+\.json$/.test(f) || !fs.existsSync(path.join(SITE, 'data', 'cards', f))) return reply.code(404).send({ error: 'Not found' });
    const c = json(path.join(SITE, 'data', 'cards', f));
    return gone(c) ? reply.code(404).send({ error: 'Not found' }) : storefrontCard(c);
  });
}

// ------------------------------------------------------------------------------------------------- on the master --
// What a live restart takes (SpaceCraft deploy/mac/stage.sh, through npm run lookonly:stage -w server): the database as
// it stands, dumped by this process (the one that holds it: never opened from a second), and the pictures look only may
// send. For local scripts with the service token only.
const FILES_SQL = `select f.storage_key as k from sku s join sku_version_asset a on a.version_id = s.current_version_id and a.role = 'thumbnail' join asset f on f.id = a.asset_id where s.status = 'current'
  union select f.storage_key from shade h join asset f on f.id = h.texture_asset_id where h.status = 'current'`;
export async function lookOnlySnapshotRoutes(app: FastifyInstance) {
  const service = async (req: FastifyRequest, reply: FastifyReply) => {
    if ((await identify(req)).mode !== 'service') { reply.code(403).send({ error: 'For local scripts with the service token only.' }); return false; }
    return true;
  };
  app.post('/api/lookonly/snapshot', async (req, reply) => {
    if (!(await service(req, reply))) return;
    const blob = await db.dumpDataDir('gzip');
    return reply.type('application/gzip').header('cache-control', 'no-store').send(Buffer.from(await blob.arrayBuffer()));
  });
  app.get('/api/lookonly/files', async (req, reply) => {
    if (!(await service(req, reply))) return;
    return { files: (await rows<{ k: string }>(FILES_SQL)).map((r) => r.k) };
  });
}

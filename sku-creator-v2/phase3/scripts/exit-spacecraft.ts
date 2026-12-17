// Phase 3's exit test (docs/v2-architecture.md): an approved item is in SpaceCraft within a minute. On a copy of v2's
// store (phase3/work/, thrown away after) with v2's server on a free port, SpaceCraft v3 (:5199) opened in a headless
// Chrome with ?catalogue=v2 pointing at it. A new module family, made from B2S, goes through the API: proposed, checked,
// approved by a person, published. Timed from the approval: the page hears it on the feed, reloads, and has the unit to
// place (MODULES, the palette's MOD_ORDER, HL_ROLE for the first design), priced as v2 prices it. No home is opened or
// saved; SpaceCraft's homes are counted before and after.
//   npm run phase3:exit     (SpaceCraft on :5199: npm run up; v2's own server need not run)
import fs from 'node:fs';
import path from 'node:path';
import { configure } from '@v2/engine';
import type { VersionFull } from '@v2/geometry';
import { Store } from '@v2/store';
import { createServer } from '../../packages/server/src/server.ts';
import { spacecraftRoutes } from '../../packages/server/src/spacecraft.ts';
import { copyStore, ROOT, STORE_DIR } from '../../phase2/scripts/lib.ts';
// the release gate's own headless Chrome (Protos tools): its own profile, nothing leaves the machine
const { launch } = await import(path.resolve(ROOT, '../tools/release/chrome.mjs')) as { launch: (o: { profile: string }) => Promise<{ go(u: string): Promise<void>; eval<T = unknown>(x: string): Promise<T>; until<T = unknown>(x: string, o?: { timeoutMs?: number; every?: number }): Promise<T | null>; shot(f: string): Promise<string>; close(): Promise<void>; errors: string[] }> };

const SC = process.env.SC_URL ?? 'http://localhost:5199';
const HOMES = path.resolve(ROOT, '../SpaceCraft Alterego/spacecraft-homes');
const WORK = path.join(ROOT, 'phase3/work');
const countHomes = () => (fs.existsSync(HOMES) ? fs.readdirSync(HOMES).length : 0);
if (fs.existsSync(`${STORE_DIR}.lock`)) throw new Error("v2's store is open (its server?): stop it first, the test runs on a copy");
if (!(await fetch(`${SC}/editor.html`).then((r) => r.ok).catch(() => false))) throw new Error(`SpaceCraft is not up at ${SC}: npm run up`);

fs.rmSync(WORK, { recursive: true, force: true });
// a copy of V2's store: its Postgres cloned (dropped on close), or its PGlite folder copied
const store = await copyStore(path.join(WORK, 'store'));
const TOKEN = 'exit-test';
const app = createServer({ store, token: TOKEN, bundle: path.join(ROOT, 'dist/v2-engine.js'), routes: await spacecraftRoutes(store) });
const V2 = `http://127.0.0.1:${await app.listen()}`;
const post = async (p: string, body: unknown) => { const r = await fetch(V2 + p, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(body) }); const j = await r.json(); if (!r.ok) throw new Error(`${p}: ${JSON.stringify(j)}`); return j; };
const homesBefore = countHomes();
const page = await launch({ profile: path.join(WORK, 'chrome') });
const ms = (a: number, b: number) => Math.round(b - a);
try {
  // SpaceCraft on v2, before: the patch is there, the new family is not
  const URL = `${SC}/editor.html?catalogue=v2&v2=${encodeURIComponent(V2)}`;
  await page.go(URL);
  const ready = await page.until<boolean>(`!!(window.SCV2 && window.HL_MODE && typeof MODULES!=='undefined' && Object.keys(MODULES).some(k=>k.startsWith('hl_')))`, { timeoutMs: 60000 });
  if (!ready) throw new Error(`SpaceCraft did not load on v2: ${page.errors.slice(0, 3).join(' | ')}`);
  if (await page.eval(`!!MODULES.hl_b2sx`)) throw new Error('hl_b2sx is already in SpaceCraft: the store copy already has it');

  // a new module family, made from the live B2S (what the Engineer agent will draft in phase 5; here, by hand)
  const live = await store.live(), b2s = live.find((l) => l.code === 'B2S')!;
  const src = (await store.items()).get(`${b2s.sku_id}|${b2s.version_id}`)!;
  const v = structuredClone(src.version) as VersionFull;
  v.sku_id = 'sku-exit-B2SX'; v.id = 'ver-exit-B2SX'; v.version_no = 1;
  (v.geometry as { module: { code: string; name?: string } }).module.code = 'B2SX';
  // a new family must pass its check outright: Nucleus has no price for a knob yet (nx.price.handle), so this one is
  // offered with a bar handle or none
  for (const p of v.parameters) if (p.key === 'handle' && Array.isArray(p.options)) { p.options = (p.options as { value: string }[]).filter((o) => o.value !== 'knob') as typeof p.options; if (p.default_value === 'knob') p.default_value = 'bar'; }
  const item = { sku_id: v.sku_id, version_id: v.id, code: 'B2SX', name: 'Base Cabinet 2 Shutter, exit test family', category_code: src.category_code, version: v };

  const t0 = performance.now();
  const { proposal } = await post('/api/items', { by: 'exit test', item, from: 'B2S', reason: 'phase 3 exit test, on a copy' }) as { proposal: number };
  const check = await post(`/api/proposals/${proposal}/check`, { by: 'exit test' }) as { ok: boolean; stops: string[]; settings: number; finishes: number; priced: number; ms: number };
  if (!check.ok) throw new Error(`the item check stops it: ${check.stops.join('; ')}`);
  const tChecked = performance.now();
  // a new module is checked in by the core design team first (PD, 7 Nov 2026), by someone who did not make it
  await post(`/api/proposals/${proposal}/checkin`, { by: 'core design (exit test)' });
  await post(`/api/proposals/${proposal}/approve`, { by: 'a person (exit test)' });
  const tApproved = performance.now();
  const pub = await post(`/api/proposals/${proposal}/publish`, { by: 'a person (exit test)' }) as { event: { id: number } };
  const tPublished = performance.now();

  // the page hears it on the feed and says so; Reload, as the designer would
  const heard = await page.until<string>(`(document.getElementById('scCatNotice')||{}).dataset && document.getElementById('scCatNotice').dataset.v2`, { timeoutMs: 60000, every: 100 });
  const tHeard = performance.now();
  if (!heard || !heard.includes('B2SX')) throw new Error('SpaceCraft did not hear it on the feed within a minute');
  await page.shot(path.join(ROOT, 'phase3/results/exit-notice.png'));
  await page.go(URL);
  const inIt = await page.until<boolean>(`!!(window.SCV2 && typeof MODULES!=='undefined' && MODULES.hl_b2sx && MOD_ORDER.includes('hl_b2sx'))`, { timeoutMs: 60000, every: 100 });
  const tIn = performance.now();
  if (!inIt) throw new Error(`hl_b2sx did not reach SpaceCraft: ${page.errors.slice(0, 3).join(' | ')}`);

  // in SpaceCraft as v2 prices it: at its own size, and made to measure
  const sc = await page.eval<{ price: number; at900: number; role: string; inRole: boolean; glb: boolean; release: string }>(`(function(){ var d=MODULES.hl_b2sx;
    return { price:HL_PRICE(d, d.wFt, d.heightFt, d.depthFt, null).price, at900:HL_PRICE(d, 900/304.8, d.heightFt, d.depthFt, null).price,
      role:d.hl.role, inRole:(HL_ROLE[d.hl.role]||[]).includes('hl_b2sx'), glb:!!(d.hl.glb && d.hl.glb.length>1000), release:JSON.stringify(HL_CATALOGUE.v2) }; })()`);
  const lv = await store.version((await store.latestId())!);
  const ctx = { version: lv, card: await store.cardShape(), vocab: await store.vocab() };
  const own = (await configure({ ...item, version: v }, {}, ctx)).boq.price!;
  const at900 = (await configure({ ...item, version: v }, { params: { width_mm: 900 } }, ctx)).boq.price!;
  const width = v.parameters.find((p) => p.key === 'width_mm');

  const result = {
    at: new Date().toISOString(), spacecraft: SC, store_copy_of: STORE_DIR, latest: lv.id,
    item: { code: 'B2SX', made_from: 'B2S', check: { settings: check.settings, finishes: check.finishes, priced: check.priced, ms: check.ms } },
    seconds: {
      submit_to_checked: ms(t0, tChecked) / 1000, approved_to_published: ms(tApproved, tPublished) / 1000,
      published_to_heard: ms(tPublished, tHeard) / 1000, heard_to_in_spacecraft: ms(tHeard, tIn) / 1000,
      approved_to_in_spacecraft: ms(tApproved, tIn) / 1000,
    },
    in_spacecraft: { modules: true, palette: true, role: sc.role, first_design_can_pick_it: sc.inRole, model: sc.glb, v2: JSON.parse(sc.release) },
    // to the rupee: V2 prices a module by Nucleus's bill to the paisa, SpaceCraft quotes whole rupees
    price: { spacecraft: sc.price, v2: own, same: own != null && sc.price === Math.round(own), at_900_wide: { spacecraft: sc.at900, v2: at900, differs_by: sc.at900 - at900, width_range: width && `${width.min_value} to ${width.max_value} by ${width.step}` } },
    event: pub.event.id,
    homes: { before: homesBefore, after: countHomes() },
    page_errors: page.errors.slice(0, 5),
    passed: false,
  };
  result.passed = result.seconds.approved_to_in_spacecraft < 60 && result.price.same && sc.inRole && sc.glb && result.homes.before === result.homes.after;
  fs.mkdirSync(path.join(ROOT, 'phase3/results'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'phase3/results/exit-spacecraft.json'), JSON.stringify(result, null, 1));
  console.log(JSON.stringify(result, null, 1));
  if (!result.passed) process.exitCode = 1;
} finally {
  await page.close();
  await app.close();
  await store.close();
  fs.rmSync(path.join(WORK, 'store'), { recursive: true, force: true });
  fs.rmSync(path.join(WORK, 'chrome'), { recursive: true, force: true });
}

// Phase 4's exit test (docs/v2-architecture.md): every layer can be changed by a person on a screen, with undo. On a
// copy of v2's store (phase4/work/, thrown away after) with v2's server and its screens on a free port, a headless
// Chrome does what a person does: types a name, changes a master, a shade's look, a cost, the policy, a rule's tier, an
// item and a price version on their screens, then undoes each from Activity. After each undo the layer is as it was:
// the same master row, the same rows in New as in Latest, the same live item version, the same Latest content.
//   npm run phase4:exit      (v2's own server stopped: the test copies the store, and a store open in a server is not
//                             copied whole)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Store } from '@v2/store';
import { createServer } from '../../packages/server/src/server.ts';
import { ROOT, STORE_DIR } from '../../phase2/scripts/lib.ts';
const { launch } = await import(path.resolve(ROOT, '../tools/release/chrome.mjs')) as { launch: (o: { profile: string; width?: number; height?: number }) => Promise<{ go(u: string): Promise<void>; eval<T = unknown>(x: string): Promise<T>; until<T = unknown>(x: string, o?: { timeoutMs?: number; every?: number }): Promise<T | null>; shot(f: string): Promise<string>; close(): Promise<void>; errors: string[] }> };

const WORK = path.join(ROOT, 'phase4/work'), SHOTS = path.join(ROOT, 'phase4/results/screens');
const PERSON = 'a person (exit test)';
// a store open in a running server is not copied; one its process left without closing is opened once and closed,
// which recovers it, before it is copied
if (fs.existsSync(`${STORE_DIR}.lock`)) {
  const pid = Number(fs.readFileSync(`${STORE_DIR}.lock`, 'utf8'));
  let alive = false;
  try { process.kill(pid, 0); alive = true; } catch { /* gone */ }
  if (alive) throw new Error(`v2's store is open in process ${pid} (its server?): stop it first, the test runs on a copy`);
  await (await Store.open(STORE_DIR)).close();
}
fs.rmSync(WORK, { recursive: true, force: true });
fs.cpSync(STORE_DIR, path.join(WORK, 'store'), { recursive: true });
const built = spawnSync(process.execPath, [path.join(ROOT, 'packages/web/build.mjs')], { stdio: 'pipe' });
if (built.status !== 0) throw new Error(`the screens did not build: ${built.stderr}`);
const store = await Store.open(path.join(WORK, 'store'));
const TOKEN = 'exit-test';
const app = createServer({ store, token: TOKEN, web: path.join(ROOT, 'packages/web/dist'), media: path.join(path.dirname(STORE_DIR), 'media') });
const V2 = `http://127.0.0.1:${await app.listen()}`;
const api = async <T>(p: string): Promise<T> => { const r = await fetch(V2 + p, { headers: { authorization: `Bearer ${TOKEN}` } }); const j = await r.json(); if (!r.ok) throw new Error(`${p}: ${JSON.stringify(j)}`); return j as T; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(f: () => Promise<T | null | undefined | false>, what: string, ms = 60000): Promise<T> {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = await f().catch(() => null); if (v) return v as T; await sleep(150); }
  throw new Error(`waited ${ms / 1000} s for ${what}`);
}

type Change = { id: number; action: string; subject: string; undone_by: number | null; version_id: string | null };
const lastChange = async (action: string, subject?: string) => (await api<Change[]>(`/api/activity?action=${encodeURIComponent(action)}&limit=50`)).find((c) => !subject || c.subject === subject);
const newId = async () => (await api<{ new: { id: string } | null }>('/api/overview')).new?.id ?? null;
const content = async (id: string) => (await api<{ content: string }>(`/api/versions/${encodeURIComponent(id)}`)).content;

const page = await launch({ profile: path.join(WORK, 'chrome'), width: 1440, height: 900 });
const results: { layer: string; screen: string; change: string; change_s: number; undo: string; undo_s: number; restored: boolean }[] = [];
const t = () => performance.now();
// what a person does in the page: type into a field, pick from a list, press a button
const HELP = `window.T = {
  set(sel, v) { const el = document.querySelector(sel); if (!el) throw new Error('no ' + sel); const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); return true; },
  click(sel) { const el = document.querySelector(sel); if (!el) throw new Error('no ' + sel); if (el.disabled) throw new Error(sel + ' is disabled'); el.click(); return true; },
  clickText(sel, text) { const el = [...document.querySelectorAll(sel)].find((x) => x.textContent.trim() === text); if (!el) throw new Error('no ' + text + ' in ' + sel); el.click(); return true; },
  has(sel) { return !!document.querySelector(sel); },
}; true`;
const go = async (hash: string, ready: string) => { await page.eval(`location.hash = ${JSON.stringify(hash)}; true`); if (!(await page.until(`!!document.querySelector(${JSON.stringify(ready)})`, { timeoutMs: 60000, every: 100 }))) throw new Error(`${hash}: ${ready} never showed`); };
const set = (sel: string, v: string) => page.eval(`T.set(${JSON.stringify(sel)}, ${JSON.stringify(v)})`);
const click = async (sel: string) => { await page.until(`!!document.querySelector(${JSON.stringify(sel)}) && !document.querySelector(${JSON.stringify(sel)}).disabled`, { timeoutMs: 30000, every: 100 }); return page.eval(`T.click(${JSON.stringify(sel)})`); };
/** Undo a change on Activity, as a person does: Undo, then Undo #n to be sure. */
async function undoOnActivity(id: number) {
  await go('#/activity', `tr[data-change="${id}"]`);
  await page.eval(`T.clickText('tr[data-change="${id}"] button', 'Undo')`);
  await click(`tr[data-change="${id}"] button.danger`);
  await until(async () => (await api<Change[]>('/api/activity?limit=200')).find((c) => c.id === id)?.undone_by, `change #${id} to be undone`);
}

try {
  // the exit test is a person on the copy, an Admin, so its changes land at once
  const added = await fetch(`${V2}/api/admin/people`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: JSON.stringify({ by: PERSON, name: PERSON, role: 'admin', reason: 'the exit test, on a copy' }) }).then((r) => r.json()) as { id: string };
  await page.go(`${V2}/`);
  await page.eval(HELP);
  // a person signs in: every change keeps the name
  await click(`[data-person="${added.id}"]`);
  if (!(await page.until(`!!document.querySelector('[data-testid=me]')`, { timeoutMs: 30000, every: 100 }))) throw new Error('the sign-in never finished');
  const latest0 = (await api<{ latest: { id: string } }>('/api/overview')).latest.id, content0 = await content(latest0);

  // 1. masters: a shade's ERP code
  {
    const shades = await api<{ code: string; id: number; state: string; data: { erp_code?: string | null; hex?: string | null } }[]>('/api/masters?kind=shade');
    const s = shades.find((m) => m.state === 'live' && !m.data.erp_code)!;
    const t0 = t();
    await go(`#/masters/shade/${s.code}`, '[data-testid=master-erp_code]');
    await page.eval(HELP);
    await set('[data-testid=master-erp_code]', 'EXIT-ERP-0001');
    await set('[data-testid=master-source]', 'the exit test');
    await click('[data-testid=master-save]');
    await until(async () => (await api<{ master: { data: { erp_code?: string } } }>(`/api/masters/shade/${s.code}`)).master.data.erp_code === 'EXIT-ERP-0001', 'the ERP code');
    const t1 = t();
    await page.shot(path.join(SHOTS, '1-masters.png'));
    const c = (await lastChange('master', `shade ${s.code}`))!;
    await undoOnActivity(c.id);
    const back = (await api<{ master: { id: number } }>(`/api/masters/shade/${s.code}`)).master.id;
    results.push({ layer: 'masters', screen: 'Masters', change: `shade ${s.code}: ERP code set`, change_s: +((t1 - t0) / 1000).toFixed(1), undo: `#${c.id} on Activity`, undo_s: +((t() - t1) / 1000).toFixed(1), restored: back === s.id });
  }

  // 2. looks: a shade's colour
  {
    const shades = await api<{ code: string; id: number; state: string; data: { hex?: string | null; texture?: string | null } }[]>('/api/masters?kind=shade');
    const s = shades.find((m) => m.state === 'live' && m.data.hex && !m.data.texture)!;
    const t0 = t();
    await go(`#/looks/${s.code}`, '[data-testid=look-hex]');
    await set('[data-testid=look-hex]', '#3a5f7d');
    await set('[data-testid=look-source]', 'the exit test');
    await click('[data-testid=look-save]');
    await until(async () => (await api<{ master: { data: { hex?: string } } }>(`/api/masters/shade/${s.code}`)).master.data.hex === '#3a5f7d', 'the colour');
    const t1 = t();
    await page.shot(path.join(SHOTS, '2-looks.png'));
    const c = (await lastChange('master', `shade ${s.code}`))!;
    await undoOnActivity(c.id);
    const back = (await api<{ master: { id: number } }>(`/api/masters/shade/${s.code}`)).master.id;
    results.push({ layer: 'looks', screen: 'Looks', change: `shade ${s.code}: colour ${s.data.hex} to #3a5f7d`, change_s: +((t1 - t0) / 1000).toFixed(1), undo: `#${c.id} on Activity`, undo_s: +((t() - t1) / 1000).toFixed(1), restored: back === s.id });
  }

  // 3. costs: a board's cost, into New
  const costs = await api<{ rows: { key: string; city: string; value: number }[] }>(`/api/costs?version=${latest0}`);
  // the board B2S's carcass is made of, so the publish moves real prices
const board = costs.rows.find((r) => r.key === 'boards.bwr-plywood.18' && r.city === '*') ?? costs.rows.find((r) => r.key.startsWith('boards.') && r.city === '*')!;
  {
    const t0 = t();
    await go('#/costs', `[data-testid="edit-${board.key}"]`);
    await click(`[data-testid="edit-${board.key}"]`);
    await set('[data-testid=cost-value]', String(Math.round(board.value * 1.05 * 100) / 100));
    await set('[data-testid=cost-source]', 'the exit test: a vendor letter');
    await click('[data-testid=cost-save]');
    const nid = await until(newId, 'New');
    await until(async () => (await api<{ rows: { key: string; value: number }[] }>(`/api/costs?version=${nid}`)).rows.find((r) => r.key === board.key)!.value !== board.value, 'the cost in New');
    const t1 = t();
    await page.shot(path.join(SHOTS, '3-costs.png'));
    const c = (await lastChange('cost.set'))!;
    await undoOnActivity(c.id);
    results.push({ layer: 'costs', screen: 'Costs', change: `${board.key} up 5% in New ${nid}`, change_s: +((t1 - t0) / 1000).toFixed(1), undo: `#${c.id} on Activity`, undo_s: +((t() - t1) / 1000).toFixed(1), restored: (await content(nid)) === content0 });
  }

  // 4. policy: the modular class's ceiling margin, into New
  {
    const nid = (await newId())!;
    const t0 = t();
    await go('#/policy', '[data-testid="change-class-modular"]');
    await click('[data-testid="change-class-modular"]');
    await set('[data-testid=policy-ceiling]', '62');
    await set('[data-testid=policy-source]', 'the exit test');
    await click('[data-testid=policy-save]');
    await until(async () => (await api<{ policy: { classes: { modular: { margin: { ceiling: number } } } } }>(`/api/policy?version=${nid}`)).policy.classes.modular.margin.ceiling === 0.62, 'the ceiling in New');
    const t1 = t();
    await page.shot(path.join(SHOTS, '4-policy.png'));
    const c = (await lastChange('policy.set'))!;
    await undoOnActivity(c.id);
    results.push({ layer: 'policy', screen: 'Policy', change: 'modular ceiling margin set to a test value in New', change_s: +((t1 - t0) / 1000).toFixed(1), undo: `#${c.id} on Activity`, undo_s: +((t() - t1) / 1000).toFixed(1), restored: (await content(nid)) === content0 });
  }

  // 5. rules: a good-to-have made a must-have, into New
  {
    const nid = (await newId())!;
    const rules = await api<{ rules: { id: string; tier: string | null; changeable: boolean; basis: string }[] }>(`/api/rules?version=${nid}`);
    const r = rules.rules.find((x) => x.changeable && x.tier === 'good' && x.basis !== 'convention')!;
    const t0 = t();
    await go('#/rules', `[data-testid="tier-${r.id}"]`);
    await set(`[data-testid="tier-${r.id}"]`, 'must');
    await set('[data-testid=rule-why]', 'the exit test');
    await click('[data-testid=rule-save]');
    await until(async () => (await api<{ rules: { id: string; version_tier: string | null }[] }>(`/api/rules?version=${nid}`)).rules.find((x) => x.id === r.id)!.version_tier === 'must', 'the tier in New');
    const t1 = t();
    await page.shot(path.join(SHOTS, '5-rules.png'));
    const c = (await lastChange('rule.set'))!;
    await undoOnActivity(c.id);
    results.push({ layer: 'rules', screen: 'Rules', change: `${r.id} good-to-have to must-have in New`, change_s: +((t1 - t0) / 1000).toFixed(1), undo: `#${c.id} on Activity`, undo_s: +((t() - t1) / 1000).toFixed(1), restored: (await content(nid)) === content0 });
  }

  // 6. the price version: a cost in New, checked and published on Versions; the publish undone on Activity is a New
  //    that puts the row back, checked, which the person publishes; Latest is then as it was
  {
    const t0 = t();
    await go('#/costs', `[data-testid="edit-${board.key}"]`);
    await click(`[data-testid="edit-${board.key}"]`);
    await set('[data-testid=cost-value]', String(Math.round(board.value * 1.05 * 100) / 100));
    await set('[data-testid=cost-source]', 'the exit test: a vendor letter');
    await click('[data-testid=cost-save]');
    const nid = (await newId())!;
    await go(`#/versions/${nid}`, '[data-testid=check]');
    await click('[data-testid=check]');
    await until(async () => (await api<{ check: { ok: boolean } | null; fresh: boolean }>(`/api/versions/${nid}`)).fresh, 'the check');
    await set('[data-testid=publish-reason]', 'the exit test: a board up 5%');
    await click('[data-testid=publish]');
    await until(async () => (await api<{ latest: { id: string } }>('/api/overview')).latest.id === nid, `${nid} to be Latest`);
    const t1 = t();
    await page.shot(path.join(SHOTS, '6-versions.png'));
    const c = (await lastChange('version.publish'))!;
    await undoOnActivity(c.id);
    const back = await until(newId, 'the New the undo makes');
    await go(`#/versions/${back}`, '[data-testid=publish-reason]');
    await until(async () => (await api<{ check: { ok: boolean } | null; fresh: boolean }>(`/api/versions/${back}`)).fresh, "the undo's check");
    await set('[data-testid=publish-reason]', 'the exit test: the board back');
    await click('[data-testid=publish]');
    await until(async () => (await api<{ latest: { id: string } }>('/api/overview')).latest.id === back, `${back} to be Latest`);
    const moved = async (id: string) => (await api<{ check: { summary: { changed: number; median_pct: number | null } } }>(`/api/versions/${id}`)).check.summary;
    const up = await moved(nid), down = await moved(back);
    results.push({ layer: 'price version', screen: 'Costs, then Versions', change: `${board.key} up 5%, checked and published as ${nid}: ${up.changed} prices move (median ${up.median_pct}%)`, change_s: +((t1 - t0) / 1000).toFixed(1), undo: `#${c.id} on Activity: New ${back} puts the row back (${down.changed} prices move back, median ${down.median_pct}%), checked, published`, undo_s: +((t() - t1) / 1000).toFixed(1), restored: (await content(back)) === content0 });
  }

  // 7. items: B2S made narrower, proposed, checked, approved and published in its panel; the publish undone
  {
    const items = await api<{ rows: { sku_id: string; code: string; version_id: string }[] }>('/api/items');
    const b2s = items.rows.find((x) => x.code === 'B2S')!;
    const t0 = t();
    await go(`#/items/${b2s.sku_id}`, '[data-testid="param-width_mm-max_value"]');
    await set('[data-testid="param-width_mm-max_value"]', '850');
    await set('[data-testid=item-reason]', 'the exit test: B2S up to 850 wide');
    await click('[data-testid=item-propose]');
    const pid = await until(async () => (await api<{ id: number; code: string; state: string }[]>('/api/proposals')).find((p) => p.code === 'B2S' && p.state === 'draft')?.id, 'the proposal');
    await click(`[data-testid="p-check-${pid}"]`);
    await click(`[data-testid="p-approve-${pid}"]`);
    await click(`[data-testid="p-publish-${pid}"]`);
    await until(async () => (await api<{ rows: { code: string; version_id: string }[] }>('/api/items')).rows.find((x) => x.code === 'B2S')!.version_id !== b2s.version_id, 'the new version live');
    const t1 = t();
    await page.shot(path.join(SHOTS, '7-items.png'));
    const c = (await lastChange('item.publish', 'B2S'))!;
    await undoOnActivity(c.id);
    const now = (await api<{ rows: { code: string; version_id: string }[] }>('/api/items')).rows.find((x) => x.code === 'B2S')!.version_id;
    await page.shot(path.join(SHOTS, '8-activity.png'));
    results.push({ layer: 'items', screen: 'Items', change: 'B2S widest 900 to 850: a new version, checked, approved, published', change_s: +((t1 - t0) / 1000).toFixed(1), undo: `#${c.id} on Activity: version before live again`, undo_s: +((t() - t1) / 1000).toFixed(1), restored: now === b2s.version_id });
  }

  const out = {
    at: new Date().toISOString(), store_copy_of: STORE_DIR, latest_at_start: latest0, by: PERSON,
    layers: results, page_errors: page.errors.slice(0, 5),
    passed: results.length === 7 && results.every((r) => r.restored) && !page.errors.length,
  };
  fs.writeFileSync(path.join(ROOT, 'phase4/results/exit-screens.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  if (!out.passed) process.exitCode = 1;
} catch (e) {
  await page.shot(path.join(SHOTS, 'failed.png')).catch(() => {});
  console.error('page errors:', page.errors.slice(0, 5));
  throw e;
} finally {
  await page.close();
  await app.close();
  await store.close();
  fs.rmSync(path.join(WORK, 'store'), { recursive: true, force: true });
  fs.rmSync(path.join(WORK, 'chrome'), { recursive: true, force: true });
}

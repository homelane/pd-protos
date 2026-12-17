// The storefront's photos (PD, 21 Oct 2026: "just like how we take photos of SC Pro, we can take the photo of a unit
// that almost looks like it is kept in the actual floor plan. We can take a screenshot of that"): each unit's own model
// in the photo room (site/room.html), taken in headless Chrome (the release gate's, tools/release/chrome.mjs) into
// site/shots/<code>.jpg, four at a time. No render service: the picture is the 3D view. A photo already taken is kept
// unless its model is newer (--all takes every one again).
//   node storefront/shoot.mjs [--all] [CODE ...]      (after build.mjs)

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';
import { hasChrome, launch } from '../../tools/release/chrome.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.join(HERE, 'site'), SHOTS = path.join(SITE, 'shots');
const SC_DATA = path.resolve(HERE, '../../SpaceCraft Alterego/prototype-3/data');
const W = 1000, H = 750, WORKERS = Number(process.env.SHOOT_WORKERS ?? 4);
if (!hasChrome()) { console.log('Google Chrome is not installed in /Applications: no photos taken'); process.exit(0); }

const { cards } = JSON.parse(fs.readFileSync(path.join(SITE, 'data/index.json'), 'utf8'));
const args = process.argv.slice(2), all = args.includes('--all'), only = new Set(args.filter((a) => !a.startsWith('--')));
const modelFile = (code) => { const c = JSON.parse(fs.readFileSync(path.join(SITE, 'data/cards', `${code}.json`), 'utf8')); return !c.model ? null : c.model.startsWith('sc/') ? path.join(SC_DATA, c.model.slice(3)) : path.join(SITE, c.model); };
const stale = (c) => { const f = path.join(SHOTS, `${c.code}.jpg`); if (all || !fs.existsSync(f)) return true; const m = modelFile(c.code); return !!m && fs.existsSync(m) && fs.statSync(m).mtimeMs > fs.statSync(f).mtimeMs; };
const todo = cards.filter((c) => c.shot && (!only.size || only.has(c.code)) && stale(c));
fs.mkdirSync(SHOTS, { recursive: true });

const server = await serve({ port: 0 });
const base = `http://127.0.0.1:${server.address().port}`;
const failed = [];
let n = 0, next = 0;
const t0 = Date.now();
async function worker(k) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), `storefront-chrome-${k}-`));
  const page = await launch({ profile, width: W, height: H });
  try {
    while (next < todo.length) {
      const c = todo[next++];
      await page.go(`${base}/room.html?code=${encodeURIComponent(c.code)}&w=${W}&h=${H}`);
      const ok = await page.until('window.__ready || window.__error', { timeoutMs: 45000, every: 250 });
      const err = await page.eval('window.__error || null').catch(() => 'the page did not answer');
      if (!ok || err) { failed.push(`${c.code}: ${err || 'timed out'}`); continue; }
      const url = await page.eval('window.__shot(0.86)');
      fs.writeFileSync(path.join(SHOTS, `${c.code}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
      if (++n % 100 === 0) console.log(`${n} of ${todo.length} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    }
  } finally {
    await page.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
}
try { await Promise.all(Array.from({ length: Math.min(WORKERS, Math.max(1, todo.length)) }, (_, k) => worker(k))); }
finally { server.close(); }
console.log(`${n} of ${todo.length} photos taken into ${path.relative(process.cwd(), SHOTS)} (${((Date.now() - t0) / 1000).toFixed(0)} s); ${cards.filter((c) => c.shot).length - todo.length} already there`);
if (failed.length) console.log(`not taken (${failed.length}): ${failed.slice(0, 20).join('; ')}`);

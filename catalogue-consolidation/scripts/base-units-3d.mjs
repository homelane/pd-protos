// Project Atom: a 3D picture of every base unit, made ahead on this Mac (PD, 3 Dec 2026: "Can you make them in 3Ds or
// keep the 3Ds ready in the same flow?"). Opens Atom's own page in a headless Chrome (Protos' tools/release/chrome.mjs,
// its own throwaway profile, on 127.0.0.1) and takes each unit's still from the one 3D canvas every page uses
// (web/canvas3d.js snap: Module Analytics' parts, the corner view), into .data/base-units-3d/<id>.png, which the page
// shows at once; and a second, taken apart as the fly-by does (PD, 3 Dec 2026: drawers and pull-outs out whole, the
// doors open on their hinges), into <id>-open.png. A unit with its pictures already is left alone unless --all. Reads only; Atom's
// server must be running.
//   npm run baseunits:3d [-- --all] [-- --limit 20] [-- --detail: the units taken in detail made again, with their hardware]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch, hasChrome } from '../../tools/release/chrome.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, '.data'), OUT = path.join(DATA, 'base-units-3d');
const URL = process.env.ATOM_URL ?? 'http://127.0.0.1:5288/';
const arg = (k) => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1] ?? true; };
const W = 360, H = 270, BATCH = 20;

const bu = JSON.parse(fs.readFileSync(path.join(DATA, 'base-units.json'), 'utf8'));
fs.mkdirSync(OUT, { recursive: true });
// the units most homes use first, so the page's first looks are ready first
const order = bu.looks.flatMap((g) => g.units), has3d = new Map(bu.units.map((u) => [u.id, u.has3d]));
// each picture to make: [id, '' for the unit closed, '-open' for it taken apart, '-detail' for a unit taken in detail
// (src/details.mjs: its structure in focus with its hinge plates, runners and drilled holes, the rest faint)]
// and '-box' for the unit that leads each carcass type (src/carcass.mjs: its box in focus, its fronts and what is inside faint)
const KINDS = { '': ['all', {}], '-open': ['all', { open: 1, az: -0.95, el: 0.4 }], '-detail': ['structure', { az: 0.4, el: 0.3, holes: true }], '-box': ['structure', { az: -0.55, el: 0.35 }] };
const DF = path.join(DATA, 'base-units-detail.json'), detailed = new Set(fs.existsSync(DF) ? JSON.parse(fs.readFileSync(DF, 'utf8')).units.map((u) => u.id) : []);
const CF = path.join(DATA, 'base-units-carcass.json'), leads = new Set(fs.existsSync(CF) ? JSON.parse(fs.readFileSync(CF, 'utf8')).types.map((t) => t.lead) : []);
const wanted = (id, k) => (k === '-detail' ? detailed.has(id) : k === '-box' ? leads.has(id) : true);
// a unit taken in detail since its pictures were made: made again, now with its hardware (--detail does it on purpose)
const stale = (id, k) => detailed.has(id) && k !== '-detail' && k !== '-box' && arg('--detail');
let want = order.filter((id) => has3d.get(id)).flatMap((id) => Object.keys(KINDS).filter((k) => wanted(id, k) && (arg('--all') || stale(id, k) || !fs.existsSync(path.join(OUT, `${id}${k}.png`)))).map((k) => [id, k, ...KINDS[k]]));
if (arg('--limit')) want = want.slice(0, Number(arg('--limit')));
if (!want.length) { console.log(JSON.stringify({ msg: 'every base unit has its 3D pictures', pictures: fs.readdirSync(OUT).length })); process.exit(0); }
if (!hasChrome()) throw new Error('Google Chrome is not installed in /Applications');
try { const r = await fetch(URL); if (!r.ok) throw new Error(); } catch { throw new Error(`Atom's server is not answering at ${URL}: npm start first`); }

const page = await launch({ profile: path.join(os.tmpdir(), `atom-base-units-3d-${process.pid}`), width: 1000, height: 700 });
let made = 0, none = 0;
try {
  await page.go(URL);
  if (!(await page.until('!!(window.Canvas3D && window.Canvas3D.snap)', { timeoutMs: 60000 }))) throw new Error('the 3D canvas did not load on the page');
  const t0 = Date.now();
  for (let i = 0; i < want.length; i += BATCH) {
    const ids = want.slice(i, i + BATCH);
    const got = await page.eval(`(async () => { const o = []; for (const [id, k, layer, opts] of ${JSON.stringify(ids)}) { try { o.push(await window.Canvas3D.snap(id, layer, k === '-detail' || k === '-box' ? ${W * 2} : ${W}, k === '-detail' || k === '-box' ? ${H * 2} : ${H}, opts)); } catch (e) { o.push(null); } } return o; })()`, { timeoutMs: 600000 });
    ids.forEach(([id, k], j) => {
      const url = got[j];
      if (!url?.startsWith('data:image/png;base64,')) { none++; return; }
      fs.writeFileSync(path.join(OUT, `${id}${k}.png`), Buffer.from(url.slice(22), 'base64')); made++;
    });
    console.log(JSON.stringify({ done: Math.min(i + BATCH, want.length), of: want.length, made, none, seconds: Math.round((Date.now() - t0) / 1000) }));
  }
  if (page.errors.length) console.log(JSON.stringify({ pageErrors: page.errors.slice(0, 5) }));
} finally { await page.close(); fs.rmSync(path.join(os.tmpdir(), `atom-base-units-3d-${process.pid}`), { recursive: true, force: true }); }
console.log(JSON.stringify({ msg: '3D pictures made', made, none, pictures: fs.readdirSync(OUT).filter((f) => f.endsWith('.png')).length }));

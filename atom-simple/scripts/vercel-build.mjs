// Builds Atom v1.1 for Vercel, view only, behind one shared password, ready for `vercel deploy --prebuilt` (PD, 2 Dec
// 2026: "deploy it using Vercel. With a single password that can be shared with whoever is accessing"; view only, his
// pick: the catalogue as it stands on this Mac when built, no choices taken online).
//
//   npm run vercel:build     makes .vercel-deploy/.vercel/output (Vercel's Build Output API, version 3)
//   npm run vercel:deploy    sends that output to the Vercel project linked in .vercel-deploy
//
// What goes up: this app's server code and page, its built utilisation (projects and quantities, no order value), each
// module's list price and material cost by size (src/prices.mjs: totals only; PD, 2 Dec 2026: on Vercel too), Atom's
// working catalogue as it stands (abc.json, the team's choices, the laminate lines saved, never the rest of Atom's
// settings), Atom's page style and 3D canvas, the pictures and module parts the pages use, and three.js. Never Atom's
// input costs and price lists, markups, quotes, decisions or SAP data, a Nucleus dump, SKU Creator V2, a key or .env: the build lists every
// file it sends and stops if one is not allowed, or if the data holds a cost, price or customer detail. One function
// answers every request, so nothing is served before sign-in: a work email on the access list (access.txt, PD's file, kept
// out of git, sent in the build) and the shared password, APP_PASSWORD on the Vercel project, set by PD, never in the build.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const ATOM = path.resolve(ROOT, '../Catalogue Consolidation Alterego');
const MA_PARTS = path.resolve(ROOT, '../Module Analytics Alterego/.data/deconstruct');
const THREE = path.resolve(ROOT, '../SKU Creator V2/node_modules/three/build/three.module.js');
const OUT = path.join(ROOT, '.vercel-deploy/.vercel/output');
const FN = path.join(OUT, 'functions/index.func');

// the server and only what it imports (checked below by loading it)
const SRC = ['server.mjs', 'gate.mjs', 'catalogue.mjs', 'choices.mjs', 'split.mjs', 'confirmed.mjs'];
const WEB = ['index.html', 'app.js', 'split3d.js', 'style.css'];

fs.rmSync(OUT, { recursive: true, force: true });
const put = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
const need = (f) => { if (!fs.existsSync(f)) { console.error(`STOPPED: ${path.relative(path.resolve(ROOT, '..'), f)} is missing`); process.exit(1); } return f; };
for (const f of SRC) put(need(path.join(ROOT, 'src', f)), path.join(FN, 'src', f));
for (const f of WEB) put(need(path.join(ROOT, 'web', f)), path.join(FN, 'web', f));
// this app's built utilisation, and its own choices if any were made on this Mac
put(need(path.join(ROOT, '.data/utilisation.json')), path.join(FN, 'data/utilisation.json'));
if (fs.existsSync(path.join(ROOT, '.data/choices.json'))) put(path.join(ROOT, '.data/choices.json'), path.join(FN, 'data/choices.json'));
// each module's list price and material cost by size (PD, 2 Dec 2026: on the Vercel copy too): totals only, checked below
put(need(path.join(ROOT, '.data/prices.json')), path.join(FN, 'data/prices.json'));
// Atom's working catalogue as it stands, its laminate rule (for the saved lines), its look and its 3D canvas
put(need(path.join(ATOM, '.data/abc.json')), path.join(FN, 'atom/.data/abc.json'));
if (fs.existsSync(path.join(ATOM, '.data/abc-choices.json'))) put(path.join(ATOM, '.data/abc-choices.json'), path.join(FN, 'atom/.data/abc-choices.json'));
const settings = (() => { try { return JSON.parse(fs.readFileSync(path.join(ATOM, '.data/settings.json'), 'utf8')); } catch { return {}; } })();
fs.mkdirSync(path.join(FN, 'atom/.data'), { recursive: true });
fs.writeFileSync(path.join(FN, 'atom/.data/settings.json'), JSON.stringify({ abcLines: settings.abcLines ?? {} })); // the lines only
put(need(path.join(ATOM, '.data/front.css')), path.join(FN, 'atom/.data/front.css'));
put(need(path.join(ATOM, 'web/canvas3d.js')), path.join(FN, 'atom/web/canvas3d.js'));
put(need(path.join(ATOM, 'src/laminates.mjs')), path.join(FN, 'atom/src/laminates.mjs'));
put(need(THREE), path.join(FN, 'vendor/three.module.js'));
// the access list (PD's file; kept out of git): at least one email, or nobody could sign in
const ACCESS = path.join(ROOT, 'access.txt');
const listed = fs.existsSync(ACCESS) ? fs.readFileSync(ACCESS, 'utf8').split('\n').map((l) => l.replace(/#.*/, '').trim()).filter(Boolean) : [];
if (!listed.length) { console.error('STOPPED: access.txt has no emails. Add one work email per line.'); process.exit(1); }
put(ACCESS, path.join(FN, 'access.txt'));

// the pictures the pages use (every picture the catalogue and the utilisation name), and the module parts for 3D
const util = fs.readFileSync(path.join(ROOT, '.data/utilisation.json'), 'utf8'), abc = fs.readFileSync(path.join(ATOM, '.data/abc.json'), 'utf8');
const pics = new Set([...util.matchAll(/[a-f0-9]{16}\.jpg/g), ...abc.matchAll(/[a-f0-9]{16}\.jpg/g)].map((m) => m[0]));
let picN = 0; for (const p of pics) { const f = path.join(ATOM, '.data/pictures', p); if (fs.existsSync(f)) { put(f, path.join(FN, 'atom/.data/pictures', p)); picN++; } }
const U = JSON.parse(util), ids = new Set();
for (const b of ['HL', 'DC']) for (const m of U.brands[b].modules) ids.add(m.id);
for (const s of U.facades?.structures ?? []) { ids.add(s.lead); for (const f of s.fronts) { ids.add(f.lead); for (const id of f.modules) ids.add(id); } }
let partN = 0; for (const id of ids) { const f = path.join(MA_PARTS, `${id}.json`); if (fs.existsSync(f)) { put(f, path.join(FN, 'parts', `${id}.json`)); partN++; } }

fs.writeFileSync(path.join(FN, 'package.json'), JSON.stringify({ type: 'module', private: true }));
fs.writeFileSync(path.join(FN, 'index.mjs'), `// Vercel's entry: every request goes through the password, then Atom v1.1's own server, view only.
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url));
process.env.SIMPLE_READONLY = '1';
process.env.SIMPLE_DATA = here + 'data/utilisation.json';
process.env.SIMPLE_CHOICES = here + 'data/choices.json';
process.env.SIMPLE_PRICES = here + 'data/prices.json';
process.env.ATOM_DIR = here + 'atom';
process.env.MA_PARTS = here + 'parts';
process.env.SIMPLE_THREE = here + 'vendor/three.module.js';
process.env.SIMPLE_ACCESS_FILE = here + 'access.txt';
const { gate } = await import('./src/gate.mjs');
const { handle } = await import('./src/server.mjs');
export default async function atom(req, res) { if (await gate(req, res)) return handle(req, res); }
`);
fs.writeFileSync(path.join(FN, '.vc-config.json'), JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 30, memory: 1024 }, null, 2));
fs.writeFileSync(path.join(OUT, 'config.json'), JSON.stringify({ version: 3, routes: [{ src: '/(.*)', dest: '/index' }] }, null, 2));

// 1. the leak check: what may never go up, by name and by content
const files = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else files.push(p); } };
walk(OUT);
const ALLOWED = [/^config\.json$/, /^functions\/index\.func\/(index\.mjs|package\.json|\.vc-config\.json|access\.txt)$/, /^functions\/index\.func\/src\/[a-z]+\.mjs$/, /^functions\/index\.func\/web\/[a-z0-9]+\.(html|js|css)$/,
  /^functions\/index\.func\/data\/(utilisation|choices|prices)\.json$/, /^functions\/index\.func\/atom\/\.data\/(abc|abc-choices|settings)\.json$/, /^functions\/index\.func\/atom\/\.data\/front\.css$/,
  /^functions\/index\.func\/atom\/web\/canvas3d\.js$/, /^functions\/index\.func\/atom\/src\/laminates\.mjs$/, /^functions\/index\.func\/atom\/\.data\/pictures\/[a-f0-9]{16}\.jpg$/,
  /^functions\/index\.func\/parts\/\d+\.json$/, /^functions\/index\.func\/vendor\/three\.module\.js$/];
const BAD_TEXT = [/sk-ant-[A-Za-z0-9_-]{10,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /ANTHROPIC_API_KEY\s*=\s*\S+/, /APP_PASSWORD\s*=\s*\S+/, /postgres(ql)?:\/\/\S+/i];
// the data must carry projects and quantities only: no cost, price, margin or markup field, and no customer detail
const BAD_DATA = [[/"(cost|costs|price|prices|margin|markup|markups|buy|buying|value|vb|sp|mrp)":/i, 'a cost, price or value field'], [/Ben-[A-Z]-\d{6,}/, 'a customer or lead ID'], [/[\w.+-]+@[\w-]+\.[\w.]+/, 'an email address'], [/(?<![\w.])[6-9]\d{9}(?![\w.])/, 'a phone number']];
const bad = [];
for (const f of files) {
  const rel = path.relative(OUT, f);
  if (!ALLOWED.some((re) => re.test(rel))) { bad.push(`${rel}: not on the list of what may go up`); continue; }
  if (rel.endsWith('.jpg')) continue;
  const t = fs.readFileSync(f, 'utf8');
  for (const re of BAD_TEXT) if (re.test(t)) bad.push(`${rel}: holds ${re}`);
  if (/\/(data|atom\/\.data)\/[a-z-]+\.json$/.test(rel)) for (const [re, what] of BAD_DATA) { const m = t.match(re); if (m) bad.push(`${rel}: holds ${what} (${m[0].slice(0, 40)})`); }
}
// the prices are each module's totals by size and nothing more: no markup, rate or input price
{ const P = JSON.parse(fs.readFileSync(path.join(FN, 'data/prices.json'), 'utf8')), top = ['made', 'from', 'version', 'city', 'config', 'columns', 'modules'];
  for (const k of Object.keys(P)) if (!top.includes(k)) bad.push(`data/prices.json: ${k} is not one of its fields`);
  for (const [id, m] of Object.entries(P.modules ?? {})) {
    if (Object.keys(m).some((k) => !['b', 'l', 'steps', 'small', 'large'].includes(k))) { bad.push(`data/prices.json: module ${id} carries more than its totals`); break; }
    if (![...m.steps, m.small, m.large].filter(Boolean).every((r) => Array.isArray(r) && r.length === 7 && r.every((x) => x === null || Number.isFinite(x)))) { bad.push(`data/prices.json: module ${id} has a row that is not 7 numbers`); break; }
  } }
if (bad.length) { console.error(`STOPPED, nothing to deploy:\n  ${bad.join('\n  ')}`); fs.rmSync(OUT, { recursive: true, force: true }); process.exit(1); }

// 2. it loads, away from this Mac's folders: the function imports and answers a page and the catalogue as view only
const probe = `import(${JSON.stringify(path.join(FN, 'index.mjs'))}).then(async (m) => {
  if (typeof m.default !== 'function') process.exit(2);
  const { api } = await import(${JSON.stringify(path.join(FN, 'src/server.mjs'))});
  const [s, b] = api('/api/catalogue', new URLSearchParams()); if (s !== 200 || b.readOnly !== true || !b.cats?.length) process.exit(3);
  const [s2] = api('/api/overview', new URLSearchParams()); if (s2 !== 200) process.exit(4);
})`;
const check = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { stdio: 'inherit', cwd: FN, env: { PATH: process.env.PATH } });
if (check.status !== 0) { console.error(`STOPPED: the function does not load or answer (${check.status})`); process.exit(1); }

const size = files.reduce((s, f) => s + fs.statSync(f).size, 0);
console.log(`Ready: ${files.length} files, ${(size / 1048576).toFixed(1)} MB in ${path.relative(ROOT, OUT)} (${picN} pictures, ${partN} module parts). Leak check passed; the function loads, view only.`);
console.log(`Access list: ${listed.length} email${listed.length > 1 ? 's' : ''}. Deploy with: npm run vercel:deploy  (the site answers only once APP_PASSWORD is set on the Vercel project)`);

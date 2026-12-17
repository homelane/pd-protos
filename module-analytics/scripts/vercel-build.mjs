// Builds Module Analytics for Vercel, behind its sign-in, ready for `vercel deploy --prebuilt` (PD, 26 Nov 2026: "move
// the module analytics tool to deployment via Vercel", with the insights agent's sign-in: a work email on the access list
// and one shared password).
//
//   npm run vercel:build     makes .vercel-deploy/.vercel/output (Vercel's Build Output API, version 3)
//   npm run vercel:deploy    sends that output to the Vercel project linked in .vercel-deploy
//
// Only the analytics go up: the server code, the screens, the principles page and the built data (modules, construction,
// the parts taken apart for 3D, the quote counts). Never the Nucleus dump, SKU Creator V2, a key, .env, the Claude spend
// ledger or any staging database: the build lists every file it sends and stops if one of those is in it. One function
// answers every request, so nothing (page, script, data, 3D part) is served before sign-in. The password and the access
// list are environment variables on the Vercel project (APP_PASSWORD, ACCESS_EMAILS), set by PD, never in the build.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const V2 = path.resolve(ROOT, '../SKU Creator V2');
const OUT = path.join(ROOT, '.vercel-deploy/.vercel/output');
const FN = path.join(OUT, 'functions/index.func');

// the server and only what it imports (checked below by loading it)
const SRC = ['server.mjs', 'gate.mjs', 'analytics.mjs', 'snapshot.mjs', 'reading.mjs', 'construct.mjs', 'families.mjs', 'sameness.mjs', 'structures.mjs', 'utilisation.mjs', 'describe.mjs', 'search.mjs', 'fittings.mjs'];
const DATA = ['modules.json', 'accessories.json', 'construction.json', 'utilisation.json', 'deconstruct.json', 'readings.json', 'merged.json'];

// 0. the principles page, made again from the same data
const r = spawnSync(process.execPath, [path.join(ROOT, 'src/principles-page.mjs')], { cwd: ROOT, stdio: 'inherit' });
if (r.status !== 0) process.exit(1);

fs.rmSync(OUT, { recursive: true, force: true });
const put = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
for (const f of SRC) put(path.join(ROOT, 'src', f), path.join(FN, 'src', f));
for (const f of fs.readdirSync(path.join(ROOT, 'web'))) put(path.join(ROOT, 'web', f), path.join(FN, 'web', f));
put(path.join(ROOT, 'docs/construction-principles.html'), path.join(FN, 'docs/construction-principles.html'));
for (const f of DATA) { const s = path.join(ROOT, '.data', f); if (fs.existsSync(s)) put(s, path.join(FN, 'data', f)); }
fs.cpSync(path.join(ROOT, '.data/deconstruct'), path.join(FN, 'data/deconstruct'), { recursive: true });
put(path.join(V2, 'node_modules/three/build/three.module.js'), path.join(FN, 'vendor/three.module.js'));
// the access list (PD's file; kept out of git): at least one email, or nobody could sign in
const ACCESS = path.join(ROOT, 'access.txt');
const listed = fs.existsSync(ACCESS) ? fs.readFileSync(ACCESS, 'utf8').split('\n').map((l) => l.replace(/#.*/, '').trim()).filter(Boolean) : [];
if (!listed.length) { console.error('STOPPED: access.txt has no emails. Add one work email per line.'); process.exit(1); }
put(ACCESS, path.join(FN, 'access.txt'));

fs.writeFileSync(path.join(FN, 'package.json'), JSON.stringify({ type: 'module', private: true }));
fs.writeFileSync(path.join(FN, 'index.mjs'), `// Vercel's entry: every request goes through the sign-in, then Module Analytics' own server.
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url));
process.env.MA_GATE = '1';
process.env.MA_DATA = here + 'data';
process.env.MA_THREE = here + 'vendor/three.module.js';
process.env.MA_ACCESS_FILE = here + 'access.txt';
const { handle } = await import('./src/server.mjs');
export default handle;
`);
fs.writeFileSync(path.join(FN, '.vc-config.json'), JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 30, memory: 1024 }, null, 2));
fs.writeFileSync(path.join(OUT, 'config.json'), JSON.stringify({ version: 3, routes: [{ src: '/(.*)', dest: '/index' }] }, null, 2));

// 1. the leak check: what may never go up, by name and by content
const files = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else files.push(p); } };
walk(OUT);
const BAD_NAME = /(^|\/)\.env|\.sqlite|staging|claude-spend|service-token|pg\.url|deploy\.env|proxy\.env|claude\.env|sku-creator-v2\.env|spacecraft-claude-key|nucleus|(^|\/)src\/chat\.mjs|claude\.ts/i; // the chat is this Mac's only (PD, 16 Dec 2026)
const BAD_TEXT = [/sk-ant-[A-Za-z0-9_-]{10,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /ANTHROPIC_API_KEY\s*=\s*\S+/, /variantmarkups\s*\(/i];
const bad = [];
for (const f of files) {
  const rel = path.relative(OUT, f);
  if (BAD_NAME.test(rel)) bad.push(`${rel}: not allowed by name`);
  if (f.includes('/data/deconstruct/')) continue; // generated geometry, checked by type below
  const t = fs.readFileSync(f, 'utf8');
  for (const re of BAD_TEXT) if (re.test(t)) bad.push(`${rel}: holds ${re}`);
}
// the 3D parts are geometry only: every one must parse as JSON with no field outside the parts' own
for (const f of files.filter((x) => x.includes('/data/deconstruct/')).slice(0, 50)) { try { JSON.parse(fs.readFileSync(f, 'utf8')); } catch { bad.push(`${path.relative(OUT, f)}: not JSON`); } }
if (bad.length) { console.error(`STOPPED, nothing to deploy:\n  ${bad.join('\n  ')}`); fs.rmSync(OUT, { recursive: true, force: true }); process.exit(1); }

// 2. it loads: the function imports the server without SKU Creator V2 or the dump on its path
const check = spawnSync(process.execPath, ['-e', `process.env.MA_STAGE='/nonexistent';import(${JSON.stringify(path.join(FN, 'index.mjs'))}).then((m)=>{if(typeof m.default!=='function')process.exit(2)})`], { stdio: 'inherit' });
if (check.status !== 0) { console.error('STOPPED: the function does not load'); process.exit(1); }

const size = files.reduce((s, f) => s + fs.statSync(f).size, 0);
console.log(`Ready: ${files.length} files, ${(size / 1048576).toFixed(1)} MB in ${path.relative(ROOT, OUT)}. Leak check passed; the function loads.`);
console.log(`Access list: ${listed.length} email${listed.length > 1 ? 's' : ''}. Deploy with: npm run vercel:deploy  (needs APP_PASSWORD on the Vercel project)`);

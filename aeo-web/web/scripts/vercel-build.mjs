// Builds one brand's site for Vercel, behind a password, ready for `vercel deploy --prebuilt`.
//
//   node scripts/vercel-build.mjs homelane      (or designcafe)
//
// 1. astro build with the Vercel adapter (DEPLOY_TARGET=vercel, astro.config.mjs).
// 2. Adds an edge function in front of every request, static pages included: no page, file or
//    API answers without the password. Astro's own middleware can't do this on Vercel: it runs
//    only for on-demand routes, and most pages here are prerendered.
//    The password is the SITE_PASSWORD environment variable on the Vercel project; without it
//    the site answers "not ready" to everyone.
// 3. Runs the leak check (scripts/check.mjs) on the files Vercel will serve.
// 4. Moves the output to .vercel-deploy/<brand>/.vercel/output, so each brand deploys to its own
//    Vercel project (linked in that folder) and one brand's build never overwrites the other's.
//
// Only this built output goes to Vercel: no source, no .env, no crawl data. The gated estimate
// rates travel inside the server function (PD, 4 Nov 2026: estimates on), never in a public file.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const brand = process.argv[2];
if (!['homelane', 'designcafe'].includes(brand)) {
  console.error('Usage: node scripts/vercel-build.mjs homelane|designcafe');
  process.exit(1);
}
const { BRANDS } = await import('../src/brand.ts');
const B = BRANDS[brand];
const OUT = join(ROOT, '.vercel/output');
const run = (cmd, args, env = {}) => {
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

// 1. Build
await rm(OUT, { recursive: true, force: true });
run('npx', ['astro', 'build'], { BRAND: brand, DEPLOY_TARGET: 'vercel' });

// 2. The password gate
const LOOK = brand === 'designcafe'
  ? { accent: '#159EA7', accentHover: '#23B5B5', ink: '#000', canvas: '#F7F7F7', rule: '#C5975C', head: "'Open Sans', Helvetica, Arial, sans-serif", body: "'Cormorant Garamond', Garamond, Georgia, serif", bodySize: '1.1875rem',
      title: 'This preview is private', lede: 'Enter the password you were given to see the site.' }
  : { accent: '#E71C24', accentHover: '#c4141b', ink: '#284180', canvas: '#FAF9F5', rule: '#E5E5E5', head: "'Lato', Arial, Helvetica, sans-serif", body: "'Lato', Arial, Helvetica, sans-serif", bodySize: '1rem',
      title: 'Sign in to see the site', lede: 'This preview is private. Enter the password you were given.' };

const gate = `// Password gate in front of the whole site (scripts/vercel-build.mjs). Edge runtime: no Node built-ins.
const COOKIE = 'aeo_site';
const OPEN = [/^\\/brand\\//, /^\\/favicon\\.(svg|ico)$/];
const HTML = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' };
const B = ${JSON.stringify({ name: B.name, logo: B.logo, icon: B.favicon, fonts: B.fonts, ...LOOK })};

async function token(password) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('aeo-sites|' + password));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function same(a, b) {
  if (a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
function cookie(header, name) {
  for (const part of (header || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}
// Only a path on this site, never another address
const safe = (to) => (typeof to === 'string' && to.startsWith('/') && !to.startsWith('//') && !to.startsWith('/\\\\') ? to : '/');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function page({ next = '/', error = '', ready = true }) {
  return \`<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>\${esc(B.name)}</title><link rel="icon" href="\${esc(B.icon)}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="\${esc(B.fonts)}">
<style>
*{box-sizing:border-box}html,body{margin:0;min-height:100%}
body{background:\${B.canvas};color:\${B.ink};font-family:\${B.body};font-size:\${B.bodySize};line-height:1.6;display:grid;place-items:center;min-height:100vh;padding:24px 16px}
main{width:100%;max-width:400px;background:#fff;border:1px solid #E5E5E5;border-top:3px solid \${B.rule};border-radius:8px;padding:32px 28px}
img{display:block;height:30px;width:auto;margin-bottom:28px}
h1{font-family:\${B.head};font-weight:700;font-size:1.5rem;line-height:1.25;margin:0 0 8px;color:\${B.ink}}
p{margin:0 0 20px}label{display:block;font-family:\${B.head};font-weight:700;font-size:.875rem;margin-bottom:6px}
input{width:100%;font:inherit;font-family:\${B.head};font-size:1rem;padding:12px 14px;border:1px solid #CFCFCF;border-radius:6px;background:#fff;color:#000}
input:focus{outline:2px solid \${B.accent};outline-offset:1px;border-color:\${B.accent}}
button{margin-top:16px;width:100%;font-family:\${B.head};font-weight:700;font-size:1rem;padding:12px 16px;border:0;border-radius:6px;background:\${B.accent};color:#fff;cursor:pointer}
button:hover{background:\${B.accentHover}}.err{color:#B3261E;font-family:\${B.head};font-size:.875rem;margin:10px 0 0}
</style></head><body><main>
<img src="\${esc(B.logo.src)}" alt="\${esc(B.name)}" width="\${B.logo.width}" height="\${B.logo.height}">
\${ready ? \`<h1>\${esc(B.title)}</h1><p>\${esc(B.lede)}</p>
<form method="post" action="/login"><input type="hidden" name="next" value="\${esc(next)}">
<label for="pw">Password</label><input id="pw" name="password" type="password" autocomplete="current-password" required autofocus>
\${error ? \`<p class="err" role="alert">\${esc(error)}</p>\` : ''}<button type="submit">Continue</button></form>\`
  : \`<h1>Not ready yet</h1><p>This preview has no password set, so it stays closed.</p>\`}
</main></body></html>\`;
}

export default async function middleware(request) {
  const url = new URL(request.url);
  const password = process.env.SITE_PASSWORD;
  if (!password) return new Response(page({ ready: false }), { status: 503, headers: HTML });
  const want = await token(password);
  const signedIn = same(cookie(request.headers.get('cookie'), COOKIE), want);

  if (url.pathname === '/login') {
    if (request.method === 'POST') {
      const form = await request.formData().catch(() => null);
      const next = safe(String(form?.get('next') ?? '/'));
      if (form && same(await token(String(form.get('password') ?? '')), want)) {
        return new Response(null, { status: 303, headers: { location: next, 'cache-control': 'no-store',
          'set-cookie': \`\${COOKIE}=\${want}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax\` } });
      }
      return new Response(page({ next, error: "That password didn't work. Try again." }), { status: 401, headers: HTML });
    }
    if (signedIn) return new Response(null, { status: 303, headers: { location: '/' } });
    return new Response(page({ next: safe(url.searchParams.get('next') ?? '/') }), { status: 200, headers: HTML });
  }
  if (signedIn || OPEN.some((r) => r.test(url.pathname))) return new Response(null, { headers: { 'x-middleware-next': '1' } });
  if (url.pathname.startsWith('/api/')) return Response.json({ error: 'Sign in first.' }, { status: 401, headers: { 'cache-control': 'no-store' } });
  return new Response(page({ next: url.pathname + url.search }), { status: 401, headers: HTML });
}
`;
const fn = join(OUT, 'functions/_gate.func');
await mkdir(fn, { recursive: true });
await writeFile(join(fn, 'index.js'), gate);
await writeFile(join(fn, '.vc-config.json'), JSON.stringify({ runtime: 'edge', entrypoint: 'index.js' }, null, 2) + '\n');

// Every request goes through the gate first, and nothing is offered to search engines
const configFile = join(OUT, 'config.json');
const config = JSON.parse(await readFile(configFile, 'utf8'));
config.routes = [
  { src: '/(.*)', middlewarePath: '_gate', continue: true, override: true },
  { src: '/(.*)', headers: { 'X-Robots-Tag': 'noindex, nofollow' }, continue: true },
  ...(config.routes ?? []),
];
await writeFile(configFile, JSON.stringify(config, null, 2) + '\n');

// The server function needs only its compiled code and the packages it uses. The adapter's file
// tracing copies the whole project into it (code that reads files from the working folder), so
// everything else goes: .env, test leads, sources, the other brand's build.
const RENDER = join(OUT, 'functions/_render.func');
const KEEP = new Set(['.vercel', 'node_modules', 'package.json', '.vc-config.json']);
for (const name of await readdir(RENDER)) if (!KEEP.has(name)) await rm(join(RENDER, name), { recursive: true, force: true });

// Nothing that must stay on this Mac may be in the upload: stop the build if it is
const FORBIDDEN_FILE = /^(\.env(\..*)?|rates\.json|spacecraft-projects\.raw\.json|leads\.json|events\.jsonl|decisions\.json)$/;
const problems = [];
const walk = async (dir) => {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name === '.data' || e.name === '.data-dc') problems.push(p); else await walk(p); continue; }
    if (FORBIDDEN_FILE.test(e.name)) problems.push(p);
    else if ((await stat(p)).size < 20_000_000 && /\.(m?js|cjs|json|html|txt|map)$/.test(e.name) && (await readFile(p, 'utf8')).includes('sk-ant-')) problems.push(`${p} (holds a Claude key)`);
  }
};
await walk(OUT);
if (problems.length) {
  console.error(`\nStopped: these must not leave this Mac:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}

// 3. Leak check on what Vercel will serve publicly
run('node', ['scripts/check.mjs'], { BRAND: brand, CHECK_DIST: join(OUT, 'static') });

// 4. Into this brand's deploy folder (its .vercel/project.json, the link, stays)
const DEST = join(ROOT, '.vercel-deploy', brand, '.vercel');
await mkdir(DEST, { recursive: true });
await rm(join(DEST, 'output'), { recursive: true, force: true });
await cp(OUT, join(DEST, 'output'), { recursive: true });
await rm(OUT, { recursive: true, force: true });
console.log(`\n${B.name} built for Vercel in .vercel-deploy/${brand}/.vercel/output${existsSync(join(DEST, 'project.json')) ? ' (linked)' : ' (not linked yet)'}`);

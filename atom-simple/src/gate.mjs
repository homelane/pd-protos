// Atom v1.1's sign-in for the deployed copy on Vercel (PD, 2 Dec 2026: "deploy it using Vercel. With a single password
// that can be shared with whoever is accessing"; then "limit access to only five people, including myself"). A work email
// on the access list plus the shared password opens a signed session cookie; the list is checked again on every request,
// so taking an email off it shuts that person out once deployed. Every request (page, script, data, picture, 3D part)
// passes through here first; with no password or an empty list nothing is served. Wrong tries are limited per address.
// On this Mac the gate is off (the local server never loads this file).
//   APP_PASSWORD   the shared password, set on the Vercel project by PD; never in the code, the build or a log
//   access.txt     who may sign in, one email per line (PD's file, kept out of git, sent in the build; SIMPLE_ACCESS_FILE)
//   ACCESS_EMAILS  more emails on the Vercel project, comma separated (optional)
// Changing APP_PASSWORD signs everyone out.
import crypto from 'node:crypto';
import fs from 'node:fs';

const COOKIE = 'atom_session';
const DAYS = 7;
const DOMAINS = ['homelane.com', 'designcafe.com'];
const csv = (s) => String(s ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
const fileEmails = () => { try { return fs.readFileSync(process.env.SIMPLE_ACCESS_FILE ?? '', 'utf8').split('\n').map((l) => l.replace(/#.*/, '').trim().toLowerCase()).filter(Boolean); } catch { return []; } };
const cfg = () => ({ password: process.env.APP_PASSWORD ?? '', emails: new Set([...csv(process.env.ACCESS_EMAILS), ...fileEmails()]) });
const key = (password) => crypto.createHash('sha256').update(`atom-v1.1|${password}`).digest();
const sign = (body, password) => crypto.createHmac('sha256', key(password)).update(body).digest('base64url');
const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(String(a)).digest(), crypto.createHash('sha256').update(String(b)).digest());

/** may this email sign in: a HomeLane or DesignCafe address, and on the access list */
export function allowed(email, emails) {
  const e = String(email ?? '').trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+$/.test(e) && DOMAINS.includes(e.split('@')[1]) && emails.has(e);
}
/** a session cookie's value: who, when it ends, signed with the password */
export function token(email, password, now = Date.now()) {
  const body = Buffer.from(`${String(email).toLowerCase()}|${now + DAYS * 86400_000}`).toString('base64url');
  return `${body}.${sign(body, password)}`;
}
/** the signed-in email for a cookie value, or null: signed with this password, not yet ended, still on the list */
export function who(value, c = cfg(), now = Date.now()) {
  const [body, mac] = String(value ?? '').split('.');
  if (!body || !mac || !c.password || !same(mac, sign(body, c.password))) return null;
  const [email, end] = Buffer.from(body, 'base64url').toString().split('|');
  return Number(end) > now && allowed(email, c.emails) ? email : null;
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
function page(res, status, msg = '', email = '') {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'" });
  res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Atom v1.1</title><meta name="robots" content="noindex, nofollow"><style>
:root{--bg:#f6f5f2;--panel:#fff;--fg:#1f2328;--muted:#67707a;--line:#e3e1dc;--acc:#284180;--bad:#b5361f}
body{margin:0;min-height:100vh;display:grid;place-items:center;align-content:center;gap:16px;background:var(--bg);color:var(--fg);font:15px/1.5 Lato,-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;padding:16px}
form{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:28px;width:min(360px,100%);box-sizing:border-box}h1{font-size:22px;margin:0 0 4px;color:#E71C24}p{margin:0 0 18px;color:var(--muted);font-size:14px}
label{display:block;font-size:13px;color:var(--muted);margin:12px 0 4px}input{width:100%;box-sizing:border-box;height:40px;padding:0 12px;border:1px solid var(--line);border-radius:8px;font:inherit;background:var(--panel);color:var(--fg)}
button{margin-top:18px;width:100%;height:40px;border:0;border-radius:8px;background:var(--acc);color:#fff;font:inherit;font-weight:700;cursor:pointer}.err{color:var(--bad);font-size:14px;margin:12px 0 0}
footer{color:var(--muted);font-size:12px;text-align:center;max-width:360px}</style></head><body>
<form method="post" action="/__login"><h1>Atom v1.1</h1><p>Last year's utilisation, the catalogue and the modules, HomeLane and DesignCafe. Sign in with your work email and the shared password.</p>
<label for="e">Work email</label><input id="e" type="email" name="email" value="${esc(email)}" required autocomplete="email" autofocus>
<label for="p">Password</label><input id="p" type="password" name="password" required autocomplete="current-password">
${msg ? `<p class="err">${esc(msg)}</p>` : ''}<button type="submit">Sign in</button></form>
<footer>Built by Priyadeep Sinha to complete the catalogue restructuring exercise. Not an official HomeLane or DesignCafe tool.</footer></body></html>`);
}
const read = (req) => new Promise((ok) => { let s = ''; req.on('data', (c) => { s += c; if (s.length > 4096) req.destroy(); }); req.on('end', () => ok(s)); });
const tries = new Map();

/** true when the request may go on; otherwise the gate has answered it (the sign-in page, a sign-in, a sign-out) */
export async function gate(req, res) {
  const c = cfg(), u = new URL(req.url ?? '/', 'http://x');
  if (!c.password || !c.emails.size) { res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }); res.end('Not ready: the password or the access list is not set on this deployment yet.'); return false; }
  const secure = String(req.headers['x-forwarded-proto'] ?? '').includes('https') ? '; Secure' : '';
  if (u.pathname === '/__logout') { res.writeHead(303, { location: '/', 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}` }); res.end(); return false; }
  if (u.pathname === '/__login' && req.method === 'POST') {
    const ip = String(req.headers['x-forwarded-for'] ?? req.socket?.remoteAddress ?? '').split(',')[0].trim(), t = tries.get(ip);
    if (t && Date.now() - t.since < 15 * 60_000 && t.n >= 8) { page(res, 429, 'Too many tries. Wait 15 minutes.'); return false; }
    const f = new URLSearchParams(await read(req)), email = String(f.get('email') ?? '').trim().toLowerCase(), given = String(f.get('password') ?? '');
    if (!same(given, c.password)) {
      tries.set(ip, t && Date.now() - t.since < 15 * 60_000 ? { n: t.n + 1, since: t.since } : { n: 1, since: Date.now() });
      await new Promise((ok) => setTimeout(ok, 400));
      page(res, 403, 'That password is not right.', email); return false;
    }
    if (!allowed(email, c.emails)) { page(res, 403, 'This email is not on the access list.', email); return false; }
    tries.delete(ip);
    res.writeHead(303, { location: '/', 'set-cookie': `${COOKIE}=${token(email, c.password)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; SameSite=Lax${secure}` });
    res.end(); return false;
  }
  const v = String(req.headers.cookie ?? '').split(/;\s*/).find((x) => x.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  if (who(v, c)) return true;
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/vendor/') || u.pathname.startsWith('/pictures/')) { res.writeHead(401, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end('{"error":"sign in first"}'); return false; }
  page(res, 401); return false;
}

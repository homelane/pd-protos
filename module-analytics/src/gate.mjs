// Sign-in for the deployed build (PD, 26 Nov 2026: the same as the insights agent: "an email ID field ... only a list of
// people who can access ... email and a common password for all"). A work email on the access list plus the shared
// password opens a signed session cookie; the list and the domain are checked again on every request, so taking an
// email off the list shuts that person out at once. Wrong tries are limited per address. On this Mac the gate is off.
//   APP_PASSWORD     the shared password (set on the Vercel project by PD; never in the code or the build)
//   access.txt       who may sign in, one email per line (in the build; ACCESS_EMAILS on the project adds more)
//   ALLOWED_DOMAINS  homelane.com,designcafe.com unless set
// Changing APP_PASSWORD signs everyone out.
import crypto from 'node:crypto';
import fs from 'node:fs';

const COOKIE = 'ma_session';
const HOURS = 12;
const csv = (s) => String(s ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
// the access list: access.txt in the build (one email per line, # for notes; PD edits it on this Mac, then builds and
// deploys), plus any in ACCESS_EMAILS on the Vercel project
const fileEmails = () => { try { return fs.readFileSync(process.env.MA_ACCESS_FILE ?? '', 'utf8').split('\n').map((l) => l.replace(/#.*/, '').trim().toLowerCase()).filter(Boolean); } catch { return []; } };
const cfg = () => ({ password: process.env.APP_PASSWORD ?? '', emails: new Set([...csv(process.env.ACCESS_EMAILS), ...fileEmails()]), domains: csv(process.env.ALLOWED_DOMAINS || 'homelane.com,designcafe.com') });
const key = (password) => crypto.createHash('sha256').update(`module-analytics|${password}`).digest();
const b64 = (s) => Buffer.from(s).toString('base64url');
const sign = (body, password) => crypto.createHmac('sha256', key(password)).update(body).digest('base64url');
const same = (a, b) => { const x = crypto.createHash('sha256').update(a).digest(), y = crypto.createHash('sha256').update(b).digest(); return crypto.timingSafeEqual(x, y); };

/** may this email sign in: a work domain, and on the access list */
export function allowed(email, c = cfg()) {
  const e = String(email ?? '').trim().toLowerCase(), domain = e.split('@')[1] ?? '';
  return /^[^@\s]+@[^@\s]+$/.test(e) && c.domains.includes(domain) && c.emails.has(e);
}
export function token(email, password, now = Date.now()) {
  const body = b64(`${email.toLowerCase()}|${now + HOURS * 3600_000}`);
  return `${body}.${sign(body, password)}`;
}
/** the signed-in email from a cookie value, or null: a good signature, not expired, still allowed */
export function who(value, c = cfg(), now = Date.now()) {
  const [body, mac] = String(value ?? '').split('.');
  if (!body || !mac || !c.password || !same(mac, sign(body, c.password))) return null;
  const [email, exp] = Buffer.from(body, 'base64url').toString().split('|');
  return Number(exp) > now && allowed(email, c) ? email : null;
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
function page(res, status, msg = '', email = '') {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'" });
  res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Homevista Module Analytics</title><style>
:root{--bg:#f6f5f2;--panel:#fff;--fg:#1f2328;--muted:#67707a;--line:#e3e1dc;--acc:#1f5f8b;--bad:#b5361f}@media (prefers-color-scheme:dark){:root{--bg:#15171a;--panel:#1c1f23;--fg:#e8e6e3;--muted:#a0a7b0;--line:#2e3238;--acc:#7fb3e0;--bad:#f0785e;color-scheme:dark}}
body{margin:0;min-height:100vh;display:grid;place-items:center;align-content:center;gap:16px;background:var(--bg);color:var(--fg);font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;padding:16px}
form{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:28px;width:min(360px,100%);box-sizing:border-box}h1{font-size:20px;margin:0 0 4px}p{margin:0 0 18px;color:var(--muted);font-size:14px}
label{display:block;font-size:13px;color:var(--muted);margin:12px 0 4px}input{width:100%;box-sizing:border-box;height:40px;padding:0 12px;border:1px solid var(--line);border-radius:8px;font:inherit;background:var(--panel);color:var(--fg)}
button{margin-top:18px;width:100%;height:40px;border:0;border-radius:8px;background:var(--acc);color:#fff;font:inherit;font-weight:600;cursor:pointer}.err{color:var(--bad);font-size:14px;margin:12px 0 0}</style></head><body>
<form method="post" action="/__login"><h1>Homevista Module Analytics</h1><p>Sign in with your work email and the shared password.</p>
<label for="e">Work email</label><input id="e" type="email" name="email" value="${esc(email)}" required autocomplete="email" autofocus>
<label for="p">Password</label><input id="p" type="password" name="password" required autocomplete="current-password">
${msg ? `<p class="err">${esc(msg)}</p>` : ''}<button type="submit">Sign in</button></form><footer style="color:var(--muted);font-size:12px;text-align:center">Copyright (c) Homevista Decor and Furnishings Private Limited</footer></body></html>`);
}
const read = (req) => new Promise((ok) => { let s = ''; req.on('data', (c) => { s += c; if (s.length > 4096) req.destroy(); }); req.on('end', () => ok(s)); });
const tries = new Map();

/** true when the request may go on; otherwise the gate has answered it (sign-in page, sign-in, sign-out) */
export async function gate(req, res) {
  const c = cfg(), u = new URL(req.url ?? '/', 'http://x');
  if (!c.password || !c.emails.size) { res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' }); res.end('Not ready: APP_PASSWORD is not set, or the access list is empty.'); return false; }
  const secure = (req.headers['x-forwarded-proto'] ?? '').includes('https') ? '; Secure' : '';
  if (u.pathname === '/__logout') { res.writeHead(303, { location: '/', 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}` }); res.end(); return false; }
  if (u.pathname === '/__login' && req.method === 'POST') {
    const ip = String(req.headers['x-forwarded-for'] ?? req.socket?.remoteAddress ?? '').split(',')[0].trim(), t = tries.get(ip);
    if (t && Date.now() - t.since < 15 * 60_000 && t.n >= 8) { page(res, 429, 'Too many tries. Wait 15 minutes.'); return false; }
    const f = new URLSearchParams(await read(req)), email = String(f.get('email') ?? '').trim().toLowerCase(), pw = String(f.get('password') ?? '');
    if (!same(pw, c.password)) {
      tries.set(ip, t && Date.now() - t.since < 15 * 60_000 ? { n: t.n + 1, since: t.since } : { n: 1, since: Date.now() });
      page(res, 403, 'That password is not right.', email); return false;
    }
    if (!allowed(email, c)) { page(res, 403, 'This email is not on the access list. Ask the owner to add you.', email); return false; }
    tries.delete(ip);
    res.writeHead(303, { location: '/', 'set-cookie': `${COOKIE}=${token(email, c.password)}; Path=/; Max-Age=${HOURS * 3600}; HttpOnly; SameSite=Lax${secure}` });
    res.end(); return false;
  }
  const v = (req.headers.cookie ?? '').split(/;\s*/).find((x) => x.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  if (who(v, c)) return true;
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/vendor/')) { res.writeHead(401, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end('{"error":"sign in first"}'); return false; }
  page(res, 401); return false;
}

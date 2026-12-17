// Signing in with a mobile number and a one-time code, so the journey shows end to end as a customer lives it (PD, 2 Nov
// 2026). A prototype: no SMS goes out, and the code is always 1234. A visitor can look for their society without signing
// in; opening a society, a home or a shared link, and every route that designs, talks or shows the catalogue's pieces,
// needs it. Nothing about the visitor is kept on this Mac: the session is a signed cookie holding only the number's last
// four digits (to say whose it is) and when it began; it ends with the browser, or after 12 hours.
import { createHmac, timingSafeEqual } from 'node:crypto'
import { SECRET } from '../../../prototype-5/server/public/looks.mjs'

export const OTP = '1234'
const COOKIE = 'sc4x_session', TTL = 12 * 3600_000

/** An Indian mobile number as people type it (+91, 0, spaces), as its 10 digits; null when it isn't one. */
export function phoneOf(v) {
  const d = String(v || '').replace(/[\s()-]/g, '').replace(/^(?:\+?91|0)(?=\d{10}$)/, '')
  return /^[6-9]\d{9}$/.test(d) ? d : null
}
export const masked = (last4) => `+91 •••••• ${last4}`
const sign = (body) => createHmac('sha256', SECRET).update(`session:${body}`).digest('base64url').slice(0, 32)

/** The cookie a signed-in visitor gets: their number's last four digits and when it began, signed. */
export function issue(phone) {
  const body = Buffer.from(JSON.stringify({ p: phone.slice(-4), t: Date.now() })).toString('base64url')
  return `${body}.${sign(body)}`
}
/** The visitor's session from their cookie, or null: { last4 } while its signature holds and it is under 12 hours old. */
export function sessionOf(req) {
  const raw = String(req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))
  if (!raw) return null
  const [body, sig] = raw.slice(COOKIE.length + 1).split('.')
  if (!body || !sig) return null
  const want = Buffer.from(sign(body)), got = Buffer.from(sig)
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null
  try { const s = JSON.parse(Buffer.from(body, 'base64url').toString()); return /^\d{4}$/.test(s.p) && Date.now() - s.t < TTL && s.t <= Date.now() ? { last4: s.p } : null } catch { return null }
}
/** The account a signed-in visitor's credits and room views are kept against (server/renders.mjs): their sign-in, as an
 *  opaque id (a signature of the session, never the number). No phone number is kept, so signing in again is a new account,
 *  with its credits afresh. null when not signed in. */
export function accountOf(req) {
  if (!sessionOf(req)) return null
  const raw = String(req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))
  return createHmac('sha256', SECRET).update(`account:${raw.slice(COOKIE.length + 1).split('.')[0]}`).digest('hex').slice(0, 24)
}
/** The Set-Cookie header: for this browser session only (no expiry), never readable by the page's scripts. */
export function cookie(value, req) {
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''
  return value ? `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax${secure}` : `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`
}
// the visitor routes that need a signed-in visitor: a society's own page and its flats, the home designed and talked
// with, its models, the catalogue's pieces and their photos. Looking for a society (the directory, the open ones'
// pictures, the landing page's home turning in 3D) does not
const GATED = [/^\/api\/societies\/[a-z0-9-]{1,48}(?:\/(?:flat|similar|ask))?$/, /^\/api\/home\/(?:design|talk|model\/)/, /^\/api\/pieces\//, /^\/api\/photo\//, /^\/api\/renders(?:\/|$)/]   // (a room's photoreal view: server/renders.mjs)
export const gated = (pathname) => GATED.some((re) => re.test(pathname))

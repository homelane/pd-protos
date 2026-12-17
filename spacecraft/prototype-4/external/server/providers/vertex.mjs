// Engine B on Google's Nano Banana 3 (gemini-nano-banana-3) through Vertex AI: the vendor recommended to PD on 10 Dec 2026
// (docs/render-vendors.md). Written against Google's published API and never yet run: there is no key, so nothing has been
// sent. Off until PD (never Claude) creates a Google Cloud service account for it and saves its JSON key as
// ~/.protos/spacecraft-render-vertex.json (outside the repo; never printed or copied). Vertex takes no API key for this
// model: the server signs a short token request with the service account (Google's OAuth2 JWT flow) and uses the access
// token for an hour. The outbound guard (server/egress.mjs) lets the server reach only aiplatform.googleapis.com and the
// key's token host while this is on. What goes out: our own still of a room (our 3D; no person, no photo of theirs) and
// Claude's instruction. Global endpoint only (Google: no India region; you cannot choose where it is processed).
import { createSign } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const KEY_FILE = process.env.SC4X_VERTEX_KEY || path.join(os.homedir(), '.protos', 'spacecraft-render-vertex.json')
export const MODEL = process.env.SC4X_VERTEX_MODEL || 'gemini-nano-banana-3'
const SIZE = process.env.SC4X_VERTEX_SIZE || '1K'   // (1K at 3:2 is 1248 x 832, about $0.036 a picture; above about 1 MP bills at 2K)
const API = 'aiplatform.googleapis.com'
const key = () => { try { const k = JSON.parse(fs.readFileSync(KEY_FILE, 'utf8')); return k.client_email && k.private_key && k.project_id ? k : null } catch { return null } }
export const ready = () => !!key()
const tokenUri = (k) => (k && k.token_uri) || 'https://oauth2.googleapis.com/token'
/** The hosts this vendor needs, for the outbound guard. */
export const hosts = () => { const k = key(); return k ? [API, new URL(tokenUri(k)).hostname] : [] }

let cached = null
async function accessToken(k) {
  if (cached && cached.email === k.client_email && cached.until > Date.now() + 60_000) return cached.token
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000)
  const head = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: k.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform', aud: tokenUri(k), iat: now, exp: now + 3600 })}`
  const jwt = `${head}.${createSign('RSA-SHA256').update(head).sign(k.private_key, 'base64url')}`
  const res = await fetch(tokenUri(k), { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }), signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error(`Google sign-in for the image model failed (${res.status})`)
  const j = await res.json(); cached = { email: k.client_email, token: j.access_token, until: Date.now() + (j.expires_in || 3600) * 1000 }
  return cached.token
}

/** Our still made photoreal: { image, mock: false }. Throws if the model sends no picture (a safety refusal or text only). */
export async function render({ still, prompt, size = [1536, 1024] }) {
  const k = key(); if (!k) throw new Error('the image model is off: no key')
  const ratio = size[0] / size[1] > 1.4 ? '3:2' : size[0] / size[1] > 1.15 ? '4:3' : '1:1'
  const body = {
    contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/jpeg', data: Buffer.from(still).toString('base64') } }, { text: prompt }] }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'], thinkingConfig: { thinkingLevel: 'MEDIUM', includeThoughts: false },
      imageConfig: { imageSize: SIZE, aspectRatio: ratio, imageOutputOptions: { mimeType: 'image/jpeg', compressionQuality: 90 } } },
  }
  const url = `https://${API}/v1/projects/${encodeURIComponent(k.project_id)}/locations/global/publishers/google/models/${MODEL}:generateContent`
  const res = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${await accessToken(k)}`, 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(body), signal: AbortSignal.timeout(180_000) })
  if (!res.ok) throw new Error(`the image model answered ${res.status}`)
  const j = await res.json(), parts = j?.candidates?.[0]?.content?.parts || []
  const pic = parts.map((p) => p.inlineData || p.inline_data).find((d) => d && /^image\//.test(d.mimeType || d.mime_type || '') && d.data)
  if (!pic) throw new Error(`the image model sent no picture (${j?.candidates?.[0]?.finishReason || 'no reason given'})`)
  return { image: Buffer.from(pic.data, 'base64'), mock: false }
}

// The one door out. This project may reach only Claude's API (api.anthropic.com) and this machine; anything else is
// refused before it leaves, whether it is fetch or a raw http(s) request. Imported first by every entry point.
import http from 'node:http'
import https from 'node:https'

export const ALLOWED_HOSTS = ['api.anthropic.com']
const LOCAL = ['127.0.0.1', 'localhost', '::1', '[::1]']
const allowed = (host) => LOCAL.includes(host) || ALLOWED_HOSTS.includes(host)
const refuse = (host) => { const e = new Error(`Blocked: this showcase talks only to Claude's API, not ${host}`); e.code = 'EGRESS_BLOCKED'; return e }

if (!globalThis.__protosEgress) {
  globalThis.__protosEgress = true
  const realFetch = globalThis.fetch
  globalThis.fetch = (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    if (!allowed(url.hostname)) return Promise.reject(refuse(url.hostname))
    return realFetch(input, init)
  }
  for (const mod of [http, https]) {
    for (const name of ['request', 'get']) {
      const real = mod[name]
      mod[name] = function (...args) {
        const a = args[0]
        const host = typeof a === 'string' || a instanceof URL ? new URL(a).hostname : (a && (a.hostname || a.host || '').replace(/:\d+$/, '')) || 'localhost'
        if (!allowed(host)) throw refuse(host)
        return real.apply(this, args)
      }
    }
  }
}

/** Security headers for every page and API answer: the browser may load and call only this server. */
export const PAGE_HEADERS = {
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'self'",
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
}

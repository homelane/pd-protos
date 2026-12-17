// The one door out of v4 for visitors' server (as AI Showcase's src/egress.mjs): this Mac, Claude's API, and the image
// model's vendor only while Engine B's vendor is on (its key saved by PD under ~/.protos/: server/providers/). Anything
// else is refused before it leaves, whether fetch or a raw http(s) request. Imported first by server.mjs.
import http from 'node:http'
import https from 'node:https'
import { vendorHosts } from './providers/index.mjs'

const LOCAL = ['127.0.0.1', 'localhost', '::1', '[::1]']
export const ALWAYS = ['api.anthropic.com']
export const allowed = (host) => LOCAL.includes(host) || ALWAYS.includes(host) || vendorHosts().includes(host)
const refuse = (host) => Object.assign(new Error(`Blocked: v4 for visitors reaches only this Mac, Claude's API and the image model's vendor, not ${host}`), { code: 'EGRESS_BLOCKED' })

if (!globalThis.__sc4xEgress) {
  globalThis.__sc4xEgress = true
  const realFetch = globalThis.fetch
  globalThis.fetch = (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    if (!allowed(url.hostname)) return Promise.reject(refuse(url.hostname))
    return realFetch(input, init)
  }
  for (const mod of [http, https]) for (const name of ['request', 'get']) {
    const real = mod[name]
    mod[name] = function (...args) {
      const a = args[0]
      const host = typeof a === 'string' || a instanceof URL ? new URL(a).hostname : (a && (a.hostname || a.host || '').replace(/:\d+$/, '')) || 'localhost'
      if (!allowed(host)) throw refuse(host)
      return real.apply(this, args)
    }
  }
}

// Tiny hash router with a query string. Every level of the hierarchy has a URL,
// so the back button and the breadcrumb both work.
import { useState, useEffect } from 'react'

export function parseHash(h) {
  const raw = (h || '').replace(/^#\/?/, '')
  const [pathPart, qs] = raw.split('?')
  const parts = pathPart.split('/').filter(Boolean).map(decodeURIComponent)
  const query = Object.fromEntries(new URLSearchParams(qs || ''))
  const [p0, p1] = parts
  if (!p0) return { path: 'home', query }
  if (p0 === 'orders' && p1) return { path: 'order', id: p1, query }
  if (p0 === 'overview') return { path: 'overview', city: p1 || null, query }
  if (p0 === 'analysis') return { path: 'analysis', query }
  if (p0 === 'prediction') return { path: 'prediction', query }
  if (p0 === 'intelligence') return { path: 'ask', query }
  if (p0 === 'homes') return { path: 'homes', query }
  if (p0 === 'attention') return { path: 'attention', query }
  if (p0 === 'planning') return { path: 'planning', query }
  if (p0 === 'flow') return { path: 'flow', query }
  if (p0 === 'learning') return { path: 'learning', query }
  if (p0 === 'team') return { path: 'team', query }
  if (p0 === 'queue') return { path: 'queue', query }
  if (p0 === 'ask') return { path: 'ask', query }
  if (p0 === 'today') return { path: 'today', query }
  if (p0 === 'me') return { path: 'me', query }
  if (p0 === 'sites') return { path: 'sites', query }
  return { path: 'home', query }
}

export function useHashRoute() {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const on = () => setHash(window.location.hash)
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return parseHash(hash)
}

export function go(to) {
  window.location.hash = to
}
export const enc = (s) => encodeURIComponent(s)
export const orderUrl = (id) => `#/orders/${enc(id)}`
// One builder for every view URL: drops empty and 'all' filters so links stay short.
export function viewUrl(path, params = {}) {
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all'))
  const qs = new URLSearchParams(clean).toString()
  return `#/${path}${qs ? `?${qs}` : ''}`
}
export const homesUrl = (params = {}) => viewUrl('homes', params)
export const analysisUrl = (params = {}) => viewUrl('analysis', params)
export const predictionUrl = (params = {}) => viewUrl('prediction', params)
export const askUrl = (q) => `#/ask?q=${enc(q)}`

// SpaceCraft v3's canvas, headless, for an agent to look at a design: the release gate's Chrome (tools/release/chrome.mjs:
// its own profile, Claude's API mapped to nowhere, the page never holds a key), on SpaceCraft's own server (127.0.0.1:5199).
//
// Read-only by construction: before a home is opened, the page's every write to the server (a POST, PUT, PATCH or DELETE,
// and a beacon) is answered "refused" without leaving the page, so a review never saves a home, a plan or a drawing, and
// never teaches a plan what it learned. Only the design's own pictures and numbers come back.
import { readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { launch } from '../../../tools/release/chrome.mjs'
import { DATA } from './store.mjs'

export const SC = process.env.SC_URL || 'http://127.0.0.1:5199'
const GUARD = `(() => { if (window.__scReadOnly) return; window.__scReadOnly = { refused: [] };
  const W = /^(POST|PUT|PATCH|DELETE)$/i, f0 = window.fetch.bind(window);
  window.fetch = (u, o = {}) => { const m = (o && o.method) || (u && u.method) || 'GET'; if (W.test(m)) { window.__scReadOnly.refused.push(m + ' ' + String(u && u.url || u).slice(0, 120)); return Promise.resolve(new Response(JSON.stringify({ ok: false, readOnly: true }), { status: 403, headers: { 'Content-Type': 'application/json' } })) } return f0(u, o) };
  if (navigator.sendBeacon) navigator.sendBeacon = (u) => { window.__scReadOnly.refused.push('BEACON ' + String(u).slice(0, 120)); return true };
  const X = XMLHttpRequest.prototype.open, S = XMLHttpRequest.prototype.send; XMLHttpRequest.prototype.open = function (m, u) { this.__w = W.test(m) ? m + ' ' + u : null; return X.apply(this, arguments) };
  XMLHttpRequest.prototype.send = function () { if (this.__w) { window.__scReadOnly.refused.push(this.__w); return } return S.apply(this, arguments) };
  try { localStorage.setItem('sc.readOnlyReview', '1') } catch {}
})()`

let opened = 0
/** Opens a saved home by its id; returns { page, close }. scripts: files put into the page once it is open. */
export async function openDesign(homeId, { scripts = [], query = '' } = {}) {   // query: e.g. 'catalogue=v3', the page on a catalogue for this run only
  // each browser its own throwaway profile, so two reviews (one by hand, one by itself) can run at once
  const profile = path.join(DATA, 'chrome', `${process.pid}-${++opened}`)
  const page0 = await launch({ profile, width: 1600, height: 1000 })
  const shut = page0.close.bind(page0)
  const page = Object.assign(page0, { close: async () => { await shut(); try { rmSync(profile, { recursive: true, force: true }) } catch {} } })
  try {
    await page.go(`${SC}/editor.html${query ? `?${query}` : ''}`)
    if (!(await page.until('typeof layer!=="undefined" && window.SCHomes && typeof SCHomes.openById==="function"', { timeoutMs: 60000 }))) throw new Error(`SpaceCraft v3 did not load at ${SC}: ${page.errors.slice(0, 2).join(' | ')}`)
    await page.eval(GUARD)
    const r = await page.eval(`SCHomes.openById(${JSON.stringify(homeId)}).then(r => ({ ok: !!(r && r.ok), reason: r && r.reason ? String(r.reason).replace(/<[^>]+>/g, '') : null }))`, { timeoutMs: 90000 })
    if (!r.ok) throw new Error(`SpaceCraft could not open ${homeId}: ${r.reason || 'no reason given'}`)
    if (!(await page.until('layer.find(".room").length > 0', { timeoutMs: 30000 }))) throw new Error(`${homeId} opened with no rooms`)
    await new Promise((res) => setTimeout(res, 2500)) // the design settles (models, prices, the rules' first pass)
    await page.eval(`document.querySelectorAll('.keep-this, [data-a="keep"]').forEach(b => b.style.display = 'none')`).catch(() => {})
    for (const f of scripts) await page.eval(readFileSync(f, 'utf8'))
  } catch (e) { await page.close(); throw e }
  return { page, refused: () => page.eval('(window.__scReadOnly||{}).refused||[]'), close: () => page.close() }
}

/** The saved homes SpaceCraft has (its server's list), newest first. */
export async function listHomes() {
  const r = await fetch(`${SC}/api/homes`)
  if (!r.ok) throw new Error(`SpaceCraft's server answered ${r.status}`)
  const j = await r.json(), list = Array.isArray(j) ? j : j.homes || []
  return list.map((h) => ({ id: h.tempId || h.rosterId || h.id, key: h.id, name: h.homeName || h.name || '', rooms: (h.rooms || []).length, roomNames: h.rooms || [], units: h.units || 0, pieces: h.pieces || 0, kitchen: h.kitchen || null, updated: h.savedAt || null })).filter((h) => h.id)
    .sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')))
}

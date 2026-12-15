// The whole SpaceCraft canvas, headless: every script prototype-3/editor.html loads that designs, prices, plans or cuts a
// home (the editor included), run in a Node vm over stand-ins for the page. Konva itself is the canvas's own
// (js/lib/konva.min.js), drawing onto stand-in canvas elements; the page's elements keep what is written to them (the
// budget field); fetch answers from the plan and home libraries on disk; timers wait in a queue (nothing autosaves).
// So the canvas's own buildDesign, selectCustomer, homes.js openHome and quoteTotals run unchanged.
'use strict'
const fs = require('fs'), path = require('path'), vm = require('vm')

const ROOT = path.resolve(__dirname, '..')                  // SpaceCraft Alterego
const P3 = process.env.SC_ENGINE_SCRIPTS || path.join(ROOT, 'prototype-3')
// what the canvas page loads that the engine has no use for: 3D, the photo renders, the chat and the hub's UI helpers
const SKIP = new Set(['js/view3d.js', 'js/walk3d.js', 'js/light3d.js', 'js/edit3d.js', 'js/photoreal.js', 'js/claude_client.js', 'js/chat.js',
  'js/finder.js', 'js/journey.js', 'js/real3d.js', 'js/look3d.js', 'js/catalogue_sync.js', 'js/catalogue_menu.js', 'js/drawings_export.js'])   // quote_summary.js loads (its page work is inside functions): SCQuote.rooms() is the two-level quote the customer app leads with (18 Oct 2026)   // plantrace.js stays: opening a home clears the last plan through it
// files a copy may not have: Atom's room budget model is this Mac's only (engine/room-budgets.mjs); without it the old split
const OPTIONAL = new Set(['data/room_budgets.js', 'data/kitchen_kit.js', 'data/v3_catalogue.js', 'data/v3_kitchen.js'])   // and the kitchen kit, from Atom's usage (6 Dec 2026): without it the kitchen panel has no boxes; and SKU Creator V3's live units (engine/v3-catalogue.mjs, 11 Dec 2026): without them the kitchen is SpaceCraft's own units; and V3's drawn preview (data/v3_kitchen.js, 10 Dec 2026), left out of the deployed build like Atom's files
const noop = () => {}
// a stand-in is in no document: walking up its parents (Konva does, removing a layer's canvas) ends at once
const NO_PARENT = new Set(['parentNode', 'parentElement', 'ownerDocument', 'nextSibling', 'previousSibling', 'firstChild', 'lastChild', 'offsetParent'])

// ---- a stand-in for whatever the page reaches for and the engine ignores: any property, any call, any construction
function stub() { return new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'length' ? 0 : NO_PARENT.has(k) ? null : stub()), apply: () => stub(), construct: () => stub(), set: () => true }) }

// ---- page elements that remember what is written to them (value, innerHTML, dataset...)
function element(id) {
  const store = { id, value: '', innerHTML: '', textContent: '', checked: false, style: {}, dataset: {}, children: [], clientWidth: 1200, clientHeight: 800, offsetWidth: 1200, offsetHeight: 800 }
  const el = new Proxy(store, { get: (t, k) => {
    if (k in t) return t[k]
    if (NO_PARENT.has(k)) return null
    if (k === 'classList') return { add: noop, remove: noop, toggle: noop, contains: () => false }
    if (k === 'getBoundingClientRect') return () => ({ x: 0, y: 0, width: 1200, height: 800, left: 0, top: 0, right: 1200, bottom: 800 })
    if (k === 'querySelector') return (q) => element((id || '') + ' ' + q)                    // a part of an element: a stand-in, never null
    if (k === 'querySelectorAll') return () => []
    if (k === 'getContext') return () => stub()
    if (k === Symbol.toPrimitive) return () => ''
    if (k === 'then') return undefined
    return typeof k === 'string' && /^(add|remove|append|prepend|insert|replace|set|focus|blur|click|scroll|dispatch|after|before|closest|contains|cloneNode|toggle|showModal|close|select)/.test(k) ? (() => el) : stub()
  }, set: (t, k, v) => { t[k] = v; return true } })
  return el
}

/** Loads the whole canvas, headless. opts: { homesDir, plansDir } for fetch; returns the vm context and helpers. */
function load(opts = {}) {
  const els = new Map(), timers = []
  const getEl = (id) => { if (!els.has(id)) els.set(id, element(id)); return els.get(id) }
  const doc = { getElementById: getEl, querySelector: () => null, querySelectorAll: () => [], createElement: (t) => element('new-' + t), createElementNS: (ns, t) => element('new-' + t),
    createTextNode: () => element('text'), addEventListener: noop, removeEventListener: noop, dispatchEvent: noop, body: element('body'), head: element('head'), documentElement: element('html'),
    fonts: { ready: Promise.resolve() }, hidden: false, visibilityState: 'visible', activeElement: null, title: '' }
  const readJson = (dir, id) => { const f = dir && path.join(dir, id.replace(/[^a-zA-Z0-9._-]/g, '') + '.json'); return f && fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null }
  const fetchShim = async (url, init) => {
    const u = String(url), m = u.match(/\/api\/(homes|plans)(?:\/([^/?#]+))?/), method = (init && init.method) || 'GET'
    const ok = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) })
    if (m && method === 'GET') {
      const dir = m[1] === 'homes' ? opts.homesDir : opts.plansDir
      if (m[2]) { const rec = (opts.records && opts.records[m[2]]) || readJson(dir, decodeURIComponent(m[2])); return rec ? ok(rec) : { ok: false, status: 404, json: async () => ({}) } }
      const list = dir && fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => { try { const r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); return Object.assign({ id: r.id }, r.summary || {}) } catch (e) { return null } }).filter(Boolean) : []
      return ok(list)
    }
    if (m) return ok({ ok: true, id: 'headless', savedAt: new Date().toISOString(), saves: 0 })   // writes go nowhere
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' }
  }
  const ctx = { console: { log: noop, info: noop, warn: noop, error: noop, debug: noop }, document: doc, fetch: fetchShim,
    setTimeout: (fn, ms) => { timers.push({ fn, ms: ms || 0 }); return timers.length }, clearTimeout: noop, setInterval: () => 0, clearInterval: noop, queueMicrotask,
    requestAnimationFrame: () => 0, cancelAnimationFrame: noop, localStorage: { getItem: () => null, setItem: noop, removeItem: noop }, sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    location: { search: opts.search || '', href: 'http://localhost/editor.html' + (opts.search || ''), hostname: 'localhost', origin: 'http://localhost', pathname: '/editor.html' },   // opts.search: the page's query, e.g. ?start=sample history: { replaceState: noop, pushState: noop },
    navigator: { userAgent: 'node', clipboard: { writeText: async () => {} } }, addEventListener: noop, removeEventListener: noop, dispatchEvent: noop, CustomEvent: function (t, o) { this.type = t; this.detail = o && o.detail },
    Event: function () {}, KeyboardEvent: function () {}, MouseEvent: function () {}, Image: function () { const im = this; let src = ''; im.onload = null; im.onerror = null; im.width = 1000; im.height = 800; im.naturalWidth = 1000; im.naturalHeight = 800; im.complete = true   // an image says it has loaded once it has a source (a traced plan's drawing)
      Object.defineProperty(im, 'src', { get: () => src, set: (v) => { src = v; Promise.resolve().then(() => { try { if (im.onload) im.onload({ target: im }) } catch (e) {} }) } }); im.decode = async () => {}; im.addEventListener = (ev, fn) => { if (ev === 'load') Promise.resolve().then(() => { try { fn({ target: im }) } catch (e) {} }) } }, FileReader: function () {}, Blob: function () {}, URL: Object.assign(function (u) { return new URL(u, 'http://localhost') }, { createObjectURL: () => '' }),
    URLSearchParams, atob: (s) => Buffer.from(s, 'base64').toString('binary'), btoa: (s) => Buffer.from(s, 'binary').toString('base64'), TextEncoder, TextDecoder, performance: { now: () => Date.now() },
    structuredClone, Promise, alert: noop, confirm: () => true, prompt: () => null, getComputedStyle: () => ({ getPropertyValue: () => '' }), matchMedia: () => ({ matches: false, addEventListener: noop }),
    innerWidth: 1400, innerHeight: 900, devicePixelRatio: 1, ResizeObserver: function () { return { observe: noop, disconnect: noop } }, MutationObserver: function () { return { observe: noop, disconnect: noop } },
    IntersectionObserver: function () { return { observe: noop, disconnect: noop } }, AbortController, AbortSignal }
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx; ctx.top = ctx; ctx.parent = ctx
  vm.createContext(ctx)
  vm.runInContext(`window.SKU_GLB=new Proxy({}, { get:(t,k)=> (k in t ? t[k] : '') }); window.SKU_IMG={}; window.MODEL_GLB={}; window.SC_HEADLESS=true;`, ctx)   // a model not in the bundle decodes to nothing
  // the catalogue picked as editor.html's first script picks it from the address (?catalogue=v3: V3's units in fresh designs)
  { const c=new URLSearchParams(opts.search || '').get('catalogue'); if(c==='v3' || c==='v2') vm.runInContext(`window.SC_CATALOGUE_PICK=${JSON.stringify(c)};`, ctx) }
  ctx.__MODEL_SIZES = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'model-sizes.json'), 'utf8')).sizes } catch (e) { return {} } })()
  // the HomeLane logo, embedded, so a quotation or drawing made here carries it wherever it goes (18 Oct 2026)
  try { ctx.HL_LOGO_URI = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(P3, 'assets', 'hl_logo.svg')).toString('base64') } catch (e) {}
  const html = fs.readFileSync(path.join(P3, 'editor.html'), 'utf8')
  const scripts = [...html.matchAll(/<script src="([^"?]+)[^"]*"><\/script>/g)].map((m) => m[1])
  const loaded = [], failed = [], skipped = []
  for (const rel of scripts) {
    if (SKIP.has(rel) || /spacecraft-claude-key/.test(rel)) { skipped.push(rel); continue }
    // the catalogue: V1's release, or the file SC_CATALOGUE_FILE names (opts.catalogue): SKU Creator V2's whole catalogue,
    // which SpaceCraft v4 for visitors designs on (PD, 15 Nov 2026; SKU Creator V2's npm run spacecraft:export)
    // Since 16 Nov 2026 V2's is the default (PD: "connect all the spacecrafts to SKU Creator V2 only"): the copy of
    // prototype-3 in use's data/v2/hl_catalogue.engine.js (V2's whole catalogue without the units only a designer adds by
    // hand), when it is there; SC_CATALOGUE=v1 keeps V1's release (a copy without data/v2, the deployed build's, has V1's)
    const v2 = process.env.SC_CATALOGUE !== 'v1' && path.join(P3, 'data/v2/hl_catalogue.engine.js')
    const alt = rel === 'data/hl_catalogue.js' && (opts.catalogue || process.env.SC_CATALOGUE_FILE || (v2 && fs.existsSync(v2) ? v2 : null))
    const file = alt && fs.existsSync(alt) ? alt : path.join(P3, rel)
    if (!fs.existsSync(file)) { if (OPTIONAL.has(rel)) { skipped.push(rel); continue } failed.push({ rel, error: 'missing' }); continue }
    try { vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: rel }); loaded.push(rel) } catch (e) { failed.push({ rel, error: String(e && e.message || e).slice(0, 220), at: String(e && e.stack || '').split('\n')[1] }) }
    // the 3D model loader: the editor measures each furniture model to size its footprint (loadSKUs parses them one by
    // one, in SKU_META order). Each parse here hands back a box of the size the catalogue states for that piece, so the
    // footprint is the catalogue's and the loading finishes, as in the browser
    if (rel === 'js/lib/GLTFLoader.js' || rel === 'js/lib/three.min.js') vm.runInContext(`THREE.GLTFLoader = function(){ this.n = 0;
      this.parse = function(buf, p, onLoad){ const META = typeof SKU_META !== 'undefined' ? SKU_META : {}, ids = Object.keys(META), id = ids[this.n++ % Math.max(1, ids.length)], m = META[id] || {}, h = m.hl || {};
        const ms = (window.__MODEL_SIZES || {})[id], ftm = 0.3048;                       // the canvas's measured footprint, else the catalogue's size
        const w = ms ? ms[0]*ftm : (h.w_mm || 450)/1000, d = ms ? ms[1]*ftm : (h.d_mm || 400)/1000, ht = ms ? ms[2]*ftm : (h.h_mm || 550)/1000, scene = new THREE.Group();
        scene.add(new THREE.Mesh(new THREE.BoxGeometry(w, ht, d), new THREE.MeshBasicMaterial())); scene.updateMatrixWorld(true); if (onLoad) onLoad({ scene }); };
      this.load = function(u, onLoad){ if (onLoad) onLoad({ scene:new THREE.Group() }); }; this.parseAsync = async function(){ return { scene:new THREE.Group() }; }; this.setDRACOLoader = function(){}; };`, ctx)
    // pictures of models need a graphics card: none here
    if (rel === 'js/editor.js') vm.runInContext(`window.renderThumb = function(){ return ''; }; window.urlToImage = async function(){ return null; };`, ctx)
  }
  /** Runs the queued timers whose delay is at most maxMs (e.g. 0: the setTimeout(…, 0) follow-ups), until none are left. */
  const flush = (maxMs = 0, rounds = 20) => { for (let i = 0; i < rounds; i++) { const due = timers.filter((t) => t.ms <= maxMs); if (!due.length) return; due.forEach((t) => { timers.splice(timers.indexOf(t), 1); try { t.fn() } catch (e) {} }) } }
  return { ctx, loaded, failed, skipped, run: (code) => vm.runInContext(code, ctx), el: getEl, flush, timers }
}

module.exports = { load, SKIP }

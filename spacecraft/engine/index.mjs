// The single design engine, for Node (AICore, v5's server, the website's scripts): the whole SpaceCraft canvas run
// headless (engine/canvas.cjs). Every call goes through the canvas's own code: a design is laid out by buildDesign,
// a saved home is opened by homes.js openHome, a quote is quoteTotals, a fit is budget_fit.js, a BOM is cutlist.js.
// Proven identical to the browser: the same 5 briefs designed on the same plan, and all 13 saved homes opened.
//
//   import { createEngine } from '.../SpaceCraft Alterego/engine/index.mjs'
//   const engine = await createEngine()                       // { plansDir, homesDir } to read other libraries
//   await engine.designFromBrief({ brief: 'mehta', plan: 'lakeside-3bhk' })   // a sample key or a brief; a template or library plan
//   await engine.open(homeRecord)                             // a SpaceCraft saved home (spacecraft-homes/*.json shape)
//   await engine.openDesign(designRecord, { brief })          // an AICore aicore.design.v1 record
//   engine.quote()  engine.units()  engine.fitBudget(₹)  engine.bom()  engine.snapshot()  engine.priceUnit({ code, w_mm, grade, finish })
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const require = createRequire(import.meta.url)
const canvas = require('./canvas.cjs')
const SCBrief = require('./brief.js')
const HERE = path.dirname(fileURLToPath(import.meta.url)), SC = path.resolve(HERE, '..')

export async function createEngine(opts = {}) {
  const records = {}
  const C = canvas.load({ search: opts.search || '?ui=classic',   // opts.search: '?ui=classic&catalogue=v3' designs on V3's units
     homesDir: opts.homesDir || path.join(SC, 'spacecraft-homes'), plansDir: opts.plansDir || path.join(SC, 'spacecraft-plans'), records, catalogue: opts.catalogue })   // opts.catalogue: another catalogue file (SKU Creator V2's)
  if (C.failed.length) throw new Error('The engine could not load: ' + C.failed.map((f) => `${f.rel}: ${f.error}`).join('; '))
  await C.run('window.SKUS_READY'); await C.run('window.HL_READY')
  const run = C.run, settle = () => C.flush(0)
  const priceUnit = run(`(function(){ const byCode = {}; Object.keys(MODULES).forEach(id => { const d = MODULES[id]; if (d.hl && d.hl.code) [d.hl.code, ...(d.hl.aliases || [])].forEach(c => { if (!byCode[c]) byCode[c] = id; }); });
    return function(u){ const id = (u.module_id && MODULES[u.module_id]) ? u.module_id : byCode[u.code]; if (!id && u.module_id && window.HL_RESOLVE) HL_RESOLVE(u.module_id);
      const def = MODULES[id || u.module_id]; if (!def) return null; const ft = mm => mm == null ? null : mm/304.8;
      const L = ft(u.w_mm) || (def.kind === 'run' ? def.lenFt : def.wFt), H = ft(u.h_mm) || def.heightFt, D = ft(u.d_mm) || def.depthFt;
      let f = u.finish || 'oak';
      if (/^ks:/.test(f) && !FINISHES[f]) {
        // a place the style names no shade for takes another's, as the canvas paints it (kitchen_styles.js shadeFor)
        const [, sid, pl] = f.split(':'), fb = { loft:'wall', tall:'base', accent:'wall' }[pl]; if (fb && FINISHES['ks:'+sid+':'+fb]) f = 'ks:'+sid+':'+fb; }
      return { module_id:def.id || id, code:(def.hl||{}).code || null, finish:f, price:unitPrice(def, L, H, D, u.grade || 'premium', u.brands || {}, f) }; }; })()`)
  // a brief: a sample key (data/personas.js), an AICore brief record (aicore.brief.v1), or a canvas customer
  // ({ name, signals, persona, brief… }), registered for the run
  const useBrief = (brief) => {
    if (!brief) return null
    if (typeof brief === 'string') return run(`CUSTOMERS[${JSON.stringify(brief)}] ? ${JSON.stringify(brief)} : null`)
    if (brief.schema === 'aicore.brief.v1') brief = customerFromBrief(brief)
    return run(`(b => { const key = '__engine_' + (b.id || b.name || 'brief').toString().toLowerCase().replace(/[^a-z0-9]+/g, '-'); CUSTOMERS[key] = Object.assign({ id:key, name:b.name || key }, JSON.parse(JSON.stringify(b))); if (!CUSTOMER_ORDER.includes(key)) CUSTOMER_ORDER.push(key); return key; })`)(brief)
  }
  const api = {
    /** Opens a SpaceCraft saved home as the canvas does (its plan, its customer and the styles their brief names, its design, its budget). */
    async open(rec, opt = {}) {
      const id = String(rec.id || 'engine-home'); records[id] = Object.assign({ summary: { name: (rec.home && rec.home.name) || id, homeName: '' } }, rec, { id })   // openHome's message reads the summary
      if (opt.brief) { const key = useBrief(opt.brief); if (key) { records[id].customerKey = key; records[id].customer = null } }
      await run(`SCHomes.openHome(${JSON.stringify(id)})`); settle()
      if (opt.budget) run(`(n => { const bi=document.getElementById('budgetInput'); if (bi) bi.value=String(Math.round(n)); })`)(opt.budget)
      return { units: run(`layer.find('.modular').length`), pieces: run(`layer.find('.sku').length`), rooms: run(`layer.find('.room').length`),
        undrawn: run(`(window.SC_UNDRAWN||{ modules:[], skus:[] }).modules.map(m=>m.t).concat((window.SC_UNDRAWN||{ skus:[] }).skus.map(s=>s.id))`) }
    },
    /** Opens an AICore design record (aicore.design.v1). opt: { brief, budget } */
    async openDesign(dr, opt = {}) { return api.open(recordFromDesign(dr), opt) },
    /**
     * A first design from a brief on a plan, laid out by the canvas's buildDesign (kitchen styles, the plan's lessons and
     * the budget fit included). brief: a sample key or a brief object; plan: a template id (data/templates.js) or a
     * library plan id, else the customer's own test plan (data/roster_ids.js). grade forces the starting grade (e.g. 'luxe').
     */
    async designFromBrief({ brief, plan, grade } = {}) {
      const key = useBrief(brief); if (!key) throw new Error(`No brief ${typeof brief === 'string' ? brief : ''}`)
      // a fresh design, not the last home opened: after a sample home, picking its customer would resume their saved design
      run(`Object.assign(SC_PROJECT, { source:'none', key:null, rosterId:null, tempId:null, libraryId:null })`)
      if (grade) run(`(k, g) => { CUSTOMERS[k].signals = Object.assign({}, CUSTOMERS[k].signals, { grade:g }); }`)(key, grade)
      // a sample customer that stands for a Homebook test home has its own plan (data/roster_ids.js): used when no plan
      // is asked for. selectCustomer lays it without waiting, so it is laid here first, and held off when another is asked for
      const own = run(`(k => { const c = CUSTOMERS[k], rid = rosterIdOf(c) || (c.roster && c.roster.id) || null; return (rid && window.ROSTER_PLANS && ROSTER_PLANS[rid]) || null; })`)(key)
      plan = plan || own
      if (plan) {
        const isTemplate = run(`(id => (typeof HOME_TEMPLATES!=='undefined' ? HOME_TEMPLATES : []).some(t => t.id === id))`)(plan)
        if (isTemplate) await run(`SCTemplates.loadPlan(${JSON.stringify(plan)}, { design:false })`)
        else await run(`PlanLib.use(${JSON.stringify(plan)})`)
        settle()
      }
      await run(`window.PlanLib && PlanLib.ready ? PlanLib.ready() : null`)                                                        // the rooms designs taught, on every plan (js/planlib.js)
      run(`((k, own) => { clearDesign(); const was = window.SC_PLAN_ID; if (own) window.SC_PLAN_ID = own; selectCustomer(k); window.SC_PLAN_ID = was; buildDesign(); })`)(key, own); settle()
      return { units: run(`layer.find('.modular').length`), pieces: run(`layer.find('.sku').length`), rooms: run(`layer.find('.room').length`), plan: run(`(window.SC_PLAN||{}).id || null`), brief: key }
    },
    quote() { return run('quoteTotals()') },
    units() { return run(`layer.find('.modular').map((g, i) => ({ seq:g.getAttr('seq') != null ? g.getAttr('seq') : i+1, module_id:g.getAttr('modType'), grade:g.getAttr('grade'), finish:g.getAttr('finish'), wft:g.getAttr('wft'), x:g.x()/FT, y:g.y()/FT, room:(roomOf(g) ? roomOf(g).getAttr('roomLabel') : null), price:g.getAttr('price') }))`) },
    /** One unit's list price, as the canvas prices it: by its SKU (module id or code), size in mm, grade and finish. */
    priceUnit(u) { return priceUnit(u) },
    /** The budget fit (js/budget_fit.js) on what is open: { target, before, after, met, steps } */
    fitBudget(target, what = 'The design') { const r = run(`(t, w) => SCBudgetFit.fit({ target:t, what:w })`)(target, what); settle(); return r },
    /** The BOM and cut plan (js/cutlist.js, js/cutopt.js) of what is open. */
    bom() { return run('(s => SCBom.compute(s))')(api.snapshot()) },
    /** What is open, as a SpaceCraft home record (js/homes.js snapshot). */
    snapshot() { return run('SCHomes.snapshot()') },
    /** Runs the canvas's timers to the end (the design check's first fixes, the refit after them), as each design call does. */
    settle() { settle() },
    catalogue() { return run('({ release:HL_CATALOGUE.release, policy:window.HL_POLICY })') },
    run,
  }
  return api
}

/** An AICore brief record (aicore.brief.v1) as the canvas's customer: the shared converter (engine/brief.js). */
export const customerFromBrief = (b) => SCBrief.fromRecord(b)
/** The canvas's customer as an AICore brief record (aicore.brief.v1). */
export const briefFromCustomer = (c, opt) => SCBrief.toRecord(c, opt)

/** An AICore design record (mm, centre positions) as a SpaceCraft home record (feet), so the canvas can open it. */
export function recordFromDesign(dr) {
  const ft = (mm) => (mm == null ? null : Number(mm) / 304.8)
  // each room of the design's plan with its own decor (two rooms can share a label); a record without room decor takes it by label
  const decor = Object.fromEntries((dr.rooms || []).map((r) => [r.label, r]))
  const rooms = ((dr.plan && dr.plan.rooms) || []).map((r) => { const d = r.services !== undefined ? r : decor[r.label] || {}
    return { rid: r.rid || undefined, label: r.label, rtype: r.rtype, role: r.role || null, group: r.group || null, x: ft(r.x_mm), y: ft(r.y_mm), w: ft(r.w_mm), h: ft(r.h_mm), services: d.services || null, accent: d.accent || null, hlPaint: d.hl_paint || null, glassPanel: d.glass_panel || undefined, ceilingSku: d.ceiling_sku || undefined } })
  const openings = ((dr.plan && dr.plan.openings) || []).map((o) => Object.assign({ room: o.room_idx, side: o.side, off: ft(o.offset_mm), w: ft(o.width_mm), type: o.type, sill: ft(o.sill_mm), head: ft(o.head_mm), dh: ft(o.dh_mm) }, o.flags || {}))
  const modules = [], skus = []
  for (const room of dr.rooms || []) {
    for (const u of room.units || []) modules.push({ seq: u.seq, uid: u.uid || undefined, t: u.module_id, x: ft(u.x_mm), y: ft(u.y_mm), rot: u.rot_deg || 0, wft: ft(u.w_mm), dft: ft(u.d_mm), hft: ft(u.h_mm),
      finish: (u.finish && u.finish.key) || 'oak', grade: u.grade || 'premium', brands: {}, made: u.made_to_measure || null,
      mount: u.mount_mm != null ? ft(u.mount_mm) : undefined, internals: u.internals || undefined })   // a curtain's own height, a wardrobe's internals
    for (const p of room.pieces || []) skus.push({ id: p.item_id, x: ft(p.x_mm), y: ft(p.y_mm), rot: p.rot_deg || 0, accepted: !!p.accepted, prop: !!p.is_prop })
  }
  modules.sort((a, b) => (a.seq || 0) - (b.seq || 0)); modules.forEach((m) => delete m.seq)
  return { v: 1, id: String(dr.id || 'design').replace(/[^a-z0-9-]+/gi, '-').toLowerCase().slice(0, 100), plan: { status: 'final', rooms, openings }, catalogue: dr.release_no != null ? { release: dr.release_no } : null,
    design: { modules, skus, rugs: [] }, params: dr.levers ? { finish: dr.levers.finish, startGrade: dr.levers.grade, kitchenStyle: dr.levers.kitchen_style, styles: dr.levers.styles, ...(dr.levers.budget_strictness != null ? { budgetStrictness: dr.levers.budget_strictness } : {}), ...(dr.levers.brief_styles != null ? { briefStyles: dr.levers.brief_styles } : {}) } : null,
    quote: dr.levers && dr.levers.budget_inr ? { budget: dr.levers.budget_inr } : null, project: { source: 'library' }, home: { id: dr.id, name: (dr.home && dr.home.code) || 'Design' },
    // a design a locked quotation holds opens as the locked home does: nothing re-laid on it (js/homes.js)
    locks: dr.held ? [{ version: dr.held.version, at: dr.held.at, quote: dr.held.budget ? { budget: dr.held.budget } : undefined, unlockedAt: null }] : undefined }
}

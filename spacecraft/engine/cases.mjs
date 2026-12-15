// SpaceCraft's design cases (PD, 26 Oct 2026: "We'll have to build cases around figuring out where we place and manage
// things"): each case in design-cases.json is something PD saw on a design (prototype-3/docs/22_design_cases.md) and what
// must hold so it cannot come back. Each case's plan is designed for each customer it names, as a fresh home lays it (the
// same steps as engine/ahead.mjs), its steps done (a false ceiling put on a part), and every expectation checked.
//   node "SpaceCraft Alterego/engine/cases.mjs"     exits 0 when every expectation holds, 1 when one does not
// Read-only: nothing is saved to a home, a plan or a ledger. The release gate runs it (tools/release/checks.mjs cases).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createEngine } from './index.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url)), J = JSON.stringify
const { cases } = JSON.parse(fs.readFileSync(path.join(HERE, 'design-cases.json'), 'utf8'))
// HomeLane's design quality checks (the DQC sheet) SpaceCraft holds, each by its number, in the canvas's context (case 10)
const DQC = fs.readFileSync(path.join(HERE, 'dqc.js'), 'utf8')
// the plan library as it is here, with a case's own plans over it (case-plans/: a plan as the live library has it)
const LIB = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-cases-')), PLANS = path.join(LIB, 'plans'), HOMES = path.join(LIB, 'homes')
fs.mkdirSync(PLANS); fs.mkdirSync(HOMES)
for (const dir of [path.join(HERE, '..', 'spacecraft-plans'), path.join(HERE, 'case-plans')])
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')) : []) fs.copyFileSync(path.join(dir, f), path.join(PLANS, f))
process.on('exit', () => { try { fs.rmSync(LIB, { recursive: true, force: true }) } catch {} })
const E1 = await createEngine({ plansDir: PLANS, homesDir: HOMES })
let E = E1, run = E.run, E3 = null
// a case on V3's units ("catalogue": "v3"): the canvas as a designer has it on this Mac, V3 with V2's whole catalogue (the
// units only a designer adds too, the cylinder units among them), in an engine of its own made the first time one asks
const V2_FULL = path.join(HERE, '..', 'prototype-3', 'data', 'v2', 'hl_catalogue.js')
async function engineFor(c) {
  if (c.catalogue !== 'v3') { E = E1; run = E.run; return }
  if (!fs.existsSync(V2_FULL)) throw new Error('V2\'s whole catalogue (prototype-3/data/v2/hl_catalogue.js) is not here')
  E3 = E3 || await createEngine({ plansDir: PLANS, homesDir: HOMES, search: '?ui=classic&catalogue=v3', catalogue: V2_FULL })
  E = E3; run = E.run
}

// a fresh home's first design on the plan, for a temporary home (temp:<id>), no brief (baseline) or a sample brief
async function design(plan, who) {
  run(`Object.assign(SC_PROJECT, { source:${J(/^temp:/.test(who) ? 'temp' : 'none')}, key:null, rosterId:null, tempId:null, libraryId:null, first:null })`)
  if (run(`(id => (typeof HOME_TEMPLATES!=='undefined' ? HOME_TEMPLATES : []).some(t => t.id === id))`)(plan)) await run(`SCTemplates.loadPlan(${J(plan)}, { design:false })`)
  else await run(`PlanLib.use(${J(plan)})`)
  E.settle()
  await run(`window.PlanLib && PlanLib.ready ? PlanLib.ready() : null`)
  let key = who
  if (/^temp:/.test(who)) {
    const t = run(`(id => JSON.parse(JSON.stringify((window.TEMP_HOMES||[]).find(t => t.id === id) || null)))`)(who.slice(5))
    if (!t) throw new Error(`no temporary home ${who.slice(5)}`)
    key = run(`(c => { CUSTOMERS[c.__key] = c; if (!CUSTOMER_ORDER.includes(c.__key)) CUSTOMER_ORDER.unshift(c.__key); return c.__key; })`)(Object.assign(run(`(t => SCHomes.tempCustomer(t))`)(t), { __key: t.id.toLowerCase(), __made: true }))
  } else if (who === 'baseline') {
    key = run(`(c => { CUSTOMERS[c.__key] = c; if (!CUSTOMER_ORDER.includes(c.__key)) CUSTOMER_ORDER.unshift(c.__key); return c.__key; })`)({ id: 'case-baseline', __key: 'case-baseline', __made: true, name: 'A home with no brief yet', salesforce: { config: '', intent: '' } })
  } else if (who && typeof who === 'object') {
    // a brief of the case's own ({ id, name, signals }): what a visitor's answers come to (case 19: a dining set they said yes
    // to, a budget the kitchen's tall units go to)
    key = run(`(c => { CUSTOMERS[c.__key] = c; if (!CUSTOMER_ORDER.includes(c.__key)) CUSTOMER_ORDER.unshift(c.__key); return c.__key; })`)({ ...who, __key: `case-${who.id}`, __made: true, salesforce: { config: '', intent: '' } })
  } else if (!run(`(k => !!CUSTOMERS[k])`)(who)) throw new Error(`no sample brief ${who}`)
  run(`(k => { clearDesign(); selectCustomer(k); buildDesign(); })`)(key); E.settle()
}

// what each step and expectation does on the canvas: { ok, found } in plain words
// a wardrobe run's open ends on the canvas (not at a wall, no unit beside them), as js/rules_complete.js HL_LOFT_ALIGN finds
// them: [{ room, side, end, at, unit:{ g, e } }], px along the wall
const OPEN_ENDS = `(of => {
  const F=FT, MM=F/304.8, tol=30*MM, wh=(typeof WALL_HALF!=='undefined' ? WALL_HALF : 3), SIDE={0:'T',180:'B',270:'L',90:'R'}, sideOf=g=>SIDE[((Math.round(g.rotation())%360)+360)%360];
  const defOf=g=>MODULES[g.getAttr('modType')]||{}, all=layer.find('.modular'), out=[];
  const ext=(g, r, s)=>{ const c=(s==='T'||s==='B') ? g.x()-r.x() : g.y()-r.y(), w=(g.getAttr('wft')||defOf(g).wFt||0)*F; return [c-w/2, c+w/2]; };
  const unit=g=>{ const d=defOf(g), h=d.hl||{}; return h.group==='Wardrobe' && !/Loft$|^wardrobeLoft|^loft|Panel$/.test(h.role||'') && (d.mountFt||0)<1; };
  layer.find('.room').filter(r=>!of || r.getAttr('roomLabel')===of).forEach(r=>['T','B','L','R'].forEach(s=>{
    const L=(s==='T'||s==='B') ? r.width() : r.height(), runs=[];
    all.filter(g=>roomOf(g)===r && sideOf(g)===s && unit(g)).map(g=>({ g, e:ext(g, r, s) })).sort((p,q)=>p.e[0]-q.e[0])
      .forEach(u=>{ const q=runs[runs.length-1]; if(q && u.e[0]-q.b<=tol){ q.items.push(u); q.b=Math.max(q.b, u.e[1]); } else runs.push({ a:u.e[0], b:u.e[1], items:[u] }); });
    const others=all.filter(g=>roomOf(g)===r && sideOf(g)===s && !unit(g) && (defOf(g).mountFt||0)<1).map(g=>ext(g, r, s));
    runs.forEach(q=>[['a', q.items[0]], ['b', q.items[q.items.length-1]]].forEach(([end, u])=>{
      const at=end==='a' ? q.a : q.b; if(end==='a' ? at<=wh+tol : at>=L-wh-tol) return;
      if(others.some(o=>end==='a' ? Math.abs(o[1]-at)<=tol : Math.abs(o[0]-at)<=tol)) return;
      out.push({ room:r, side:s, end, at, unit:u, ext:g=>ext(g, r, s), on:g=>roomOf(g)===r && sideOf(g)===s }); })); }));
  return out; })`
const STEPS = {
  // a wardrobe run's open end as the loft rule left it from 22 Oct to 4 Nov 2026 (case 8): the end wardrobe 150 mm narrower
  // and a wardrobe filler laid in its place, the lofts laid again over them (the side panel over the filler)
  openEndFiller: (s) => run(`(s => { const e=(${OPEN_ENDS})(s.of)[0]; if(!e) return 'no wardrobe run with an open end';
    const F=FT, MM=F/304.8, g=e.unit.g, [a,b]=e.unit.e, w=150*MM, H=e.side==='T'||e.side==='B', fid=((window.HL_ROLE||{}).wardrobeFiller||[]).find(x=>MODULES[x]);
    if(!fid) return 'no wardrobe filler in the catalogue'; if(/Filler$/.test(((MODULES[g.getAttr('modType')]||{}).hl||{}).role||'')) return 'a filler there already';
    window.__case8={ uid:g.getAttr('uid'), mm:Math.round((b-a)/MM), room:e.room.getAttr('roomLabel') };
    const n=b-a-w, c=e.end==='b' ? a+n/2 : b-n/2; g.setAttr('wft', n/F); g.offsetX(n/2); if(H) g.x(e.room.x()+c); else g.y(e.room.y()+c); redrawModule(g); repriceModule(g);
    const f=placeModAt(fid, e.room, e.side, e.end==='b' ? b-w/2 : a+w/2, w/F); if(!f) return 'the filler could not be laid';
    f.setAttr('wft', w/F); f.offsetX(w/2); if(H) f.x(e.room.x()+(e.end==='b' ? b-w/2 : a+w/2)); else f.y(e.room.y()+(e.end==='b' ? b-w/2 : a+w/2));
    f.setAttrs({ finish:g.getAttr('finish'), grade:g.getAttr('grade') }); redrawModule(f); repriceModule(f);
    HL_LOFTS_OVER(e.room); HL_LOFT_CLOSURES(e.room); return null; })`)(s),
  // a wardrobe run's open end as a home saved from 4 to 7 Nov 2026 has it (case 8): no filler there, the loft's side panel
  // inside the end loft over the end wardrobe
  openEndBare: (s) => run(`(s => { const e=(${OPEN_ENDS})(s.of).find(x=>/Filler$/.test(((MODULES[x.unit.g.getAttr('modType')]||{}).hl||{}).role||'')); if(!e) return 'no wardrobe run ending in a filler';
    const f=e.unit.g, MM=FT/304.8, ws=(${OPEN_ENDS})(s.of); f.destroy();
    const g=layer.find('.modular').filter(x=>e.on(x) && ((MODULES[x.getAttr('modType')]||{}).hl||{}).group==='Wardrobe' && !/Filler$|Loft$|^wardrobeLoft|^loft|Panel$/.test((((MODULES[x.getAttr('modType')]||{}).hl)||{}).role||'')).sort((p,q)=>e.end==='b' ? e.ext(q)[1]-e.ext(p)[1] : e.ext(p)[0]-e.ext(q)[0])[0];
    if(!g) return 'no wardrobe beside the filler';
    window.__case8={ uid:g.getAttr('uid'), mm:Math.round(g.getAttr('wft')*304.8), room:e.room.getAttr('roomLabel'), side:e.side, end:e.end, at:Math.round(e.ext(g)[e.end==='b' ? 1 : 0]/MM) };
    HL_LOFTS_OVER(e.room); HL_LOFT_CLOSURES(e.room); return null; })`)(s),
  // one wardrobe in a room made s.mm lower, as SKU Creator V2 sends a one-door wardrobe at 1800 beside two-door ones at
  // 1825 (case 15), and the room's wardrobes and lofts laid again by the rules (js/rules_complete.js HL_LOFT_ALIGN)
  wardrobeOff: (s) => run(`(s => { const r=layer.find('.room').find(x=>x.getAttr('roomLabel')===s.of); if(!r) return 'no room named '+s.of;
    const g=layer.find('.modular').find(x=>roomOf(x)===r && ((MODULES[x.getAttr('modType')]||{}).hl||{}).group==='Wardrobe' && /^wardrobe\\d|^wardrobe\\dLow/.test(((MODULES[x.getAttr('modType')]||{}).hl||{}).role||''));
    if(!g) return 'no wardrobe in '+s.of; const d=MODULES[g.getAttr('modType')], h=(g.getAttr('hft')||d.heightFt)-s.mm/304.8, sh=((d.sizes||{}).h)||null;
    if(!sh || h*304.8<sh.min-0.5) return 'its wardrobe is not made that low'; g.setAttr('hft', h); if(window.HL_MARK) HL_MARK(g); redrawModule(g); repriceModule(g);
    HL_LOFTS_OVER(r); HL_LOFT_ALIGN(r); return null; })`)(s),
  ceiling: (s) => run(`(s => { const r=layer.find('.room').find(x=>x.getAttr('roomLabel')===s.on); if(!r) return 'no room named '+s.on;
    if(s.on) setRoomService('falseCeiling', 'quote', r); return null; })`)(s),
  // a catalogue wall paint put on a room as the room panel puts it (js/hl_reveal.js hlSetPaint): its shade, else Sand Beige
  paint: (s) => run(`(s => { const r=layer.find('.room').find(x=>x.getAttr('roomLabel')===s.on); if(!r) return 'no room named '+s.on;
    selectNode(r); hlSetPaint(s.shade || 'paint-sand-beige'); return r.getAttr('hlPaint') ? null : 'no paint '+(s.shade || 'paint-sand-beige')+' in the catalogue'; })`)(s),
  // the room panel's Paint the same: the room's paint on the passages and foyers open to it (js/hl_reveal.js hlPaintAlongside)
  alongside: (s) => run(`(s => { const r=layer.find('.room').find(x=>x.getAttr('roomLabel')===s.of); if(!r) return 'no room named '+s.of;
    selectNode(r); hlPaintAlongside(); return null; })`)(s),
  // the design saved and opened again, as a home is (js/homes.js snapshot and rebuildDesign); closuresAsBefore: its loft
  // closures first put as a design saved before 28 Oct 2026 has them (side panels and bases in the home's plain finish,
  // top fillers in their SKU's own look)
  reopen: (s) => run(`(s => { if(s.closuresAsBefore) layer.find('.modular').forEach(g=>{ const d=MODULES[g.getAttr('modType')]; if(!d || !d.closureOf) return;
      g.setAttr('finish', d.d2==='hl' ? ((typeof currentParams!=='undefined' && currentParams && currentParams.finish) || 'oak') : 'asis'); redrawModule(g); });
    const rec=SCHomes.snapshot(); clearDesign(); SCHomes.rebuildDesign(rec); return null; })`)(s),
}
const CHECKS = {
  // one of HomeLane's design quality checks (engine/dqc.js): the design as laid, its BOM and cut list, and the 3D's rules
  dqc: (x) => run(DQC)(x.rule),
  dining: (x) => run(`(x => {
    const F=FT, box=g=>{ const b=g.getClientRect({ relativeTo:layer }); return { x:b.x/F, y:b.y/F, w:b.width/F, h:b.height/F, cx:(b.x+b.width/2)/F, cy:(b.y+b.height/2)/F }; };
    const d=layer.find('.sku').find(g=>!g.getAttr('prop') && /dining/.test((g.getAttr('skuId')||'')+' '+((((typeof SKU_META!=='undefined' && SKU_META[g.getAttr('skuId')])||{}).hl||{}).category||''))); if(!d) return { ok:false, found:'no dining set' };
    const D=box(d), room=roomOf(d), where=room ? room.getAttr('roomLabel') : 'no room';
    if(x.in) return { ok:String(where).toLowerCase()===x.in.toLowerCase(), found:'in '+where };
    if(x.behind){ const s=layer.find('.sku').find(g=>!g.getAttr('prop') && /sofa|sectional/i.test((g.getAttr('skuId')||'')+' '+((SKUS[g.getAttr('skuId')]||{}).name||'')) && !/bed/i.test(g.getAttr('skuId')||'')); if(!s) return { ok:false, found:'no sofa' };
      const S=box(s), r=((Math.round(s.rotation())%360)+360)%360, back={ 0:[0,-1], 90:[1,0], 180:[0,1], 270:[-1,0] }[r];
      if(!back) return { ok:false, found:'a sofa at '+r+' degrees' };
      const vx=D.cx-S.cx, vy=D.cy-S.cy, along=vx*back[0]+vy*back[1], side=Math.abs(vx*back[1]-vy*back[0]), depth=Math.min(S.w, S.h)/2, half=Math.max(S.w, S.h)/2;
      const ok=along>depth && side<half+4;
      return { ok, found:ok ? 'behind it, '+along.toFixed(1)+' ft back' : along<=depth ? 'beside or in front of it ('+along.toFixed(1)+' ft back, '+side.toFixed(1)+' ft aside)' : 'behind it but '+side.toFixed(1)+' ft aside' }; }
    return { ok:false, found:'nothing to check' }; })`)(x),
  // the TV of a living space: on its longest wall with no door, window or opening (js/space_rules.js SCSpace.tvWalls)
  tv: (x) => run(`(x => {
    const F=FT, r=layer.find('.room').find(q=>q.getAttr('roomLabel')===x.of); if(!r) return { ok:false, found:'no room named '+x.of };
    const parts=SCSpace.of(r), tv=layer.find('.sku').find(g=>/^(tv|hlf_tv)/.test(g.getAttr('skuId')||'') && parts.includes(roomOf(g)));
    if(!tv) return { ok:false, found:'no TV' };
    const b=tv.getClientRect({ relativeTo:layer }), cx=b.x+b.width/2, cy=b.y+b.height/2, W=SCSpace.tvWalls(parts), w=W[0];
    if(!w) return { ok:false, found:'no wall without a door, window or opening' };
    const H=w.side==='T' || w.side==='B', on=Math.abs((H ? cy : cx)-w.line)<1.5*F && (H ? cx : cy)>=w.a && (H ? cx : cy)<=w.b;
    const where=W.find(v=>{ const h=v.side==='T' || v.side==='B'; return Math.abs((h ? cy : cx)-v.line)<1.5*F && (h ? cx : cy)>=v.a && (h ? cx : cy)<=v.b; });
    return { ok:on, found:on ? 'on its '+((w.b-w.a)/F).toFixed(1)+' ft wall' : 'on '+(where ? 'a '+((where.b-where.a)/F).toFixed(1)+' ft wall' : 'no clear wall')+', the longest being '+((w.b-w.a)/F).toFixed(1)+' ft' }; })`)(x),
  // the sofa faces the TV: the TV in front of it, near its middle
  sofa: (x) => run(`(x => {
    const F=FT, s=layer.find('.sku').find(g=>!g.getAttr('prop') && /sofa|sectional/i.test((g.getAttr('skuId')||'')+' '+((SKUS[g.getAttr('skuId')]||{}).name||'')) && !/bed/i.test(g.getAttr('skuId')||'')), tv=layer.find('.sku').find(g=>/^(tv|hlf_tv)/.test(g.getAttr('skuId')||''));
    if(!s || !tv) return { ok:false, found:!s ? 'no sofa' : 'no TV' };
    const c=g=>{ const b=g.getClientRect({ relativeTo:layer }); return { x:b.x+b.width/2, y:b.y+b.height/2, w:b.width, h:b.height }; }, S=c(s), T=c(tv);
    const face={ 0:[0,1], 90:[-1,0], 180:[0,-1], 270:[1,0] }[((Math.round(s.rotation())%360)+360)%360]; if(!face) return { ok:false, found:'a turned sofa' };
    const ahead=(T.x-S.x)*face[0]+(T.y-S.y)*face[1], aside=Math.abs((T.x-S.x)*face[1]-(T.y-S.y)*face[0]), half=Math.max(S.w, S.h)/2;
    const ok=ahead>0 && aside<=half; return { ok, found:ok ? 'facing it, '+(ahead/F).toFixed(1)+' ft away' : (ahead<=0 ? 'turned away from it' : (aside/F).toFixed(1)+' ft to one side of it') }; })`)(x),
  // the floor in front of each door of a room's space kept clear: a sliding door's 2.5 ft, a swing door's sweep
  doors: (x) => run(`(x => {
    const F=FT, r=layer.find('.room').find(q=>q.getAttr('roomLabel')===x.of); if(!r) return { ok:false, found:'no room named '+x.of };
    const parts=SCSpace.of(r), fronts=[];
    parts.forEach(P=>(P.openings||[]).forEach(o=>{ if(o.getAttr('openType')!=='door' || o.getAttr('open')) return;
      const sd=o.getAttr('side'), c=o.getAttr('off'), w=o.getAttr('wpx')||0, d=o.getAttr('slide') ? 2.5*F : w, h=sd==='T' || sd==='B';
      fronts.push(h ? { x:P.x()+c-w/2, y:sd==='T' ? P.y() : P.y()+P.height()-d, w, h:d } : { x:sd==='L' ? P.x() : P.x()+P.width()-d, y:P.y()+c-w/2, w:d, h:w }); }));
    const floor=g=>{ const f=window.HL_FIXTURE && HL_FIXTURE(g.getAttr('skuId')); return !(f && /ceiling|wall/.test(f.mount||'')) && !(g.getAttr('mountFt')>0); };
    const hit=layer.find('.sku').filter(g=>parts.includes(roomOf(g)) && floor(g)).concat(layer.find('.modular').filter(g=>parts.includes(roomOf(g)))).filter(g=>{ const b=g.getClientRect({ relativeTo:layer });
      return fronts.some(z=>b.x<z.x+z.w-1 && b.x+b.width>z.x+1 && b.y<z.y+z.h-1 && b.y+b.height>z.y+1); }).map(g=>g.getAttr('skuId') || g.getAttr('modType'));
    return { ok:!hit.length, found:hit.length ? 'in front of a door: '+hit.join(', ') : 'clear in front of '+fronts.length+' doors' }; })`)(x),
  ceiling: (x) => run(`(x => {
    const r=layer.find('.room').find(q=>q.getAttr('roomLabel')===x.of); if(!r) return { ok:false, found:'no room named '+x.of };
    const parts=HL_FC_PARTS(r), on=p=>!!(p.getAttr('services')||{}).falseCeiling, F=FT;
    if(x.covers) { const off=parts.filter(p=>!on(p)).map(p=>p.getAttr('roomLabel')); return { ok:parts.length>1 && !off.length, found:parts.length<2 ? 'a room in one part' : off.length ? 'not on in '+off.join(', ') : 'on in all '+parts.length+' parts' }; }
    if(x.openAtLine) { const P=HL_CEILINGS.find(c=>c.layout==='peripheral'); parts.forEach(p=>p.setAttr('ceilingSku', P ? P.id : null));
      const rs=parts.map(p=>({ x:p.x()/F, y:p.y()/F, w:p.width()/F, h:p.height()/F })), ov=(a0,a1,b0,b1)=>[Math.max(a0,b0), Math.min(a1,b1)]; let best=null;
      rs.forEach((a,i)=>rs.slice(i+1).forEach(b=>{ const e=0.05;
        [[a.x+a.w, b.x], [b.x+b.w, a.x]].forEach(([u,v])=>{ if(Math.abs(u-v)<e){ const [s0,s1]=ov(a.y, a.y+a.h, b.y, b.y+b.h); if(s1-s0>0 && (!best || s1-s0>best.len)) best={ len:s1-s0, x:u, y:(s0+s1)/2 }; } });
        [[a.y+a.h, b.y], [b.y+b.h, a.y]].forEach(([u,v])=>{ if(Math.abs(u-v)<e){ const [s0,s1]=ov(a.x, a.x+a.w, b.x, b.x+b.w); if(s1-s0>0 && (!best || s1-s0>best.len)) best={ len:s1-s0, x:(s0+s1)/2, y:u }; } }); }));
      if(!best) return { ok:false, found:'no line between two parts' };
      const h=HL_CEILING_AT(best.x, best.y, 9); return { ok:h>=9-1e-6, found:(h>=9-1e-6 ? 'open to the slab' : 'the band, '+h.toFixed(2)+' ft high')+' at the middle of the line at '+best.x.toFixed(1)+', '+best.y.toFixed(1) }; }
    if(x.pricedAsOne) { const labels=new Set(parts.map(p=>p.getAttr('roomLabel'))), lines=computeServices().items.filter(i=>i.cat==='falseCeiling' && labels.has(i.lbl));
      const sum=lines.reduce((s,i)=>s+i.v, 0), one=HL_FC_PRICE_OF(r, r.getAttr('ceilingSku')); return { ok:Math.abs(sum-one)<=parts.length, found:'lines add to '+sum+', one ceiling '+one }; }
    return { ok:false, found:'nothing to check' }; })`)(x),
  // a room's wall paint: on every room named in on (with the room's own parts of its name), painted there (in the quote or
  // shown as a suggestion: paint shown, not quoted, PD 12 Nov 2026); on none in not
  paint: (x) => run(`(x => { const r=layer.find('.room').find(q=>q.getAttr('roomLabel')===x.of); if(!r) return { ok:false, found:'no room named '+x.of };
    const code=r.getAttr('hlPaint'), by=l=>layer.find('.room').filter(q=>q.getAttr('roomLabel')===l); if(!code) return { ok:false, found:x.of+' has no paint' };
    if(x.on){ const off=[x.of].concat(x.on).filter(l=>{ const rs=by(l); return !rs.length || rs.some(q=>q.getAttr('hlPaint')!==code || !((q.getAttr('services')||{}).painting || (q.getAttr('optServices')||{}).painting)); });
      return { ok:!off.length, found:off.length ? 'not on '+off.join(', ') : 'on all' }; }
    if(x.not){ const on=x.not.filter(l=>by(l).some(q=>q.getAttr('hlPaint')===code)); return { ok:!on.length, found:on.length ? 'also on '+on.join(', ') : 'on none of them' }; }
    return { ok:false, found:'nothing to check' }; })`)(x),
  // a wardrobe run's open ends (case 8): no filler there, and the loft's side panel over the end wardrobe, not past it;
  // restored: the wardrobe the step made narrower is its width again
  // a wardrobe run's open end under lofts (case 8, PD 7 Nov 2026): it ends in a filler as wide as the loft's side panel,
  // the panel exactly over it, the filler's side closed (its cut list's side panel) and priced on it (js/hl_complete.js
  // HL_SIDE_PANELS, PD 7 Nov 2026: "price the filler side panel"); kept: a home saved without one (from 4
  // to 7 Nov) opens as it was saved
  wardrobes: (x) => run(`(x => { const MM=FT/304.8, tol=30*MM, ends=(${OPEN_ENDS})(x.of), bad=[], say=[], role=g=>(((MODULES[g.getAttr('modType')]||{}).hl||{}).role||'');
    if(x.kept){ const c=window.__case8; if(!c) return { ok:false, found:'the step took no filler out' };
      const g=layer.find('.modular').find(n=>n.getAttr('uid')===c.uid); if(!g) return { ok:false, found:'the wardrobe is gone' };
      const mm=Math.round(g.getAttr('wft')*304.8), e=ends.find(q=>q.room.getAttr('roomLabel')===c.room && q.side===c.side && q.end===c.end), f=e && /Filler$/.test(role(e.unit.g));
      return { ok:Math.abs(mm-c.mm)<=5 && !f, found:'the end wardrobe in '+c.room+' at '+mm+' mm ('+c.mm+' as saved), '+(f ? 'a filler laid at its end' : 'no filler laid') }; }
    const B=SCBom.compute(SCHomes.snapshot()), sideOf=uid=>{ const u=B.units.find(v=>v.uid===uid); return !!(u && B.panels.some(p=>p.unit===u.id && /side panel/i.test(p.part))); };
    ends.forEach(e=>{ const where=e.room.getAttr('roomLabel')+' wall '+e.side+' at '+Math.round(e.at/MM)+' mm';
      const lsp=layer.find('.modular').filter(g=>e.on(g) && /^loftSide/.test(role(g)));
      if(!layer.find('.modular').some(g=>e.on(g) && /^loft|Loft$/.test(role(g)) && !/^loft(Side|Base|Top)/.test(role(g)))) return;   // no loft over this run
      const g=e.unit.g, [a,b]=e.ext(g);
      if(!/Filler$/.test(role(g))) return bad.push('no filler at the open end, '+where);
      const P=lsp.length ? Math.round(MODULES[lsp[0].getAttr('modType')].wFt*304.8) : 118, fw=Math.round((b-a)/MM);
      if(Math.abs(fw-P)>2 && !lsp.some(q=>{ const [p,r]=e.ext(q); return Math.abs(p-a)<=3*MM && Math.abs(r-b)<=3*MM; })) return bad.push('a '+fw+' mm filler under a '+P+' mm side panel, '+where);
      if(!lsp.some(q=>{ const [p,r]=e.ext(q); return Math.abs(p-a)<=3*MM && Math.abs(r-b)<=3*MM; })) return bad.push('the loft side panel not over the filler, '+where);
      if(!sideOf(g.getAttr('uid'))) return bad.push('the filler with no side panel, '+where);
      const d=MODULES[g.getAttr('modType')], s=window.HL_SIDE_PANELS && HL_SIDE_PANELS(g), base=unitPrice(d, g.getAttr('wft'), g.getAttr('hft'), g.getAttr('dft'), g.getAttr('grade'), g.getAttr('brands')||{}, g.getAttr('finish'));
      if(!s || !s.price) return bad.push('the side panel not priced, '+where);
      if(s.n!==HL_SIDE_ENDS(g)) return bad.push('the filler priced with '+s.n+' side panel(s) and '+HL_SIDE_ENDS(g)+' open end(s), '+where);
      if(Math.abs((g.getAttr('price')||0)-base-s.price)>1) return bad.push('the filler at ₹'+g.getAttr('price')+', not ₹'+base+' with its side panel at ₹'+s.price+', '+where);
      say.push(where+' '+fw+' mm, its side panel ₹'+s.price); });
    return { ok:say.length>0 && !bad.length, found:bad.length ? bad.join('; ') : say.length ? 'open ends closed by a filler under the panel: '+say.join(', ') : 'no wardrobe run under lofts with an open end' }; })`)(x),
  // the lofts over a wardrobe run on the wardrobes' joints (case 8, PD 7 Nov 2026: "it's off basically where the door and the
  // handle are for the loft and where the door handle is for the wardrobe shutter"): each wardrobe's two edges with a loft's
  // or a loft side panel's edge over them, within 3 mm
  loftJoints: (x) => run(`(x => { const MM=FT/304.8, SIDE={0:'T',180:'B',270:'L',90:'R'}, sideOf=g=>SIDE[((Math.round(g.rotation())%360)+360)%360];
    const defOf=g=>MODULES[g.getAttr('modType')]||{}, role=g=>((defOf(g).hl)||{}).role||'', all=layer.find('.modular'), bad=[], ok=[];
    const ext=g=>{ const r=roomOf(g), s=sideOf(g), c=(s==='T'||s==='B') ? g.x()-r.x() : g.y()-r.y(), w=(g.getAttr('wft')||defOf(g).wFt||0)*FT; return [c-w/2, c+w/2]; };
    const ward=g=>(defOf(g).hl||{}).group==='Wardrobe' && !/Filler$|Loft$|^wardrobeLoft|^loft|Panel$/.test(role(g)) && (defOf(g).mountFt||0)<1;
    const loftish=g=>/^loft|Loft$|^wardrobeLoft/.test(role(g)) && !/^loft(Base|Top)/.test(role(g));
    all.filter(g=>ward(g) && roomOf(g) && (!x.of || roomOf(g).getAttr('roomLabel')===x.of)).forEach(w=>{ const r=roomOf(w), s=sideOf(w), [a,b]=ext(w);
      const L=all.filter(g=>roomOf(g)===r && sideOf(g)===s && loftish(g)).map(ext).filter(([p,q])=>Math.min(q,b)-Math.max(p,a)>0 || Math.abs(p-b)<3*MM || Math.abs(q-a)<3*MM); if(!L.length) return;
      const edges=L.flat(), where=r.getAttr('roomLabel')+' wall '+s+' '+Math.round(a/MM)+'-'+Math.round(b/MM);
      const miss=[a,b].filter(v=>!edges.some(e=>Math.abs(e-v)<=3*MM)); if(miss.length) bad.push(where+': no loft edge over '+miss.map(v=>Math.round(v/MM)).join(', ')); else ok.push(where); });
    return { ok:!bad.length && ok.length>0, found:bad.length ? bad.join('; ') : ok.length ? ok.length+' wardrobes, each under a loft edge both sides' : 'no wardrobe under a loft' }; })`)(x),
  // a kitchen's lofts as a wardrobe run's (case 13, PD 7 Nov 2026: "yes to the kitchen"): each wall unit under lofts with
  // a loft's or a loft side panel's edge over both its edges, within 3 mm (no panel inside a loft over a door), and every
  // loft in the kitchen at one top, one shutter line
  kitchenLofts: (x) => run(`(x => { const MM=FT/304.8, SIDE={0:'T',180:'B',270:'L',90:'R'}, sideOf=g=>SIDE[((Math.round(g.rotation())%360)+360)%360];
    const defOf=g=>MODULES[g.getAttr('modType')]||{}, role=g=>((defOf(g).hl)||{}).role||'', all=layer.find('.modular'), bad=[], ok=[];
    const mount=g=>defOf(g).mountFt||0, top=g=>mount(g)+(g.getAttr('hft')||defOf(g).heightFt||0);
    const ext=g=>{ const r=roomOf(g), s=sideOf(g), c=(s==='T'||s==='B') ? g.x()-r.x() : g.y()-r.y(), w=(g.getAttr('wft')||defOf(g).wFt||0)*FT; return [c-w/2, c+w/2]; };
    const loft=g=>(window.HL_KITCHEN_LOFT_BOX && HL_KITCHEN_LOFT_BOX(g)) || (!!defOf(g).toWidth && /^loft|Loft$/.test(role(g)) && !defOf(g).closureOf && !/^loft(Side|Base|Top)/.test(role(g)));
    all.filter(g=>roomOf(g) && roomOf(g).getAttr('rtype')==='kitchen' && defOf(g).hl && !loft(g) && !defOf(g).closureOf && !/Filler$|^loft/.test(role(g)) && mount(g)>=1000/304.8).forEach(w=>{
      const r=roomOf(w), s=sideOf(w), [a,b]=ext(w), over=all.filter(g=>roomOf(g)===r && sideOf(g)===s && (loft(g) || /^loftSide/.test(role(g))) && Math.abs(mount(g)-top(w))<=60/304.8).map(ext)
        .filter(([p,q])=>Math.min(q,b)-Math.max(p,a)>0 || Math.abs(p-b)<3*MM || Math.abs(q-a)<3*MM); if(!over.some(([p,q])=>Math.min(q,b)-Math.max(p,a)>0)) return;
      const edges=over.flat(), where=(defOf(w).hl.code)+' on wall '+s+' '+Math.round(a/MM)+'-'+Math.round(b/MM);
      const inside=all.some(g=>roomOf(g)===r && sideOf(g)===s && /^loftSide/.test(role(g)) && (([p,q])=>p>a+3*MM && q<b-3*MM || (p>a+3*MM && p<b-3*MM) || (q>a+3*MM && q<b-3*MM))(ext(g)));
      const miss=[a,b].filter(v=>!edges.some(e=>Math.abs(e-v)<=3*MM));
      if(miss.length || inside) bad.push(where+(inside ? ': a side panel over its doors' : ': no loft edge over '+miss.map(v=>Math.round(v/MM)).join(', '))); else ok.push(where); });
    const tops=[...new Set(all.filter(g=>roomOf(g) && roomOf(g).getAttr('rtype')==='kitchen' && loft(g)).map(g=>Math.round(top(g)*304.8)))];
    if(tops.length>1) bad.push('the kitchen\\'s lofts at '+tops.length+' heights, tops at '+tops.join(', ')+' mm');
    return { ok:!bad.length && ok.length>0, found:bad.length ? bad.join('; ') : ok.length ? ok.length+' wall units, each under a loft edge both sides, the lofts at one height' : 'no wall unit under a loft' }; })`)(x),
  // a loft's closures to the ceiling (case 13, 7 Nov 2026): each side panel, and a loft base's vertical, up to the ceiling
  // within 1 mm, no top filler past it, and a wardrobe wall's top fillers at one height (one shutter line over the run)
  // (the ceiling is a false ceiling's underside where the room has one: it goes in first, PD 14 Dec 2026, HL_JOINERY_CEIL)
  loftsToCeiling: (x) => run(`(x => { const H0=(typeof WALL_H==='number' ? WALL_H : 9)*304.8, CE=r=>window.HL_JOINERY_CEIL ? HL_JOINERY_CEIL(r)*304.8 : H0, SIDE={0:'T',180:'B',270:'L',90:'R'}, sideOf=g=>SIDE[((Math.round(g.rotation())%360)+360)%360];
    const defOf=g=>MODULES[g.getAttr('modType')]||{}, role=g=>((defOf(g).hl)||{}).role||'', bad=[], tops={}; let n=0;
    layer.find('.modular').filter(g=>roomOf(g) && /^loftSide|^loftBaseKV|^loftTopFiller/.test(role(g))).forEach(g=>{ const d=defOf(g), m=(d.mountFt||0)*304.8, top=m+(g.getAttr('hft')||d.heightFt)*304.8;
      const L=MODULES[d.closureOf]||{}, r=roomOf(g), H=window.HL_LOFT_CEIL_FOR ? HL_LOFT_CEIL_FOR(r, L, L.mountFt)*304.8 : CE(r), where=(d.hl||{}).code+' in '+r.getAttr('roomLabel')+' wall '+sideOf(g)+' up to '+Math.round(top)+' mm, the ceiling at '+Math.round(H); n++;
      if(/^loftTopFiller/.test(role(g))){ if(top>H+1) bad.push(where);
        if(r.getAttr('rtype')!=='kitchen'){ const k=r.getAttr('roomLabel')+' wall '+sideOf(g); (tops[k]=tops[k]||new Set()).add(Math.round(m)); } }
      else if(Math.abs(top-H)>1) bad.push(where); });
    Object.entries(tops).forEach(([k, v])=>{ if(v.size>1) bad.push('top fillers in '+k+' from '+[...v].join(' and ')+' mm'); });
    return { ok:n>0 && !bad.length, found:bad.length ? bad.join('; ') : n ? n+' loft closures, the side panels each up to the ceiling' : 'no loft closures' }; })`)(x),
  // a living room within its limits (case 16, PD 8 Nov 2026: "The living room layout is just all over the place. We need
  // to limit and fix how we place it"): one tall glass unit in a living space, a coffee table with its sofa, no kitchen
  // filler out of a kitchen, no other panelling on a wall with its TV panel, the TV on its unit, and no loose piece on the
  // floor in front of the TV
  livingLimits: (x) => run(`(x => { const F=FT, defOf=g=>MODULES[g.getAttr('modType')]||{}, role=g=>((defOf(g).hl)||{}).role||'', SIDE={0:'T',180:'B',270:'L',90:'R'}, sideOf=g=>SIDE[((Math.round(g.rotation())%360)+360)%360];
    const GT=window.HL_GLASS_TALL || /^(crockery|crockeryTall1|display)$/, bad=[], ok=[], rtype=r=>r.getAttr('rtype'), box=n=>n.getClientRect({ relativeTo:layer });
    const roomAt=n=>{ const b=box(n), x=b.x+b.width/2, y=b.y+b.height/2; return layer.find('.room').find(R=>x>=R.x() && x<=R.x()+R.width() && y>=R.y() && y<=R.y()+R.height()); };
    const lv=layer.find('.room').filter(r=>rtype(r)==='living'), spaces=[]; lv.forEach(r=>{ const s=window.SCSpace ? SCSpace.of(r) : [r]; if(!spaces.some(q=>q.includes(r))) spaces.push(s); });
    spaces.forEach(parts=>{ const lab=parts[0].getAttr('roomLabel'), why=[], inS=n=>parts.includes(roomOf(n) || roomAt(n));
      const mods=layer.find('.modular').filter(inS), skus=layer.find('.sku').filter(n=>!n.getAttr('prop') && inS(n));
      const glass=mods.filter(g=>GT.test(role(g))); if(glass.length>1) why.push(glass.length+' tall glass units ('+glass.map(g=>(defOf(g).hl||{}).code).join(', ')+')');
      const sofa=skus.find(n=>/sofa|sectional/.test(n.getAttr('skuId')||'')), table=skus.find(n=>/coffee/.test((n.getAttr('skuId')||'')+' '+(((typeof SKU_META!=='undefined' && SKU_META[n.getAttr('skuId')])||{}).hl||{}).category||'') && !/console|sideboard|side table/i.test(String((SKUS[n.getAttr('skuId')]||{}).name||'')));
      if(sofa && !table) why.push('a sofa with no coffee table');
      const kf=mods.filter(g=>/^(kFiller|golaFiller|kWallFiller)$/.test(role(g))); if(kf.length) why.push(kf.length+' kitchen filler'+(kf.length>1?'s':''));
      ['T','B','L','R'].forEach(s=>{ const on=mods.filter(g=>sideOf(g)===s); if(on.some(g=>/^tv(Back|Wall)?Panel$/.test(role(g))) && on.some(g=>/^(flutedPanel|wallPanel|wallTrim|dado)$/.test(role(g)))) why.push('panelling beside the TV panel on wall '+s+' ('+on.filter(g=>/Panel$|^wallPanel|^flutedPanel|^wallTrim|^dado/.test(role(g))).map(g=>role(g)+':'+((MODULES[g.getAttr('modType')]||{}).hl||{}).code+':'+g.getAttr('finish')).join(', ')+')'); });
      const unitRe=/^tv|livingBase|tvBase|tvConsole|tvHanging|tvFloat|tvComposite/, units=mods.filter(g=>unitRe.test(role(g)) && !/Panel$/.test(role(g)));
      skus.filter(n=>/^(tv|hlf_tv)/.test(n.getAttr('skuId')||'')).forEach(tv=>{ const t=box(tv), s=sideOf(tv);
        const unit=units.find(u=>{ const b=box(u); return Math.min(b.x+b.width, t.x+t.width)-Math.max(b.x, t.x)>0 && Math.min(b.y+b.height, t.y+t.height)-Math.max(b.y, t.y)>-0.5*F; });
        if((tv.getAttr('mountFt')||0)>0.3 && !unit) why.push('the TV at '+Math.round((tv.getAttr('mountFt')||0)*304.8)+' mm with no unit under it');
        // the floor kept in front of it: 2.5 ft from its unit's front (or the TV's, with none), less an inch
        const c=unit ? box(unit) : t, k=(((window.SPACE_RULES||{}).clear||{}).inFrontOfTv||2.5)*F-0.08*F, w=Math.min(c.width, t.width), h=Math.min(c.height, t.height);
        const z=s==='T' ? { x:t.x, y:c.y, w:t.width, h:c.height+k } : s==='B' ? { x:t.x, y:c.y-k, w:t.width, h:c.height+k } : s==='L' ? { x:c.x, y:t.y, w:c.width+k, h:t.height } : { x:c.x-k, y:t.y, w:c.width+k, h:t.height };
        skus.filter(n=>n!==tv && !/^(tv|hlf_tv)|hlx_/.test(n.getAttr('skuId')||'') && !(n.getAttr('mountFt')>0.3)).forEach(n=>{ const b=box(n); if(b.x<z.x+z.w && b.x+b.width>z.x && b.y<z.y+z.h && b.y+b.height>z.y) why.push((n.getAttr('skuId')||'')+' on the floor in front of the TV'); }); });
      if(why.length) bad.push(lab+': '+why.join('; ')); else ok.push(lab); });
    return { ok:!bad.length && ok.length>0, found:bad.length ? bad.join(' | ') : ok.length+' living spaces within their limits' }; })`)(x),
  // one line in every room (case 15, PD 8 Nov 2026: "We can't have differential height of wardrobe shutters and loft
  // shutters anywhere in any room"): its wardrobes and their fillers one height, its lofts one height on one line, up to
  // the ceiling, every loft top filler the Loft CID's 100 mm of filler space
  oneLine: (x) => run(`(x => { const C0=Math.round((typeof WALL_H==='number' ? WALL_H : 9)*304.8), defOf=g=>MODULES[g.getAttr('modType')]||{}, role=g=>((defOf(g).hl)||{}).role||'';
    const mm=v=>Math.round(v*304.8), hOf=g=>mm(g.getAttr('hft')||defOf(g).heightFt||0), at=g=>mm(defOf(g).mountFt||0), set=a=>[...new Set(a)], bad=[], ok=[];
    layer.find('.room').forEach(r=>{ const lab=r.getAttr('roomLabel'), mine=layer.find('.modular').filter(g=>roomOf(g)===r), C=window.HL_JOINERY_CEIL ? Math.round(HL_JOINERY_CEIL(r)*304.8) : C0;
      const wd=mine.filter(g=>(defOf(g).hl||{}).group==='Wardrobe' && !/Loft$|^wardrobeLoft|^loft|Panel$/.test(role(g)) && (defOf(g).mountFt||0)<1);
      // (a loft over the chimney comes down to its hood, its top on the line: PD, 22 Nov 2026)
      const hood=g=>{ const b=g.getClientRect({ relativeTo:layer }); return mine.some(c=>defOf(c).d2==='chimney' && Math.abs(at(c)+hOf(c)-at(g))<=10 && (q=>q.x<b.x+b.width-1 && q.x+q.width>b.x+1 && q.y<b.y+b.height-1 && q.y+q.height>b.y+1)(c.getClientRect({ relativeTo:layer }))); };
      const lofts=mine.filter(g=>((window.HL_KITCHEN_LOFT_BOX && HL_KITCHEN_LOFT_BOX(g)) || (defOf(g).toWidth && /^loft|Loft$/.test(role(g)) && !defOf(g).closureOf && !/^loft(Side|Base|Top)/.test(role(g)))) && !hood(g));
      const tf=mine.filter(g=>/^loftTopFiller/.test(role(g))); if(!wd.length && !lofts.length) return;
      const why=[], wh=set(wd.map(hOf)), lm=set(lofts.map(at)), lh=set(lofts.map(hOf)), short=lofts.filter(g=>Math.abs(at(g)+hOf(g)-(window.HL_LOFT_CEIL ? Math.round(HL_LOFT_CEIL(g)*304.8) : C))>1).map(g=>at(g)+hOf(g)), th=set(tf.map(hOf));
      if(wh.length>1) why.push('wardrobes '+wh.join(', ')+' mm high');
      if(lm.length>1) why.push('lofts sitting at '+lm.join(', '));
      if(lh.length>1) why.push('lofts '+lh.join(', ')+' mm high');
      if(short.length) why.push('lofts topping out at '+set(short).join(', ')+', not the '+C+' mm ceiling');
      if(th.some(h=>Math.abs(h-100)>2)) why.push('top fillers '+th.join(', ')+' mm');
      if(why.length) bad.push(lab+': '+why.join('; ')); else ok.push(lab); });
    return { ok:!bad.length && ok.length>0, found:bad.length ? bad.join(' | ') : ok.length+' rooms with wardrobes or lofts, each on one line: '+ok.join(', ') }; })`)(x),
  // a false ceiling clear of the doors that reach above its underside (case 14, PD 8 Nov 2026: "Why will the loft extend
  // beyond the false ceiling? Because then the unit becomes unusable"): over each such unit's doors' swing the ceiling is
  // the slab; upToFace: a unit whose doors stop under it (a wardrobe's loft) still has the ceiling up to its face
  // a washroom laid as its builder's sheet draws it (case 17, PD 8 and 9 Nov 2026): no unit on the WC or in the shower area
  // (a unit hung from 1200 mm may stand over an inset WC), the vanity on the basin the sheet draws, and over a WC set in
  // the wall without a window over it a cabinet or shelves from 1200 mm up to 2100 mm, on its wall
  washrooms: (x) => run(`(x => { const F=FT, MM=v=>v/304.8*F, defOf=g=>MODULES[g.getAttr('modType')]||{}, bad=[], good=[];
    layer.find('.room').filter(r=>(r.getAttr('fixtures')||[]).length && (!x.rooms || x.rooms.includes(r.getAttr('roomLabel')))).forEach(r=>{
      const name=r.getAttr('roomLabel'), fx=(r.getAttr('fixtures')||[]).map(f=>({ ...f, x0:r.x()+f.x*F, y0:r.y()+f.y*F, x1:r.x()+(f.x+f.w)*F, y1:r.y()+(f.y+f.h)*F }));
      const units=layer.find('.modular').filter(g=>roomOf(g)===r).map(g=>{ const d=defOf(g), b=g.getClientRect({ relativeTo:layer }), k=MM(10);
        return { g, d, code:(d.hl||{}).code||d.id, role:(d.hl||{}).role||'', m:(d.mountFt||0)*304.8, x0:b.x+k, y0:b.y+k, x1:b.x+b.width-k, y1:b.y+b.height-k }; });
      const over=(u, f)=>u.x0<f.x1 && u.x1>f.x0 && u.y0<f.y1 && u.y1>f.y0;
      fx.filter(f=>f.kind==='wc' || f.kind==='shower').forEach(f=>units.filter(u=>over(u, f) && !(f.kind==='wc' && u.m>=1199)).forEach(u=>bad.push(name+': '+u.code+' on the '+(f.kind==='wc' ? 'WC' : 'shower area'))));
      const basin=fx.find(f=>f.kind==='basin'), v=units.find(u=>/^vanity(Base)?$/.test(u.role));
      if(basin && v){ const H=['T','B'].includes(basin.wall), a=Math.max(H ? v.x0 : v.y0, H ? basin.x0 : basin.y0), b=Math.min(H ? v.x1 : v.y1, H ? basin.x1 : basin.y1), bw=H ? basin.x1-basin.x0 : basin.y1-basin.y0;
        if(b-a<Math.min(bw, H ? v.x1-v.x0 : v.y1-v.y0)*0.5) bad.push(name+': the vanity not on the basin the sheet draws'); else good.push(name+' vanity on the drawn basin'); }
      const wc=fx.find(f=>f.kind==='wc' && f.inset);
      if(wc){ const s=wc.wall, mid=['T','B'].includes(s) ? (wc.x0+wc.x1)/2-r.x() : (wc.y0+wc.y1)/2-r.y();
        const win=(r.openings||[]).some(o=>o.getAttr('side')===s && o.getAttr('openType')==='window' && Math.abs(o.getAttr('off')-mid)<(o.getAttr('wpx')||0)/2);
        const up=units.filter(u=>u.d.overWc); const lo=Math.min(...up.map(u=>u.m)), hi=Math.max(...up.map(u=>u.m+(u.g.getAttr('hft')||u.d.heightFt)*304.8));
        if(up.length && (lo<1199 || hi>2101)) bad.push(name+': the cabinet over the WC from '+Math.round(lo)+' to '+Math.round(hi)+' mm');
        else if(up.length) good.push(name+' cabinet over the inset WC');
        else if(!win && !x.wcMayBeBare) bad.push(name+': no cabinet or shelves over the inset WC'); } });
    return { ok:!bad.length && good.length>0, found:bad.length ? bad.join('; ') : good.join(', ') || 'no washroom with fixtures' }; })`)(x),
  fcDoors: (x) => run(`(x => { const H=(typeof WALL_H==='number' ? WALL_H : 9), F=FT, SIDE={0:'T',180:'B',270:'L',90:'R'}, sideOf=g=>SIDE[((Math.round(g.rotation())%360)+360)%360];
    const defOf=g=>MODULES[g.getAttr('modType')]||{}, bad=[], clear=[], upTo=[]; let below=0;
    layer.find('.room').filter(r=>HL_FC_ROOM(r) && (!x.rooms || x.rooms.includes(r.getAttr('roomLabel')))).forEach(r=>{
      const c=HL_CEILING_OF(r.getAttr('ceilingSku')), under=H-(c.drop_mm||300)/304.8;
      layer.find('.modular').filter(g=>roomOf(g)===r && sideOf(g)).forEach(g=>{ const D=defOf(g), top=(D.mountFt||0)+(g.getAttr('hft')||D.heightFt||0); if(top<=under+3/304.8){ if(D.toWidth || (D.hl||{}).group==='Wardrobe') below++; return; }
        // its doors and their swing, read here, not from the rule it checks: none on a closure, a filler or a panel; a loft's
        // stop 100 mm under its top (the Loft CID's filler space); the widest door its width over its number of shutters
        const h=D.hl||{}, role=h.role||'', loft=!!D.toWidth && /^loft|Loft$/.test(role), doors=!D.closureOf && D.d2!=='hlfill' && !/^loft(Side|Base|Top)|Filler$|Panel$/.test(role);
        const w=g.getAttr('wft')||D.wFt||0, m=String(D.n||h.name||'').match(/(\\d)\\s*(?:Aluminium\\s+)?(?:Glass\\s+)?Shutter/i) || String(h.code||'').match(/(\\d)S\\b/);
        const sw=doors && top-(loft ? 100/304.8 : 0)>under+3/304.8 ? w/(m ? Math.max(1, +m[1]) : (w*304.8>=750 ? 2 : 1)) : 0;
        const s=sideOf(g), b=g.getClientRect({ relativeTo:layer }), x0=b.x/F, x1=(b.x+b.width)/F, y0=b.y/F, y1=(b.y+b.height)/F;
        const at=(o, ks)=>ks.map(k=>s==='T' ? [x0+(x1-x0)*k, y1+o] : s==='B' ? [x0+(x1-x0)*k, y0-o] : s==='L' ? [x1+o, y0+(y1-y0)*k] : [x0-o, y0+(y1-y0)*k]);   // in front of its face, o ft out
        const where=(D.hl||{}).code+' in '+r.getAttr('roomLabel')+' wall '+s;
        if(sw>0){ const low=[0.05, sw/2, sw-0.02].flatMap(o=>at(o, [0.15, 0.5, 0.85])).map(([px, py])=>HL_CEILING_AT(px, py, H)).filter(h=>h<H-0.01);
          if(low.length) bad.push(where+': its doors over '+Math.round(under*304.8)+' mm, a false ceiling at '+Math.round(Math.min(...low)*304.8)+' mm within their swing'); else clear.push(where); }
        else if(x.upToFace){ if(at(0.1, [0.5]).some(([px, py])=>Math.abs(HL_CEILING_AT(px, py, H)-under)>0.01)) bad.push(where+': its doors under the false ceiling, the ceiling short of its face'); else upTo.push(where); } }); });
    // since PD, 14 Dec 2026 ("The false ceiling needs to be built correctly, and the wardrobe needs to be below it") the
    // joinery stands under the false ceiling: units under it pass as well as a ceiling cut clear of doors above it
    return { ok:!bad.length && (clear.length>0 || below>0) && (!x.upToFace || upTo.length>0), found:bad.length ? bad.join('; ')
      : (clear.length ? clear.length+' units with doors above the false ceiling, the ceiling clear of their swing' : 'no unit with doors above a false ceiling')+(below ? ', '+below+' lofts and wardrobes under it' : '')+(x.upToFace ? (upTo.length ? ', '+upTo.length+' with doors under it, the ceiling up to their face' : ', none with doors under it') : '') }; })`)(x),
  // a wardrobe's filler on the run's skirting (case 12, PD 7 Nov 2026: "shouldn't the filler also come above the skirting
  // ... The skirting covers end to end"): in the cut list a skirting shorter than the unit, with its own length of skirting
  fillerSkirting: (x) => run(`(x => { const B=SCBom.compute(SCHomes.snapshot()), bad=[], ok=[];
    B.units.filter(u=>/^(wardrobe|sliding)Filler$/.test(u.role) && u.mount<50 && (!x.of || u.room===x.of)).forEach(u=>{ const P=B.panels.filter(p=>p.unit===u.id), f=P.find(p=>p.part==='Filler'), k=P.find(p=>p.part==='Skirting');
      const where=u.room+' '+u.code+' '+u.w+' mm'; if(!f) return bad.push(where+': not cut');
      if(!k) return bad.push(where+': no skirting under it, the filler '+Math.max(f.L, f.W)+' mm to the floor');
      if(Math.abs(Math.max(f.L, f.W)+Math.min(k.L, k.W)-u.h)>2) return bad.push(where+': filler '+Math.max(f.L, f.W)+' on a '+Math.min(k.L, k.W)+' mm skirting, the unit '+u.h);
      ok.push(where); });
    return { ok:!bad.length && ok.length>0, found:bad.length ? bad.join('; ') : ok.length ? 'on the skirting: '+ok.join(', ') : 'no wardrobe filler' }; })`)(x),
  // every side panel the cut list cuts at an open end is priced on its unit, and none it doesn't cut, but a bedside's and a
  // vanity's (case 12, PD 7 Nov 2026: "price the filler side panel", "price those too", "leave the bedside and vanity
  // panels unpriced")
  sidesPriced: (x) => run(`(x => { const B=SCBom.compute(SCHomes.snapshot()), bad=[]; let n=0, inr=0;
    layer.find('.modular').forEach(g=>{ const u=B.units.find(v=>v.uid && v.uid===g.getAttr('uid')); if(!u || !HL_SIDE_PRICED(MODULES[g.getAttr('modType')])) return;
      const cut=B.panels.filter(p=>p.unit===u.id && /^(Visible|Filler) side panel$/.test(p.part)).reduce((t,p)=>t+p.qty, 0), s=HL_SIDE_PANELS(g), got=s ? s.n : 0;
      n+=cut; inr+=s ? s.price : 0; if(got!==cut) bad.push(u.code+' in '+u.room+': '+cut+' cut, '+got+' priced'); });
    return { ok:n>0 && !bad.length, found:bad.length ? bad.slice(0, 8).join('; ')+(bad.length>8 ? ' and '+(bad.length-8)+' more' : '') : n+' side panels cut, each priced on its unit (₹'+inr+')' }; })`)(x),
  // a split AC (case 12, PD 7 Nov 2026: "The AC is also getting stuck inside the space instead of ideally having a cutout in
  // the false ceiling ... it's getting merged into the wall"): clear of every unit and piece at its height, its own wall's
  // and round a corner (it may hang over flat panelling), its top at least 150 mm under the ceiling over its whole length
  // (a false ceiling's band cut out round it); rooms: those that must have one
  acs: (x) => run(`(x => { const F=FT, H=typeof WALL_H==='number' ? WALL_H : 9, bad=[], ok=[], got=new Set();
    const boxOf=(cx,cy,rot,w,d)=>{ const t=((Math.round(rot)%180)+180)%180!==0; return t ? { x0:cx-d/2, x1:cx+d/2, y0:cy-w/2, y1:cy+w/2 } : { x0:cx-w/2, x1:cx+w/2, y0:cy-d/2, y1:cy+d/2 }; };
    const ov=(a,b)=>Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0)>0.03 && Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0)>0.03;
    layer.find('.sku').forEach(n=>{ const id=n.getAttr('skuId'), f=window.HL_FIXTURE && HL_FIXTURE(id); if(!f || f.role!=='acSplit') return;
      const S=SKUS[id], room=roomOf(n), label=room ? room.getAttr('roomLabel') : '?', z0=n.getAttr('mountFt')||0, z1=z0+(S.h||0.98), A=boxOf(n.x()/F, n.y()/F, n.rotation(), S.w, S.d); got.add(label);
      const hits=[]; layer.find('.modular').forEach(g=>{ const d=MODULES[g.getAttr('modType')]||{}, m=d.mountFt||0, t=m+(g.getAttr('hft')||d.heightFt||0); if(t<=z0+0.03 || m>=z1-0.03) return;
        if(/^(wallPanel|flutedPanel|wallTrim|dado)$/.test((d.hl||{}).role||'')) return;                     // flat on the wall: it may hang over it
        if(ov(A, boxOf(g.x()/F, g.y()/F, g.rotation(), g.getAttr('wft')||d.wFt||0, g.getAttr('dft')||d.depthFt||0))) hits.push((d.hl||{}).code||g.getAttr('modType')); });
      const r=n.rotation()*Math.PI/180, top=Math.min(...[-0.48,0,0.48].map(k=>HL_CEILING_AT(n.x()/F+Math.cos(r)*k*S.w, n.y()/F+Math.sin(r)*k*S.w, H)));
      const where=label+' wall '+({0:'T',180:'B',270:'L',90:'R'})[((Math.round(n.rotation())%360)+360)%360];
      if(hits.length) bad.push(where+': into '+hits.join(', ')); else if(top-z1<0.49) bad.push(where+': its top '+Math.round((top-z1)*304.8)+' mm under the ceiling'); else ok.push(where); });
    (x.rooms||[]).forEach(l=>{ if(!got.has(l)) bad.push(l+': no AC'); });
    return { ok:!bad.length && ok.length>0, found:bad.length ? bad.join('; ') : ok.length+' ACs clear: '+ok.join(', ')+((window.HL_AC_POCKETS||(()=>[]))().length ? ', the false ceiling cut out round '+HL_AC_POCKETS().length : '') }; })`)(x),
  // a wardrobe's filler at a wall (case 9): at least the loft side panel's width, and the panel over it exactly its width,
  // never standing out over the wardrobe beside it; of: one room, else the whole home
  wallFillers: (x) => run(`(x => { const MM=FT/304.8, SIDE={0:'T',180:'B',270:'L',90:'R'}, sideOf=g=>SIDE[((Math.round(g.rotation())%360)+360)%360];
    const defOf=g=>MODULES[g.getAttr('modType')]||{}, role=g=>((defOf(g).hl)||{}).role||'', all=layer.find('.modular'), bad=[], ok=[];
    const ext=g=>{ const r=roomOf(g), s=sideOf(g), c=(s==='T'||s==='B') ? g.x()-r.x() : g.y()-r.y(), w=(g.getAttr('wft')||defOf(g).wFt||0)*FT; return [c-w/2, c+w/2]; };
    all.filter(g=>role(g)==='wardrobeFiller' && roomOf(g) && (!x.of || roomOf(g).getAttr('roomLabel')===x.of)).forEach(f=>{ const r=roomOf(f), s=sideOf(f), [a,b]=ext(f);
      const lsp=all.find(g=>roomOf(g)===r && sideOf(g)===s && /^loftSide/.test(role(g)) && (([p,q])=>Math.min(q,b)-Math.max(p,a)>0)(ext(g))); if(!lsp) return;   // no loft over it
      const [p,q]=ext(lsp), where=r.getAttr('roomLabel')+' wall '+s, P=Math.round(defOf(lsp).wFt*304.8), fw=Math.round((b-a)/MM);
      if(fw<P-2) return bad.push(where+': a '+fw+' mm filler under the '+P+' mm side panel');
      if(Math.abs(p-a)>3*MM || Math.abs(q-b)>3*MM) return bad.push(where+': a '+Math.round((q-p)/MM)+' mm side panel over a '+fw+' mm filler');
      ok.push(where+' '+fw+' mm'); });
    return { ok:!bad.length && ok.length>0, found:bad.length ? bad.join('; ') : ok.length ? 'fillers under their panels: '+ok.join(', ') : 'no filler under a loft' }; })`)(x),
  // one dining set in the home: a set they said yes to takes the rules' place, never a second set beside it (case 19)
  // the dining set in its bay (case 27): at least x.seats seats, its long side along the longer side of the part it stands in
  // (a part within 5% of square takes either), its middle within x.within ft of the part's middle
  diningBay: (x) => run(`(x => { const F=FT, box=g=>{ const b=g.getClientRect({ relativeTo:layer }); return { x:b.x/F, y:b.y/F, w:b.width/F, h:b.height/F }; };
    const d=layer.find('.sku').find(g=>!g.getAttr('prop') && /dining/i.test((g.getAttr('skuId')||'')+' '+((((typeof SKU_META!=='undefined' && SKU_META[g.getAttr('skuId')])||{}).hl||{}).category||''))); if(!d) return { ok:false, found:'no dining set' };
    const nm=(SKUS[d.getAttr('skuId')]||{}).name||d.getAttr('skuId'), seats=+((String(nm).match(/(\\d)[ -]?seater/i)||[])[1]) || (/^w_dining$/.test(d.getAttr('skuId')) ? 6 : 0);
    const D=box(d), cx=D.x+D.w/2, cy=D.y+D.h/2, P=layer.find('.room').find(r=>{ const b=box(r); return cx>=b.x && cx<=b.x+b.w && cy>=b.y && cy<=b.y+b.h; }); if(!P) return { ok:false, found:nm+' in no room' };
    const R=box(P), sq=Math.abs(R.w-R.h)<0.05*Math.max(R.w, R.h), along=sq || ((D.w>=D.h)===(R.w>=R.h)), off=Math.hypot(cx-(R.x+R.w/2), cy-(R.y+R.h/2));
    const ok=seats>=(x.seats||0) && along && off<=(x.within||1)+0.05;
    return { ok, found:nm+' ('+(seats||'?')+' seats) '+(along ? 'along' : 'across')+' its '+R.w.toFixed(1)+' x '+R.h.toFixed(1)+' ft part, '+off.toFixed(1)+' ft from its middle' }; })`)(x),
  // the walkway behind the sofa, not in front of it (case 27): a sofa with the dining set behind it keeps at least x.ft
  // between its back and the dining set
  walkBehindSofa: (x) => run(`(x => { const F=FT, box=g=>{ const b=g.getClientRect({ relativeTo:layer }); return { x:b.x/F, y:b.y/F, w:b.width/F, h:b.height/F }; };
    const sofas=layer.find('.sku').filter(g=>!g.getAttr('prop') && /sofa|sectional/i.test((g.getAttr('skuId')||'')+' '+((SKUS[g.getAttr('skuId')]||{}).name||'')) && !/bed/i.test(g.getAttr('skuId')||''));
    const s=sofas.sort((a,b)=>{ const p=box(a), q=box(b); return q.w*q.h-p.w*p.h; })[0], d=layer.find('.sku').find(g=>!g.getAttr('prop') && /dining/i.test((g.getAttr('skuId')||'')+' '+((((typeof SKU_META!=='undefined' && SKU_META[g.getAttr('skuId')])||{}).hl||{}).category||'')));
    if(!s || !d) return { ok:false, found:!s ? 'no sofa' : 'no dining set' };
    const S=box(s), D=box(d), faces={ 0:'B', 90:'L', 180:'T', 270:'R' }[((Math.round(s.rotation())%360)+360)%360];
    const gap=faces==='B' ? S.y-(D.y+D.h) : faces==='T' ? D.y-(S.y+S.h) : faces==='R' ? S.x-(D.x+D.w) : D.x-(S.x+S.w);
    const across=faces==='B'||faces==='T' ? Math.min(S.x+S.w, D.x+D.w)-Math.max(S.x, D.x) : Math.min(S.y+S.h, D.y+D.h)-Math.max(S.y, D.y);
    if(across<=0 || gap<0) return { ok:!x.behind, found:'the dining set is not behind the sofa' };
    return { ok:gap>=(x.ft||3)-0.05, found:gap.toFixed(1)+' ft between the sofa\\'s back and the dining set' }; })`)(x),
  diningSets: (x) => run(`(x => { const isSet=n=>{ const id=n.getAttr('skuId')||'', m=(typeof SKU_META!=='undefined' && SKU_META[id]) || {}, h=m.hl||{};
      return !n.getAttr('prop') && (/^(w_dining|hlf_dining_\\d)$/.test(id) || /dining-tables/.test(String(h.category||''))); };
    const sets=layer.find('.sku').filter(isSet).map(n=>((SKUS[n.getAttr('skuId')]||{}).name||n.getAttr('skuId'))+' in '+((roomOf(n)||{ getAttr:()=>'no room' }).getAttr('roomLabel')));
    return { ok:sets.length<=(x.most||1) && sets.length>=(x.least||0), found:sets.length+': '+(sets.join('; ')||'none') }; })`)(x),
  // a built-in oven or microwave stands in its housing: never in the air where a unit was taken out (case 19). cut: the
  // case's budget takes the kitchen's tall units, so a tower is cut and its oven must go with it
  housed: (x) => run(`(x => { const F=FT, box=g=>g.getClientRect({ relativeTo:layer }), inside=(a, b)=>a.x+a.width/2>=b.x && a.x+a.width/2<=b.x+b.width && a.y+a.height/2>=b.y && a.y+a.height/2<=b.y+b.height;
    const role=n=>{ const m=(typeof SKU_META!=='undefined' && SKU_META[n.getAttr('skuId')]) || {}; return m.role || ((m.hl||{}).role) || ''; };
    const apl=layer.find('.sku').filter(n=>/^(ovenBuiltIn|microwaveBuiltIn)/.test(role(n)) && (n.getAttr('mountFt')||0)>0.5);
    // (a wall row's microwave unit is a housing too: every kitchen's microwave, 15 Nov 2026, sits in it where there is one)
    const loose=apl.filter(n=>!layer.find('.modular').some(g=>inside(box(n), box(g)) && ((((MODULES[g.getAttr('modType')]||{}).mountFt||0)<1.5 && (g.getAttr('hft')||(MODULES[g.getAttr('modType')]||{}).heightFt||0)>3) || (((MODULES[g.getAttr('modType')]||{}).hl||{}).role==='kMicro'))));
    const cut=((window.SCBudgetFit && SCBudgetFit.last && SCBudgetFit.last.steps) || []).some(st=>/tall units/.test(st.what||''));
    if(x.cut && !cut) return { ok:false, found:'the budget took no tall unit: the case no longer tests what it was made for' };
    return { ok:!loose.length, found:loose.length ? loose.map(n=>(SKUS[n.getAttr('skuId')]||{}).name+' at '+(n.getAttr('mountFt')||0).toFixed(1)+' ft with nothing round it').join('; ') : apl.length+' built-in appliance(s), each in a unit'+(cut ? '; the budget took a tall unit' : '') }; })`)(x),
  // a loft's closures (side panels, top fillers, bases) in the finish of the loft they close, as a wardrobe's fillers are
  // in its shutters' (js/hl_reveal.js loftClosures); of: one room, else the whole home
  lofts: (x) => run(`(x => {
    const SIDE={0:'T',180:'B',270:'L',90:'R'}, sideOf=g=>SIDE[((Math.round(g.rotation())%360)+360)%360], all=layer.find('.modular');
    const at=(g, r, s)=>(s==='T'||s==='B') ? g.x()-r.x() : g.y()-r.y(), defOf=g=>MODULES[g.getAttr('modType')]||{};
    const cs=all.filter(g=>defOf(g).closureOf && roomOf(g) && (!x.of || roomOf(g).getAttr('roomLabel')===x.of));
    if(!cs.length) return { ok:false, found:'no loft side panel, top filler or base' };
    const off=cs.filter(c=>{ const r=roomOf(c), s=sideOf(c);
      const L=all.filter(g=>g.getAttr('modType')===defOf(c).closureOf && roomOf(g)===r && sideOf(g)===s).sort((p,q)=>Math.abs(at(p,r,s)-at(c,r,s))-Math.abs(at(q,r,s)-at(c,r,s)))[0];
      return !L || L.getAttr('finish')!==c.getAttr('finish'); })
      .map(c=>(defOf(c).hl||{}).code+' in '+roomOf(c).getAttr('roomLabel')+' ('+((FINISHES[c.getAttr('finish')]||{}).n||c.getAttr('finish'))+')');
    return { ok:!off.length, found:off.length ? off.length+' of '+cs.length+' off their loft: '+[...new Set(off)].join(', ') : 'all '+cs.length+' in the finish of their loft' }; })`)(x),
  // a kitchen's wall units all with a loft over them, or none (case 20: the budget took the lofts one wall at a time). cut:
  // the case's budget takes the kitchen's lofts, so the check sees them go together
  loftsEven: (x) => run(`(x => { const defOf=g=>MODULES[g.getAttr('modType')]||{}, role=g=>((defOf(g).hl)||{}).role||'', all=layer.find('.modular'), box=g=>g.getClientRect({ relativeTo:layer });
    const mount=g=>defOf(g).mountFt||0, top=g=>mount(g)+(g.getAttr('hft')||defOf(g).heightFt||0), t=0.05*FT;
    const loft=g=>(window.HL_KITCHEN_LOFT_BOX && HL_KITCHEN_LOFT_BOX(g)) || (!!defOf(g).toWidth && /^loft|Loft$/.test(role(g)) && !defOf(g).closureOf && !/^loft(Side|Base|Top)/.test(role(g)));
    const lap=(a, b)=>Math.min(a.x+a.width, b.x+b.width)-Math.max(a.x, b.x)>t && Math.min(a.y+a.height, b.y+b.height)-Math.max(a.y, b.y)>t;
    const out=[]; let bad=false;
    layer.find('.room').filter(r=>r.getAttr('rtype')==='kitchen').forEach(r=>{
      const wall=all.filter(g=>roomOf(g)===r && defOf(g).hl && !loft(g) && !defOf(g).closureOf && !/Filler$|^loft|^kMicro$/.test(role(g)) && mount(g)>=1000/304.8 && (defOf(g).hl.group||'')==='Wall');   // (the open microwave unit sits lower, under a loft base: off the top line, DQC 38)
      const has=wall.filter(w=>all.some(g=>roomOf(g)===r && loft(g) && Math.abs(mount(g)-top(w))<=60/304.8 && lap(box(g), box(w))));
      if(has.length && has.length<wall.length){ bad=true; out.push(r.getAttr('roomLabel')+': '+has.length+' of '+wall.length+' wall units with a loft (none over '+wall.filter(w=>!has.includes(w)).map(w=>defOf(w).hl.code).join(', ')+')'); }
      else out.push(r.getAttr('roomLabel')+': '+(has.length ? 'all '+wall.length+' wall units with a loft' : 'no lofts over its '+wall.length+' wall units')); });
    // (a fresh design's fit's suggestions: js/budget_fit.js keeps what it took out to add back, the last report may be a later fit's)
    const cut=window.SCBudgetFit && SCBudgetFit.addBacks ? SCBudgetFit.addBacks().some(a=>/kitchen lofts/.test(a.what||'')) : false;
    if(x.cut && !cut) return { ok:false, found:'the budget took no kitchen loft: the case no longer tests what it was made for ('+out.join('; ')+')' };
    return { ok:!bad && out.length>0, found:(out.join('; ')||'no kitchen')+(cut ? '; the budget took the kitchen lofts' : '') }; })`)(x),
  // a couple of a kitchen's wall units in glass with aluminium frames (case 20: PD, "to break the monotony"); least: how many
  // what every kitchen has (PD, 12 Dec 2026; docs/25_baseline_rules.md, rule kitchen.essentials): the home's main kitchen (its
  // largest; a second kitchen is a wet kitchen, with no fridge)
  kitchenEssentials: (x) => run(`(x => { const defOf=g=>MODULES[g.getAttr('modType')]||{}, hl=g=>defOf(g).hl||{}, miss=[], have=[];
    const K=layer.find('.room').filter(r=>r.getAttr('rtype')==='kitchen').sort((p, q)=>q.width()*q.height()-p.width()*p.height())[0]; if(!K) return { ok:false, found:'no kitchen' };
    const mine=layer.find('.modular').filter(g=>roomOf(g)===K), is=d2=>mine.find(g=>defOf(g).d2===d2), base=mine.filter(g=>hl(g).group==='Base');
    const hob=is('hob'), R=hob && hob.getClientRect({ relativeTo:layer }), over=g=>{ const r=g.getClientRect({ relativeTo:layer }); return r.x<R.x+R.width-1 && r.x+r.width>R.x+1 && r.y<R.y+R.height-1 && r.y+r.height>R.y+1; };
    const under=hob && base.find(g=>over(g)), wall=mine.filter(g=>hl(g).group==='Wall' && !/Filler$|^loft/.test(hl(g).role||'') && !defOf(g).closureOf && !(window.HL_KITCHEN_LOFT_BOX && HL_KITCHEN_LOFT_BOX(g)));   // (the lofts are wall boxes too)
    const glass=wall.filter(g=>hl(g).glass || /AGS/.test(hl(g).code||'')), open=wall.filter(g=>!/Corner/.test(hl(g).role||''));
    const counters=mine.filter(g=>defOf(g).d2==='hlslab'), stone=g=>(FINISHES[g.getAttr('finish')]||{}), dark=c=>{ const n=parseInt(String(c||'').slice(1),16); return !isNaN(n) && (0.2126*(n>>16)+0.7152*((n>>8)&255)+0.0722*(n&255))/2.55<30; };
    const ck=(ok, what)=>(ok ? have : miss).push(what);
    ck(!!hob, 'a hob'); ck(!!is('chimney'), 'a chimney'); ck(!!is('sink'), 'a sink');
    ck(layer.find('.sku').some(n=>roomOf(n)===K && n.getAttr('fridgeBay')), 'a fridge');
    ck(base.some(g=>/Pullout$/.test(hl(g).role||'') && !/Tall/.test(hl(g).role||'')), 'an oil pull-out');
    const cyl=base.find(g=>/(^|-)G[12]S(-|$)/.test(hl(g).code||'') || /cylinder/i.test(defOf(g).n||'')); ck(!!cyl, 'a cylinder unit'+(cyl ? ' ('+hl(cyl).code+')' : ''));
    ck(!!(under && /drawer|oven/i.test(defOf(under).n||'')), 'drawers or an oven under the hob'+(under ? ' ('+hl(under).code+')' : ''));
    // (a wall unit counts where its line makes an aluminium glass unit at its width: the handle line has none under 600 mm, V3 no glass corner)
    const pre=g=>((hl(g).code||'').match(/^(.*?)W\\d/)||[])[1], w=g=>Math.round((g.getAttr('wft')||defOf(g).wFt||0)*304.8);
    const ags=Object.keys(MODULES).filter(id=>{ const d=MODULES[id]; return d.hl && d.hl.group==='Wall' && /W[12]AGS$/.test(d.hl.code||'') && !d.discontinued && !(window.SCV3_SUNSET && SCV3_SUNSET.old(id)); }).map(id=>MODULES[id]);
    const can=g=>pre(g)!=null && ags.some(d=>d.hl.code.slice(0, -5)===pre(g) && ((d.hl.sizes||{}).w||{}).min<=w(g)+1 && ((d.hl.sizes||{}).w||{}).max>=w(g)-1);
    const need=Math.min(x.glass||2, open.filter(g=>glass.includes(g) || can(g)).length); ck(glass.length>=need, glass.length+' of '+open.length+' wall units in glass (needs '+need+', what its line makes in glass at their widths)');
    ck(counters.length>0 && counters.every(g=>/^(granite|quartz)$/.test(stone(g).stone||'') && !dark(stone(g).col)), 'a granite or quartz counter, not black ('+counters.map(g=>stone(g).n).join(', ')+')');
    return { ok:!miss.length, found:miss.length ? 'missing: '+miss.join('; ')+' (has '+have.join('; ')+')' : have.join('; ') }; })`)(x),
  glassWall: (x) => run(`(x => { const defOf=g=>MODULES[g.getAttr('modType')]||{}, hl=g=>defOf(g).hl||{};
    const out=layer.find('.room').filter(r=>r.getAttr('rtype')==='kitchen').map(r=>{ const w=layer.find('.modular').filter(g=>roomOf(g)===r && hl(g).group==='Wall' && !/Filler$/.test(hl(g).role||''));
      const gl=w.filter(g=>hl(g).glass); return { room:r.getAttr('roomLabel'), n:gl.length, of:w.length, codes:gl.map(g=>hl(g).code) }; });
    const low=out.filter(k=>k.of>=(x.least||2) && k.n<(x.least||2));
    return { ok:out.length>0 && !low.length, found:out.map(k=>k.room+': '+k.n+' of '+k.of+' wall units in glass'+(k.n ? ' ('+k.codes.join(', ')+')' : '')).join('; ')||'no kitchen' }; })`)(x),
  // each bedroom's feature wall is the wall behind its bed, and only the part of the room the bed is in has one (case 20: a
  // bedroom's strip by its door had a feature wall of its own); distinct: no two bedrooms in one colour
  accents: (x) => run(`(x => { const head=b=>({ 0:'T', 90:'R', 180:'B', 270:'L' })[(((Math.round((b.rotation()||0)/90)*90)%360)+360)%360];
    const beds=layer.find('.sku').filter(n=>!n.getAttr('prop') && typeof isBedSku==='function' && isBedSku(n.getAttr('skuId'))), bad=[], seen=[];
    layer.find('.room').filter(r=>r.getAttr('rtype')==='bed').forEach(r=>{ const a=r.getAttr('accent'), b=beds.find(n=>roomOf(n)===r), L=r.getAttr('roomLabel');
      if(a && !a.wallpaper && !b) bad.push(L+': a feature wall with no bed in it');
      else if(a && b && a.side!==head(b)) bad.push(L+': the feature wall on '+a.side+', the head of the bed on '+head(b));
      else if(!a && b && x.every) bad.push(L+': no feature wall behind the bed');
      if(a && b) seen.push(L+' '+(a.paint||a.col)); });
    // (a colour may repeat only past four bedrooms: PD, 15 Nov 2026, "Colours can repeat if there are more than four bedrooms")
    const cols=seen.map(s=>s.split(' ').pop()); if(x.distinct && new Set(cols).size<Math.min(cols.length, 4)) bad.push('two bedrooms in one colour: '+seen.join(', '));
    return { ok:!bad.length && seen.length>0, found:bad.length ? bad.join('; ') : seen.join(', ') }; })`)(x),
  // a centre table stands in front of a sofa, within its width, never at its side (case 21: a centre table they said yes to
  // took the side table's place at the sofa's end); a side table may stand at a sofa's end
  centreTable: (x) => run(`(x => { const F=FT, meta=n=>((typeof SKU_META!=='undefined' && SKU_META[n.getAttr('skuId')]) || {}).hl || {}, txt=n=>String(meta(n).category||'')+' '+String(meta(n).code||'')+' '+String(n.getAttr('skuId')||'')+' '+String((SKUS[n.getAttr('skuId')]||{}).name||'');
    const pieces=layer.find('.sku').filter(n=>!n.getAttr('prop')), sofas=pieces.filter(n=>/sofa|sectional/i.test(txt(n)) && !/bed/i.test(txt(n)));
    const tables=pieces.filter(n=>/coffee|centre table|center table/i.test(txt(n)) && !/side[- _]table|LF-ST-/i.test(txt(n))), bad=[], ok=[];
    tables.forEach(t=>{ const name=((SKUS[t.getAttr('skuId')]||{}).name||t.getAttr('skuId')).replace(/,.*$/, '');
      const fit=sofas.map(s=>{ const r=s.rotation()*Math.PI/180, dx=t.x()-s.x(), dy=t.y()-s.y(), along=dx*Math.cos(r)+dy*Math.sin(r), front=-dx*Math.sin(r)+dy*Math.cos(r), w=(s.getAttr('wft')||(SKUS[s.getAttr('skuId')]||{}).w||6)*F;
        return { front, along, w, d:Math.hypot(dx, dy) }; }).sort((a,b)=>a.d-b.d)[0];
      if(!fit) return bad.push(name+': no sofa');
      if(fit.front<=0.5*F || Math.abs(fit.along)>fit.w/2) bad.push(name+' '+(Math.abs(fit.along)>fit.w/2 ? 'at a side of the sofa' : 'behind the sofa')+' ('+(fit.along/F).toFixed(1)+' ft along, '+(fit.front/F).toFixed(1)+' ft out)');
      else ok.push(name+' '+(fit.front/F).toFixed(1)+' ft in front'); });
    // space: a sofa with no centre table where the floor in front of it to its TV unit takes one (PD, 15 Nov 2026: "see if
    // there's space. That's what should determine the rule"): the gap from the sofa, the smallest centre table, the floor
    // kept in front of the TV unit (js/space_rules.js RULES.clear)
    if(x.space){ const C=(window.SPACE_RULES||{}).clear||{}, small=['hlf_coffee_small','coffeeRound'].map(k=>SKUS[k]).filter(Boolean).map(k=>Math.min(k.w,k.d)).sort((a,b)=>a-b)[0]||2;
      const need=(C.sofaToTable||1.5)+small+(C.inFrontOfTv||2.5), defOf=g=>MODULES[g.getAttr('modType')]||{};
      sofas.forEach(s=>{ const r=s.rotation()*Math.PI/180, sd=((SKUS[s.getAttr('skuId')]||{}).d||3)*F, w=(s.getAttr('wft')||(SKUS[s.getAttr('skuId')]||{}).w||6)*F;
        const loc=n=>{ const dx=n.x()-s.x(), dy=n.y()-s.y(); return { along:dx*Math.cos(r)+dy*Math.sin(r), front:-dx*Math.sin(r)+dy*Math.cos(r) }; };
        if(tables.some(t=>{ const p=loc(t); return p.front>0.5*F && Math.abs(p.along)<=w/2; })) return;
        const gaps=layer.find('.modular').filter(g=>roomOf(g)===roomOf(s) && /^tv/i.test((defOf(g).hl||{}).role||'')).map(g=>{ const p=loc(g); return Math.abs(p.along)<=w/2 ? (p.front-sd/2-(defOf(g).depthFt||1.3)*F/2)/F : -1; }).filter(v=>v>0).sort((a,b)=>a-b);
        if(gaps.length && gaps[0]>=need) bad.push(((SKUS[s.getAttr('skuId')]||{}).name||'the sofa').replace(/,.*$/, '')+': no centre table, with '+gaps[0].toFixed(1)+' ft in front of it to the TV unit (one needs '+need.toFixed(1)+' ft)'); }); }
    return { ok:!bad.length, found:bad.length ? bad.join('; ') : ok.length ? ok.join(', ') : 'no centre table (no floor in front of the sofa)' }; })`)(x),
  // the catalogue's wallpaper behind each bed, a different paper in each bedroom: on the wall and in the quote in a larger
  // home (quoted: true), a priced suggestion with the accent paint on the wall in a smaller one (case 21)
  bedPapers: (x) => run(`(x => { const beds=layer.find('.sku').filter(n=>!n.getAttr('prop') && typeof isBedSku==='function' && isBedSku(n.getAttr('skuId')) && roomOf(n)), bad=[], ids=[];
    beds.forEach(b=>{ const r=roomOf(b), a=r.getAttr('accent')||{}, sv=r.getAttr('services')||{}, op=r.getAttr('optServices')||{}, L=r.getAttr('roomLabel');
      const cut=sv.wallpaper===false;                                                    // the budget fit switched the room's wallpaper off (js/budget_fit.js)
      if(x.quoted){ if(a.wallpaper && a.hl && sv.wallpaper) ids.push(L+' '+a.hl); else if(cut && a.paint && !a.wallpaper) ids.push(L+' accent paint, the paper taken by the budget'); else bad.push(L+': no wallpaper in the quote'+(cut ? ', and no accent paint left' : '')); }
      // (a paper shown over the wall and only suggested is not in the quote: every other bedroom since 22 Nov 2026, PD "and
      // bedrooms too, paint or textured wallpaper")
      else { if(a.wallpaper && a.shown && !sv.wallpaper && op.wallpaper && a.hl) ids.push(L+' '+a.hl+' (shown, suggested)'); else if(a.wallpaper || sv.wallpaper) bad.push(L+': wallpaper in the quote of a smaller home'); else if(!(a.offer && a.offer.hl && op.wallpaper)) bad.push(L+': no wallpaper suggested'); else ids.push(L+' '+a.offer.hl+' (suggested)'); } });
    const p=ids.map(t=>t.split(' ').filter(w=>/^hls_wp/.test(w))[0]).filter(Boolean); if(new Set(p).size<p.length) bad.push('one paper in two bedrooms: '+ids.join(', '));
    return { ok:!bad.length && ids.length>0, found:bad.length ? bad.join('; ') : ids.join(', ') }; })`)(x),
  // a different bed in each bedroom (case 21: a theme names three lines, and a home of four bedrooms laid one in three)
  bedsDistinct: (x) => run(`(x => { const line=n=>String((((typeof SKU_META!=='undefined' && SKU_META[n.getAttr('skuId')]) || {}).hl || {}).code || n.getAttr('skuId')).replace(/-(K|Q|S)(-\\d+)?$/, '');
    const beds=layer.find('.sku').filter(n=>!n.getAttr('prop') && typeof isBedSku==='function' && isBedSku(n.getAttr('skuId')) && roomOf(n)), lines=beds.map(line), seen={};
    lines.forEach(l=>{ seen[l]=(seen[l]||0)+1; }); const rep=Object.entries(seen).filter(([, k])=>k>1);
    if(x.least && beds.length<x.least) return { ok:false, found:'only '+beds.length+' bed(s): the case no longer tests what it was made for' };
    return { ok:!rep.length, found:(rep.length ? 'repeated: '+rep.map(([l, k])=>l+' x'+k).join(', ')+'; ' : '')+beds.map(n=>roomOf(n).getAttr('roomLabel')+' '+line(n)).join(', ') }; })`)(x),
  // a run's end at the edge of its room where nothing walls it (a doorway, the open edge between two parts of one room)
  // shows, and takes its side panel, as at open floor (case 20: a wardrobe run ending at the open edge of a bedroom's door
  // strip had its loft's side panel and no side of its own)
  // a kitchen fitted as it is made (case 23, PD 15 Nov 2026 on Avalon Park D1: "Look at the gap between the wall cabinets
  // and the loft ... in the base cabinet on the right side of the hob unit, there seems to be some kind of gap"): the base
  // units, fillers and the wall row meet, a corner unit's front included (no 3 to 100 mm gap from a unit's end to the next
  // thing it faces), each wall filler hung level with its units, and a wardrobe run's end filler as high as its wardrobes
  kitchenFit: (x) => run(`(x => { const MM=FT/304.8, defOf=g=>MODULES[g.getAttr('modType')]||{}, hl=g=>defOf(g).hl||{}, bad=[], ok=[];
    // each piece's footprint, by its place, size and turn (its drawing on the plan is not it: a wall filler draws its face only)
    const box=g=>{ const w=(g.getAttr('wft')||defOf(g).wFt||0)*FT, d=(g.getAttr('dft')||defOf(g).depthFt||0)*FT, t=((Math.round(g.rotation())%180)+180)%180!==0, W=t ? d : w, H=t ? w : d; return { x:g.x()-W/2, y:g.y()-H/2, width:W, height:H }; };
    const mount=g=>(g.getAttr('mountFt')!=null ? g.getAttr('mountFt') : defOf(g).mountFt)||0, hft=g=>g.getAttr('hft')||defOf(g).heightFt||0;
    const gapsIn=(list, what)=>list.forEach(g=>{ const b=box(g), r=((Math.round(g.rotation())%180)+180)%180!==0;
      const strips=r ? [{ x:b.x+b.width*0.3, y:b.y-100*MM, width:b.width*0.4, height:100*MM, d:'lo' }, { x:b.x+b.width*0.3, y:b.y+b.height, width:b.width*0.4, height:100*MM, d:'hi' }]
                     : [{ x:b.x-100*MM, y:b.y+b.height*0.3, width:100*MM, height:b.height*0.4, d:'lo' }, { x:b.x+b.width, y:b.y+b.height*0.3, width:100*MM, height:b.height*0.4, d:'hi' }];
      strips.forEach(s=>{ let near=Infinity, by=null; list.forEach(o=>{ if(o===g) return; const c=box(o); if(c.x>=s.x+s.width || c.x+c.width<=s.x || c.y>=s.y+s.height || c.y+c.height<=s.y) return;
          const d=r ? (s.d==='lo' ? b.y-(c.y+c.height) : c.y-(b.y+b.height)) : (s.d==='lo' ? b.x-(c.x+c.width) : c.x-(b.x+b.width)); if(d>-2*MM && d<near){ near=d; by=o; } });
        // (the chimney's opening is left open beside the hood: PD, 6 Dec 2026, "the chimney should be left completely open")
        if(near>3*MM && near<100*MM && defOf(g).d2!=='chimney' && !(by && defOf(by).d2==='chimney')) bad.push(what+': a '+Math.round(near/MM)+' mm gap between '+(hl(g).code||defOf(g).n||g.getAttr('modType'))+' and '+(hl(by).code||defOf(by).n||by.getAttr('modType'))); }); });
    layer.find('.room').filter(r=>r.getAttr('rtype')==='kitchen').forEach(K=>{
      const mine=layer.find('.modular').filter(g=>roomOf(g)===K && defOf(g).hl && !defOf(g).closureOf);
      const base=mine.filter(g=>mount(g)<0.5 && /^(Base|Filler)$/.test(hl(g).group||'') || (mount(g)<0.5 && /^(golaFiller|kFiller)$/.test(hl(g).role||'')));
      const wall=mine.filter(g=>mount(g)>=1000/304.8 && mount(g)<2000/304.8 && (hl(g).group==='Wall' || hl(g).role==='kWallFiller')).concat(layer.find('.modular').filter(g=>roomOf(g)===K && defOf(g).d2==='chimney'));
      gapsIn(base, K.getAttr('roomLabel')+' base run'); gapsIn(wall, K.getAttr('roomLabel')+' wall row');
      if(x.show) bad.push('wall row: '+wall.map(g=>{ const b=box(g); return (hl(g).code||defOf(g).d2)+' '+Math.round((b.x-K.x())/MM)+'..'+Math.round((b.x+b.width-K.x())/MM)+' x '+Math.round((b.y-K.y())/MM)+'..'+Math.round((b.y+b.height-K.y())/MM)+' @'+Math.round(mount(g)*304.8); }).join(', '));
      mine.filter(g=>hl(g).role==='kWallFiller' && mount(g)>=1000/304.8).forEach(f=>{ const b=box(f), by=wall.filter(g=>g!==f && hl(g).group==='Wall' && (c=>Math.abs(c.x-(b.x+b.width))<3*MM || Math.abs(c.x+c.width-b.x)<3*MM || Math.abs(c.y-(b.y+b.height))<3*MM || Math.abs(c.y+c.height-b.y)<3*MM)(box(g)));
        by.forEach(g=>{ if(Math.abs(mount(g)-mount(f))*304.8>3) bad.push(K.getAttr('roomLabel')+': a wall filler hung at '+Math.round(mount(f)*304.8)+' mm beside '+hl(g).code+' at '+Math.round(mount(g)*304.8)); }); });
      ok.push(K.getAttr('roomLabel')+': '+base.length+' base pieces, '+wall.length+' in the wall row'); });
    layer.find('.modular').filter(g=>hl(g).role==='wardrobeFiller' && roomOf(g)).forEach(f=>{ const r=roomOf(f), b=box(f);
      const ws=layer.find('.modular').filter(g=>roomOf(g)===r && hl(g).group==='Wardrobe' && !/Filler$|Loft$|^loft|^wardrobeLoft|Panel$/.test(hl(g).role||'') && mount(g)<0.5 && (c=>Math.abs(c.x-(b.x+b.width))<5*MM || Math.abs(c.x+c.width-b.x)<5*MM || Math.abs(c.y-(b.y+b.height))<5*MM || Math.abs(c.y+c.height-b.y)<5*MM)(box(g)));
      if(ws.length && Math.abs(hft(f)-Math.max(...ws.map(hft)))*304.8>3) bad.push(r.getAttr('roomLabel')+': a wardrobe filler '+Math.round(hft(f)*304.8)+' mm high beside wardrobes '+Math.round(Math.max(...ws.map(hft))*304.8)+' mm high'); });
    return { ok:!bad.length && ok.length>0, found:bad.length ? bad.slice(0, 8).join('; ') : ok.join('; ')||'no kitchen' }; })`)(x),
  // the TV wall as a primary piece (case 23, PD 15 Nov 2026: "It needs to have cladding or a panel at the back. It needs to
  // have a floating or floor-mounted unit. It should essentially have some glass components and a nice television based on
  // the size available"): each living space's TV unit with a panel or cladding behind it as wide as it, glass on that wall,
  // and a TV of at least `inch` inches on it
  tvWall: (x) => run(`(x => { const F=FT, defOf=g=>MODULES[g.getAttr('modType')]||{}, hl=g=>defOf(g).hl||{}, SIDE={0:'T',180:'B',270:'L',90:'R'}, sideOf=g=>SIDE[((Math.round(g.rotation())%360)+360)%360];
    const along=(r, s, g)=>(s==='T'||s==='B') ? g.x()-r.x() : g.y()-r.y(), w=g=>(g.getAttr('wft')||defOf(g).wFt||0)*F, out=[], bad=[];
    layer.find('.modular').filter(g=>/^tv(Float|Hanging|Base|Console|Composite)/.test(hl(g).role||'') && roomOf(g)).forEach(u=>{ const r=roomOf(u), s=sideOf(u), c=along(r, s, u), where=r.getAttr('roomLabel');
      const same=layer.find('.modular').filter(g=>roomOf(g)===r && sideOf(g)===s && g!==u);
      // the panels behind it end to end (a feature wall's backdrop is two or three made-to-measure panels side by side)
      const pans=same.filter(g=>/Panel$|^wallPanel|^flutedPanel/.test(hl(g).role||'')).map(g=>({ g, a:along(r, s, g)-w(g)/2, b:along(r, s, g)+w(g)/2 })).sort((p,q)=>p.a-q.a);
      let reach=c-w(u)/2+30/304.8*F; const used=[]; for(const x of pans) if(x.a<=reach+30/304.8*F && x.b>reach){ reach=x.b; used.push(x.g); }
      const back=reach>=c+w(u)/2-30/304.8*F ? used : [];
      const glass=same.filter(g=>Math.abs(along(r, s, g)-c)<w(u)/2+4*F && /AGS|WGS|GS\\b|GS-|glass/i.test((hl(g).code||'')+' '+(hl(g).role||'')+' '+(defOf(g).n||'')));
      const tv=layer.find('.sku').find(n=>!n.getAttr('prop') && /^(tv|hlf_tv)/.test(n.getAttr('skuId')||'') && Math.hypot(n.x()-u.x(), n.y()-u.y())<w(u)/2+F), inch=tv ? +((((SKUS[tv.getAttr('skuId')]||{}).name||'').match(/(\\d+)-inch/)||[])[1]||0) : 0;
      if(!back.length) bad.push(where+': no panel or cladding as wide as the TV unit behind it');
      // (or, on a feature wall, its fluted strip beside the backdrop: the wall's second texture, as in PD's photos of 22 Nov 2026)
      const strip=same.some(g=>(hl(g).role||'')==='flutedPanel' && /^fl:/.test(g.getAttr('finish')||'') && Math.abs(along(r, s, g)-c)<w(u)/2+4*F);
      // (glass only where it can stand beside the unit: PD, 22 Nov 2026, "leave the glass out if it can't stand beside";
      // a wall with under 500 mm clear beside the unit, or another unit standing there, has none)
      const lc=typeof longestClearOnSide==='function' ? longestClearOnSide(r, s) : null, gw=500/304.8*F;
      const free=[[c-w(u)/2-gw, c-w(u)/2], [c+w(u)/2, c+w(u)/2+gw]].some(([p, q])=>(!lc || (p>=lc[0] && q<=lc[1])) && !same.some(g=>!/Panel$|^wallPanel|^flutedPanel/.test(hl(g).role||'') && (defOf(g).mountFt||0)<6 && along(r, s, g)-w(g)/2<q-1 && along(r, s, g)+w(g)/2>p+1));
      if(!glass.length && !strip && free) bad.push(where+': no glass on the TV wall');
      if(!tv || inch<(x.inch||43)) bad.push(where+': '+(tv ? 'a '+inch+'-inch TV' : 'no TV')+' (at least '+(x.inch||43)+' wanted)');
      out.push(where+': '+hl(u).code+', '+back.map(g=>hl(g).code).join('+')+', glass '+glass.map(g=>hl(g).code).join('+')+', '+inch+'-inch'); });
    return { ok:!bad.length && out.length>0, found:bad.length ? bad.join('; ') : out.join('; ')||'no TV unit' }; })`)(x),
  // the living laid round its TV (case 24, PD 16 Nov 2026 on Eaton Park A2a: "If we have placed the TV unit on a wall, the
  // sofa should be in front of it, and the table should be separate"): in each living space with a TV unit and a sofa, the
  // TV unit across from the sofa (its middle within the sofa's length, give or take 1.5 ft), no dining set between them,
  // and every piece of the TV wall under 4 ft high 2.5 ft clear of the dining set (as a crockery unit keeps)
  livingLayout: (x) => run(`(x => { const F=FT, defOf=g=>MODULES[g.getAttr('modType')]||{}, hl=g=>defOf(g).hl||{}, SIDE={0:'T',180:'B',270:'L',90:'R'}, sideOf=g=>SIDE[((Math.round(g.rotation())%360)+360)%360];
    const box=n=>{ const b=n.getClientRect({ relativeTo:layer }); return { x:b.x, y:b.y, w:b.width, h:b.height }; }, gap=(a, b)=>Math.max(0, a.x-(b.x+b.w), b.x-(a.x+a.w), a.y-(b.y+b.h), b.y-(a.y+a.h));
    const meets=(a, b)=>a.x<b.x+b.w-1 && a.x+a.w>b.x+1 && a.y<b.y+b.h-1 && a.y+a.h>b.y+1, nm=n=>(n.getAttr('skuId')||'')+' '+((SKUS[n.getAttr('skuId')]||{}).name||'');
    const out=[], bad=[];
    layer.find('.modular').filter(g=>/^tv(Float|Hanging|Base|Console|Composite)/.test(hl(g).role||'') && roomOf(g) && /living|dining/.test(roomOf(g).getAttr('rtype')||'')).forEach(u=>{
      const r=roomOf(u), s=sideOf(u), vert=s==='L'||s==='R', ub=box(u), where=r.getAttr('roomLabel'), mid=b=>vert ? b.y+b.h/2 : b.x+b.w/2, len=b=>vert ? b.h : b.w;
      const pieces=layer.find('.sku').filter(n=>!n.getAttr('prop') && roomOf(n)===r);
      const sofa=pieces.filter(n=>/sofa|sectional/i.test(nm(n)) && !/bed/i.test(n.getAttr('skuId')||'')).map(n=>({ n, b:box(n) })).filter(o=>len(o.b)>=(vert ? o.b.w : o.b.h))
        .sort((p, q)=>Math.abs(mid(p.b)-mid(ub))-Math.abs(mid(q.b)-mid(ub)))[0];
      if(!sofa){ out.push(where+': no sofa across'); return; }
      const off=Math.abs(mid(sofa.b)-mid(ub)), tol=Math.max(0, (len(sofa.b)-len(ub))/2)+1.5*F;
      if(off>tol+1) bad.push(where+': the TV unit '+(off/F).toFixed(1)+' ft off the middle of the sofa (at most '+(tol/F).toFixed(1)+')');
      // the floor between the TV wall and the sofa's front, as long as the TV unit
      const lane=s==='L' ? { x:ub.x, y:ub.y, w:sofa.b.x-ub.x, h:ub.h } : s==='R' ? { x:sofa.b.x+sofa.b.w, y:ub.y, w:ub.x+ub.w-sofa.b.x-sofa.b.w, h:ub.h }
        : s==='T' ? { x:ub.x, y:ub.y, w:ub.w, h:sofa.b.y-ub.y } : { x:ub.x, y:sofa.b.y+sofa.b.h, w:ub.w, h:ub.y+ub.h-sofa.b.y-sofa.b.h };
      const din=pieces.filter(n=>/dining|_din_|din_\\d/i.test(nm(n))).map(box);
      if(din.some(d=>lane.w>0 && lane.h>0 && meets(d, lane))) bad.push(where+': the dining set between the TV and the sofa');
      const wall=layer.find('.modular').filter(g=>roomOf(g)===r && sideOf(g)===s && (defOf(g).mountFt||0)<4 && !/Panel$|^wallPanel|^flutedPanel|^wallTrim|^dado/.test(hl(g).role||'') && Math.abs(mid(box(g))-mid(ub))<len(ub)/2+len(box(g))/2+4*F);
      wall.forEach(g=>din.forEach(d=>{ const e=gap(box(g), d); if(e<2.5*F-1) bad.push(where+': '+(hl(g).code||'a unit')+' on the TV wall '+(e/F).toFixed(1)+' ft from the dining set'); }));
      out.push(where+': '+hl(u).code+' '+(off/F).toFixed(1)+' ft off the middle of the sofa'+(din.length ? ', dining '+Math.min(...din.map(d=>gap(ub, d)/F)).toFixed(1)+' ft from it' : ''));
    });
    return { ok:!bad.length && out.length>0, found:bad.length ? bad.join('; ') : out.join('; ')||'no TV unit' }; })`)(x),
  // a kitchen that works (case 23, PD 15 Nov 2026: "in the kitchens, you're not placing any microwaves or other appliances"):
  // a microwave, a water purifier and a small appliance for how they cook, from the catalogue, as suggestions
  kitchenAppliances: (x) => run(`(x => { const out=[], miss=[];
    layer.find('.room').filter(r=>r.getAttr('rtype')==='kitchen').forEach(K=>{ const names=layer.find('.sku').filter(n=>roomOf(n)===K && !n.getAttr('prop')).map(n=>String((SKUS[n.getAttr('skuId')]||{}).name||''));
      [['a microwave', /microwave/i], ['a water purifier', /purifier/i], ['a small appliance', /kettle|oven toaster|\\botg\\b|air fryer/i]].forEach(([k, re])=>{ const n=names.find(t=>re.test(t)); if(n) out.push(n.replace(/\\s*\\(.*$/, '')); else miss.push(K.getAttr('roomLabel')+': no '+k.replace(/^an? /, '')); }); });
    return { ok:!miss.length && out.length>0, found:miss.length ? miss.join('; ') : out.join('; ')||'no kitchen' }; })`)(x),
  // the kitchen's wall row and lofts continuous over the counter, and never past it (case 26, PD 21 Nov 2026 on Aston Park E7:
  // "The entire cabinetry, wall cabinets at the top, should be continuous, right, just like the base units"; a filler and the
  // loft's side panel hung past the base units into the fridge): along each wall with a counter, what stands at wall-unit
  // height (wall units, fillers, the chimney, a corner unit's return) and at loft height leaves no gap over 25 mm between
  // two of its pieces over the counter, and nothing at either height stands past the counter or over the fridge
  wallRow: (x) => run(`(x => { const MM=FT/304.8, defOf=g=>MODULES[g.getAttr('modType')]||{}, bad=[], ok=[], tol=25*MM, D=300*MM;
    const mount=g=>Math.round((defOf(g).mountFt||0)*304.8), name=g=>((defOf(g).hl||{}).code)||defOf(g).n||g.getAttr('modType');
    layer.find('.room').filter(r=>r.getAttr('rtype')==='kitchen').forEach(K=>{ const X=K.x(), Y=K.y(), W=K.width(), H=K.height();
      const foot=g=>{ const w=(g.getAttr('wft')||defOf(g).wFt||0)*FT, d=(g.getAttr('dft')||defOf(g).depthFt||0)*FT, t=((Math.round(g.rotation())%180)+180)%180!==0, W=t ? d : w, H=t ? w : d; return { x:g.x()-W/2, y:g.y()-H/2, width:W, height:H }; };
      const along=(s, g)=>{ const b=g.hasName && g.hasName('sku') ? g.getClientRect({ relativeTo:layer }) : foot(g), near=s==='T' ? b.y<Y+D : s==='B' ? b.y+b.height>Y+H-D : s==='L' ? b.x<X+D : b.x+b.width>X+W-D;
        return !near ? null : (s==='T'||s==='B') ? [b.x-X, b.x+b.width-X] : [b.y-Y, b.y+b.height-Y]; };
      const mods=layer.find('.modular').filter(g=>roomOf(g)===K), fridge=layer.find('.sku').filter(n=>roomOf(n)===K && n.getAttr('fridgeBay'));
      ['T','R','B','L'].forEach(s=>{ const cs=mods.filter(g=>g.getAttr('modType')==='hlCounter').map(g=>along(s, g)).filter(Boolean).sort((p,q)=>p[0]-q[0]), merged=[];
        cs.forEach(([a,b])=>{ const l=merged[merged.length-1]; if(l && a<=l[1]+30*MM) l[1]=Math.max(l[1], b); else merged.push([a,b]); }); if(!merged.length) return;
        [['wall units', g=>mount(g)>=1200 && mount(g)<=1900], ['lofts', g=>mount(g)>=1900 && mount(g)<2400 && !/^loftBase/.test((defOf(g).hl||{}).role||'')]].forEach(([what, at])=>{
          const row=mods.filter(at).map(g=>({ g, iv:along(s, g) })).filter(x=>x.iv).sort((p,q)=>p.iv[0]-q.iv[0]); if(!row.length) return;
          let end=-Infinity, last=null, n=0;
          // (nothing over the hood: the chimney's opening is left open to the ceiling, PD 6 Dec 2026)
          const hoods=mods.filter(g=>defOf(g).d2==='chimney').map(g=>along(s, g)).filter(Boolean), overHood=(p, q)=>hoods.some(([a,b])=>p>=a-100*MM && q<=b+100*MM);
          row.forEach(x=>{ if(last && x.iv[0]-end>tol && merged.some(([a,b])=>end>=a-30*MM && x.iv[0]<=b+30*MM) && !(what==='lofts' && overHood(end, x.iv[0]))) bad.push(K.getAttr('roomLabel')+' '+s+' '+what+': '+Math.round((x.iv[0]-end)/MM)+' mm open between '+name(last)+' and '+name(x.g));
            if(x.iv[1]>end){ end=x.iv[1]; last=x.g; } n++; });
          row.forEach(x=>{ if(!merged.some(([a,b])=>x.iv[0]>=a-30*MM && x.iv[1]<=b+30*MM)) bad.push(K.getAttr('roomLabel')+' '+s+' '+what+': '+name(x.g)+' past the counter');
            const b=foot(x.g); fridge.forEach(f=>{ const c=f.getClientRect({ relativeTo:layer }); if(Math.min(b.x+b.width, c.x+c.width)-Math.max(b.x, c.x)>5*MM && Math.min(b.y+b.height, c.y+c.height)-Math.max(b.y, c.y)>5*MM) bad.push(K.getAttr('roomLabel')+' '+s+' '+what+': '+name(x.g)+' over the fridge'); }); });
          ok.push(s+' '+what+' ('+n+')'); }); }); });
    return { ok:!bad.length && ok.length>0, found:bad.length ? [...new Set(bad)].join('; ') : 'continuous over the counter: '+ok.join(', ')||'no kitchen' }; })`)(x),
  // the living room as one set (PD, 21 Nov 2026, Aston Park E7): a themed home's sofa in one of its theme's fabrics, an easy
  // chair beside it in the same fabric (or the nearest colour where none of its fabric fits)
  livingSet: (x) => run(`(x => { const s=(typeof currentCustomer!=='undefined' && currentCustomer && currentCustomer.signals)||{}, t=window.SCLivingThemes && SCLivingThemes.theme(s.theme), L=t && t.living;
    if(!L) return { ok:false, found:'no theme with a living palette' };
    const meta=n=>((typeof SKU_META!=='undefined' && SKU_META[n.getAttr('skuId')])||{}).hl||{}, liv=layer.find('.sku').filter(n=>!n.getAttr('prop') && roomOf(n) && ['living','dining'].includes(roomOf(n).getAttr('rtype')));
    const sofa=liv.map(meta).find(m=>/sofas/.test(m.category||'') && m.line && m.line.config!=='1s'); if(!sofa) return { ok:false, found:'no sofa from SKU Creator V2 in the living' };
    const bad=[]; if(!sofa.fabric || !L.fabrics.includes(sofa.fabric.id)) bad.push('the sofa ('+sofa.name+') in a fabric not the theme\\'s');
    const chair=liv.map(meta).find(m=>(/sofas/.test(m.category||'') && m.line && m.line.config==='1s') || /chairs/.test(m.category||'') && !/office|dining/i.test(m.name||''));
    if(chair && chair.fabric && sofa.fabric && chair.fabric.id!==sofa.fabric.id) bad.push('the easy chair ('+chair.name+') in another fabric');
    if(chair && !chair.fabric && /terracotta|lounge chair, walnut/i.test(chair.name||'') && !/rust|tabasco|cedar|camel/i.test(sofa.fabric.id)) bad.push('the stock lounge chair beside a '+sofa.fabric.name+' sofa');
    return { ok:!bad.length, found:bad.length ? bad.join('; ') : sofa.name+(chair ? ', '+chair.name : '') }; })`)(x),
  // the kitchen's appliances apart (PD, 21 Nov 2026, Aston Park E7: "why are the water purifier and the oven merging into each
  // other?"): no two pieces in the kitchen overlap in plan and in height
  appliancesApart: (x) => run(`(x => { const bad=[], MM=FT/304.8;
    layer.find('.room').filter(r=>r.getAttr('rtype')==='kitchen').forEach(K=>{ const L=layer.find('.sku').filter(n=>roomOf(n)===K && !n.getAttr('prop') && !n.getAttr('fridgeBay') && !n.getAttr('housedIn'))
        .map(n=>{ const b=n.getClientRect({ relativeTo:layer }), S=SKUS[n.getAttr('skuId')]||{}, m=+n.getAttr('mountFt')||0; return { n:String(S.name||n.getAttr('skuId')).replace(/\\s*\\(.*$/, ''), b, z0:m, z1:m+(+S.h||0) }; });
      L.forEach((p,i)=>L.slice(i+1).forEach(q=>{ const ox=Math.min(p.b.x+p.b.width, q.b.x+q.b.width)-Math.max(p.b.x, q.b.x), oy=Math.min(p.b.y+p.b.height, q.b.y+q.b.height)-Math.max(p.b.y, q.b.y), oz=Math.min(p.z1, q.z1)-Math.max(p.z0, q.z0);
        if(ox>10*MM && oy>10*MM && oz>0.03) bad.push(p.n+' and '+q.n); })); });
    return { ok:!bad.length, found:bad.length ? 'overlapping: '+bad.join('; ') : 'apart' }; })`)(x),
  // the sink under the kitchen's window and the hob on another run, on solid wall (case 28, PD 11 Dec 2026, Meridian Park d2:
  // "the sink should be in front of the window generally. That is what we do, and the hob is to the other side")
  // the kitchen's loft row closed over each wall filler (case 43, PD 12 Dec 2026: "in the loft, there is no filler, while it
  // is there in the wall unit"): a wall filler with a loft box beside it on the wall row's top has a filler over it at the
  // loft's height, as wide as it (within 3 mm)
  loftFillers: (x) => run(`(x => { const MM=FT/304.8, defOf=g=>MODULES[g.getAttr('modType')]||{}, role=g=>(defOf(g).hl||{}).role||'', bad=[], ok=[];
    const mount=g=>(defOf(g).mountFt||0)*304.8, top=g=>((defOf(g).mountFt||0)+(g.getAttr('hft')||defOf(g).heightFt||0))*304.8;
    const ext=g=>{ const b=g.getClientRect({ relativeTo:layer }), s=modSide(g); return (s==='T'||s==='B') ? [b.x, b.x+b.width] : [b.y, b.y+b.height]; };
    const box=g=>window.HL_KITCHEN_LOFT_BOX ? HL_KITCHEN_LOFT_BOX(g) : false;
    layer.find('.room').filter(r=>r.getAttr('rtype')==='kitchen').forEach(K=>{ const lab=K.getAttr('roomLabel'), mine=layer.find('.modular').filter(g=>roomOf(g)===K);
      mine.filter(f=>/WallFiller$/.test(role(f)) && mount(f)>=1200 && mount(f)<1900).forEach(f=>{ const s=modSide(f), [a,b]=ext(f);
        const loft=mine.find(l=>box(l) && modSide(l)===s && Math.abs(mount(l)-top(f))<=30 && (Math.abs(ext(l)[1]-a)<=3*MM || Math.abs(ext(l)[0]-b)<=3*MM)); if(!loft) return;
        const over=mine.find(q=>q!==f && /WallFiller$/.test(role(q)) && modSide(q)===s && mount(q)>=1900 && Math.abs(ext(q)[0]-a)<=3*MM && Math.abs(ext(q)[1]-b)<=3*MM);
        const where=lab+' wall '+s+' at '+Math.round(a/MM)+' mm';
        if(over) ok.push(where); else bad.push('no filler in the loft row over the wall filler, '+where); }); });
    return { ok:!bad.length && ok.length>0, found:bad.length ? bad.join('; ') : ok.length ? 'a loft-row filler over each wall filler: '+ok.join(', ') : 'no wall filler beside a loft' }; })`)(x),
  sinkWindow: (x) => run(`(x => { const F=FT, defOf=g=>MODULES[g.getAttr('modType')]||{}, bad=[], ok=[];
    const along=(g, R)=>{ const s=modSide(g); return (s==='T'||s==='B') ? g.x()-R.x() : g.y()-R.y(); };
    layer.find('.room').filter(r=>r.getAttr('rtype')==='kitchen').forEach(K=>{ const lab=K.getAttr('roomLabel');
      const wins=(K.openings||[]).filter(o=>o.getAttr('openType')==='window').map(o=>({ side:o.getAttr('side'), a:o.getAttr('off')-o.getAttr('wpx')/2, b:o.getAttr('off')+o.getAttr('wpx')/2 }));
      const mine=layer.find('.modular').filter(g=>roomOf(g)===K), sink=mine.find(g=>defOf(g).d2==='sink'), hob=mine.find(g=>defOf(g).d2==='hob');
      if(!wins.length){ ok.push(lab+': no window'); return; }
      if(!sink || !hob){ bad.push(lab+': '+(!sink ? 'no sink' : 'no hob')); return; }
      const under=(g)=>{ const s=modSide(g), c=along(g, K); return wins.some(w=>w.side===s && c>=w.a-0.25*F && c<=w.b+0.25*F); };
      if(!under(sink)) bad.push(lab+': the sink on wall '+modSide(sink)+' at '+(along(sink, K)/F).toFixed(1)+' ft, not under a window ('+wins.map(w=>w.side+' '+(w.a/F).toFixed(1)+'-'+(w.b/F).toFixed(1)).join(', ')+')');
      if(under(hob)) bad.push(lab+': the hob under a window on wall '+modSide(hob));
      if(x.otherRun && modSide(hob)===modSide(sink)) bad.push(lab+': the hob on the same run as the sink (wall '+modSide(sink)+')');
      if(!bad.length) ok.push(lab+': the sink under the window on wall '+modSide(sink)+', the hob on wall '+modSide(hob)); });
    return { ok:!bad.length && ok.length>0, found:bad.length ? bad.join('; ') : ok.join('; ')||'no kitchen' }; })`)(x),
  // a bedroom wall with wardrobes has them across it, with a loft over each (case 28, PD 11 Dec 2026: "on a given wall, we
  // should either have a wardrobe or not ... place wardrobes, like the top wall units, across the wall wherever space is
  // available. If placing a loft, we should do that also across"): no stretch of that wall clear of doors, their swings and
  // windows is left open for `openMm` or more, and the lofts run as wide as the wardrobes under them
  wardrobesAcross: (x) => run(`(x => { const F=FT, MM=F/304.8, defOf=g=>MODULES[g.getAttr('modType')]||{}, hl=g=>defOf(g).hl||{}, bad=[], ok=[];
    const mount=g=>(g.getAttr('mountFt')!=null ? g.getAttr('mountFt') : defOf(g).mountFt)||0, wOf=g=>(g.getAttr('wft')||defOf(g).wFt||0)*F;
    const along=(g, R)=>{ const s=modSide(g); return (s==='T'||s==='B') ? g.x()-R.x() : g.y()-R.y(); };
    const isLoft=g=>/loft/i.test((hl(g).role||'')+' '+(hl(g).group||'')) || /^LF-/.test(hl(g).code||'');
    layer.find('.room').filter(r=>/^(bed|dress)$/.test(r.getAttr('rtype')||'') && (!x.of || x.of.includes(r.getAttr('roomLabel')))).forEach(R=>{ const lab=R.getAttr('roomLabel');
      const ward=layer.find('.modular').filter(g=>roomOf(g)===R && hl(g).group==='Wardrobe' && !isLoft(g) && mount(g)<0.5);
      [...new Set(ward.map(g=>modSide(g)))].forEach(s=>{ const on=ward.filter(g=>modSide(g)===s), spans=on.map(g=>[along(g, R)-wOf(g)/2, along(g, R)+wOf(g)/2]).sort((p,q)=>p[0]-q[0]);
        const L=(s==='T'||s==='B') ? R.width() : R.height(), inset=WALL_PX+2, m=8, occ=openingSpans(R, s).concat(swingSpansOnSide(R, s, 2.3*F)).map(([a,b])=>[a-m, b+m]).sort((p,q)=>p[0]-q[0]);
        const clear=[]; let cur=inset; occ.forEach(([a,b])=>{ if(a>cur) clear.push([cur, Math.min(a, L-inset)]); cur=Math.max(cur, b); }); if(cur<L-inset) clear.push([cur, L-inset]);
        clear.forEach(([a,b])=>{ let p=a; spans.forEach(([u,v])=>{ if(v<=a || u>=b) return; if(u-p>=(x.openMm||600)*MM) bad.push(lab+' wall '+s+': '+Math.round((u-p)/MM)+' mm left open at '+(p/F).toFixed(1)+' ft'); p=Math.max(p, v); });
          if(b-p>=(x.openMm||600)*MM) bad.push(lab+' wall '+s+': '+Math.round((b-p)/MM)+' mm left open at '+(p/F).toFixed(1)+' ft'); });
        const body=on.filter(g=>!/Filler$|Panel$/.test(hl(g).role||'')).reduce((t,g)=>t+wOf(g),0), lofts=layer.find('.modular').filter(g=>roomOf(g)===R && isLoft(g) && modSide(g)===s && !/Filler$|Panel$|side/i.test(hl(g).role||'')).reduce((t,g)=>t+wOf(g),0);
        if(x.lofts && lofts<body-60*MM) bad.push(lab+' wall '+s+': lofts '+Math.round(lofts/MM)+' mm over '+Math.round(body/MM)+' mm of wardrobe');
        ok.push(lab+' wall '+s+': '+Math.round(body/MM)+' mm of wardrobe'+(x.lofts ? ', '+Math.round(lofts/MM)+' mm of loft' : '')); }); });
    return { ok:!bad.length && ok.length>0, found:bad.length ? bad.slice(0, 8).join('; ') : ok.join('; ')||'no wardrobe' }; })`)(x),
  openEdges: (x) => run(`(x => { const defOf=g=>MODULES[g.getAttr('modType')]||{}, hl=g=>defOf(g).hl||{}, F=FT, out=[], bad=[];
    layer.find('.modular').filter(g=>roomOf(g) && /^(Wardrobe|Base|Tall)$/.test(hl(g).group||'') && (defOf(g).mountFt||0)<0.5 && !/Loft$|^wardrobeLoft|^loft/.test(hl(g).role||'')).forEach(g=>{
      const r=roomOf(g), turned=(Math.round(g.rotation())%180)!==0, w=(g.getAttr('wft')||defOf(g).wFt||0)*F, half=w/2, ax=Math.cos(g.rotation()*Math.PI/180), ay=Math.sin(g.rotation()*Math.PI/180);
      [-1, 1].forEach(sd=>{ const ex=g.x()+ax*sd*half, ey=g.y()+ay*sd*half;
        const k=(typeof WALL_HALF==='number' ? WALL_HALF : 3)+0.1*F;                    // a unit stands half a wall in from its room's edge
        const side=!turned ? (Math.abs(ex-r.x())<k ? 'L' : Math.abs(ex-(r.x()+r.width()))<k ? 'R' : null) : (Math.abs(ey-r.y())<k ? 'T' : Math.abs(ey-(r.y()+r.height()))<k ? 'B' : null);
        if(!side) return; const p=(side==='L'||side==='R') ? g.y()-r.y() : g.x()-r.x();
        const gap=(r.openings||[]).some(o=>o.getAttr('side')===side && o.getAttr('openType')==='door' && Math.abs(p-o.getAttr('off'))<=o.getAttr('wpx')/2);
        if(!gap) return; const e=HL_OPEN_ENDS(g), open=e[sd<0 ? 'lo' : 'hi'], where=hl(g).code+' in '+r.getAttr('roomLabel')+' at its '+side+' edge';
        if(!open || !(+g.getAttr('sides')||0)) bad.push(where+(open ? ': open, no side panel priced' : ': read as a wall')); else out.push(where); }); });
    if(x.least && out.length+bad.length<x.least) return { ok:false, found:'only '+(out.length+bad.length)+' run end(s) at an open edge: the case no longer tests what it was made for' };
    return { ok:!bad.length, found:bad.length ? bad.join('; ') : out.length ? 'open, each with its side panel: '+out.join(', ') : 'no run ends at an open edge' }; })`)(x),
}

let total = 0, failed = 0
const say = (s) => process.stdout.write(s + '\n')
say(`Design cases: ${cases.length}, against catalogue release ${run('(HL_CATALOGUE.release||{}).id||null')}`)
// CASES_ONLY=id,id: only those cases (a check while working on them; the release gate runs them all)
const ONLY = process.env.CASES_ONLY ? process.env.CASES_ONLY.split(',') : null
for (const c of cases) {
  if (ONLY && !ONLY.includes(c.id)) continue
  for (const who of c.for || ['baseline']) {
    try {
      await engineFor(c)
      await design(c.plan, who)
      const whoName = typeof who === 'object' ? who.id : who
      for (const st of c.do || []) for (const [k, s] of Object.entries(st)) { const err = STEPS[k] ? STEPS[k](s) : `no step ${k}`; if (err) throw new Error(err) }
      E.settle()
      for (const x of c.expect) {
        const [k, v] = Object.entries(x).find(([k]) => CHECKS[k]) || []
        const r = k ? CHECKS[k](v) : { ok: false, found: 'no check for this expectation' }
        total++; if (!r.ok) failed++
        say(`  ${r.ok ? 'holds' : 'FAILS'}  case ${c.n} ${c.id} / ${typeof who === 'object' ? who.id : who}: ${x.say}${r.ok ? '' : `; found ${r.found}`}`)
      }
    } catch (e) { total++; failed++; say(`  FAILS  case ${c.n} ${c.id} / ${typeof who === 'object' ? who.id : who}: could not be designed: ${String(e.message || e).slice(0, 200)}`) }
  }
}
say(failed ? `${failed} of ${total} expectations no longer hold.` : `All ${total} expectations hold.`)
process.exit(failed ? 1 : 0)

/* ===================== js/v3_sofas.js: SKU Creator V3's sofas, each living room's default pieces =====================
   PD, 15 Dec 2026: "The SKU creator had worked on some three or four very lovely and very well-done sofas ... get them into
   SpaceCraft so that we can place that as default props". V3's loop L1 built four store sofas at the size each is sold at;
   three are released (data/v3_sofas.js and data/v3/sofas/, from SKU Creator V3's scripts/spacecraft-sofas.mjs; the
   Cassidy is out, its quilted arms). On Catalogue V3 they take the living room's roles:
     - the Martha (3 seater, 1,790 mm): the sofa (role sofa, w_sofa3), in every living room and every living theme
     - the Capria (3 seater, 2,440 mm): the sofa in a big living room (role sofaPremium, w_sectional; js/hl_reveal.js picks
       it where the room is 12 ft or more across)
     - the Verdant (single seater): the accent chair (role accentChair), in every theme too
   PD's call (15 Dec 2026, "styling for two"): the Verdant is sold, quoted at its HomeLane Store price; the Capria and the
   Martha are discontinued in the store (SKU Creator release 52) and have no price, so they are styling only: drawn, never in
   the quote and never among the suggestions, and they can't be put in the quote.
   Load order: data/v2's catalogue, then data/v3_sofas.js and this file (into HL_CATALOGUE.furniture, before
   js/hl_catalogue.js reads it), then SCV3Sofas.after() once js/hl_catalogue.js has made the pieces. ?sofas=v2 leaves them out. */
(function(){
  'use strict';
  const V=window.V3_SOFAS, cat=window.HL_CATALOGUE;
  const off=/[?&]sofas=v2\b/.test(location.search);
  if(off || !V || !Array.isArray(V.sofas) || window.SC_CATALOGUE_PICK!=='v3' || !cat || !Array.isArray(cat.furniture)){ window.SCV3Sofas={ on:false, after(){} }; return; }
  const codes=new Set(V.sofas.map(s=>s.code));
  // the same store code once only (the Verdant is in V2's export too): V3's model wins
  cat.furniture=cat.furniture.filter(f=>!codes.has(f.code));
  // V3 only (PD, 15 Dec 2026: "Just disconnect V2 completely. Any piece that's missing, we'll rebuild in V3 ... in the sofa
  // options, I should see only the three or four sofas that are actually coming to V3"): every V1 and V2 piece of loose
  // furniture is closed to new designs and offered nowhere (the library, Replace, the chat); a first design or a theme lays it
  // and js/to_v3.js takes it out at once, as Make it V3 does on a saved home. A saved home opens with the pieces it has, so
  // nothing is lost by opening it. The TV stays (an
  // appliance, not furniture). ?furniture=v2 offers them again
  const keepV2=/[?&]furniture=v2\b/.test(location.search), isTv=f=>/^tv/.test(f.role||'') || /tv|television/i.test(f.category||'') || /\bTV\b|television/i.test(f.name||'');
  // beds stay until V3 builds its own (PD, 15 Dec 2026: "It didn't place beds in the bedrooms"): every bedroom's first piece
  // (the baseline rules), so V2's beds stand in, said as V2's
  const isBed=f=>/^bed/.test(f.role||'') || /furniture\.beds/.test(f.category||'');
  const v3Bed=!!(window.V3_PIECES && (V3_PIECES.pieces||[]).some(p=>p.role==='bed'));     // V3's own queen bed (loop L2): V2's beds close again
  if(!keepV2) cat.furniture.forEach(f=>{ if(isTv(f) || (isBed(f) && !v3Bed)) return; f.closed=true; f.notV3=true; f.closed_because=f.closed_because || 'not V3'; });   // its id kept, so a saved home still finds it
  V.sofas.forEach(s=>{
    cat.furniture.forEach(f=>{ if(f.role===s.role) f.role=null; });           // the piece that had the role stays, as itself
    cat.furniture.push({ id:'v3s_'+s.key, code:s.code, name:s.name, category:'furniture.sofas', role:s.role, live:!!s.sold, price:s.sold ? s.price : 0,
      price_basis:s.sold ? s.why : null, w_mm:s.w_mm, d_mm:s.d_mm, h_mm:s.h_mm, rot_y:0, model:'v3', source:'v3', glb_url:s.glb_url, glb_kb:s.glb_kb,
      styling:!s.sold, v3sofa:s.key });
  });
  // SKU Creator V3's loop L2 (PD, 15 Dec 2026: "quickly get at least one type of very nicely light-coloured queen bed in V3,
  // as well as a glass dining table in V3"): the Ivy queen bed in every bedroom's bed roles (bed and bedPremium), the Clara
  // glass dining sets in the dining roles (2, 4 and 6 seats); styling only, drawn and never quoted, until V3 prices them
  // (data/v3_pieces.js, from SKU Creator V3's scripts/spacecraft-pieces.mjs)
  const PCAT={ bed:'furniture.beds', dining:'furniture.dining-tables' };
  const pieces=((window.V3_PIECES||{}).pieces||[]).flatMap(p=>p.role==='bed' ? [p, Object.assign({}, p, { role:'bedPremium', key:p.key+'-premium' })] : [p]);
  pieces.forEach(p=>{
    cat.furniture.forEach(f=>{ if(f.role===p.role) f.role=null; });
    cat.furniture.push({ id:'v3p_'+p.key, code:p.role==='bedPremium' ? p.code+'-P' : p.code, name:p.name, category:PCAT[p.kind], role:p.role, live:false, price:0, price_basis:null,
      w_mm:p.w_mm, d_mm:p.d_mm, h_mm:p.h_mm, rot_y:0, model:'v3', source:'v3', glb_url:p.glb_url, glb_kb:p.glb_kb, styling:true, v3piece:p.key });
  });
  V.sofas=V.sofas.concat(pieces.map(p=>Object.assign({}, p, { sold:false, price:0 })));      // placed, styled and kept out of the quote as the sofas are
  const by=role=>V.sofas.find(s=>s.role===role);
  const idOf=s=>(window.HL_FURNITURE_IDS||{})[s.role] || (s.kind ? 'v3p_' : 'v3s_')+s.key;
  const styling=id=>!!(typeof SKU_META!=='undefined' && SKU_META[id] && SKU_META[id].styling);

  function after(){
    if(typeof SKU_META==='undefined') return;
    V.sofas.forEach(s=>{ const id=idOf(s), m=SKU_META[id]; if(!m) return;
      if(s.sold){ m.p=s.price; if(window.LOOSE_MATERIAL) LOOSE_MATERIAL[id]=`${s.name} · SKU Creator V3's model · priced as ${s.why}`; return; }
      m.p=0; m.styling=true;
      if(window.LOOSE_MATERIAL) LOOSE_MATERIAL[id]=`${s.name} · SKU Creator V3's model · styling only: ${s.why}`; });
  }
  // styling only: never in the quote, never among the suggestions (js/editor.js buildQuoteData)
  function wrapQuote(){
    const bq=window.buildQuoteData;
    if(typeof bq==='function' && !bq._v3s){ window.buildQuoteData=function(){ const by=bq.apply(this, arguments);
        const keep=new Set(); (typeof layer!=='undefined' ? layer.find('.sku') : []).forEach(g=>{ if(styling(g.getAttr('skuId'))) keep.add(g.getAttr('skuName')); });
        if(keep.size) Object.keys(by).forEach(k=>{ by[k]=by[k].filter(it=>!(it.kind==='furn' && !it.price && keep.has(it.name))); if(!by[k].length) delete by[k]; });
        return by; }; window.buildQuoteData._v3s=true; }
    const sq=window.setInQuote;
    if(typeof sq==='function' && !sq._v3s){ window.setInQuote=function(node, on){ const n=node || (typeof selected!=='undefined' ? selected : null);
        if(on && n && n.getAttr && styling(n.getAttr('skuId'))){ if(window.SCHomes && SCHomes.toast) SCHomes.toast(`${n.getAttr('skuName')} is styling only: it isn't sold now, so it can't go in the quote.`, 5000); return; }
        return sq.apply(this, arguments); }; window.setInQuote._v3s=true; }
  }
  // its card says so, in place of the In quote / Option switch
  function wrapCard(){
    const r=window.inQuoteRow;
    if(typeof r==='function' && !r._v3s){ window.inQuoteRow=function(n){ if(n && n.getAttr && styling(n.getAttr('skuId')))
        return `<div class="prop-row"><span class="k">In the quote<br><span style="font-weight:400;color:#8a8f96">styling only: not sold now, never in the price</span></span><span class="v">Styling</span></div>`;
      return r.apply(this, arguments); }; window.inQuoteRow._v3s=true; }
  }
  // every living theme's sofa and easy chair are V3's (js/living_themes.js reads t.sofa and t.chair)
  function themes(){
    const L=window.SCLivingThemes; if(!L || !L.list || !L.theme) return;
    const so=by('sofa'), ch=by('accentChair');
    const din={}; [6, 4, 2].forEach(n=>{ const d=by('dining'+n); if(d) din[n]=d.code; });          // and the Clara glass dining sets (loop L2)
    L.list().forEach(x=>{ const t=L.theme(x.id); if(!t) return; if(so) t.sofa=so.code; if(ch) t.chair=ch.code; if(Object.keys(din).length) t.dining=Object.assign({}, t.dining, din); });
  }
  document.addEventListener('DOMContentLoaded', ()=>{ try{ wrapQuote(); wrapCard(); themes(); }catch(e){ console.warn('[v3 sofas]', e); } });
  window.SCV3Sofas={ on:true, after, list:()=>V.sofas.slice(), styling };
})();

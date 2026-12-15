/* ===================== SpaceCraft Canvas: the bedrooms' wardrobe fronts on Catalogue V3 =====================
   PD, 15 Dec 2026: "I want a fluted glass wardrobe in the master bedroom in the right shape after the bed is put, and I want
   an acrylic or a high-gloss laminate in the other bedrooms. Can you get all of that done automatically?"
   After a first design made then and there (Design this home, a design reveal), once the bed is in and the wardrobe laid on
   the wall left to it (js/hl_reveal.js, the baseline rules: bed first): every wardrobe unit in the master bedroom takes
   fluted glass in a slim aluminium frame, and every wardrobe in another bedroom takes acrylic (high gloss) in the acrylic
   shade nearest its own colour, so each bedroom keeps its own shade; where acrylic isn't priced on a unit, high-gloss
   laminate. Both through the unit card's own front picker (js/front_picker.js putOn), so the price and the BOM follow.
   Lofts and fillers keep theirs. The master bedroom is the one named so (Master, M. Bedroom), else the largest bedroom.
   Off with ?wardrobes=looks. SCV3Bedrooms.apply() does it again by hand. */
(function(){
  if(window.SC_HEADLESS || window.SC_DEPLOY) return;
  const on=()=>window.SC_CATALOGUE_PICK==='v3' && !/[?&]wardrobes=looks\b/.test(location.search);
  const defOf=g=>(typeof MODULES!=='undefined' && MODULES[g.getAttr('modType')]) || {};
  const isWardrobe=g=>{ const d=defOf(g), h=d.hl||{}; return h.group==='Wardrobe' && !/Filler$|Loft$|^wardrobeLoft|^loft|Panel$/i.test(h.role||''); };
  const bedrooms=()=>layer.find('.room').filter(r=>r.getLayer() && (/bed/i.test(r.getAttr('rtype')||'') || /bed ?room/i.test(r.getAttr('roomLabel')||'')));
  // the master bedroom: of the bedrooms with a wardrobe, the largest named master (a plan can name two: M. Bedroom and
  // M. Bedroom (2)), else the largest
  const hasWardrobe=r=>layer.find('.modular').some(g=>g.getLayer() && isWardrobe(g) && typeof roomOf==='function' && roomOf(g)===r);
  const big=L=>L.slice().sort((a, b)=>b.width()*b.height()-a.width()*a.height())[0] || null;
  function master(){ const B=bedrooms().filter(hasWardrobe); return big(B.filter(r=>/master|m\.\s*bed/i.test(r.getAttr('roomLabel')||''))) || big(B); }
  // every room of the master's: each bedroom named master (a plan may part it in two, M. Bedroom and M. Bedroom (2), a
  // wardrobe run crossing both), else the master alone
  const masters=()=>{ const named=bedrooms().filter(r=>/master|m\.\s*bed/i.test(r.getAttr('roomLabel')||'')); const M=master(); return named.length ? named : (M ? [M] : []); };
  // a unit drawn across a room line belongs to the bedroom its middle is nearest
  function roomFor(g){ const r=typeof roomOf==='function' ? roomOf(g) : null; if(r) return r;
    const b=g.getClientRect({ relativeTo:layer }), cx=b.x+b.width/2, cy=b.y+b.height/2, d=r=>{ const dx=Math.max(r.x()-cx, 0, cx-r.x()-r.width()), dy=Math.max(r.y()-cy, 0, cy-r.y()-r.height()); return Math.hypot(dx, dy); };
    return bedrooms().slice().sort((a, b)=>d(a)-d(b))[0] || null; }

  function apply(opts){ opts=opts||{};
    if(!window.SCFrontPicker || typeof layer==='undefined') return null;
    if(window.SCLock && SCLock.locked()) return null;
    const MS=masters(), did=[], left=[];
    bedrooms().forEach(room=>{ const isM=MS.includes(room), want=isM ? ['alu:fluted'] : ['acrylic', 'laminate'], name=room.getAttr('roomLabel')||'Bedroom';
      const units=layer.find('.modular').filter(g=>g.getLayer() && isWardrobe(g) && roomFor(g)===room);
      let n=0, as=null;
      units.forEach(g=>{ if(!g.getLayer()) return;
        // fluted glass on the wardrobe's own doors (V3's front on its box: js/fronts3d.js), not a swap to another unit
        if(isM){ if(!window.SCFronts || !SCFronts.offered(g).includes('fluted')){ left.push(`${name}: ${defOf(g).n||'a wardrobe'}`); return; }
          if((SCFronts.parse(g.getAttr('finish'))||{}).kind==='fluted') return; try{ SCFronts.set(g, 'fluted'); n++; as='alu:fluted'; }catch(e){ left.push(`${name}: ${e.message||e}`); } return; }
        const t=want.find(t=>{ try{ return SCFrontPicker.finishFor(g, t); }catch(e){ return false; } });
        if(!t){ left.push(`${name}: ${defOf(g).n||'a wardrobe'}`); return; }
        if(SCFrontPicker.typeNow(g)===t) return;
        try{ SCFrontPicker.putOn(g, t); n++; as=t; }catch(e){ left.push(`${name}: ${e.message||e}`); } });
      if(n) did.push(`${name}: ${n} wardrobe unit${n>1 ? 's' : ''} in ${as==='alu:fluted' ? 'fluted glass, slim aluminium frame' : as==='acrylic' ? 'acrylic, high gloss' : 'high-gloss laminate'}`); });
    if(did.length || left.length){ if(typeof updateSummary==='function') try{ updateSummary(); }catch(e){} if(typeof refresh3DIfActive==='function') try{ refresh3DIfActive(); }catch(e){}
      if(typeof autosave==='function') try{ autosave(); }catch(e){} }
    if(!opts.quiet || did.length) if(typeof toast==='function') toast(`<b>Wardrobes</b><br>${did.join('<br>') || 'Already as set'}${left.length ? '<br><b>Kept as laid</b><br>'+left.join('<br>') : ''}`, 9000);
    return { did, left };
  }

  // after a design made then and there, once the bed, the wardrobes and the V3 swaps (js/to_v3.js, 400 ms) have settled
  const after=(obj, key)=>{ const f=obj && obj[key]; if(typeof f!=='function' || f.__v3bed) return;
    const w=function(){ const out=f.apply(this, arguments); Promise.resolve(out).then(()=>setTimeout(()=>{ if(on()) try{ apply({ quiet:true }); }catch(e){ console.warn('[v3 bedrooms]', e); } }, 1200)); return out; };
    w.__v3bed=true; obj[key]=w; };
  const hook=()=>{ after(window, 'designReveal'); after(window, 'buildDesign'); };   // Design this home builds (js/ahead.js), Design reveal plays it
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', ()=>setTimeout(hook, 0)); else setTimeout(hook, 0);

  window.SCV3Bedrooms={ apply, master };
})();

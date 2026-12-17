/* ===================== js/fridge_fit.js: make room for a fridge, with your yes =====================
   PD, 11 Dec 2026: "I also change the width of the refrigerator. Ideally, when I do that, you should take my specific
   permission and resize or refit some of the units on the wall so that we can fit the wider refrigerator appropriately.
   That is the kind of auto-fit or auto-clean flow that we need here."
   A fridge (a piece: its own SKU, not made to measure) that runs into the units beside it, as a wider one put in by
   Replace does, shows a card in its panel: what it runs into and what would be done to make room, each unit by name:
     narrowed   made narrower in its own steps, its far end where it is, so its side stays in line with the run; what is
                made to it follows (the counter's end over it, the loft over it: js/unit_tools.js SCUnitSize.span)
     taken out  a unit that can't be made that narrow (or is made one size only), a filler the fridge covers
     moved      the fridge itself, back inside the room where it stood past a side wall
   and the fridge's bay: 25 mm either side of it (js/hl_reveal.js fridgeBayExtraMm, 50 mm in all). Nothing changes until
   "Make room" is pressed; the kitchen's lines are laid again after (fillers at a wall, lofts), and Ctrl+Z undoes it.
   A sink, hob or chimney in the way is never moved: the card says so, and the fridge is to be moved by hand.
   Loaded after js/unit_tools.js. */
(function(){
  if(window.SC_HEADLESS || typeof document==='undefined') return;
  const MMF=304.8, GAP=25;                                                  // mm either side of the fridge
  const defOf=g=>MODULES[g.getAttr('modType')]||{};
  const esc=t=>String(t==null ? '' : t).replace(/[&<>"]/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);
  const inr=v=>'₹'+Math.round(Math.abs(v)).toLocaleString('en-IN');
  const skuOf=n=>(typeof SKUS!=='undefined' && SKUS[n.getAttr('skuId')])||{};
  const isFridge=n=>!!(n && n.hasName && n.hasName('sku') && !n.getAttr('prop') && (n.getAttr('fridgeBay') || /refrigerator|\bfridge\b/i.test(skuOf(n).name||'')));
  const frame=g=>{ const r=g.rotation()*Math.PI/180; return { ax:Math.cos(r), ay:Math.sin(r) }; };
  const along=(g, f)=>g.x()*f.ax+g.y()*f.ay;
  const proj=(b, f)=>{ const v=[[b.x, b.y], [b.x+b.w, b.y], [b.x, b.y+b.h], [b.x+b.w, b.y+b.h]].map(([x, y])=>x*f.ax+y*f.ay); return [Math.min(...v), Math.max(...v)]; };
  const lap=(a, b, e)=>a.x<b.x+b.w-e && a.x+a.w>b.x+e && a.y<b.y+b.h-e && a.y+a.h>b.y+e;
  const vspan=g=>{ const d=defOf(g), m=d.d2==='hlslab' ? (d.baseFt||0) : (d.mountFt||0); return [m, m+((g.getAttr('hft'))||d.heightFt||0.1)]; };
  const code=g=>{ const d=defOf(g), h=d.hl||{}; return d.d2==='hlslab' ? 'the counter' : (h.code || d.n || 'a unit'); };
  const FIXED=/^(sink|hob|chimney)$/;

  // what the fridge runs into and what would be done
  function plan(n){
    const room=typeof roomOf==='function' ? roomOf(n) : null; if(!room) return null;
    const S=skuOf(n), m0=n.getAttr('mountFt')||0, vs=[m0, m0+(S.h||5.6)], gap=GAP/MMF*FT, nb=boxOf(n), out={ room, acts:[], stop:null, move:null };
    // the fridge back inside the room where it stands past a side wall
    const f=frame(n), [fa, fb]=proj(nb, f), wh=(typeof WALL_HALF!=='undefined' ? WALL_HALF : 0), R={ x:room.x()+wh, y:room.y()+wh, w:room.width()-2*wh, h:room.height()-2*wh }, [ra, rb]=proj(R, f);
    let shift=0; if(fa<ra+gap) shift=ra+gap-fa; else if(fb>rb-gap) shift=rb-gap-fb;
    if(Math.abs(shift)>0.5) out.move={ dx:f.ax*shift, dy:f.ay*shift, mm:Math.round(Math.abs(shift)/FT*MMF) };
    const box={ x:nb.x+(out.move ? out.move.dx : 0), y:nb.y+(out.move ? out.move.dy : 0), w:nb.w, h:nb.h };
    const mods=layer.find('.modular').filter(g=>roomOf(g)===room), taken=new Set();
    const across=(g, f)=>g.x()*-f.ay+g.y()*f.ax, tier=g=>{ const m=defOf(g).mountFt||0; return defOf(g).d2==='hlslab' ? 'top' : (defOf(g).hl||{}).group==='Tall' ? 'tall' : m<1.5 ? 'base' : m<6.5 ? 'wall' : 'loft'; };
    const ends=(g, f)=>{ const c=along(g, f), W=(g.getAttr('wft')||defOf(g).wFt)*FT; return [c-W/2, c+W/2]; };
    // the units in g's row from g away from the fridge, end to end (a joint of up to 60 mm, a filler between, is the run)
    const chain=(g, dir)=>{ const f=frame(g), t=tier(g), ac=across(g, f), list=mods.filter(u=>u!==g && Math.round(u.rotation())===Math.round(g.rotation()) && tier(u)===t && Math.abs(across(u, f)-ac)<0.5*FT && !FIXED.test(defOf(u).d2||''));
      const out=[g]; let [a, b]=ends(g, f); for(;;){ const nx=list.filter(u=>!out.includes(u)).map(u=>({ u, e:ends(u, f) })).filter(x=>dir>0 ? Math.abs(x.e[0]-b)<60/MMF*FT : Math.abs(x.e[1]-a)<60/MMF*FT)[0];
        if(!nx) break; out.push(nx.u); [a, b]=nx.e; } return out; };
    const carries=u=>{ const b=boxOf(u); return mods.some(q=>FIXED.test(defOf(q).d2||'') && lap(b, boxOf(q), 2)); };   // a sink or hob on it: it stays where it is
    const hit=mods.filter(g=>{ const d=defOf(g), [a, b]=vspan(g); return d.d2!=='hlcurtain' && a<vs[1]-0.05 && b>vs[0]+0.05 && lap(box, boxOf(g), 2); });
    hit.filter(g=>FIXED.test(defOf(g).d2||'')).forEach(g=>{ out.stop=out.stop || `the ${defOf(g).d2} is in its way`; });
    out.hits=hit.length;
    // the units first, the counter after (it follows the base units it shares an end with)
    hit.filter(g=>!FIXED.test(defOf(g).d2||'')).sort((p, q)=>(defOf(p).d2==='hlslab')-(defOf(q).d2==='hlslab')).forEach(g=>{
      if(taken.has(g)) return; const d=defOf(g), gf=frame(g), [ua, ub]=ends(g, gf), [pa, pb]=proj(box, gf), c=(ua+ub)/2, W=ub-ua;
      const fromLow=(pa+pb)/2<c, dir=fromLow ? 1 : -1, need=fromLow ? pb+gap-ua : ub-(pa-gap), was=Math.round(W/FT*MMF), needMm=Math.round(need/FT*MMF);
      if(need<=0.5) return;
      if(/Filler$/.test((d.hl||{}).role||'') && need>=W-0.5){ taken.add(g); out.acts.push({ g, out:true, what:`${code(g)} ${was} taken out` }); return; }
      if(d.d2==='hlslab'){ out.slab=true; if(W-need<100/MMF*FT){ out.acts.push({ g, out:true, what:'the counter over it taken out' }); return; }
        out.acts.push({ g, a1:fromLow ? ua+need : ua, b1:fromLow ? ub : ub-need, what:`the counter cut ${needMm} mm shorter`, slab:true }); return; }
      // the nearest unit along the run that can give the room, those between slid along by what it gives
      const run=chain(g, dir); let k=-1, s=0, cut=0;
      for(let i=0;i<run.length;i++){ const u=run[i], du=defOf(u), r=window.HL_SIZES ? HL_SIZES(du, 'w') : null, wu=((u.getAttr('wft')||du.wFt)*FT)/FT*MMF;
        if(i>0 && carries(run[i-1])) break; if(!r || /Filler$|Corner|Blind/i.test(((du.hl||{}).role||'')+' '+((du.hl||{}).code||''))) continue;
        const sn=window.HL_SNAP_W ? HL_SNAP_W(du, wu-needMm, 'down') : Math.floor((wu-needMm)/5)*5; if(sn && sn>=r.min){ k=i; s=sn; cut=(wu-sn)/MMF*FT; break; } }
      run.forEach(u=>taken.add(u));
      if(k<0){ out.acts.push({ g, out:true, what:`${code(g)} ${was} taken out (no unit along this run can be made ${needMm} mm narrower)` }); return; }
      for(let i=0;i<k;i++){ const u=run[i], [a, b]=ends(u, frame(u)); out.acts.push({ g:u, a1:a+dir*cut, b1:b+dir*cut, what:`${code(u)} slid ${Math.round(cut/FT*MMF)} mm along` }); }
      const u=run[k], [a, b]=ends(u, frame(u)), wu=Math.round((b-a)/FT*MMF);
      out.acts.push({ g:u, a1:fromLow ? a+cut : a, b1:fromLow ? b : b-cut, what:`${code(u)} ${wu} → ${s} mm${k ? '' : ''}` }); });
    return out;
  }

  function apply(n){
    const p=plan(n); if(!p || p.stop) return;
    if(window.SCLock && SCLock.locked()){ if(window.SCHomes && SCHomes.toast) SCHomes.toast('The quotation is locked: unlock it to change the design.', 5000); return; }
    const all=()=>layer.find('.modular').filter(g=>roomOf(g)===p.room), was=all().reduce((t, g)=>t+(+g.getAttr('price')||0), 0);
    if(p.move) n.position({ x:n.x()+p.move.dx, y:n.y()+p.move.dy });
    // slid and narrowed before anything is taken out, so what follows a unit (its counter end, its loft) follows it; the
    // units furthest along first, so none is slid into the next; then the counter, as it then stands
    const span=x=>{ if(x.g.getLayer()) try{ SCUnitSize.span(x.g, x.a1, x.b1); }catch(e){ console.warn('[fridge fit]', e); } };
    p.acts.filter(x=>!x.out && !x.slab).reverse().forEach(span);
    p.acts.filter(x=>x.out && defOf(x.g).d2!=='hlslab').forEach(x=>{ if(x.g.getLayer()) x.g.destroy(); });
    const q=plan(n); if(q) q.acts.filter(x=>defOf(x.g).d2==='hlslab').forEach(x=>{ if(x.out){ if(x.g.getLayer()) x.g.destroy(); } else span(x); });
    if(p.room.getAttr('rtype')==='kitchen' && window.HL_KITCHEN_LINES) try{ HL_KITCHEN_LINES(p.room); }catch(e){ console.warn('[fridge fit] lines', e); }
    const now=all().reduce((t, g)=>t+(+g.getAttr('price')||0), 0), left=plan(n);
    if(typeof updateSummary==='function') updateSummary(); layer.batchDraw(); if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    if(window.SCHomes && SCHomes.changed) SCHomes.changed();
    if(window.SCHomes && SCHomes.toast) SCHomes.toast(`Room made for the fridge: ${p.acts.length} change${p.acts.length>1 ? 's' : ''}${p.move ? `, the fridge moved ${p.move.mm} mm` : ''}; the units ${now>=was ? inr(now-was)+' more' : inr(was-now)+' less'}.${left && left.acts.length ? ' Something still stands in its way: see its panel.' : ''} Ctrl+Z undoes it.`, 7000);
    if(typeof selectNode==='function') selectNode(n); else if(typeof renderProps==='function') renderProps();
  }

  const CSS=`#prop .ff{ margin:8px 0 10px; padding:10px; border:1px solid #f3c9c4; border-radius:10px; background:#fff7f6; }
  #prop .ff-h{ font-size:12px; font-weight:800; color:#b3261e; margin-bottom:4px; }
  #prop .ff ul{ margin:4px 0 8px 16px; padding:0; font-size:11.5px; color:#1c1e24; line-height:1.45; }
  #prop .ff small{ display:block; color:#646363; font-size:11px; margin-bottom:8px; }
  #prop .ff-b{ display:flex; gap:6px; } #prop .ff-b button{ font:inherit; font-size:12px; font-weight:700; padding:6px 12px; border-radius:999px; cursor:pointer; border:1px solid #284180; }
  #prop .ff-b .go{ background:#284180; color:#fff; } #prop .ff-b .no{ background:#fff; color:#284180; }`;
  const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);
  let shut=null;                                                             // the fridge whose card was put away by hand
  function card(){
    const n=typeof selected!=='undefined' ? selected : null, el=document.getElementById('prop');
    if(!el || !isFridge(n) || n===shut || el.querySelector('.ff')) return;
    const p=plan(n); if(!p || (!p.acts.length && !p.move && !p.stop)) return;
    const box=document.createElement('div'); box.className='ff';
    box.innerHTML=p.stop ? `<div class="ff-h">The fridge runs into the units here</div><small>It can't be made room for where it stands: ${esc(p.stop)}. Move the fridge, or put back a narrower one.</small>`
      : `<div class="ff-h">The fridge runs into ${p.hits ? `${p.hits} unit${p.hits>1 ? 's' : ''} (the counter counted)` : 'the wall'}. Make room for it?</div>
        <ul>${p.move ? `<li>the fridge moved ${p.move.mm} mm, off the side wall</li>` : ''}${p.acts.map(x=>`<li>${esc(x.what)}</li>`).join('')}</ul>
        <small>25 mm left either side of the fridge. What is made to these units follows them (the counter's end, the loft over them); the kitchen's fillers are laid again. Nothing changes until you say so; Ctrl+Z undoes it.</small>
        <div class="ff-b"><button class="go" data-ff="go">Make room</button><button class="no" data-ff="no">Leave it</button></div>`;
    const anchor=el.querySelector('.ut') || el.querySelector('.btn.danger'); if(anchor) el.insertBefore(box, anchor); else el.appendChild(box);
    box.querySelectorAll('[data-ff]').forEach(b=>b.onclick=()=>{ if(b.dataset.ff==='go') apply(n); else { shut=n; box.remove(); } });
  }
  const _rp=window.renderProps;
  if(typeof _rp==='function') window.renderProps=function(){ const r=_rp.apply(this, arguments); try{ card(); }catch(e){ console.warn('[fridge fit]', e); } return r; };
  window.SCFridgeFit={ plan, apply, isFridge };
})();

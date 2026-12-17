/* ===================== js/to_v3.js =====================
   A home on SKU Creator V3's units (PD, 14 Dec 2026: "Let's get all the work that we had done on the TV units, the
   wardrobes, the sofa, and all coming to V3 directly, so that we can apply them in the Spacecraft tool in the homes that
   we are doing").

   Each piece of the old (V2) catalogue that V3 makes is swapped for V3's, in its place, at its width (V3's 1 mm steps), in
   its finish. Loop 1: the TV console (floor or hung) becomes V3's TV unit in bays (loop W5, js/v3_tvunit.js), drawers in
   every bay (PD, 13 Dec 2026: "our preference will be drawers"), open bays where a bay is too narrow for drawers. The
   kitchen and the lofts are V3 already (js/v3_units.js). What is still V2 is listed with why, never swapped quietly.

   When: by itself after a first design (designReveal) and a living theme (SCLivingThemes.dress, dressHome), since those are
   designed then and there; on a saved home only when a person presses Make it V3 (a saved design keeps its prices, PD
   22 Oct 2026). This Mac only, as the layers API is (never headless or in the deployed build).

   await SCToV3.home({ quiet })   { did:[...], refused:[...], left:[{ name, n, why }] }
   SCToV3.left()                  what in the open home is not V3 yet, grouped, with why */
(function(){
  if(window.SC_HEADLESS || window.SC_DEPLOY || typeof MODULES==='undefined') return;
  const esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  const toast=(h, ms)=>{ if(window.SCHomes && SCHomes.toast) SCHomes.toast(h, ms||7000); };
  const defOf=g=>MODULES[g.getAttr('modType')]||{}, role=g=>((defOf(g).hl)||{}).role||'';
  const isV3=g=>{ const d=defOf(g); return !!(d.v3 || d.v3tv); };
  const CONSOLE=/^(tvConsole|tvHanging|tvFloat)$/;
  const MAXFRONT=600, MINBAY=200, DRAWER_MIN=250;   // V3's W5 (engine/v3/src/rules/tvunit.mjs: bay.maxFront, bay.min, drawerBay.min)

  // the bays for a width: as few as keep each front under 600 mm (2 to 6), drawers where a bay takes them
  function baysFor(W){
    const n=Math.min(6, Math.max(2, Math.ceil(W/MAXFRONT)));
    const w=W/n; if(w<MINBAY) return null;
    return w>=DRAWER_MIN ? [Array(n).fill('drawers'), Array(n).fill(0).map((_, i)=>i%2 ? 'open' : 'drawers'), Array(n).fill('open')] : [Array(n).fill('open')];
  }
  async function console_(g){
    const W=Math.round((g.getAttr('wft')||defOf(g).wFt)*304.8), name=defOf(g).n||'TV console', tries=baysFor(W);
    if(!tries) return { refused:`${name}: ${W} mm is under V3's narrowest TV unit` };
    let last=null;
    for(const kinds of tries){ const n=await SCTvUnit.intoBays(g, kinds);
      if(n && !n.why) return { did:`${name} (${W} mm) is V3's TV unit in ${kinds.length} bays: ${[...new Set(kinds)].join(' and ')}` };
      last=n && n.why; }
    return { refused:`${name}: V3 refused it (${(last||[]).join('; ')}); the V2 console stays` };
  }

  // loop 2 (PD, 16 Dec 2026: "use the available variability in the existing modules to plug the modular units"): the TV wall's
  // other boxes into V3's pieces of the same shell (js/v3_tvunit.js): the wall cabinet over the TV as V3's wall cabinet in
  // bays, the open wall shelves as V3's open shelving
  const PIECES=[ [d=>((d.hl||{}).role)==='tvWallUnit', 'wallcab'], [d=>((d.hl||{}).code)==='OW-UNIT', 'shelves'] ];
  const pieceOf=g=>{ const d=defOf(g), m=PIECES.find(([f])=>{ try{ return f(d); }catch(e){ return false; } }); return m ? m[1] : null; };
  async function piece_(g){
    const p=pieceOf(g), d=defOf(g), name=d.n||'piece', W=Math.round((g.getAttr('wft')||d.wFt)*304.8);
    const n=await SCTvUnit.intoPiece(g, p);
    if(n && !n.why) return { did:`${name} (${W} mm) is V3's ${SCTvUnit.PIECE[p].n.toLowerCase()}` };
    return { refused:`${name}: V3 refused it (${((n && n.why)||[]).join('; ')}); the catalogue's stays` };
  }

  // what is not V3 yet, and why (the loops still to come)
  const WHY=[
    [d=>d.hl && d.hl.code==='WP-VP-SQ', 'Back panel', "modular, laid with the TV unit, but V3 has no panel kind yet: the catalogue's back panel stays"],
    [d=>!d.hl || !d.hl.role && !/counter/i.test(d.n||''), 'Appliances and sinks', 'bought in, not made: they stay the catalogue\'s'],
    [d=>/counter/i.test(d.n||'') || /Filler$|^loftSide|^loftTopFiller/.test((d.hl&&d.hl.role)||''), 'Run parts', "fillers, side panels and the counter top: V3's run parts (K13) are not on the canvas yet"],
    [d=>/^vanity/.test((d.hl&&d.hl.role)||''), 'Bathroom vanity', 'V3 has no vanity loop yet'],
    [d=>/^loft/.test((d.hl&&d.hl.role)||''), 'Lofts', "V3's loft (W1) is live; lofts made to width over tall units and wardrobes come with the wardrobes"],
    [d=>/wardrobe|^ward|^slid/i.test((d.hl&&d.hl.role)||'') || /wardrobe/i.test(d.n||''), 'Wardrobes', "V3's wardrobes (W2, W3, their fronts and internals) are built in the playground; on the canvas next"],
    [d=>/^livingTall/.test((d.hl&&d.hl.role)||'') || /^livingSide|^display$/.test((d.hl&&d.hl.role)||'') && (d.heightFt||0)*304.8>=2000, 'Tall living units', "V3's storage boxes go up to 1104 mm: a 2.1 m tall unit is not a V3 loop yet"],
    [d=>/^livingSide|^display$|^livingWall$|^livingBase|^livingTop|^tvWallUnit/.test((d.hl&&d.hl.role)||'') || d.hl && d.hl.code==='OW-UNIT', 'Living storage', "V3 makes them as storage (W4) and TV add-ons (W5); the swap is the next loop"],
    [d=>/Panel$|^wallPanel|^flutedPanel|^wallTrim/.test((d.hl&&d.hl.role)||''), 'Wall panels', 'panels and fluting are not boxes: V3 has no panel kind yet'],
    [d=>/sofa|bed|table|chair|dining/i.test((d.hl&&d.hl.role)||'') || /sofa|bed\b|dining/i.test(d.n||''), 'Furniture', 'loose furniture stays the catalogue\'s (PD, 13 Dec 2026: sofas standard HomeLane only; V3\'s sofa builder paused)'],
  ];
  function left(){
    const out={};
    layer.find('.modular').forEach(g=>{ if(!g.getLayer() || isV3(g) || g.getAttr('closureOf')) return; const d=defOf(g); if(!d.n) return;
      const w=WHY.find(([f])=>{ try{ return f(d); }catch(e){ return false; } }), k=w ? w[1] : 'Other units', why=w ? w[2] : 'no V3 unit for it yet';
      (out[k]=out[k]||{ name:k, why, n:0, units:{} }).n++; out[k].units[d.n]=(out[k].units[d.n]||0)+1; });
    return Object.values(out);
  }

  const META=()=>(typeof SKU_META!=='undefined' ? SKU_META : window.SKU_META)||{};   // (SKU_META is the page's own, not on window)
  const notV3=n=>!!(((META()[n.getAttr('skuId')]||{}).hl||{}).notV3);
  let busy=null;
  async function home(opts){ opts=opts||{};
    if(busy) return busy;
    busy=(async()=>{ const r={ did:[], refused:[], left:[] };
      if(!window.SCTvUnit || !SCTvUnit.intoBays){ r.refused.push('the TV unit in bays did not load'); return r; }
      const cons=layer.find('.modular').filter(g=>g.getLayer() && !isV3(g) && CONSOLE.test(role(g)));
      for(const g of cons){ try{ const x=await console_(g); if(x.did) r.did.push(x.did); if(x.refused) r.refused.push(x.refused); }
        catch(e){ r.refused.push(`${defOf(g).n||'TV console'}: ${e.message||e}`); } }
      if(SCTvUnit.intoPiece){ const ps=layer.find('.modular').filter(g=>g.getLayer() && !isV3(g) && pieceOf(g));
        for(const g of ps){ try{ const x=await piece_(g); if(x.did) r.did.push(x.did); if(x.refused) r.refused.push(x.refused); }
          catch(e){ r.refused.push(`${defOf(g).n||'piece'}: ${e.message||e}`); } } }
      // loose furniture V3 doesn't make comes out (PD, 15 Dec 2026: "Again, I am seeing furniture is coming from V2 that
      // shouldn't be here. Can you just take it out, please? ... Any piece that's missing, we'll rebuild in V3"): every piece
      // js/v3_sofas.js closed as not V3, said by name; the TV and the appliances stay
      const gone={}; layer.find('.sku').filter(n=>n.getLayer() && notV3(n)).forEach(n=>{ const k=n.getAttr('skuName')||(SKU_META[n.getAttr('skuId')]||{}).n||'a piece'; gone[k]=(gone[k]||0)+1; n.destroy(); });
      const gk=Object.keys(gone); if(gk.length) r.did.push(`Taken out, not V3 (V2 or V1 furniture): ${gk.map(k=>gone[k]>1 ? `${k} ×${gone[k]}` : k).join(', ')}`);
      r.left=left();
      if(r.did.length){ if(typeof autosave==='function') try{ autosave(); }catch(e){} if(typeof updateSummary==='function') try{ updateSummary(); }catch(e){} if(typeof refresh3DIfActive==='function') try{ refresh3DIfActive(); }catch(e){} layer.batchDraw(); }
      if(!opts.quiet || r.did.length || r.refused.length) toast(`<b>Made in V3</b>${r.did.length ? '<br>'+r.did.map(esc).join('<br>') : '<br>Nothing to swap: the pieces V3 makes are V3 already'}`
        +(r.refused.length ? '<br><b>Not swapped</b><br>'+r.refused.map(esc).join('<br>') : '')
        +(!opts.quiet && r.left.length ? '<br><b>Still V2</b><br>'+r.left.map(x=>`${esc(x.name)} (${x.n}): ${esc(x.why)}`).join('<br>') : ''), 12000);
      return r; })();
    try{ return await busy; } finally{ busy=null; }
  }

  // by itself after a design made then and there (a first design, a living theme): a beat later, once it has settled
  const after=(obj, key)=>{ const f=obj && obj[key]; if(typeof f!=='function' || f.__toV3) return;
    const w=function(){ const out=f.apply(this, arguments); Promise.resolve(out).then(()=>setTimeout(()=>home({ quiet:true }).catch(e=>console.warn('[to v3]', e)), 400)); return out; };
    w.__toV3=true; obj[key]=w; };
  const hook=()=>{ after(window, 'designReveal'); if(window.SCLivingThemes){ after(SCLivingThemes, 'dress'); after(SCLivingThemes, 'dressHome'); } };
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', ()=>setTimeout(hook, 0)); else setTimeout(hook, 0);

  // Make it V3, beside the canvas's other chips: shown while the home has a piece V3 makes still in V2 (a saved home's
  // swap is a person's press; it reprices what it swaps, priced today)
  let going=false;
  function chip(){
    const at=document.getElementById('scComposeChip') || document.getElementById('scReviewChip') || document.getElementById('scCheck'); if(!at) return;
    let b=document.getElementById('scToV3Chip');
    if(!b){ if(!document.getElementById('scToV3Css')){ const st=document.createElement('style'); st.id='scToV3Css';
        st.textContent='#scToV3Chip{border:1px solid var(--line);background:#fff;border-radius:100px;padding:5px 12px;font:700 12px var(--font);color:var(--royal);cursor:pointer;white-space:nowrap;margin-left:6px}#scToV3Chip:disabled{opacity:.6;cursor:default}';
        document.head.appendChild(st); }
      b=document.createElement('button'); b.id='scToV3Chip'; b.type='button';
      b.onclick=async()=>{ if(going) return; going=true; chip(); try{ await home({}); } finally{ going=false; chip(); } };
      at.insertAdjacentElement('afterend', b); }
    let n=0; try{ n=layer.find('.modular').filter(g=>g.getLayer() && !isV3(g) && CONSOLE.test(role(g))).length+layer.find('.sku').filter(x=>x.getLayer() && notV3(x)).length; }catch(e){}
    b.style.display=n || going ? '' : 'none'; b.disabled=going;
    b.textContent=going ? 'Making it V3…' : `Make it V3 (${n})`;
    b.title="Swap each piece SKU Creator V3 makes (now: the TV console, as V3's TV unit in bays) for V3's, in its place, width and finish; repriced today. Takes out loose furniture that isn't V3. Says what stays V2 and why.";
  }
  if(typeof updateSummary==='function'){ const _u=window.updateSummary; window.updateSummary=function(){ const r=_u.apply(this, arguments); try{ chip(); }catch(e){} return r; }; }

  window.SCToV3={ home, left, chip };
})();

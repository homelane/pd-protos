/* ===================== TV wall builder: drag the parts on the drawing =====================
   PD, 14 Dec 2026: "Instead of being this very click-heavy and step-by-step builder, can it not be a more visual builder
   where I can drag and drop the width and the space and then figure it out? If the validation allows, then even if I change
   the width of the back panel later, that should be okay." First loop: handles on the drawing.
   - Click a part on the drawing (the panel, the panel on it, the TV, the console, a flank, the storage, the shelf over the
     TV): it is outlined, its handles show, and the step for it opens on the right.
   - Drag an edge to make it wider, narrower, taller or shorter; drag the part itself to move it. The other edge stays put.
     Parts that hang off it follow by the builder's own rules (geo): flanks beside the panel move with its edge, the panel
     on the panel moves with the panel, storage keeps its gap.
   - Sizes snap to 10 mm and keep inside each field's range. The rules are checked as you drag: a drag that would break a
     must that held stops at the last size that holds, and the label says which rule stopped it.
   - One drag is one undo. The steps stay as they are, for anybody who wants them.
   Needs js/tv_wall.js (TVW_UI, and its render calling TVW_AFTER). */
(function(){
  const T=window.TVW; if(!T) return;
  const NS='http://www.w3.org/2000/svg', SNAP=10;
  const sides=k=>k==='l' ? -1 : 1;
  const getP=(o, p)=>p.split('.').reduce((x, k)=>x && x[k], o);
  const setP=(o, p, v)=>{ const ks=p.split('.'), last=ks.pop(); ks.reduce((x, k)=>x[k], o)[last]=v; };
  // a drag keeps a size above its field's least and nothing more (PD, 15 Dec 2026: "If the size is above the thresholds,
  // why can't we apply some of those things right away? Just let me freely edit"): no top limit, no rule stopping it
  const range=p=>{ const f=T.FIELD[p]; return f && f.t==='num' ? [f.min < 0 ? -1e5 : Math.min(f.min, 50), 1e5] : [-1e5, 1e5]; };
  // add d to a field, snapped and kept in its range
  const add=(s, p, d)=>{ const [lo, hi]=range(p), v=Math.round(((+getP(s, p)||0)+d)/SNAP)*SNAP; setP(s, p, Math.max(lo, Math.min(hi, v))); };
  const W=(b)=>Math.round(b.x1-b.x0), Hh=(b)=>Math.round(b.y1-b.y0);

  // the parts that can be dragged, topmost first: each with its box, its step, the edges it takes and what a drag does
  function parts(s){
    const g=T.geo(s), out=[];
    if(g.overlay) out.push({ id:'overlay', step:'overlay', name:'Panel on the panel', box:g.overlay, edges:'lrtb',
      label:b=>`${W(b)} × ${Hh(b)}`, drag:(s, e, dx, dy)=>{ const o='overlay';
        if(e==='l'){ add(s, o+'.w', -dx); add(s, o+'.dx', dx/2); } else if(e==='r'){ add(s, o+'.w', dx); add(s, o+'.dx', dx/2); }
        else if(e==='t') add(s, o+'.h', dy); else if(e==='b'){ add(s, o+'.bottom', dy); add(s, o+'.h', -dy); }
        else { add(s, o+'.dx', dx); add(s, o+'.bottom', dy); } } });
    out.push({ id:'tv', step:'tv', name:'TV', box:g.tv, edges:'', label:()=>`centre ${s.tv.centre} from the floor`,
      drag:(s, e, dx, dy)=>{ add(s, 'tv.centre', dy); } });   // up and down only: its sideways place moves the whole set (the TV step)
    if(g.ledge) out.push({ id:'ledge', step:'ledge', name:'Shelf over the TV', box:g.ledge, edges:'lr', label:b=>`${W(b)} long, at ${s.ledge.at}`,
      drag:(s, e, dx, dy)=>{ if(e==='l'){ add(s, 'ledge.len', -dx); add(s, 'ledge.dx', dx/2); } else if(e==='r'){ add(s, 'ledge.len', dx); add(s, 'ledge.dx', dx/2); } else { add(s, 'ledge.dx', dx); add(s, 'ledge.at', dy); } } });
    g.storage.forEach(q=>{ const ends=s.storage.place==='ends', out1=q.sd==='l' ? 'l' : 'r', in1=q.sd==='l' ? 'r' : 'l', full=q.y0===0 && q.y1===g.H;
      out.push({ id:'storage-'+q.sd, step:'storage', name:'Storage', box:q, edges:(ends ? in1 : out1)+(full ? '' : 'tb'), label:b=>`${W(b)} wide, ${Hh(b)} high`,
        drag:(s, e, dx, dy)=>{ const k=sides(q.sd);
          if(e===out1 || e===in1){ add(s, 'storage.w', e===out1 ? k*dx : -k*dx); }
          else if(e==='t') add(s, 'storage.y1', dy); else if(e==='b') add(s, 'storage.y0', dy);
          else if(!ends){ add(s, 'storage.gap', k*dx); if(!full){ add(s, 'storage.y0', dy); add(s, 'storage.y1', dy); } } } }); });
    g.flanks.forEach(q=>{ const ends=s.flanks.place==='ends', out1=q.sd==='l' ? 'l' : 'r', in1=q.sd==='l' ? 'r' : 'l';
      out.push({ id:'flank-'+q.sd, step:'flanks', name:'Flank', box:q, edges:ends ? in1 : out1, label:b=>`${W(b)} wide${ends ? '' : `, ${s.flanks.gap} from the panel`}`,
        drag:(s, e, dx)=>{ const k=sides(q.sd); if(e) add(s, 'flanks.w', ends ? -k*dx : k*dx); else if(!ends) add(s, 'flanks.gap', k*dx); } }); });
    if(g.console) out.push({ id:'console', step:'console', name:'Console', box:g.console, edges:'lrt', label:b=>`${W(b)} long, ${Hh(b)} high`,
      drag:(s, e, dx, dy)=>{ if(e==='l'){ add(s, 'console.len', -dx); add(s, 'console.dx', dx/2); } else if(e==='r'){ add(s, 'console.len', dx); add(s, 'console.dx', dx/2); }
        else if(e==='t') add(s, 'console.h', dy); else { add(s, 'console.dx', dx); if(['float', 'legs'].includes(s.console.mount)) add(s, 'console.lift', dy); } } });
    if(g.panel){ const half=s.panel.shape==='halfround';
      out.push({ id:'panel', step:'panel', name:'Panel behind the TV', box:g.panel, edges:half ? 'lrb' : 'lrtb', label:b=>`${W(b)} × ${Hh(b)}`,
        drag:(s, e, dx, dy)=>{ if(e==='l'){ add(s, 'panel.w', -dx); add(s, 'panel.dx', dx/2); } else if(e==='r'){ add(s, 'panel.w', dx); add(s, 'panel.dx', dx/2); }
          else if(e==='t') add(s, 'panel.h', dy); else if(e==='b'){ add(s, 'panel.bottom', dy); if(!half) add(s, 'panel.h', -dy); }
          else { add(s, 'panel.dx', dx); add(s, 'panel.bottom', dy); } } }); }
    return out;
  }
  const inBox=(b, x, y, t)=>x>=b.x0-t && x<=b.x1+t && y>=b.y0-t && y<=b.y1+t;
  // which edge of a part is under the pointer (within t mm), else '' for its body
  function edgeAt(p, x, y, t){
    const b=p.box, E=p.edges;
    if(E.includes('l') && Math.abs(x-b.x0)<=t && y>=b.y0-t && y<=b.y1+t) return 'l';
    if(E.includes('r') && Math.abs(x-b.x1)<=t && y>=b.y0-t && y<=b.y1+t) return 'r';
    if(E.includes('t') && Math.abs(y-b.y1)<=t && x>=b.x0-t && x<=b.x1+t) return 't';
    if(E.includes('b') && Math.abs(y-b.y0)<=t && x>=b.x0-t && x<=b.x1+t) return 'b';
    return '';
  }
  const musts=s=>new Set(T.check(s).filter(r=>!r.ok && r.level==='must').map(r=>r.id));

  let UI=null, sel=null, drag=null, hover=null, note='';
  const svg=()=>document.querySelector('#view svg');
  // pointer to wall mm (the drawing's x is mm from the wall's left; its y is the wall's height less mm from the floor)
  function at(e){ const v=svg(); if(!v) return null; const m=v.getScreenCTM(); if(!m) return null; const p=v.createSVGPoint(); p.x=e.clientX; p.y=e.clientY;
    const q=p.matrixTransform(m.inverse()); return { x:q.x, y:UI.S.spec.wall.h-q.y, tol:10/m.a }; }
  function hit(pt){
    const L=parts(UI.S.spec);
    if(sel){ const p=L.find(x=>x.id===sel); if(p){ const e=edgeAt(p, pt.x, pt.y, pt.tol); if(e) return { p, e }; } }
    for(const p of L){ const e=edgeAt(p, pt.x, pt.y, pt.tol); if(e) return { p, e }; }   // an edge of any part, topmost first
    for(const p of L) if(inBox(p.box, pt.x, pt.y, 0)) return { p, e:'' };
    return null;
  }
  const CURSOR={ l:'ew-resize', r:'ew-resize', t:'ns-resize', b:'ns-resize', '':'move' };

  // the outline, the handles and the label over the drawing
  function decorate(){
    const v=svg(); if(!v || !sel) return;
    const p=parts(UI.S.spec).find(x=>x.id===sel); if(!p){ sel=null; return; }
    const H=UI.S.spec.wall.h, b=p.box, m=v.getScreenCTM(), k=m ? 1/m.a : 4, el=(t, a)=>{ const n=document.createElementNS(NS, t); Object.keys(a).forEach(x=>n.setAttribute(x, a[x])); return n; };
    const G=el('g', { 'pointer-events':'none' });
    G.appendChild(el('rect', { x:b.x0, y:H-b.y1, width:b.x1-b.x0, height:b.y1-b.y0, fill:'none', stroke:'#284180', 'stroke-width':3*k, 'stroke-dasharray':`${8*k} ${5*k}` }));
    const hw=7*k, hl=34*k, bar=(x, y, w, h)=>G.appendChild(el('rect', { x:x-w/2, y:y-h/2, width:w, height:h, rx:3*k, fill:'#fff', stroke:'#284180', 'stroke-width':2.5*k }));
    const my=H-(b.y0+b.y1)/2, mx=(b.x0+b.x1)/2;
    if(p.edges.includes('l')) bar(b.x0, my, hw, hl); if(p.edges.includes('r')) bar(b.x1, my, hw, hl);
    if(p.edges.includes('t')) bar(mx, H-b.y1, hl, hw); if(p.edges.includes('b')) bar(mx, H-b.y0, hl, hw);
    const text=`${p.name}: ${p.label(b)}`, fs=15*k, warn=note ? `Stopped: ${note}` : '';
    const lab=el('g', {}), tw=Math.max(text.length, warn.length)*fs*0.56+16*k, th=(warn ? 2 : 1)*fs*1.35+8*k, ly=Math.max(fs*2, H-b.y1-th-10*k);
    lab.appendChild(el('rect', { x:mx-tw/2, y:ly, width:tw, height:th, rx:6*k, fill:'#284180', opacity:.94 }));
    const t1=el('text', { x:mx, y:ly+fs*1.15+2*k, 'text-anchor':'middle', fill:'#fff', 'font-size':fs, 'font-family':'Lato, Arial, sans-serif', 'font-weight':700 }); t1.textContent=text; lab.appendChild(t1);
    if(warn){ const t2=el('text', { x:mx, y:ly+fs*2.5+2*k, 'text-anchor':'middle', fill:'#FFC766', 'font-size':fs*0.9, 'font-family':'Lato, Arial, sans-serif' }); t2.textContent=warn; lab.appendChild(t2); }
    G.appendChild(lab); v.appendChild(G);
  }

  function down(e){
    const pt=at(e); if(!pt) return; const h=hit(pt);
    if(!h){ if(sel){ sel=null; note=''; UI.render(); } return; }
    const was=sel; sel=h.p.id; note='';
    const i=T.STEPS.findIndex(st=>st.key===h.p.step); if(i>=0) UI.S.step=i;
    drag={ id:h.p.id, e:h.e, x:pt.x, y:pt.y, start:T.clone(UI.S.spec), pre:musts(UI.S.spec), moved:false, was };
    e.preventDefault(); UI.render();
  }
  function move(e){
    const pt=at(e); if(!pt) return;
    if(!drag){ const h=hit(pt), c=h ? CURSOR[h.e] : ''; const v=document.querySelector('#view'); if(v.style.cursor!==c) v.style.cursor=c; return; }
    const dx=pt.x-drag.x, dy=pt.y-drag.y; if(!drag.moved && Math.hypot(dx, dy)<pt.tol*0.6) return;
    const p0=parts(drag.start).find(x=>x.id===drag.id); if(!p0) return;
    const make=f=>{ const s=T.clone(drag.start); p0.drag(s, drag.e, dx*f, dy*f); return s; };
    const ok=s=>{ const now=musts(s); return [...now].every(id=>drag.pre.has(id)); };
    let s=make(1); note='';
    if(!ok(s)){ let lo=0, hi=1; for(let i=0;i<14;i++){ const m=(lo+hi)/2; if(ok(make(m))) lo=m; else hi=m; }
      const bad=T.check(s).find(r=>!r.ok && r.level==='must' && !drag.pre.has(r.id)); note=bad ? bad.text : 'a rule';
      s=make(lo); }
    if(!drag.moved){ UI.S.undo.push(drag.start); if(UI.S.undo.length>80) UI.S.undo.shift(); drag.moved=true; }
    UI.S.spec=s; UI.S.fit=null; UI.render();
  }
  function up(){ if(!drag) return; drag=null; if(note){ const n=note; setTimeout(()=>{ if(note===n){ note=''; UI.render(); } }, 2500); } }

  document.addEventListener('DOMContentLoaded', ()=>{
    const v=document.querySelector('#view'); if(!v) return;
    const wait=()=>{ UI=window.TVW_UI; if(!UI) return setTimeout(wait, 50);
      window.TVW_AFTER=decorate;
      v.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
      v.style.touchAction='none';
      document.addEventListener('keydown', e=>{ if(e.key==='Escape' && sel){ sel=null; note=''; UI.render(); } });
      UI.render(); };
    wait();
  });
  window.TVW_DRAG={ parts, select:id=>{ sel=id; if(UI) UI.render(); } };
})();

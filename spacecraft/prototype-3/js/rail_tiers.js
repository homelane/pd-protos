/* ===================== SpaceCraft v3: the left rail in two tiers (PD, 14 Dec 2026) =====================
   PD: "The left-side panel, we should make it two-tiered. The primary tier is the section, the element or the collection
   that it talks about. For example, if you want to make any changes to the floor plan itself, all the buttons (like room,
   door, window, etc.) should fall under as secondary, inside the primary."
   The rail keeps Select and Pan on top (how the canvas is handled), then one primary per part of the design:
     Plan        Room, Door, Window, Opening (and Plan import where it is offered)
     Furnish     For this room (what the room is missing, js/furnish_smart.js), the Catalogue
     Services    False ceiling, Paint, Wallpaper, Lighting (js/services_panel.js)
   and Delete and Practice at the foot. A primary opens its secondaries under it, inside the rail (one open at a time);
   the primary of the tool in use is marked. The buttons are the same buttons, moved: their own handlers, ids, shortcuts
   (R, D, W, O) and the cuts in js/ui_trim.js still hold. A shortcut to a plan tool opens Plan. Loaded after the scripts
   that add to the rail (js/plantrace.js, js/templates.js, js/services_panel.js, js/practice.js). */
(function(){
  if(window.SC_HEADLESS || typeof document==='undefined') return;
  const KEY='spacecraft.railOpen';
  const SVG={
    plan:'<path d="M4 4h16v16H4zM4 11h7v9M11 4v4M15 11h5" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
    furnish:'<path d="M5 12V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4M3 12h18v5H3zM5 17v2M19 17v2" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>',
    services:'<path d="M3 6h18M6 6v3a6 6 0 0 0 12 0V6M12 15v5M9 20h6" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>',
    room:'<path d="M5 19h14M7 19V9l5-4 5 4v10" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M10 13h4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    ceiling:'<path d="M3 6h18M6 6l2 4h8l2-4" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="9" cy="14" r="1" fill="currentColor"/><circle cx="15" cy="14" r="1" fill="currentColor"/>',
    paint:'<path d="M5 4h11v5H5zM16 6.5h3v5h-8v3" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 14.5h2v6h-2z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
    wallpaper:'<path d="M5 4h14v16H5z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M5 9l4-3 4 3 6-4M5 15l4-3 4 3 6-4" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>',
    light:'<path d="M9 17h6M10 20h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  };
  const CSS=`#tools .sc-prim{ width:52px; display:flex; flex-direction:column; align-items:center; gap:4px; padding:9px 0; border:none; background:none; color:var(--grey,#646363); border-radius:12px; font-size:9.5px; font-weight:700; position:relative; cursor:pointer; font-family:inherit; }
  #tools .sc-prim svg{ width:20px; height:20px; } #tools .sc-prim:hover{ background:#f3f5f9; }
  #tools .sc-prim:after{ content:''; position:absolute; right:3px; top:13px; border:3.5px solid transparent; border-left-color:#b9bec8; }
  #tools .sc-grp.open>.sc-prim:after{ border-left-color:transparent; border-top-color:#284180; top:15px; right:1px; }
  #tools .sc-grp.has-on>.sc-prim, #tools .sc-grp.open>.sc-prim{ color:#284180; } #tools .sc-grp.has-on>.sc-prim{ background:#EAF4FB; }
  #tools .sc-grp{ display:flex; flex-direction:column; align-items:center; border-radius:13px; }
  #tools .sc-grp.open{ background:#f5f7fb; padding-bottom:4px; }
  #tools .sc-sub{ display:none; flex-direction:column; align-items:center; gap:1px; }
  #tools .sc-grp.open .sc-sub{ display:flex; }
  #tools .sc-sub .tool{ width:48px; padding:6px 0; font-size:9px; } #tools .sc-sub .tool svg{ width:17px; height:17px; }`;
  const $=id=>document.getElementById(id);
  let open=null; try{ open=localStorage.getItem(KEY); }catch(e){}

  function sub(id, label, svg, fn, title){ const b=document.createElement('button'); b.className='tool'; b.id=id; b.type='button'; b.title=title||label;
    b.innerHTML=`<svg viewBox="0 0 24 24" fill="none">${svg}</svg>${label}`; b.onclick=fn; return b; }
  function group(key, label, svg, kids, onPrim){
    const g=document.createElement('div'); g.className='sc-grp'; g.dataset.grp=key;
    const p=document.createElement('button'); p.type='button'; p.className='sc-prim'; p.dataset.prim=key; p.innerHTML=`<svg viewBox="0 0 24 24" fill="none">${svg}</svg>${label}`;
    p.onclick=()=>{ const was=g.classList.contains('open'); setOpen(was ? null : key); if(!was && onPrim) onPrim(); };
    const s=document.createElement('div'); s.className='sc-sub'; kids.filter(Boolean).forEach(k=>s.appendChild(k));
    g.append(p, s); return g; }
  function setOpen(key){ open=key; try{ localStorage.setItem(KEY, key||''); }catch(e){}
    document.querySelectorAll('#tools .sc-grp').forEach(g=>put(g, 'open', g.dataset.grp===key)); }
  // the primary of the tool or panel in use is marked
  // (a class is set only when it changes: the rail is watched for class changes, so setting it again would loop)
  const put=(el, c, on)=>{ if(el && el.classList.contains(c)!==!!on) el.classList.toggle(c, !!on); };
  function mark(){ const svOpen=!!($('svPanel') && $('svPanel').style.display!=='none'), libOpen=!document.querySelector('.ed-app.lib-off');
    document.querySelectorAll('#tools .sc-grp').forEach(g=>put(g, 'has-on', !!g.querySelector('.sc-sub .tool.on') || (g.dataset.grp==='services' && svOpen) || (g.dataset.grp==='furnish' && libOpen))); }

  function build(){
    const rail=$('tools'); if(!rail || rail.dataset.tiers) return;
    const T=t=>rail.querySelector(`.tool[data-tool="${t}"]`);
    if(!T('room') || !$('libToggle') || !$('svTool')) return setTimeout(build, 400);   // the rail is still being filled
    rail.dataset.tiers='1';
    const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);
    // Plan: the drawing tools, as they are
    const plan=group('plan', 'Plan', SVG.plan, [T('room'), T('door'), T('window'), T('opening'), T('st-column'), T('st-beam'), T('st-jog'), $('planTool'), $('homesTool')]);   // columns, beams, wall steps: js/structure.js
    // Furnish: what this room is missing, then the whole catalogue (the drawer, js/finder.js)
    const lib=$('libToggle'); lib.lastChild.textContent='Catalogue'; lib.title='The whole catalogue: find anything to add';
    const smart=sub('fsTool', 'For room', SVG.room, ()=>window.SCFurnish && SCFurnish.open(), 'What the selected room has and is missing, with what fits it');
    const furnish=group('furnish', 'Furnish', SVG.furnish, [smart, lib], ()=>window.SCFurnish && SCFurnish.open());
    // Services: one panel (js/services_panel.js), a secondary for each of its tabs
    const S=k=>()=>window.SCServices && SCServices.open(k);
    const sv=$('svTool'); sv.style.display='none';
    const services=group('services', 'Services', SVG.services, [
      sub('svCeil', 'Ceiling', SVG.ceiling, S('ceiling'), 'False ceilings, room by room'), sub('svPaint', 'Paint', SVG.paint, S('paint'), 'Wall paint, room by room'),
      sub('svPaper', 'Wallpaper', SVG.wallpaper, S('wallpaper'), 'Feature-wall wallpaper, room by room'), sub('svPower', 'Lighting', SVG.light, S('power'), 'Lighting and electrical, room by room'), $('rfPaint')],
      S('ceiling'));
    // in order: Select, Pan, Plan, Furnish, Services, then what was below (Delete, Practice)
    const after=T('pan'); after.after(plan); plan.after(furnish); furnish.after(services);
    [...rail.querySelectorAll(':scope > .tool-sep')].forEach((s, i)=>{ if(i===0) s.remove(); });    // the line between drawing and furnishing is the groups now
    setOpen(open);
    // keep the marks with the tool, the drawer and the services panel
    new MutationObserver(mark).observe(rail, { attributes:true, subtree:true, attributeFilter:['class'] });
    new MutationObserver(mark).observe(document.querySelector('.ed-app'), { attributes:true, attributeFilter:['class'] });
    document.addEventListener('click', ()=>setTimeout(mark, 50), true);
    // a plan tool by its key (R, D, W, O) opens Plan
    if(typeof window.setTool==='function'){ const _s=window.setTool; window.setTool=function(t){ const r=_s.apply(this, arguments); if(['room','door','window','opening','st-column','st-beam','st-jog'].includes(t) && open!=='plan') setOpen('plan'); mark(); return r; }; }
    mark();
  }
  const go=()=>setTimeout(build, 600);
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', go); else go();
  window.SCRail={ open:setOpen };
})();

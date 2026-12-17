/* ===================== SpaceCraft v4 — the agent's tools =====================
   Every tool is one thing the designer used to do with a button, run through the engine's own functions (the same
   ones v3's panels, the journey player and design chat call), so the plan, the design, 3D, the quotation, autosave and
   Homebook all stay in step. Each returns plain JSON for the model, with `home`: where things stand after it.
   Nothing here throws at the model: a step that can't run says why, and the agent decides what to do next.
   Loaded after js/journey.js (it reuses the journey player's steps) and before js/agent.js. */
(function(){
  const sleep=ms=>new Promise(r=>setTimeout(r, ms));
  const until=async(ok, ms, every)=>{ const t0=Date.now(); while(!ok()){ if(Date.now()-t0>ms) return false; await sleep(every||250); } return true; };
  const strip=s=>String(s==null?'':s).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const lakh=n=>n ? Math.round(n/1e3)/100 : null;                                // 1234567 → 12.35 (lakh)
  const inr=n=>(n==null||isNaN(n)) ? null : '₹'+Math.round(n).toLocaleString('en-IN');
  const rooms=()=>layer.find('.room');
  const units=()=>layer.find('.modular');
  const roomName=r=>r ? (r.getAttr('roomLabel')||'Room') : null;
  const findRoom=name=>{ const n=String(name||'').trim().toLowerCase(); return rooms().find(r=>String(r.getAttr('scid')||'').toLowerCase()===n) || rooms().find(r=>roomName(r).toLowerCase()===n) || rooms().find(r=>roomName(r).toLowerCase().startsWith(n)) || null; };
  const fail=msg=>{ const e=new Error(msg); e.tool=true; throw e; };
  const J=window.SCJourney && SCJourney.steps;

  // where things stand: every tool's answer carries it, so the agent never has to guess
  function home(){
    const P=window.SC_PROJECT||{}, c=(typeof currentCustomer!=='undefined' && currentCustomer)||null, n=units().length;
    let q=null; try{ if(n) q=quoteTotals(); }catch(e){}
    return { open: !!(c || rooms().length), id: P.rosterId || P.tempId || P.key || null, source: P.source || 'none',
      name: (window.SC_HOME||{}).name || null, customer: c ? c.name : null,
      plan: rooms().length ? ((window.PLAN_STATE||{}).status || 'draft') : 'none', rooms: rooms().length, units: n,
      option: window.SCOptions && SCOptions.active() ? SCOptions.active().name : null,
      locked: !!(window.SCLock && SCLock.locked()),
      budget: c && c.signals ? inr(c.signals.budgetPeak) : null,
      customer_pays: q ? inr(q.payable) : null,
      vastu: (()=>{ const a=window.SC_HOME && SC_HOME.agent; return a && a.home===SCHomes.projectKey() && a.vastu && a.vastu.on ? 'on, north '+(a.vastu.north||'not set') : 'off'; })() };
  }

  /* ---------------- homes ---------------- */
  // every project the designer can open, from three places: Homebook's open projects (the sandbox ledger), the homes saved in
  // SpaceCraft, and the plans that open as a temporary home. Shared by the Projects picker (js/agent.js) and list_homes.
  async function projects(){
    const saved=(await SCHomes.list().catch(()=>[])) || [], byRoster={};
    saved.forEach(h=>{ if(h.rosterId) byRoster[h.rosterId]=h; });
    const persona=id=>{ const k=Object.keys(window.ROSTER_IDS||{}).find(x=>ROSTER_IDS[x]===id); return k && CUSTOMERS[k] ? CUSTOMERS[k].name : null; };
    let roster=[], rosterError=null;
    try{ const ctl=new AbortController(), t=setTimeout(()=>ctl.abort(), 2500);
      const r=await fetch(`${(window.RosterLink||{}).url || 'http://127.0.0.1:5280'}/api/orders?persona=order_desk&brand=homelane&status=all&sort=customer`, { signal:ctl.signal }); clearTimeout(t);
      roster=r.ok ? ((await r.json()).rows || []) : []; if(!r.ok) rosterError='Homebook answered '+r.status; }
    catch(e){ rosterError='Homebook is not running (OMS Alterego, oms-console/server: npm run sandbox).'; }
    return {
      roster:roster.map(o=>{ const h=byRoster[o.id]; return { id:o.id, name:persona(o.id) || (o.customer!==o.id ? o.customer : null), status:o.statusLabel || o.status || null, stage:o.stage || null,
        config:o.config || null, city:o.city || null, showroom:o.showroom || null, designed:!!(h && h.units), customer_pays:h && h.payable ? inr(h.payable) : null, saved:h ? h.savedAt : null }; }),
      saved:saved.filter(h=>!h.rosterId || !roster.some(o=>o.id===h.rosterId)).map(h=>({ id:h.rosterId || h.tempId || h.id, name:h.name || null, home:h.homeName || null, bhk:h.bhk || null,
        designed:!!h.units, units:h.units || 0, customer_pays:h.payable ? inr(h.payable) : null, saved:h.savedAt || null })),
      plans:(window.TEMP_HOMES||[]).map(t=>({ id:t.id, name:t.name, about:t.line, bhk:t.bhk, starting_budget_lakh:t.budget })),
      rosterError };
  }
  async function list_homes(){ const p=await projects(); return { open_projects_in_roster:p.roster, saved_homes:p.saved, plans_with_ids:p.plans, note:p.rosterError || undefined }; }
  async function open_home({ id }){
    if(!id) fail('Which home? Give a customer ID, a plan ID (TMP-…) or a saved home.');
    const r=await J.open({ id:String(id) });
    return { opened:true, needs: r.needs==='trace' ? 'The customer shared a floor plan: it is being traced on screen. Call finish_plan_import next.' : r.needs==='reveal' ? 'The plan is ready: capture the brief, then design_home.' : 'It has a design already.',
      brief: get_brief(), home:home() };
  }
  function start_new_home({ name, bhk, city, society, budget_lakh }){
    SCHomes.startClean({ name:name||'New home', bhk:bhk||'', city:city||'', society:society||'', budget:budget_lakh ? String(budget_lakh) : '' });
    return { started:true, next:'It has no floor plan yet: ask for one (a photo or PDF of the plan) and call import_floor_plan, or open one of the plans_with_ids instead.', home:home() };
  }

  /* ---------------- the floor plan ---------------- */
  // an image or PDF the person sent, by the id the chat gave it (img1, img2 …): js/agent.js keeps them
  async function import_floor_plan({ attachment }){
    if(!home().open) fail('Open or start a home first: the plan belongs to a home (start_new_home, or open_home).');
    if(window.SCLock && SCLock.locked()) fail('The quotation is locked: unlock it before changing the plan.');
    const f=window.SCAgent && SCAgent.file(attachment); if(!f) fail(`No attachment "${attachment}". The person has to send the plan in the chat first.`);
    await PlanTrace.openWith(f);                             // traced where they can see it; Claude starts reading the names and sizes
    return finish_plan_import();
  }
  async function finish_plan_import(){
    const T=PlanTrace._state, modal=()=>document.getElementById('ptModal');
    if(!modal()) return rooms().length ? { already:'The plan is on the canvas.', checks:planChecks(), home:home() } : fail('No plan is being imported.');
    await until(()=>T.match || (T.det && T.showN==null && !T.reading && !/Loading|Finding walls|Checking/.test(T.status||'')), 90000, 300);
    if(T.match){                                             // a plan confirmed before: it comes in final, with what designs taught it
      const b=modal().querySelector('[data-a=usematch]'); if(!b) fail('The confirmed plan was not offered.');
      b.click(); await until(()=>rooms().length && window.SC_PLAN && SC_PLAN.id===T.match.id, 15000); await sleep(500);
      return { matched:T.match.name, final:true, note:'This plan was confirmed before, so it arrives final.', home:home() };
    }
    if(!T.det || !T.det.ok) fail(strip(T.status) || 'The plan could not be traced. Ask for a cleaner copy: a builder or architect plan, not a photo of a screen.');
    await until(()=>!T.reading, 90000, 300);
    if(!T.pxPerFt) fail('The rooms were traced, but no room sizes could be read to set the scale. Ask the person for one measurement (for example the living room width) and say so.');
    const read=T.rooms.filter(r=>r.type!=='shaft').map(r=>({ name:r.name || '(unnamed)', type:r.type || null, printed:r.printed || null }));
    const b=modal().querySelector('[data-a=apply]'); if(!b || b.disabled) fail('The trace is not ready to use.');
    b.click(); await until(()=>!modal() && rooms().length, 10000); await sleep(400);
    return { traced:read.length, rooms:read, scale:T.scaleSrc || null, printed_but_not_traced:(T.missedList||[]).map(m=>m.name), notes:T.notes || null, checks:planChecks(), home:home() };
  }
  function planChecks(){ return window.PlanStage ? PlanStage.checks().map(c=>({ level: c.lvl==='err' ? 'blocks' : c.lvl==='warn' ? 'warning' : 'ok', text:strip(c.text) })) : []; }
  // every room (each part of a room in parts on its own), where it sits from the plan's top-left corner, in feet
  function roomList(){
    const R=rooms(), x0=Math.min(...R.map(r=>r.x())), y0=Math.min(...R.map(r=>r.y())), f=v=>Math.round(v/FT*10)/10, seen={};
    return R.map(r=>{ const n=roomName(r); seen[n]=(seen[n]||0)+1;
      return { name:n, part:seen[n], type:r.getAttr('rtype')||null, left_ft:f(r.x()-x0), top_ft:f(r.y()-y0), width_ft:f(r.width()), depth_ft:f(r.height()) }; });
  }
  function check_plan(){ return { checks:planChecks(), rooms:roomList(), home:home() }; }
  const RTYPE={ bedroom:'bed', living:'living', dining:'living', kitchen:'kitchen', toilet:'toilet', dress:'dress', utility:'utility', passage:'passage', balcony:'balcony', foyer:'vestibule', service:'service', study:'study', pooja:'pooja', store:'store', other:'room' };
  function fix_room({ room, new_name, type }){
    if((window.PLAN_STATE||{}).status==='final') fail('The plan is final. Changing rooms means reopening it, which clears the design: ask first, then call reopen_plan.');
    const r=findRoom(room); if(!r) fail(`No room called "${room}". Rooms: ${rooms().map(roomName).join(', ')}.`);
    selectNode(r);
    if(new_name) PlanStage.rename(new_name);
    if(type){ if(!RTYPE[type]) fail(`type is one of ${Object.keys(RTYPE).join(', ')}`); PlanStage.retype(RTYPE[type]); }
    selectNode(null);
    return { room:roomName(r), type:r.getAttr('rtype'), checks:planChecks(), home:home() };
  }
  // cut a room in two (a kitchen, dining or balcony a blurry trace merged into a bigger room); the new part takes the name,
  // and the printed size when the plan prints a room by that name
  function split_room({ room, part, cut, at_ft, new_name, new_type, new_part_at }){
    if((window.PLAN_STATE||{}).status==='final') fail('The plan is final: reopen it first (that clears the design), so ask before.');
    const first=findRoom(room); if(!first) fail(`No room called "${room}". Rooms: ${[...new Set(rooms().map(roomName))].join(', ')}.`);
    const ps=rooms().filter(x=>roomName(x)===roomName(first)), r=ps[(part||1)-1]; if(!r) fail(`${roomName(first)} has ${ps.length} part(s).`);
    if(new_type && !RTYPE[new_type]) fail(`new_type is one of ${Object.keys(RTYPE).join(', ')}`);
    const vertical=cut==='vertical', len=(vertical ? r.width() : r.height())/FT;
    if(!(at_ft>=1.5 && at_ft<=len-1.5)) fail(`at_ft must be between 1.5 and ${(len-1.5).toFixed(1)}: the ${vertical ? 'width' : 'depth'} of this part is ${len.toFixed(1)} ft.`);
    const at=(vertical ? r.x() : r.y())+at_ft*FT;
    const n=PlanStage.splitRoom(r, vertical, at, new_name ? { name:new_name, type:new_type||'other' } : null, new_part_at==='start' ? true : new_part_at==='end' ? false : null);
    if(!n) fail('The room could not be split there.');
    if(new_name){ selectNode(n); PlanStage.rename(new_name); if(new_type) PlanStage.retype(RTYPE[new_type]); selectNode(null); }
    layer.batchDraw();
    return { new_room:roomName(n), size_ft:(n.width()/FT).toFixed(1)+' x '+(n.height()/FT).toFixed(1), checks:planChecks(), rooms:roomList(), home:home() };
  }
  function add_doors_and_windows(){ PlanStage.addOpenings(); return { checks:planChecks(), home:home() }; }
  // a door in the wall two rooms share (every part of a room in parts counts), on the longest stretch they share
  function add_door({ from_room, to_room, sliding }){
    if((window.PLAN_STATE||{}).status==='final') fail('The plan is final: reopen it first (that clears the design), so ask before.');
    const parts=name=>{ const r=findRoom(name); return r ? rooms().filter(x=>roomName(x)===roomName(r)) : []; };
    const A=parts(from_room), B=parts(to_room);
    if(!A.length) fail(`No room called "${from_room}". Rooms: ${[...new Set(rooms().map(roomName))].join(', ')}.`);
    if(!B.length) fail(`No room called "${to_room}". Rooms: ${[...new Set(rooms().map(roomName))].join(', ')}.`);
    let best=null;
    A.forEach(a=>neighborsAll(a).filter(nb=>B.includes(nb.node)).forEach(nb=>{ if(!best || nb.b-nb.a>best.nb.b-best.nb.a) best={ a, nb }; }));
    if(!best) fail(`${roomName(A[0])} and ${roomName(B[0])} don't share a wall, so a door can't join them. Rooms next to ${roomName(A[0])}: ${[...new Set(A.flatMap(a=>neighborsAll(a).map(nb=>roomName(nb.node))))].join(', ') || 'none'}.`);
    if((best.nb.b-best.nb.a)/FT<2) fail('The wall they share is under 2 ft: too short for a door.');
    addDoorPair(best.a, best.nb.side, best.nb, sliding ? 5 : 2.9, !!sliding);
    updateSummary(); if(PlanStage.render) PlanStage.render(); layer.batchDraw();
    return { door:`${roomName(A[0])} ↔ ${roomName(B[0])}`, checks:planChecks(), home:home() };
  }
  async function finalize_plan(){ const r=await J.confirmPlan(); return { final:true, already:!!r.already, home:home() }; }
  function reopen_plan(){ if(window.SCLock && SCLock.locked()) fail('The quotation is locked: unlock it first.'); PlanStage.edit(); return { plan:(window.PLAN_STATE||{}).status, note:'The plan is a draft again; the design on it is cleared.', home:home() }; }

  /* ---------------- everything the home knows: the brief in full; briefs and plans to put on a home ---------------- */
  // PD, 15 Oct 2026: "if the brief was created in the background and it's in the data, it should be accessible by the bot".
  const skuName=id=>{ const o=(typeof SKUS!=='undefined' && SKUS[id]) || null; return o ? o.name : id; };
  const styleName=id=>{ const st=id && window.SCStyles && SCStyles.get(id); return st ? st.name : id; };
  function get_brief(){
    const c=(typeof currentCustomer!=='undefined' && currentCustomer)||null; if(!c) fail('No home is open.');
    const s=c.signals||{}, sc=c.salesCall||{}, sf=c.salesforce||{}, p=c.purpose||{}, P=window.SC_PROJECT||{}, ro=c.roster||{};
    const st=s.styles ? { kitchen:styleName(s.styles.kitchen)||null, tv:styleName(s.styles.tv)||null,
      wardrobes: s.styles.wardrobe && typeof s.styles.wardrobe==='object' ? Object.fromEntries(Object.entries(s.styles.wardrobe).map(([k,v])=>[k==='*' ? 'every bedroom' : k, styleName(v)])) : styleName(s.styles.wardrobe)||null } : null;
    const temp=(P.source==='temp' && !c.briefFrom) || s.derived==='temp';
    return {
      source: temp ? 'A temporary home: no customer brief was captured here, only a starting budget. Ask how the household lives, or put a customer\'s brief on it with use_brief.'
        : c.briefFrom ? `The brief of ${c.briefFrom}, put on this home` : P.source==='roster' ? 'The customer\'s brief, from their meetings (Homebook)' : P.source==='clean' ? 'Captured here' : 'The customer\'s brief',
      customer:{ name:c.name, id:P.rosterId || P.tempId || c.id || null, designer:c.designer || null, stage:c.stage || null },
      home:{ project:sf.project || (ro.site||{}).project || null, config:sf.config || null, area_sqft:sf.area || null, city:sf.city || ro.city || null, intent:sf.intent || null, meeting:sf.meeting || null, move_in:ro.moveIn || null },
      budget:{ customer_pays:s.budgetPeak ? inr(s.budgetPeak) : null, as_they_said_it:sc.budget || null },
      household:sc.occupants || null, notes:sc.notes || null,
      likes:s.stylePrefs || [], avoid:s.avoid || [], must_haves:s.mustHaves || [], asked_for:(s.wants||[]).map(skuName),
      styles_chosen:st, finish:s.finish || null, counter:s.counter || null, decor:s.decor || null, decor_recommended:s.decorRecommend || null,
      purpose:p.head ? { head:p.head, lead:p.lead || null, points:p.points || [] } : null,
      brief_sections:c.brief || null,
      conversation:c.transcript && c.transcript.text ? String(c.transcript.text).slice(0, 4000) : null,
      persona:currentParams ? currentParams.summary : null,
      the_design_will:(briefOf()||{}).the_design_will || null,
      home_now:home() };
  }
  // the briefs SpaceCraft has: the sample customers (data/personas.js), four of them the Homebook test homes
  function list_briefs(){
    const ids=window.ROSTER_IDS||{};
    return { briefs:(window.CUSTOMER_ORDER||Object.keys(CUSTOMERS)).map(k=>CUSTOMERS[k] && CUSTOMERS[k].signals && CUSTOMERS[k].persona && !CUSTOMERS[k].tempId && !['temp','clean','agent'].includes(CUSTOMERS[k].signals.derived) && !CUSTOMERS[k].briefFrom ? { key:k, name:CUSTOMERS[k].name, roster_id:ids[k] || null,
      household:(CUSTOMERS[k].salesCall||{}).occupants || null, budget:inr(CUSTOMERS[k].signals.budgetPeak), home:[(CUSTOMERS[k].salesforce||{}).config, (CUSTOMERS[k].salesforce||{}).project].filter(Boolean).join(' at ') || null,
      must_haves:CUSTOMERS[k].signals.mustHaves || [], in_short:(CUSTOMERS[k].purpose||{}).head || null } : null).filter(Boolean) };
  }
  function use_brief({ customer }){
    const c=(typeof currentCustomer!=='undefined' && currentCustomer)||null; if(!c) fail('Open a home first.');
    if(window.SCLock && SCLock.locked()) fail('The quotation is locked: unlock it first.');
    const P=window.SC_PROJECT||{};
    if(!['temp','clean'].includes(P.source)) fail('This home has its own customer and brief. A brief can be put on a temporary home (TMP-…) or a new one.');
    const q=String(customer||'').toLowerCase(), k=Object.keys(CUSTOMERS).find(x=>x===q || String(CUSTOMERS[x].name||'').toLowerCase().includes(q) || String((window.ROSTER_IDS||{})[x]||'').toLowerCase()===q);
    const src=k && CUSTOMERS[k]; if(!src || !src.signals || !src.persona) fail(`No brief "${customer}". list_briefs shows them.`);
    ['salesforce','salesCall','transcript','signals','persona','purpose','narrate','brief'].forEach(f=>{ if(src[f]!==undefined) c[f]=JSON.parse(JSON.stringify(src[f])); });
    c.briefFrom=src.name; c.stage='visit';
    const key=c.__key || Object.keys(CUSTOMERS).find(x=>CUSTOMERS[x]===c); if(key) selectCustomer(key);
    if(c.signals.budgetPeak) SCHomes.setBudget(c.signals.budgetPeak);
    SCHomes.changed();
    return { using:`The brief of ${src.name}`, brief:get_brief(), next: units().length ? 'The design on screen was made from the old brief: design_home again (it replaces the design) once the designer agrees.' : 'design_home lays the home out from it.', home:home() };
  }
  // the confirmed floor plans: traced once, checked and final; any of them can go on a home without tracing again
  async function list_plans(){
    const rows=(await PlanLib.list())||[], tmp=window.TEMP_HOMES||[];
    return { plans:rows.map(r=>({ id:r.id, name:r.name, bhk:r.bhk || null, sqft_inside:r.sqft || null, rooms:r.rooms, version:r.version, learned_from_designs:r.learned || [],
      opens_as:(tmp.find(t=>t.plan && (t.plan.id===r.id || 'template-'+t.plan.id===r.id))||{}).id || null })), on_screen:(window.SC_PLAN||{}).id || null };
  }
  async function use_plan({ plan_id }){
    if(!home().open) fail('Open or start a home first: start_new_home for someone new.');
    if(window.SCLock && SCLock.locked()) fail('The quotation is locked: unlock it first.');
    const keep=Object.assign({}, window.SC_HOME||{});
    if(typeof clearDesign==='function') clearDesign();
    if(window.SCOptions && SCOptions.reset) SCOptions.reset();
    await PlanLib.use(plan_id);
    if(!rooms().length) fail(`No plan "${plan_id}" in the library: list_plans shows them.`);
    const p=window.SC_HOME||{};
    window.SC_HOME=Object.assign(keep, { line:[p.name, p.line].filter(Boolean).join(' · ') });          // the home stays this home; the plan is the library's
    SCHomes.changed(); setView('2d'); zoomFit();
    return { plan:p.name, final:true, rooms:rooms().length, checks:planChecks().filter(c=>c.level!=='ok'), next:'The plan is final: design_home lays the home out from the brief.', home:home() };
  }

  /* ---------------- the brief ---------------- */
  // what the reveal reads (js/hl_reveal.js planFor): budget, style words and must-haves
  function briefOf(){
    const c=(typeof currentCustomer!=='undefined' && currentCustomer)||null; if(!c) return null;
    const s=c.signals||{}, text=[...(s.mustHaves||[]), ...(s.stylePrefs||[])].join(' ').toLowerCase(), b=s.budgetPeak||0;
    return { budget_lakh:lakh(b), style:s.stylePrefs||[], must_haves:s.mustHaves||[], household:(c.salesCall||{}).occupants || null, notes:(c.salesCall||{}).notes || null,
      the_design_will: { kitchen: b>=1500000 || /no sharp corners|handleless|gloss/.test(text) ? 'handleless (Gola)' : 'with handles',
        wardrobes: /slider|sliding|statement wardrobe/.test(text) ? 'sliding' : 'hinged', tv_unit: /floating|hanging|wall[- ]?mounted|wall[- ]?hung|suspended|float/.test(text) ? 'wall-hung' : 'on the floor',
        pantry: /storage/.test(text), puja_unit: /pooja|puja/.test(text), island: /island/.test(text), study_table: /study|desk|wfh/.test(text), starting_grade: currentParams ? currentParams.startGrade : null } };
  }
  const personaFor=b=> b>=2500000 ? { visionary:0.5, analyst:0.3, sprinter:0.2 } : b>=1500000 ? { analyst:0.45, visionary:0.25, sprinter:0.3 } : b>=1000000 ? { analyst:0.4, saver:0.4, sprinter:0.2 } : { saver:0.6, analyst:0.3, sprinter:0.1 };
  function set_brief({ budget_lakh, style, must_haves, household, notes }){
    const c=(typeof currentCustomer!=='undefined' && currentCustomer)||null; if(!c) fail('Open or start a home first.');
    if(window.SCLock && SCLock.locked()) fail('The quotation is locked: unlock it to change the brief.');
    const s=c.signals=c.signals||{ wants:[], stylePrefs:[], mustHaves:[] };
    if(budget_lakh>0){ s.budgetPeak=Math.round(budget_lakh*1e5); if(!c.persona || ['temp','clean','agent'].includes(s.derived)) c.persona=personaFor(s.budgetPeak); s.derived=s.derived||'agent'; }
    if(Array.isArray(style)) s.stylePrefs=style.map(String);
    if(Array.isArray(must_haves)) s.mustHaves=must_haves.map(String);
    s.wants=s.wants||[];
    c.salesCall=Object.assign({}, c.salesCall||{}, household!=null ? { occupants:household } : {}, notes!=null ? { notes } : {}, s.budgetPeak ? { budget:'₹'+(s.budgetPeak/1e5).toFixed(1)+'L' } : {});
    c.brief=Object.assign({}, c.brief||{}, s.budgetPeak ? { Budget:[inr(s.budgetPeak)+' (what the customer pays)'] } : {}, s.stylePrefs.length ? { Style:s.stylePrefs } : {}, s.mustHaves.length ? { NonNegotiables:s.mustHaves } : {});
    if(!c.persona) return { saved:true, note:'Saved. A budget is still needed before the home can be designed.', brief:briefOf(), home:home() };
    const key=c.__key || Object.keys(CUSTOMERS).find(k=>CUSTOMERS[k]===c); if(key) selectCustomer(key);
    if(s.budgetPeak) SCHomes.setBudget(s.budgetPeak);
    SCHomes.changed();
    return { saved:true, brief:briefOf(), next: units().length ? 'The design on screen was made from the old brief: design_home again to follow this one (it replaces the design), or change it piece by piece.' : 'design_home lays the home out from this brief.', home:home() };
  }

  /* ---------------- design ---------------- */
  async function design_home(){
    if(!rooms().length) fail('No plan yet: open a home with a plan, or import the floor plan first.');
    if((window.PLAN_STATE||{}).status!=='final'){ const c=planChecks().filter(x=>x.level==='blocks'); if(c.length) fail('The plan has to be fixed before designing: '+c.map(x=>x.text).join(' ')); await J.confirmPlan(); }
    const r=await J.reveal();
    const per={}; units().forEach(g=>{ const n=roomName(roomOf(g))||'Other'; per[n]=(per[n]||0)+1; });
    return { designed:true, units_by_room:per, kitchen_style:r.kitchen ? (SCStyles.get(r.kitchen)||{}).name || r.kitchen : null,
      decisions:SCRules.notes().map(n=>({ decision:n, rules:SCRules.rulesForNote(n).map(x=>x.id) })), review:SCRules.review(), quote:quoteOf(), home:home(),
      // the first cut is fitted to the budget (js/budget_fit.js): say what it came to, and what changed to fit
      budget_fit:budgetFit(), add_back:window.SCBudgetFit && SCBudgetFit.addBacks ? SCBudgetFit.addBacks() : [] };
  }
  function budgetFit(){
    const r=window.SCBudgetFit && SCBudgetFit.last; if(!r || r.home!==((window.SC_HOME||{}).id||null)) return null;   // only this home's fit
    // the budget is the whole order (PD, 11 Dec 2026: "The budget is the whole order, including home decor services and other elements"); a fit before then was measured on the woodwork
    return { budget:inr(r.target), measured_on:r.measure==='woodwork' ? 'the woodwork after its discount; appliances, loose furniture, services and the design fee are on top' : 'the whole order', whole_order:r.payable!=null ? inr(r.payable) : undefined, may_run_over_by:inr(r.allow), [r.what==='First cut' ? 'first_cut_was' : 'was']:inr(r.before), now:inr(r.after), within_budget:r.met, over_by:r.after>r.target ? inr(r.after-r.target) : null,
      changes:r.steps.map(s=>s.what+(s.items.length ? ` (${s.items.reduce((a,i)=>a+(i.n||1),0)})` : '')),
      note:r.met ? 'Fitted to the budget. Tell the customer what was left out and that any of it can come back, at its price. Do not add it back yourself: only when the designer or customer asks, and say what it adds.' : 'The brief needs more than the budget allows even at its leanest: say so, and ask about scope or budget.' };
  }
  // the design as the edit tools see it: ids for rooms (r…), units (m…) and loose pieces (f…)
  function get_design({ room }={}){
    const d=SCChat.designSnapshot(), rid=room ? (d.rooms.find(r=>r.name.toLowerCase()===String(room).toLowerCase()) || d.rooms.find(r=>r.name.toLowerCase().startsWith(String(room).toLowerCase())) || {}).id : null;
    if(room && !rid) fail(`No room called "${room}". Rooms: ${d.rooms.map(r=>r.name).join(', ')}.`);
    const keep=x=>!rid || x.room_id===rid;
    return { rooms:d.rooms.filter(r=>!rid || r.id===rid), units:d.modular.filter(keep).map(({ id, name, code, room_id, wall, width_mm, finish, grade, brand, price })=>({ id, name, code, room_id, wall, width_mm, finish, grade, brand, price })),
      loose:d.loose.filter(keep), styles:{ kitchen:(SCStyles.current('kitchen')||{}).name || null }, totals:d.totals, home:home() };
  }
  // edits in design chat's own vocabulary (js/chat.js): validated against the canvas and catalogue, measured, applied, undoable
  function change_design({ summary, actions }){
    if(window.SCLock && SCLock.locked()) fail('The quotation is locked: unlock it to change the design.');
    if(!units().length) fail('There is no design yet: design_home first.');
    const t=SCChat._ingest(summary||'change', { reply:summary||'', actions:(actions||[]).filter(a=>a && a.op!=='offer_options') });
    const steps=(t.steps||[]).map(s=>({ change:s.text, ok:!s.error, why_not:s.error||undefined, note:s.note||undefined }));
    if(t.state!=='pending') return { applied:false, steps, reason: steps.length ? 'None of these changes could be made.' : 'No changes given.', home:home() };
    SCChat._apply();
    const a=SCChat._state.turns[SCChat._state.turns.length-1];
    if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    return { applied:true, steps:a.steps.map(s=>({ change:s.text, ok:!s.error, why_not:s.error||undefined, warning:s.warn||undefined, note:s.note||undefined })),
      customer_pays:{ before:inr(a.before.payable), after:inr(a.after.payable) }, review:SCRules.review(), home:home() };
  }
  function undo_last_change(){ const before=units().length ? quoteTotals().payable : 0; SCUnitTools.undo(); if(typeof refresh3DIfActive==='function') refresh3DIfActive();
    return { undone:true, customer_pays:{ before:inr(before), after:units().length ? inr(quoteTotals().payable) : null }, review:units().length ? SCRules.review() : null, home:home() }; }
  function review_design(){ if(!rooms().length) fail('No plan yet.'); return { ...SCRules.review(), note:'Must-have issues have to be fixed or the design is not done; good-to-have ones need the designer\'s agreement to keep.', home:home() }; }
  function list_styles({ kind }){
    const k=kind==='wardrobe' || kind==='tv' ? kind : 'kitchen';
    // no white styles (PD, 15 Oct 2026): customers don't want them, so the agent is never offered one for an option
    return { kind:k, current:(SCStyles.current(k)||{}).name || null, styles:SCStyles.list(k).filter(s=>!(SCStyles.isWhite && SCStyles.isWhite(s))).map(s=>({ id:s.id, name:s.name, moods:s.moods||[], about:s.description||'' })) };
  }

  /* ---------------- options ---------------- */
  async function make_options({ options }){
    const r=await J.options({ list:(options||[]).map(o=>({ name:o.name, kitchen:o.kitchen_style, wardrobe:o.wardrobe_style, tv:o.tv_style })) });
    return { options:r.options.map(o=>({ id:o.id, name:o.name, customer_pays:inr(o.payable) })), showing:SCOptions.active().name, home:home() };
  }
  async function switch_option({ option }){ const r=await J.pick({ option }); return { showing:r.name, quote:quoteOf(), home:home() }; }
  function list_options(){ return { options:SCOptions.list().map(o=>({ id:o.id, name:o.name })), showing:SCOptions.active() ? SCOptions.active().name : null, home:home() }; }

  /* ---------------- money ---------------- */
  function quoteOf(){
    if(!units().length) return null;
    const q=quoteTotals(), by={};
    units().forEach(g=>{ const n=roomName(roomOf(g))||'Other'; by[n]=(by[n]||0)+(g.getAttr('price')||0); });
    layer.find('.sku').forEach(g=>{ if(!g.getAttr('accepted')) return; const n=roomName(roomOf(g))||'Other'; by[n]=(by[n]||0)+(g.getAttr('price')||0); });
    return { customer_pays:inr(q.payable), incl_gst:true, list_price:inr(q.listCore), discount:Math.round((q.disc||0)*100)+'%', budget:inr(currentParams && currentParams.budgetPeak),
      within_budget: currentParams && currentParams.budgetPeak ? q.payable<=currentParams.budgetPeak : null,
      // PD, 15 Oct 2026: what the customer pays may run over the budget by at most min(₹50,000, 5%)
      fits_budget_rule: currentParams && currentParams.budgetPeak && window.SCBudgetFit ? q.payable<=currentParams.budgetPeak+SCBudgetFit.allowance(currentParams.budgetPeak) : null,
      list_by_room:Object.fromEntries(Object.entries(by).map(([k,v])=>[k, inr(v)])), suggestions_outside_quote:q.recTotal ? inr(q.recTotal) : null };
  }
  // in the quote or an option (PD, 17 Oct 2026): a piece (sofa, TV, fridge, AC, fan, light, decor) by its id, or a room's
  // service (false ceiling, lighting, wallpaper, designer paint, electrical); js/editor.js setInQuote / setRoomService
  function quote_or_option({ piece_id, room, service, state }){
    if(window.SCLock && SCLock.locked()) fail('The quotation is locked: unlock it to change what is in the quote.');
    const before=units().length ? quoteTotals() : null;
    if(piece_id){
      if(window.SCChat && SCChat._ensureIds) SCChat._ensureIds();
      const n=layer.find('.sku').find(x=>x.getAttr('scid')===piece_id); if(!n) fail(`No piece ${piece_id}: get_design lists them (f… ids).`);
      if(!['quote','option'].includes(state)) fail('state for a piece is quote or option.');
      setInQuote(n, state==='quote');
    } else {
      const r=findRoom(room); if(!r) fail(`No room called "${room}".`);
      if(!['falseCeiling','lighting','wallpaper','painting','electrical'].includes(service)) fail('service is falseCeiling, lighting, wallpaper, painting or electrical.');
      if(!['off','option','quote'].includes(state)) fail('state for a service is off, option or quote.');
      setRoomService(service, state, r);
    }
    const q=quoteTotals();
    return { done:true, customer_pays:{ before:before ? inr(before.payable) : null, after:inr(q.payable) }, options_outside_the_price:inr(q.recTotal||0), home:home() };
  }
  function get_quote(){ if(!units().length) fail('There is no design to price yet.'); return { quote:quoteOf(), home:home() }; }
  // The same fit as the first cut (js/budget_fit.js, PD 15 Oct 2026): grades down first, then loose furniture to suggestions,
  // decor services and optional units, least essential first, until the customer pays at most min(₹50,000, 5%) over the budget.
  // Grades alone (editor.js fitToBudget) could not bring a ₹17L design to a ₹10.5L budget.
  function fit_to_budget({ budget_lakh }){
    if(!units().length) fail('There is no design yet.');
    if(window.SCLock && SCLock.locked()) fail('The quotation is locked.');
    if(budget_lakh>0){ const b=Math.round(budget_lakh*1e5); SCHomes.setBudget(b); if(typeof currentParams!=='undefined' && currentParams) currentParams.budgetPeak=b; }
    if(!window.SCBudgetFit){ fitToBudget(); const m=document.getElementById('reconModal'); if(m) m.remove(); return { result:strip((document.getElementById('fitResult')||{}).innerHTML), quote:quoteOf(), home:home() }; }
    if(!SCBudgetFit.fit({ what:'The design' })) fail('No budget yet: pass budget_lakh, or save one with set_brief.');
    // what the fit cut is the budget, not a designer's layout: the plan library starts from here, so it never learns the
    // cuts (js/planlib.js; 02's plan learned an empty living room from cuts like these on 15 Oct)
    if(window.PlanLib && PlanLib.markBaseline) PlanLib.markBaseline();
    if(SCHomes.changed) SCHomes.changed();
    return { result:strip((document.getElementById('fitResult')||{}).innerHTML), budget_fit:budgetFit(), add_back:SCBudgetFit.addBacks ? SCBudgetFit.addBacks() : [], quote:quoteOf(), review:SCRules.review(), home:home() };
  }
  // what a budget fit took out (js/budget_fit.js, PD 16 Oct 2026): listed, and put back where it was when asked
  function add_back_units({ which }){
    if(!window.SCBudgetFit || !SCBudgetFit.addBacks) fail('This SpaceCraft has no add-back list.');
    const list=SCBudgetFit.addBacks();
    if(!list.length) fail('Nothing was taken out for the budget on this design.');
    if(which==null || which==='') return { suggestions:list, quote:quoteOf() };
    if(window.SCLock && SCLock.locked()) fail('The quotation is locked.');
    const r=SCBudgetFit.addBack(/^\d+$/.test(String(which)) ? Number(which) : String(which));
    if(!r) fail(`No suggestion "${which}". There are: ${list.map(g=>g.index+': '+g.what).join('; ')}.`);
    if(r.error) fail(r.error);
    if(window.PlanLib && PlanLib.markBaseline) PlanLib.markBaseline();                  // a budget step, not a layout the plan should learn
    return { added:r.added, units:r.units, comes_to:inr(r.after), was:inr(r.before), within_budget_rule:r.within, suggestions_left:SCBudgetFit.addBacks(), quote:quoteOf(), home:home() };
  }

  /* ---------------- showing ---------------- */
  const MODALS=['quoteModal','reconModal','cmpModal','cmpZoom','bomModal','prModal','briefModal','deckModal','emailModal','tplModal'];
  function closeViews(){ MODALS.forEach(id=>{ const m=document.getElementById(id); if(m) m.remove(); }); if(window.Walk3D && Walk3D.active()) Walk3D.stop(); }
  async function show({ view, room }){
    closeViews();
    if(view==='plan'){ setView('2d'); window.dispatchEvent(new Event('resize')); await sleep(60); zoomFit(); }
    else if(view==='3d'){ setView('3d'); }
    else if(view==='walk'){ setView('3d'); await sleep(300); if(window.Walk3D){ Walk3D.start(); if(room){ await sleep(300); const r=findRoom(room); if(r) Walk3D.room(roomName(r)); } } }
    else if(view==='quotation'){ if(!units().length) fail('There is no design to quote yet.'); openQuote(); }
    else if(view==='compare'){ await SCOptions.compare(); }
    else if(view==='bom'){ if(!SCLock.locked()) fail('The BOM comes with a locked quotation.'); SCLock.openBom(); }
    else if(view==='brief'){ openBrief(); return { showing:'brief', brief:get_brief() }; }
    else if(view==='none'){ setView('2d'); }
    else fail('view is plan, 3d, walk, quotation, compare, bom, brief or none');
    return { showing:view, room:room||null };
  }
  // a picture of the design for the agent itself to look at (returned as an image)
  async function look({ view }){
    if(!rooms().length) fail('Nothing on the canvas yet.');
    if(view==='3d'){ const v=(SCPhotoreal.planViews()||[])[0], out=v ? SCPhotoreal.captureViews([v]) : {}, url=out && Object.values(out)[0];
      if(url) return { _image:url, text:'The whole home in 3D, from above.' }; }
    const b64=SCLock.planPng(); if(!b64) fail('Could not draw the plan.');          // bare base64 PNG (the drawing Homebook gets)
    return { _image:'data:image/png;base64,'+b64, text:'The 2D plan as it stands.' };
  }

  /* ---------------- the rules, why, Vastu and exceptions ---------------- */
  // what this home keeps for the agent (saved with the home in SC_HOME): the Vastu lens and agreed exceptions
  function agentState(){
    const key=SCHomes.projectKey ? SCHomes.projectKey() : null, H=window.SC_HOME;
    if(!H) return null;
    if(!H.agent || H.agent.home!==key) H.agent={ home:key, vastu:{ on:false, north:null }, exceptions:[] };
    return H.agent;
  }
  const save=()=>{ try{ SCHomes.changed(); }catch(e){} };
  function rules({ area, kind, lens }={}){
    const k=kind==='must-have' ? 'must' : kind==='good-to-have' ? 'good' : null;
    const list=SCRules.all().filter(r=>(!area || r.area===area) && (!k || r.tier===k) && (lens==='vastu' ? r.lens==='vastu' : !r.lens || area==='vastu'));
    return { note:'Which rules are must-have and which good-to-have is proposed; PD confirms each.', count:list.length, rules:list.map(SCRules.plain) };
  }
  const roomNotePrefix=r=>{ const t=r.getAttr('rtype'); return t==='kitchen' ? /^kitchen/i : t==='living' ? /^(sitting area|dining|walkways|tight walkways|no clear walkway|took out|no crockery|glass display)/i : null; };
  function explain({ room, unit_id, about }={}){
    const notes=SCRules.notes(), withRules=n=>({ decision:n, rules:SCRules.rulesForNote(n).map(r=>({ id:r.id, kind:r.tierName, title:r.title, why:r.why })) });
    const st=agentState()||{}, out={ exceptions_agreed:st.exceptions||[], vastu_lens:st.vastu||null };
    if(unit_id){
      const n=layer.find('.modular').concat(layer.find('.sku')).find(x=>x.getAttr('scid')===unit_id); if(!n) fail(`No ${unit_id} in the design: get_design gives the ids.`);
      const r=roomOf(n), def=MODULES[n.getAttr('modType')]||{};
      out.unit={ id:unit_id, name:n.hasName('modular') ? def.n : n.getAttr('skuName'), room:roomName(r), wall: n.hasName('modular') ? ({ T:'top', B:'bottom', L:'left', R:'right' })[modSide(n)] : null,
        width_mm:n.hasName('modular') ? Math.round(n.getAttr('wft')*304.8) : null };
      out.rules_for_it=(n.hasName('modular') ? SCRules.rulesForUnit(n) : SCRules.all().filter(x=>x.units && x.units.test(n.getAttr('skuName')||'') && !x.lens)).map(SCRules.plain);
      if(r){ const pre=roomNotePrefix(r), lab=roomName(r).toLowerCase(); out.decisions_in_its_room=notes.filter(t=>t.toLowerCase().startsWith(lab) || (pre && pre.test(t))).map(withRules); }
    }
    if(room){
      const r=findRoom(room); if(!r) fail(`No room called "${room}". Rooms: ${[...new Set(rooms().map(roomName))].join(', ')}.`);
      const pre=roomNotePrefix(r), lab=roomName(r).toLowerCase(), sq=Math.round((r.width()/FT)*(r.height()/FT));
      const S=window.SPACE_RULES||{}, small=S.small||{};
      out.room={ name:roomName(r), type:r.getAttr('rtype'), size_ft:(r.width()/FT).toFixed(1)+' x '+(r.height()/FT).toFixed(1), area_sqft:sq,
        small: r.getAttr('rtype')==='bed' ? (sq<small.bedroomSqft || Math.min(r.width(), r.height())/FT<small.bedroomSideFt) : r.getAttr('rtype')==='kitchen' ? (sq<small.kitchenSqft || Math.min(r.width(), r.height())/FT<small.kitchenSideFt) : undefined };
      out.decisions=notes.filter(t=>t.toLowerCase().startsWith(lab) || (pre && pre.test(t))).map(withRules);
    }
    if(about){
      const w=String(about).toLowerCase().split(/\W+/).filter(x=>x.length>2);
      const hit=s=>w.filter(x=>s.toLowerCase().includes(x)).length;
      out.rules_about_it=SCRules.all().map(r=>({ r, s:hit(r.title+' '+r.says+' '+r.why+' '+r.area) })).filter(x=>x.s).sort((a,b)=>b.s-a.s).slice(0, 6).map(x=>SCRules.plain(x.r));
      out.decisions_about_it=notes.filter(t=>hit(t)).map(withRules);
    }
    if(!unit_id && !room && !about) out.decisions=notes.map(withRules);
    out.home=home(); return out;
  }
  function set_vastu({ on, north }){
    const st=agentState(); if(!st) fail('Open a home first.');
    if(on===false){ st.vastu={ on:false, north:st.vastu.north }; save(); return { vastu:'off', home:home() }; }
    if(north && !['up','right','down','left'].includes(north)) fail('north is where north points on the plan as it is on screen: up, right, down or left.');
    st.vastu={ on:true, north:north || st.vastu.north || null }; save();
    if(!st.vastu.north) return { vastu:'on', needs:'Which way is north on this plan? Ask, or look for a north arrow on the plan image; then set_vastu with north.', home:home() };
    return { vastu:'on', ...SCRules.vastuCheck(st.vastu.north), home:home() };
  }
  function check_vastu(){
    const st=agentState(); if(!st || !st.vastu.on) fail('The Vastu lens is off for this home. Turn it on with set_vastu when the designer or customer wants it.');
    if(!st.vastu.north) fail('North is not set: set_vastu with north first.');
    return { ...SCRules.vastuCheck(st.vastu.north), home:home() };
  }
  function agree_exception({ rule_id, what, why }){
    const st=agentState(); if(!st) fail('Open a home first.');
    const r=SCRules.get(rule_id); if(!r) fail(`No rule ${rule_id}: rules lists them.`);
    if(r.tier==='must') fail(`"${r.title}" is a must-have rule: it is never broken, even when asked. Say so, and offer what does work.`);
    st.exceptions=(st.exceptions||[]).filter(x=>!(x.rule===r.id && x.what===what));
    st.exceptions.push({ rule:r.id, title:r.title, what:what||'', why:why||'', agreed_by:'the designer', at:new Date().toISOString().slice(0,16) });
    save();
    return { recorded:true, exception:st.exceptions[st.exceptions.length-1], note:'Kept with the home. Now make the change.', home:home() };
  }

  /* ---------------- the catalogue, shown as pictures in the chat ---------------- */
  function show_catalogue({ query, room, kind }){
    if(!window.SCAgent || !SCAgent.showCatalogue) fail('The chat is not open.');
    const list=SCAgent.showCatalogue(query||'', { room, kind });
    return { shown:list.length, note:'The designer sees these as pictures with Use this and Details. Keys: m: is a module_id, s: a sku, k: a style_id, p:/w: paint or wallpaper.',
      items:list.slice(0, 20).map(e=>({ key:e.key, name:e.name, kind:e.kind, where:(e.path||[]).join(' > '), size_mm:e.w ? `${e.w} x ${e.d} x ${e.h}` : null, price:e.price ? inr(e.price) : null, priced_as:e.pk, isNew:!!e.isNew })) };
  }

  /* ---------------- lock and hand-off ---------------- */
  async function lock_quote(){ const r=await J.lock(); return { locked:true, version:r.version, home:home() }; }
  function unlock_quote(){ if(!SCLock.locked()) return { locked:false }; SCLock.unlock(); return { locked:false, home:home() }; }
  async function send_to_roster(){ const r=await J.send({}); return { sent:true, result:r, home:home() }; }

  /* ---------------- the tool list the model sees ---------------- */
  const S=(props, req)=>({ type:'object', additionalProperties:false, properties:props||{}, required:req||[] });
  const str={ type:'string' }, num={ type:'number' }, strs={ type:'array', items:{ type:'string' } };
  const DEFS=[
    ['list_homes', 'The designer\'s projects: the open projects in Homebook (status, size, whether SpaceCraft has a design for it and what the customer pays), the homes saved in SpaceCraft, and the plans that open as a temporary home (TMP-…).', S()],
    ['open_home', 'Open a home by its ID: a Homebook customer or order ID (Ben-T-30200000NN, or a short form like 02), a plan ID (TMP-…), or a saved home. It opens as it was left.', S({ id:str }, ['id'])],
    ['start_new_home', 'Start a new home for someone with no ID yet. Its floor plan comes next (import_floor_plan).', S({ name:str, bhk:str, city:str, society:str, budget_lakh:num })],
    ['get_brief', 'Everything this home knows about its customer and what they want: household, budget (as they said it and what they pay), likes, things to avoid, must-haves, pieces asked for, styles already chosen, the purpose of the home, the brief sections, the store-visit conversation, and what the design will do with it. Read it before asking anything, and never ask what it answers.', S()],
    ['list_briefs', 'The customer briefs SpaceCraft has (sample customers; four are the Homebook test homes), each in short.', S()],
    ['use_brief', 'Put one of those customers\' brief on the open home (a temporary TMP- home or a new one), to design that household on this plan.', S({ customer:str }, ['customer'])],
    ['list_plans', 'The confirmed floor plans in the library: traced once, checked and final, with what designs on them taught. Any can go on a home without tracing again.', S()],
    ['use_plan', 'Put a confirmed plan on the open home, final, ready to design. It replaces the plan and clears any design on it, so ask first when there is one.', S({ plan_id:str }, ['plan_id'])],
    ['import_floor_plan', 'Trace a floor plan the person sent in the chat (attachment id like img1). Rooms, walls and printed sizes are read; a plan confirmed before is recognised and arrives final. Shows the trace on screen.', S({ attachment:str }, ['attachment'])],
    ['finish_plan_import', 'Finish a plan trace that is already on screen (a Homebook home that came with the customer\'s plan, or an import that was interrupted).', S()],
    ['check_plan', 'The plan check: what blocks designing (unnamed rooms, no main door, no way into a room, overlaps) and warnings (sizes that differ from the printed plan). Also lists the rooms.', S()],
    ['fix_room', 'Rename and/or retype a room on a draft plan. type: bedroom, living, dining, kitchen, toilet, dress, utility, passage, balcony, foyer, service, study, pooja, store, other.', S({ room:str, new_name:str, type:str }, ['room'])],
    ['add_doors_and_windows', 'Put in doors and windows by rule on a draft plan (replaces any already there).', S()],
    ['split_room', 'Cut a room on a draft plan in two, for a room the trace merged into another (a kitchen, dining or balcony inside the living). cut "vertical" is a line top to bottom at at_ft from the part\'s left edge; "horizontal" runs left to right at at_ft from its top edge. Positions and sizes come from check_plan (each part of a room in parts listed separately; pick with part). new_part_at: start (left/top side) or end; by default the smaller side. Look at the plan first so the cut follows its wall.', S({ room:str, part:num, cut:{ type:'string', enum:['vertical','horizontal'] }, at_ft:num, new_name:str, new_type:str, new_part_at:{ type:'string', enum:['start','end'] } }, ['room','cut','at_ft','new_name'])],
    ['add_door','Add a door between two rooms that share a wall, on a draft plan (sliding for a balcony). Use it when the plan check says there is no way into a room: join it to the room you would walk in from.', S({ from_room:str, to_room:str, sliding:{ type:'boolean' } }, ['from_room','to_room'])],
    ['finalize_plan', 'Make the plan final so the home can be designed. Fails with the reasons if the plan check still blocks.', S()],
    ['reopen_plan', 'Make a final plan a draft again to change rooms. This clears the design on it: ask first.', S()],
    ['set_brief', 'Save how the household lives, in their words, into the brief the design follows. style and must_haves are short phrases; the design reads these words: "handleless" or "no sharp corners" (Gola kitchen), "sliding wardrobe", "floating TV unit" (wall-hung), "storage" (pantry), "pooja" (puja unit), "island", "study" or "wfh" (study table). Budget is what the customer pays, in lakh. Replaces the lists you pass.', S({ budget_lakh:num, style:strs, must_haves:strs, household:str, notes:str })],
    ['design_home', 'Design the whole home from the brief on the final plan: kitchen, wardrobes, TV wall, storage, furniture, styling, priced. Replaces any design on screen. Takes about 15 seconds and plays on screen.', S()],
    ['get_design', 'The design as it stands, with ids: rooms (r…), units (m…), loose furniture (f…), and totals. Pass a room to see one room.', S({ room:str })],
    ['change_design', 'Change the design, several changes at once if needed. Use only ids from get_design (rooms r…, units m…, pieces f…) and module ids, skus and style ids from the catalogue. Walls are named as seen on the 2D plan (top, bottom, left, right) or auto for the wall with most free space. item_ids for finish or grade can be unit ids, room ids or "all". in_quote false makes a piece a suggestion outside the quote. Each change is checked against the room and applied; what could not be done comes back with the reason, and the price before and after. summary: one line saying what is changing.', S({ summary:str, actions:{ type:'array' } }, ['summary','actions'])],
    ['show_catalogue', 'Show the designer catalogue items as pictures in the chat (with Use this and Details), and get them back as a list. Use it whenever someone asks what exists or what their options are. query in plain words, as the catalogue understands them: kinds, rooms, prices (under 50k), sizes (under 6 ft wide), everyday names (almirah, telly). room: Kitchen, Living, Dining, Bedroom, Bathroom, Foyer, Walls. kind: unit, furniture, style, prop, appliance, surface.', S({ query:str, room:{ type:'string', enum:['Kitchen','Living','Dining','Bedroom','Bathroom','Foyer','Walls'] }, kind:{ type:'string', enum:['unit','furniture','style','prop','appliance','surface'] } })],
    ['review_design', 'Check the design as it stands against the must-have rules, in code: every piece inside its room, nothing standing in anything else, beds only in bedrooms big enough for them, walkways measured now, a sink and hob in every kitchen, the engine\'s own warnings, the budget. design_home, change_design and undo_last_change return the same review.', S()],
    ['undo_last_change', 'Undo the last change to the design.', S()],
    ['list_styles', 'The designed styles for kitchens, wardrobes or TV units, with their moods.', S({ kind:{ type:'string', enum:['kitchen','wardrobe','tv'] } }, ['kind'])],
    ['make_options', 'Make design options (B, C …) from the design on screen, each in other styles, so the person can compare them. Option A is the design as it is.', S({ options:{ type:'array', items:S({ name:str, kitchen_style:str, wardrobe_style:str, tv_style:str }, ['name']) } }, ['options'])],
    ['list_options', 'The design options this home has, and which is on screen.', S()],
    ['switch_option', 'Put an option on screen, by its letter or name.', S({ option:str }, ['option'])],
    ['quote_or_option', 'Move a piece or a service between the quote (in the price of the home) and the additional options (listed, not in the price). A piece by its id from get_design (f…): state quote or option. A room\'s service (falseCeiling, lighting, wallpaper, painting, electrical): state off, option or quote. Use it when the designer says a sofa, TV, fridge, AC, fan, light or a false ceiling should be optional, or should be in the quote.', S({ piece_id:str, room:str, service:{ type:'string', enum:['falseCeiling','lighting','wallpaper','painting','electrical'] }, state:{ type:'string', enum:['quote','option','off'] } }, ['state'])],
    ['get_quote', 'What the customer pays (incl GST), list price, discount, by room, against the budget.', S()],
    ['fit_to_budget', 'Bring the whole design within the budget in one call (what the customer pays may run over by at most min(₹50,000, 5%)): material grades down first, then loose furniture moves to suggestions (shown, outside the total), then decor services, then optional units, least essential first. Never a kitchen\'s base or wall units, a wardrobe or a room\'s TV base. Says what it left out; the units it took out stay as add-back suggestions (add_back_units). Pass a new budget in lakh to change it first. Use this rather than taking units out one by one.', S({ budget_lakh:num })],
    ['add_back_units', 'The units the budget fit took out (each step: what, which rooms, how many, list price), or, with which (the index or the step\'s words, e.g. "lofts"), put that step\'s units back where they were and say what the design comes to. Only when the designer or customer asks for them back.', S({ which:str })],
    ['show', 'Change what the person sees: plan (2D), 3d (dollhouse), walk (walk through, optionally from a room), quotation, compare (options side by side), bom (locked quotes only), brief, none (closes overlays).', S({ view:{ type:'string', enum:['plan','3d','walk','quotation','compare','bom','brief','none'] }, room:str }, ['view'])],
    ['look', 'See the design yourself as a picture: the 2D plan, or the home in 3D. Use it to check a layout before describing it.', S({ view:{ type:'string', enum:['plan','3d'] } }, ['view'])],
    ['rules', 'HomeLane\'s design rules: each is must-have (never broken, even if asked) or good-to-have (broken only when the designer agrees, with agree_exception). Filter by area (plan, openings, walking, living, dining, puja, kitchen, bedroom, foyer, materials, construction, money, vastu) or kind.', S({ area:str, kind:{ type:'string', enum:['must-have','good-to-have'] }, lens:{ type:'string', enum:['vastu'] } })],
    ['explain', 'Why the design is the way it is: the engine\'s decisions on this home, each with the rules behind it. Ask about a room, a unit or piece (id from get_design), or a topic in words ("fridge", "walkway", "puja"). Use it before answering any why or can-we question.', S({ room:str, unit_id:str, about:str })],
    ['set_vastu', 'Turn the Vastu lens on or off for this home (it is off unless the designer or customer asks for it). north is where north points on the plan as it is on screen: up, right, down or left; ask, or read a north arrow on the plan image. Returns the Vastu check.', S({ on:{ type:'boolean' }, north:{ type:'string', enum:['up','right','down','left'] } }, ['on'])],
    ['check_vastu', 'Check the home against general Vastu practice (lens on, north set): entrance, kitchen, the cook\'s direction, sink and hob, puja, master bedroom, bed heads, toilets, wardrobes, the centre. Advice only: these are good-to-have, not yet confirmed by HomeLane.', S()],
    ['agree_exception', 'Record that the designer agreed to break a good-to-have rule on this home (what is being done, and why). Refused for must-have rules. Call it before making the change.', S({ rule_id:str, what:str, why:str }, ['rule_id','what','why'])],
    ['lock_quote', 'Lock the quotation as the next numbered version, with its BOM and cut list. Only after the person clearly says yes to this quote.', S()],
    ['unlock_quote', 'Unlock a locked quotation so the design can change (the next lock is a new version).', S()],
    ['send_to_roster', 'Send the locked quotation (or, if not locked, the design and quote) to the customer\'s Homebook home. Only for Homebook homes, and only after the person clearly says to send it.', S()],
  ];
  const RUN={ quote_or_option, list_homes, open_home, start_new_home, get_brief, list_briefs, use_brief, list_plans, use_plan, import_floor_plan, finish_plan_import, check_plan, fix_room, split_room, add_doors_and_windows, add_door, finalize_plan, reopen_plan,
    set_brief, design_home, get_design, change_design, review_design, show_catalogue, rules, explain, set_vastu, check_vastu, agree_exception, undo_last_change, list_styles, make_options, list_options, switch_option, get_quote, fit_to_budget, add_back_units, show, look,
    lock_quote, unlock_quote, send_to_roster };
  // what the chat shows while a tool runs
  const SAY={ list_homes:'Looking up homes', get_brief:'Reading the brief', list_briefs:'Looking at the briefs', use_brief:a=>'Putting the '+(a.customer||'')+' brief on this home', list_plans:'Looking at the confirmed plans', use_plan:'Putting the plan in place', open_home:a=>'Opening '+(a.id||'the home'), start_new_home:'Starting a new home', import_floor_plan:'Reading the floor plan',
    finish_plan_import:'Reading the floor plan', check_plan:'Checking the plan', fix_room:a=>'Fixing '+(a.room||'a room'), add_doors_and_windows:'Adding doors and windows',
    split_room:a=>`Making ${a.new_name||'a room'} out of ${a.room||'a room'}`, add_door:a=>`Adding a door from ${a.from_room||'a room'} to ${a.to_room||'the next'}`,
    finalize_plan:'Finalising the plan', reopen_plan:'Reopening the plan', set_brief:'Saving the brief', design_home:'Designing the home', get_design:'Looking at the design',
    change_design:a=>a.summary || 'Changing the design', undo_last_change:'Undoing', list_styles:'Looking at styles', make_options:'Making options', list_options:'Checking options',
    switch_option:a=>'Showing option '+(a.option||''), get_quote:'Pricing', quote_or_option:a=>a.state==='quote' ? 'Putting it in the quote' : a.state==='option' ? 'Moving it to the options' : 'Taking it out', fit_to_budget:'Fitting to the budget', add_back_units:a=>a.which!=null && a.which!=='' ? 'Adding back what the budget took out' : 'Checking what the budget took out', show:a=>'Showing '+({ plan:'the plan', '3d':'3D', walk:'the walk-through', quotation:'the quotation', compare:'the options side by side', bom:'the BOM', brief:'the brief', none:'the plan' }[a.view]||a.view),
    look:'Looking at the design', show_catalogue:a=>'Showing the catalogue'+(a.query?': '+a.query:a.room?': '+a.room:''), review_design:'Checking the design against the rules', rules:'Checking the rules', explain:a=>'Checking why'+(a.room?' in '+a.room:a.about?': '+a.about:''), set_vastu:a=>a.on===false?'Turning the Vastu lens off':'Applying the Vastu lens', check_vastu:'Checking Vastu',
    agree_exception:'Noting the exception the designer agreed', lock_quote:'Locking the quotation', unlock_quote:'Unlocking the quotation', send_to_roster:'Sending to Homebook' };

  // run one tool: v3's confirm() and alert() boxes are answered for it (the agent asks the person in chat instead)
  async function run(name, input){
    const f=RUN[name]; if(!f) return { error:`No tool ${name}.` };
    const c=window.confirm, a=window.alert, alerts=[];
    window.confirm=()=>true; window.alert=m=>alerts.push(strip(m));
    try{ if(window.SKUS_READY) await window.SKUS_READY; const out=await f(input||{}); if(alerts.length && out && typeof out==='object') out.messages=alerts; return out; }
    catch(e){ return { error:strip(e && e.message || e), home:home() }; }
    finally{ window.confirm=c; window.alert=a; }
  }
  // change_design takes design chat's own operations, exactly as js/chat.js validates them (choices are the agent's job, so no offer_options)
  function editSchema(){
    const items=SCChat.actionSchema().properties.actions.items;
    return { type:'array', items:{ anyOf:items.anyOf.filter(o=>o.properties.op.enum[0]!=='offer_options') } };
  }
  const defs=()=>DEFS.map(([name, description, input_schema])=>({ name, description,
    input_schema: name==='change_design' ? Object.assign({}, input_schema, { properties:Object.assign({}, input_schema.properties, { actions:editSchema() }) }) : input_schema }));
  window.SCAgentTools={ defs, run, get_brief, projects, say:(n, a)=>{ const s=SAY[n]; return typeof s==='function' ? s(a||{}) : s || n; }, home, briefOf, quoteOf };
})();

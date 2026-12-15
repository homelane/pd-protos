/* ===================== SpaceCraft Canvas — start, Homebook projects, homes done =====================
   SpaceCraft starts clean or against a project from Homebook (the OMS order book), not from a fixed list:
   - Start: a blank plan for a new project (name, BHK, city, budget), or a Homebook project found by name,
     order ID, society, city or BHK. A Homebook project brings its customer, site, BHK, order value, move-in
     date and design scope; the brief SpaceCraft designs from is derived from them and says so.
   - Homes done: every home designed here is saved (plan, doors and openings, units, furniture, quote,
     brief and Space plan notes) to the library on this Mac (../spacecraft-homes, served by
     ../serve-spacecraft.py), and found by one search across the library, the sample plans and Homebook.
     A home can be opened, or its plan or its design used for the project on the canvas.
   - Analytics over whatever the search finds: payable, price per sq ft, kitchens, units used, budget
     against payable, and Homebook's order book for the same search as a benchmark.
   - Practice home (start screen, the empty canvas, Homes; js/practice.js): a new designer's own home on a ready plan and
     a sample brief, kept in this browser only, so it is never a customer, never learned from and never sent.
   A Roster-linked or new project saves itself after each design reveal; Save (or Cmd/Ctrl+S) saves now.
   ?start=sample skips the start screen; ?home=<id> opens a saved home. Loaded last. */
(function(){
  const API='/api/homes', ROSTER=window.ROSTER_URL || window.ROSTER_LEDGER || 'http://127.0.0.1:5280';
  // the deployed build (SpaceCraft Alterego/deploy, deploy-config.js): no Homebook, and the signed-in designer from the server
  const DEPLOY=window.SC_DEPLOY || null, HB_OFF=!!(DEPLOY && DEPLOY.homebook===false), me=()=>(DEPLOY && DEPLOY.me) || null;   // Homebook's sandbox ledger: the test journeys only
  let quietStop=false;                                  // the canvas is being replaced: a stopped reveal is not a design to save
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const inr=n=>(n==null||isNaN(n)) ? '' : '₹'+Math.round(n).toLocaleString('en-IN');
  const lakh=n=>n ? '₹'+(Math.round(n/1e4)/10).toString().replace(/\.0$/,'')+'L' : '';
  const slug=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,90) || 'home';
  const F=px=>+(px/FT).toFixed(3);
  const median=a=>{ const s=a.filter(v=>v!=null && !isNaN(v)).sort((x,y)=>x-y); if(!s.length) return null; const m=s.length>>1; return s.length%2 ? s[m] : (s[m-1]+s[m])/2; };
  const params=new URLSearchParams(location.search);

  // which project is on the canvas: { key, source: clean | roster | library | sample, rosterId, libraryId }
  window.SC_PROJECT = { key:null, source:'sample' };

  /* ---------------- the library store ---------------- */
  let onServer=true;                                   // false: the server has no library (an older one): this browser keeps it
  const LS='sc-homes-v1';
  const lsAll=()=>{ try{ return JSON.parse(localStorage.getItem(LS)||'[]'); }catch(e){ return []; } };
  const lsPut=rec=>{ try{ const all=lsAll().filter(h=>h.id!==rec.id); rec.savedAt=new Date().toISOString().slice(0,19); all.unshift(rec); localStorage.setItem(LS, JSON.stringify(all.slice(0,60))); }catch(e){} };
  async function listHomes(){
    try{ const r=await fetch(API, { cache:'no-store' }); if(r.ok){ onServer=true; return ((await r.json()).homes||[]).filter(h=>!isPractice(h.id)); } }catch(e){}   // a practice home is never one of them
    onServer=false; return lsAll().map(h=>Object.assign({}, h.summary, { id:h.id, savedAt:h.savedAt, saves:1 }));
  }
  async function getHome(id){
    if(isPractice(id)) return practiceGet(id);
    if(onServer){ try{ const r=await fetch(API+'/'+encodeURIComponent(id), { cache:'no-store' }); if(r.ok) return await r.json(); }catch(e){} }
    return lsAll().find(h=>h.id===id) || null;
  }
  // the revision of each home this tab opened or last saved (the deployed server numbers them): a save names it, and the
  // server refuses a save made over a newer one (another designer's, or another tab's), so nobody's work is silently overwritten
  const baseAt={};
  async function putHome(rec, keepalive){
    if(isPractice(rec.id)) return practicePut(rec);                                 // never on the server
    if(checking()) return { ok:true, check:true, id:rec.id };                       // a test plan being checked (js/test_plans.js): never saved
    try{ const body=JSON.stringify(rec), headers={ 'Content-Type':'application/json' }; if(baseAt[rec.id]!=null) headers['X-SC-Base']=String(baseAt[rec.id]);
      const r=await fetch(API, { method:'POST', headers, body, keepalive:!!keepalive && body.length<60000 });
      if(r.ok){ onServer=true; const j=await r.json(); if(j && j.rev!=null) baseAt[rec.id]=j.rev; return j; }
      if(r.status===409){ onServer=true; return Object.assign({ ok:false, conflict:true }, await r.json().catch(()=>({}))); } }catch(e){}
    if(DEPLOY) return { ok:false, reason:'The server did not take the save.' };   // never a private copy in this browser when deployed
    onServer=false; lsPut(rec); return { ok:true, id:rec.id, local:true };
  }
  // the practice home (js/practice.js; PD, 21 Oct 2026): a new designer's own home to learn on, kept in this browser under
  // the signed-in designer, so it is never in Homes done: never a customer, in nobody's search or analytics, and never
  // taught to the plans library (js/planlib.js) or sent anywhere (js/lock.js). Starting again replaces it
  const PRACTICE='sc-practice-v1:';
  const isPractice=id=>/^practice-/.test(String(id||''));
  const checking=()=>!!(window.SC_PROJECT && /^(check|planedit|playground)$/.test(SC_PROJECT.source||''));   // a check, the module playground (js/playground.js), or a test plan's plan edited on its own (js/plan_edit.js)
  const practiceId=()=>{ const m=me(); return 'practice-'+(m && m.email ? slug(m.email).slice(0,60) : 'home'); };
  const practiceGet=id=>{ try{ return JSON.parse(localStorage.getItem(PRACTICE+id)||'null'); }catch(e){ return null; } };
  const practicePut=rec=>{ try{ const d=new Date(); rec.savedAt=new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,19); localStorage.setItem(PRACTICE+rec.id, JSON.stringify(rec)); return { ok:true, id:rec.id, practice:true }; }
    catch(e){ return { ok:false, reason:'This browser has no room left for the practice home.' }; } };
  // deployed: who is signed in comes a moment after the page (deploy-config.js), and the practice home is theirs
  const meReady=()=>!DEPLOY || me() ? Promise.resolve() : new Promise(res=>{ const t=setTimeout(res, 4000); document.addEventListener('sc:me', ()=>{ clearTimeout(t); res(); }, { once:true }); });

  /* ---------------- what the canvas holds, as a record ---------------- */
  const insideSqft=r=>{ const [w,h]=(window.PlanEdit && PlanEdit.insideFt) ? PlanEdit.insideFt(r) : [r.width()/FT-0.4, r.height()/FT-0.4]; return Math.max(0,w)*Math.max(0,h); };
  function kitchenFacts(notes){
    const n=(notes||[]).find(t=>/^Kitchen: (one-wall|L-shaped|U-shaped|G-shaped|parallel)/.test(t)) || '';
    const m=n.match(/^Kitchen: ([\w-]+), ([\d.]+) m/);
    return { shape:m ? m[1] : null, baseM:m ? +m[2] : null, fridge:/fridge \(/.test(n), tall:/tall units/.test(n), sinkUnderWindow:/sink under the window/.test(n) };
  }
  function summarise(rec){
    const c=rec.customer || {}, p=rec.project || {}, q=rec.quote || {}, d=rec.design || {}, k=kitchenFacts(rec.notes);
    const fl=rec.floors || [], D={ modules:[d].concat(fl.map(f=>f.design||{})).flatMap(x=>x.modules||[]), skus:[d].concat(fl.map(f=>f.design||{})).flatMap(x=>x.skus||[]) };   // every floor's (js/floors.js)
    const skuCount={}; (D.modules||[]).forEach(m=>{ const n=(MODULES[m.t]||{}).n; if(n && (MODULES[m.t]||{}).d2==='hl') skuCount[n]=(skuCount[n]||0)+1; });
    (D.skus||[]).filter(s=>!s.prop).forEach(s=>{ const n=(SKUS[s.id]||{}).name || s.id; skuCount[n]=(skuCount[n]||0)+1; });
    const grades={}; (D.modules||[]).forEach(m=>{ if(m.grade && (MODULES[m.t]||{}).d2==='hl') grades[m.grade]=(grades[m.grade]||0)+1; });
    const s={
      name:c.name || p.customer || rec.home && rec.home.name || 'Home', homeName:(rec.home||{}).name || '', source:(rec.project||{}).source || 'sample',
      rosterId:p.rosterId || null, tempId:p.tempId || null, city:p.city || null, society:p.society || null, bhk:p.bhk || null, designer:c.designer || p.designer || null,
      sqft:Math.round((rec.plan.sqft||0)+fl.reduce((t,f)=>t+((f.plan||{}).sqft||0), 0)), rooms:(rec.plan.rooms||[]).concat(...fl.map(f=>(f.plan||{}).rooms||[])).map(r=>r.label).filter(Boolean), floors:fl.length+1,
      budget:q.budget || (c.signals||{}).budgetPeak || p.budget || null, payable:q.payable || null, list:q.listCore || null,
      release:(d.priced||{}).release!=null ? d.priced.release : (rec.catalogue||{}).release!=null ? rec.catalogue.release : null,   // the release its prices come from
      units:(D.modules||[]).filter(m=>(MODULES[m.t]||{}).d2==='hl').length, pieces:(D.skus||[]).filter(s=>!s.prop).length,
      finish:(rec.params||{}).finish || null, grade:(rec.params||{}).startGrade || null, grades,
      kitchen:k, top:Object.entries(skuCount).sort((a,b)=>b[1]-a[1]).slice(0,12).map(([n,v])=>[n,v]),
      planStatus:rec.plan.status || null,
    };
    s.perSqft = s.payable && s.sqft ? Math.round(s.payable/s.sqft) : null;
    s.hay=[s.name, s.homeName, s.rosterId, s.city, s.society, s.bhk, s.designer, s.source, s.finish, s.grade, k.shape && k.shape+' kitchen', s.rooms.join(' '),
      s.top.map(t=>t[0]).join(' '), (rec.notes||[]).join(' '), (p.address||''), lakh(s.budget), lakh(s.payable)].join(' ').toLowerCase();
    return s;
  }
  // a home on more than one floor (js/floors.js): each floor's plan and design as it stands, the ground floor's where a
  // home of one floor keeps them and the floors above in floors[]; the quote is the whole home's either way
  function snapshot(){
    const FL=window.SCFloors;
    if(!FL || !FL.many()) return snapshotFloor();
    const per=FL.eachFloor(()=>snapshotFloor()), base=per.find(x=>x.level===0).value;
    base.floors=per.filter(x=>x.level>0).map(x=>({ level:x.level, name:x.name, plan:x.value.plan, design:x.value.design, notes:x.value.notes }));
    base.floorActive=FL.level();
    base.summary=summarise(base);
    return base;
  }
  function snapshotFloor(){
    const rooms=layer.find('.room'), idx=new Map(rooms.map((r,i)=>[r,i]));
    const PS=window.PLAN_STATE || {};
    const plan={ status:PS.status || 'final', source:PS.source || '', missed:PS.missed || [], sqft:0,
      rooms:rooms.map(r=>({ rid:r.getAttr('rid')||null, label:r.getAttr('roomLabel')||'', rtype:r.getAttr('rtype')||'room', role:r.getAttr('role')||null, group:r.getAttr('group')||null,
        x:F(r.x()), y:F(r.y()), w:F(r.width()), h:F(r.height()), traced:!!r.getAttr('traced'), printed:r.getAttr('printed')||null, template:r.getAttr('template')||null,
        services:r.getAttr('services')||null, optServices:r.getAttr('optServices')||null, paint:r.getAttr('paint')||null, hlPaint:r.getAttr('hlPaint')||null, accent:r.getAttr('accent')||null, accent2:r.getAttr('accent2')||null,
        glassPanel:r.getAttr('glassPanel')||undefined, ceilingSku:r.getAttr('ceilingSku')||undefined,   // lacquered glass panelling and the false ceiling SKU (js/rules_complete.js)
        fc:(window.HL_FC_SHARE && HL_FC_SHARE(r)) || undefined,   // its share of one false ceiling over a room drawn in parts, for the BOM's price (js/cutlist.js)
        leftover:!!r.getAttr('leftover'), splitFrom:r.getAttr('splitFrom')||null,
        fixtures:r.getAttr('fixtures')||undefined,
        structure:r.getAttr('structure')||undefined })),   // its columns, beams and walls that step out (js/structure.js)   // a washroom's WC, basin and shower area off the builder's sheet (js/hl_reveal.js washroomFixtures)
      openings:[] };
    plan.sqft=rooms.filter(r=>r.getAttr('rtype')!=='balcony').reduce((t,r)=>t+insideSqft(r), 0);
    rooms.forEach(r=>(r.openings||[]).forEach(o=>plan.openings.push({ room:idx.get(r), side:o.getAttr('side'), off:F(o.getAttr('off')), w:F(o.getAttr('wpx')), type:o.getAttr('openType'),
      slide:!!o.getAttr('slide'), open:!!o.getAttr('open'), passage:!!o.getAttr('passage'), dh:o.getAttr('dh'), sill:o.getAttr('sill'), head:o.getAttr('head'),
      hinge:o.getAttr('hinge'), swing:o.getAttr('swing'), leaf:o.getAttr('leaf') })));
    const design={
      modules:layer.find('.modular').map(g=>({ uid:g.getAttr('uid')||undefined, t:g.getAttr('modType'), x:F(g.x()), y:F(g.y()), rot:g.rotation()||0, wft:g.getAttr('wft'), dft:g.getAttr('dft'), hft:g.getAttr('hft'),
        finish:g.getAttr('finish'), grade:g.getAttr('grade'), brands:g.getAttr('brands')||{}, made:g.getAttr('made')||undefined,   // made: sizes made to measure
        mount:g.getAttr('mountFt')!=null ? g.getAttr('mountFt') : undefined, internals:g.getAttr('internals')||undefined,   // a curtain's own height at its window; a wardrobe's internals (js/hl_complete.js)
        inserts:g.getAttr('inserts')||undefined,                                         // its glass or mirror inserts, priced on it (js/kitchen_styles.js)
        glass:g.getAttr('glass')||undefined, frame:g.getAttr('frame')||undefined,      // a glass unit's frame metal (js/kitchen_build.js)
        composed:g.getAttr('composed')||undefined,                                       // laid from a composition of the room (js/space_composer.js): the 3D look keeps it
        optional:g.getAttr('optional')||undefined,                                       // an appliance kept as a suggestion, outside the quote (js/chat.js)
        feature:g.getAttr('feature')||undefined,                                         // a TV feature wall's piece: its look and metal, for the 3D (js/living_themes.js feature)                                             // a glass unit's glass shade, clear, tinted or fluted (js/rules_complete.js glassLooks)
        sides:g.getAttr('sides')||undefined,                                             // the side panels at its open ends, priced on it (js/hl_complete.js)
        standsOn:g.getAttr('standsOn')||undefined,                                       // the uid of the unit it stands on (js/stack.js)
        finishBy:g.getAttr('finishBy')||undefined,                                       // a finish picked by a person (js/finish_library.js): no 3D look paints over it
        hand:g.getAttr('hand')||undefined,                                               // a single door hinged on the other side: its model mirrored (js/kitchen_kit.js)
        inside:g.getAttr('inside')||undefined,
        tvu:g.getAttr('tvu')||undefined,                                                 // a TV unit in bays: its bays and V3's drawing (js/v3_tvunit.js)
        stonePick:g.getAttr('stonePick')||undefined,                                     // a counter a person put in quartz (js/kitchen_styles.js setStone)
        push:g.getAttr('push')||undefined,                                               // a V3 loft opened by push, no handle (js/unit_card.js)                                           // what goes inside a V3 unit: a corner fitting, baskets or shelves (js/v3_units.js)
        price:g.getAttr('price') })),                                                   // what it is quoted at, kept when the home opens again (js/kept_prices.js)
      skus:layer.find('.sku').map(n=>({ id:n.getAttr('skuId'), x:F(n.x()), y:F(n.y()), rot:n.rotation()||0, mount:n.getAttr('mountFt')||0, prop:!!n.getAttr('prop'),
        accepted:!!n.getAttr('accepted'), fridgeBay:!!n.getAttr('fridgeBay'), housedIn:n.getAttr('housedIn')||undefined, price:n.getAttr('price'), turn:n.getAttr('turn')||undefined })),
      rugs:layer.find('.rug').map(g=>({ x:F(g.x()), y:F(g.y()), rot:g.rotation()||0, wft:g.getAttr('wft'), dft:g.getAttr('dft'), col:g.getAttr('rugCol') })),
      addBack:(window.SC_ADDBACK||[]).length ? JSON.parse(JSON.stringify(SC_ADDBACK)) : undefined,   // units the budget fit took out, to add back (js/budget_fit.js)
      priced:window.SCKeep ? SCKeep.record() : undefined,                               // the release it was first priced on, its policy and service lines (js/kept_prices.js)
      roomChoices:window.SCLayouts ? SCLayouts.dump() : undefined,                     // the layout chosen for each room, by its id (js/room_layouts.js)
      panels:window.SCPanels ? SCPanels.dump() : (window.SC_PANELS_KEEP || undefined) }; // wall panels drawn by hand, each with its estimate (js/panel_draw.js); kept where it isn't loaded
    if(window.SC_UNDRAWN){ design.modules=design.modules.concat(SC_UNDRAWN.modules); design.skus=design.skus.concat(SC_UNDRAWN.skus); }   // never dropped by a save
    const c=currentCustomer || {}, builtin=!!(window.CUSTOMERS && CUSTOMERS[c.__key || ''] && !c.__made);
    const qt=layer.find('.modular').length && typeof quoteTotals==='function' ? quoteTotals() : {};
    const P=SC_PROJECT, ro=c.roster || {};
    const rec={
      v:1, id:projectKey(), planId:(window.SC_PLAN||{}).id||null, planVersion:(window.SC_PLAN||{}).version||null,
      // the catalogue release loaded when it was saved; the design keeps its own prices on a later one (design.priced, js/kept_prices.js)
      catalogue:typeof HL_CATALOGUE!=='undefined' && HL_CATALOGUE.release ? { release:HL_CATALOGUE.release.id, at:HL_CATALOGUE.release.at||null } : null,
      project:{ source:P.source, rosterId:P.rosterId || ro.id || null, tempId:P.tempId || null, first:P.first || null, made:P.made || null, customer:c.name || null, city:ro.city || (c.salesforce||{}).city || null,
        society:(ro.site||{}).project || (c.salesforce||{}).project || null, address:(ro.site||{}).address || null,
        bhk:(c.salesforce||{}).config || (ro.site||{}).config || null, budget:(c.signals||{}).budgetPeak || null, moveIn:ro.moveIn || null, designer:c.designer || null },
      customerKey:c.__key || null, customer:builtin ? null : JSON.parse(JSON.stringify(c)),
      // the brief in the format the apps hand each other (aicore.brief.v1, engine/brief.js): no white style picks
      brief:window.SCBrief && c.signals ? SCBrief.toRecord(c, { code:P.rosterId || ro.id || c.__key || c.id || null, by:'designer',
        isWhite:id=>!!(window.SCStyles && SCStyles.get(id) && SCStyles.isWhite(SCStyles.get(id))) }) : null,
      home:Object.assign({}, window.SC_HOME || {}), params:currentParams ? Object.assign({}, currentParams) : null,
      plan, design, notes:(window.SPACE_NOTES||[]).slice(),
      quote:{ listCore:qt.listCore||null, payable:qt.payable||null, modules:qt.modules||null, furn:qt.furn||null, services:qt.services||null, budget:qt.budget||null },
      locks:(window.SCLock && SCLock.records()) || [],                                // the quotation versions locked, with their BOM and cut list
    };
    if(window.SCOptions){ const o=SCOptions.records(rec); rec.options=o.options; rec.activeOption=o.active; }   // the design options (js/options.js), this one as it stands
    rec.summary=summarise(rec);
    return rec;
  }
  function projectKey(){
    const P=SC_PROJECT, c=currentCustomer || {};
    if(P.key) return P.key;
    if(P.rosterId) return P.key=slug('roster-'+P.rosterId);
    return P.key=slug((window.SC_HOME||{}).id+'-'+(c.id||c.name||'customer'));
  }
  // what makes two states of a home the same: its plan and its design (not when it was saved)
  const sigOf=rec=>JSON.stringify([rec.plan.status, rec.plan.rooms, rec.plan.openings, rec.design, rec.customerKey, (rec.params||{}).finish, rec.activeOption, (rec.options||[]).map(o=>o.id+':'+o.name), (rec.quote||{}).budget, rec.floors||null, (rec.home||{}).coach||null]);   // the coach's marks (js/coach.js) save the home too
  // the budget the quote lands on (the panel's box): saved with the home and each option, put back when they open
  function setBudget(n){ const bi=document.getElementById('budgetInput'); if(bi && n) bi.value=Math.round(n).toLocaleString('en-IN'); }
  const budgetOf=q=>(q && q.budget && q.budget!==q.listCore) ? q.budget : null;   // no budget set: the quote landed on its own list price
  let savedSig=null;                                    // the state on the canvas when it was last saved or opened
  // a test project (PD, 11 Dec 2026: "a clean testing canvas where even without a customer ID I should be able to start,
  // test and save a project"): its own TEST- ID, made by the front door (js/front_door.js), on a test plan or a plan of
  // its own; saved and opened again like any home, never a customer, never sent, and never teaching the plan library
  const isTest=()=>/^TEST-/i.test(String(SC_PROJECT.tempId||''));
  async function saveCurrent(opt){
    opt=opt||{};
    if(!layer.find('.room').length){ if(!opt.quiet) toast('Nothing to save yet: the plan is empty.'); return null; }
    if(!window.HL_MODE){ if(!opt.quiet) toast('Not saved: this page runs the demo kit (no HomeLane catalogue, no space rules). Reload SpaceCraft without ?catalogue=demo.'); return null; }   // never over a home
    const rec=snapshot(), sig=sigOf(rec), r=await putHome(rec, opt.keepalive);
    if(r && r.ok && r.practice){ savedSig=sig; if(opt.quiet) savedMark(); else toast('Saved: your practice home, in this browser only.'); }
    else if(r && r.ok && r.check){ savedSig=sig; if(!opt.quiet) toast('Not saved: a test plan being checked is never saved. Close the check to go back to your homes.'); }
    else if(r && r.ok){ savedSig=sig; SC_PROJECT.libraryId=r.id; if(window.PlanLib && !isTest()) setTimeout(async()=>{ try{ await PlanLib.learn(rec); }catch(e){ console.warn('learn', e); } }, 0);   /* after the saved message, so what was learned is said last */
      if(opt.quiet) savedMark(); else toast(`Saved to Homes done${r.local?' (on this browser: restart serve-spacecraft.py for the shared library)':''}: ${esc(rec.summary.name)}${r.saves>1?`, save ${r.saves}`:''}.`); }
    else if(r && r.conflict){ if(!conflictSaid){ conflictSaid=true; toast(`Not saved: ${esc(r.savedByName || r.savedBy || 'someone')} saved this home at ${esc(String(r.savedAt||'').slice(11,16))} after you opened it. Open it again from Homes to see their changes; your edits since then stay only on this screen.`, 12000); } }
    else if(!opt.quiet) toast('Could not save this home.');
    return r;
  }
  let conflictSaid=false;
  // a quiet save shows on the Save button, not as a message
  let saveBtn=null;
  function savedMark(){ if(!saveBtn) return; saveBtn.textContent='Saved ✓'; saveBtn.title='Saved to Homes done at '+new Date().toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit' })+' (Cmd/Ctrl+S saves now)';
    clearTimeout(savedMark.t); savedMark.t=setTimeout(()=>{ saveBtn.textContent='Save'; }, 2500); }

  /* ---------------- rebuild a record on the canvas ---------------- */
  function rebuildPlan(rec){
    if(window.SCFloors && !SCFloors.loading()) SCFloors.reset();                         // another plan: one floor again (js/floors.js)
    window.SC_PLAN_ID=null; window.SC_ADDBACK=[];                                     // another plan: the last design's add-backs go with it
    if(window.SCLock) SCLock.clear();                                                 // another home: its own locks, if any, come with it
    if(typeof stopReveal==='function'){ quietStop=true; try{ stopReveal(); }catch(e){} quietStop=false; }
    selectNode(null);
    if(window.PlanTrace && PlanTrace.clearPlan) PlanTrace.clearPlan();
    const rooms=(rec.plan.rooms||[]).map(s=>{
      const r=makeRoom(s.x*FT, s.y*FT, s.w*FT, s.h*FT, s.label);
      r.setAttrs({ rid:s.rid||r.getAttr('rid'), rtype:s.rtype, role:s.role, group:s.group, traced:s.traced, printed:s.printed, template:s.template, services:s.services, optServices:s.optServices||null, paint:s.paint, hlPaint:s.hlPaint, accent:s.accent, accent2:s.accent2||null, glassPanel:s.glassPanel||null, ceilingSku:s.ceilingSku||null, leftover:s.leftover, splitFrom:s.splitFrom, fixtures:Array.isArray(s.fixtures) && s.fixtures.length ? s.fixtures : null, structure:Array.isArray(s.structure) && s.structure.length ? s.structure : null });
      return r; });
    (rec.plan.openings||[]).forEach(o=>{ const room=rooms[o.room]; if(!room) return;
      const og=createOpening(room, o.side, o.off*FT, o.type);
      og.setAttrs({ wpx:o.w*FT, off:o.off*FT, slide:o.slide, open:o.open, passage:o.passage, dh:o.dh, sill:o.sill, head:o.head, hinge:o.hinge, swing:o.swing, leaf:o.leaf });
      og.position(openingPos(room, o.side, o.off*FT)); buildOpeningVisual(og); });
    if(window.HL_DRAW_FIXTURES) try{ HL_DRAW_FIXTURES(); }catch(e){ console.warn('[homes] fixtures', e); }   // a washroom's WC and shower off its sheet (js/hl_complete.js)
    rooms.forEach(r=>{ if(typeof layoutOpenings==='function') layoutOpenings(r); renderWalls(r); positionRoomLabel(r); });
    if(window.SpaceRules && SpaceRules.setNotes){ window.SPACE_PLAN=null; SpaceRules.setNotes([]); }   // no design on it yet: no space notes
    if(window.Openings && Openings.relink) Openings.relink();
    if(window.PlanLibQuiet) PlanLibQuiet(true);
    try{ if(window.PlanStage){ if(rec.plan.status==='final') PlanStage.setFinal('library'); else PlanStage.setDraft('library'); } }
    finally{ if(window.PlanLibQuiet) PlanLibQuiet(false); }
    if(window.PLAN_STATE) PLAN_STATE.missed=rec.plan.missed||[];
    if(typeof restackFloor==='function') restackFloor();
    zoomFit(); updateSummary(); layer.batchDraw();
    return rooms;
  }
  // the catalogue (furniture models, HomeLane units) loads after the page: a design waits for it
  const ready=async()=>{ for(const p of [window.HL_READY, window.SKUS_READY]){ try{ if(p) await p; }catch(e){} } };
  // what a saved design holds that the catalogue no longer knows (not even as discontinued): kept with the home, not
  // drawn, and written back on every save, so opening the home never loses it; the lock refuses while it is there
  window.SC_UNDRAWN={ modules:[], skus:[] };
  // opt.fresh: a design laid into a home that was not its own (made ahead, an idea, another home's): today's prices
  // a design laid unit by unit refreshes the side panel and the summary once, at the end (11 Dec 2026: opening a home froze
  // the page for seconds, each unit added working out the selected unit's alternatives and the whole summary again)
  let quietDepth=0;
  function quietly(f){
    if(quietDepth++) { try{ return f(); } finally{ quietDepth--; } }
    const rp=window.renderProps, us=window.updateSummary, noop=function(){};
    window.renderProps=noop; window.updateSummary=noop;
    try{ return f(); }
    finally{ quietDepth--; window.renderProps=rp; window.updateSummary=us;
      try{ if(typeof us==='function') us(); }catch(e){ console.warn('updateSummary', e); }
      try{ if(typeof rp==='function') rp(); }catch(e){ console.warn('renderProps', e); } }
  }
  window.SC_QUIETLY=quietly;
  function rebuildDesign(rec, opt){ return quietly(()=>rebuildDesignNow(rec, opt)); }
  function rebuildDesignNow(rec, opt){
    const d=rec.design || {};
    if(window.SCKeep) SCKeep.begin(opt && opt.fresh ? null : d);                       // a saved design keeps the prices it was quoted at (PD, 22 Oct 2026)
    window.SC_ADDBACK=JSON.parse(JSON.stringify(d.addBack||[]));                      // what its budget fit took out, still to add back
    if(window.SCLayouts) SCLayouts.load(d.roomChoices);                               // the layouts chosen for its rooms
    // a design made ahead (engine/ahead.mjs) or tried from an idea carries its rooms' paint, wallpaper and services by name
    // (PD, 12 Nov 2026: paint in every design); a saved home's rooms come with its plan instead
    (d.roomDecor||[]).forEach(x=>{ const r=layer.find('.room').find(q=>q.getAttr('roomLabel')===x.label); if(!r) return;
      r.setAttrs({ services:x.services||{}, optServices:x.optServices||null, accent:x.accent||null, accent2:x.accent2||null, hlPaint:x.hlPaint||null }); if(x.paint) r.setAttr('paint', x.paint); });
    if(window.HL_RESOLVE) (d.modules||[]).forEach(m=>{ if(!MODULES[m.t]) HL_RESOLVE(m.t); });                // a loft or closure made to a unit's size: made again from its id
    SC_UNDRAWN.modules=(d.modules||[]).filter(m=>!MODULES[m.t]); SC_UNDRAWN.skus=(d.skus||[]).filter(s=>!SKUS[s.id]);
    if(SC_UNDRAWN.modules.length || SC_UNDRAWN.skus.length){ const n=SC_UNDRAWN.modules.length+SC_UNDRAWN.skus.length, ids=[...new Set(SC_UNDRAWN.modules.map(m=>m.t).concat(SC_UNDRAWN.skus.map(s=>s.id)))];
      setTimeout(()=>toast(`${n} item${n>1?'s':''} in this home ${n>1?'are':'is'} not in the catalogue any more (${esc(ids.join(', '))}): kept with the home but not drawn. Put the units it needs back by hand; the quotation can't be locked until then.`, 9000), 600); }
    (d.modules||[]).forEach(m=>{ if(!MODULES[m.t]) return; addModule(m.t); const g=layer.find('.modular').slice(-1)[0];
      g.setAttrs({ optional:m.optional||undefined, uid:m.uid||g.getAttr('uid'), wft:m.wft, dft:m.dft, hft:m.hft, finish:m.finish, grade:m.grade, brands:m.brands||{}, made:m.made||null, mountFt:m.mount!=null ? m.mount : undefined, internals:m.internals||null, sides:m.sides||null, glass:m.glass||null, frame:m.frame||null, feature:m.feature||null, composed:m.composed||null, finishBy:m.finishBy||null, standsOn:m.standsOn||null, hand:m.hand||null, inside:m.inside||null, push:m.push||null, tvu:m.tvu||undefined, stonePick:m.stonePick||null }); if(m.optional) g.opacity(.5);
      g.offsetX(m.wft*FT/2); g.offsetY(m.dft*FT/2); g.position({ x:m.x*FT, y:m.y*FT }); g.rotation(m.rot||0);
      if(window.HL_SETTLE) HL_SETTLE(g);                                                        // sizes not made to measure: the catalogue's
      redrawModule(g); repriceModule(g); });
    if(window.HL_dropStrayTops) HL_dropStrayTops();                                           // saved before its units carried their own tops
    if(window.HL_LEVEL_ALL) HL_LEVEL_ALL();                                                   // one counter height in a kitchen (a sink unit quoted taller)
    const lockOn=(L=>!!(L && !L.unlockedAt))((rec.locks||[]).slice(-1)[0]);
    if(window.HL_LOFT_ALIGN && !lockOn) HL_LOFT_ALIGN(null, { openEnds:true });               // a saved home's open ends kept as saved since 7 Nov 2026 (js/rules_complete.js; case 8)
    if(window.HL_LOFT_TRIM && !lockOn) HL_LOFT_TRIM();                                        // saved with a loft under its side panel (a locked one stays as locked)
    if(window.HL_LOFT_MATCH && !lockOn) HL_LOFT_MATCH();                                      // saved with loft panels and top fillers off their loft's finish (js/hl_reveal.js)
    if(window.HL_CLOSE_JOINTS && !lockOn) HL_CLOSE_JOINTS();                                  // saved with gaps between units that should meet (js/rules_complete.js)
    if(window.HL_SIDES) HL_SIDES(window.SCKeep && SCKeep.kept() ? 'open' : 'fresh');       // side panels at open ends: as saved; with no prices of its own (an AICore record), as they stand
    (d.skus||[]).forEach(s=>{ if(!SKUS[s.id]) return; addSku(s.id, s.accepted); const n=layer.find('.sku').slice(-1)[0];
      n.position({ x:s.x*FT, y:s.y*FT }); n.rotation(s.rot||0); n.setAttrs({ mountFt:s.mount||n.getAttr('mountFt')||0, prop:s.prop, fridgeBay:s.fridgeBay, housedIn:s.housedIn||null });   // an oven or microwave in its housing (js/rules_complete.js appliances)
      if(s.turn && window.SCFloors && SCFloors.isStair(n)){ n.setAttr('turn', s.turn); SCFloors.dress(n); } });   // a staircase climbs the way it was saved (js/floors.js)   // a fixture saved without one hangs at its own (js/room_finish.js)
    (d.rugs||[]).forEach(u=>{ const x=u.x*FT, y=u.y*FT;
      const room=layer.find('.room').find(r=>x>=r.x() && x<=r.x()+r.width() && y>=r.y() && y<=r.y()+r.height()); if(!room) return;
      addRugIn(room, (x-room.x())/room.width(), (y-room.y())/room.height(), u.wft, u.dft, u.col, u.rot); });
    window.SC_PANELS_KEEP=d.panels || null; if(window.SCPanels) SCPanels.load(d.panels, { fresh:!!(opt && opt.fresh) });   // wall panels drawn by hand, at their kept estimates (js/panel_draw.js)
    layer.find('.rug').forEach(g=>g.moveToBottom()); layer.find('.room').forEach(r=>r.moveToBottom());
    if(typeof restackFloor==='function') restackFloor();
    // the Space plan box: the plan's own space reading, with the notes the design was made with
    if(window.SpaceRules){ const LV=(typeof roomByLabel==='function' && roomByLabel('Living cum dining')) || layer.find('.room').find(r=>r.getAttr('rtype')==='living');
      try{ window.SPACE_PLAN = LV && SpaceRules.plan ? SpaceRules.plan(LV) : null; }catch(e){ window.SPACE_PLAN=null; }
      if(SpaceRules.setNotes) SpaceRules.setNotes(rec.notes||[]); }
    selectNode(null); updateSummary(); layer.batchDraw();
  }
  // the confirmed plan behind a home: its drawing back on the canvas, and what is learned from here on
  async function linkPlan(id){
    if(!window.PlanLib){ return; }
    const p=await PlanLib.setCurrent(id||null);
    if(p && p.trace && window.PlanTrace) await PlanTrace.restoreTrace(p.trace);
    PlanLib.markBaseline();
  }
  function useCustomer(rec, brief){
    let key=rec.customerKey;
    if(!(key && CUSTOMERS[key])){ if(!rec.customer) return null; key=registerCustomer(rec.customer); }
    if(brief) foldPersona(CUSTOMERS[key], brief);                                     // the brief Homebook has now for the home's ID
    // a home started as a temporary one keeps its placeholders (a "Temporary home TMP-…" purpose, a ₹12L starting budget
    // in its sales call, transcript and brief), which the deck's "What you told us", the quotation and the brief showed:
    // once it has a Homebook customer, that customer's own purpose, sales call, transcript and budget take their place
    // (PD, 18 Oct 2026: "what the budget of the customer says in the brief can't be 12 lakh")
    const c=CUSTOMERS[key], rid=(rec.project||{}).rosterId || pinnedId(rec.id), copy=v=>JSON.parse(JSON.stringify(v));
    const temp=c && ((c.transcript||{}).by==='temporary home' || !c.purpose || /^Temporary home /.test(c.purpose.lead||'') || /^Temporary home /.test((c.salesforce||{}).intent||''));
    const k=temp && rid && Object.keys(window.ROSTER_IDS||{}).find(x=>ROSTER_IDS[x]===rid), P=k && k!==key && CUSTOMERS[k];
    if(P){
      ['purpose', 'salesforce', 'salesCall', 'transcript'].forEach(f=>{ if(P[f]) c[f]=copy(P[f]); });
      if(P.narrate && !Object.keys(c.narrate||{}).length) c.narrate=copy(P.narrate);
      if(!c.rm && P.rm) c.rm=P.rm;
      c.brief=c.brief||{};
      c.brief.Budget=[P.salesCall && P.salesCall.budget ? P.salesCall.budget : `${lakh((c.signals||{}).budgetPeak || (P.signals||{}).budgetPeak)} all-in`];
      c.brief.Style=(c.brief.Style||[]).filter(l=>!/temporary home/i.test(l)); if(!c.brief.Style.length && (c.signals||{}).stylePrefs) c.brief.Style=[c.signals.stylePrefs.join(', ')];
      if(c.signals && c.signals.derived==='temp') delete c.signals.derived; }
    selectCustomer(key); return key;
  }
  // a Homebook test ID's brief when Homebook isn't answering: its sample customer's own styles (data/personas.js)
  const sampleBrief=rid=>{ const k=Object.keys(window.ROSTER_IDS||{}).find(x=>ROSTER_IDS[x]===rid), s=k && ((window.CUSTOMERS||{})[k]||{}).signals;
    return s && s.styles ? { styles:s.styles } : null; };
  function registerCustomer(c){
    const key=c.__key || slug(c.id || c.name);
    c.__key=key; c.__made=true; CUSTOMERS[key]=c;
    if(!CUSTOMER_ORDER.includes(key)) CUSTOMER_ORDER.unshift(key);
    const sel=document.getElementById('custSelect'); if(sel && ![...sel.options].some(o=>o.value===key)){ const o=document.createElement('option'); o.value=key; o.textContent=c.name; sel.prepend(o); }
    return key;
  }
  // a Homebook ID pinned to a saved home (data/roster_ids.js, ROSTER_HOMES): the link is config, so a save from a stale tab can't undo it
  const pinnedHome=rid=>{ const m=window.ROSTER_HOMES||{}, k=Object.keys(m).find(x=>x.toLowerCase()===String(rid||'').toLowerCase()); return k ? m[k] : null; };
  const pinnedId=homeId=>{ const e=Object.entries(window.ROSTER_HOMES||{}).find(([,h])=>h===homeId); return e ? e[0] : null; };
  // open a saved home: its plan, its customer, its design
  async function openHome(id, opt){
    opt=opt||{};
    if(!opt.resumed) await leave();
    const rec=await getHome(id); if(!rec){ toast('That home is no longer in the library.'); return; }
    await ready();
    const pin=pinnedId(rec.id);
    const rid=pin || (rec.project||{}).rosterId || (window.ROSTER_IDS && ROSTER_IDS[rec.customerKey||'']);
    const brief=rid ? (await rosterPersona(rid)) || sampleBrief(rid) : null;                // what the customer said in the meetings, as Homebook has it now
    let followed=[];
    opening=true;
    try{
      rebuildPlan(rec);
      window.SC_HOME=Object.assign({}, rec.home || {}, { id:(rec.home||{}).id || 'lib-'+rec.id });
      // a saved home opens on its own plan: picking its customer must not lay that customer's Homebook test plan over it
      const rp=rid && window.ROSTER_PLANS && ROSTER_PLANS[rid];
      window.SC_PLAN_ID = rp || null;
      const key=useCustomer(rec, brief);
      window.SC_PLAN_ID = null;
      // a home whose customer is not on this Mac (an AICore design record) opens with none: the last home's customer,
      // brief and budget are not its own (21 Oct 2026: the engine priced such a home by whatever it had opened before)
      if(!key){ currentCustomer=null; currentParams=null; const bi=document.getElementById('budgetInput'); if(bi) bi.value='';
        const b=document.getElementById('custBtn'); if(b) b.innerHTML=`<span class="cust-nm">${esc((rec.summary||{}).name||'No customer')}</span>`; }
      // the levers it was designed and priced with, as they were: grade, finish, styles, and how hard the budget was held
      // (the quote's furniture and decor discounts follow it), with or without a customer
      if(rec.params && typeof currentParams!=='undefined') currentParams=Object.assign(currentParams || {}, rec.params);
      rebuildDesign(rec);
      setBudget(budgetOf(rec.quote));                                                   // the budget it was priced at, not only the customer's
      if(window.SCFloors) SCFloors.load(rec);                                           // its floors above the ground floor (js/floors.js)
      await linkPlan(rec.planId);
      Object.assign(SC_PROJECT, { key:rec.id, source:(rec.project||{}).source || 'library', rosterId:(rec.project||{}).rosterId || null, tempId:(rec.project||{}).tempId || null, libraryId:rec.id, first:(rec.project||{}).first || null, made:(rec.project||{}).made || null });   // made: which scripts made the design (js/ahead.js)
      if(pin) Object.assign(SC_PROJECT, { source:'roster', rosterId:pin });                    // the pinned Homebook ID wins over what the record says; the next save carries it
      document.dispatchEvent(new CustomEvent('sc:home', { detail:window.SC_HOME }));
      if(window.SCOptions) SCOptions.load(rec);
      if(window.SCLock) SCLock.load(rec);
      savedSig=sigOf(snapshot()); baseAt[rec.id]=rec.rev ?? null; conflictSaid=false;   // the revision saves are made on
      // the styles the brief names go on the design it opens with (Option A, or its only design), and save with it; a
      // locked version stays as it was locked, and the other options are alternatives that keep their own
      const opts=window.SCOptions ? SCOptions.list() : [], first=!opts.length || (SCOptions.active()||{}).id===opts[0].id;
      if(first && window.SCStyles && SCStyles.follow) followed=SCStyles.follow();
      const mended=window.SCStyles && SCStyles.mend ? SCStyles.mend() : 0;                // a kitchen style that reached the lofts over a wardrobe
      const when=String(rec.savedAt||'').replace('T',' ').slice(0,16);
      // what it comes to now, as the quote shows it: a move since it was saved is said. It keeps the prices it was quoted
      // at (js/kept_prices.js), so it moves only by what changed on opening (the brief's styles); a home saved before
      // 22 Oct 2026 has no prices of its own and is priced on the release loaded now. A locked quotation keeps its own price
      const rel=typeof HL_CATALOGUE!=='undefined' && HL_CATALOGUE.release ? HL_CATALOGUE.release.id : null, savedRel=(rec.catalogue||{}).release;
      const kept=!!(window.SCKeep && SCKeep.kept()), keptRel=kept ? SCKeep.release() : null;
      const savedPay=(rec.quote||{}).payable, nowPay=savedPay && layer.find('.modular').length && !(window.SCLock && SCLock.locked()) ? quoteTotals().payable : null;
      const moved=nowPay!=null && Math.abs(nowPay-savedPay)>=1000
        ? ` It comes to ${inr(nowPay)} now${!kept && rel ? ` on catalogue release ${rel}` : ''}${followed.length ? ' with those styles' : ''}; it was saved at ${inr(savedPay)}${!kept && savedRel && savedRel!==rel ? ` on release ${savedRel}` : ''}.` : '';
      const held=kept && keptRel && rel && keptRel!==rel ? ` It keeps the prices it was quoted at on catalogue release ${keptRel}; what you change or add is priced on release ${rel}.` : '';
      const fol=(followed.length ? ` The styles in the brief are on it now: ${followed.join(', ')}.` : '')+moved+held
        + (mended ? ` ${mended} loft part${mended>1?'s':''} over the wardrobes had the kitchen's style: back in the wardrobe style.` : '');
      toast((opt.resumed ? `${esc(rec.summary.homeName||rec.summary.name)} for ${esc(rec.summary.name)}, as you left it (saved ${esc(when)}). Design reveal starts it over.`
        : `Opened ${esc(rec.summary.name)}${key?'':' (its customer is not on this Mac)'}, as it was saved ${esc(when)}.`)+fol, fol ? 9000 : 6500);
    } finally { opening=false; }
    closeHub();
  }
  // a home already designed for this customer opens as it was left (a sample home or a template too)
  const sampleKey=(homeId, c)=>slug((homeId||'home')+'-'+((c||{}).id||(c||{}).name||'customer'));
  async function resumeKey(key, homeId){
    if(!key) return false; const rec=await getHome(key);
    if(!rec || !((rec.design||{}).modules||[]).length) return false;
    if(homeId && (rec.home||{}).id && rec.home.id!==homeId) return false;                // a different plan saved under that key: not this sample
    await openHome(rec.id, { resumed:true }); return true; }
  const resumeSample=()=>resumeKey(sampleKey((window.SC_HOME||{}).id, currentCustomer), (window.SC_HOME||{}).id);
  const resumeTemplate=tid=>resumeKey(sampleKey(tid, currentCustomer), tid);
  // a plan traced on a sample home is a new home of its own (named after the plan), not that sample's design
  document.addEventListener('sc:traced', ()=>{ if(SC_PROJECT.source==='sample'){ Object.assign(SC_PROJECT, { source:'traced', key:null, libraryId:null }); projectKey(); savedSig=null; } });
  // a past home's plan (or its whole design) for the project on the canvas
  async function usePlan(id, withDesign){
    const rec=await getHome(id); if(!rec) return;
    await ready();
    rebuildPlan(rec);
    window.SC_HOME={ id:'from-'+rec.id, name:(rec.home||{}).name || rec.summary.homeName || 'Plan from '+rec.summary.name, line:`plan from ${rec.summary.name}${rec.summary.society?', '+rec.summary.society:''}` };
    if(withDesign) rebuildDesign(rec);                                                // at the prices it was made with (js/kept_prices.js)
    await linkPlan(rec.planId);
    // a project from Homebook or started clean keeps its own key; a sample or an opened home becomes a new home
    if(SC_PROJECT.source==='sample' || SC_PROJECT.source==='library'){ SC_PROJECT.source='library'; SC_PROJECT.key=null; SC_PROJECT.libraryId=null; projectKey(); }
    closeHub();
    if(withDesign) toast(`Design of ${esc(rec.summary.name)} placed for ${esc((currentCustomer||{}).name||'this project')}: Fit to budget re-grades it.`);
    else await firstDesign(`Plan of ${esc(rec.summary.name)} in place.`, `Plan of ${esc(rec.summary.name)} in place. Design reveal designs it for ${esc((currentCustomer||{}).name||'this project')}.`);
  }

  /* ---------------- Homebook ---------------- */
  // Homebook's HomeLane book, read once each time the hub opens; every search runs over it here (Homebook's own search
  // takes one phrase; this takes several words, in any order)
  let rosterRows=null;
  async function rosterAll(){
    if(HB_OFF) return [];
    if(rosterRows) return rosterRows;
    const r=await fetch(`${ROSTER}/api/orders?persona=order_desk&brand=homelane&status=all&sort=customer`); if(!r.ok) throw new Error('Homebook '+r.status);
    return rosterRows=(await r.json()).rows || [];
  }
  const rosterHay=o=>o.__hay || (o.__hay=[o.hay, o.config, o.city, o.id, o.showroom].join(' ').toLowerCase());
  async function rosterSearch(q){ const Q=parseQuery(q); return (await rosterAll()).filter(o=>matchesQ(rosterHay(o), o.config, Q)); }
  const STAGE_RANK={ design:0, booked:1, booking:2, before_booking:2, production:3, installing:4, handed_over:5 };
  // Homebook's persona (customer.persona_updated, folded: the brief Recorder writes from a meeting's transcript) into a
  // customer's brief and signals: the styles it names (signals.styles; js/kitchen_styles.js follows them), the style
  // words and what to avoid. Runs again on every open with what Homebook says now; the customer's own words are kept
  function foldPersona(c, p){
    if(!c || !p) return c; c.signals=c.signals||{}; c.brief=c.brief||{};
    const base=c.__base || (c.__base={ stylePrefs:(c.signals.stylePrefs||[]).slice(), mustHaves:(c.signals.mustHaves||[]).slice(), Style:(c.brief.Style||[]).slice(),
      styles:JSON.parse(JSON.stringify(c.signals.styles||{})) });
    const list=v=>Array.isArray(v) ? v.filter(Boolean).map(String) : v ? String(v).split(/\s*,\s*/).filter(Boolean) : [];
    const words=list(p.style), liked=list(p.liked), avoid=list(p.avoid).concat(list(p.disliked)), must=list(p.mustHave);
    // no white (PD, 15 Oct 2026): where Homebook's brief names a white style for a place, the home's own brief keeps its pick there
    const white=id=>!!(id && window.SCStyles && SCStyles.isWhite && SCStyles.isWhite(id)), asMap=v=>typeof v==='string' ? { '*':v } : (v && typeof v==='object' ? v : {});
    const clean=(mine, theirs)=>{ const out={};
      if(theirs.kitchen || mine.kitchen){ const k=!white(theirs.kitchen) && theirs.kitchen || (!white(mine.kitchen) && mine.kitchen) || null; if(k) out.kitchen=k; }
      ['wardrobe','tv'].forEach(r=>{ const t=asMap(theirs[r]), m=asMap(mine[r]), o={};
        new Set([...Object.keys(t), ...Object.keys(m)]).forEach(l=>{ const v=!white(t[l]) && t[l] || (!white(m[l]) && m[l]) || null; if(v) o[l]=v; });
        if(Object.keys(o).length) out[r]=o; });
      return out; };
    // a saved home's own copy of the brief may hold only the old white picks: then the sample brief its Homebook ID stands for
    // (data/personas.js, ROSTER_IDS) gives the pick, and its finish if the home's is white
    const rid=[c.rosterId, c.name, c.id].find(x=>/^Ben-[A-Z]-\d{10}$/i.test(String(x||''))), sk=rid && Object.keys(window.ROSTER_IDS||{}).find(k=>ROSTER_IDS[k]===rid),
      sample=sk && CUSTOMERS[sk] && CUSTOMERS[sk]!==c ? (CUSTOMERS[sk].signals||{}) : null;
    if(p.styles && typeof p.styles==='object') c.signals.styles=clean(clean(sample && sample.styles || {}, base.styles||{}), p.styles);   // Homebook's, else the home's own, else the sample's
    if(sample && sample.finish && !['white','acrylic'].includes(sample.finish) && (!c.signals.finish || ['white','acrylic'].includes(c.signals.finish))) c.signals.finish=sample.finish;
    c.signals.stylePrefs=[...new Set(base.stylePrefs.concat(words, liked))];
    c.signals.mustHaves=[...new Set(base.mustHaves.concat(must))];
    if(avoid.length) c.signals.avoid=avoid;
    const nm=id=>{ const s=window.SCStyles && SCStyles.get(id); return s ? s.name : id; };
    const st=p.styles ? (c.signals.styles||{}) : {}, named=[st.kitchen && `kitchen: ${nm(st.kitchen)}`,
      ...['wardrobe','tv'].flatMap(k=>{ const v=st[k]; if(!v) return []; const m=typeof v==='string' ? { '*':v } : v, w=k==='tv' ? 'TV unit' : 'wardrobes';
        return Object.keys(m).map(l=>`${w}${l==='*' ? '' : ' in '+l}: ${nm(m[l])}`); })].filter(Boolean);
    const lines=[ words.length ? words.join(', ') : null, named.length ? 'Styles picked: '+named.join('; ') : null, liked.length ? 'Liked: '+liked.join(', ') : null, avoid.length ? 'Avoid: '+avoid.join(', ') : null ].filter(Boolean);
    if(lines.length) c.brief.Style=lines.concat(base.Style.filter(l=>!/^Not (in Homebook|captured)/.test(l)));
    // the rest of a design session's brief, when Homebook's has it (PD, 17 Oct 2026: the input brief carries the rich
    // home, and the design is built on it): the budget, the grade and finish, how the family decides, the product photos
    // they said yes to (catalogue codes), the appliances, the wardrobe internals and the room finishing (curtains with
    // their colours, panelling, partitions, ceilings: js/rules_complete.js reads them)
    const inr=Number(p.budgetInr), GR=window.GRADE_ORDER || ['economy','standard','premium','luxe'], MIX=['visionary','saver','analyst','sprinter'];
    if(inr>0) c.signals.budgetPeak=Math.round(inr);
    if(GR.includes(p.grade)) c.signals.grade=p.grade;
    if(typeof p.finish==='string' && p.finish && !['white','acrylic'].includes(p.finish)) c.signals.finish=p.finish;
    if(typeof p.counter==='string' && p.counter) c.signals.counter=p.counter;
    if(p.mix && typeof p.mix==='object' && MIX.some(k=>+p.mix[k]>0)) c.persona=Object.fromEntries(MIX.filter(k=>+p.mix[k]>0).map(k=>[k, +p.mix[k]]));
    if(Array.isArray(p.products)) c.signals.liked=[...new Set(list(p.products))];
    if(Array.isArray(p.wants)) c.signals.wants=[...new Set((c.signals.wants||[]).concat(list(p.wants).filter(w=>typeof SKUS!=='undefined' && SKUS[w])))];
    ['appliances','internals','fixtures'].forEach(k=>{ if(Array.isArray(p[k])) c.signals[k]=list(p[k]); });   // fixtures: the AC, fans, wall lights in the quote (js/rules_complete.js)
    if(p.decor && typeof p.decor==='object') c.signals.decor=Object.assign({}, c.signals.decor||{}, JSON.parse(JSON.stringify(p.decor)));
    c.fromRoster=Object.assign({}, c.fromRoster||{}, { persona:{ meeting:p.meeting || null, from:p.from || null, at:p.updatedAt || null } });
    return c;
  }
  // a test home's brief as Homebook has it now (the ledger may not be running: then the persona's own, from data/personas.js)
  async function rosterFull(id){
    if(HB_OFF) return null;
    try{ const ac=new AbortController(), t=setTimeout(()=>ac.abort(), 1500);
      const r=await fetch(`${ROSTER}/api/orders/${encodeURIComponent(id)}?full=1&persona=order_desk`, { signal:ac.signal }); clearTimeout(t);
      return r.ok ? await r.json() : null; }catch(e){ return null; }
  }
  async function rosterPersona(id){ const full=await rosterFull(id); return full && full.persona || null; }
  // the floor plan the customer shared, filed on the Homebook home (the website files it with the lead: kind floor_plan)
  const sharedPlanOf=full=>(((full||{}).artefacts||{}).files||[]).filter(f=>f.kind==='floor_plan' && f.sha256).pop() || null;
  async function traceShared(f){
    try{ const r=await fetch(`${ROSTER}/api/files/${f.sha256}`); if(!r.ok) throw new Error('Homebook '+r.status);
      const file=new File([await r.blob()], f.name || 'Floor plan', { type:f.mime || 'image/jpeg' });
      if(window.PlanTrace && PlanTrace.openWith) await PlanTrace.openWith(file); return true; }
    catch(e){ toast(`The floor plan on the Homebook home didn't open (${esc(e.message||e)}): Plan, Import floor plan, to trace it by hand.`, 7000); return false; }
  }
  // a Homebook test home on the plan its customer shared: the test plan (ROSTER_PLANS) isn't laid over it later
  let sharedFor=null;
  const keepShared=()=>{ if(sharedFor && SC_PROJECT.rosterId===sharedFor && layer.find('.room').length) window.SC_PLAN_ID=(window.ROSTER_PLANS||{})[sharedFor] || null; };
  document.addEventListener('sc:home', keepShared); document.addEventListener('sc:traced', keepShared);
  // a SpaceCraft customer from a Homebook project: what Homebook knows, and a starting brief derived from it
  function customerFromRoster(o, full){
    const site=(full&&full.site)||{}, dd=(full&&full.dateDriver)||{}, value=(full&&full.value)||o.value||0, design=(full&&full.design)||null;
    const scopeLines=design ? (design.rooms||[]).map(r=>`${r.room}: ${(r.modules||[]).map(m=>`${m.label}${m.qty>1?' x'+m.qty:''}${m.dims?' ('+m.dims+')':''}`).join(', ')}`) : [];
    const scopeText=scopeLines.join(' ').toLowerCase();
    const must=[ /sliding/.test(scopeText) && 'sliding wardrobe', /study/.test(scopeText) && 'study', /tall|pantry/.test(scopeText) && 'storage',
      /puja|pooja|mandir/.test(scopeText) && 'pooja', /island/.test(scopeText) && 'island' ].filter(Boolean);
    const persona = value>=2500000 ? { visionary:0.5, analyst:0.3, sprinter:0.2 } : value>=1500000 ? { analyst:0.45, visionary:0.25, sprinter:0.3 }
                  : value>=1000000 ? { analyst:0.4, saver:0.4, sprinter:0.2 } : { saver:0.6, analyst:0.3, sprinter:0.1 };
    const first=(o.customer||'').split(' ')[0];
    const c={
      id:o.id, name:o.customer, designer:o.designer || '', rm:o.pm || '', stage:'visit',
      roster:{ id:o.id, orderId:o.orderId, stage:o.stage, status:o.statusLabel, city:o.city, value, showroom:o.showroom, pm:o.pm, designer:o.designer,
        site, moveIn:dd.by || null, moveInNote:dd.note || null, scope:scopeLines, designVersion:design && design.version, tags:o.tags || [] },
      salesforce:{ meeting:'', intent:`Homebook project, ${o.statusLabel || o.stage}, order value ${lakh(value)}`, config:o.config || site.config || '', area:null,
        project:site.project || o.showroom || '', city:o.city },
      salesCall:{ by:o.designer || '', budget:`${lakh(value)} order value (Homebook)`, occupants:'', notes:dd.note || '' },
      brief:{
        Lifestyle:[ site.address || o.city, dd.note ? `Move in: ${dd.note}` : (dd.by ? 'Move in by '+String(dd.by).slice(0,10) : 'Move-in date not in Homebook') ].filter(Boolean),
        Budget:[ `${lakh(value)} order value in Homebook (used as the budget the customer pays)`, o.collectedPct!=null ? `${o.collectedPct}% collected so far` : null ].filter(Boolean),
        Style:[ 'Not in Homebook: confirm finish and style with the customer (the starting grade comes from the order value)' ],
        Modular:scopeLines.length ? scopeLines.map(l=>'Homebook design v'+(design.version||'')+': '+l) : ['No design version in Homebook yet'],
        NonNegotiables:must.length ? must.map(m=>'From the Homebook scope: '+m) : ['None recorded'],
      },
      signals:{ budgetPeak:value || 1000000, wants:[], stylePrefs:[], mustHaves:must, derived:'roster' },
      persona,
      transcript:{ by:'from Homebook', text:`No store-visit conversation is captured in SpaceCraft for this project yet. What Homebook has: order ${o.orderId||o.id}, ${o.statusLabel||o.stage}, ${o.config||''} at ${site.project||o.city}${site.address?' ('+site.address+')':''}, order value ${lakh(value)}${dd.note?', move in: '+dd.note:''}${o.designer?', designer '+o.designer:''}${o.pm?', project manager '+o.pm:''}.${scopeLines.length?' Homebook design v'+(design.version||'')+': '+scopeLines.join('; ')+'.':''}` },
      purpose:{ head:`${first}'s home, from Homebook`, lead:`${o.config || ''} at ${site.project || o.city}. The brief is derived from the Homebook order; confirm it with the customer.`, points:scopeLines.slice(0,4) },
      narrate:{},
    };
    return full && full.persona ? foldPersona(c, full.persona) : c;                           // the brief Homebook has from the meetings
  }
  async function startFromRoster(id){
    let o=(lastRoster||[]).find(r=>r.id===id), full=null;
    try{ const r=await fetch(`${ROSTER}/api/orders/${encodeURIComponent(id)}?full=1&persona=order_desk`); if(r.ok) full=await r.json(); }catch(e){}
    if(!o && full) o={ id:full.id, orderId:full.orderId, customer:(full.customer||{}).name, city:(full.site||{}).city, config:(full.site||{}).config, value:full.value, stage:full.status };
    if(!o){ toast('Homebook did not answer for that project.'); return; }
    const c=customerFromRoster(o, full), key=registerCustomer(c);
    // a home already done for this project: open it instead of starting over (read from the library, whoever calls)
    lastHomes=await listHomes();
    const done=(await getHome(slug('roster-'+o.id))) ? { id:slug('roster-'+o.id) } : lastHomes.find(h=>h.rosterId===o.id);
    if(done){ await openHome(done.id); return; }
    clearCanvas();
    window.SC_HOME={ id:slug('roster-'+o.id), name:`${c.salesforce.config} at ${c.salesforce.project}`.trim(), line:[c.roster.site.address, o.id].filter(Boolean).join(' · ') };
    Object.assign(SC_PROJECT, { key:slug('roster-'+o.id), source:'roster', rosterId:o.id, libraryId:null });
    selectCustomer(key);
    document.dispatchEvent(new CustomEvent('sc:home', { detail:window.SC_HOME }));
    // homes done in the same society first: their plans are likely this plan
    const same=(lastHomes||[]).filter(h=>h.society && c.salesforce.project && h.society.toLowerCase()===c.salesforce.project.toLowerCase());
    closeHub();
    // the floor plan the customer shared on the website (the test flow's lead, Ben-T-3020000008, every run): traced where
    // you can see it, and the plan starts blank, nothing laid on it until Design reveal (PD, 13 Oct 2026)
    const shared=sharedPlanOf(full);
    if(shared){ sharedFor=o.id; toast(`${esc(o.id)} from Homebook: tracing the floor plan they shared, ${esc(String(shared.name||'').replace(/^.*·\s*/, ''))}.`, 6000); await traceShared(shared); return; }
    const planId=window.ROSTER_PLANS && window.ROSTER_PLANS[o.id], tpl=planId && typeof HOME_TEMPLATES!=='undefined' && HOME_TEMPLATES.find(t=>t.id===planId);
    if(tpl) await firstDesign(`${esc(o.id)} from Homebook, on its own plan: ${esc(tpl.name)}.`, `${esc(o.id)} from Homebook, on its own plan: ${esc(tpl.name)}. Design reveal designs it.`);
    else toast(`${esc(c.name)} from Homebook (${esc(o.id)}): trace the plan (Plan), draw it (Room)${same.length?`, or use the plan of ${same.length} home${same.length>1?'s':''} done in ${esc(c.salesforce.project)} (Homes)`:''}.`, 9000);
  }

  /* ---------------- start clean ---------------- */
  function clearCanvas(){
    if(window.SCFloors) SCFloors.reset();                                              // one floor again (js/floors.js)
    window.SC_PLAN_ID=null; SC_UNDRAWN.modules=[]; SC_UNDRAWN.skus=[]; SC_PROJECT.first=null; SC_PROJECT.made=null;   // what the first design was laid from, and by which scripts (js/ahead.js)
    if(window.SCLock) SCLock.clear();
    if(typeof stopReveal==='function'){ quietStop=true; try{ stopReveal(); }catch(e){} quietStop=false; }
    selectNode(null);
    if(window.PlanTrace && PlanTrace.clearPlan) PlanTrace.clearPlan();
    if(window.PlanStage) PlanStage.setDraft('clean');
    if(window.SpaceRules && SpaceRules.setNotes) SpaceRules.setNotes([]);
    if(window.PlanLib) PlanLib.setCurrent(null);
    updateSummary(); layer.batchDraw();
  }
  // the deployed build has no Homebook to look an ID up in: a customer ID nobody has used yet starts a new home under it
  // (the customer's ID is the home's own, so typing it again opens it); its plan is traced or taken from Homes
  function startForId(id, keep){
    startClean({ name:id, keep:!!keep });                                                               // no brief yet: the baseline (js/brain.js), its budget by the plan's bedrooms
    const key=slug(id); if(currentCustomer) Object.assign(currentCustomer, { id, customerId:id });
    window.SC_HOME=Object.assign({}, window.SC_HOME||{}, { id:key, name:id });
    Object.assign(SC_PROJECT, { key, source:'clean', customerId:id });
    if(!keep) toast(`A new home for <b>${esc(id)}</b>. It saves as you work.`, 5000);           // the canvas says how to get its plan (paintEmpty)
  }
  // a home with no project (PD, 11 Dec 2026: "disconnect it from the need to have to assign it to a project ... It could
  // either be that it has a project or it doesn't have a project. It's okay"): made for you the moment work starts with
  // nothing open (a plan uploaded or drawn, a plan done before, Design reveal or the brief on a plan on the canvas), as a
  // test project is (TEST-, the date and time: saved as you work, never sent, never teaching the plan library). keep: the
  // plan on the canvas stays, the home made round it. Returns its ID.
  let looseKey=null;
  const looseId=()=>{ const d=new Date(), p=n=>String(n).padStart(2,'0'); return `TEST-${p(d.getDate())}${['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][d.getMonth()]}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
  function looseHome(keep){
    if(currentCustomer && SC_PROJECT.source!=='none') return SC_PROJECT.tempId || SC_PROJECT.customerId || null;
    const id=looseId(); startForId(id, keep); SC_PROJECT.tempId=id; keepOpen(id); looseKey=SC_PROJECT.key;   // started blank or on a plan: no "first, its plan" card over it
    if(window.SC_HOME) window.SC_HOME.name='A home, no project';
    if(currentCustomer) currentCustomer.name='A home, no project';
    const b=document.getElementById('custBtn'); if(b) b.innerHTML=`<span class="cust-nm">${esc(id)}</span>`;
    const tag=document.querySelector('.ed-top .tag'); if(tag){ tag.textContent='No project'; tag.title='Saved as you work; give it a customer\'s ID from Start'; }
    toast(`No project needed: this home is <b>${esc(id)}</b>, saved as you work. Give it a customer's ID any time from Start.`, 6000);
    return id;
  }
  function startClean(form){
    const name=(form.name||'').trim() || 'New project', budget=Math.round(parseFloat(form.budget||'0')*1e5) || 0;
    const persona = budget>=2500000 ? { visionary:0.5, analyst:0.3, sprinter:0.2 } : budget>=1500000 ? { analyst:0.45, visionary:0.25, sprinter:0.3 }
                  : budget>=1000000 ? { analyst:0.4, saver:0.4, sprinter:0.2 } : { saver:0.6, analyst:0.3, sprinter:0.1 };
    const id='NEW-'+Date.now().toString(36).toUpperCase(), keep=!!form.keep;
    const c={ id, name, designer:'', rm:'', stage:budget ? 'visit' : 'sales',
      salesforce:{ meeting:'', intent:budget ? `New project, budget ${lakh(budget)}` : 'New project: add the budget to design it', config:form.bhk||'', area:null, project:form.society||'', city:form.city||'' },
      salesCall:{ by:'', budget:budget ? lakh(budget) : 'not set', occupants:'', notes:'' } };
    if(budget) Object.assign(c, { signals:{ budgetPeak:budget, wants:[], stylePrefs:[], mustHaves:[], derived:'clean' }, persona,
      transcript:{ by:'new project', text:'Started clean in SpaceCraft: no store-visit conversation captured yet. The starting grade comes from the budget.' },
      purpose:{ head:`${name.split(' ')[0]}'s home`, lead:'A new project started clean in SpaceCraft.', points:[] }, narrate:{},
      brief:{ Budget:[`${lakh(budget)} (what the customer pays)`], Style:['Not captured yet'] } });
    const key=registerCustomer(c);
    if(!keep) clearCanvas();
    window.SC_HOME={ id:slug('new-'+name+'-'+id), name:[form.bhk, form.society].filter(Boolean).join(' at ') || name, line:[form.society, form.city].filter(Boolean).join(', ') };
    Object.assign(SC_PROJECT, { key:slug('new-'+name+'-'+id), source:'clean', rosterId:null, libraryId:null, tempId:null });
    selectCustomer(key);
    document.dispatchEvent(new CustomEvent('sc:home', { detail:window.SC_HOME }));
    closeHub();
    if(!keep) toast('A clean start: trace a plan (Plan), draw rooms (Room), or use a plan from Homes.', 7000);
  }

  /* ---------------- the hub: start, search, analytics ---------------- */
  let lastHomes=null, lastRoster=null, lastPlans=[], hubMode='start', rosterErr=null, searchSeq=0;
  const sampleRows=()=>(typeof HOME_TEMPLATES!=='undefined' ? HOME_TEMPLATES : []).map(t=>({ kind:'sample', id:t.id, name:t.name, bhk:t.bhk, line:t.line, hay:[t.name, t.bhk, t.line, t.source, 'sample plan template'].join(' ').toLowerCase() }));
  function parseQuery(qs){
    let q=String(qs||'').toLowerCase(); const m=q.match(/(\d)\s*-?\s*bhk/); if(m) q=q.replace(m[0], ' ');
    return { bhk:m ? m[1]+' bhk' : null, words:q.split(/\s+/).filter(Boolean) };
  }
  const hit=(hay, w)=>/^\d+$/.test(w) ? (' '+hay.replace(/[^a-z0-9]+/g,' ')+' ').includes(' '+w+' ') : hay.includes(w);
  const matchesQ=(hay, bhk, Q)=>(!Q.bhk || String(bhk||'').toLowerCase()===Q.bhk) && Q.words.every(w=>hit(hay, w));
  const CSS=`
  #scHub{ position:fixed; inset:0; z-index:100004; background:rgba(20,22,26,.55); display:flex; align-items:flex-start; justify-content:center; overflow:auto; padding:48px 18px; }
  #scHub .hb{ font-family:'Lato','Inter',Arial,sans-serif; background:#fff; width:100%; max-width:980px; border-radius:16px; box-shadow:0 22px 70px rgba(0,0,0,.4); color:#1c1e24; overflow:hidden; }
  #scHub .hb-top{ display:flex; align-items:center; gap:14px; padding:18px 22px 0; }
  #scHub .hb-title{ font-weight:900; font-size:20px; color:#284180; flex:1; }
  #scHub .hb-tabs{ display:flex; gap:4px; padding:12px 22px 0; border-bottom:1px solid #eceef1; }
  #scHub .hb-tab{ border:none; background:none; padding:9px 14px; font:700 13px Lato,Arial; color:#646363; cursor:pointer; border-bottom:2px solid transparent; }
  #scHub .hb-tab.on{ color:#284180; border-color:#284180; }
  #scHub .hb-x{ border:none; background:#eef0f3; color:#33363d; border-radius:9px; padding:8px 12px; font:800 11px Lato,Arial; cursor:pointer; }
  #scHub .hb-body{ padding:18px 22px 22px; }
  #scHub .hb-grid{ display:grid; grid-template-columns:300px 1fr; gap:22px; }
  #scHub .hb-card{ border:1px solid #e3e6ec; border-radius:12px; padding:14px; }
  #scHub .hb-card h3{ margin:0 0 4px; font-size:15px; color:#284180; } #scHub .hb-card p{ margin:0 0 10px; font-size:12px; color:#646363; line-height:1.45; }
  #scHub label{ display:block; font-size:11px; color:#646363; margin:8px 0 3px; font-weight:700; }
  #scHub input.hb-in{ width:100%; box-sizing:border-box; border:1px solid #d8dade; border-radius:9px; padding:8px 10px; font:600 13px Lato,Arial; }
  #scHub .hb-go{ margin-top:12px; width:100%; border:none; border-radius:9px; padding:10px; background:#E71C24; color:#fff; font:800 13px Lato,Arial; cursor:pointer; }
  #scHub .hb-q{ width:100%; box-sizing:border-box; border:1px solid #d8dade; border-radius:11px; padding:11px 13px; font:600 14px Lato,Arial; }
  #scHub .hb-q:focus, #scHub input.hb-in:focus{ outline:none; border-color:#284180; box-shadow:0 0 0 3px rgba(40,65,128,.14); }
  #scHub .hb-hint{ font-size:11.5px; color:#8a8f96; margin:6px 2px 10px; }
  #scHub .hb-sec{ font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:.05em; color:#8a8f96; margin:14px 2px 6px; }
  #scHub .hb-list{ max-height:52vh; overflow:auto; }
  #scHub .hb-row{ display:flex; gap:12px; align-items:center; padding:10px 12px; border-radius:11px; border:1px solid #f0f1f4; margin-bottom:6px; }
  #scHub .hb-row:hover{ background:#f7f9fd; }
  #scHub .hb-main{ flex:1; min-width:0; } #scHub .hb-nm{ font-weight:800; font-size:13.5px; } #scHub .hb-sub{ font-size:11.5px; color:#646363; margin-top:2px; }
  #scHub .hb-tags{ display:flex; flex-wrap:wrap; gap:4px; margin-top:4px; } #scHub .hb-tag{ font-size:10.5px; background:#EAF4FB; color:#284180; border-radius:6px; padding:2px 6px; }
  #scHub .hb-act{ display:flex; gap:6px; flex-shrink:0; }
  #scHub .hb-b{ border:1px solid #d8dade; background:#fff; border-radius:8px; padding:6px 10px; font:700 11.5px Lato,Arial; color:#284180; cursor:pointer; white-space:nowrap; }
  #scHub .hb-b.pri{ background:#284180; color:#fff; border-color:#284180; }
  #scHub .hb-empty{ padding:14px; color:#8a8f96; font-size:12.5px; }
  #scHub .hb-foot{ display:flex; justify-content:space-between; align-items:center; margin-top:14px; font-size:12px; color:#646363; }
  #scHub .hb-link{ border:none; background:none; color:#284180; font:700 12px Lato,Arial; cursor:pointer; padding:0; text-decoration:underline; }
  #scHub .an-kpis{ display:grid; grid-template-columns:repeat(5,1fr); gap:10px; margin-bottom:14px; }
  #scHub .an-k{ background:#FAF9F5; border-radius:10px; padding:10px 12px; } #scHub .an-k span{ display:block; font-size:10.5px; color:#646363; text-transform:uppercase; letter-spacing:.04em; }
  #scHub .an-k b{ font-size:17px; color:#284180; }
  #scHub .an-cols{ display:grid; grid-template-columns:1fr 1fr; gap:16px; } #scHub .an-box{ border:1px solid #eceef1; border-radius:11px; padding:12px; }
  #scHub .an-box h4{ margin:0 0 8px; font-size:12.5px; color:#284180; }
  #scHub .an-bar{ display:grid; grid-template-columns:150px 1fr 60px; gap:8px; align-items:center; font-size:11.5px; margin:4px 0; }
  #scHub .an-bar i{ display:block; height:9px; border-radius:5px; background:#3777B6; }
  #scHub .an-note{ font-size:11.5px; color:#646363; margin-top:10px; line-height:1.5; }
  #scHub .hb-start{ max-width:600px; margin-top:6vh; }
  #scHub .st-body{ padding:28px 30px 22px; }
  #scHub .st-sub{ font-size:13px; color:#646363; margin-bottom:18px; }
  #scHub .st-row{ display:flex; gap:8px; } #scHub .st-row .hb-q{ flex:1; }
  #scHub .st-go{ border:none; border-radius:11px; padding:0 20px; background:#284180; color:#fff; font:800 13.5px Lato,Arial; cursor:pointer; }
  #scHub .st-msg{ min-height:18px; font-size:12px; color:#646363; margin:7px 2px 0; line-height:1.45; } #scHub .st-msg.bad{ color:#b3261e; }
  #scHub .st-or{ display:flex; align-items:center; gap:10px; color:#a0a4ab; font-size:11.5px; margin:14px 0; } #scHub .st-or:before, #scHub .st-or:after{ content:''; flex:1; height:1px; background:#eceef1; }
  #scHub .st-new{ width:100%; border:1px solid #d8dade; background:#fff; border-radius:11px; padding:11px; font:800 13.5px Lato,Arial; color:#284180; cursor:pointer; }
  #scHub .st-new:hover{ border-color:#284180; background:#f7f9fd; }
  #scHub .st-form label:first-child{ margin-top:0; } #scHub .st-more{ margin-top:10px; font-size:12px; color:#646363; } #scHub .st-more summary{ cursor:pointer; font-weight:700; }
  #scHub .st-more input{ margin-top:6px; }
  #scHub .st-foot{ display:flex; justify-content:space-between; align-items:center; gap:14px; margin-top:16px; font-size:11.5px; color:#8a8f96; }
  #scHub .st-sec{ font-size:10.5px; font-weight:800; text-transform:uppercase; letter-spacing:.05em; color:#8a8f96; margin:16px 2px 6px; }
  #scHub .st-id{ display:flex; gap:10px; align-items:baseline; width:100%; text-align:left; border:1px solid #eef0f4; background:#fff; border-radius:9px; padding:7px 10px; margin-bottom:5px; cursor:pointer; font:500 12px Lato,Arial; color:#646363; }
  #scHub .st-id:hover{ border-color:#284180; background:#f7f9fd; }
  #scHub .st-pr{ display:block; width:100%; text-align:left; margin-top:12px; border:1px dashed #E71C24; background:#fff8f7; border-radius:11px; padding:10px 13px; cursor:pointer; font:500 12px Lato,Arial; color:#646363; }
  #scHub .st-pr b{ display:block; font:900 13.5px Lato,Arial; color:#E71C24; margin-bottom:2px; } #scHub .st-pr:hover{ background:#fdeeed; }
  #scHub .st-id code{ font:800 12px ui-monospace,Menlo,monospace; color:#284180; min-width:150px; } #scHub .st-id b{ color:#1c1e24; }
  #scHub .st-sec.attn{ color:#E71C24; } #scHub .st-des{ font-size:11.5px; font-weight:800; color:#284180; margin:8px 2px 4px; }
  #scHub .st-attn{ display:flex; gap:10px; align-items:center; border:1px solid #f3c9c4; background:#fff8f7; border-radius:9px; padding:7px 10px; margin-bottom:5px; font:500 12px Lato,Arial; color:#646363; }
  #scHub .st-attn span{ flex:1; min-width:0; } #scHub .st-attn b{ color:#1c1e24; } #scHub .st-attn code{ font:800 11.5px ui-monospace,Menlo,monospace; color:#284180; margin-left:8px; }
  #scHub .st-attn small{ display:block; font-size:11px; color:#9a4a12; margin-top:2px; } #scHub .st-attn .st-go{ padding:6px 12px; }
  @media (max-width:760px){ #scHub .hb-grid, #scHub .an-cols{ grid-template-columns:1fr; } #scHub .an-kpis{ grid-template-columns:repeat(2,1fr); } }`;
  function closeHub(){ const m=document.getElementById('scHub'); if(m) m.remove(); document.removeEventListener('keydown', hubEsc); setTimeout(paintEmpty, 0); }   // closed with nothing open: the canvas says Start
  function hubEsc(e){ if(e.key!=='Escape') return; closeHub(); }
  async function openHub(mode){
    hubMode=mode||'search'; rosterRows=null;
    if(hubMode==='start' && document.getElementById('scTP')) return;                        // never over the test plans (js/test_plans.js)
    if(window.SC_PLANEDIT || window.SC_PLAYGROUND) return;                                   // nor in the module playground (js/playground.js), nor while a test plan's plan is edited (js/plan_edit.js)
    let m=document.getElementById('scHub'); if(!m){ m=document.createElement('div'); m.id='scHub'; document.body.appendChild(m); }
    m.classList.remove('fd-on');
    m.onclick=e=>{ if(e.target===m) closeHub(); };                                          // the start closes too (PD, 21 Oct 2026: "I can't even close it")
    const tab=(k,n)=>`<button class="hb-tab ${hubMode===k?'on':''}" data-tab="${k}">${n}</button>`;
    if(hubMode==='start'){ renderStart(m); return; }
    m.innerHTML=`<div class="hb"><style>${CSS}</style>
      <div class="hb-top"><div class="hb-title">Homes</div><button class="hb-x" data-a="practice" title="Your own home to learn on: a ready plan and brief, with a guided tour">Practice home</button>${window.SCTestPlans && SCTestPlans.admin() ? '<button class="hb-x" data-a="testplans" title="The plans everyone practises and tests on: check them, mark which are correct, add or update them">Test plans</button>' : ''}<button class="hb-x" data-a="new">Open by ID</button><button class="hb-x" data-a="close">Close</button></div>
      <div class="hb-tabs">${tab('search', HB_OFF ? 'Homes done' : 'Homes done and Homebook')}${tab('analytics','Analytics')}</div>
      <div class="hb-body" id="hbBody"></div></div>`;
    m.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>openHub(b.dataset.tab));
    m.querySelector('[data-a="close"]').onclick=closeHub;
    m.querySelector('[data-a="new"]').onclick=()=>openHub('start');
    m.querySelector('[data-a="practice"]').onclick=()=>openById('practice');
    const tpb=m.querySelector('[data-a="testplans"]'); if(tpb) tpb.onclick=()=>{ closeHub(); SCTestPlans.open(); };
    document.addEventListener('keydown', hubEsc);
    lastHomes=await listHomes();
    lastPlans=window.PlanLib ? await PlanLib.list() : [];
    const body=document.getElementById('hbBody'); if(!body) return;
    if(hubMode==='analytics'){ body.innerHTML=`<input class="hb-q" id="hbQ" placeholder="Narrow the analytics: city, society, BHK, kitchen shape, unit, customer…" value="${esc(window.__hbQ||'')}"><div class="hb-hint">Over the homes done that match, with Homebook's order book for the same search as a benchmark.</div><div id="hbAn"></div>`;
      const q=document.getElementById('hbQ'); q.oninput=()=>{ window.__hbQ=q.value; renderAnalytics(q.value); }; renderAnalytics(q.value); setTimeout(()=>q.focus(),20); return; }
    body.innerHTML=`<input class="hb-q" id="hbQ" placeholder="${HB_OFF ? 'Search everything: customer ID, society, city, BHK, kitchen shape, a unit…' : 'Search everything: customer, Homebook ID, society, city, BHK, kitchen shape, a unit…'}" value="${esc(window.__hbQ||'')}">
      <div class="hb-hint">${HB_OFF ? 'Confirmed plans, homes done in SpaceCraft by everyone, and the sample plans.' : 'Confirmed plans, homes done in SpaceCraft, the sample plans, and Homebook\'s projects.'} Several words narrow it: "pune 3 bhk", "type b3", "l-shaped walnut".${me() ? ` <label style="margin-left:8px;white-space:nowrap"><input type="checkbox" id="hbMine" ${window.__hbMine?'checked':''}> Only homes I saved</label>` : ''}</div><div class="hb-list" id="hbList"></div>`;
    const q=document.getElementById('hbQ'); q.oninput=()=>{ window.__hbQ=q.value; renderSearch(q.value); }; renderSearch(q.value);
    const mine=document.getElementById('hbMine'); if(mine) mine.onchange=()=>{ window.__hbMine=mine.checked; renderSearch(q.value); };
    setTimeout(()=>q.focus(),20);
  }
  /* the start screen: a SpaceCraft session opens a home by an ID, and nothing else: a Homebook customer's ID (from
     Homebook, or typed here), or a temporary home's (TMP-…, data/temp_homes.js: one for each plan). Homes has the
     search and the analytics. */
  const tempHomes=()=>window.TEMP_HOMES || [];
  const rosterTests=()=>Object.entries(window.ROSTER_IDS || {}).map(([key, id])=>({ id, key, c:(window.CUSTOMERS||{})[key], plan:(window.ROSTER_PLANS||{})[id] }));
  const tplName=id=>((typeof HOME_TEMPLATES!=='undefined' ? HOME_TEMPLATES : []).find(t=>t.id===id)||{}).name || (window.ROSTER_PLAN_NAMES||{})[id] || id;
  // homes that use an item the catalogue has discontinued (js/catalogue_sync.js reads SKU Creator's impact report,
  // data/catalogue_impact.json), by designer: each opens like any home, and the item is replaced there before the
  // quotation is locked. The report comes in after the screen is up: the section fills in when it does
  let attnLast=null;
  const attnGroups=a=>{ if(!a) return [];
    const by = a.byDesigner || (Array.isArray(a) ? Object.fromEntries(a.map(g=>[g.designer, g.homes])) : null)
      || (a.homes||[]).reduce((o,h)=>{ const k=h.designer || 'No designer named'; (o[k]=o[k]||[]).push(h); return o; }, {});
    return Object.entries(by||{}).map(([designer, homes])=>({ designer, homes:(homes||[]).filter(h=>h && h.id) })).filter(g=>g.homes.length); };
  function attnHtml(a){
    const groups=attnGroups(a); if(!groups.length) return '';
    const n=groups.reduce((t,g)=>t+g.homes.length, 0), items=h=>(h.items||[]).map(i=>`${i.count>1 ? i.count+' x ' : ''}${i.name || i.code}`).join(', ');
    return `<div class="st-sec attn">Needs attention · ${n} home${n>1?'s':''} with discontinued items</div>`
      + groups.map(g=>`<div class="st-des">${esc(g.designer)}</div>` + g.homes.map(h=>`<div class="st-attn"><span><b>${esc(h.name || h.customer || h.id)}</b><code>${esc(h.roster_id || h.rosterId || h.tempId || h.id)}</code>`
        + `<small>Discontinued: ${esc(items(h))}${h.locked ? ' · its quotation is locked: unlock it to replace them' : ''}</small></span><button class="st-go" data-attn="${esc(h.id)}">Open</button></div>`).join('')).join('');
  }
  async function refreshAttention(go){
    if(!(window.SCCatalogue && SCCatalogue.alerts)) return;
    try{ attnLast=await SCCatalogue.alerts(); }catch(e){ return; }
    const el=document.getElementById('stAttn'); if(!el) return;
    el.innerHTML=attnHtml(attnLast); el.querySelectorAll('[data-attn]').forEach(b=>b.onclick=()=>go(b.dataset.attn));
  }
  document.addEventListener('sc:catalogue', ()=>{ const m=document.getElementById('scHub'); if(m && hubMode==='start') renderStart(m); });   // a new release or report
  function renderStart(m){
    // the front door (js/front_door.js): a conversation that gets the designer started, the test plans beside it
    if(window.SCFront){ SCFront.render(m, { close:closeHub, open:openHub, hbOff:HB_OFF, rosterTests,
      attention:go=>{ const el=document.getElementById('stAttn'); if(el) el.innerHTML=attnHtml(attnLast); refreshAttention(go); } });   // homes a catalogue release needs looked at
      document.addEventListener('keydown', hubEsc); return; }
    const row=(id, title, sub)=>`<button class="st-id" data-id="${esc(id)}"><code>${esc(id)}</code><span><b>${esc(title)}</b>${sub?` · ${esc(sub)}`:''}</span></button>`;
    m.innerHTML=`<div class="hb hb-start"><style>${CSS}</style>
      <div class="st-body">
        <div class="hb-title" style="margin-bottom:4px">Open a home</div>
        <div class="st-sub">${HB_OFF ? 'Every session is a customer\'s home: type their customer ID to open it, or to start it if it is new.' : 'Every session is a customer\'s home: type its ID, or pick one below.'}</div>
        <div class="st-row"><input class="hb-q" id="stId" placeholder="${HB_OFF ? 'Customer ID, e.g. their Salesforce or lead ID' : 'Customer ID, e.g. Ben-T-3020000002 or TMP-OPEN-KITCHEN'}" autocomplete="off" spellcheck="false"><button class="st-go" id="stOpen">Open</button></div>
        <div class="st-msg" id="stMsg"></div>
        <button class="st-pr" data-a="practice"><b>Practice home, any time</b><span>A ready plan and brief, designed for you, with a guided tour of the canvas. Come back to it whenever you like (Practice, on the tool rail). Yours alone: never a customer, never sent.</span></button>
        <div id="stAttn">${attnHtml(attnLast)}</div>
        ${HB_OFF ? '' : `<div class="st-sec">Homebook test homes</div>
        ${rosterTests().map(t=>row(t.id, (t.c && t.c.name) || t.key, t.plan ? 'on '+tplName(t.plan) : '')).join('')}`}
        <div class="st-sec">${HB_OFF ? 'Temporary homes, one for each plan (everyone shares them)' : 'Temporary homes, one for each plan'}</div>
        ${tempHomes().map(t=>row(t.id, t.name, t.line)).join('')}
        <div class="st-foot"><span>${HB_OFF ? 'Homes done here are shared: anyone signed in can open one by its customer ID.' : 'A Homebook customer\'s ID opens their home (Homebook has to be running for one that isn\'t a test home).'}</span><button class="hb-link" data-a="homes">Browse homes done</button></div>
      </div></div>`;
    const idIn=document.getElementById('stId'), msg=document.getElementById('stMsg');
    const go=async raw=>{ const id=String(raw||idIn.value).trim(); if(!id){ idIn.focus(); return; } msg.className='st-msg'; msg.textContent='Opening '+id+'…';
      const r=await openById(id); if(!r.ok){ msg.className='st-msg bad'; msg.innerHTML=r.reason; } };
    document.getElementById('stOpen').onclick=()=>go();
    idIn.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter') go(); };
    m.querySelectorAll('.st-id, [data-attn]').forEach(b=>b.onclick=()=>go(b.dataset.id || b.dataset.attn));
    m.querySelector('[data-a="practice"]').onclick=()=>go('practice');
    refreshAttention(go);
    m.querySelector('[data-a="homes"]').onclick=()=>openHub('search');
    document.addEventListener('keydown', hubEsc);
    setTimeout(()=>idIn.focus(), 20);
  }
  // before another home is opened, what is pending on this one is saved
  async function leave(){
    clearTimeout(dirtyT); dirtyT=null;
    if(opening || !layer.find('.room').length || (window.SCLock && SCLock.locked())) return;
    if(SC_PROJECT.source==='sample' && !layer.find('.modular').length) return;
    if(SC_PROJECT.source==='none') return;
    const rec=snapshot(); if(sigOf(rec)!==savedSig) await saveCurrent({ quiet:true });
  }
  // an ID: a home done here (its own ID, a Homebook customer's ID, a TMP- ID), a temporary home seen for the first time,
  // a Homebook test home (its persona, on its own plan), else a project in Homebook
  async function openById(raw){ const r=await openByIdNow(raw); if(r && r.ok) keepOpen(String(raw||'').trim()); return r; }
  async function openByIdNow(raw){
    // a test home by its short number: 8, 08, Ben-T-08 or Ben-T-0000008 all mean Ben-T-3020000008
    const sh=String(raw).trim().match(/^(?:ben-?t-?)?0*(\d{1,2})$/i);
    const id=sh ? `Ben-T-30200000${sh[1].padStart(2,'0')}` : raw.trim(), low=id.toLowerCase();
    await leave();
    // practice starts from scratch each time (PD, 22 Oct 2026: "every cycle of Practise Home should open from scratch"):
    // the picker, with the practice homes saved by name to open again (js/practice.js)
    if(/^practice(-|$)/i.test(id)){ await meReady(); closeHub(); if(window.SCPractice) SCPractice.pick(); return { ok:true }; }
    lastHomes = await listHomes();
    const hasPlan=h=>h && (h.rooms||[]).length;                                       // a saved home with no rooms is a false start: begin again
    const pinned=pinnedHome(id) && lastHomes.find(h=>h.id===pinnedHome(id) && hasPlan(h));
    if(pinned){ await openHome(pinned.id); return { ok:true }; }
    const home=lastHomes.find(h=>String(h.id).toLowerCase()===low && hasPlan(h)) || lastHomes.find(h=>(String(h.rosterId||'').toLowerCase()===low || String(h.tempId||'').toLowerCase()===low || (HB_OFF && String(h.name||'').toLowerCase()===low)) && hasPlan(h));
    if(home){ await openHome(home.id); return { ok:true }; }
    const t=tempHomes().find(x=>x.id.toLowerCase()===low); if(t){ await openTemp(t); return { ok:true }; }
    const test=!HB_OFF && rosterTests().find(x=>x.id.toLowerCase()===low && x.c); if(test){ await openRosterTest(test); return { ok:true }; }
    if(/^new-/i.test(id)){ startForId(id); return { ok:true }; }
    if(/^test-/i.test(id)){ startForId(id); SC_PROJECT.tempId=id.toUpperCase(); return { ok:true }; }                 // a test project on a plan of its own (js/front_door.js)                               // a new customer's ID made here (js/front_door.js): a new home, Homebook or not
    if(HB_OFF){ startForId(id); return { ok:true }; }                                      // deployed: a new ID is a new home
    let rows=null;
    try{ rows=await rosterAll(); }catch(e){ return { ok:false, reason:`No home here has that ID, and Homebook isn't running to look it up (OMS Alterego, oms-console/server: <b>npm run sandbox</b>).` }; }
    const o=rows.find(r=>String(r.id).toLowerCase()===low) || rows.find(r=>String(r.orderId||'').toLowerCase()===low);
    if(o){ lastRoster=[o]; await startFromRoster(o.id); return { ok:true }; }
    return { ok:false, reason:`Nothing has the ID <b>${esc(id)}</b>: not a home here, a temporary home, or a customer or order in Homebook.` };
  }
  // a temporary home opened for the first time: its plan, a temporary customer with a starting budget
  // the temporary home for a plan: its own in data/temp_homes.js, else one made for it the same way (TMP- and the plan's
  // id, its starting budget the baseline's for its bedrooms), so every test plan opens as a home (js/front_door.js) and is
  // designed ahead as one (engine/ahead.mjs). p: { id, kind, name, bhk }
  function tempFor(p){
    const own=(window.TEMP_HOMES||[]).find(t=>t.plan && t.plan.id===p.id); if(own) return own;
    const tpl=(typeof HOME_TEMPLATES!=='undefined' ? HOME_TEMPLATES : []).find(x=>x.id===p.id), bhk=p.bhk || (tpl && tpl.bhk) || '';
    const beds=parseInt(String(bhk).match(/\d/)||[3], 10);
    return { id:'TMP-'+String(p.id).toUpperCase().replace(/[^A-Z0-9]+/g,'-').slice(0,40).replace(/-+$/,''), name:p.name || (tpl && tpl.name) || p.id, line:bhk, bhk,
      budget:((window.HL_BASELINE_BUDGET||{})[Math.max(1, Math.min(5, beds))] || 1200000)/1e5, plan:{ kind:p.kind==='template' ? 'template' : 'confirmed', id:p.id } };
  }
  // a temporary home's customer: its starting budget, no brief (engine/ahead.mjs designs it ahead the same way)
  function tempCustomer(t){
    const budget=Math.round((t.budget||10)*1e5);
    return { id:t.id, tempId:t.id, name:t.id, designer:'', rm:'', stage:'visit',
      salesforce:{ meeting:'', intent:`Temporary home on ${t.name}`, config:t.bhk||'', area:null, project:t.name, city:'' },
      salesCall:{ by:'', budget:lakh(budget), occupants:'', notes:'' },
      signals:{ budgetPeak:budget, wants:[], stylePrefs:[], mustHaves:[], derived:'temp' },
      persona: budget>=2500000 ? { visionary:0.5, analyst:0.3, sprinter:0.2 } : budget>=1500000 ? { analyst:0.45, visionary:0.25, sprinter:0.3 } : budget>=1000000 ? { analyst:0.4, saver:0.4, sprinter:0.2 } : { saver:0.6, analyst:0.3, sprinter:0.1 },
      transcript:{ by:'temporary home', text:`A temporary home (${t.id}) on ${t.name}: no customer yet. The starting budget is ${lakh(budget)}; change it in the panel.` },
      purpose:{ head:t.name, lead:`Temporary home ${t.id}, for designing on this plan.`, points:[] }, narrate:{},
      brief:{ Budget:[`${lakh(budget)} (a starting budget for a temporary home: change it in the panel)`], Style:['Not captured: a temporary home'] } };
  }
  async function openTemp(t){
    await ready();
    const budget=Math.round((t.budget||10)*1e5), c=tempCustomer(t);
    opening=true;
    try{
      clearCanvas();
      if(t.plan.kind==='confirmed' && window.PlanLib){ await PlanLib.use(t.plan.id); }
      else if(window.SCTemplates){ await SCTemplates.loadPlan(t.plan.id, { design:false }); }
      const key=registerCustomer(c);
      window.SC_PLAN_ID = window.SC_PLAN_ID || null;
      window.SC_HOME=Object.assign({}, window.SC_HOME||{}, { id:slug(t.id), name:t.name, line:t.line||'' });
      Object.assign(SC_PROJECT, { key:slug(t.id), source:'temp', tempId:t.id, rosterId:null, libraryId:null });
      selectCustomer(key);
      document.dispatchEvent(new CustomEvent('sc:home', { detail:window.SC_HOME }));
    } finally { opening=false; }
    savedSig=null; closeHub(); changed();
    if(t.blank){ toast(`<b>${esc(t.id)}</b>: a test project on ${esc(t.plan && t.plan.name || t.name)}, no customer. Press Design reveal to design it on the catalogue picked; it saves as you work (Homes, or type its ID).`, 9000); return; }
    await firstDesign(`${esc(t.id)}: ${esc(t.name)}, a temporary home with a starting budget of ${lakh(budget)}; it opens as you leave it.`, `${esc(t.id)}: ${esc(t.name)}, a temporary home with a starting budget of ${lakh(budget)}. Design reveal designs it; it opens as you leave it.`);
  }
  // a fresh home on a final plan is never left blank (js/ahead.js; PD, 21 Oct 2026): its first design is laid at once,
  // made ahead where it can be, said with what opened; where nothing could be laid, what it said before
  async function firstDesign(say, otherwise){
    const r=window.SCAhead ? await SCAhead.lay({ say }) : null;
    if(!r && otherwise) toast(otherwise, 8000);
    return r;
  }
  // a practice home (js/practice.js): a template plan as drawn, a copy of a sample brief (data/personas.js, each its own
  // colours) as its own customer, and the first design from it by Design reveal. Not linked to the confirmed plan, so what
  // that plan learned is not laid on it and nothing is taught back. o: { plan: a template id, brief: a CUSTOMERS key }
  async function openPractice(o){
    await meReady(); await leave(); await ready();
    const src=(window.CUSTOMERS||{})[o.brief], tpl=(typeof HOME_TEMPLATES!=='undefined' ? HOME_TEMPLATES : []).find(t=>t.id===o.plan);
    if(!src || !src.signals || !src.persona || !tpl || !window.SCTemplates) return { ok:false, reason:'That plan or brief is not in this SpaceCraft.' };
    const id=practiceId(), c=JSON.parse(JSON.stringify(src));
    ['__made','__base','__key','rosterId','roster','fromRoster'].forEach(k=>delete c[k]);
    c.salesforce=Object.assign({}, c.salesforce||{}, { project:`Practice home, ${tpl.name}`, city:'' });           // not the sample's society
    Object.assign(c, { id:'PRACTICE', __key:id, name:`${src.name} (practice)`, stage:'visit', practice:{ plan:tpl.id, planName:tpl.name, brief:o.brief, at:new Date().toISOString().slice(0,19) } });
    try{ localStorage.removeItem(PRACTICE+id); }catch(e){}                                 // starting again: the last one goes
    let key=null;
    opening=true;
    try{
      clearCanvas();
      if(window.SCOptions) SCOptions.reset();
      await SCTemplates.loadPlan(tpl.id, { design:false, confirm:false });
      if(window.PlanLib) await PlanLib.setCurrent(null);
      key=registerCustomer(c); const op=[...(document.getElementById('custSelect')||{ options:[] }).options].find(x=>x.value===key); if(op) op.textContent=c.name;
      window.SC_PLAN_ID=tpl.id;
      window.SC_HOME={ id, name:`Practice: ${tpl.name}`, line:'A practice home, not a customer\'s' };
      Object.assign(SC_PROJECT, { key:id, source:'practice', tempId:null, rosterId:null, libraryId:null });
      selectCustomer(key);
      document.dispatchEvent(new CustomEvent('sc:home', { detail:window.SC_HOME }));
    } finally { opening=false; }
    savedSig=null; baseAt[id]=null; conflictSaid=false; closeHub();                   // not kept in the address: a reload starts again
    // the first design: the reveal plays, or is skipped or closed (a reveal stopped part way never settles), so it is done
    // once it is no longer busy
    if(typeof designReveal==='function'){ const p=designReveal(key);
      await new Promise(res=>{ const t=setInterval(()=>{ if(!(typeof _rvBusy!=='undefined' && _rvBusy)) done(); }, 250), done=()=>{ clearInterval(t); res(); }; Promise.resolve(p).then(done, done); }); }
    changed();
    return { ok:true, id };
  }
  // a test plan opened to check it (js/test_plans.js; PD, 21 Oct 2026: the admins keep the test plans and mark which
  // are correct): its plan as the template or the plans library has it, a copy of a sample brief as its customer, and
  // the first design from them. Never saved, learned from or sent (SC_PROJECT.source 'check': js/planlib.js,
  // js/lock.js). o: { tp, name, plan:{ kind:'template'|'library', id }, brief, reveal }
  async function openCheck(o){
    await leave(); await ready();
    const kind=(o.plan||{}).kind, pid=(o.plan||{}).id, src=(window.CUSTOMERS||{})[o.brief];
    if(!pid || (kind==='template' && !window.SCTemplates) || (kind!=='template' && !window.PlanLib)) return { ok:false, reason:'That test plan has no plan in this SpaceCraft.' };
    const id='check-'+slug(o.tp||pid).slice(0,60);
    let key=null;
    opening=true;
    try{
      clearCanvas();
      if(window.SCOptions) SCOptions.reset();
      if(kind==='template'){ await SCTemplates.loadPlan(pid, { design:false, confirm:false }); if(window.PlanLib) await PlanLib.setCurrent(null); window.SC_PLAN_ID=pid; }
      else await PlanLib.use(pid);
      if(src){ const c=JSON.parse(JSON.stringify(src));                               // a sample brief whose signals are derived when picked (sheikh, deepa) too
        ['__made','__base','__key','rosterId','roster','fromRoster'].forEach(k=>delete c[k]);
        Object.assign(c, { id:'CHECK', __key:id, name:`${src.name} (test plan check)`, stage:'visit' });
        key=registerCustomer(c); const op=[...(document.getElementById('custSelect')||{ options:[] }).options].find(x=>x.value===key); if(op) op.textContent=c.name; }
      window.SC_HOME={ id, name:`Test plan: ${o.name||pid}`, line:'Checking a test plan: nothing here is saved' };
      Object.assign(SC_PROJECT, { key:id, source:'check', tempId:null, rosterId:null, libraryId:null });
      if(key) selectCustomer(key);
      document.dispatchEvent(new CustomEvent('sc:home', { detail:window.SC_HOME }));
    } finally { opening=false; }
    savedSig=null; baseAt[id]=null; conflictSaid=false; closeHub();
    if(key){
      if(o.reveal && typeof designReveal==='function'){ const p=designReveal(key);
        await new Promise(res=>{ const t=setInterval(()=>{ if(!(typeof _rvBusy!=='undefined' && _rvBusy)) done(); }, 250), done=()=>{ clearInterval(t); res(); }; Promise.resolve(p).then(done, done); }); }
      else if(typeof buildDesign==='function'){ if(typeof clearDesign==='function') clearDesign(); buildDesign(); }
    }
    return { ok:true, id, key };
  }
  // a Homebook test home (data/roster_ids.js): its persona's brief, on its own plan, saved as the Homebook customer's home
  async function openRosterTest(t){
    await ready();
    const full=await rosterFull(t.id), p=full && full.persona; if(p && t.c) foldPersona(t.c, p);   // the brief Homebook has from the meetings: its styles are followed
    const shared=sharedPlanOf(full);                                                        // the plan the customer shared: traced, not the test plan
    sharedFor=shared ? t.id : null;
    opening=true;
    try{
      clearCanvas();
      if(!shared && t.plan && window.SCTemplates) await SCTemplates.loadPlan(t.plan, { design:false });
      window.SC_HOME=Object.assign({}, window.SC_HOME||{}, { id:slug('roster-'+t.id), line:t.id });
      Object.assign(SC_PROJECT, { key:slug('roster-'+t.id), source:'roster', rosterId:t.id, tempId:null, libraryId:null });
      if(shared) window.SC_PLAN_ID=t.plan || null;                                           // picking the customer doesn't lay the test plan
      selectCustomer(t.key);
      document.dispatchEvent(new CustomEvent('sc:home', { detail:window.SC_HOME }));
    } finally { opening=false; }
    savedSig=null; closeHub(); changed();
    if(shared){ toast(`${esc(t.id)} (${esc(t.c.name)}): tracing the floor plan they shared, ${esc(String(shared.name||'').replace(/^.*·\s*/, ''))}.`, 6000); await traceShared(shared); return; }
    await firstDesign(`${esc(t.id)} (${esc(t.c.name)}) on ${esc(tplName(t.plan))}; it opens as you leave it.`, `${esc(t.id)} (${esc(t.c.name)}) on ${esc(tplName(t.plan))}. Design reveal designs it; it opens as you leave it.`);
  }
  const val=id=>((document.getElementById(id)||{}).value||'').trim();
  async function renderSearch(qs){
    const my=++searchSeq, Q=parseQuery(qs), el=()=>document.getElementById('hbList');
    const who=me(), homes=(lastHomes||[]).filter(h=>matchesQ(h.hay||'', h.bhk, Q) && !(window.__hbMine && who && h.savedBy!==who.email && h.createdBy!==who.email)).slice(0,40);
    const plans=(lastPlans||[]).filter(p=>matchesQ(p.hay||'', p.bhk, Q));
    const samples=sampleRows().filter(s=>matchesQ(s.hay, s.bhk, Q) && !(lastPlans||[]).some(p=>p.id==='template-'+s.id && p.version>1));
    const draw=()=>{ const L=el(); if(!L) return;
      const homeRow=h=>`<div class="hb-row"><div class="hb-main"><div class="hb-nm">${esc(h.name)}${h.rosterId?` <span style="color:#8a8f96;font-weight:600">· ${esc(h.rosterId)}</span>`:''}</div>
          <div class="hb-sub">${esc([h.bhk, h.society, h.city].filter(Boolean).join(' · '))}${h.sqft?` · ${esc(String(h.sqft))} sq ft`:''}${h.payable?` · pays ${lakh(h.payable)}`:''}${h.payable && h.release!=null?` on release ${esc(String(h.release))}`:''}${h.budget?` (budget ${lakh(h.budget)})`:''} · saved ${esc(String(h.savedAt||'').slice(0,10))}${h.savedByName||h.savedBy?` by ${esc(h.savedByName||h.savedBy)}`:''}${h.saves>1?`, ${h.saves} saves`:''}</div>
          <div class="hb-tags">${[h.kitchen&&h.kitchen.shape&&`${h.kitchen.shape} kitchen${h.kitchen.baseM?`, ${h.kitchen.baseM} m`:''}`, h.units&&`${h.units} units`, h.finish, h.grade, h.planStatus==='draft'&&'plan in draft'].filter(Boolean).map(t=>`<span class="hb-tag">${esc(t)}</span>`).join('')}</div></div>
          <div class="hb-act"><button class="hb-b pri" data-open="${esc(h.id)}">Open</button><button class="hb-b" data-plan="${esc(h.id)}">Use its plan</button><button class="hb-b" data-design="${esc(h.id)}">Use its design</button></div></div>`;
      const sampleRow=s=>`<div class="hb-row"><div class="hb-main"><div class="hb-nm">${esc(s.name)}</div><div class="hb-sub">${esc(s.line && s.bhk && String(s.line).startsWith(s.bhk) ? s.line : [s.bhk, s.line].filter(Boolean).join(' · '))}</div></div>
          <div class="hb-act"><button class="hb-b" data-sample="${esc(s.id)}">Use this plan</button></div></div>`;
      const rosterRow=o=>`<div class="hb-row"><div class="hb-main"><div class="hb-nm">${esc(o.customer)} <span style="color:#8a8f96;font-weight:600">· ${esc(o.id)}</span></div>
          <div class="hb-sub">${esc([o.config, o.city, o.showroom].filter(Boolean).join(' · '))} · ${esc(o.statusLabel||o.stage)} · order ${lakh(o.value)}${o.designer?` · designer ${esc(o.designer)}`:''}</div></div>
          <div class="hb-act"><button class="hb-b pri" data-roster="${esc(o.id)}">${(lastHomes||[]).some(h=>h.rosterId===o.id)?'Open its home':'Start this project'}</button></div></div>`;
      const planRow=p=>`<div class="hb-row"><div class="hb-main"><div class="hb-nm">${esc(p.name)} <span style="color:#8a8f96;font-weight:600">· confirmed v${esc(String(p.version))}</span></div>
          <div class="hb-sub">${esc([p.bhk, p.society, p.city].filter(Boolean).join(' · '))}${p.sqft?` · ${esc(String(p.sqft))} sq ft inside`:''} · ${esc(String(p.rooms))} rooms${p.homes?` · used in ${esc(String(p.homes))} home${p.homes>1?'s':''}`:''}</div>
          ${p.learned&&p.learned.length?`<div class="hb-tags">${p.learned.map(l=>`<span class="hb-tag">learned: ${esc(l)}</span>`).join('')}</div>`:''}</div>
          <div class="hb-act"><button class="hb-b pri" data-useplan="${esc(p.id)}">Use this plan</button></div></div>`;
      L.innerHTML=`<div class="hb-sec">Confirmed plans (${plans.length})</div>${plans.length ? plans.map(planRow).join('') : `<div class="hb-empty">${(lastPlans||[]).length?'None match.':'None yet: a plan becomes confirmed when it is finalized.'}</div>`}
        <div class="hb-sec">Homes done in SpaceCraft (${homes.length})</div>${homes.length ? homes.map(homeRow).join('') : `<div class="hb-empty">${(lastHomes||[]).length?'None match.':'None yet: designs saved here (Save, or a Homebook or new project after its design reveal) appear here.'}</div>`}
        <div class="hb-sec">Sample plans (${samples.length})</div>${samples.map(sampleRow).join('') || '<div class="hb-empty">None match.</div>'}
        ${HB_OFF ? '' : `<div class="hb-sec">Homebook projects${lastRoster?` (${lastRoster.length>40?'40 of '+lastRoster.length:lastRoster.length})`:''}</div>${rosterErr ? `<div class="hb-empty">${esc(rosterErr)}</div>` : !lastRoster ? '<div class="hb-empty">Searching Homebook…</div>' : lastRoster.length ? lastRoster.slice(0,40).map(rosterRow).join('') : '<div class="hb-empty">No Homebook project matches.</div>'}`}`;
      // using another plan or design replaces what is on the canvas, for this home's customer: it asks first
      const sure=()=>{ if(!currentCustomer){ toast('No home open: open a home by its ID first, then use a plan for it.'); return false; }
        return !layer.find('.room').length || confirm(`Replace the plan${layer.find('.modular').length?' and the design':''} of ${(currentCustomer||{}).name||'this home'} on the canvas? (It is saved as it stands first.)`); };
      L.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openHome(b.dataset.open));
      L.querySelectorAll('[data-useplan]').forEach(b=>b.onclick=async()=>{ if(!sure()) return; await leave(); closeHub(); PlanLib.use(b.dataset.useplan); });
      L.querySelectorAll('[data-plan]').forEach(b=>b.onclick=async()=>{ if(!sure()) return; await leave(); usePlan(b.dataset.plan, false); });
      L.querySelectorAll('[data-design]').forEach(b=>b.onclick=async()=>{ if(!sure()) return; await leave(); usePlan(b.dataset.design, true); });
      L.querySelectorAll('[data-sample]').forEach(b=>b.onclick=async()=>{ if(!sure()) return; await leave(); closeHub(); if(window.SCTemplates) await SCTemplates.load(b.dataset.sample); if(SC_PROJECT.source==='sample'){ SC_PROJECT.key=null; } });
      L.querySelectorAll('[data-roster]').forEach(b=>b.onclick=()=>startFromRoster(b.dataset.roster)); };
    lastRoster=null; rosterErr=null; draw();
    if(HB_OFF) return;                                                                      // no Homebook to search
    await new Promise(r=>setTimeout(r, 220)); if(my!==searchSeq) return;
    try{ const rows=await rosterSearch(qs); if(my!==searchSeq) return;
      lastRoster=rows.sort((a,b)=>(STAGE_RANK[a.stage]??9)-(STAGE_RANK[b.stage]??9) || String(a.customer).localeCompare(String(b.customer))); }
    catch(e){ if(my!==searchSeq) return; rosterErr=`Homebook isn't answering at ${ROSTER}. Start it (OMS Alterego, oms-console/server: npm run sandbox) to search its projects.`; }
    draw();
  }
  async function renderAnalytics(qs){
    const el=document.getElementById('hbAn'); if(!el) return;
    const Q=parseQuery(qs), H=(lastHomes||[]).filter(h=>matchesQ(h.hay||'', h.bhk, Q));
    const designed=H.filter(h=>h.payable);
    const short=n=>{ n=String(n).replace(/,? \d+ wide$/,''); return n.length>34 ? n.slice(0,32).replace(/\s+\S*$/,'')+'…' : n; };
    const bars=(rows, fmt)=>{ const max=Math.max(1, ...rows.map(r=>r[1])); return rows.map(([n,v])=>`<div class="an-bar"><span title="${esc(n)}">${esc(short(n))}</span><i style="width:${Math.max(3, v/max*100)}%"></i><b>${fmt?fmt(v):v}</b></div>`).join('') || '<div class="hb-empty">Nothing yet.</div>'; };
    const count=(rows, f)=>{ const o={}; rows.forEach(r=>{ const k=f(r); if(k) o[k]=(o[k]||0)+1; }); return Object.entries(o).sort((a,b)=>b[1]-a[1]); };
    const units={}; designed.forEach(h=>(h.top||[]).forEach(([n,v])=>{ units[n]=(units[n]||0)+v; }));
    const grades={}; designed.forEach(h=>Object.entries(h.grades||{}).forEach(([g,v])=>{ grades[(GRADES[g]||{}).n||g]=(grades[(GRADES[g]||{}).n||g]||0)+v; }));
    const within=designed.filter(h=>h.budget).map(h=>h.payable<=h.budget);
    el.innerHTML=`<div class="an-kpis">
        <div class="an-k"><span>Homes done</span><b>${H.length}</b></div>
        <div class="an-k"><span>Median payable</span><b>${lakh(median(designed.map(h=>h.payable)))||'-'}</b></div>
        <div class="an-k"><span>Median per sq ft</span><b>${median(designed.map(h=>h.perSqft)) ? inr(median(designed.map(h=>h.perSqft))) : '-'}</b></div>
        <div class="an-k"><span>Median kitchen run</span><b>${median(designed.map(h=>h.kitchen&&h.kitchen.baseM)) ? median(designed.map(h=>h.kitchen&&h.kitchen.baseM)).toFixed(1)+' m' : '-'}</b></div>
        <div class="an-k"><span>Within budget</span><b>${within.length ? Math.round(within.filter(Boolean).length/within.length*100)+'%' : '-'}</b></div></div>
      <div class="an-cols">
        <div class="an-box"><h4>Kitchens</h4>${bars(count(designed, h=>h.kitchen&&h.kitchen.shape))}</div>
        <div class="an-box"><h4>Units used most</h4>${bars(Object.entries(units).sort((a,b)=>b[1]-a[1]).slice(0,8))}</div>
        <div class="an-box"><h4>Material grades (units)</h4>${bars(Object.entries(grades).sort((a,b)=>b[1]-a[1]))}</div>
        <div class="an-box"><h4>By city and BHK</h4>${bars(count(H, h=>[h.city, h.bhk].filter(Boolean).join(', ')).slice(0,8))}</div>
        <div class="an-box" style="grid-column:1/-1"><h4>Homebook's order book for this search</h4><div id="anRoster" class="hb-empty">Reading Homebook…</div></div>
      </div>
      <div class="an-note">Homes done are the designs saved in SpaceCraft (each save keeps its history, for how a home moved). Payable is what the customer pays, incl. GST, after the quote's discount; per sq ft is over the inside floor without balconies.</div>`;
    try{
      const all=await rosterAll(); const R=all.filter(o=>matchesQ(rosterHay(o), o.config, Q));
      const box=document.getElementById('anRoster'); if(!box) return;
      const byCfg={}; R.forEach(o=>{ (byCfg[o.config||'?']=byCfg[o.config||'?']||[]).push(o.value); });
      box.className=''; box.innerHTML=`<div style="font-size:12px;color:#646363;margin-bottom:6px">${R.length} Homebook home${R.length===1?'':'s'}, median order value ${lakh(median(R.map(o=>o.value)))||'-'}.</div>`
        + bars(Object.entries(byCfg).map(([k,v])=>[k+` (${v.length})`, median(v)]).sort((a,b)=>b[1]-a[1]).slice(0,8), lakh)
        + `<div style="font-size:12px;color:#646363;margin:10px 0 6px">By stage</div>` + bars(count(R, o=>o.statusLabel||o.stage).slice(0,8));
    }catch(e){ const box=document.getElementById('anRoster'); if(box) box.textContent=`Homebook isn't answering at ${ROSTER}.`; }
  }

  /* ---------------- toolbar, keys, autosave ---------------- */
  function toast(html, ms){
    let t=document.getElementById('scToast'); if(!t){ t=document.createElement('div'); t.id='scToast'; document.body.appendChild(t);
      t.style.cssText='position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:100005;background:#1b2230;color:#fff;border-radius:11px;padding:10px 16px;font:600 12.5px Lato,Inter,Arial,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.3);max-width:80vw;text-align:center'; }
    t.innerHTML=html; t.style.display='block'; clearTimeout(t._h); t._h=setTimeout(()=>{ t.style.display='none'; }, ms||4200);
  }
  (function bar(){
    const ctl=document.querySelector('.cust-ctl'); if(!ctl) return;
    const mk=(txt, title, fn)=>{ const b=document.createElement('button'); b.className='brief-btn'; b.textContent=txt; b.title=title; b.onclick=fn; return b; };
    const brief=[...ctl.querySelectorAll('button')].find(b=>/Brief/.test(b.textContent));
    const save=mk('Save', 'Save this home to Homes done (Cmd/Ctrl+S). Every change also saves itself.', ()=>saveCurrent()), homes=mk('Homes', 'Start a project, search homes done and Homebook, analytics', ()=>openHub('search'));
    saveBtn=save; save.id='scSaveBtn';   // hidden by js/ui_trim.js: every change saves itself (PD, 14 Dec 2026)
    if(brief) brief.after(save, homes); else ctl.append(save, homes);
  })();
  // the template gallery is not on the tool rail: a home is opened by its ID (each plan has a TMP- one)
  const ht=document.getElementById('homesTool'); if(ht) ht.remove();
  // the customer in the top bar: click it to open another home by its ID
  window.openCustomerPicker=()=>openHub('start');
  // a sample customer whose Homebook ID is pinned to a saved home (ROSTER_HOMES) opens that home, as its ID would, never a fresh design
  // on its test plan; only the designer's own picks go this way (opening a home selects its customer too)
  const pinnedFor=key=>{ const rid=(window.ROSTER_IDS||{})[key]; return rid && pinnedHome(rid) ? rid : null; };
  const _pick=window.pickCustomer;
  if(typeof _pick==='function') window.pickCustomer=function(key){ const rid=pinnedFor(key);
    if(rid){ if(window.closeCustPicker) closeCustPicker(); openById(rid).catch(e=>console.warn('[homes] pinned', e)); return; } return _pick.apply(this, arguments); };
  const csel=document.getElementById('custSelect');
  if(csel) csel.onchange=function(){ const rid=pinnedFor(this.value); if(rid) openById(rid).catch(e=>console.warn('[homes] pinned', e)); else selectCustomer(this.value); };
  window.addEventListener('keydown', e=>{ if((e.metaKey||e.ctrlKey) && (e.key==='s'||e.key==='S')){ e.preventDefault(); saveCurrent(); } });
  // every change keeps itself: a few seconds after the last change to the plan or the design (a unit moved,
  // added, swapped or deleted, a finish, grade or brand, a room or door edited, a design revealed), the home is
  // saved, whatever the project. A sample home is kept once it has a design. Nothing is saved while a reveal
  // runs, while a home is being opened, or when nothing has changed since it was saved or opened.
  let dirtyT=null;
  const busy=()=>opening || quietStop || (typeof _rvBusy!=='undefined' && _rvBusy) || !!document.getElementById('scHub') || !!window.SC_COMPARING;   // comparing lays each option in turn: never saved
  function changed(){ if(!layer.find('.room').length) return; clearTimeout(dirtyT); dirtyT=setTimeout(()=>flushSave(), 3000); }
  async function flushSave(keepalive){
    clearTimeout(dirtyT); dirtyT=null;
    if(busy()){ if(!opening) changed(); return; }                                       // try again once it has settled
    if(window.SCLock && SCLock.locked()) return;                                     // a locked version stays as it was locked
    if(!layer.find('.room').length || (SC_PROJECT.source==='sample' && !layer.find('.modular').length)) return;
    const rec=snapshot(); if(sigOf(rec)===savedSig) return;
    await saveCurrent({ quiet:true, keepalive });
  }
  const _sum=window.updateSummary; window.updateSummary=function(){ const r=_sum.apply(this, arguments); changed(); return r; };
  const _clr=window.clearDesign; window.clearDesign=function(){ SC_UNDRAWN.modules=[]; SC_UNDRAWN.skus=[]; return _clr.apply(this, arguments); };   // a new design: what the old one kept goes with it
  layer.on('dragend.homes transformend.homes', changed);
  ['setModuleFinish','setModuleGrade','setModuleBrand','applyModuleLen','deleteSelected','setAllGrade','setAllFinish'].forEach(fn=>{ const f=window[fn]; if(typeof f!=='function') return;
    window[fn]=function(){ const r=f.apply(this, arguments); changed(); return r; }; });
  if(typeof window._rvDone==='function'){ const _done=window._rvDone; window._rvDone=function(){ const r=_done.apply(this, arguments); changed(); return r; }; }
  if(typeof window.stopReveal==='function'){ const _stop=window.stopReveal;
    window.stopReveal=function(){ const b=(typeof _rvBusy!=='undefined') && _rvBusy; const r=_stop.apply(this, arguments); if(b && !quietStop) changed(); return r; }; }
  const flushNow=()=>{ if(dirtyT) flushSave(true); };
  document.addEventListener('visibilitychange', ()=>{ if(document.hidden) flushNow(); });
  window.addEventListener('pagehide', flushNow);
  // the sample customers and the sample plans are keyed as before
  // a sample home switched to another customer: that customer's saved design of it, if there is one
  const _sel=window.selectCustomer;
  window.selectCustomer=function(id){ const c=CUSTOMERS[id]; if(c && !c.__key) c.__key=id; const r=_sel.apply(this, arguments);
    if(!opening && SC_PROJECT.source==='sample' && layer.find('.room').length) setTimeout(()=>{ if(!opening) resumeSample(); }, 0);
    return r; };
  if(currentCustomer && !currentCustomer.__key) currentCustomer.__key=CUSTOMER_ORDER.find(k=>CUSTOMERS[k]===currentCustomer) || null;
  let opening=false;                                    // opening a saved home is not a new design to save
  document.addEventListener('sc:home', ()=>{ if(opening) return; if(SC_PROJECT.source==='sample') SC_PROJECT.key=null; if(window.SCOptions) SCOptions.reset();
    savedSig=null; changed(); });                                                     // a new home on the canvas: kept once it settles

  // the Brief of a project from Homebook or started clean: its area is the plan's, once there is one
  const _brief=window.openBrief;
  window.openBrief=function(){ const c=currentCustomer;
    if(c && c.__made && c.salesforce){ const rooms=layer.find('.room').filter(r=>r.getAttr('rtype')!=='balcony'); c.salesforce.area = rooms.length ? Math.round(rooms.reduce((t,r)=>t+insideSqft(r),0)) : null; }
    const r=_brief.apply(this, arguments); const m=document.getElementById('briefModal'); if(m) m.innerHTML=m.innerHTML.replace(/ · null sq\.ft/g, '');
    return r; };

  window.SCHomes={ open:openHub, close:closeHub, save:saveCurrent, openHome, usePlan, startFromRoster, startClean, snapshot, list:listHomes, get:getHome, customerFromRoster,
    rebuildPlan, rebuildDesign, toast, openById, resumeSample, resumeTemplate, changed, flush:flushSave, projectKey, setBudget, budgetOf,
    openPractice, practice:{ id:practiceId, get:()=>practiceGet(practiceId()), ready:meReady, is:()=>SC_PROJECT.source==='practice',
      // a practice home saved by name, put back as the practice home and opened (js/practice.js)
      put:rec=>practicePut(Object.assign(JSON.parse(JSON.stringify(rec)), { id:practiceId() })),
      open:async()=>{ await meReady(); const own=practiceGet(practiceId()); if(!own || !((own.plan||{}).rooms||[]).length) return { ok:false, reason:'No practice home to open.' }; await openHome(own.id); return { ok:true }; } },
    openCheck, checking, tempCustomer, tempFor, openTemp, rosterTests, isTest };

  /* ---------------- no home open ---------------- */
  // a session starts with no plan on the canvas and no customer: it opens a home by its ID. ?start=sample keeps the
  // old sample start (the Lakeside plan and its customers), for checking and links; ?home=<id> opens a home
  function noHome(){
    if(window.SCLock) SCLock.clear();
    if(window.PlanTrace && PlanTrace.clearPlan) PlanTrace.clearPlan();
    if(window.SpaceRules && SpaceRules.setNotes) SpaceRules.setNotes([]);
    if(window.PlanStage) PlanStage.setDraft('none');                                       // nothing on the canvas: rooms can be drawn at once
    window.SC_HOME=null; window.SC_PLAN_ID=null; if(window.PlanLib) PlanLib.setCurrent(null);
    Object.assign(SC_PROJECT, { key:null, source:'none', rosterId:null, tempId:null, libraryId:null });
    currentCustomer=null; currentParams=null;
    const b=document.getElementById('custBtn'); if(b) b.innerHTML='<span class="cust-nm">Open a home</span>';
    const tag=document.querySelector('.ed-top .tag'); if(tag){ tag.style.display='none'; const c=tag.nextElementSibling; if(c && c.classList.contains('ps-chk')) c.style.display='none'; }   // no home: no plan to finalize (it read No home inside the Finalize plan button)
    const bi=document.getElementById('budgetInput'); if(bi) bi.value='';
    const fr=document.getElementById('fitResult'); if(fr) fr.innerHTML='';
    updateSummary(); layer.batchDraw(); paintEmpty();
  }
  // the canvas with nothing on it says how to start: no home open, or a home open with no plan yet (21 Oct 2026: a new
  // home was a blank grid and a toast; now the three ways to its plan, and what comes after)
  let planPending=false;                                                                     // a plan being uploaded or drawn with nothing open: no card over it
  let startingId=null;                                                                       // a saved home the link opens (?home=): the canvas says so while it opens
  function paintEmpty(){
    const wrap=document.getElementById('stageWrap'); if(!wrap) return; let e=document.getElementById('scEmpty');
    if(startingId){ if(e && e.dataset.kind!=='opening'){ e.remove(); e=null; } if(e) return;   // a clean canvas, never the sample plan and customer the page starts with (PD, 13 Dec 2026)
      e=document.createElement('div'); e.id='scEmpty'; e.dataset.kind='opening'; wrap.appendChild(e);
      e.style.cssText='position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:4';
      e.innerHTML=`<div style="font:700 14px Lato,Inter,Arial;color:#284180;background:#FAF9F5;border:1px solid #e3e6ec;border-radius:12px;padding:14px 18px">Opening the saved home ${esc(startingId)}…</div>`;
      return; }
    const none=!layer.find('.room').length, empty=none && SC_PROJECT.source==='none' && !planPending, noPlan=none && !empty && !!currentCustomer && SC_PROJECT.key!==looseKey;
    if(e && e.dataset.kind!==(empty ? 'home' : noPlan ? 'plan' : '')){ e.remove(); e=null; }
    if(!empty && !noPlan) return;
    if(noPlan){ if(e) return; e=document.createElement('div'); e.id='scEmpty'; e.dataset.kind='plan'; wrap.appendChild(e);
      e.style.cssText='position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:4';
      const card=(a, t, d)=>`<button data-go="${a}" style="text-align:left;border:1px solid #e3e6ec;background:#fff;border-radius:12px;padding:12px 14px;cursor:pointer;font:600 12.5px Lato,Inter,Arial;color:#646363;line-height:1.45"><b style="display:block;font:900 14px Lato,Arial;color:#284180;margin-bottom:2px">${t}</b>${d}</button>`;
      e.innerHTML=`<div style="pointer-events:auto;width:min(520px,calc(100% - 32px));font:600 13px Lato,Inter,Arial;color:#646363;background:#FAF9F5;border:1px solid #e3e6ec;border-radius:16px;padding:20px;box-shadow:0 14px 40px -22px rgba(20,30,60,.55)">
        <div style="font:900 17px Lato,Arial;color:#284180">${esc(currentCustomer.name||'This home')}: first, its plan</div>
        <div style="margin:4px 0 14px">Then tell SpaceCraft about the family (<b>Brief</b>), and it designs the home for them.</div>
        <div style="display:grid;gap:8px">${card('trace', 'Upload the floor plan', 'A builder\'s brochure page, a PDF or a photo of the drawing. Claude reads the rooms and their sizes.')}
          ${card('library', 'Use a plan done before', 'A plan another designer traced and confirmed, or one of the sample homes.')}
          ${card('draw', 'Draw the rooms', 'Drag out each room with the Room tool, then add doors and windows.')}</div>
        <div style="margin-top:12px;font-size:12px">Want to practise first? <button data-go="practice" style="border:none;background:none;padding:0;font:800 12px Lato,Arial;color:#E71C24;cursor:pointer;text-decoration:underline">Practice home</button>: a ready plan and brief with a guided tour, any time.</div></div>`;
      e.addEventListener('click', ev=>{ const b=ev.target.closest('[data-go]'); if(!b) return; const g=b.dataset.go;
        if(g==='practice') openById('practice');
        else if(g==='trace'){ const t=document.getElementById('planTool'); if(t) t.click(); }
        else if(g==='library') openHub('search');
        else if(g==='draw'){ if(typeof setTool==='function') setTool('room'); e.remove(); toast('Drag on the canvas to draw a room; name and type it in the panel on the right. Then add doors and windows.', 7000); } });
      return; }
    // nothing open: two ways to start (PD, 11 Dec 2026: "Either you start with a plan ... or you start blank. That's it"),
    // each one click; a saved home or a customer's ID is a quiet link under them (the front door, js/front_door.js)
    if(!e){ e=document.createElement('div'); e.id='scEmpty'; e.dataset.kind='home'; wrap.appendChild(e);
      e.style.cssText='position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:4';
      const big=(g, icon, t, d)=>`<button data-go="${g}" class="sc-start-opt" style="display:flex;flex-direction:column;align-items:flex-start;gap:6px;text-align:left;border:1.5px solid #e3e6ec;background:#fff;border-radius:16px;padding:22px 22px 20px;cursor:pointer;font:600 13px Lato,Inter,Arial;color:#646363;line-height:1.45;transition:border-color .15s,box-shadow .15s">
          <span style="font-size:26px;line-height:1">${icon}</span><b style="font:900 17px Lato,Arial;color:#284180">${t}</b><span>${d}</span></button>`;
      e.innerHTML=`<style>#scEmpty .sc-start-opt:hover{border-color:#284180;box-shadow:0 10px 28px -18px rgba(40,65,128,.6)} #scEmpty.sc-drop .sc-start-opt[data-go=plan]{border-color:#284180;border-style:dashed}</style>
        <div style="pointer-events:auto;width:min(600px,calc(100% - 32px));text-align:center;font:600 13px Lato,Inter,Arial;color:#646363">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${big('plan', '&#128196;', 'Start with a floor plan', 'Pick or drop a brochure page, a PDF or a photo of the drawing. Claude reads the rooms.')}
          ${big('blank', '&#9634;', 'Start blank', 'An empty canvas: draw the rooms, then add doors and windows.')}</div>
        <input type="file" accept="image/*,application/pdf" data-file hidden>
        <div style="margin-top:14px;font-size:12px">No project needed: it saves as you work. <button data-go="open" style="border:none;background:none;padding:0;font:800 12px Lato,Arial;color:#284180;cursor:pointer;text-decoration:underline">Open a saved home</button></div></div>`;
      const file=e.querySelector('[data-file]');
      const withPlan=f=>{ if(!f) return; e.remove(); looseHome(false); planPending=false;
        if(window.PlanTrace && PlanTrace.openWith) PlanTrace.openWith(f); else { const t=document.getElementById('planTool'); if(t) t.click(); } };
      file.onchange=()=>withPlan(file.files[0]);
      e.addEventListener('click', ev=>{ const b=ev.target.closest('[data-go]'); if(!b) return; const g=b.dataset.go;
        if(g==='open') return openHub('start');
        if(g==='plan') return file.click();
        if(g==='blank'){ e.remove(); looseHome(false); if(typeof setTool==='function') setTool('room');
          toast('Drag on the canvas to draw a room; name and type it on the right. Then add doors and windows.', 7000); } });
      const card=e.firstElementChild.nextElementSibling;
      card.ondragover=ev=>{ ev.preventDefault(); e.classList.add('sc-drop'); }; card.ondragleave=()=>e.classList.remove('sc-drop');
      card.ondrop=ev=>{ ev.preventDefault(); e.classList.remove('sc-drop'); withPlan((ev.dataTransfer.files||[])[0]); }; }
  }
  document.addEventListener('sc:home', ()=>{ planPending=false; setTimeout(paintEmpty, 0); });
  document.addEventListener('sc:traced', ()=>setTimeout(paintEmpty, 0));
  const adopt=()=>{ if(SC_PROJECT.source==='none' && layer.find('.room').length && !opening){ planPending=false; looseHome(true); } };
  document.addEventListener('sc:traced', ()=>setTimeout(adopt, 0));
  if(typeof stage!=='undefined') stage.on('mouseup.loose touchend.loose', ()=>setTimeout(adopt, 50));
  document.addEventListener('sc:plan', ()=>setTimeout(paintEmpty, 0));
  if(typeof stage!=='undefined') stage.on('mouseup.empty touchend.empty', ()=>setTimeout(paintEmpty, 0));   // a room drawn by hand
  // deployed: the home open stays in the address (?open=<its ID>), so a reload, or Back from the 2D drawings, opens it again
  const keepOpen=id=>{ if(!HB_OFF || !id) return; try{ const u=new URL(location.href); u.searchParams.set('open', id); u.searchParams.delete('home'); history.replaceState(history.state, '', u); }catch(e){} };
  // nothing to design, brief or quote with no home open
  ['designReveal','openBrief','fitToBudget','resetPremium','openQuote'].forEach(fn=>{ const f=window[fn]; if(typeof f!=='function') return;
    window[fn]=function(){ if(!currentCustomer || SC_PROJECT.source==='none'){
      if(!layer.find('.room').length){ toast('First a floor plan: upload one, use a plan done before, or draw the rooms.', 6000); paintEmpty(); return; }
      looseHome(true); }
      return f.apply(this, arguments); }; });
  // the space rules (sizes, walkways, small homes) and the kitchen planner run on the HomeLane catalogue only: a page
  // without it (it didn't load, or ?catalogue=demo) lays the old demo kit, rule-free, so it never designs or saves a home
  const demoKit=()=>!window.HL_MODE, demoAsked=/[?&]catalogue=demo\b/.test(location.search);
  if(demoKit()){ const f=window.designReveal;
    if(typeof f==='function') window.designReveal=function(){
      toast(demoAsked ? 'Demo kit (?catalogue=demo): no space rules, so it does not design a customer\'s home. Open SpaceCraft without ?catalogue=demo.'
        : 'The HomeLane catalogue did not load, so the space rules are off: reload the page before designing.', 9000); }; }

  // the start screen, unless the link says otherwise, once every script is in (22 Oct 2026: on a slow link the start box
  // opened while the scripts after this one were still coming, as the old ID box without the front door)
  const startId=params.get('home'), reopen=HB_OFF && params.get('open');
  const later=(f, ms)=>document.readyState==='loading' ? document.addEventListener('DOMContentLoaded', ()=>setTimeout(f, ms)) : setTimeout(f, ms);
  if(params.get('planedit')) noHome();                                                       // a test plan's plan on its own (js/plan_edit.js opens it)
  else if(startId){ startingId=startId; noHome(); later(()=>openHome(startId).catch(e=>console.warn('[homes] open', e)).finally(()=>{ startingId=null; paintEmpty(); }), 300); }   // the sample the page starts with goes first, as with no home
  else if(reopen){ noHome(); later(()=>openById(reopen), 300); }
  else if(params.get('start')!=='sample'){ noHome(); }   // the canvas's two choices are the start (PD, 11 Dec 2026)
})();

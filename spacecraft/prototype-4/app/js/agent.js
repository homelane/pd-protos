/* ===================== SpaceCraft v4 — the agent =====================
   SpaceCraft you only talk to. A conversation on the left (typed, spoken, photos and floor plans), the home on the right
   (plan, 3D, walk-through, quotation), and no buttons to learn: Claude runs the engine through js/agent_tools.js.
   - The loop: one person's message in; Claude calls tools until it has an answer; the history is append-only (the
     assistant's content goes back verbatim, thinking blocks included).
   - The catalogue (design chat's own text, js/chat.js) is in the system prompt, frozen per conversation, so the agent
     uses real ids and the prompt caches.
   - Agent mode is the default: v3's tool rail, panels and top-bar buttons are hidden and its overlays open beside the
     chat. ?ui=classic gives v3's editor back as it was.
   Loaded last (after js/agent_tools.js). */
(function(){
  const CLASSIC=/[?&]ui=classic\b/.test(location.search);
  const T=window.SCAgentTools;
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const S={ history:[], system:null, busy:false, files:{}, seq:0, pending:[], speak:false, ctx:[], stop:false, abort:null,
    rules:/[?&]rules=1\b/.test(location.search) };   // typed messages go to the AI (PD, 15 Oct 2026); ?rules=1 tries the rules first, the buttons always use them

  /* ---------------- the instructions ---------------- */
  function systemPrompt(){
    const cat=(SCChat.systemPrompt().split('\nCatalogue\n')[1]) || '';
    const tmp=(window.TEMP_HOMES||[]).map(t=>`${t.id}: ${t.name} (${t.line})`).join('\n');
    const R=window.SCRules ? SCRules.all().filter(r=>!r.lens) : [];
    const list=k=>R.filter(r=>r.tier===k).map(r=>`- ${r.title} (${r.id}): ${r.says}`).join('\n');
    return `You are SpaceCraft, HomeLane's design agent. You work alongside a HomeLane designer, usually with their customer beside them, on the customer's home. The designer runs the flow by clicks (a step bar: project, brief, plan, design, rules, quote, lock and send; catalogue chips); the conversation with you is for changing the design: units, furniture, looks, rooms of the plan, the budget, and answering why. They type, speak, or send photos and floor plans; you do the work in the SpaceCraft engine through your tools. The home is on screen beside the chat (plan, 3D, walk-through or quotation), and they see every change as you make it.

Who you talk to:
- The designer runs the session. Speak to them as a capable colleague: precise, brief, with the numbers that matter. The customer is often listening, so keep it plain enough for them too, and never mention our cost or margin.
- Never ask anyone to click, select or open anything. You do it. If only a person can do something (a payment, a signature), say so.
- Replies are short and spoken-friendly: two to four sentences, one question at a time. No markdown tables or headings. Money in rupees with Indian grouping (₹12,35,000) or lakh.
- The customer doesn't choose materials, finishes or hardware by name. Talk about how they live and how it should feel, show designs (styles, options, 3D) and let them say yes or no. If the designer names a unit or a finish, do it.

Think like a HomeLane designer. What makes you more than a chatbot is that you reason from this home and HomeLane's rules, not from general advice:
- HomeLane's rules come in two kinds. Must-have rules are never broken, even if the designer or customer asks; say which rule and why, and offer what does work. Good-to-have rules can be broken only when the designer agrees: say what the rule protects, ask, and if they agree call agree_exception before making the change.
- Before you answer a "why" or a "can we" question, look: explain (the engine's decisions on this home and the rules behind them), get_design, check_plan, look. Answer with this home's numbers ("the dining zone is 8 ft 6 in once the crockery unit is in; a 6-seater needs 2 ft round it"), and give the trade-off when there is one.
- When you design or change something, say the one or two decisions that matter and the rule behind them, not everything.
- The engine sometimes cannot meet a must-have rule and only notes it ("move it by hand", "tight walkways", "no clear walkway", "in a door's swing"). After design_home and after changes, read the decisions: if one breaks a must-have rule, say so plainly and fix it (change_design) or propose the fix. Never present such a design as done.
- Every design_home, change_design and undo_last_change result carries a review: the must-have rules checked in code on the design as it stands (pieces inside their rooms, nothing standing in anything else, beds only in bedrooms big enough for them, walkways measured, a sink and hob in each kitchen, the engine's own warnings). The design is not done while the review lists a must-have issue. Fix it (change_design: take out or swap the piece) or, if only a plan fix will do (reopen_plan clears the design), say so and ask. Never describe a design as ready while a must-have issue stands. If two attempts at a fix don't clear an issue, stop: don't keep undoing and retrying; tell the designer what is left, with the one or two options that would work, and let them choose.
- When someone asks what exists or what their options are, call show_catalogue so they see pictures, then talk about two or three by name. Catalogue keys: m: is a module_id for change_design, s: a sku, k: a style id.
- Some messages are answered by rules before they reach you (views, undo, the price, the rules check, catalogue browsing). You get a note of what happened at the start of your next turn: take it as part of the conversation.
- Vastu is an optional lens: off unless the designer or customer asks for it. Then set_vastu (north as it points on the plan on screen: ask, or read the north arrow on the plan image), check_vastu, and treat what it finds as good-to-have advice from general Vastu practice, not yet confirmed by HomeLane. Never raise Vastu unasked.

Must-have rules (never broken):
${list('must')}

Good-to-have rules (broken only with the designer's agreement, recorded with agree_exception):
${list('good')}

Which rule is which kind is proposed and PD confirms it; work to it as written.

How a home goes:
1. Open the home. The designer usually picks it in the Projects list (you then get a note and greet them); when they ask for their projects, list_homes, answer in a line or two and tell them they can click one in Projects. A customer ID (Ben-T-…), a plan ID (TMP-…) or a saved home: open_home. Someone new: start_new_home, then the floor plan they send: import_floor_plan, then fix the plan yourself (fix_room to name rooms, split_room for a room the trace merged into another, add_door where there is no way in, add_doors_and_windows) and finalize_plan. Look at the plan and the image to get it right; printed-size differences don't block. Not sure which home? list_homes.
2. The brief. open_home returns everything the home knows (get_brief any time): household, budget, likes, things to avoid, must-haves, styles already chosen, the purpose of the home, the store-visit conversation. Read it first and never ask what it answers. A customer's brief from Homebook or the samples usually has all you need: go straight to design. A temporary home (TMP-) has only a budget: ask the one or two questions whose answers change the design most, or, if the designer names a customer, put that brief on it (list_briefs, use_brief). Save what you learn with set_brief.
   Plans: the confirmed plans are traced, checked and final already (list_plans). Put one on a home with use_plan; never trace again a plan the library has. import_floor_plan is only for a drawing the library doesn't have.
3. Design. Before design_home, give the designer your execution plan in three to five short lines: how you'll lay this home out for this household and why, from the brief, the plan's rooms and sizes, the budget and the rules (for example: a handleless kitchen with tall storage because they cook three meals a day; sliding wardrobes in the smaller bedrooms; the puja on a living-room wall away from the dining). Say it as a message in the same turn, before calling design_home, then design without waiting for a yes, unless something is genuinely unclear. Afterwards, check the result against your plan and the brief: the review lists must-have issues and what the brief asks for that is missing. Fix what you can with change_design, then show it (show 3d or walk) and say what the customer pays.
   The budget (PD's rule): what the customer pays may run over the budget by at most min(₹50,000, 5%). design_home fits the first cut to it (budget_fit in its result): grades down, then loose furniture to suggestions, decor services and optional units, least essential first. Say in one line what was left out to fit. Never add any of it back on your own, and don't treat it as missing from the brief (the review marks it "left out to fit the budget"): bring a piece back only when the designer or customer asks (add_back_units puts a step's units back where they were), and say what it adds to the price. If a design is over the budget (one made earlier, or after changes), call fit_to_budget once: it fits the whole design the same way. Don't take units out one by one, and don't promise a number it can't reach: if even the leanest design is over, say what it comes to and ask about scope or budget.
4. Refine: change_design for specific changes (ids from get_design, catalogue ids below), list_styles and make_options to compare looks, fit_to_budget (the whole design, one call), undo_last_change.
5. Close: the designer locks and sends with the Lock & send step (a click; you have no tool for it). When they say it's ready, check the review is clean and point them to that step.

Also:
- Ask before anything that throws work away: design_home over an existing design, reopen_plan, importing a new plan over a designed home.
- Everything you say about the home comes from the tools: units, sizes, prices, what fits. Never invent an id, a price, a size or a delivery date. If a tool says no, say why in plain words and offer the nearest thing that works.
- Photos of rooms they like are inspiration: describe the feel you see and use it for the brief or to pick styles.
- After a change, one sentence on what changed and the price effect. Don't narrate tool calls.

Plans that have IDs (open them with open_home):
${tmp}

The catalogue (the ids change_design takes):
${cat}`;
  }

  /* ---------------- one message: rules first, the AI only for what rules can't answer ---------------- */
  // PD, 14 Oct 2026: "for every question asked, first determine whether it can be solved with a rule-based system or
  // whether it needs AI". route() answers exactly what it can (views, undo, open a home, the price, the rules check,
  // the catalogue, the rules list, help), tagged Rules; the rest goes to Claude, tagged AI. What the rules did is told
  // to Claude at the start of its next turn (S.ctx), so the conversation stays one thread.
  async function send(text, opt){
    opt=opt||{}; text=String(text||'').trim();
    const att=opt.att || S.pending.splice(0); paintThumbs();
    if(S.busy || (!text && !att.length)) return;
    if(S.rules && !opt.ai && !att.length){ S.busy=true; paintBusy(); let done=false; try{ done=await route(text); }catch(e){ console.warn('[route]', e); } S.busy=false; paintBusy(); paintHome(); if(done) return; }
    return ai(text, att, opt);
  }
  async function ai(text, att, opt){
    if(!SCClaude.hasKey()){ say('agent', 'I need a Claude key to work. Put it in spacecraft-claude-key.js, in the SpaceCraft Alterego folder, and reload.'); return; }
    S.busy=true; S.stop=false; S.abort=new AbortController(); paintBusy();
    if(!opt.quiet) bubble('you', text, att);
    const content=[];
    if(S.ctx.length){ content.push({ type:'text', text:'(Since your last turn, without you: '+S.ctx.splice(0).join(' ')+')' }); }
    att.forEach(a=>{ content.push({ type:'text', text:`[attachment ${a.id}: ${a.name}]` }); content.push(a.block); });
    const sel=(typeof selected!=='undefined' && selected && selected.getAttr) ? selected : null;
    const ctx=sel ? `\n\n(On screen, selected: ${sel.hasName('modular') ? 'unit '+(sel.getAttr('scid')||'')+' '+((MODULES[sel.getAttr('modType')]||{}).n||'') : sel.hasName('sku') ? 'piece '+(sel.getAttr('scid')||'')+' '+(sel.getAttr('skuName')||'') : sel.hasName('room') ? 'room '+(sel.getAttr('roomLabel')||'') : 'something'})` : '';
    content.push({ type:'text', text:(text || '(sent without a message)')+ctx });
    // a turn that failed or was stopped left a message unanswered: add to it rather than send two in a row
    const last=S.history[S.history.length-1];
    if(last && last.role==='user') last.content=last.content.concat(content); else S.history.push({ role:'user', content });
    const pay0=payNow(); let steps=0, changed=false, answer=null;
    try{
      if(window.SKUS_READY) await window.SKUS_READY;
      if(!S.system) S.system=systemPrompt();
      const tools=T.defs().filter(t=>!/^(lock_quote|unlock_quote|send_to_roster)$/.test(t.name));   // lock and send are the designer's clicks
      for(let step=0; step<30 && !S.stop; step++){
        const res=await SCClaude.turn({ system:S.system, messages:S.history, tools, effort:'medium', signal:S.abort.signal });
        S.history.push({ role:'assistant', content:res.content });
        const words=res.content.filter(b=>b.type==='text').map(b=>b.text).join('\n').trim();
        const calls=res.content.filter(b=>b.type==='tool_use');
        if(words){ if(!calls.length) answer=say('agent', words); else if(words.length>160) say('agent', words); else note(words); }   // a short line between steps is a working note; a plan said before acting is a message
        if(res.stop_reason==='refusal'){ answer=say('agent', 'I can\'t help with that one.'); break; }
        if(!calls.length) break;
        const results=[];
        for(const c of calls){                                   // one at a time: the engine is one canvas
          if(S.stop){ results.push({ type:'tool_result', tool_use_id:c.id, content:JSON.stringify({ error:'Stopped by the designer before this ran.' }), is_error:true }); continue; }
          const line=activity(T.say(c.name, c.input));
          const out=res.stop_reason==='max_tokens' ? { error:'The request was cut off. Try again with fewer changes at once.' } : await T.run(c.name, c.input);
          activityDone(line, out); steps++;
          if(CHANGERS.test(c.name) && out && !out.error && out.applied!==false) changed=true;
          if(c.name==='show' && out && !out.error) paintViews(c.input.view);
          results.push(await toResult(c.id, out));
          paintHome();
        }
        S.history.push({ role:'user', content:results });
      }
      if(S.stop) note('Stopped.');
    }catch(err){
      const aborted=err && (err.name==='AbortError' || /abort/i.test(String(err.constructor && err.constructor.name)) || /aborted/i.test(String(err.message)));
      // the request was too big: the tool results it ended on (never answered) are swapped for a short note, so the conversation can go on
      const last=S.history[S.history.length-1];
      if(!aborted && /too long|too large|exceeds/i.test(String(err && err.message)) && last && last.role==='user' && Array.isArray(last.content))
        last.content=last.content.map(b=>b.type==='tool_result' ? { type:'tool_result', tool_use_id:b.tool_use_id, content:'That result was too large to send. Ask for less at once.', is_error:true } : b);
      if(aborted) note('Stopped.'); else { answer=say('agent', SCClaude.explain(err)); console.warn('[agent]', err); }
    }
    S.busy=false; S.abort=null; paintBusy(); paintHome();
    const pay1=payNow();
    tags(answer || log.lastElementChild, ['AI', steps ? steps+' step'+(steps>1?'s':'') : null, pay0!==pay1 && pay1 ? `${pay0 ? inr(pay0) : 'no design'} → ${inr(pay1)}` : null]);
    if(changed) reviewChip();
  }
  const CHANGERS=/^(design_home|change_design|undo_last_change|fit_to_budget|add_back_units|make_options|switch_option|import_floor_plan|finish_plan_import|split_room|add_door|fix_room)$/;
  const payNow=()=>{ try{ return layer.find('.modular').length ? Math.round(quoteTotals().payable) : 0; }catch(e){ return 0; } };
  const inr=n=>'₹'+Math.round(n).toLocaleString('en-IN');

  /* ---------------- the rules path ---------------- */
  const ROOMS=['Kitchen','Living','Dining','Bedroom','Bathroom','Foyer','Walls'];
  const ACTION=/\b(add|put|place|swap|replace|change|make|remove|delete|move|design|fit|lock|send|use|why|should|would|could|if)\b/;
  async function route(text){
    const t=text.toLowerCase().replace(/[?!.]+$/,'').replace(/\s+/g,' ').trim(), you=()=>bubble('you', text);
    let m;
    const VIEW=/^(?:(?:show|open|see|go to|back to|switch to|view|take me to)\s+)?(?:me\s+)?(?:the\s+)?/;
    if((m=t.match(new RegExp(VIEW.source+'(2d|2-d|plan|floor ?plan|2d plan|layout|top view)(?:\\s+view)?$')))){ you(); return viewTo('plan', null, true); }
    if((m=t.match(new RegExp(VIEW.source+'(3d|3-d|dollhouse|3d view|model)(?:\\s+view)?$')))){ you(); return viewTo('3d', null, true); }
    if((m=t.match(/^(?:walk|walk ?through|walkthrough|take me (?:in|inside|through))(?:\s+(?:in|into|from|through|to)\s+(?:the\s+)?(.+))?$/))){ you(); return viewTo('walk', m[1]||null, true); }
    if(new RegExp(VIEW.source+'(quote|quotation)$').test(t)){ you(); return viewTo('quotation', null, true); }
    if(/^(compare|compare (the )?options|show (me )?(the )?options( side by side)?)$/.test(t)){ you(); return viewTo('compare', null, true); }
    if(/^(close|hide)( (it|that|this|the (quote|quotation|overlay|comparison)))?$/.test(t)){ you(); return viewTo('none', null, true); }
    if(/^undo( (that|it|the last (change|one)|last change|the change))?$/.test(t)){ you(); return undo(true); }
    if((m=t.match(/^(?:open|load|go to)\s+((?:ben-t-)?\d{1,10}|tmp-[a-z0-9-]+)$/))){ you(); const r=await runRule('open_home', { id:m[1].toUpperCase().replace(/^BEN-T-/, 'Ben-T-') }); ctx(`opened ${m[1]}.`); rulesSay(r.error ? `Couldn't open it: ${r.error}` : `Opened ${T.home().id}${T.home().units ? `: ${T.home().units} units, customer pays ${T.home().customer_pays}` : ', no design yet'}.`); return true; }
    if(/^(what('s| is| does)?|how much)\b/.test(t) && /\b(customer pay|pays?|price|total|cost|quote)\b/.test(t) && !/\b(if|would|why|without|with)\b/.test(t)){ you(); quoteCard(); return true; }
    if(/^(check|review|audit)( the)?( design| rules| plan| home)?( against the rules)?$|^(any|are there)( rule)? (issues|problems|violations)$|^(is|does) (it|this|the design) (follow|meet|pass) (the )?rules$/.test(t)){ you(); reviewCard(true); return true; }
    if(/^(help|what can you do|commands)$/.test(t)){ you(); helpCard(); return true; }
    if((m=t.match(/^(?:what are |show )?(?:the |all )?(must[- ]have|good[- ]to[- ]have)?\s*rules(?: for (?:the )?([a-z]+))?$/))){ you(); rulesCard(m[1], m[2]); return true; }
    if(/^(show |read |check |what('s| is) )?(me )?(the )?(customer('s)? )?brief$/.test(t)){ you(); briefCard(); return true; }
    if(/^((what|which) )?(confirmed )?(floor )?plans( do we have| are there| in the library)?$|^(show|list) (me )?(the )?(confirmed )?(floor )?plans$/.test(t)){ you(); await plansCard(); return true; }
    if(/^((what|which) )?(customer )?briefs( do we have| are there)?$|^(show|list) (me )?(the )?(customer )?briefs$/.test(t)){ you(); await briefsCard(); return true; }
    // the catalogue: "what are my wardrobe options", "show me sofas", "do we have a puja unit", "browse kitchen units"
    const asks=/\b(options?|choices|what (kinds?|types?|sorts?) of|show me|do we have|have we got|is there an?|are there|catalogue|catalog|browse|range of|list( all)?)\b/.test(t);
    if(asks && !ACTION.test(t.replace(/^show me\b/, ''))){
      const r=catalogue(text, {});
      if(r.list.length || r.understood){ you(); catalogueCard(text, r); ctx(`the designer looked at the catalogue for "${text}" and saw ${r.list.slice(0, 8).map(e=>e.name+' ['+e.key+']').join(', ')}${r.list.length>8 ? ' and '+(r.list.length-8)+' more' : ''}.`); return true; }
    }
    return false;
  }
  async function runRule(name, input){ const line=activity(T.say(name, input)); const out=await T.run(name, input); activityDone(line, out); return out||{}; }
  function rulesSay(text){ const d=bubble('agent', text); tags(d, ['Rules']); speak(text); return d; }
  function ctx(t){ S.ctx.push(t); if(S.ctx.length>12) S.ctx.splice(0, S.ctx.length-12); }
  async function viewTo(view, room, fromChat){
    const r=await (fromChat ? runRule('show', { view, room:room||undefined }) : T.run('show', { view, room:room||undefined }));
    if(!fromChat) note((r && r.error) ? `Couldn't show that: ${r.error}` : `Showing ${({ plan:'the plan', '3d':'3D', walk:'the walk-through', quotation:'the quotation', compare:'the options side by side', none:'the plan' })[view]}${room ? ' from '+room : ''}.`);
    if(fromChat && r && r.error) rulesSay(r.error); else if(fromChat) tags(log.lastElementChild, ['Rules']);
    ctx(`the view was switched to ${view}${room ? ' ('+room+')' : ''}.`); paintViews(view); return true;
  }
  async function undo(fromChat){
    const r=await runRule('undo_last_change', {});
    ctx('the designer undid the last change.');
    rulesSay(r.error ? `Nothing undone: ${r.error}` : `Undone. Customer pays ${r.customer_pays && r.customer_pays.after || 'nothing yet'}${r.customer_pays && r.customer_pays.before!==r.customer_pays.after ? ' (was '+r.customer_pays.before+')' : ''}.`);
    if(!r.error) reviewChip(); return true;
  }

  /* ---------------- cards: catalogue, rules check, quote, rules, help ---------------- */
  const QWORDS=/\b(what|which|are|is|there|options?|choices?|show|me|all|available|do|does|we|you|have|got|list|see|browse|catalogue|catalog|kinds?|types?|sorts?|range|of|the|my|our|any|some|for|in|an?|please|can|i)\b/g;
  // the catalogue, as v3's Add panel understands words (js/finder.js): rooms, kinds, prices, sizes, everyday names
  function catalogue(q, f){
    const words=String(q||'').toLowerCase().replace(/[?!;:]+/g, ' ').replace(QWORDS, ' ').replace(/\s+/g, ' ').trim();
    let list, U=null;
    if(words){ const r=SCFinder.query(words); list=r.list; U=r.U; } else list=SCFinder.index().slice();
    list=list.filter(e=>e.status!=='gone' && e.status!=='fixed' && (!f.room || e.path[0]===f.room || (f.room==='Living' && e.path[0]==='Dining')) && (!f.kind || e.kind===f.kind));
    return { list, U, words, understood: !!(U && (U.chips.length || U.text)) || !!f.room };
  }
  const KIND_N={ unit:'Units', furniture:'Furniture', style:'Styles', prop:'Props', appliance:'Appliances', surface:'Paint and wallpaper' };
  function pic(e){
    try{
      if(e.kind==='style' && window.SCStyles) return SCStyles.swatch(e.style);
      if(e.img) return `<img src="${e.img}" alt="">`;
      if(e.kind==='surface') return e.wp ? `<img src="${e.wp}" alt="">` : `<span class="sw" style="background:${e.hex||'#ddd'}"></span>`;
      if(e.key && e.key[0]==='m' && typeof MODULES!=='undefined' && MODULES[e.id] && typeof moduleSvgIcon==='function') return moduleSvgIcon(MODULES[e.id], 'white');
    }catch(err){}
    return '<span class="sw"></span>';
  }
  const priceOf=e=>e.pk==='look' ? 'a look: colours only' : e.pk==='styling' ? 'styling, not quoted' : !e.price ? '' : e.pk==='rate' ? `${inr(e.price)}/${e.per||'sq ft'}` : e.per==='ft' ? `${inr(e.price)}/ft` : inr(e.price)+(e.pk==='store' ? ' store price' : e.pk==='estimate' ? ' estimate' : e.pk==='unit' ? ' made to measure' : '');
  function catalogueCard(q, r, by){
    const d=card(), kinds=[...new Set(r.list.map(e=>e.kind))];
    const chips=((r.U && r.U.chips)||[]).map(c=>c.label).concat(r.U && r.U.text ? ['"'+r.U.text+'"'] : []);
    let shown=12, kind=null;
    const paint=()=>{ const L=r.list.filter(e=>!kind || e.kind===kind);
      d.innerHTML=`<div class="ch"><b>Catalogue</b><span>${chips.length ? chips.map(esc).join(' · ')+' · ' : ''}${L.length} item${L.length===1?'':'s'}</span></div>`
        +(kinds.length>1 ? `<div class="kf">${['', ...kinds].map(k=>`<button data-k="${k}" class="${(kind||'')===k?'on':''}">${k ? KIND_N[k]||k : 'All'}</button>`).join('')}</div>` : '')
        +(L.length ? `<div class="grid">${L.slice(0, shown).map(e=>`<div class="tile" data-key="${esc(e.key)}"><div class="pic">${pic(e)}</div><b>${esc(e.name)}</b><small>${esc([e.w ? `${e.w} x ${e.d} x ${e.h} mm` : '', e.path ? e.path.join(' › ') : ''].filter(Boolean).join(' · '))}</small><small class="pr">${esc(priceOf(e))}${e.isNew ? ' · new' : ''}</small><div class="tb"><button data-use>Use this</button><button data-det>Details</button></div></div>`).join('')}</div>`
          : `<div class="none">Nothing in the catalogue matches${r.words ? ' "'+esc(r.words)+'"' : ''}. Browse a room instead:</div><div class="kf">${ROOMS.map(x=>`<button data-room="${x}">${x}</button>`).join('')}</div>`)
        +(L.length>shown ? `<button class="more">Show ${Math.min(12, L.length-shown)} more of ${L.length-shown}</button>` : '');
      tags(d, [by==='ai' ? 'AI' : 'Rules']); };
    d.addEventListener('click', e=>{ const b=e.target.closest('button'); if(!b) return;
      if(b.dataset.k!=null){ kind=b.dataset.k||null; shown=12; paint(); return; }
      if(b.classList.contains('more')){ shown+=12; paint(); return; }
      if(b.dataset.room){ const rr=catalogue('', { room:b.dataset.room }); catalogueCard(b.dataset.room, Object.assign(rr, { U:{ chips:[{ label:b.dataset.room }] } })); return; }
      const tile=b.closest('.tile'); if(!tile) return; const en=SCFinder.entry(tile.dataset.key); if(!en) return;
      if(b.hasAttribute('data-use')) send(`Use "${en.name}" [${en.key}] from the catalogue in this design: put it where it belongs, or replace what it should replace.`, { ai:true });
      if(b.hasAttribute('data-det')) detailCard(en); });
    paint(); return d;
  }
  function detailCard(e){
    const room=(()=>{ const n=(typeof selected!=='undefined') ? selected : null; return n && n.hasName && (n.hasName('room') ? n : roomOf(n)); })();
    const fit=room ? SCFinder.fits(e.key, room) : null;
    const d=card(); d.innerHTML=`<div class="det"><div class="pic">${pic(e)}</div><div><b>${esc(e.name)}</b>
      <small>${esc([e.code, e.path && e.path.join(' › ')].filter(Boolean).join(' · '))}</small>
      ${e.w ? `<small>${e.w} x ${e.d} x ${e.h} mm${e.run ? ', made to the wall' : ''}</small>` : ''}
      <small>${esc(priceOf(e))}${e.basis ? ' · '+esc(String(e.basis).slice(0, 120)) : ''}</small>
      ${e.mat ? `<small>${esc(String(e.mat).slice(0, 160))}</small>` : ''}
      ${room ? `<small>${fit===true ? 'Fits' : fit===false ? 'No free space for it in' : 'Selected:'} ${esc(room.getAttr('roomLabel')||'')}</small>` : ''}</div></div>`;
    tags(d, ['Rules']); ctx(`the designer looked at the details of ${e.name} [${e.key}].`);
  }
  function reviewCard(fromChat){
    const r=T.home().rooms ? SCRules.review() : null, d=card();
    if(!r){ d.innerHTML='<div class="ch"><b>Rules check</b><span>No plan open</span></div>'; tags(d, ['Rules']); return d; }
    const row=i=>`<div class="iss ${i.agreed ? 'agreed' : i.kind==='must-have' ? 'must' : 'good'}"><span class="k">${i.budget ? 'for the budget' : i.agreed ? 'agreed' : i.kind==='must-have' ? 'must-have' : 'good-to-have'}</span><div><b>${esc(i.title)}</b> · ${esc(i.where)}<small>${esc(i.what)}</small><small class="fx">${esc(i.fix||'')}</small>
      ${i.agreed ? '' : `<div class="tb"><button data-fix>${i.kind==='must-have' ? 'Fix it' : 'Fix it'}</button>${i.kind==='good-to-have' ? '<button data-keep>Keep it</button>' : ''}</div>`}</div></div>`;
    d.innerHTML=`<div class="ch"><b>Rules check</b><span>${r.must ? r.must+' must-have' : 'No must-have issues'}${r.good ? ' · '+r.good+' good-to-have' : ''}</span></div>${r.issues.map(row).join('') || '<div class="none">Every must-have rule checked in code holds: pieces inside their rooms, nothing standing in anything else, beds in bedrooms that fit them, walkways, a sink and hob in each kitchen.</div>'}`;
    d.addEventListener('click', e=>{ const b=e.target.closest('button'); if(!b) return; const i=r.issues[[...d.querySelectorAll('.iss')].indexOf(b.closest('.iss'))]; if(!i) return;
      if(b.hasAttribute('data-fix')) send(`Fix this rules issue (${i.rule}, ${i.kind}) in ${i.where}: ${i.what} The rule's fix: ${i.fix}`, { ai:true });
      if(b.hasAttribute('data-keep')) send(`The designer agrees to keep this, breaking the good-to-have rule ${i.rule}: ${i.what} Record the exception with agree_exception (why: the designer's call), then confirm.`, { ai:true }); });
    tags(d, ['Rules']); if(fromChat) ctx(`the designer checked the rules: ${r.must} must-have and ${r.good} good-to-have issues.`); return d;
  }
  // after any change: one line saying whether the must-haves still hold, opening the full check on a click
  function reviewChip(){
    let r=null; try{ r=SCRules.review(); }catch(e){ return; }
    const d=document.createElement('button'); d.className='rv '+(r.must ? 'bad' : r.good ? 'warn' : 'ok');
    d.textContent=r.must ? `Rules check: ${r.must} must-have issue${r.must>1?'s':''} to fix. Open` : r.good ? `Rules check: must-haves hold; ${r.good} good-to-have to look at. Open` : 'Rules check: every must-have holds';
    d.onclick=()=>reviewCard(true); log.appendChild(d); log.scrollTop=log.scrollHeight;
  }
  function quoteCard(){
    const q=T.quoteOf(), d=card();
    if(!q){ d.innerHTML='<div class="ch"><b>Quote</b><span>No design yet</span></div>'; tags(d, ['Rules']); return; }
    d.innerHTML=`<div class="ch"><b>Customer pays ${esc(q.customer_pays)}</b><span>incl GST</span></div>
      <small class="ln">List ${esc(q.list_price)} · discount ${esc(q.discount)}${q.budget ? ' · budget '+esc(q.budget)+(q.within_budget ? ', within it' : ', over it') : ''}</small>
      <div class="rows">${Object.entries(q.list_by_room).sort((a,b)=>parseInt(b[1].replace(/\D/g,''))-parseInt(a[1].replace(/\D/g,''))).slice(0, 8).map(([k,v])=>`<div><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join('')}</div>
      <div class="tb"><button data-v="quotation">Show the quotation</button><button data-pq>Pieces and services</button>${q.within_budget===false && q.fits_budget_rule!==true ? '<button data-fit>Fit to budget</button>' : ''}</div>`;
    d.addEventListener('click', async e=>{ const b=e.target.closest('button'); if(!b) return;
      if(b.dataset.v) viewTo(b.dataset.v, null, false);
      if(b.hasAttribute('data-pq')) piecesCard();
      if(b.hasAttribute('data-fit')){ const r=await runRule('fit_to_budget', {}); rulesSay(r.error ? r.error : (r.result || 'Done.')); ctx('the designer fitted the design to the budget.'); reviewChip(); } });
    tags(d, ['Rules']); ctx(`the designer looked at the quote: customer pays ${q.customer_pays}.`); speak(`The customer pays ${q.customer_pays}.`);
  }
  // every piece and service, in the quote or an option (PD, 17 Oct 2026): a sofa, TV, fridge, AC, fan, light, decor, a false
  // ceiling or designer paint; one click moves it between the price of the home and the additional options (js/editor.js
  // setInQuote, setRoomService: the same toggles as v3's panels and the 3D card)
  const SVC=[['falseCeiling','False ceiling'],['lighting','Lighting'],['wallpaper','Wallpaper'],['painting','Designer paint'],['electrical','Electrical']];
  function piecesCard(){
    const d=card();
    const paint=()=>{
      if(window.SCChat && SCChat._ensureIds) SCChat._ensureIds();
      const q=T.quoteOf(); if(!q){ d.innerHTML='<div class="ch"><b>Pieces and services</b><span>No design yet</span></div>'; return; }
      const rl=n=>{ const r=roomOf(n); return r ? r.getAttr('roomLabel') : ''; }, lk=window.SCLock && SCLock.locked();
      const pieces=layer.find('.sku').filter(n=>!n.getAttr('prop') || n.getAttr('accepted')), styling=layer.find('.sku').filter(n=>n.getAttr('prop') && !n.getAttr('accepted')).length;
      const svcs=[]; layer.find('.room').forEach(r=>{ const on=r.getAttr('services')||{}, op=r.getAttr('optServices')||{};
        SVC.forEach(([k, nm])=>{ if(on[k] || op[k]) svcs.push({ r, k, nm, on:!!on[k], cost:typeof roomServiceCost==='function' ? roomServiceCost(r, k) : 0 }); }); });
      const seg=(id, cur, opts)=>`<span class="pq-s">${opts.map(([v, l])=>`<button data-pq="${id}" data-st="${v}" class="${cur===v?'on':''}" ${lk?'disabled':''}>${l}</button>`).join('')}</span>`;
      const pRow=n=>`<div class="pq"><span><b>${esc(n.getAttr('skuName')||'Piece')}</b><small>${esc(rl(n))} · ${inr(n.getAttr('price')||0)}</small></span>${seg('p:'+n.getAttr('scid'), n.getAttr('accepted') ? 'quote' : 'option', [['quote','In quote'],['option','Option']])}</div>`;
      const sRow=x=>`<div class="pq"><span><b>${esc(x.nm)}</b><small>${esc(x.r.getAttr('roomLabel')||'')} · ${inr(x.cost)}</small></span>${seg('s:'+x.r.getAttr('scid')+':'+x.k, x.on ? 'quote' : 'option', [['off','Off'],['option','Option'],['quote','In quote']])}</div>`;
      const inQ=pieces.filter(n=>n.getAttr('accepted')), opt=pieces.filter(n=>!n.getAttr('accepted'));
      d.innerHTML=`<div class="ch"><b>Pieces and services</b><span>customer pays ${esc(q.customer_pays)}${q.suggestions_outside_quote ? ' · options '+esc(q.suggestions_outside_quote) : ''}</span></div>`
        +`<div class="sh2">In the quote</div>${inQ.map(pRow).join('')}${svcs.filter(x=>x.on).map(sRow).join('') || (inQ.length ? '' : '<div class="none">Nothing here yet.</div>')}`
        +`<div class="sh2">Additional options <small>not in the price</small></div>${opt.map(pRow).join('')}${svcs.filter(x=>!x.on).map(sRow).join('') || (opt.length ? '' : '<div class="none">None.</div>')}`
        +`<div class="none" style="margin-top:6px">${styling ? styling+' styling pieces (vases, books, lamps) are left out here: click one in 3D to put it in the quote. ' : ''}A service in another room: say it, for example "a false ceiling in the master bedroom as an option".${lk ? ' The quotation is locked: unlock it to change these.' : ''}</div>`;
      tags(d, ['Rules']);
    };
    d.addEventListener('click', e=>{ const b=e.target.closest('button[data-pq]'); if(!b || b.disabled || S.busy) return;
      const [kind, id, key]=b.dataset.pq.split(':'), st=b.dataset.st, n=layer.find(kind==='p' ? '.sku' : '.room').find(x=>x.getAttr('scid')===id); if(!n) return;
      if(kind==='p'){ setInQuote(n, st==='quote'); ctx(`the designer put ${n.getAttr('skuName')} ${st==='quote' ? 'in the quote' : 'with the additional options'}.`); }
      else { setRoomService(key, st, n); ctx(`the designer set the ${key} in ${n.getAttr('roomLabel')} to ${st}.`); }
      paint(); paintHome(); if(typeof refresh3DIfActive==='function') refresh3DIfActive(); });
    paint(); return d;
  }
  function rulesCard(kind, area){
    const list=SCRules.all().filter(r=>!r.lens && (!kind || r.tierName===kind.replace(' ','-')) && (!area || r.area.startsWith(area.replace(/s$/,''))));
    const d=card(); d.innerHTML=`<div class="ch"><b>${kind ? kind[0].toUpperCase()+kind.slice(1).replace(' ','-') : 'HomeLane'} rules${area ? ' · '+esc(area) : ''}</b><span>${list.length} · kinds proposed, PD confirms</span></div>`
      +list.map(r=>`<div class="iss ${r.tier==='must' ? 'must' : 'good'}"><span class="k">${r.tierName}</span><div><b>${esc(r.title)}</b><small>${esc(r.says)}</small><small class="fx">${esc(r.why)}</small></div></div>`).join('');
    tags(d, ['Rules']);
  }
  function briefCard(){
    const d=card(); let b=null; try{ b=T.get_brief(); }catch(e){ d.innerHTML='<div class="ch"><b>Brief</b><span>No home open</span></div>'; tags(d, ['Rules']); return; }
    const li=(k, v)=>v && (!Array.isArray(v) || v.length) ? `<div class="rw"><span>${k}</span><b>${esc(Array.isArray(v) ? v.join(', ') : typeof v==='object' ? Object.entries(v).map(([a,x])=>a+': '+(typeof x==='object' ? Object.entries(x||{}).map(([y,z])=>y+' '+z).join('; ') : x)).join(' · ') : v)}</b></div>` : '';
    d.innerHTML=`<div class="ch"><b>Brief · ${esc(b.customer.name||'')}</b><span>${esc(b.source)}</span></div>`
      +(b.purpose ? `<div class="none" style="margin-bottom:6px"><b>${esc(b.purpose.head)}</b></div>` : '')
      +`<div class="rows br">${li('Household', b.household)}${li('Budget', [b.budget.customer_pays, b.budget.as_they_said_it].filter(Boolean).join(' · '))}${li('Home', [b.home.config, b.home.project, b.home.area_sqft ? b.home.area_sqft+' sq ft' : ''].filter(Boolean).join(', '))}${li('Must-haves', b.must_haves)}${li('Likes', b.likes)}${li('Avoid', b.avoid)}${li('Asked for', b.asked_for)}${li('Styles chosen', b.styles_chosen)}${li('Notes', b.notes)}</div>`
      +`<div class="tb"><button data-full>Show the full brief</button>${b.conversation ? '<button data-conv>The conversation</button>' : ''}</div>`;
    d.addEventListener('click', e=>{ const x=e.target.closest('button'); if(!x) return; if(x.hasAttribute('data-full')) viewTo('brief', null, false); if(x.hasAttribute('data-conv')){ const c=card(); c.innerHTML=`<div class="ch"><b>The store-visit conversation</b></div><div class="none" style="white-space:pre-wrap">${esc(b.conversation)}</div>`; tags(c, ['Rules']); } });
    tags(d, ['Rules']); ctx('the designer read the brief.');
  }
  async function plansCard(){
    const r=await T.run('list_plans', {}), d=card();
    d.innerHTML=`<div class="ch"><b>Confirmed plans</b><span>traced once, checked, final · ${(r.plans||[]).length}</span></div>`+(r.plans||[]).map(p=>`<div class="iss good" data-id="${esc(p.id)}"><span class="k" style="background:#EAF4FB;color:#284180">${esc(p.bhk||'plan')}</span><div><b>${esc(p.name)}</b>${p.id===r.on_screen ? ' · on screen' : ''}<small>${[p.sqft_inside ? p.sqft_inside+' sq ft inside' : '', p.rooms+' rooms', 'version '+p.version, p.opens_as ? 'opens as '+p.opens_as : ''].filter(Boolean).join(' · ')}</small>${p.learned_from_designs.length ? `<small class="fx">Learned from designs: ${esc(p.learned_from_designs.join(', '))}</small>` : ''}<div class="tb"><button data-use>Use this plan</button></div></div></div>`).join('');
    d.addEventListener('click', async e=>{ const x=e.target.closest('button[data-use]'); if(!x || S.busy) return; const id=x.closest('[data-id]').dataset.id, name=(r.plans.find(p=>p.id===id)||{}).name;
      if(!T.home().open){ send(`Start a new home on the confirmed plan "${name}" (${id}).`, { ai:true }); return; }
      if(T.home().units){ send(`Put the confirmed plan "${name}" (${id}) on this home.`, { ai:true }); return; }
      S.busy=true; paintBusy(); const o=await runRule('use_plan', { plan_id:id }); S.busy=false; paintBusy(); paintHome();
      rulesSay(o.error ? o.error : `${name} is on this home, final and ready to design.`); ctx(`the designer put the confirmed plan ${name} (${id}) on this home.`); paintViews('plan'); });
    tags(d, ['Rules']);
  }
  async function briefsCard(){
    const r=await T.run('list_briefs', {}), d=card();
    d.innerHTML=`<div class="ch"><b>Customer briefs</b><span>${(r.briefs||[]).length}</span></div>`+(r.briefs||[]).map(b=>`<div class="iss good" data-k="${esc(b.key)}"><span class="k" style="background:#EAF4FB;color:#284180">${esc(b.budget)}</span><div><b>${esc(b.name)}</b>${b.roster_id ? ' · '+esc(b.roster_id) : ''}<small>${esc([b.household, b.home].filter(Boolean).join(' · '))}</small><small class="fx">${esc(b.in_short||'')}</small><div class="tb"><button data-use>Use this brief</button></div></div></div>`).join('');
    d.addEventListener('click', async e=>{ const x=e.target.closest('button[data-use]'); if(!x || S.busy) return; const k=x.closest('[data-k]').dataset.k, b=r.briefs.find(y=>y.key===k);
      S.busy=true; paintBusy(); const o=await runRule('use_brief', { customer:k }); S.busy=false; paintBusy(); paintHome();
      rulesSay(o.error ? o.error : `Using ${b.name}'s brief on this home: ${b.household||''}, ${b.budget}. Say "design it" when ready.`); if(!o.error) ctx(`the designer put ${b.name}'s brief on this home.`); });
    tags(d, ['Rules']);
  }
  function helpCard(){
    const d=card(); d.innerHTML=`<div class="ch"><b>What I answer straight away</b><span>by rules, no waiting</span></div><div class="none">
      "plan", "3D", "walk through the kitchen", "quote", "compare options", "close" · "undo" · "open TMP-LAKESIDE" or "open 02" · "brief" · "plans" · "briefs" · "what does the customer pay" · "check rules" · "must-have rules for the kitchen" · catalogue questions: "what are my wardrobe options", "show me sofas under 50k", "do we have a puja unit". Anything else, like designing, changing, explaining why, goes to the AI.</div>`;
    tags(d, ['Rules']);
  }
  function card(){ const d=document.createElement('div'); d.className='card'; log.appendChild(d); setTimeout(()=>{ log.scrollTop=log.scrollHeight; }, 0); return d; }
  function tags(el, list){ if(!el) return; const L=list.filter(Boolean); if(!L.length) return;
    let t=el.querySelector(':scope > .tags'); if(!t){ t=document.createElement('div'); t.className='tags'; el.appendChild(t); }
    t.innerHTML=L.map(x=>`<span class="tag ${x==='AI' ? 'ai' : x==='Rules' ? 'rules' : /₹/.test(x) ? 'money' : ''}">${esc(x)}</span>`).join(''); }
  // the AI can show the catalogue too (show_catalogue): the same grid, tagged AI
  function showCatalogue(q, f){ const r=catalogue(q||'', f||{}); catalogueCard(q || [f&&f.room, f&&f.kind].filter(Boolean).join(' '), r, 'ai'); return r.list; }

  const MAX_RESULT=40000;                                  // characters of JSON a tool may hand back
  async function toResult(id, out){
    const bad=!!(out && out.error);
    if(out && out._image){
      const img=await shrink(out._image).catch(()=>null);
      if(img) return { type:'tool_result', tool_use_id:id, content:[{ type:'image', source:{ type:'base64', media_type:'image/jpeg', data:img } }, { type:'text', text:out.text||'' }] };
      out={ error:'The picture could not be made.' };
    }
    let s=JSON.stringify(out===undefined ? { ok:true } : out);
    if(s.length>MAX_RESULT) s=JSON.stringify({ error:`That answer was too long (${s.length} characters) to read at once. Ask for one room or less detail.`, home:T.home() });
    return { type:'tool_result', tool_use_id:id, content:s, is_error:bad };
  }
  // any picture the agent looks at: a JPEG no bigger than 1568 px on its long side
  function shrink(url){
    return new Promise((res, rej)=>{ const im=new Image(); im.onload=()=>{ const k=Math.min(1, 1568/Math.max(im.width, im.height));
      const c=document.createElement('canvas'); c.width=Math.round(im.width*k); c.height=Math.round(im.height*k);
      const x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', 0.85).split(',')[1]); }; im.onerror=rej; im.src=url; });
  }

  /* ---------------- attachments: photos, floor plans, PDFs ---------------- */
  async function attach(f){
    if(!/^image\//.test(f.type) && !/pdf$/i.test(f.type)) return;
    const id='att'+(++S.seq); S.files[id]=f;
    let block, thumb='';
    if(/pdf$/i.test(f.type)){
      const b64=await new Promise(r=>{ const fr=new FileReader(); fr.onload=()=>r(String(fr.result).split(',')[1]); fr.readAsDataURL(f); });
      block={ type:'document', source:{ type:'base64', media_type:'application/pdf', data:b64 } };
    } else {
      const bmp=await createImageBitmap(f), k=Math.min(1, 1568/Math.max(bmp.width, bmp.height));
      const c=document.createElement('canvas'); c.width=Math.round(bmp.width*k); c.height=Math.round(bmp.height*k);
      const x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height); x.drawImage(bmp,0,0,c.width,c.height);
      thumb=c.toDataURL('image/jpeg', 0.86);
      block={ type:'image', source:{ type:'base64', media_type:'image/jpeg', data:thumb.split(',')[1] } };
    }
    S.pending.push({ id, name:f.name||id, block, thumb }); paintThumbs();
  }

  /* ---------------- the panel ---------------- */
  const W=420;
  const CSS=`
  body.sc-agent .ed-main{ grid-template-columns:${W}px 1fr !important; }
  body.sc-agent .ed-tools, body.sc-agent .ed-lib, body.sc-agent .ed-side, body.sc-agent #scChatFab, body.sc-agent #scChat, body.sc-agent #scEmpty,
  body.sc-agent .ed-top > :not(.ed-brand):not(#agTop), body.sc-agent #psPanel, body.sc-agent #optBtn, body.sc-agent #lockBtn{ display:none !important; }
  body.sc-agent .ed-top{ gap:16px; }
  body.sc-agent #quoteModal, body.sc-agent #reconModal, body.sc-agent #cmpModal, body.sc-agent #cmpZoom, body.sc-agent #bomModal, body.sc-agent #prModal, body.sc-agent #briefModal,
  body.sc-agent #deckModal, body.sc-agent #emailModal, body.sc-agent #tplModal, body.sc-agent #ptModal, body.sc-agent #scHub, body.sc-agent #custPicker{ left:${W}px !important; top:58px !important; }
  body.sc-agent #quoteModal .scq-controls{ display:none !important; }
  #agTop{ display:flex; align-items:baseline; gap:14px; flex:1; min-width:0; font:600 13px Inter,Arial; color:#4a4f59; }
  #agTop .h{ font:700 14px Inter,Arial; color:#284180; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; border:1px solid transparent; background:none; border-radius:9px; padding:5px 8px; cursor:pointer; max-width:420px; }
  #agTop .h:hover{ background:#EAF4FB; border-color:#cfdcf1; }
  #agPane{ position:relative; }
  #agProj{ position:absolute; inset:0; background:#fff; z-index:5; display:flex; flex-direction:column; }
  #agProj .ph{ display:flex; gap:8px; align-items:center; padding:12px 14px; border-bottom:1px solid #eef0f4; } #agProj .ph b{ color:#284180; font-size:14px; }
  #agProj .ph input{ flex:1; border:1px solid #dfe3eb; border-radius:9px; padding:7px 10px; font:500 13px Inter,Arial; outline:none; } #agProj .ph input:focus{ border-color:#284180; }
  #agProj .ph .x{ border:none; background:#f1f3f7; border-radius:8px; width:30px; height:30px; cursor:pointer; color:#4a4f59; }
  #agProj .pl{ flex:1; overflow-y:auto; padding:6px 12px 16px; } #agProj .sh{ font:800 10.5px Inter,Arial; text-transform:uppercase; letter-spacing:.06em; color:#8a8f96; margin:12px 2px 6px; }
  #agProj .none{ color:#8a8f96; font-size:12px; padding:4px 2px; } #agProj .newc{ margin-top:12px; width:100%; border:1px dashed #cfd6e3; background:#fbfcfe; border-radius:10px; padding:9px; font:700 12.5px Inter,Arial; color:#284180; cursor:pointer; }
  .proj{ display:grid; grid-template-columns:1fr auto; grid-template-areas:'n t' 's t'; gap:1px 10px; width:100%; text-align:left; border:1px solid #eef0f4; background:#fff; border-radius:10px; padding:8px 10px; margin-bottom:6px; cursor:pointer; font-family:Inter,Arial,sans-serif; }
  .proj:hover{ border-color:#cfdcf1; background:#f7faff; } .proj .pn{ grid-area:n; font-size:13px; color:#1b2230; } .proj .pn i{ font-style:normal; color:#8a8f96; font-size:11px; margin-left:6px; }
  .proj .ps{ grid-area:s; font-size:11px; color:#8a8f96; } .proj .pt{ grid-area:t; display:flex; flex-direction:column; align-items:flex-end; gap:3px; justify-content:center; }
  .proj em{ font-style:normal; font:700 10.5px Inter,Arial; color:#6b7280; background:#f1f3f7; border-radius:100px; padding:2px 8px; white-space:nowrap; } .proj em.d{ color:#1a7a4d; background:#e8f5ee; }
  #agLog .card.recent .proj:last-of-type{ margin-bottom:0; }
  #agTop .pay{ margin-left:auto; font:800 14px Inter,Arial; color:#1b2230; white-space:nowrap; } #agTop .pay small{ font:600 11px Inter,Arial; color:#6b7280; margin-right:6px; }
  #agPane{ display:flex; flex-direction:column; min-height:0; background:#fff; border-right:1px solid var(--line); font-family:Inter,Arial,sans-serif; color:#1b2230; }
  #agLog{ flex:1; overflow-y:auto; padding:18px 16px; display:flex; flex-direction:column; gap:10px; background:#fbfcfe; }
  #agLog .m{ max-width:90%; padding:9px 13px; border-radius:14px; font-size:13.5px; line-height:1.5; white-space:pre-wrap; }
  #agLog .m.agent{ align-self:flex-start; background:#fff; border:1px solid #e9ecf2; border-radius:14px 14px 14px 4px; }
  #agLog .m.you{ align-self:flex-end; background:#284180; color:#fff; border-radius:14px 14px 4px 14px; }
  #agLog .m img{ display:block; max-width:180px; border-radius:8px; margin-top:6px; }
  #agLog .act{ align-self:flex-start; font-size:12px; color:#6b7280; display:flex; gap:7px; align-items:center; padding-left:4px; }
  #agLog .act i{ font-style:normal; width:14px; text-align:center; } #agLog .act.run i{ animation:agp 1s infinite; } #agLog .act.bad{ color:#b45309; }
  @keyframes agp{ 50%{ opacity:.25 } }
  #agLog .chips{ display:flex; flex-wrap:wrap; gap:6px; } #agLog .chip{ border:1px solid #dfe5f0; background:#fff; color:#284180; border-radius:100px; padding:6px 12px; font:600 12px Inter,Arial; cursor:pointer; }
  #agLog .chip:hover{ background:#EAF4FB; }
  #agThumbs{ display:flex; gap:6px; padding:0 14px; } #agThumbs span{ position:relative; } #agThumbs img, #agThumbs b{ height:46px; border-radius:7px; border:1px solid #e3e7ee; display:block; }
  #agThumbs b{ display:grid; place-items:center; width:46px; font:700 10px Inter; color:#6b7280; background:#f4f6fa; }
  .ag-in{ display:flex; gap:7px; align-items:flex-end; padding:10px 12px 12px; border-top:1px solid #eef0f4; }
  .ag-in textarea{ flex:1; resize:none; border:1px solid #dfe3eb; border-radius:12px; padding:9px 11px; font:500 13.5px Inter,Arial; line-height:1.4; max-height:130px; outline:none; }
  .ag-in textarea:focus{ border-color:#284180; box-shadow:0 0 0 3px rgba(40,65,128,.12); }
  .ag-in button{ width:38px; height:38px; flex:none; border-radius:11px; border:1px solid #e3e7ee; background:#fff; color:#284180; font:700 16px Inter; cursor:pointer; display:grid; place-items:center; }
  .ag-in button.send{ background:#284180; border-color:#284180; color:#fff; } .ag-in button:disabled{ opacity:.45; cursor:default; }
  .ag-in button.mic.on{ background:#E71C24; border-color:#E71C24; color:#fff; }
  #agViews{ display:inline-flex; background:#eceff4; border:1px solid var(--line); border-radius:10px; padding:3px; margin-left:8px; }
  #agViews button{ border:none; background:none; padding:5px 12px; font:700 12px Inter,Arial; color:#6b7280; border-radius:7px; cursor:pointer; }
  #agViews button:hover{ color:#284180; } #agViews button.on{ background:#fff; color:#284180; box-shadow:0 1px 2px rgba(20,30,60,.08); }
  .ag-bar{ display:flex; gap:6px; flex-wrap:wrap; padding:8px 12px 0; border-top:1px solid #eef0f4; }
  .ag-bar button{ border:1px solid #e3e7ee; background:#fff; color:#4a4f59; border-radius:100px; padding:5px 11px; font:700 11.5px Inter,Arial; cursor:pointer; }
  .ag-bar button:hover{ background:#EAF4FB; color:#284180; border-color:#cfdcf1; } .ag-bar button.stop{ background:#E71C24; border-color:#E71C24; color:#fff; } .ag-bar button:disabled{ opacity:.4; cursor:default; }
  .ag-in{ border-top:none !important; }
  #agLog .tags{ display:flex; gap:5px; flex-wrap:wrap; margin-top:7px; }
  #agLog .tag{ font:700 10px Inter,Arial; letter-spacing:.02em; border-radius:100px; padding:2px 8px; background:#f1f3f7; color:#6b7280; }
  #agLog .tag.ai{ background:#EAF4FB; color:#284180; } #agLog .tag.rules{ background:#e8f5ee; color:#1a7a4d; } #agLog .tag.money{ background:#fff4e5; color:#9a5b00; }
  #agLog .card{ align-self:stretch; background:#fff; border:1px solid #e3e8f2; border-radius:13px; padding:11px 12px; font-size:12.5px; }
  #agLog .card .ch{ display:flex; justify-content:space-between; align-items:baseline; gap:8px; margin-bottom:8px; } #agLog .card .ch b{ color:#284180; font-size:13px; } #agLog .card .ch span{ color:#8a8f96; font-size:11px; text-align:right; }
  #agLog .card .kf{ display:flex; gap:5px; flex-wrap:wrap; margin-bottom:8px; } #agLog .card .kf button{ border:1px solid #e3e7ee; background:#fff; border-radius:100px; padding:3px 9px; font:700 11px Inter,Arial; color:#4a4f59; cursor:pointer; } #agLog .card .kf button.on{ background:#284180; border-color:#284180; color:#fff; }
  #agLog .card .grid{ display:grid; grid-template-columns:1fr 1fr; gap:8px; }
  #agLog .card .tile{ border:1px solid #eef0f4; border-radius:10px; padding:7px; display:flex; flex-direction:column; gap:2px; }
  #agLog .card .pic{ height:86px; border-radius:8px; background:#f4f2ee; display:grid; place-items:center; overflow:hidden; margin-bottom:4px; }
  #agLog .card .pic img{ max-width:100%; max-height:100%; object-fit:contain; margin:0; } #agLog .card .pic svg{ width:100%; height:100%; } #agLog .card .sw{ display:block; width:100%; height:100%; background:#e6e2da; }
  #agLog .card .tile b{ font-size:11.5px; line-height:1.3; } #agLog .card small{ display:block; color:#8a8f96; font-size:10.5px; line-height:1.35; } #agLog .card small.pr{ color:#1b2230; font-weight:700; }
  #agLog .card .tb{ display:flex; gap:5px; margin-top:6px; } #agLog .card .tb button{ flex:1; border:1px solid #dfe5f0; background:#fff; color:#284180; border-radius:8px; padding:4px 6px; font:700 11px Inter,Arial; cursor:pointer; } #agLog .card .tb button:hover{ background:#EAF4FB; }
  #agLog .card .more{ margin-top:8px; width:100%; border:1px dashed #cfd6e3; background:#fbfcfe; border-radius:8px; padding:6px; font:700 11.5px Inter,Arial; color:#284180; cursor:pointer; }
  #agLog .card .none{ color:#4a4f59; line-height:1.5; }
  #agLog .card .det{ display:flex; gap:10px; } #agLog .card .det .pic{ width:110px; flex:none; }
  #agLog .card .iss{ display:flex; gap:8px; padding:7px 0; border-top:1px solid #f0f2f6; } #agLog .card .iss .k{ flex:none; font:800 9.5px Inter,Arial; text-transform:uppercase; letter-spacing:.04em; border-radius:6px; padding:3px 6px; height:fit-content; }
  #agLog .card .iss.must .k{ background:#fdecec; color:#c4171e; } #agLog .card .iss.good .k{ background:#fff4e5; color:#9a5b00; } #agLog .card .iss.agreed .k{ background:#f1f3f7; color:#6b7280; } #agLog .card .iss small.fx{ color:#1a7a4d; }
  #agLog .card .ln{ margin-bottom:6px; } #agLog .card .rows.br div{ display:grid; grid-template-columns:92px 1fr; gap:8px; } #agLog .card .rows.br span{ color:#8a8f96; } #agLog .card .rows.br b{ font-weight:600; } #agLog .card .rows div{ display:flex; justify-content:space-between; padding:2px 0; border-bottom:1px solid #f4f5f8; }
  #agLog .rv{ align-self:flex-start; border:1px solid #e3e7ee; background:#fff; border-radius:100px; padding:5px 11px; font:700 11.5px Inter,Arial; cursor:pointer; }
  #agLog .rv.ok{ color:#1a7a4d; border-color:#cde9d9; } #agLog .rv.warn{ color:#9a5b00; border-color:#f3dfb8; } #agLog .rv.bad{ color:#c4171e; border-color:#f6d3d3; background:#fff7f7; }
  #agFlow{ display:flex; gap:4px; padding:8px 10px; border-bottom:1px solid #eef0f4; background:#fff; overflow-x:auto; scrollbar-width:none; }
  #agFlow button{ flex:1 0 auto; display:flex; gap:6px; align-items:center; border:1px solid #eef0f4; background:#fbfcfe; border-radius:9px; padding:5px 7px; cursor:pointer; text-align:left; font-family:Inter,Arial,sans-serif; }
  #agFlow button i{ font-style:normal; width:17px; height:17px; border-radius:50%; background:#e7ebf2; color:#6b7280; font:800 10px Inter; display:grid; place-items:center; flex:none; }
  #agFlow button b{ display:block; font-size:11px; color:#1b2230; } #agFlow button small{ display:block; font-size:10px; color:#8a8f96; white-space:nowrap; }
  #agFlow button.ok i{ background:#1a7a4d; color:#fff; } #agFlow button.warn small{ color:#9a5b00; } #agFlow button.bad small{ color:#c4171e; } #agFlow button.bad i{ background:#c4171e; color:#fff; }
  #agFlow button.next{ border-color:#284180; background:#EAF4FB; } #agFlow button:hover{ border-color:#cfdcf1; }
  .ag-chips{ display:flex; gap:6px; padding:8px 12px 0; overflow-x:auto; border-top:1px solid #eef0f4; scrollbar-width:thin; }
  .ag-chips button{ flex:none; border:1px solid #dfe5f0; background:#fff; color:#284180; border-radius:100px; padding:5px 11px; font:700 11.5px Inter,Arial; cursor:pointer; white-space:nowrap; }
  .ag-chips button:hover{ background:#EAF4FB; }
  .ag-bar{ border-top:none !important; align-items:center; } .ag-bar .hint{ font-size:11px; color:#8a8f96; margin-left:auto; }
  #agLog .card .tb button:disabled{ opacity:.45; cursor:default; }
  #agLog .card .sh2{ font:800 10.5px Inter,Arial; text-transform:uppercase; letter-spacing:.05em; color:#8a8f96; margin:10px 0 4px; } #agLog .card .sh2 small{ display:inline; text-transform:none; letter-spacing:0; font-weight:600; }
  #agLog .card .pq{ display:flex; justify-content:space-between; align-items:center; gap:8px; padding:5px 0; border-top:1px solid #f0f2f6; } #agLog .card .pq b{ font-size:12px; font-weight:600; }
  #agLog .card .pq-s{ display:inline-flex; background:#eceff4; border-radius:8px; padding:2px; flex:none; } #agLog .card .pq-s button{ border:none; background:none; border-radius:6px; padding:3px 8px; font:700 10.5px Inter,Arial; color:#6b7280; cursor:pointer; }
  #agLog .card .pq-s button.on{ background:#fff; color:#284180; box-shadow:0 1px 2px rgba(20,30,60,.1); } #agLog .card .pq-s button:disabled{ opacity:.5; cursor:default; }
  #agSpeak{ border:1px solid #e3e7ee; background:#fff; border-radius:9px; padding:5px 9px; font:700 11.5px Inter,Arial; color:#6b7280; cursor:pointer; white-space:nowrap; } #agSpeak.on{ color:#284180; border-color:#c9d6ee; background:#EAF4FB; }`;

  let log, input, sendBtn, micBtn;
  function mount(){
    const st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);
    document.body.classList.add('sc-agent');
    const top=document.querySelector('.ed-top'), info=document.createElement('div'); info.id='agTop';
    info.innerHTML=`<button class="h" id="agHome" title="Projects: open another home">No home open ▾</button><span id="agViews" role="group" aria-label="View">${[['plan','Plan'],['3d','3D'],['walk','Walk'],['quotation','Quote'],['compare','Options']].map(([v,n])=>`<button data-v="${v}">${n}</button>`).join('')}</span><span class="pay" id="agPays"></span><button id="agSpeak" title="Read my replies aloud">Read aloud</button>`;
    top.appendChild(info);
    const pane=document.createElement('aside'); pane.id='agPane';
    pane.innerHTML=`<nav id="agFlow" aria-label="The flow">${FLOW.map(([k,n],i)=>`<button data-f="${k}"><i>${i+1}</i><span><b>${n}</b><small>…</small></span></button>`).join('')}</nav>
      <div id="agLog" aria-live="polite"></div><div id="agThumbs"></div>
      <div class="ag-chips" aria-label="Load from the catalogue">${CHIPS.map(([n],i)=>`<button data-c="${i}">${n}</button>`).join('')}</div>
      <div class="ag-bar"><button data-b="undo" title="Undo the last change to the design">Undo</button><button data-b="new" title="Start a new conversation on this home">New conversation</button><button data-b="stop" class="stop" hidden title="Stop what the AI is doing">Stop</button><span class="hint">Talk to change the design; the steps above do the rest</span></div>
      <div class="ag-in"><button class="att" title="Send a photo or floor plan" aria-label="Send a photo or floor plan">+</button>
        <textarea rows="1" placeholder="Talk to SpaceCraft…"></textarea>
        <button class="mic" title="Speak" aria-label="Speak">🎤</button><button class="send" title="Send" aria-label="Send">↑</button>
        <input type="file" accept="image/*,application/pdf" multiple hidden></div>`;
    const main=document.querySelector('.ed-main'); main.insertBefore(pane, main.firstChild);
    log=pane.querySelector('#agLog'); input=pane.querySelector('textarea'); sendBtn=pane.querySelector('.send'); micBtn=pane.querySelector('.mic');
    const file=pane.querySelector('input[type=file]');
    pane.querySelector('.att').onclick=()=>file.click();
    file.onchange=()=>{ [...file.files].forEach(attach); file.value=''; };
    const grow=()=>{ input.style.height='auto'; input.style.height=Math.min(130, input.scrollHeight)+'px'; };
    input.addEventListener('input', grow);
    input.addEventListener('keydown', e=>{ e.stopPropagation(); if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); go(); } });
    input.addEventListener('paste', e=>{ const fs=[...(e.clipboardData && e.clipboardData.files || [])]; if(fs.length){ e.preventDefault(); fs.forEach(attach); } });
    pane.addEventListener('dragover', e=>e.preventDefault());
    pane.addEventListener('drop', e=>{ e.preventDefault(); [...e.dataTransfer.files].forEach(attach); });
    sendBtn.onclick=go;
    function go(){ const v=input.value; if(S.busy) return; input.value=''; grow(); send(v); }
    S.go=go;
    const sp=document.getElementById('agSpeak');
    try{ S.speak=localStorage.getItem('sc4.speak')==='1'; }catch(e){}
    sp.classList.toggle('on', S.speak);
    sp.onclick=()=>{ S.speak=!S.speak; sp.classList.toggle('on', S.speak); if(!S.speak && window.speechSynthesis) speechSynthesis.cancel(); try{ localStorage.setItem('sc4.speak', S.speak?'1':'0'); }catch(e){} };
    voice();
    log.addEventListener('click', e=>{ const c=e.target.closest('.chip'); if(c && !S.busy) send(c.dataset.say || c.textContent); });
    document.getElementById('agHome').addEventListener('click', ()=>{ if(!S.busy) openProjects(); });
    document.getElementById('agViews').addEventListener('click', e=>{ const b=e.target.closest('button'); if(b && !S.busy) viewTo(b.dataset.v, null, false); });
    pane.querySelector('.ag-bar').addEventListener('click', e=>{ const b=e.target.closest('button'); if(!b) return; const k=b.dataset.b;
      if(k==='stop'){ S.stop=true; if(S.abort) S.abort.abort(); return; }
      if(S.busy) return;
      if(k==='undo') undo(false);
      if(k==='new') newConversation(); });
    pane.querySelector('#agFlow').addEventListener('click', e=>{ const b=e.target.closest('button[data-f]'); if(b && !S.busy) step(b.dataset.f); });
    pane.querySelector('.ag-chips').addEventListener('click', e=>{ const b=e.target.closest('button[data-c]'); if(!b || S.busy) return; const [n, f]=CHIPS[+b.dataset.c];
      if(f==='browse'){ browseCard(); return; }
      const r=catalogue(f.q||'', f); catalogueCard(n, Object.assign(r, { U:{ chips:[{ label:n }] } })); ctx(`the designer opened the catalogue: ${n}.`); });
    greet();
    setTimeout(()=>{ window.dispatchEvent(new Event('resize')); paintViews('plan'); }, 50);
    // v3 opens its start screen on load: here the conversation is the start
    const until=Date.now()+4000, t=setInterval(()=>{ if(document.getElementById('scHub')) SCHomes.close(); if(Date.now()>until) clearInterval(t); }, 100);
    setInterval(paintHome, 2000); document.addEventListener('sc:home', ()=>setTimeout(paintHome, 50));
  }
  /* ---------------- one flow, by clicks: project, brief, plan, design, rules, quote, lock and send ---------------- */
  // PD, 15 Oct 2026: "only the design changes are made through conversation"; the flow is clicks, each step showing where it stands.
  const FLOW=[['project','Project'],['brief','Brief'],['plan','Plan'],['design','Design'],['rules','Rules'],['quote','Quote'],['close','Lock & send']];
  const CHIPS=[['Kitchen units',{ room:'Kitchen', kind:'unit' }],['Wardrobes',{ q:'wardrobe', kind:'unit' }],['Beds',{ q:'bed', kind:'furniture' }],['Sofas',{ q:'sofa' }],
    ['TV units',{ q:'tv', kind:'unit' }],['Dining',{ q:'dining' }],['Storage',{ room:'Living', kind:'unit' }],['Kitchen looks',{ room:'Kitchen', kind:'style' }],
    ['Wardrobe looks',{ room:'Bedroom', kind:'style' }],['TV unit looks',{ room:'Living', kind:'style' }],['Bathroom',{ room:'Bathroom' }],['Appliances',{ kind:'appliance' }],
    ['Paint and wallpaper',{ kind:'surface' }],['Decor',{ kind:'prop' }],['Everything…','browse']];
  let flowSig='', flowReview=null;
  function flowState(){
    const h=T.home(), c=(typeof currentCustomer!=='undefined' && currentCustomer)||null, sg=(c && c.signals)||{};
    const ps=(window.PLAN_STATE||{}).status, sig=[h.units, h.customer_pays, h.rooms].join('|');
    if(sig!==flowSig){ flowSig=sig; try{ flowReview=h.units ? SCRules.review() : null; }catch(e){ flowReview=null; } }
    const briefOk=!!(sg.budgetPeak && ((c.salesCall||{}).occupants || (sg.mustHaves||[]).length));
    const L=window.SCLock && SCLock.locked() ? SCLock.current() : null;
    return {
      project:h.open ? { ok:true, t:h.id } : { t:'Pick one', next:true },
      brief:!h.open ? { t:'—' } : briefOk ? { ok:true, t:'₹'+(sg.budgetPeak/1e5).toFixed(1)+'L' } : { t:'Missing', warn:true, next:true },
      plan:!h.open ? { t:'—' } : !h.rooms ? { t:'None', warn:true, next:true } : ps==='final' ? { ok:true, t:'Final' } : { t:'Draft', warn:true, next:true },
      design:!h.rooms ? { t:'—' } : h.units ? { ok:true, t:h.units+' units' } : { t:'Design it', next:ps==='final' },
      rules:!h.units ? { t:'—' } : !flowReview ? { t:'Check' } : flowReview.must ? { t:flowReview.must+' to fix', bad:true, next:true } : { ok:true, t:flowReview.good ? flowReview.good+' to look at' : 'All hold' },
      quote:!h.units ? { t:'—' } : { ok:!!(flowReview && !flowReview.must), t:h.customer_pays || '—' },
      close:!h.units ? { t:'—' } : L ? { ok:true, t:'v'+L.version+' locked' } : { t:'Not locked' } };
  }
  function paintFlow(){
    const st=flowState(), el=document.getElementById('agFlow'); if(!el) return;
    el.querySelectorAll('button[data-f]').forEach(b=>{ const x=st[b.dataset.f]; b.className=x.ok ? 'ok' : x.bad ? 'bad' : x.warn ? 'warn' : ''; if(x.next && !el.querySelector('.next')) b.classList.add('next'); b.querySelector('small').textContent=x.t; b.querySelector('i').textContent=x.ok ? '✓' : String(FLOW.findIndex(f=>f[0]===b.dataset.f)+1); });
  }
  async function step(k){
    const h=T.home();
    if(k==='project') return openProjects();
    if(!h.open){ rulesSay('Pick a project first.'); return openProjects(); }
    if(k==='brief') return briefCard();
    if(k==='plan') return planCard();
    if(k==='design') return designCard();
    if(k==='rules') return reviewCard(true);
    if(k==='quote'){ quoteCard(); return; }
    if(k==='close') return closeCard();
  }
  async function planCard(){
    await viewTo('plan', null, false);
    const r=await T.run('check_plan', {}), d=card();
    if(r.error){ d.innerHTML=`<div class="ch"><b>Plan</b><span>none yet</span></div><div class="none">${esc(r.error)} Send the floor plan in the chat, or pick a confirmed plan.</div><div class="tb"><button data-plans>Confirmed plans</button></div>`; }
    else { const bad=(r.checks||[]).filter(c=>c.level==='blocks'), warn=(r.checks||[]).filter(c=>c.level==='warning');
      d.innerHTML=`<div class="ch"><b>Plan · ${esc(r.home.plan)}</b><span>${r.rooms.length} rooms${(window.SC_PLAN||{}).id ? ' · confirmed plan v'+SC_PLAN.version : ''}</span></div>`
        +bad.map(c=>`<div class="iss must"><span class="k">blocks</span><div><small>${esc(c.text)}</small></div></div>`).join('')
        +warn.map(c=>`<div class="iss good"><span class="k">warning</span><div><small>${esc(c.text)}</small></div></div>`).join('')
        +(bad.length || warn.length ? '' : '<div class="none">Every room named and typed, a main door, a way into every room, no overlaps.</div>')
        +`<div class="none" style="margin-top:6px">To change a room, say it: "the strip by the master is its lobby", "split the kitchen off the living".</div><div class="tb"><button data-plans>Use another confirmed plan</button></div>`; }
    d.addEventListener('click', e=>{ if(e.target.closest('[data-plans]')) plansCard(); });
    tags(d, ['Rules']);
  }
  // Design: lay the home out from the brief (the engine, no AI); with a design already, show it or design again
  async function designCard(){
    const h=T.home(), d=card();
    if(h.units){
      d.innerHTML=`<div class="ch"><b>Design · ${esc(h.option||'')}</b><span>${h.units} units · ${esc(h.customer_pays||'')}</span></div><div class="tb"><button data-v="3d">Show in 3D</button><button data-v="walk">Walk through</button><button data-again>Design again</button></div>`;
      d.addEventListener('click', e=>{ const b=e.target.closest('button'); if(!b) return; if(b.dataset.v) viewTo(b.dataset.v, null, false);
        if(b.hasAttribute('data-again')){ b.outerHTML='<span class="none">This replaces the design on screen (the plan, brief and other options stay). </span><button data-yes>Design again</button><button data-no>Keep it</button>'; }
        if(b.hasAttribute('data-yes')) runDesign(); if(b.hasAttribute('data-no')) d.remove(); });
      tags(d, ['Rules']); return; }
    d.remove(); return runDesign();
  }
  async function runDesign(){
    S.busy=true; paintBusy();
    const r=await runRule('design_home', {}); S.busy=false; paintBusy(); paintHome();
    if(r.error){ rulesSay(r.error); return; }
    const d=card(), q=r.quote||{}, f=r.budget_fit;
    d.innerHTML=`<div class="ch"><b>Designed · ${r.home.units} units</b><span>${esc(q.customer_pays||'')}${q.budget ? ' · budget '+esc(q.budget) : ''}</span></div>`
      +`<div class="rows">${Object.entries(r.units_by_room||{}).map(([k,v])=>`<div><span>${esc(k)}</span><span>${v} units</span></div>`).join('')}</div>`
      +(f ? `<div class="none" style="margin-top:6px">${f.within_budget ? `Fitted to the ${esc(f.budget)} budget: the first cut came to ${esc(f.first_cut_was)}, now ${esc(f.now)}.` : `Even at its leanest this brief comes to ${esc(f.now)}, ${esc(f.over_by||'')} over the ${esc(f.budget)} budget.`}${(f.changes||[]).length ? ' To fit: '+esc(f.changes.join('; '))+'.' : ''}</div>` : '')
      +`<div class="tb"><button data-v="3d">Show in 3D</button><button data-rules>Rules check</button><button data-quote>Quote</button></div>`;
    d.addEventListener('click', e=>{ const b=e.target.closest('button'); if(!b) return; if(b.dataset.v) viewTo(b.dataset.v, null, false); if(b.hasAttribute('data-rules')) reviewCard(true); if(b.hasAttribute('data-quote')) quoteCard(); });
    tags(d, ['Rules']); ctx(`the designer designed the home: ${r.home.units} units, customer pays ${q.customer_pays}.`); reviewChip(); paintFlow();
  }
  // Lock and send: only by the designer's click, each asked once in the card (the AI has no tool for either)
  function closeCard(){
    const L=window.SCLock && SCLock.locked() ? SCLock.current() : null, h=T.home(), d=card(), rv=flowReview;
    const roster=!!(window.SC_PROJECT && SC_PROJECT.rosterId);
    if(!L){
      d.innerHTML=`<div class="ch"><b>Lock the quotation</b><span>${esc(h.customer_pays||'')}</span></div><div class="none">Locking freezes this design as the next numbered version and makes its BOM and cut list. ${rv && rv.must ? `<b style="color:#c4171e">${rv.must} must-have rule${rv.must>1?'s are':' is'} not met: fix ${rv.must>1?'them':'it'} first.</b>` : ''}</div><div class="tb"><button data-lock ${rv && rv.must ? 'disabled' : ''}>Lock it</button><button data-rules>Rules check</button></div>`;
    } else {
      d.innerHTML=`<div class="ch"><b>Quotation v${L.version} is locked</b><span>${esc(h.customer_pays||'')}</span></div><div class="none">${roster ? `Send it to ${esc(SC_PROJECT.rosterId)}'s Homebook home: the design, the quote (marked as the one), the BOM and cut list, and the plan drawing.` : 'This home is not in Homebook, so there is nowhere to send it.'}</div><div class="tb">${roster ? '<button data-send>Send to Homebook</button>' : ''}<button data-bom>BOM and cut list</button><button data-unlock>Unlock</button></div>`;
    }
    d.addEventListener('click', async e=>{ const b=e.target.closest('button'); if(!b || b.disabled || S.busy) return;
      if(b.hasAttribute('data-rules')) return reviewCard(true);
      if(b.hasAttribute('data-bom')) return viewTo('bom', null, false);
      S.busy=true; paintBusy(); let r;
      if(b.hasAttribute('data-lock')) r=await runRule('lock_quote', {});
      if(b.hasAttribute('data-send')) r=await runRule('send_to_roster', {});
      if(b.hasAttribute('data-unlock')) r=await runRule('unlock_quote', {});
      S.busy=false; paintBusy(); paintHome();
      rulesSay(r.error ? r.error : b.hasAttribute('data-lock') ? `Locked as version ${r.version}. Its BOM and cut list are ready.` : b.hasAttribute('data-send') ? 'Sent to Homebook.' : 'Unlocked: the design can change; the next lock is a new version.');
      ctx(b.hasAttribute('data-lock') ? 'the designer locked the quotation.' : b.hasAttribute('data-send') ? 'the designer sent the locked quotation to Homebook.' : 'the designer unlocked the quotation.'); });
    tags(d, ['Rules']);
  }

  function greet(){
    say('agent', 'Hi, I\'m SpaceCraft. Pick a project to open, or tell me about a new one: send the floor plan, or name one of our plans. I\'ll read the brief and take it from there.');
    const d=document.createElement('div'); d.className='card recent'; d.innerHTML='<div class="ch"><b>Your projects</b><span>loading…</span></div>'; log.appendChild(d);
    T.projects().then(p=>{
      const rows=p.roster.slice().sort((a,b)=>(b.saved||'').localeCompare(a.saved||'')).slice(0, 4).map(x=>projRow(x, 'roster')).join('') || (p.rosterError ? `<div class="none">${esc(p.rosterError)}</div>` : '');
      d.innerHTML=`<div class="ch"><b>Your projects</b><span>${p.roster.length} in Homebook · ${p.saved.length} saved · ${p.plans.length} plans</span></div>${rows}<div class="tb"><button data-all>All projects</button><button data-new>New customer</button></div>`;
    });
    d.addEventListener('click', e=>{ const r=e.target.closest('[data-open]'); if(r){ openProject(r.dataset.open); return; }
      const b=e.target.closest('button'); if(!b) return; if(b.hasAttribute('data-all')) openProjects(); if(b.hasAttribute('data-new')) newCustomer(); });
  }
  // a project as a row: who, the home, where it stands; one click opens it
  function projRow(x, kind){
    const sub=kind==='plan' ? [x.bhk, x.about].filter(Boolean).join(' · ') : [x.config || x.bhk, x.showroom || x.home, x.city].filter(Boolean).join(' · ');
    const tag=kind==='plan' ? `starts at ₹${x.starting_budget_lakh}L` : x.designed ? (x.customer_pays || 'designed') : kind==='roster' ? 'not designed yet' : 'no design';
    return `<button class="proj" data-open="${esc(x.id)}"><span class="pn"><b>${esc(x.name || x.id)}</b>${x.name && x.name!==x.id ? `<i>${esc(x.id)}</i>` : ''}</span><span class="ps">${esc(sub)}</span><span class="pt">${x.status ? `<em>${esc(x.status)}</em>` : ''}<em class="${x.designed ? 'd' : ''}">${esc(tag)}</em></span></button>`;
  }
  // the Projects picker: Homebook's open projects, homes saved here, plans to start from; searchable, one click to open
  async function openProjects(){
    let el=document.getElementById('agProj'); if(el){ el.remove(); return; }
    el=document.createElement('div'); el.id='agProj';
    el.innerHTML=`<div class="ph"><b>Projects</b><input placeholder="Search by name, ID, project, status…" aria-label="Search projects"><button class="x" aria-label="Close">✕</button></div><div class="pl"><div class="none">Loading…</div></div>`;
    document.getElementById('agPane').appendChild(el);
    const inp=el.querySelector('input'), list=el.querySelector('.pl'); el.querySelector('.x').onclick=()=>el.remove();
    inp.addEventListener('keydown', e=>{ e.stopPropagation(); if(e.key==='Escape') el.remove(); if(e.key==='Enter'){ const f=list.querySelector('[data-open]'); if(f) f.click(); } });
    const p=await T.projects();
    const paint=()=>{ const q=inp.value.trim().toLowerCase(), hit=x=>!q || JSON.stringify(x).toLowerCase().includes(q);
      const sec=(title, rows, kind, empty)=>`<div class="sh">${title}</div>`+(rows.filter(hit).map(x=>projRow(x, kind)).join('') || `<div class="none">${empty}</div>`);
      list.innerHTML=sec('Open in Homebook', p.roster, 'roster', p.rosterError || 'None match.')+sec('Saved in SpaceCraft', p.saved, 'saved', 'None match.')+sec('Start from a plan', p.plans, 'plan', 'None match.')
        +`<button class="newc">+ New customer</button>`; };
    inp.addEventListener('input', paint); paint(); setTimeout(()=>inp.focus(), 30);
    list.addEventListener('click', e=>{ const r=e.target.closest('[data-open]'); if(r){ el.remove(); openProject(r.dataset.open); return; } if(e.target.closest('.newc')){ el.remove(); newCustomer(); } });
  }
  // open a project, then let the AI read the brief and say who this is, where it stands and what it suggests
  async function openProject(id){
    if(S.busy) return;
    S.busy=true; paintBusy(); bubble('you', 'Open '+id);
    const r=await runRule('open_home', { id }); if(!r.error) await T.run('show', { view:'plan' }); S.busy=false; paintBusy(); paintHome(); paintViews('plan');
    if(r.error){ rulesSay(`Couldn't open ${id}: ${r.error}`); return; }
    await ai(`(The designer opened ${id} from Projects.) Greet them: in two or three short sentences, who this customer is and what they want (from the brief), where the design stands, and the one thing you suggest doing next. Don't change anything yet.`, [], { quiet:true });
  }
  function newCustomer(){ ai('(The designer wants to start a home for a new customer.) In one short message, ask for the customer\'s name and their floor plan (a photo or PDF), or which of our confirmed plans to use.', [], { quiet:true }); }
  function bubble(who, text, att){
    const d=document.createElement('div'); d.className='m '+who;
    if(who==='agent') d.innerHTML=md(text||''); else d.textContent=text || (att && att.length ? '' : '…');
    (att||[]).forEach(a=>{ if(a.thumb){ const i=document.createElement('img'); i.src=a.thumb; d.appendChild(i); } else { const b=document.createElement('div'); b.textContent='📄 '+a.name; d.appendChild(b); } });
    log.appendChild(d); log.scrollTop=log.scrollHeight; return d;
  }
  function say(who, text){ const d=bubble(who, text); if(who==='agent') speak(text); return d; }
  function note(text){ const d=document.createElement('div'); d.className='act'; d.innerHTML=`<i>·</i><span>${esc(text)}</span>`; log.appendChild(d); log.scrollTop=log.scrollHeight; }
  function activity(text){ const d=document.createElement('div'); d.className='act run'; d.innerHTML=`<i>●</i><span>${esc(text)}…</span>`; log.appendChild(d); log.scrollTop=log.scrollHeight; return d; }
  function activityDone(d, out){
    const why=out && (out.error || (out.applied===false && ((out.steps||[]).filter(s=>!s.ok).map(s=>s.why_not).join('; ') || out.reason)));
    d.classList.remove('run'); if(why) d.classList.add('bad');
    d.querySelector('i').textContent=why ? '!' : '✓'; const s=d.querySelector('span'); s.textContent=s.textContent.replace(/…$/, '')+(why ? ': '+why : '');
  }
  // replies may carry a little markdown: bold and bullet lines read as such, nothing else is interpreted
  const md=t=>esc(t).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/^[-•] /gm, '• ');
  function paintThumbs(){ const el=document.getElementById('agThumbs'); if(!el) return; el.innerHTML=S.pending.map(a=>`<span>${a.thumb ? `<img src="${a.thumb}" alt="">` : `<b>PDF</b>`}</span>`).join(''); }
  function paintBusy(){ if(sendBtn) sendBtn.disabled=S.busy; if(input) input.placeholder=S.busy ? 'Working…' : 'Talk to SpaceCraft…';
    const bar=document.querySelector('#agPane .ag-bar'); if(!bar) return; bar.querySelectorAll('button').forEach(b=>{ if(b.dataset.b==='stop') b.hidden=!(S.busy && S.abort); else b.disabled=S.busy; }); }
  function paintViews(v){ document.querySelectorAll('#agViews button').forEach(b=>b.classList.toggle('on', b.dataset.v===v)); }
  // a new conversation on the same home: the AI starts fresh; the home, its design and its saved state stay
  function newConversation(){ S.history=[]; S.system=null; S.ctx=[]; log.innerHTML=''; const h=T.home();
    if(h.open){ say('agent', `New conversation on ${h.id}${h.name && h.name!==h.id ? ' ('+h.name+')' : ''}. ${h.units ? `It has a design: ${h.units} units, the customer pays ${h.customer_pays}.` : 'No design yet.'} What would you like to do?`); suggest(['Check rules', 'Show the plan', 'What does the customer pay', 'Help']); }
    else greet(); }
  function suggest(list){ const d=document.createElement('div'); d.className='chips'; d.innerHTML=list.map(x=>`<button class="chip">${esc(x)}</button>`).join(''); log.appendChild(d); log.scrollTop=log.scrollHeight; }
  // browse the catalogue by room, for when the designer doesn't know what to ask for
  function browseCard(){ const d=card(); d.innerHTML=`<div class="ch"><b>Browse the catalogue</b><span>${SCFinder.index().filter(e=>e.status!=='gone' && e.status!=='fixed').length} items</span></div><div class="kf">${ROOMS.map(x=>`<button data-room="${x}">${x}</button>`).join('')}</div><div class="none">Or ask: "what are my wardrobe options", "sofas under 50k", "two-tone kitchens".</div>`;
    d.addEventListener('click', e=>{ const b=e.target.closest('button[data-room]'); if(!b) return; const r=catalogue('', { room:b.dataset.room }); catalogueCard(b.dataset.room, Object.assign(r, { U:{ chips:[{ label:b.dataset.room }] } })); ctx(`the designer browsed the ${b.dataset.room} catalogue.`); });
    tags(d, ['Rules']); }
  function paintHome(){
    try{ paintFlow(); }catch(e){}
    const h=T.home(), a=document.getElementById('agHome'), p=document.getElementById('agPays'); if(!a) return;
    a.textContent=(h.open ? [h.id, h.name && h.name!==h.id ? h.name : null, h.option && h.units ? h.option.replace(/:.*$/, '') : null, h.locked ? 'locked' : null].filter(Boolean).join(' · ') : 'Open a project')+' ▾';
    p.innerHTML=h.customer_pays ? `<small>Customer pays</small>${esc(h.customer_pays)}` : '';
  }

  /* ---------------- voice: speech in (the browser's recognition) and replies read aloud ---------------- */
  function speak(text){
    if(!S.speak || !window.speechSynthesis) return;
    const u=new SpeechSynthesisUtterance(String(text).replace(/₹/g, 'rupees ')); u.lang='en-IN';
    const v=speechSynthesis.getVoices().find(x=>/en-IN/i.test(x.lang)); if(v) u.voice=v;
    speechSynthesis.speak(u);
  }
  function voice(){
    const SR=window.SpeechRecognition || window.webkitSpeechRecognition;
    if(!SR){ micBtn.style.display='none'; return; }
    let rec=null, on=false;
    micBtn.onclick=()=>{
      if(on){ rec.stop(); return; }
      if(window.speechSynthesis) speechSynthesis.cancel();
      rec=new SR(); rec.lang='en-IN'; rec.interimResults=true; rec.continuous=false;
      const before=input.value ? input.value+' ' : '';
      rec.onresult=e=>{ input.value=before+[...e.results].map(r=>r[0].transcript).join(' '); };
      rec.onend=()=>{ on=false; micBtn.classList.remove('on'); if(input.value.trim()) S.go(); };
      rec.onerror=e=>{ on=false; micBtn.classList.remove('on'); if(e.error==='not-allowed') say('agent', 'I can\'t hear you: the browser hasn\'t allowed the microphone.'); };
      on=true; micBtn.classList.add('on'); rec.start();
    };
  }

  window.SCAgent={ send, attach, file:id=>S.files[id] || null, systemPrompt, showCatalogue, route, _state:S };
  if(!CLASSIC) mount();
})();

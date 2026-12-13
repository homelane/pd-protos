/* ===================== SpaceCraft Canvas — "the brain" =====================
   Progressive-intake ontology (sample customers) + persona engine + persona→design
   parameters. Deterministic for the prototype: personas are pre-authored per customer
   (shaped as a live model would emit), the persona->levers mapping is real, tunable logic.
   Loaded after materials.js (uses GRADE_ORDER). Exposes: CUSTOMERS, CUSTOMER_ORDER,
   PERSONAS, deriveParams.
   NOTE: transcripts are illustrative — swap in a real store-visit walkthrough anytime. */

// four archetypes -> design levers (gb = grade bias into GRADE_ORDER economy..signature 0..3)
window.PERSONAS = {
  visionary: {n:'Visionary', gb:3.0, uniqueness:0.90, strict:0.15, speed:0.35, finish:'graphite'},
  saver:     {n:'Saver',     gb:0.5, uniqueness:0.15, strict:0.95, speed:0.50, finish:'oak'},
  analyst:   {n:'Analyst',   gb:1.8, uniqueness:0.50, strict:0.60, speed:0.35, finish:'walnut'},
  sprinter:  {n:'Sprinter',  gb:1.4, uniqueness:0.35, strict:0.55, speed:0.95, finish:'oak'},
};
const _lvl = v => v<0.34 ? 'Low' : v<0.67 ? 'Medium' : 'High';

// ---- no brief yet: the baseline (PD, 20 Oct 2026: "a baseline rule for what happens when there is no brief present,
// but the system still has to do some default work") ----
// A home whose customer has no captured brief is designed on the baseline instead of refused, and the canvas is never
// cleared for want of one. It is the start a temporary home has (js/homes.js openTemp): a starting budget by the plan's
// bedrooms, assumed and said so; the persona mix that budget gives, so the grade and finish follow from it (never white);
// no style words, must-haves or decor services (those come only from a brief). A budget the designer types wins and
// stays; the first meeting's brief replaces the lot. signals.derived is 'baseline' while it is in use.
window.HL_BASELINE_BUDGET = { 1:500000, 2:900000, 3:1200000, 4:1600000, 5:2000000 };
window.HL_PERSONA_FOR_BUDGET = b => b>=2500000 ? { visionary:0.5, analyst:0.3, sprinter:0.2 } : b>=1500000 ? { analyst:0.45, visionary:0.25, sprinter:0.3 }
  : b>=1000000 ? { analyst:0.4, saver:0.4, sprinter:0.2 } : { saver:0.6, analyst:0.3, sprinter:0.1 };
window.HL_BEDROOMS = () => { try{ return layer.find('.room').filter(r=>r.getAttr('rtype')==='bed').length; }catch(e){ return 0; } };
window.HL_ON_BASELINE = c => !!(c && c.signals && c.signals.derived==='baseline');
// fills the baseline in where c has no brief, or brings it up to date (the plan's bedrooms, a budget the designer typed);
// returns true when c is on the baseline. opt: { bedrooms, typed }
window.HL_BASELINE_BRIEF = function(c, opt){
  if(!c || (c.signals && c.persona && !HL_ON_BASELINE(c))) return false;
  opt=opt||{};
  const lakh=n=>'\u20b9'+String(Math.round(n/1e4)/10).replace(/\.0$/,'')+'L', s=c.signals||{};
  const beds=Math.max(1, Math.min(5, opt.bedrooms || HL_BEDROOMS() || 3));
  const own=!HL_ON_BASELINE(c) && s.budgetPeak>0 ? s.budgetPeak : 0;                    // a budget the lead already gave
  let budget, from;
  if(opt.typed>0){ budget=Math.round(opt.typed); from='designer'; }
  else if(s.budgetFrom==='designer' && s.budgetPeak>0){ budget=s.budgetPeak; from='designer'; }
  else if(own){ budget=own; from='lead'; }
  else { budget=HL_BASELINE_BUDGET[beds]; from='assumed'; }
  c.signals=Object.assign({ wants:[], stylePrefs:[], mustHaves:[] }, s, { budgetPeak:budget, budgetFrom:from, derived:'baseline' });
  c.persona=HL_PERSONA_FOR_BUDGET(budget);
  const B=Object.assign({}, c.brief||{});
  B.Budget=[ from==='designer' ? `${lakh(budget)} (set by the designer; no brief captured yet)` : from==='lead' ? (B.Budget && B.Budget.length ? B.Budget[0] : `${lakh(budget)} (what the lead said)`)
    : `${lakh(budget)} (assumed for a ${beds} BHK: no brief captured yet; change it in the panel)` ];
  B.Style=['No brief captured: designed on the baseline, what SpaceCraft does with nothing said yet. The first meeting\'s brief replaces it.'];
  c.brief=B;
  return true;
};

// blend (weighted %) + customer signals -> concrete design parameters
window.deriveParams = function(c){
  const bl=c.persona; let gb=0,u=0,s=0,sp=0,tot=0;
  for(const k in bl){ const w=bl[k], p=window.PERSONAS[k]; if(!p) continue; gb+=p.gb*w; u+=p.uniqueness*w; s+=p.strict*w; sp+=p.speed*w; tot+=w; }
  if(tot){ gb/=tot; u/=tot; s/=tot; sp/=tot; }
  const idx=Math.max(0, Math.min(3, Math.round(gb)));
  const startGrade=c.signals.grade||(window.GRADE_ORDER||['economy','standard','premium','luxe'])[idx];   // explicit grade override wins (e.g. a pre-lam value build)
  // finish: the brief's own wins, else its style words, else the dominant persona's. Never white or ivory (PD, 15 Oct
  // 2026: customers don't want it, and each brief carries its own colours): a white finish in a brief is not followed
  const top=Object.keys(bl).sort((a,b)=>bl[b]-bl[a])[0];
  // words said against a look don't ask for it: "nothing dark", "no gloss"
  const pref=(c.signals.stylePrefs||[]).join(' ').toLowerCase().replace(/\\b(no|not|nothing|never|avoid|without)\\s+(too\\s+|so\\s+)?[a-z-]+/g, ' '), set=['white','acrylic'].includes(c.signals.finish) ? null : c.signals.finish;
  let finish = set || (/dark|dramatic|gloss|graphite|charcoal|black/.test(pref) ? 'graphite' : /green|sage|nature|olive/.test(pref) ? 'sage'
    : /blue|navy|coastal/.test(pref) ? 'blue' : /rich|classic|walnut/.test(pref) ? 'walnut' : /warm|wood|oak/.test(pref) ? 'oak'
    : ((window.PERSONAS[top]||{}).finish || 'oak'));
  const summary = `${window.PERSONAS[top].n}-led (${startGrade} start, ${_lvl(s)} budget discipline)`;
  return { startGrade, gradeBias:+gb.toFixed(2), uniqueness:u, budgetStrictness:s, speed:sp,
           finish, counter:c.signals.counter||'quartz', budgetPeak:c.signals.budgetPeak,
           wants:c.signals.wants||[], top, summary };
};

// Customer content (CUSTOMERS, CUSTOMER_ORDER) → data/personas.js (loaded before this file).
if(window.HLData) HLData.register('personaWeights', {PERSONAS:window.PERSONAS});

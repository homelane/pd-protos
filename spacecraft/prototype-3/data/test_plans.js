/* ===================== data/test_plans.js =====================
   SpaceCraft's test plans (PD, 21 Oct 2026: "have the test plans and their versions of the SC plan created and checked,
   because we need to keep some of those files as test files for anybody, especially for the practise session"). Each is
   a drawing in test-plans/ and its SpaceCraft version: a template (data/templates.js, hand-corrected from the drawing) or
   a plan in the library (../spacecraft-plans, confirmed from the plan reader's trace), with the sample briefs that fit
   it. Anyone can open one, test the plan reader against its drawing (traced/ is the reader's trace), or practise on it.
     status  'checked'     passes the drawn-plan rules and lays a first design (engine/test-plans.mjs, every release)
             'fix'         a known fault (fault): not offered for practice until it is fixed
             'retired'     out of the loop (the homes already on it still open)
             'no-version'  a drawing with no SpaceCraft version yet
     practice  offered by the practice home (js/practice.js), with these briefs
   node "SpaceCraft Alterego/engine/test-plans.mjs" checks every one and writes test-plans/checked.json. */
window.TEST_PLANS = [
  { id:'open-kitchen-3bhk', kind:'template', name:'Open-kitchen 3 BHK', image:'ChatGPT Image Aug 3, 2026, 11_42_20 PM.png', traced:'traced/3-ai-generated-plan-traced.jpg',
    briefs:['mehta','rao','kapoor','reddy'], practice:true, status:'checked' },
  { id:'lakeside-3bhk', kind:'template', name:'Lakeside 3 BHK', image:'WhatsApp Image 2026-04-21 at 23.34.03.jpeg', traced:'traced/4-screenshot-3bhk-traced.jpg',
    briefs:['kapoor','rao','mehta','reddy'], practice:true, status:'checked' },
  { id:'test-2bhk-1180', kind:'template', name:'2 BHK, 1,180 sq ft', image:null, traced:null, note:'Drawn for Homebook test journey 01 (Ben-T-3020000001)',
    briefs:['menon'], practice:true, status:'checked' },
  { id:'test-1bhk-640', kind:'template', name:'1 BHK, 640 sq ft', image:null, traced:null, note:'Drawn for Homebook test journey 04 (Ben-T-3020000004)',
    briefs:['rahul'], practice:true, status:'checked' },
  { id:'compact-2bhk', kind:'template', name:'Compact 2 BHK', image:'vrc1vkt_1759996232_658335101.jpg', traced:'traced/5-small-2bhk-traced.jpg',
    briefs:['menon','sheikh'], practice:false, status:'checked', note:'Tight: its first designs are the gate\'s hardest walkway cases' },
  { id:'type-b3', kind:'template', name:'Type B3 3 BHK (hand-drawn)', image:'3-bhk-1498-sq-ft.jpg', traced:'traced/1-colour-brochure-3bhk-traced.jpg',
    briefs:['kapoor','rao','mehta'], practice:false, status:'checked', note:'Homebook journey 10, the AI Showcase and the website\'s estimates design on it' },
  { id:'plan-chatgpt-image-aug-3-2026-11-42-20-pm-uoocq', kind:'library', name:'3 BHK, new plan (traced, TMP-3BHK-NEW)', image:'ChatGPT Image Aug 3, 2026, 11_42_20 PM.png',
    briefs:['rao'], practice:false, status:'fix', fault:'Its kitchen is typed as a living room, so a design has no kitchen; a 2.9 x 4.1 ft sliver is called Bedroom 1' },
  { id:'plan-whatsapp-image-2026-04-21-at-23-34-03-lbr53', kind:'library', name:'Lakeside (traced)', image:'WhatsApp Image 2026-04-21 at 23.34.03.jpeg',
    briefs:['kapoor'], practice:false, status:'fix', fault:'A 5.5 x 4.1 ft strip is called Bedroom 2 beside the real Bedroom-2; Sit Out 2 is smaller than the plan prints' },
  { id:'plan-type-b3-3bhk-1498sft-gog88', kind:'library', name:'Type B3 (traced, TMP-B3-WING4)', image:'3-bhk-1498-sq-ft.jpg',
    briefs:['rao'], practice:false, status:'retired', fault:'Kept breaking; retired 21 Oct 2026 (PD). The hand-drawn Type B3 stays' },
  { id:null, kind:'drawing', name:'Wonderwall 2 BHK', image:'48991710760279-wonderwall-2-bhk-apartment-in-sarjapur-road-bangalore-17107602035506.jpg', traced:'traced/2-blurry-2bhk-traced.jpg',
    briefs:[], practice:false, status:'no-version', fault:'Blurry: its sizes cannot be read reliably, so it is a test of the plan reader only' },
];

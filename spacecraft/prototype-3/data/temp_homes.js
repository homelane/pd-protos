/* ===================== data/temp_homes.js =====================
   Temporary homes: one ID for each floor plan in SpaceCraft, so any plan can be opened as a home by its ID
   (a SpaceCraft session always opens a home by an ID: a Homebook customer, or one of these). The IDs start TMP-
   and name the plan, so they don't get mixed up with Homebook's customer IDs (Ben-T-…) or with each other.
   The first time an ID is opened, its plan is laid with a temporary customer (budget below, editable in the
   panel); after that it opens as it was left, like any home.
   plan.kind: 'confirmed' = a plan in the plan library (../spacecraft-plans), 'template' = a template home
   (data/templates.js; an edited library version of it is used when there is one).
   The older hand-drawn Type B3 template is left out. TMP-B3-WING4 (that plan traced from the brochure) is retired (PD,
   21 Oct 2026: "This plan is completely and often broken"); the library keeps it, marked retired, for the homes on it. */
window.TEMP_HOMES = [
  { id:'TMP-3BHK-NEW',     name:'3 BHK, new plan',          line:'3 BHK, about 1,020 sq ft inside, traced 10 Oct (the Aug 3 drawing)', bhk:'3 BHK', budget:12, plan:{ kind:'confirmed', id:'plan-chatgpt-image-aug-3-2026-11-42-20-pm-uoocq' } },
  { id:'TMP-LAKESIDE',     name:'Lakeside 3 BHK',           line:'3 BHK, about 1,650 sq ft inside, the sample home', bhk:'3 BHK', budget:15, plan:{ kind:'template', id:'lakeside-3bhk' } },
  { id:'TMP-OPEN-KITCHEN', name:'Open-kitchen 3 BHK',       line:'3 BHK with an open kitchen', bhk:'3 BHK', budget:12, plan:{ kind:'template', id:'open-kitchen-3bhk' } },
  { id:'TMP-COMPACT-2BHK', name:'Compact 2 BHK',            line:'2 BHK, compact', bhk:'2 BHK', budget:8, plan:{ kind:'template', id:'compact-2bhk' } },
  { id:'TMP-2BHK-1180',    name:'2 BHK, 1,180 sq ft',       line:'2 BHK (also Homebook test home Ben-T-3020000001)', bhk:'2 BHK', budget:9, plan:{ kind:'template', id:'test-2bhk-1180' } },
  { id:'TMP-1BHK-640',     name:'1 BHK, 640 sq ft',         line:'1 BHK (also Homebook test home Ben-T-3020000004)', bhk:'1 BHK', budget:5, plan:{ kind:'template', id:'test-1bhk-640' } },
];

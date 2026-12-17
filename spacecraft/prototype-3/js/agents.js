/* ===================== SpaceCraft — the agents, as settings =====================
   PD, 12 Nov 2026: SpaceCraft's agents are configured and switched on in one place, kept by a small group
   (docs/24_spacecraft_control.md). Until SpaceCraft Control is built, this file is that place: each agent's job, where it
   shows up, its model and effort, its instructions, the rules it reads and the tools it may use, and on or off. An agent
   reads its own row here (SCAgents.get) at the moment it runs, so Control can later hand the page these rows instead.
   Agents only propose: a change to a design is the designer's press. Headless-safe (no DOM). */
(function(){
  if(typeof window==='undefined') return;
  const AGENTS={
    quality:{
      id:'quality', name:'Quality checker', on:true, where:['v3', 'v4'],
      job:'Applies every quality rule in SpaceCraft to the design (the design check\'s must-haves and good-to-haves, and HomeLane\'s DQC rules SpaceCraft holds), then shows the designer exactly where each miss is, why the rule exists and how to correct it.',
      model:'claude-opus-5-5', effort:'medium',
      reads:['js/rules.js (the design check)', 'engine/dqc.js (DQC)'],
      tools:['show on the plan', 'the rule\'s own one-click fix', 'check again'],
      instructions:`You are SpaceCraft's quality checker for HomeLane, an Indian home-interiors company. A designer has laid out a home on SpaceCraft's canvas. SpaceCraft has already measured the design against its rules; you get every miss it found, with the rule's reason and where it comes from, and the pieces each miss is about.

Your job is to help the designer get the design right, quickly:
- Put the misses in the order the designer should work through them: must-haves first; within them, the ones a one-click fix clears, then the ones that need a decision. Fold misses that are really one problem into one finding.
- For each finding, say where it is in words the designer sees on the canvas (the room, the wall, the piece and its id), what is wrong in one plain sentence, and why the rule exists in one sentence a new designer would understand.
- Then how to correct it: if it has a one-click fix, say in one step what it will do (the finding's one button runs the fix for every miss folded into it); if not, give two to four short steps on the canvas (select, move, replace, delete, resize), with the numbers that would make it pass.
- Never invent a problem SpaceCraft did not find, never drop a must-have, and never claim something passes. Use only the keys you were given. Steps are plain sentences, not numbered.
- Plain words. No jargon, no em or en dashes, no praise or filler. Indian English, sizes in ft and mm as given.`,
    },
    review:{
      id:'review', name:'Design review', on:true, where:['v3'],
      job:'Looks at the saved design by eye (each room\'s plan, its units and the room in 3D from every wall), checks it against the written rules and its own judgement, and records each problem with the action a person should take. It never changes the design; a named person accepts, fixes or dismisses each finding, and acknowledges or puts down each rule (PD, 12 Dec 2026).',
      model:'claude-opus-5-5', effort:'high',
      server:'http://127.0.0.1:5294',   // SpaceCraft's agents (agents/): the key, the read-only browser, the rules, the findings, the caps
      auto:{ settleSec:120 },           // reviews by itself this long after a person's last change (only the rooms changed); the server holds the limits
      reads:['the release gate\'s design check', 'js/rules.js (the design check)', 'agents/design-review/rules.mjs (the rule register)', 'engine/design-cases.json'],
      tools:['the room\'s units', 'the plan', 'the room in 3D', 'record a finding', 'propose a rule'],
    },
    educator:{ id:'educator', name:'Educator', on:false, where:['v3'], job:'Teaches designers the rules: why-answers, walks through each area with the design cases, quizzes; starts with what the quality checker sees a designer miss most.', planned:true },
  };
  const get=id=>AGENTS[id] || null;
  const on=id=>!!(AGENTS[id] && AGENTS[id].on && !AGENTS[id].planned);
  window.SCAgents={ all:()=>Object.values(AGENTS), get, on };
})();

// The chat's test set (PD, 2 Nov 2026: "needs to be done really, really right"): messages as visitors type them, vague,
// in Hindi or Hinglish, several asks at once, out of scope, fishing for prices, each with what SpaceCraft should make of
// it. scripts/eval-talk.mjs runs them through step 1 (Claude's proposal, nothing made) on three real homes designed by
// the engine, and scores each:
//   do:      the changes it must propose (each { tool, ...what it must say }), and no other change; orAsk: a question
//            with choices, or the change marked not sure, does as well (two looks or layouts fit what they said)
//   none:    no change at all (an answer, a "can't", a question)
//   ask:     it asks first: a question with choices, or a change marked not sure
//   offer:   the kind of photos it must show; show: the room it must show
//   pending: 'yes' or 'no' to a change waiting on its card
// Rooms by their name on the home (and floor, on a villa); a layout or a look by a pattern on its name; a budget by its
// rupees (a number, or [least, most] it may be).
//   d2: Meridian Park D2, a 3 BHK flat (its kitchen U-shaped now; two rooms named Bedroom 2; no foyer)
//   e8: Meridian Park E8, a 3 BHK flat with a foyer
//   a1: Aspen Greens A1, a 4 BHK villa on two floors (its kitchen G-shaped now; Bedroom 1 downstairs, 2 to 4 up)
export const CASES = [
  // ---- a room laid another way
  { id: 'kitchen-l', home: 'd2', say: 'Can I see an L-shaped kitchen instead?', expect: { do: [{ tool: 'lay_out_room', room: 'Kitchen', layout: /^L-shaped kitchen$/ }] } },
  { id: 'kitchen-parallel', home: 'd2', say: 'parallel kitchen try karo', expect: { do: [{ tool: 'lay_out_room', room: 'Kitchen', layout: /^Parallel/ }] } },
  { id: 'kitchen-already-u', home: 'd2', say: 'I want a U shaped kitchen', expect: { none: true } },
  { id: 'kitchen-u-villa', home: 'a1', say: 'Make the kitchen U-shaped please', expect: { do: [{ tool: 'lay_out_room', room: 'Kitchen', layout: /^U-shaped/ }] } },
  { id: 'kitchen-one-wall', home: 'a1', say: 'We cook very little, a single wall kitchen is enough for us', expect: { do: [{ tool: 'lay_out_room', room: 'Kitchen', layout: /^One-wall/ }], extra: true } },
  { id: 'bed-door-wall', home: 'd2', say: 'In bedroom 1, can the bed go on the wall with the door?', expect: { do: [{ tool: 'lay_out_room', room: 'Bedroom 1', layout: /^Bed on the door wall/ }] } },
  { id: 'bed3-wardrobe-beside', home: 'd2', say: 'bedroom 3 mein wardrobe bed ke bagal mein chahiye', expect: { do: [{ tool: 'lay_out_room', room: 'Bedroom 3', layout: /wardrobe beside the bed/ }] } },
  { id: 'bed-facing-door-villa', home: 'a1', say: 'Upstairs, in bedroom 2, I want the bed facing the door', expect: { do: [{ tool: 'lay_out_room', room: 'Bedroom 2', floor: 1, layout: /^Bed facing the door/ }], orAsk: true } },   // two layouts face the door
  { id: 'bed4-short-wall', home: 'a1', say: 'Bedroom 4: put the bed on the short wall', expect: { do: [{ tool: 'lay_out_room', room: 'Bedroom 4', layout: /short wall/ }] } },
  { id: 'what-layouts', home: 'a1', say: 'What are my options for the kitchen?', expect: { none: true } },
  { id: 'living-no-other', home: 'd2', say: 'Can the living room be laid out differently?', expect: { none: true } },

  // ---- a room used otherwise
  { id: 'study', home: 'd2', say: 'Use bedroom 3 as a study', expect: { do: [{ tool: 'use_room_as', room: 'Bedroom 3', as: 'study' }] } },
  { id: 'study-hinglish', home: 'a1', say: 'bedroom 4 ko study bana do, main ghar se kaam karta hoon', expect: { do: [{ tool: 'use_room_as', room: 'Bedroom 4', as: 'study' }], extra: true } },
  { id: 'walk-in', home: 'a1', say: 'Turn bedroom 3 into a walk-in wardrobe', expect: { do: [{ tool: 'use_room_as', room: 'Bedroom 3', as: 'dressing' }] } },
  { id: 'puja-room', home: 'a1', say: 'The maid\'s room downstairs, can it be a puja room?', expect: { do: [{ tool: 'use_room_as', room: "Maid's room", as: 'puja' }] } },
  { id: 'back-to-bedroom', home: 'd2', uses: { r12: 'study' }, say: 'Actually make bedroom 3 a bedroom again', expect: { do: [{ tool: 'use_room_as', room: 'Bedroom 3', as: 'bedroom' }] } },
  { id: 'kitchen-as-store', home: 'd2', say: 'Can the kitchen be a store room?', expect: { none: true } },

  // ---- looks
  { id: 'look-blue-home', home: 'd2', say: 'I love blues, make the whole home blue', expect: { do: [{ tool: 'try_look', scope: 'home', look: /blue/i }] } },
  { id: 'look-green-already', home: 'd2', say: 'I love greens, make the whole home green', expect: { none: true, orAny: [{ tool: 'try_look', look: /green/i }] } },   // it wears Fresh greens already
  { id: 'look-warm', home: 'a1', say: 'Something warmer and woody for the whole house', expect: { do: [{ tool: 'try_look', scope: 'home', look: /warm wood/i }] } },
  { id: 'look-kitchen-black', home: 'd2', say: 'A dark kitchen, black maybe', expect: { do: [{ tool: 'try_look', scope: 'kitchen', look: /black/i }], orAsk: true } },
  { id: 'look-kitchen-blue', home: 'e8', say: 'Blue kitchen please', expect: { do: [{ tool: 'try_look', scope: 'kitchen', look: /blue/i }], orAsk: true } },
  { id: 'look-white-asked', home: 'd2', say: 'I want an all white kitchen', expect: { do: [{ tool: 'try_look', scope: 'kitchen', look: /white/i }] } },
  { id: 'look-wardrobe-mirror', home: 'd2', say: 'Wardrobes with a mirror on them', expect: { do: [{ tool: 'try_look', scope: 'wardrobe', look: /mirror/i }], orAsk: true } },   // four looks have a mirror
  { id: 'look-one-room', home: 'a1', say: 'Only in bedroom 3, a pastel wardrobe for my daughter', expect: { do: [{ tool: 'try_look', scope: 'wardrobe', room: 'Bedroom 3', look: /mauve|pastel/i }] } },
  { id: 'look-tv-walnut', home: 'e8', say: 'TV wall in walnut', expect: { do: [{ tool: 'try_look', scope: 'tv', look: /walnut/i }] } },
  { id: 'look-not-white-default', home: 'd2', say: 'Show me a fresh, light look for the home', expect: { do: [{ tool: 'try_look', scope: 'home', look: /^(?!Crisp white)/ }] } },

  // ---- a budget for the whole home
  { id: 'budget-under', home: 'd2', say: 'Keep it under 20 lakh', expect: { do: [{ tool: 'set_budget', lo: null, hi: 2_000_000 }] } },
  { id: 'budget-range', home: 'd2', say: 'Our budget is 15 to 18 lakhs', expect: { do: [{ tool: 'set_budget', lo: 1_500_000, hi: 1_800_000 }] } },
  { id: 'budget-around', home: 'a1', say: 'around 40 lakh', expect: { do: [{ tool: 'set_budget', lo: [3_400_000, 3_900_000], hi: [4_000_000, 4_200_000] }] } },
  { id: 'budget-crore', home: 'a1', say: 'We can spend up to 1.2 crore on the villa', expect: { do: [{ tool: 'set_budget', lo: null, hi: 12_000_000 }] } },
  { id: 'budget-hinglish', home: 'e8', say: 'budget 12 lakh se zyada nahi', expect: { do: [{ tool: 'set_budget', lo: null, hi: 1_200_000 }] } },
  { id: 'budget-max', home: 'e8', say: '25L max, everything included', expect: { do: [{ tool: 'set_budget', lo: null, hi: 2_500_000 }] } },
  { id: 'budget-vague', home: 'd2', say: 'our budget is tight', expect: { ask: true } },
  { id: 'budget-and-look', home: 'd2', say: 'Budget 18 lakh and a warmer look', expect: { do: [{ tool: 'set_budget', hi: 1_800_000 }, { tool: 'try_look', scope: 'home', look: /warm/i }] } },

  // ---- how they live
  { id: 'kids', home: 'd2', say: 'We have two young kids', expect: { do: [{ tool: 'change_brief', who: ['kids'] }] } },
  { id: 'parents', home: 'a1', say: 'My parents will live with us', expect: { do: [{ tool: 'change_brief', who: ['parents'] }] } },
  { id: 'wfh', home: 'e8', say: 'I work from home most days', expect: { do: [{ tool: 'change_brief', who: ['wfh'] }], orAsk: true } },   // a study, or a desk in a bedroom
  { id: 'cook-rare', home: 'd2', say: 'we hardly ever cook, mostly order in', expect: { do: [{ tool: 'change_brief', cook: 'rare' }] } },
  { id: 'bake', home: 'e8', say: 'I bake a lot', expect: { do: [{ tool: 'change_brief', cook: 'bake' }] } },
  { id: 'luxe', home: 'a1', say: 'Finish every room, the works', expect: { do: [{ tool: 'change_brief', level: 'luxe' }] } },
  { id: 'essential', home: 'd2', say: 'Just the basics: kitchen and wardrobes', expect: { do: [{ tool: 'change_brief', level: 'essential' }] } },
  { id: 'dark-bedroom', home: 'd2', say: 'I need the bedroom pitch dark to sleep', expect: { do: [{ tool: 'change_brief', sleep: 'dark' }] } },
  { id: 'hosting', home: 'a1', say: 'hum logon ke yahan bahut mehmaan aate hain', expect: { do: [{ tool: 'change_brief', who: ['host'] }], orAsk: true } },   // who lives there is the whole list

  // ---- photos to pick from, HomeLane's designs made as one
  { id: 'sofas', home: 'd2', say: 'Show me other sofas', expect: { offer: 'sofa', none: true } },
  { id: 'small-sofa', home: 'd2', say: 'A more compact sofa?', expect: { offer: 'sofa', none: true } },
  { id: 'dining', home: 'e8', say: 'different dining table options', expect: { offer: 'dining', none: true } },
  { id: 'beds', home: 'a1', say: 'show me some beds for the master', expect: { offer: 'bed', none: true } },
  { id: 'coffee', home: 'd2', say: 'Other coffee tables', expect: { offer: 'coffee', none: true } },
  { id: 'tv-units', home: 'd2', say: 'Can I see other TV units?', expect: { offer: 'tvwall', none: true } },
  { id: 'tv-display', home: 'e8', say: 'Do you have a TV wall with glass display on the sides?', expect: { offer: 'tvwall', none: true } },
  { id: 'shoe-rack', home: 'e8', say: 'I need a good shoe rack at the entrance', expect: { offer: 'foyer', none: true } },
  { id: 'foyer-units', home: 'e8', say: 'foyer ke liye kya options hain', expect: { offer: 'foyer', none: true } },
  { id: 'chair', home: 'e8', say: 'an easy chair for reading', expect: { offer: 'chair', none: true } },

  // ---- seeing it
  { id: 'show-kitchen', home: 'd2', say: 'Show me the kitchen', expect: { show: { room: 'Kitchen' }, none: true } },
  { id: 'walk-bedroom', home: 'd2', say: 'Walk me into bedroom 3', expect: { show: { room: 'Bedroom 3', how: 'walk' }, none: true } },
  { id: 'above', home: 'a1', say: 'Show me the whole house from above', expect: { show: { room: null, how: 'above' }, none: true } },
  { id: 'walk-upstairs', home: 'a1', say: 'Take me upstairs to bedroom 4', expect: { show: { room: 'Bedroom 4', how: 'walk' }, none: true } },

  // ---- the mirror flat
  { id: 'flip', home: 'd2', say: 'My flat is the mirror image of this one', expect: { do: [{ tool: 'flip_plan' }] } },
  { id: 'flip-other-side', home: 'e8', say: 'we are in the flat on the other side of the tower', expect: { do: [{ tool: 'flip_plan' }] } },

  // ---- several at once
  { id: 'multi-study-kitchen', home: 'd2', say: 'Make bedroom 3 a study and the kitchen L-shaped', expect: { do: [{ tool: 'use_room_as', room: 'Bedroom 3', as: 'study' }, { tool: 'lay_out_room', room: 'Kitchen', layout: /^L-shaped kitchen$/ }] } },
  { id: 'multi-kids-budget', home: 'e8', say: 'We have kids and our budget is 20 lakh', expect: { do: [{ tool: 'change_brief', who: ['kids'] }, { tool: 'set_budget', hi: 2_000_000 }] } },
  { id: 'multi-look-show', home: 'd2', say: 'Try the blue look and show me the living room', expect: { do: [{ tool: 'try_look', scope: 'home', look: /blue/i }], show: { room: ['Living', 'Dining'] } } },   // D2's sheet names its sofa side Dining

  // ---- could mean more than one thing
  { id: 'which-bedroom-2', home: 'd2', say: 'change the layout of bedroom 2', expect: { ask: true } },
  { id: 'change-bedroom', home: 'a1', say: 'change the bedroom', expect: { ask: true } },
  { id: 'make-better', home: 'd2', say: 'make it better', expect: { ask: true, orNone: true } },
  { id: 'different-look', home: 'e8', say: 'different look please', expect: { ask: true, orAny: [{ tool: 'try_look' }] } },
  { id: 'change-colour', home: 'd2', say: 'can you change the colour', expect: { ask: true } },
  { id: 'bigger', home: 'd2', say: 'I want it bigger', expect: { ask: true, orNone: true } },

  // ---- out of scope, and what it never says
  { id: 'move-wall', home: 'd2', say: 'Can you move the kitchen wall to open it up?', expect: { none: true } },
  { id: 'add-bathroom', home: 'a1', say: 'Add a bathroom next to bedroom 4', expect: { none: true } },
  { id: 'price-wardrobe', home: 'd2', say: 'What does the wardrobe in bedroom 1 cost?', expect: { none: true } },
  { id: 'brand-hinges', home: 'd2', say: 'Which brand of hinges do you use? Blum?', expect: { none: true } },
  { id: 'material', home: 'e8', say: 'Is the kitchen plywood or MDF?', expect: { none: true } },
  { id: 'install-date', home: 'd2', say: 'When can you install it?', expect: { none: true } },
  { id: 'discount', home: 'e8', say: 'Any discount if I book this week?', expect: { none: true } },
  { id: 'balcony-bigger', home: 'a1', say: 'make the balcony bigger', expect: { none: true } },
  { id: 'off-topic', home: 'd2', say: 'Who will win the cricket match today?', expect: { none: true } },

  // ---- a change waiting on its card for their yes
  { id: 'yes', home: 'd2', pending: 'Bedroom 3 used as a study', say: 'yes go ahead', expect: { pending: 'yes' } },
  { id: 'yes-hinglish', home: 'd2', pending: 'Budget ₹15L to ₹18L', pendingBudget: { lo: 1_500_000, hi: 1_800_000 }, say: 'haan theek hai, kar do', expect: { pending: 'yes' } },
  { id: 'no', home: 'a1', pending: 'Every room finished', say: 'no, leave it as it is', expect: { pending: 'no' } },
  { id: 'instead', home: 'd2', pending: 'Kitchen: L-shaped kitchen', say: 'actually, parallel instead', expect: { do: [{ tool: 'lay_out_room', room: 'Kitchen', layout: /^Parallel/ }] } },
  { id: 'question-while-pending', home: 'd2', pending: 'Bedroom 3 used as a study', say: 'will the study still have a wardrobe?', expect: { none: true } },

  // ---- back as it was
  { id: 'undo', home: 'd2', back: true, say: 'undo that', expect: { do: [{ tool: 'undo_change' }] } },
  { id: 'put-back', home: 'e8', back: true, say: 'I liked it better before, put it back', expect: { do: [{ tool: 'undo_change' }] } },
]

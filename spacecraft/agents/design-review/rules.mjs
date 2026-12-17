// The design review agent's rule register, as first seeded (12 Dec 2026). Once in .data/rules.json a rule keeps its own
// status: a person acknowledges it, puts it down or leaves it proposed on the agent's page; a seed never overwrites that.
//
// layer 'harness': checked by code, the same answer every time, before Claude is called (the release gate's design check
//   and SpaceCraft's own rule register). These were in the code before the agent, so they start acknowledged, "by the code".
// layer 'tool': a written rule the agent checks by looking, with its tools (the plan, the 3D, the units' numbers). PD's
//   words from 11 and 12 Dec 2026 start proposed: they become rules the agent holds a design to once a person
//   acknowledges them (until then the agent still looks, and says the rule is only proposed).
// A finding under no rule is 'free': the agent's own judgement, which may come with a proposed rule.

const CODE = 'in the code before the agent: tools/release/design-check.js'
const harness = (id, title, check) => ({ id, layer: 'harness', status: 'acknowledged', title, check, source: CODE })

export const SEEDS = [
  harness('priced', 'Every unit has a price', 'SC_RELEASE_CHECK priced'),
  harness('in-a-room', 'Every unit and piece stands in a room', 'SC_RELEASE_CHECK in-a-room'),
  harness('living-sofa', 'A living room has a sofa', 'SC_RELEASE_CHECK living-sofa'),
  harness('living-tv', 'A living room has a TV, on a unit or the wall', 'SC_RELEASE_CHECK living-tv'),
  harness('tv-faces-sofa', 'The TV is in front of the sofa and faces it', 'SC_RELEASE_CHECK tv-faces-sofa'),
  harness('tv-panel-wall', "A TV back panel is on the TV's wall, behind it", 'SC_RELEASE_CHECK tv-panel-wall'),
  harness('way-in', 'Nothing SpaceCraft left in the way in, the door swing or a walkway', 'SC_RELEASE_CHECK way-in, door-swing, walkway'),
  harness('runs', 'Lofts over the units under them, one top and bottom line, the counter end to end', 'SC_RELEASE_CHECK loft-edge, loft-gap, loft-joint, loft-line, counter-gap'),
  harness('bedroom-bed', 'Every bedroom has its bed, once; every wardrobe its loft', 'SC_RELEASE_CHECK bedroom-bed, wardrobe-loft'),
  harness('no-white', 'No unit in a white style', 'SC_RELEASE_CHECK no-white'),
  harness('overlap', 'No two floor units stand in each other', 'SC_RELEASE_CHECK overlap'),
  harness('piece-model', 'Every piece has a 3D model to draw', 'SC_RELEASE_CHECK piece-model'),
  { id: 'sc-rules', layer: 'harness', status: 'acknowledged', title: "SpaceCraft's own rule register: its must-haves and good-to-haves", check: 'SCCheck.run() (js/rules.js SCRules.review)', source: 'in the code before the agent: prototype-3/js/rules.js' },

  // what a person sees, checked by looking (PD's words in his own conversations, proposed until a person acknowledges them)
  { id: 'v-can-open', layer: 'tool', status: 'proposed', title: 'Every front can be opened: a handle, a Gola channel or push to open, never a bare front', check: 'In 3D, every door and drawer front has its handle or its handle-less profile', source: 'PD, 12 Dec 2026: "this button is missing. It should point out that this button is missing"' },
  { id: 'v-loft-is-loft', layer: 'tool', status: 'proposed', title: 'A loft is a loft: push to open or a handle at its bottom, named a loft, never a wall shutter', check: 'The units hung over the wall row are lofts by name and by look', source: 'PD, 12 Dec 2026 (the loft drawn and named as a wall shutter)' },
  { id: 'v-chimney', layer: 'tool', status: 'proposed', title: 'The chimney is the hob\'s width and sits on the wall, not through it', check: 'In 3D, the hood is no wider than the hob unit and does not pass into the wall behind it', source: 'PD, 12 Dec 2026: "the chimney is too wide and protrudes out of the wall"' },
  { id: 'v-ro-by-sink', layer: 'tool', status: 'proposed', title: 'The water purifier is beside the sink, in a unit with no normal shelves', check: 'The RO is on the sink\'s run, next to the sink', source: 'PD, 12 Dec 2026' },
  { id: 'v-skirting', layer: 'tool', status: 'proposed', title: 'A base run on legs has its skirting along its whole front', check: 'In 3D, no legs show under a base run', source: 'PD, 12 Dec 2026 (skirting missing under the base units)' },
  { id: 'v-fronts-line-up', layer: 'tool', status: 'proposed', title: 'Fronts line up: even gaps, no front past its neighbours, none overlapping', check: 'In 3D, the fronts of a run share one face and one top and bottom line', source: 'PD, 12 Dec 2026 (front gaps)' },
  { id: 'v-no-black', layer: 'tool', status: 'proposed', title: 'No black frames, hoods, handles or stone unless the brief picked them', check: 'Black is on appliances only, unless picked', source: 'PD, 11 Dec 2026: black "makes a space smaller"' },
  { id: 'v-solid', layer: 'tool', status: 'proposed', title: 'Nothing floats, passes through a wall or stands in another piece', check: 'In 3D, every unit and piece stands on the floor or hangs on a wall, clear of the others', source: "Claude's pick, 12 Dec 2026, from the design cases" },
  { id: 'v-tall-together', layer: 'tool', status: 'proposed', title: 'The fridge and the tall units stand together, at one end of a run', check: 'On the plan, the fridge and tall units are one bank at a run end', source: 'PD, 11 Dec 2026' },
  { id: 'v-compact', layer: 'tool', status: 'proposed', title: 'A small kitchen uses every wall, has no tall unit, the fridge by the door and then the sink', check: 'On the plan, for a kitchen under about 10 x 10 ft', source: 'PD, 12 Dec 2026 (compact kitchen)' },
  { id: 'v-walk-behind-sofa', layer: 'tool', status: 'proposed', title: 'The way through a living room goes behind the sofa, never between the sofa and the TV', check: 'On the plan, the walkway does not pass between the sofa and the TV', source: 'PD, 11 Dec 2026 (design case 27)' },
  { id: 'v-reach', layer: 'tool', status: 'proposed', title: 'Every door, drawer and appliance can open fully: nothing in its swing', check: 'On the plan and in 3D, a door, drawer or fridge door has the room to open', source: "Claude's pick, 12 Dec 2026" },
]

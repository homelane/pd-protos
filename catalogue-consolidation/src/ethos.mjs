// Project Atom: the brands' ethos as principles an item is checked against (PD, 1 Dec 2026: "look at the ethos statement
// instead of saying what we stock and don't ... as one of the three parameters, including utilisation ... What allows us to
// build, maintain, and manage with a minimum? We basically choose these items as our catalogue"). The Brand Key is the
// approach section of PD's Catalogue Consolidation V1.1 page; each principle quotes the line it comes from and says what the
// solver does with it. Which items a principle reaches (the invisible parts, the hardware functions one make covers, what
// is space-saving) is Claude's first reading of the Brand Key, kept here so it changes in one place; the principles and
// their wording are PD's and the brand leads'. Separate A, B and C for each brand (PD, 1 Dec 2026), except the invisible
// parts, which the Brand Key makes one spec for both. Market availability is left out (PD, 1 Dec 2026: no data yet).

export const BRAND_KEY = {
  source: "PD's Catalogue Consolidation V1.1 (HomeLane and DesignCafe), C. Approach: Brand Key inputs and offering differentiators",
  rows: [
    ['Proposition', 'Predictability', 'Personalisation', 'Invisible: one spec. Visible: shared volume core, distinct breadth.'],
    ['People', 'Carry me: families 28 to 45 who cannot micromanage', 'Walk with me: design-literate urban couples', 'HL shows a curated default list; DC keeps choice depth on JIT.'],
    ['Functional benefit', 'Finished as designed, on budget, 45 days, no surprises', 'Designed around how you live, 20% more usable space', 'HL: A items held, one make per function. DC: space-saving accessories and modules protected.'],
    ['Emotional benefit', 'Relief', 'Quiet pride: curated, not copy-pasted', 'HL: no install surprises. DC: exclusive Signature looks.'],
    ['Product truth', 'SpaceCraft owns the chain end to end', 'Architect-led design thinking', 'One module library; DC personalises by combination, not SKU count.'],
  ],
};

/** the three parameters every item in A answers to */
export const PARAMETERS = [
  { id: 'use', name: 'Utilisation', what: 'What homes chose last year: in how many homes, how much, and which homes it lets us build in full.' },
  { id: 'ethos', name: 'Ethos', what: "What each brand stands for, from the Brand Key: what it keeps in, whatever the numbers say." },
  { id: 'minimum', name: 'Run with the minimum', what: 'What lets us build, maintain and manage with the least: one spec for the parts nobody sees, one make per function, A held in stock.' },
];

/** the principles: brand, parameter, the Brand Key line, what the solver does */
export const PRINCIPLES = [
  { id: 'one-spec', brand: 'both', param: 'minimum', from: 'Proposition', line: 'Invisible: one spec.', does: 'The parts nobody sees are one catalogue for both brands: what either brand needs in A or B is in it for both.' },
  { id: 'one-make', brand: 'HL', param: 'minimum', from: 'Functional benefit', line: 'HL: A items held, one make per function.', does: "In each hardware function, HomeLane's A keeps the make its homes use most; the other makes' items move to B." },
  { id: 'held', brand: 'both', param: 'minimum', from: 'Functional benefit; the consumption rule (tier A held in both brands)', line: 'A items held (MSL or vendor buffer).', does: 'Every A item is held at a minimum stock level: A items bought just in time are listed to move to MSL, and MSL stock held for items outside A is listed to release.' },
  { id: 'signature', brand: 'DC', param: 'ethos', from: 'Emotional benefit', line: 'DC: exclusive Signature looks.', does: "DesignCafe's Signature shades stay in its catalogue: never below B." },
  { id: 'space', brand: 'DC', param: 'ethos', from: 'Functional benefit', line: 'DC: space-saving accessories and modules protected.', does: "DesignCafe's space-saving accessories and modules stay in its catalogue: never below B." },
];
export const PRINCIPLE_IDS = PRINCIPLES.map((p) => p.id);
export const principle = (id) => PRINCIPLES.find((p) => p.id === id);

// ---------- what each principle reaches
/** the parts nobody sees: boards, carcass and liner laminates, carcass edge bands, fittings */
export const INVISIBLE = [
  ['boards', 'every board (core materials)', (el) => el.list === 'boards'],
  ['laminates', 'carcass and liner laminates', (el) => el.list === 'laminates' && /^Carcass and liner/i.test(el.sub ?? '')],
  ['edgebands', 'carcass edge bands', (el) => el.list === 'edgebands' && /carcass/i.test(el.sub ?? '')],
  ['hardware', 'fittings (screws, brackets, dowels, shelf supports)', (el) => el.list === 'hardware' && /^Fitting:/i.test(el.sub ?? '')],
];
export const isInvisible = (el) => INVISIBLE.some(([, , f]) => f(el));
/** the hardware functions where HomeLane keeps one make in A */
export const ONE_MAKE_FUNCTIONS = ['Hinges', 'Channels', 'Drawer Systems', 'Lift Up / Down', 'Sliding Systems', 'Handleless systems'];
/** space-saving: these accessory functions, and cabinets that turn a corner or pull out */
export const SPACE_FUNCTIONS = ['Corner Units & Accessories', 'Pull Outs', 'Lift Up / Down', 'Baskets'];
export const SPACE_CABINET = /corner|pull[ -]?out|carousel|magic|pantry/i;
export const isSignature = (el) => /^Signature/i.test(el.range?.DC ?? '');
export const isSpace = (el) => (el.list === 'hardware' && SPACE_FUNCTIONS.includes(el.sub)) || (el.list === 'cabinets' && SPACE_CABINET.test(`${el.name} ${el.sub ?? ''}`));
/** an item's make for a brand: the category team's, else the name before ' - ' */
export const makeOf = (el, b) => { const m = el.make?.[b] ?? (String(el.name).includes(' - ') ? String(el.name).split(' - ')[0] : null); return m ? m.trim().replace(/\s+or equivalent$/i, '').toLowerCase().replace(/^./, (c) => c.toUpperCase()) : null; };

/** the ethos for the page and the agent: the Brand Key, the parameters, the principles and what each reaches */
export function ethosView(base) {
  const count = (f) => (base ? base.elements.filter(f).length : null);
  return {
    brandKey: BRAND_KEY, parameters: PARAMETERS,
    principles: PRINCIPLES.map((p) => ({ ...p,
      reaches: p.id === 'one-spec' ? INVISIBLE.map(([list, what, f]) => ({ list, what, items: count(f) }))
        : p.id === 'one-make' ? [{ list: 'hardware', what: ONE_MAKE_FUNCTIONS.join(', '), items: count((el) => el.list === 'hardware' && ONE_MAKE_FUNCTIONS.includes(el.sub) && el.homes.HL > 0) }]
        : p.id === 'signature' ? [{ list: 'laminates, fronts', what: "shades in DesignCafe's Signature ranges", items: count((el) => isSignature(el)) }]
        : p.id === 'space' ? [{ list: 'hardware', what: SPACE_FUNCTIONS.join(', '), items: count((el) => el.list === 'hardware' && SPACE_FUNCTIONS.includes(el.sub) && el.homes.DC > 0) }, { list: 'cabinets', what: 'corner, pull-out, carousel and pantry cabinets', items: count((el) => el.list === 'cabinets' && isSpace(el) && el.homes.DC > 0) }]
        : [{ list: 'every list', what: 'items with a stocking type (HomeLane SAP, else the team, else the catalogue)', items: count((el) => el.stock?.t) }] })),
    note: "Which items a principle reaches is Claude's first reading of the Brand Key; the principles are PD's and the brand leads'.",
  };
}

// Atom Simple: which sections of Project Atom's working catalogue are decided, and so shown here (PD, 2 Dec 2026: "just
// the key sections that are confirmed and fixed"). One list, by hand: a section shows on the Catalogue page only when it
// has a date it was confirmed. To switch one on when PD confirms it, give it `confirmed: '<date>'` and the rule in his
// words; nothing else changes. A section without a date is named on the page as waiting, never shown as decided.
// Ids are the categories of Atom's working catalogue (Catalogue Consolidation Alterego/src/abc.mjs, CATS).

export const SECTIONS = [
  {
    id: 'boards',
    title: 'Boards',
    confirmed: '1 Dec 2026',
    rule: 'The 6 boards, A for both brands. Boards are invisible to the customer, so one board per job serves HomeLane and DesignCafe. Each folds in the codes of its grade and job that homes chose last year.',
    rest: 'other boards homes chose last year (top boards, 18 mm front cores, particle, birch and the rest) are left open: not decided yet.',
  },
  {
    id: 'prelam-colours',
    title: 'Prelam: decorative colours',
    confirmed: '1 Dec 2026',
    rule: 'One range of 15 decorative colours for both brands: A for HomeLane, B for DesignCafe, whose customers have not chosen prelam before. Prelam is its own material, apart from the boards.',
    rest: 'other colours homes chose last year are not in the range (the inside colours go with the carcass and inside boards).',
  },
  {
    id: 'lam-decorative',
    title: 'Laminates: decorative',
    confirmed: null,
    waiting: 'The laminate rule was built in Atom on 2 Dec 2026 (each brand on its own homes, with vendors and swatches) and waits to be confirmed.',
  },
  {
    id: 'fronts',
    title: 'Acrylic, membrane, PU and floor-to-ceiling fronts',
    confirmed: null,
    waiting: 'Lined up by the same laminate rule on 2 Dec 2026; waits to be confirmed.',
  },
];

export const confirmedSections = () => SECTIONS.filter((s) => s.confirmed);
export const waitingSections = () => SECTIONS.filter((s) => !s.confirmed);

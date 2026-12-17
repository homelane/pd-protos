// What the assistant says first on each page, before anyone asks: one line and up to
// four one-tap answers. A tap opens the assistant with that answer already given. Shown
// as a bubble by the launcher (components/AssistantNudge.astro) and used as the
// assistant's greeting when it opens from the launcher. Only the brand is imported: it runs everywhere.
import { BRAND } from '../brand';
const DC = BRAND.id === 'designcafe';

export type Chip = { label: string; flow: string; slot?: string; answer?: string; scope?: string; first?: string };
export type Nudge = { line: string; chips: Chip[] };
type Page = { path: string; kind: string; flow?: string | null };

const bhk = (scope?: string): Chip[] =>
  [1, 2, 3, 4].map((n) => ({ label: n === 4 ? '4+ BHK' : `${n}BHK`, flow: 'estimate', slot: 'bhk', answer: String(n), scope }));
const moveIn = (flow: string): Chip[] => [
  { label: 'In 3 months', flow, slot: 'moveIn', answer: 'm3' },
  { label: 'In 6 months', flow, slot: 'moveIn', answer: 'm6' },
  { label: 'As soon as I can', flow, slot: 'moveIn', answer: 'asap' },
];
const GENERAL: Chip[] = DC
  ? [
      { label: 'Begin a brief', flow: 'estimate' },
      { label: 'When should we begin?', flow: 'plan' },
      { label: 'See my home in 3D', flow: 'home3d' },
    ]
  : [
      { label: 'What will it cost?', flow: 'estimate' },
      { label: 'When should I start?', flow: 'plan' },
      { label: 'See my home in 3D', flow: 'home3d' },
    ];
const CITY: Record<string, { where: string; line: string }> = DC
  ? {
      '/cities/mumbai': { where: 'Mumbai', line: "A home in Mumbai, Thane or Navi Mumbai? Tell me its size and I'll share what homes like it cost here, or set up a visit to one of our studios." },
      '/cities/bengaluru': { where: 'Bengaluru', line: "A home in Bengaluru? Tell me its size and I'll share what homes like it cost here, or set up a visit to a studio near you." },
    }
  : {
      '/cities/mumbai': { where: 'Mumbai', line: "Doing up a home in Mumbai, Thane or Navi Mumbai? Tell me its size and I'll show Mumbai's published range, or I can book you into one of our studios here." },
      '/cities/bengaluru': { where: 'Bengaluru', line: "Doing up a home in Bengaluru? Tell me its size and I'll show Bengaluru's published range, or I can book you into a studio near you." },
    };

export function nudgeFor(page: Page | undefined): Nudge {
  const path = page?.path ?? '/';
  if (path === '/option-b') return {
    line: "When do you get the keys? I'll plan the rest: design, installation and handover.",
    chips: [{ label: 'I have them', flow: 'plan', slot: 'keys', answer: 'have' }, { label: 'I have a date', flow: 'plan', first: 'keys' }],
  };
  if (path === '/option-c') return {
    line: "Like any of these homes? Say yes or no to a few and I'll match a style and budget to you.",
    chips: [{ label: 'Show me homes', flow: 'looks' }, { label: 'What will it cost?', flow: 'estimate' }],
  };
  if (path === '/cost/modular-kitchen' || path === '/modular-kitchen' || path.startsWith('/guides/')) return {
    line: "Planning a kitchen? Tell me how big your home is and I'll show what kitchens like yours cost.",
    chips: bhk('kitchen'),
  };
  if (path === '/cost/wardrobe') return {
    line: "Planning wardrobes? Tell me how big your home is and I'll show what they cost.",
    chips: bhk('wardrobe'),
  };
  if (path.startsWith('/cost/') || path === '/estimate') return {
    line: DC ? "How big is your home? I'll share what homes like it cost with us, then shape the brief with you." : "How big is your home? I'll show HomeLane's published range for it, then numbers for your rooms.",
    chips: bhk(),
  };
  if (path === '/plan-your-move-in' || path === '/how-it-works') return {
    line: "When do you want to move in? I'll tell you when to visit a studio and when to book.",
    chips: moveIn('plan'),
  };
  if (path === '/what-do-i-pay-and-when') return {
    line: 'Want each payment on a date? Tell me when you want to move in.',
    chips: moveIn('payments'),
  };
  if (path === '/is-my-home-ready') return {
    line: "Five quick questions and I'll tell you what to sort out before we measure, and by when.",
    chips: [{ label: 'Check my home', flow: 'ready' }, { label: 'When should I start?', flow: 'plan' }],
  };
  if (path === '/studio-visit' || path.startsWith('/studios/')) return {
    line: DC ? 'Would you like to see our designs in person? I can set up a time with a designer at an Experience Centre.' : 'Want to see the finishes for yourself? I can book you a designer in a few taps.',
    chips: [{ label: 'At the studio', flow: 'visit', slot: 'mode', answer: 'studio' }, { label: 'On a video call', flow: 'visit', slot: 'mode', answer: 'video' }],
  };
  if (path === '/see-your-home-in-3d') return {
    line: "Have your builder's floor plan? I'll show you your home in 3D, every door and window in place.",
    chips: [{ label: 'Show my home in 3D', flow: 'home3d' }, { label: 'What will it cost?', flow: 'estimate' }],
  };
  if (CITY[path]) return {
    line: CITY[path].line,
    chips: [...bhk().slice(0, 3), { label: DC ? 'Visit a studio' : 'Book a studio visit', flow: 'visit' }],
  };
  if (page?.kind === 'home' || path === '/') return {
    line: DC
      ? "Hello. Tell me about your home and I'll help you begin a brief, plan when to start, or find the studio nearest you."
      : "Hi, I'm HomeLane's assistant. Doing up a home? I can show what it costs, when to start, and book you into a studio near you.",
    chips: [...GENERAL.slice(0, 2), { label: DC ? 'Visit a studio' : 'Find a studio near me', flow: 'visit' }, GENERAL[2]],
  };
  return { line: DC ? 'Hello. Ask me anything about your home, or begin a brief.' : "Hi, I'm HomeLane's assistant. Ask me anything about doing up your home.", chips: GENERAL };
}

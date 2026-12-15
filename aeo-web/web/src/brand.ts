// What differs between the two brands this codebase builds. Everything else (blocks, the assistant,
// checks, AI files) is shared. The brand comes from BRAND at build or dev time (astro.config.mjs):
//   npm run dev        HomeLane on :5201      npm run dev:dc     DesignCafe on :5202
// Each brand's content lives in its own folder (contentDir), its theme in styles/<id>.css on top of hl.css.

export type BrandId = 'homelane' | 'designcafe';
export const BRAND_ID: BrandId = typeof __BRAND__ !== 'undefined' && __BRAND__ === 'designcafe' ? 'designcafe' : 'homelane';

type Link = { label: string; href: string };
export type Brand = {
  id: BrandId;
  name: string;
  site: string;
  slogan: string;
  /** Content folder, relative to the project: pages/, data/, stories/ */
  contentDir: string;
  /** The studio network file in src/data/ */
  network: string;
  logo: { src: string; width: number; height: number };
  icon: string;
  favicon: string;
  themeColor: string;
  fonts: string;
  nav: Link[];
  cta: Link & { flow: string };
  footer: { lead: string; tagline: string };
  sameAs: string[];
  /** A studio, in this brand's words */
  studio: { one: string; many: string };
  /** Who the customer works with, in the brand's words */
  person: string;
  /** The assistant's line under its name, and how it opens the cost flow */
  assistant: { tagline: string; costStart: string };
  /** Personal estimates after the phone step (needs a rate card for the brand) */
  estimates: boolean;
  /** Payment shares on a calendar (needs the brand's published payment milestones) */
  payments: boolean;
};

const HOMELANE: Brand = {
  id: 'homelane',
  name: 'HomeLane',
  site: 'https://www.homelane.com',
  slogan: 'Interiors Made Easy',
  contentDir: 'src/content',
  network: 'studio-network.json',
  logo: { src: '/brand/HomeLane_Logo_Primary_FullColor.svg', width: 154, height: 32 },
  icon: '/brand/HomeLane_Gem_FullColor.svg',
  favicon: '/favicon.svg',
  themeColor: '#284180',
  fonts: 'https://fonts.googleapis.com/css2?family=Lato:wght@400;700;900&display=swap',
  nav: [
    { label: 'What it costs', href: '/cost/home-interiors' },
    { label: 'Kitchens', href: '/modular-kitchen' },
    { label: 'Plan your move-in', href: '/plan-your-move-in' },
    { label: 'How it works', href: '/how-it-works' },
    { label: 'Studios', href: '/studios/bengaluru-hsr-layout' },
  ],
  cta: { label: 'Get your estimate', href: '/estimate', flow: 'estimate' },
  footer: { lead: 'HomeLane.', tagline: 'Interiors Made Easy.' },
  sameAs: [
    'https://www.instagram.com/homelane_india',
    'https://www.youtube.com/Homelaneinteriors',
    'https://in.pinterest.com/HomeLaneIndia',
    'https://www.linkedin.com/company/homelane',
    'https://www.facebook.com/homelaneinteriors',
  ],
  studio: { one: 'studio', many: 'studios' },
  person: 'designer',
  assistant: { tagline: 'Costs, dates and studio visits, sorted here', costStart: "Let's work out your estimate." },
  estimates: true,
  payments: true,
};

const DESIGNCAFE: Brand = {
  id: 'designcafe',
  name: 'DesignCafe',
  site: 'https://www.designcafe.com',
  slogan: 'More Room For Joy',
  contentDir: 'src/content/designcafe',
  network: 'designcafe/studio-network.json',
  logo: { src: '/brand/designcafe/DesignCafe_Logo_FullColor.svg', width: 162, height: 30 },
  icon: '/brand/designcafe/DesignCafe_Icon_Teal.svg',
  favicon: '/brand/designcafe/DesignCafe_Icon_Teal.svg',
  themeColor: '#159EA7',
  fonts: 'https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600;700&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&display=swap',
  nav: [
    { label: 'What it costs', href: '/cost/home-interiors' },
    { label: 'Kitchens', href: '/modular-kitchen' },
    { label: 'Plan your move-in', href: '/plan-your-move-in' },
    { label: 'How we work', href: '/how-it-works' },
    { label: 'Studios', href: '/studio-visit' },
  ],
  // DesignCafe's invitational register: no "get an estimate", no "free"
  cta: { label: 'Begin a brief', href: '/estimate', flow: 'estimate' },
  footer: { lead: 'DesignCafe.', tagline: 'More Room For Joy.' },
  sameAs: [
    'https://www.instagram.com/designcafe.dc',
    'https://www.facebook.com/thedesigncafe',
    'https://in.pinterest.com/DC_designcafe',
    'https://x.com/dc_designcafe',
    'https://www.youtube.com/c/DesignCafe-Innovative-Home-Interiors',
    'https://www.linkedin.com/company/design-cafe',
  ],
  studio: { one: 'studio', many: 'studios' },
  person: 'designer',
  assistant: { tagline: 'Your brief, a studio visit and your move-in', costStart: "Let's begin your brief." },
  estimates: false,
  payments: true,
};

export const BRANDS: Record<BrandId, Brand> = { homelane: HOMELANE, designcafe: DESIGNCAFE };
export const BRAND: Brand = BRANDS[BRAND_ID];

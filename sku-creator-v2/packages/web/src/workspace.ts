// Each team's workspace (PD, 8 Nov 2026: "maintain system hierarchy so that, based on the role type, it becomes easy to
// see, track, filter, and visualise data"). The screens fall into a few sections by the work they are for; each role
// sees its own sections first, in its own order, and its Home with what it looks after; the rest stay one click away
// under Everything else (what a role may see and do is still its capabilities, checked by the server). A role added on
// Admin gets the sections its capabilities point to.
import type { Cap, Me } from './api';

export type Section = 'catalogue' | 'items' | 'design' | 'buying' | 'pricing' | 'decide' | 'admin';
/** Each section: its name, what it is for, its icon and its colour (HomeLane's palette) */
export const SECTIONS: Record<Section, { label: string; what: string; icon: string; accent: string }> = {
  catalogue: { label: 'Catalogue', what: 'What HomeLane offers', icon: 'catalogue', accent: '#3777B6' },
  items: { label: 'Items and families', what: 'Items, families, finishes, accessories', icon: 'items', accent: '#284180' },
  design: { label: 'Design and factory', what: 'Check-in, drawings, rules', icon: 'drawings', accent: '#F18E48' },
  buying: { label: 'Buying', what: 'What modules are made of, and their costs', icon: 'cart', accent: '#C99A2E' },
  pricing: { label: 'Pricing', what: 'What everything sells for', icon: 'tag', accent: '#E71C24' },
  decide: { label: 'Decide and track', what: 'Approvals, activity, analytics', icon: 'approvals', accent: '#17804F' },
  admin: { label: 'Admin', what: 'People and roles', icon: 'admin', accent: '#646363' },
};
/** Each screen's icon */
export const PAGE_ICON: Record<string, string> = {
  home: 'home', catalogue: 'catalogue', platform: 'platform', items: 'items', configure: 'configure', drawings: 'drawings', create: 'create', new: 'form',
  projects: 'projects', analytics: 'analytics', checkin: 'checkin', masters: 'masters', accessories: 'accessories', offers: 'offers', looks: 'looks',
  costs: 'costs', policy: 'policy', discounts: 'tag', pricebook: 'city', trials: 'sparkle', models: 'looks', rules: 'rules', versions: 'versions', approvals: 'approvals', activity: 'activity', agents: 'agents', admin: 'admin',
};

/** The sections each built-in role works in, its own first. */
const ROLE_SECTIONS: Record<string, Section[]> = {
  admin: ['catalogue', 'items', 'design', 'buying', 'pricing', 'decide', 'admin'],
  approver: ['decide', 'catalogue', 'items', 'design', 'pricing', 'buying'],
  creator: ['items', 'catalogue', 'design', 'buying', 'pricing', 'decide'],
  procurement: ['buying', 'items', 'catalogue', 'decide'],
  category: ['items', 'catalogue', 'decide'],
  'core-design': ['design', 'items', 'catalogue'],
  d2m: ['design', 'items', 'buying', 'catalogue'],
  pricing: ['pricing', 'decide', 'catalogue'],
  viewer: ['catalogue'],
};

/** A role's sections: its own, or for a role added on Admin, the ones its capabilities point to. */
export function sectionsOf(me: Pick<Me, 'role' | 'caps'> | null): Section[] {
  if (!me) return ['catalogue'];
  if (ROLE_SECTIONS[me.role]) return ROLE_SECTIONS[me.role];
  const has = (c: Cap) => me.caps.includes(c);
  const out: Section[] = [];
  if (has('items.checkin') || has('see.factory')) out.push('design');
  if (has('items.draft') || has('masters.edit')) out.push('items');
  if (has('prices.edit') || has('prices.publish')) out.push('pricing');
  if (has('see.costs')) out.push('buying');
  if (has('items.approve') || has('masters.approve') || has('prices.publish')) out.push('decide');
  out.push('catalogue');
  if (has('people.manage') || has('roles.manage')) out.push('admin');
  return [...new Set(out)];
}

/** What each role's Home leads with: the work it looks after, in a line. */
export const ROLE_WORK: Record<string, string> = {
  admin: 'Every team\'s work, people and roles.',
  approver: 'What waits for your yes.',
  creator: 'Making and changing items, masters, costs and rules.',
  procurement: 'What modules are made of, and what they cost us.',
  category: 'What the catalogue offers, and what is closed.',
  'core-design': 'Every new module, checked in before it goes live.',
  d2m: 'The catalogue as it is made and bought: sizes, drawings, BOMs, SAP codes.',
  pricing: 'What everything sells for, version by version.',
  viewer: 'Everything HomeLane offers, by department and family.',
};

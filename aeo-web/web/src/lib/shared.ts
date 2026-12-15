// Data most blocks need, loaded once per build (re-read in dev).
import { getCollection, getEntry } from 'astro:content';
import { fact, timelineFacts, tierFacts } from './facts';
import { BRAND_ID } from '../brand';

export async function shared() {
  const [tl, tiers, notIncluded, phone, studio, looks] = await Promise.all([
    timelineFacts(),
    tierFacts(),
    fact('not_included'),
    fact('phone'),
    getEntry('studios', 'bengaluru-hsr-layout'),
    getCollection('looks'),
  ]);
  return {
    tl,
    tiers,
    notIncluded,
    phone,
    studioRef: { id: studio!.id, name: `our ${studio!.data.area} studio` },
    looks: looks.map((l) => ({ id: l.id, ...l.data })),
  };
}

// Who a page names as its reviewer. On the page a person reads: an approved reviewer, or a placeholder until a real one
// is named (PD, 11 Oct 2026). In anything a machine reads (structured data, the sitemap, the answers feed, the markdown
// copies): only a real, approved reviewer, so a placeholder is never presented to answer engines as a real person.
type Reviewable = { status: string; placeholder?: boolean };
export const reviewerShown = (p: Reviewable) => p.status === 'approved' || Boolean(p.placeholder);
export const reviewerReal = (p: Reviewable) => p.status === 'approved' && !p.placeholder;

export const checkedOn = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

// HomeLane's renders, and DesignCafe's own photos taken from designcafe.com (src/assets/designcafe/)
const renders = BRAND_ID === 'designcafe'
  ? import.meta.glob<{ default: ImageMetadata }>('../assets/designcafe/*.jpg', { eager: true })
  : import.meta.glob<{ default: ImageMetadata }>('../assets/renders/*.jpg', { eager: true });
export function render(key: string) {
  const hit = Object.entries(renders).find(([p]) => p.includes(key));
  if (!hit) throw new Error(`No image matching "${key}" in src/assets/${BRAND_ID === 'designcafe' ? 'designcafe' : 'renders'}`);
  return hit[1].default;
}

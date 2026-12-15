// JSON-LD built from the same data that renders the page, so the two cannot
// drift. Facts appear in structured data only once PD has approved them.
import type { Fact } from './facts';
import { BRAND } from '../brand';

export const SITE = BRAND.site;
const ORG_ID = `${SITE}/#organization`;

export const abs = (path: string) => `${SITE}${path === '/' ? '/' : path}`;

export function organization(f: { phone: Fact; warranty: Fact }) {
  return {
    '@type': 'Organization',
    '@id': ORG_ID,
    name: BRAND.name,
    url: SITE,
    logo: `${SITE}${BRAND.logo.src}`,
    slogan: BRAND.slogan,
    ...(f.phone.status === 'approved'
      ? { contactPoint: { '@type': 'ContactPoint', telephone: `+91-${f.phone.display}`, contactType: 'customer service', areaServed: 'IN' } }
      : {}),
    sameAs: BRAND.sameAs,
  };
}

export function breadcrumb(items: { label: string; href: string }[]) {
  if (!items.length) return null;
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.label, item: abs(it.href) })),
  };
}

type Reviewer = { name: string; role: string; approved: boolean; url?: string };
const person = (r: Reviewer) => ({ '@type': 'Person', ...(r.url ? { '@id': `${r.url}#person`, url: r.url } : {}), name: r.name, jobTitle: r.role, worksFor: { '@id': ORG_ID } });

export function webPage(p: { path: string; title: string; description: string; reviewedOn: string; reviewer?: Reviewer }) {
  return {
    '@type': 'WebPage',
    '@id': `${abs(p.path)}#webpage`,
    url: abs(p.path),
    name: p.title,
    description: p.description,
    inLanguage: 'en-IN',
    dateModified: p.reviewedOn,
    isPartOf: { '@id': `${SITE}/#website` },
    // The direct answers, for assistants that read aloud.
    speakable: { '@type': 'SpeakableSpecification', cssSelector: ['h1', '.answer .short'] },
    publisher: { '@id': ORG_ID },
    ...(p.reviewer?.approved ? { reviewedBy: person(p.reviewer), lastReviewed: p.reviewedOn } : {}),
  };
}

export function faqPage(path: string, pairs: { q: string; a: string }[]) {
  if (!pairs.length) return null;
  return {
    '@type': 'FAQPage',
    '@id': `${abs(path)}#faq`,
    mainEntity: pairs.map((p) => ({ '@type': 'Question', name: p.q, acceptedAnswer: { '@type': 'Answer', text: p.a } })),
  };
}

export function service(path: string, name: string, description: string) {
  return {
    '@type': 'Service',
    '@id': `${abs(path)}#service`,
    name,
    description,
    serviceType: name,
    provider: { '@id': ORG_ID },
    areaServed: { '@type': 'Country', name: 'India' },
  };
}

export function article(p: { path: string; title: string; description: string; reviewedOn: string; author?: Reviewer }) {
  return {
    '@type': 'Article',
    '@id': `${abs(p.path)}#article`,
    headline: p.title,
    description: p.description,
    dateModified: p.reviewedOn,
    publisher: { '@id': ORG_ID },
    mainEntityOfPage: abs(p.path),
    ...(p.author?.approved ? { author: person(p.author) } : {}),
  };
}

export function studio(s: any, phone: Fact) {
  return {
    '@type': 'HomeAndConstructionBusiness',
    '@id': `${abs(`/studios/${s.id}`)}#studio`,
    name: s.name,
    parentOrganization: { '@id': ORG_ID },
    url: abs(`/studios/${s.id}`),
    ...(phone.status === 'approved' ? { telephone: `+91-${phone.display}` } : {}),
    address: {
      '@type': 'PostalAddress',
      streetAddress: s.street,
      addressLocality: s.city,
      addressRegion: s.region,
      postalCode: s.postalCode,
      addressCountry: 'IN',
    },
    geo: { '@type': 'GeoCoordinates', latitude: s.lat, longitude: s.lng },
    // A studio visit can be booked (by a person, or an AI agent acting for one) at /studio-visit.
    potentialAction: {
      '@type': 'ReserveAction',
      name: `Book a studio visit with a ${BRAND.person}`,
      target: { '@type': 'EntryPoint', urlTemplate: abs('/studio-visit'), inLanguage: 'en-IN', actionPlatform: ['https://schema.org/DesktopWebPlatform', 'https://schema.org/MobileWebPlatform'] },
      result: { '@type': 'Reservation', name: 'Studio visit' },
    },
    openingHoursSpecification: {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      opens: s.hours.opens,
      closes: s.hours.closes,
    },
  };
}

/** A studio from the network (src/data/studio-network.json), as shown on a city page. */
export function networkStudio(s: { id: string; name: string; address: string; city: string; state: string; pincode: string; lat: number | null; lng: number | null; days: string[]; opens: string | null; closes: string | null; phone: string; maps: string; page: string | null }, pagePath: string) {
  const url = s.page ? abs(s.page) : `${abs(pagePath)}#studio-${s.id}`;
  return {
    '@type': 'HomeAndConstructionBusiness',
    '@id': `${url.split('#')[0]}#studio-${s.id}`,
    name: s.name,
    parentOrganization: { '@id': ORG_ID },
    url,
    ...(s.phone ? { telephone: s.phone.startsWith('1800') ? `+91-${s.phone.slice(0, 4)}-${s.phone.slice(4, 7)}-${s.phone.slice(7)}` : `+91${s.phone.replace(/^0/, '')}` } : {}),
    address: { '@type': 'PostalAddress', streetAddress: s.address.replace(new RegExp(`,?\\s*${s.city}\\s*${s.pincode}$`), ''), addressLocality: s.city, addressRegion: s.state, postalCode: s.pincode, addressCountry: 'IN' },
    ...(s.lat && s.lng ? { geo: { '@type': 'GeoCoordinates', latitude: s.lat, longitude: s.lng } } : {}),
    hasMap: s.maps,
    ...(s.opens && s.closes ? { openingHoursSpecification: { '@type': 'OpeningHoursSpecification', dayOfWeek: s.days, opens: s.opens, closes: s.closes } } : {}),
    potentialAction: {
      '@type': 'ReserveAction',
      name: `Book a studio visit with a ${BRAND.person}`,
      target: { '@type': 'EntryPoint', urlTemplate: abs('/studio-visit'), inLanguage: 'en-IN', actionPlatform: ['https://schema.org/DesktopWebPlatform', 'https://schema.org/MobileWebPlatform'] },
      result: { '@type': 'Reservation', name: 'Studio visit' },
    },
  };
}

export const graph = (nodes: (object | null)[]) => ({ '@context': 'https://schema.org', '@graph': nodes.filter(Boolean) });

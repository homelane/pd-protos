import type { APIRoute } from 'astro';
import { getCollection, getEntry } from 'astro:content';
import { getImage } from 'astro:assets';
import { fact, plain, plannerDurations, tierFacts } from '../lib/facts';
import readiness from '../lib/rules/readiness.json';
import planData from '../data/spacecraft-plans.json';
import planDesigns from '../data/plan-designs.json';
import { STUDIOS, CITY_PAGES, citiesByCount, hoursText } from '../lib/studios';
import { BRAND } from '../brand';

// Plan images, resized for the picker (originals are 125 KB to 930 KB).
const planImages = import.meta.glob<{ default: ImageMetadata }>('../assets/plans/*', { eager: true });
// What a tier pays for on a traced plan, as our designers laid it out (src/data/plan-designs.json).
const designImages = import.meta.glob<{ default: ImageMetadata }>('../assets/designs/*', { eager: true });
type PlanDesign = { tier: string; title: string; images: { file: string; alt: string }[]; looks: string[]; units: number | null };
async function designsFor(planId: string) {
  const list = ((planDesigns as unknown as Record<string, PlanDesign[]>)[planId] ?? []).filter((d) => Array.isArray(d.images));
  return Promise.all(
    list.map(async (d) => ({
      tier: d.tier,
      title: d.title,
      looks: d.looks,
      units: d.units,
      images: (
        await Promise.all(
          d.images.map(async (i) => {
            const hit = Object.entries(designImages).find(([k]) => k.endsWith(`/${i.file}`));
            return hit ? { src: (await getImage({ src: hit[1].default, width: 960, format: 'webp' })).src, alt: i.alt } : null;
          })
        )
      ).filter(Boolean),
    }))
  ).then((xs) => xs.filter((x) => x.images.length));
}

// Everything the assistant needs, fetched once when it opens. Public facts only:
// prices never appear here; they come from /api/estimate after the phone step.
export const GET: APIRoute = async () => {
  const [phone, gst, notIncluded, tiers, durations, pages, looks, studioEntry] = await Promise.all([
    fact('phone'),
    // GST matters only to personal estimates; a brand without them may not publish it
    BRAND.estimates ? fact('gst') : null,
    fact('not_included'),
    tierFacts(),
    plannerDurations(),
    getCollection('pages'),
    getCollection('looks'),
    getEntry('studios', 'bengaluru-hsr-layout'),
  ]);
  // HomeLane's own line for the booking payment; other brands use each payment fact's note
  const STARTS: Record<string, string> = BRAND.id === 'homelane' ? { pay_book: 'Your designer starts on the full design.' } : {};
  const shares = BRAND.payments ? (await Promise.all(['pay_book', 'pay_design', 'pay_factory', 'pay_dispatch'].map(fact))).map((f) => ({ label: f.label, share: f.display, starts: STARTS[f.id] ?? f.note ?? '' })) : [];
  const s = studioEntry!.data;

  // Questions the pages already answer, so typed questions get our own words back.
  const qa: { q: string; a: string; path: string; title: string }[] = [];
  for (const p of pages.filter((x) => x.data.indexable)) {
    const title = p.data.breadcrumb.at(-1)?.label ?? (await plain(p.data.title)).split(' | ')[0];
    for (const b of p.data.blocks as any[]) {
      const pairs = b.type === 'answer' ? [{ q: b.question, a: b.answer }] : b.type === 'faq' ? b.items : [];
      for (const x of pairs) qa.push({ q: await plain(x.q), a: await plain(x.a), path: p.data.path, title });
    }
  }

  // "Do you do false ceilings?": the not-included list on the estimate page answers it.
  for (const d of notIncluded.detail ?? []) {
    qa.push({ q: `Do you do ${d.replace(':', ',').toLowerCase()}?`, a: `Yes: ${d.replace(':', ',').toLowerCase()}. ${notIncluded.note} ${notIncluded.display}.`, path: '/estimate', title: 'Your estimate' });
  }

  // Published ranges by home size, shown before anyone shares a number: each brand's facts name them
  // price_home_<n>bhk_<city>. The assistant quotes the visitor's city, else Bengaluru.
  const all = new Map((await getCollection('facts')).map((x) => [x.id, x.data.display]));
  const f = async (id: string) => all.get(id) ?? '';
  const rangesFor = (city: string) => Object.fromEntries([1, 2, 3, 4].map((n) => [n, all.get(`price_home_${n}bhk_${city}`)]).filter(([, v]) => v));
  const published = rangesFor('blr');
  const cityRanges: Record<string, Record<string, string>> = {
    bengaluru: published,
    mumbai: BRAND.id === 'homelane'
      ? {
          2: `${await f('price_home_2bhk_mum')} with standard finishes, or from ${await f('price_home_2bhk_mum_budget')} with budget finishes`,
          3: await f('price_home_3bhk_mum'),
          4: `from ${await f('price_home_4bhk_mum')}`,
        }
      : rangesFor('mum'),
  };

  const pick = (room: string) => looks.filter((l) => l.data.room === room).slice(0, 4);
  return Response.json({
    brand: { id: BRAND.id, name: BRAND.name, estimates: BRAND.estimates, payments: BRAND.payments },
    phone: phone.display,
    gst: gst ? Number(gst.value) : null,
    published,
    tiers,
    // the itemised list where the brand publishes one (HomeLane), else the brand's own one line (DesignCafe: furniture and home decor)
    notIncluded: notIncluded.detail?.length ? notIncluded.detail : [notIncluded.display],
    durations,
    shares,
    studio: {
      id: studioEntry!.id,
      name: s.name,
      area: s.area,
      address: `${s.street}, ${s.city} ${s.postalCode}`,
      opens: s.hours.opens,
      closes: s.hours.closes,
      map: `https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}`,
      visit: s.visit,
    },
    // Photos resized for the conversation (about 360px wide, so 800px covers sharp screens).
    // The brand's studios (src/data/<brand>/studio-network.json)
    studios: STUDIOS.map((x) => ({ id: x.id, name: x.name, area: x.area, city: x.city, citySlug: x.citySlug, address: x.address, days: x.days, opens: x.opens, closes: x.closes, phone: x.phoneDisplay, maps: x.maps, hours: hoursText(x), page: x.page })),
    cityList: citiesByCount().map((c) => ({ slug: c.slug, name: c.name, n: c.studios.length })),
    cities: Object.fromEntries(Object.entries(CITY_PAGES).map(([k, c]) => [k, { name: c.name, label: c.label, members: c.cities, published: cityRanges[k] ?? {} }])),
    looks: await Promise.all([...pick('kitchen'), ...pick('wardrobe')].map(async (l) => ({ id: l.id, room: l.data.room, name: l.data.name, img: (await getImage({ src: l.data.img, width: 800, height: 600, format: 'webp', fit: 'cover' })).src, alt: l.data.alt.split('. ')[0], tier: l.data.tier }))),
    readiness: { items: readiness.items.filter((i) => ['walls', 'points', 'society', 'lift', 'utilities'].includes(i.id)), all: readiness.items.length },
    // Floor plans our designers have traced: a customer's upload opens one only if it is the same file.
    plans: await Promise.all(planData.plans.map(async (p) => {
      const src = Object.entries(planImages).find(([k]) => k.endsWith(`/${p.image}`))![1].default;
      return { id: p.id, name: p.name, bhk: p.bhk, sqft: p.sqft, rooms: p.rooms, doors: p.doors, windows: p.windows, sha: p.sha, img: (await getImage({ src, width: 640, format: 'webp' })).src, designs: await designsFor(p.id) };
    })),
    qa,
    pages: { estimate: '/estimate', plan: '/plan-your-move-in', ready: '/is-my-home-ready', payments: '/what-do-i-pay-and-when', visit: '/studio-visit' },
  });
};

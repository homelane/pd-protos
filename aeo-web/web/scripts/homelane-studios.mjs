// HomeLane's studio network, from homelane.com's own store locator, as the site's data:
// src/data/studio-network.json (generated; re-run this, don't edit it).
//
//   node scripts/homelane-studios.mjs
//
// Reads the saved crawl in ../content-engine (run its `npm run all` first): the store locator page
// (/cities) carries every showroom in its page data, and the locality pages name the areas each city
// serves. Nothing is fetched here.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readRaw, dir as crawlDir } from '../../content-engine/lib.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src/data/studio-network.json');
const LOCATOR = 'https://www.homelane.com/cities';

const html = readRaw('homelane', LOCATOR);
if (!html) throw new Error('No saved copy of homelane.com/cities. Run the crawl in ../content-engine first.');
const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
const props = JSON.parse(m[1]).props.initialProps.pageProps;
const crawl = JSON.parse(fs.readFileSync(crawlDir('homelane', 'crawl.json'), 'utf8'));

const slug = (s) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const REGION = {
  South: ['Karnataka', 'Tamil Nadu', 'Kerala', 'Telangana', 'Andhra Pradesh', 'Puducherry'],
  West: ['Maharashtra', 'Gujarat', 'Goa', 'Rajasthan'],
  North: ['Delhi', 'Haryana', 'Uttar Pradesh', 'Punjab', 'Chandigarh', 'Uttarakhand', 'Himachal Pradesh'],
  'Central and East': ['Madhya Pradesh', 'Chhattisgarh', 'West Bengal', 'Odisha', 'Jharkhand', 'Bihar', 'Assam', 'Nagaland', 'Meghalaya', 'Tripura', 'Manipur', 'Sikkim'],
};
const regionOf = (state) => Object.entries(REGION).find(([, xs]) => xs.some((x) => state?.toLowerCase().includes(x.toLowerCase())))?.[0] ?? 'Central and East';
// "11AM to 8PM" -> { opens: '11:00', closes: '20:00' }
const hhmm = (t) => {
  const x = t.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (!x) return null;
  let h = Number(x[1]) % 12;
  if (x[3].toUpperCase() === 'PM') h += 12;
  return `${String(h).padStart(2, '0')}:${x[2] ?? '00'}`;
};
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const phoneDisplay = (p) => {
  const d = String(p ?? '').replace(/\D/g, '');
  if (/^1800\d{7}$/.test(d)) return `${d.slice(0, 4)}-${d.slice(4, 7)}-${d.slice(7)}`;
  if (/^\d{10}$/.test(d)) return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
  if (/^0\d{10}$/.test(d)) return `0${d.slice(1, 3)} ${d.slice(3, 7)} ${d.slice(7)}`;
  return d;
};
// Our own studio pages, by the locator's showroom id
const PAGES = { 'HomeLane HSR Sector 2': '/studios/bengaluru-hsr-layout' };
// City names as our pages use them
const CITY = { Bangalore: 'Bengaluru', Gurgaon: 'Gurugram', Trivandrum: 'Thiruvananthapuram', Mysore: 'Mysuru' };

const used = new Set();
const studios = props.showroomList.map((s) => {
  const city = CITY[s.city_name] ?? s.city_name;
  const area = s.showroom_name.replace(/^HomeLane\s+/i, '').trim();
  let id = slug(area);
  if (used.has(id)) id = `${slug(city)}-${id}`;
  used.add(id);
  const [o, c] = s.showroom_timings.split(/\s+to\s+/i).map(hhmm);
  const days = DAYS.filter((d) => s.opened_days.split(',').map((x) => x.trim()).includes(d));
  // The locator's address, without a trailing city or state (it often repeats them), then city and PIN once
  const parts = s.address.replace(/\s+/g, ' ').split(',').map((x) => x.trim()).filter(Boolean);
  while (parts.length && [city, s.city_name, s.state_name].some((x) => x && parts.at(-1).toLowerCase() === x.toLowerCase())) parts.pop();
  const address = parts.at(-1)?.toLowerCase().includes(city.toLowerCase()) ? `${parts.join(', ')} ${s.pincode}` : `${parts.join(', ')}, ${city} ${s.pincode}`;
  return {
    id,
    name: s.showroom_name.trim(),
    area,
    city,
    citySlug: slug(city),
    state: s.state_name,
    region: regionOf(s.state_name),
    address,
    pincode: s.pincode,
    lat: Number(s.latitude) || null,
    lng: Number(s.longitude) || null,
    days,
    opens: o,
    closes: c,
    phone: String(s.showroom_phone ?? '').replace(/\D/g, ''),
    phoneDisplay: phoneDisplay(s.showroom_phone),
    maps: s.google_review_place_id
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.showroom_name}, ${city}`)}&query_place_id=${s.google_review_place_id}`
      : `https://www.google.com/maps/search/?api=1&query=${s.latitude},${s.longitude}`,
    page: PAGES[s.showroom_name.trim()] ?? null,
    // Internal only: the locator marks franchise-run showrooms and co-working desks.
    partner: s.isDealerShowroom === 1,
    coworking: s.is_coworkingspace === 1,
    locatorId: s.showroom_id,
  };
});

// Areas each city serves: the locality pages under /cities/interior-designers-<city>/
const pages = fs.readFileSync(crawlDir('homelane', 'pages.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const areas = {};
for (const p of pages.filter((p) => p.status === 'in scope' && p.type === 'locality')) {
  const [, citySeg] = new URL(p.url).pathname.match(/^\/cities\/interior-designers-([a-z-]+)\//) ?? [];
  if (!citySeg) continue;
  // From the URL: titles vary ("Amruthahalli Interior Designers | Free 3D Design"), and the H1s run two words together.
  const ACRONYM = new Set(['hsr', 'jp', 'rr', 'btm', 'hbr', 'kr', 'mg', 'itpl', 'cbd', 'ecr', 'omr', 'gst', 'ms']);
  const seg = new URL(p.url).pathname.split('/').filter(Boolean).pop();
  const name = seg === 'anderi' ? 'Andheri' : seg.split('-').map((w) => (ACRONYM.has(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(' ');
  if (!name) continue;
  const city = slug(CITY[citySeg.replace(/-/g, ' ').replace(/\b\w/g, (x) => x.toUpperCase())] ?? citySeg);
  (areas[city] ??= new Set()).add(name);
}

const cities = [...new Set(studios.map((s) => s.city))];
const out = {
  _about: 'Generated by scripts/homelane-studios.mjs from homelane.com\'s store locator. Re-run it; do not edit.',
  source: "homelane.com store locator (the page's own showroom list)",
  sourceUrl: LOCATOR,
  checked: (crawl.finishedAt ?? new Date().toISOString()).slice(0, 10),
  count: studios.length,
  cityCount: cities.length,
  citiesServed: props.cities.length,
  studios,
  areas: Object.fromEntries(Object.entries(areas).map(([k, v]) => [k, [...v].sort()])),
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
console.log(`studio-network.json: ${studios.length} studios in ${cities.length} cities (${props.cities.length} cities served), ${studios.filter((s) => s.partner).length} partner-run; areas for ${Object.keys(areas).length} cities`);

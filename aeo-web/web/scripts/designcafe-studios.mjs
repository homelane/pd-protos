// DesignCafe's studio network, for the DesignCafe build: src/data/designcafe/studio-network.json
// (generated; re-run this, don't edit it). Same shape as HomeLane's (scripts/homelane-studios.mjs).
//
//   node scripts/designcafe-studios.mjs
//
// Reads the saved crawl in ../content-engine, fetches nothing:
//   - designcafe.com/experience-centre/: each centre's name, map link, phone and what it has inside
//   - the LocalBusiness schema on designcafe.com's city pages: address, opening hours, coordinates
//   - the locality pages under /cities/: the areas each city serves
// A centre in only one of the two sources is kept, with what that source gives.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dir as crawlDir } from '../../content-engine/lib.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src/data/designcafe/studio-network.json');
const read = (f) => fs.readFileSync(crawlDir('designcafe', f), 'utf8');
const jsonl = (f) => read(f).trim().split('\n').map((l) => JSON.parse(l));
const slug = (s) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ALIAS = { mysore: 'mysuru', bangalore: 'bengaluru', gurgaon: 'gurugram' };
const key = (s) => { const k = s.toLowerCase().replace(/[^a-z0-9]+/g, ''); return ALIAS[k] ?? k; };
const CITY = { Bangalore: 'Bengaluru', Gurgaon: 'Gurugram', Mysore: 'Mysuru', Vizag: 'Visakhapatnam' };
const REGION = {
  South: ['Karnataka', 'Tamil Nadu', 'Kerala', 'Telangana', 'Andhra Pradesh'],
  West: ['Maharashtra', 'Gujarat', 'Goa', 'Rajasthan'],
  North: ['Delhi', 'Haryana', 'Uttar Pradesh', 'Punjab', 'Chandigarh'],
  'Central and East': ['West Bengal', 'Odisha', 'Jharkhand', 'Bihar', 'Assam', 'Madhya Pradesh', 'Chhattisgarh'],
};
const STATE_OF = { Bengaluru: 'Karnataka', Mysuru: 'Karnataka', Hyderabad: 'Telangana', Chennai: 'Tamil Nadu', Coimbatore: 'Tamil Nadu', Mumbai: 'Maharashtra', Thane: 'Maharashtra', 'Navi Mumbai': 'Maharashtra', Pune: 'Maharashtra', Kolkata: 'West Bengal', Bhubaneswar: 'Odisha', Ahmedabad: 'Gujarat', Gandhinagar: 'Gujarat', Surat: 'Gujarat', Gurugram: 'Haryana', Noida: 'Uttar Pradesh', Visakhapatnam: 'Andhra Pradesh' };
const regionOf = (state) => Object.entries(REGION).find(([, xs]) => xs.includes(state))?.[0] ?? 'Central and East';
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const phoneDisplay = (d) => (/^0?80\d{8}$/.test(d) ? `080 ${d.replace(/^0?80/, '').slice(0, 4)} ${d.replace(/^0?80/, '').slice(4)}` : /^\d{10}$/.test(d) ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : d);

// 1. The experience centre page: "## DC Experience Centre, MG Road, Bengaluru", then a map link, a phone and "### 11 Kitchen Concepts"
const md = read('md/experience-centre/index.md');
const page = [];
for (const sec of md.split(/\n(?=## )/).slice(1)) {
  const head = sec.match(/^## DC Experience Centre,\s*(.+)$/m)?.[1]?.trim();
  if (!head) continue;
  const parts = head.split(',').map((x) => x.trim());
  const city = CITY[parts.at(-1)] ?? parts.at(-1);
  const area = parts.length > 1 ? parts.slice(0, -1).join(', ') : parts[0];
  page.push({
    area, city,
    maps: sec.match(/\[Get Direction\]\(([^)]+)\)/)?.[1] ?? null,
    phone: (sec.match(/\(tel:([0-9-]+)\)/)?.[1] ?? '').replace(/\D/g, ''),
    features: [...sec.matchAll(/^### (.+)$/gm)].map((m) => m[1].replace(/\s*and more\.*$/i, '').trim()),
  });
}

// 2. Schema on the city pages: "DesignCafe Experience Centre, Andheri West" with address, hours, coordinates.
// The same centre is often listed twice with different hours; the city page's own entry wins.
const places = jsonl('places.jsonl').filter((p) => /^DesignCafe Experience Centre,/i.test(p.name) && /\d/.test(p.address ?? ''));
const schema = new Map();
for (const p of places.sort((a, b) => (b.type === 'HomeAndConstructionBusiness') - (a.type === 'HomeAndConstructionBusiness'))) {
  const area = p.name.replace(/^DesignCafe Experience Centre,\s*/i, '').split(',')[0].trim();
  const k = key(area);
  const x = schema.get(k) ?? { area, variants: new Set(), first: p };
  if (p.hours) x.variants.add(JSON.stringify(p.hours));
  schema.set(k, x);
}
const hoursOf = (h) => {
  const o = [].concat(h ?? [])[0];
  if (!o) return { days: DAYS, opens: null, closes: null };
  const days = [].concat(o.dayOfWeek ?? []).map((d) => String(d).replace(/.*\//, ''));
  return { days: DAYS.filter((d) => days.includes(d)), opens: o.opens ?? null, closes: o.closes ?? null };
};
const cityFromAddress = (a) => (Object.keys(STATE_OF).find((c) => new RegExp(`\\b${c}\\b`, 'i').test(a)) ?? (/bangalore|bengaluru/i.test(a) ? 'Bengaluru' : null));

// 3. Merge: a page centre takes the schema entry for its area (or its city, when the centre is named by city)
const used = new Set();
const out = [];
const add = (area, city, s, extra) => {
  const p = s?.first;
  const h = hoursOf(p?.hours);
  const address = p ? p.address.replace(/\s+/g, ' ').replace(/,\s*(Karnataka|Telangana|Tamil Nadu|Maharashtra|West Bengal|Odisha|Gujarat|Haryana|Uttar Pradesh|Andhra Pradesh)\s*,?\s*(\d{6})?$/i, (m, st, pin) => (pin ? ` ${pin}` : '')) : null;
  const pin = p?.address.match(/\b\d{6}\b/)?.[0] ?? '';
  const state = STATE_OF[city] ?? 'Karnataka';
  let id = slug(area === city ? city : `${area}`);
  if (out.some((x) => x.id === id)) id = slug(`${city}-${area}`);
  out.push({
    id,
    name: `DesignCafe ${area === city ? city : area}`,
    area: area === city ? city : area,
    city,
    citySlug: slug(city),
    state,
    region: regionOf(state),
    address: address ?? `${area}, ${city}`,
    pincode: pin,
    lat: p?.geo?.[0] ?? null,
    lng: p?.geo?.[1] ?? null,
    days: h.days,
    opens: h.opens,
    closes: h.closes,
    phone: (extra?.phone || String(p?.telephone ?? '').replace(/\D/g, '').replace(/^910?(?=80)/, '0')).replace(/^0?80/, '080'),
    phoneDisplay: '',
    maps: extra?.maps ?? (p?.geo ? `https://www.google.com/maps/search/?api=1&query=${p.geo[0]},${p.geo[1]}` : null),
    page: null,
    partner: false,
    coworking: false,
    locatorId: null,
    features: extra?.features ?? [],
    hourVersions: s ? s.variants.size : 0,
    source: [extra ? 'experience-centre page' : null, s ? 'city page schema' : null].filter(Boolean).join(' + '),
  });
};
for (const c of page) {
  const k = key(c.area);
  const hit = [...schema.entries()].find(([sk]) => sk === k || sk.includes(k) || k.includes(sk) || (c.area === c.city && sk === key(c.city)));
  if (hit) used.add(hit[0]);
  add(c.area, c.city, hit?.[1], c);
}
// Schema-only centres, unless one is already there: the same city and PIN code, or within 300 m
// (Greater Noida's centre is listed twice, under two names and two PIN codes)
const metres = (a, b) => { const r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos(((a[0] + b[0]) / 2) * r), y = (b[0] - a[0]) * r; return Math.hypot(x, y) * 6371e3; };
for (const [k, s] of schema) {
  if (used.has(k)) continue;
  const city = cityFromAddress(s.first.address);
  const pin = s.first.address.match(/\b\d{6}\b/)?.[0];
  const geo = s.first.geo?.map(Number);
  if (!city || out.some((x) => (x.city === city && pin && x.pincode === pin) || (geo && x.lat != null && metres(geo, [Number(x.lat), Number(x.lng)]) < 300))) continue;
  add(s.area, city, s, null);
}
for (const s of out) s.phoneDisplay = phoneDisplay(s.phone);

// 4. Areas: the locality pages under /cities/interior-designers-<city>/<area>/
const ACRONYM = new Set(['hsr', 'jp', 'rr', 'btm', 'hbr', 'kr', 'mg', 'omr', 'ecr', 'kphb']);
const areas = {};
for (const p of jsonl('pages.jsonl').filter((p) => p.status === 'in scope' && p.type === 'locality')) {
  const m = new URL(p.url).pathname.match(/^\/cities\/interior-designers-([a-z-]+)\/([a-z0-9-]+)\/?$/);
  if (!m) continue;
  const city = slug(CITY[m[1].replace(/-/g, ' ').replace(/\b\w/g, (x) => x.toUpperCase())] ?? m[1]);
  (areas[city] ??= new Set()).add(m[2].split('-').map((w) => (ACRONYM.has(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(' '));
}

// designcafe.com counts Mumbai, Thane and Navi Mumbai as one city ("15 Cities 24 Experience Centers")
const METRO = { Thane: 'Mumbai', 'Navi Mumbai': 'Mumbai' };
const crawl = JSON.parse(read('crawl.json'));
const cities = [...new Set(out.map((s) => s.city))];
const metros = [...new Set(out.map((s) => METRO[s.city] ?? s.city))];
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({
  _about: 'Generated by scripts/designcafe-studios.mjs from designcafe.com (experience centre page and city page schema). Re-run it; do not edit.',
  source: "designcafe.com's experience centre page and its city pages' business details",
  sourceUrl: 'https://www.designcafe.com/experience-centre/',
  checked: (crawl.finishedAt ?? new Date().toISOString()).slice(0, 10),
  count: out.length,
  cityCount: metros.length,
  citiesServed: metros.length,
  studios: out,
  areas: Object.fromEntries(Object.entries(areas).map(([k, v]) => [k, [...v].sort()])),
}, null, 1) + '\n');
console.log(`designcafe studio-network.json: ${out.length} studios in ${metros.length} cities, ${cities.length} counting Thane and Navi Mumbai apart (${page.length} on the experience centre page, ${out.filter((s) => s.source === 'city page schema').length} only in schema); areas for ${Object.keys(areas).length} cities`);

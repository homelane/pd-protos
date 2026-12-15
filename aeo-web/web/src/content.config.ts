// The content model. Today every collection reads local files; in P1 the
// loaders switch to Strapi (HomeLane) or WordPress (DesignCafe) and nothing
// that renders a page changes.
import { defineCollection, reference } from 'astro:content';
import { glob, file } from 'astro/loaders';
import { z } from 'astro/zod';
import { BRAND } from './brand';
import { fileURLToPath } from 'node:url';

// Each brand's content sits in its own folder (src/brand.ts): HomeLane in src/content, DesignCafe in
// src/content/designcafe. The blocks, schema and pages are the same for both. Absolute paths, so the
// loaders work whether Astro starts from web/ or web-dc/.
const DIR = fileURLToPath(new URL(`../${BRAND.contentDir}/`, import.meta.url)).replace(/\/$/, '');

const status = z.enum(['awaiting', 'approved', 'needs-fix']);

const facts = defineCollection({
  loader: file(`${DIR}/data/facts.json`),
  schema: z.object({
    group: z.string(),
    label: z.string(),
    display: z.string(),
    value: z.union([z.string(), z.number()]),
    unit: z.string().optional(),
    note: z.string().optional(),
    detail: z.array(z.string()).optional(),
    source: z.string(),
    sourceUrl: z.string().url().optional(),
    checked: z.string(),
    status,
    approvedBy: z.string().optional(),
    approvedOn: z.string().optional(),
    candidates: z.array(z.object({ display: z.string(), source: z.string() })).optional(),
  }),
});

const studios = defineCollection({
  loader: file(`${DIR}/data/studios.json`),
  schema: z.object({
    name: z.string(),
    city: z.string(),
    area: z.string(),
    street: z.string(),
    postalCode: z.string(),
    region: z.string(),
    lat: z.number(),
    lng: z.number(),
    hours: z.object({ days: z.string(), opens: z.string(), closes: z.string() }),
    phoneFact: z.string(),
    visit: z.array(z.string()),
    nearby: z.array(z.string()),
    source: z.string(),
    sourceUrl: z.string().url(),
    checked: z.string(),
    status,
    approvedBy: z.string().optional(),
    approvedOn: z.string().optional(),
    note: z.string().optional(),
  }),
});

const people = defineCollection({
  loader: file(`${DIR}/data/people.json`),
  schema: z.object({
    name: z.string(),
    role: z.string(),
    bio: z.string(),
    years: z.number().optional(),
    focus: z.array(z.string()).default([]),
    // A made-up reviewer standing in until a real one is named. Shown on pages like a
    // real one (PD, 11 Oct 2026); flagged only on /internal.
    placeholder: z.boolean().default(false),
    status,
    approvedBy: z.string().optional(),
    approvedOn: z.string().optional(),
    note: z.string().optional(),
  }),
});

const looks = defineCollection({
  loader: file(`${DIR}/data/looks.json`),
  schema: z.object({
    room: z.enum(['kitchen', 'wardrobe', 'living']),
    name: z.string(),
    img: z.string().url(),
    alt: z.string(),
    tier: z.enum(['essential', 'comfort', 'luxury']),
    pageUrl: z.string().url(),
    shape: z.string().nullable(),
  }),
});

// Copy may reference facts as {fact:id}. Price values never appear in copy:
// they exist only on the server (src/server/gated) and reach the browser after
// the phone gate.
const text = z.string();
const link = z.object({ label: z.string(), href: z.string() });

const block = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('hero'),
    eyebrow: z.string().optional(),
    heading: text,
    sub: text,
    image: z.string(),
    imageAlt: z.string(),
    cta: link,
    secondary: link.optional(),
  }),
  z.object({ type: z.literal('pageHead'), eyebrow: z.string().optional(), heading: text, lede: text, image: z.string().optional(), imageAlt: z.string().optional() }),
  z.object({ type: z.literal('answerFirst'), heading: text, sub: text }),
  z.object({ type: z.literal('lookPicker'), heading: text, sub: text }),
  z.object({ type: z.literal('estimator'), heading: text, sub: text, scope: z.enum(['home', 'kitchen', 'wardrobe']).default('home') }),
  z.object({ type: z.literal('planner'), heading: text, sub: text }),
  z.object({ type: z.literal('readiness'), heading: text, sub: text }),
  z.object({ type: z.literal('paymentCalendar'), heading: text, sub: text }),
  z.object({ type: z.literal('studioVisit'), heading: text, sub: text, studio: z.string().optional() }),
  z.object({ type: z.literal('dollhouse'), heading: text, sub: text }),
  z.object({ type: z.literal('story'), story: z.string(), heading: text.optional() }),
  z.object({
    type: z.literal('answer'),
    question: text,
    answer: text,
    points: z.array(text).optional(),
    table: z.object({ caption: z.string(), head: z.array(z.string()), rows: z.array(z.array(text)) }).optional(),
    sources: z.array(z.string()).optional(),
  }),
  z.object({ type: z.literal('tiers'), heading: text, intro: text.optional() }),
  z.object({ type: z.literal('notIncluded'), heading: text }),
  z.object({ type: z.literal('timeline'), heading: text, intro: text.optional() }),
  z.object({ type: z.literal('steps'), heading: text }),
  z.object({ type: z.literal('payments'), heading: text, intro: text.optional() }),
  z.object({ type: z.literal('proof'), facts: z.array(z.string()) }),
  z.object({ type: z.literal('gallery'), heading: text, room: z.enum(['kitchen', 'wardrobe', 'living']), intro: text.optional() }),
  z.object({ type: z.literal('gate'), heading: text, body: text, scope: z.enum(['home', 'kitchen', 'wardrobe']).default('home'), bhk: z.number().optional() }),
  z.object({ type: z.literal('studio'), studio: z.string(), heading: text.optional() }),
  // HomeLane's studio network (src/data/studio-network.json, from homelane.com's store locator): every studio by
  // region and city, with the cities that have their own page first.
  z.object({ type: z.literal('studioNetwork'), heading: text, sub: text, featured: z.array(z.string()).default([]) }),
  // The studios in one city or region, as cards a visitor can book from.
  z.object({ type: z.literal('cityStudios'), heading: text, sub: text.optional(), cities: z.array(z.string()) }),
  // The areas a city's studios serve, from homelane.com's locality pages.
  z.object({ type: z.literal('areas'), heading: text, intro: text.optional(), cities: z.array(z.string()) }),
  // A city at a glance: its studio count, then facts.
  z.object({ type: z.literal('glance'), studiosIn: z.array(z.string()).default([]), studiosLabel: z.string().optional(), facts: z.array(z.string()) }),
  z.object({ type: z.literal('compare'), heading: text, intro: text.optional(), head: z.array(z.string()), rows: z.array(z.array(text)), verdict: text.optional() }),
  z.object({ type: z.literal('faq'), heading: text, items: z.array(z.object({ q: text, a: text })) }),
  z.object({ type: z.literal('prose'), heading: text.optional(), body: z.array(text) }),
  z.object({ type: z.literal('links'), heading: text, items: z.array(link.extend({ note: z.string().optional() })) }),
  z.object({ type: z.literal('cta'), heading: text, body: text, cta: link }),
  z.object({ type: z.literal('notice'), body: text, nosnippet: z.boolean().default(true) }),
]);

const pages = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: `${DIR}/pages` }),
  schema: z.object({
    path: z.string(),
    title: z.string(),
    description: z.string(),
    kind: z.enum(['home', 'guide', 'cost', 'service', 'tool', 'studio', 'process', 'city']),
    // A city page: sets the visitor's city, so the assistant quotes that city's ranges and studios.
    city: z.string().optional(),
    indexable: z.boolean().default(true),
    canonical: z.string().optional(),
    option: z.enum(['A', 'B', 'C']).optional(),
    breadcrumb: z.array(link).default([]),
    reviewedBy: reference('people'),
    reviewedOn: z.string(),
    blocks: z.array(block),
  }),
});

// Homes we've done: one file per family. `placeholder` marks a made-up family (PD's call
// for the prototype, 13 Oct 2026): shown like a real one, flagged on /internal, never in
// structured data or the AI files, its page not indexed, and refused by a deploy build.
const stories = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: `${DIR}/stories` }),
  schema: z.object({
    title: text,
    lede: text,
    names: z.string(),
    people: z.string(),
    home: z.object({ bhk: z.number(), area: z.string(), city: z.string(), plan: z.string().optional() }),
    tier: z.enum(['essential', 'comfort', 'luxury']),
    rooms: z.array(z.string()),
    weeks: z.number(),
    studio: z.string(),
    designer: z.string(),
    quote: z.object({ text: z.string(), by: z.string() }),
    asked: z.array(text),
    photos: z.array(z.object({ file: z.string(), alt: z.string(), caption: z.string() })),
    steps: z.array(z.object({ date: z.string(), title: z.string(), text, photo: z.number().optional() })),
    changed: z.array(text),
    snag: z.object({ problem: text, fix: text }),
    quotes: z.array(z.object({ text: z.string(), by: z.string() })),
    placeholder: z.boolean().default(false),
    note: z.string().optional(),
  }),
});

export const collections = { facts, studios, people, looks, pages, stories };

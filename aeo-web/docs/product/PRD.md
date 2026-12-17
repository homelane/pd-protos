# AEO website: PRD

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Version scope: `AEO Web Alterego/web/`, `web-dc/`, `content-engine/`. Spec: [SPEC.html](../../SPEC.html). A longer, organisation-facing write-up of the same system is [docs/prd-website.md](../prd-website.md) (26 Oct 2026).

## 1. Summary
The AEO website prototype rebuilds the HomeLane site, and DesignCafe's from the same code, for AEO + GEO ("AU" in PD's web talk): pages AI answer engines can read, trust and cite. Every page answers one question first, from one layer of dated, approved facts. AI readers get clean copies (JSON-LD, Markdown, `llms.txt`, an answers feed, a key facts file). Published price ranges show up front; an estimate for the visitor's own rooms comes after one phone step, from SpaceCraft's designs, and never leaves the server before. One assistant runs every customer tool as a conversation and hands the Homebook sandbox a lead that arrives as a brief. A content engine crawls both live sites to find what to write and what disagrees. It runs on localhost (:5201 HomeLane, :5202 DesignCafe); since 4 Nov 2026 a password-gated build can go on Vercel (PD).

## 2. Goals and non-goals
**Goals**
- Each page answers its question first, from one value per fact with a source, a checked date and an approver.
- AI engines get plain HTML and machine copies built from the same content.
- No price values before a phone number; real numbers straight after it (PD, 9 Oct 2026); homelane.com's published ranges on the pages (PD, 11 Oct 2026).
- One assistant for every tool, one question at a time, never asking twice (PD, 10 Oct 2026).
- A lead that reaches Homebook with home size, rooms, tier, dates, readiness answers, the floor plan and the booked visit.
- Very fast: about 7 KB of script before a tap (PD, 11 Oct 2026).
- One system for every brand, each saying only what its own site says.

**Non-goals**
- Real quotes after the number (estimates, not quotes: PD, 9 Oct 2026).
- Customers picking materials by name.
- Popups, timers, exit-intent tricks, or different HTML for crawlers.
- Real SMS, CRM routing, a production lead API, public hosting without a password.

## 3. Users and personas
| Persona | Need |
|---|---|
| Visitor (home buyer or owner) | The answer, a plan, a readiness list, payment dates, then an estimate for their rooms and a booked visit |
| AI answer engines and crawlers | Plain HTML, JSON-LD, Markdown copies, `llms.txt`, `/answers.json`, `/key-facts.json` to cite |
| PD | Approve facts and rules, record decisions, review pages, stories, leads and the funnel on `/internal` |
| Designer (through Homebook and SpaceCraft) | A home that opens with the brief, dates, readiness, floor plan and visit already there |
| Marketing (later) | Edit pages as blocks in a CMS without a deploy (not built) |

The persona engine blends four types (Saver, Analyst, Visionary, Sprinter) with the home situation (first home, rent out, renovate).

## 4. Scope
**In:** HomeLane pages (Bengaluru and Mumbai, 85 studios), DesignCafe pages (24 studios), the facts layer with approvals, the phone step and SpaceCraft-based estimates (HomeLane only), one assistant with nine tools, the persona engine, the hand-off to the Homebook sandbox (HomeLane only), 3D on three traced plans, AI files, checks, the content engine, the password-gated Vercel build.
**Out:** real SMS and CRM, a production lead API, Strapi and IndexNow, real stories and named reviewers, the measurement baseline and off-site work, Phase C kitchen and storage tools.

## 5. Epics and stories

### Epic E1: Pages and content
Goal: every page is content in blocks that answers one question first.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E1.S1 | As PD, I want pages as ordered lists of typed blocks, so that a page is content, not code. | One route renders every page; 27 block types; new types need a dev restart | Built | 2026-10-09 | `web/src/content.config.ts`, `web/src/components/Blocks.astro`, `web/src/pages/[...slug].astro` |
| E1.S2 | As PD, I want three homepage options, so that the team can choose one to try. | A classic at `/`; B answer first and C show me are noindex with `/` as canonical; which to try is parked | Built | 2026-10-09 | `web/src/content/pages/home.yaml`, `option-b.yaml`, `option-c.yaml` |
| E1.S3 | As a visitor, I want cost guides and a kitchen page that answer first, so that I know the price range at once. | Five cost pages open with the published range (since 11 Oct), then tiers and what is not included | Built | 2026-10-09 | `web/src/content/pages/cost/`, `modular-kitchen.yaml`, `guides/` |
| E1.S4 | As a visitor, I want planning pages, so that I can plan my move-in, readiness and payments. | Move-in plan, is my home ready, what do I pay and when, studio visit, how it works | Built | 2026-10-09 | `web/src/content/pages/*.yaml` |
| E1.S5 | As a visitor, I want the HSR Layout studio's page, so that I know where and when to go. | Address, hours, what happens in a visit; details checked on homelane.com | Built | 2026-10-09 | `web/src/content/pages/studios/`, `web/src/content/data/studios.json` |
| E1.S6 | As an AI engine, I want a named reviewer and date on every page, so that I can trust it. | Every page shows reviewer and date; made-up reviewers are never named to machines and their pages are not indexed (check fixture 8). Partial: all four reviewers are made up (allowed by PD, 11 Oct 2026) | Partial | 2026-10-11 | `web/src/content/data/people.json`, `web/src/pages/reviewers/[id].astro` |
| E1.S7 | As a visitor, I want pages on kitchen layouts, storage, wardrobes, 1BHK, renting out, renovating and buying from another city, so that my question has a page. | About 18 pages per PLAN-2; none built | Planned | 2026-10-09 | `PLAN-2.md` §7, §10 |
| E1.S8 | As a visitor, I want every HomeLane studio on the homepage, so that I find the one near me. | 85 studios by region and city from homelane.com's store locator (generated); a known city first; "Which city is your home in?" opens a visit | Built | 2026-10-14 | `web/src/components/blocks/StudioNetwork.astro`, `web/src/data/studio-network.json`, `web/scripts/homelane-studios.mjs` |
| E1.S9 | As a visitor in Bengaluru or Mumbai, I want a city page, so that I get local answers and studios. | Studios with hours and booking, published ranges, local answers, areas, guarantee and warranty; each studio in structured data; sets the visitor's city | Built | 2026-10-14 | `web/src/content/pages/cities/`, `CityStudios.astro`, `Areas.astro`, `Glance.astro` |
| E1.S10 | As PD, I want a Mumbai-first version, so that a pilot can run against today's Mumbai pages. | Studios, ranges and answers built; traced Mumbai plans, a Mumbai family and Mumbai estimate rates not built | Partial | 2026-10-14 | `web/src/content/pages/cities/mumbai.yaml` |

### Epic E2: Facts layer
Goal: one value per fact, approved, changed once for every output.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E2.S1 | As PD, I want copy to point at facts, so that a fact changes once everywhere. | `{fact:id}` tokens; each fact has source, checked date, status; unapproved facts stay out of JSON-LD and AI files; no dangling ids (data-brand test 14) | Built | 2026-10-09 | `web/src/content/data/facts.json`, `web/src/lib/facts.ts` |
| E2.S2 | As PD, I want to approve, flag or reset a fact and pick between conflicting values, so that only checked facts show. | Done on `/internal#facts`; writes the data file; dev server only | Built | 2026-10-09 | `web/src/pages/api/facts.ts`, `web/src/components/islands/FactsReview.tsx` |
| E2.S3 | As PD, I want facts Claude checked on homelane.com approved and marked as Claude's, so that I review less. | 37 HomeLane facts approved by Claude, marked as Claude's, never as PD's (delegated by PD, 11 Oct 2026) | Built | 2026-10-11 | `web/src/content/data/facts.json` |
| E2.S4 | As PD, I want every fact approved, so that nothing on the site is unchecked. | 43 of 58 approved (6 PD, 37 Claude); 14 awaiting PD (OMS durations, GST rate, tier descriptions); 1 flagged (the free design session) | Partial | 2026-10-11 | `/internal#facts` |

### Epic E3: Price gate and estimates
Goal: ranges in public, own-home numbers after one phone step, figures on the server.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E3.S1 | As a visitor, I want to share my number once, so that I can see real numbers. | 10-digit Indian mobile and consent; 4-digit code valid 10 minutes; dummy code (PD, 9 Oct 2026); HMAC-signed httpOnly cookie for 30 days with last 4 digits and home id (estimate-gate tests 15 to 18) | Built | 2026-10-09 | `web/src/server/gate.ts`, `web/src/pages/api/gate/` |
| E3.S2 | As a visitor, I want an estimate for my rooms after the phone step, so that I can budget. | A range per tier in ₹5,000 steps, room by room, payments in rupees, two similar SpaceCraft homes with no building names; refused without a cookie (estimate-gate tests 3 to 13) | Built | 2026-10-09 | `web/src/server/estimate.ts`, `web/src/pages/api/estimate.ts` |
| E3.S3 | As a visitor, I want HomeLane's published ranges before giving a number, so that I get an answer at once. | On the cost pages and quoted by the assistant for the home size; Bengaluru and Mumbai ranges; let through by the leak check (fixture 4) | Built | 2026-10-11 | `web/src/content/pages/cost/`, `web/src/components/assistant/flows.ts` |
| E3.S4 | As PD, I want capture and estimate scripts, so that the gated files can be rebuilt from SpaceCraft. | Import accepts posts only from SpaceCraft's origin, dev only; the capture saves sample homes in SpaceCraft (clean up after) | Built | 2026-10-09 | `web/scripts/spacecraft-capture.js`, `web/scripts/spacecraft-estimates.mjs`, `web/src/pages/api/internal/spacecraft-import.ts` |
| E3.S5 | As PD, I want the estimates' designs made by SpaceCraft's design engine headless, so that they follow today's catalogue and price version. | Designs the four template homes for the four sample briefs on today's catalogue; writes `rates.json` and `designs.json`; since 21 Oct 2026 takes the discount and design fee from SpaceCraft's quote (SKU Creator's price policy) (data-brand test 9) | Built | 2026-10-16 | `web/scripts/spacecraft-estimates.mjs` |

Dropped
| ID | Story | Reason |
|---|---|---|
| E3.D1 | Real customer quotes after the number (since 2026-10-09) | PD chose estimates, not quotes, from SpaceCraft's designs (9 Oct 2026) |

### Epic E4: The assistant
Goal: every tool is one conversation that loads only when used.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E4.S1 | As a visitor, I want one assistant for every tool, so that I never jump between widgets. | Nine tools (estimate, photos, move-in plan, WhatsApp dates, readiness, payments, studio visit, 3D, callback); one question at a time, never twice; a next step after every result. Next-step order is in code, not yet on `/internal` | Built | 2026-10-10 | `web/src/components/assistant/flows.ts`, `web/src/components/islands/Assistant.tsx` |
| E4.S2 | As a visitor, I want pages to show each tool's first question, so that a tap starts it with my answer. | `data-assistant` and `data-answer` on page elements; links stay for crawlers; side panel on wide screens, full screen on phones | Built | 2026-10-10 | `web/src/components/blocks/AskBlock.astro` |
| E4.S3 | As a visitor, I want pages to load fast, so that I am not kept waiting. | About 7 KB of script and no React until a tap; 7.1 KB on all 23 pages (13 Oct check) | Built | 2026-10-11 | `web/src/directives/assistant.js` |
| E4.S4 | As a visitor, I want the assistant to ask me the page's question first, so that I don't have to start. | Bubble after about 2.5 s with one-tap answers; "Shall we carry on?" mid-way; at most three pages without a tap; silent once closed | Built | 2026-10-11 | `web/src/lib/nudges.ts`, `web/src/components/AssistantNudge.astro` |
| E4.S5 | As a visitor, I want the assistant to know my city, so that I see my range and my studios. | Quotes that city's range, lists its studios, books on open days; city pages greet with their own line; "Another city" lists all 47 | Built | 2026-10-14 | `flows.ts`, `web/src/pages/assistant-data.json.ts`, `nudges.ts` |
| E4.S6 | As a visitor, I want a typed question answered, so that I don't have to find the page. | Matches 33 published answers, or starts the right tool, or offers a designer callback | Built | 2026-10-10 | `flows.ts`, `web/src/pages/assistant-data.json.ts` |
| E4.S7 | As a visitor, I want Claude to answer what the pages don't cover, so that I still get an answer. | Only from approved facts and published answers; names the page used; never a price or promise not in the facts; 30 questions a minute; without a key, the callback (eval `aeo-ask`) | Built | 2026-10-12 | `web/src/server/ask.ts`, `web/src/pages/api/ask.ts` |
| E4.S8 | As a visitor, I want my dates and reminders on WhatsApp, so that I don't miss a step. | Consent and request recorded as a test lead. Partial: nothing is sent | Partial | 2026-10-09 | `web/src/pages/api/plan-reminder.ts` |
| E4.S9 | As a visitor, I want storage from how I live and a kitchen layout helper, so that I can shape my rooms. | Phase C; its two ladder rungs exist but are off | Planned | 2026-10-09 | `PLAN-2.md` §6, `web/src/lib/rules/flow.json` |

Dropped
| ID | Story | Reason |
|---|---|---|
| E4.D1 | On-page widget islands, next-step cards and the "Your home so far" bar (since 2026-10-10) | PD found them hoops; replaced by the assistant. 11 files kept for reference, used by no page |

### Epic E5: Personas and flow
Goal: adapt the next step to the visitor without changing the page.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E5.S1 | As a visitor, I want my answers carried across pages, with a way to clear them, so that I'm never asked twice. | Answers in `localStorage` `hl-home-v1`, the conversation in `sessionStorage`; "Clear my answers"; empty profile holds no personal data (engine test 1) | Built | 2026-10-09 | `web/src/lib/profile-core.ts`, `web/src/lib/profile.ts` |
| E5.S2 | As PD, I want a persona blend and a ladder of small asks, so that the next step fits the visitor. | Saver, Analyst, Visionary, Sprinter plus situation; 18 signals; 9 of 11 rungs live; next step one rung up, never done or dismissed (engine tests 2 to 10) | Built | 2026-10-09 | `web/src/lib/engine.ts`, `web/src/lib/rules/persona.json`, `flow.json` |
| E5.S3 | As PD, I want to approve the persona, flow and readiness rules, so that the site runs on rules I've signed. | Approve buttons work. Partial: all three rule sets still await PD | Partial | 2026-10-09 | `web/src/server/internal/*-status.json` |
| E5.S4 | As PD, I want a simulator, five journeys and a funnel from real clicks, so that I see where visitors stall. | `/internal#flow`; journeys fail on asking twice, going down the ladder or never reaching the phone step; events in `.data/events.jsonl` | Built | 2026-10-09 | `/internal#flow`, `web/src/lib/journeys.ts`, `web/src/pages/api/events.ts` |

### Epic E6: Readiness and booking
Goal: turn dates into a plan and a booked visit.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E6.S1 | As a visitor, I want a move-in plan worked back from my dates, so that I know when to start. | From move-in and keys dates, with a calendar file; durations are facts still awaiting PD | Built | 2026-10-09 | `web/src/lib/schedule.ts`, `web/src/lib/myplan.ts` |
| E6.S2 | As a visitor, I want to know if my home is ready, so that nothing blocks the work. | Nine plain questions, deadlines from the plan, a to-do list | Built | 2026-10-09 | `web/src/lib/rules/readiness.json` |
| E6.S3 | As a visitor, I want my payment dates, so that I can plan cash. | Four payments on the plan; shares before the number, rupees after; calendar file; HomeLane's add to 100% as 10, 10, 30, 50 (data-brand test 12) | Built | 2026-10-09 | `flows.ts` (`payments`) |
| E6.S4 | As a visitor, I want to book a studio or video visit, so that I meet a designer prepared. | What to bring, a day and time, a confirmation of what the designer knows. Slots are mock | Built | 2026-10-09 | `flows.ts` (`visit`), `web/src/pages/api/book.ts` |

### Epic E7: Hand-off to Homebook
Goal: a lead that reaches the Homebook sandbox as a brief (Roster in the code).

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E7.S1 | As a designer, I want a confirmed number to become a home with the brief, so that I start informed. | A test home under the next free `Ben-T-30200000NN` id with the brief, AI source and page; AI referrals tagged | Built | 2026-10-09 | `web/src/server/roster.ts`, `web/src/pages/api/gate/verify.ts` |
| E7.S2 | As a designer, I want the estimate seen and the booked visit on the home, so that I know what they saw. | `lead.estimate` once per change, `appointment.booked`; covered by `npm run test:story` | Built | 2026-10-09 | `web/src/server/roster.ts` |
| E7.S3 | As a designer, I want the move-in and keys dates and readiness answers, so that I can plan. | Sent as `customer.persona_updated`, only once the number is confirmed | Built | 2026-10-10 | `web/src/pages/api/persona.ts` |
| E7.S4 | As a designer, I want the floor plan the customer uploads, so that I can trace it. | JPG, PNG or PDF up to 10 MB, held until the number is confirmed, then a file on the home | Built | 2026-10-12 | `web/src/pages/api/plan.ts`, `roster.ts` (`sendPlan`) |
| E7.S5 | As PD, I want every date on the sandbox's day, and the number asked again if a save point removed the home, so that journeys replay. | `/api/clock` with a 600 ms timeout; `/api/gate/status` drops the cookie when the home is gone; fails soft when the sandbox is down | Built | 2026-10-10 | `web/src/pages/api/clock.ts`, `web/src/pages/api/gate/status.ts` |
| E7.S6 | As the team, I want real SMS, leads to the CRM, a lead API and hosting, so that it can go live. | Needs the team | Planned | 2026-10-09 | `PLAN.md` §4, `answer-first-website.html` |

### Epic E8: Stories and 3D
Goal: show homes we've done and the visitor's home in 3D, honestly.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E8.S1 | As a visitor, I want a family's story with photos, dates, payments and what went wrong, so that I trust the process. | Story page and homepage card; "See their home in 3D" opens the Type B3 plan; one family, made up, with PD's AI images | Built | 2026-10-13 | `web/src/content/stories/`, `web/src/pages/homes/[slug].astro`, `web/src/components/blocks/Story.astro` |
| E8.S2 | As PD, I want made-up content kept local, so that it never goes online. | Not indexed, out of structured data and AI files; `DEPLOY=1 npm run check` refuses it and placeholder reviewers (check fixture 9) | Built | 2026-10-13 | `web/scripts/check.mjs` |
| E8.S3 | As a visitor, I want more families, a `/homes` index and "homes like yours" in the assistant, so that I find one like mine. | Waiting for PD's images | Planned | 2026-10-13 | `PLAN-2.md` §17, `story-image-prompts.md` |
| E8.S4 | As a visitor, I want to see my home in 3D, so that I picture it. | Three traced SpaceCraft plans as a dollhouse; an upload opens only on a byte-for-byte match; three.js loads only when a 3D card opens; otherwise "not traced yet" and a designer | Built | 2026-10-11 | `web/src/lib/dollhouse.ts`, `web/src/components/assistant/Dollhouse.tsx`, `web/scripts/spacecraft-plans.mjs` |
| E8.S5 | As a visitor, I want to see what a tier looks like on a traced plan, so that a tier means something. | Partial: one plan (Lakeside) at one tier (Comfort), hand-kept, no prices; shown only on a brand that prices from SpaceCraft | Partial | 2026-10-13 | `web/src/data/plan-designs.json`, `web/src/assets/designs/` |
| E8.S6 | As a visitor, I want designed units as boxes in the dollhouse, so that I see the furniture. | Needs unit heights from SpaceCraft's catalogue | Planned | 2026-10-11 | `PLAN-2.md` §15 |
| E8.S7 | As a visitor, I want SpaceCraft v5's "see it in your own kitchen" on the site, with its design on the lead. | Nothing wired. Stale: v5's customer interface was removed on 15 Nov 2026 (PD) | Planned | 2026-10-14 | `../SpaceCraft Alterego/prototype-5/README.md` |

### Epic E9: What answer engines read
Goal: clean, consistent machine copies of the same content.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E9.S1 | As an AI engine, I want plain HTML with one H1 and JSON-LD built from the visible blocks, so that I can parse and trust it. | Organization, WebPage, BreadcrumbList, Article, FAQPage, Service, HomeAndConstructionBusiness; Speakable, lastReviewed, ReserveAction; JSON-LD parses and FAQ answers are visible (check fixture 6) | Built | 2026-10-09 | `web/src/lib/schema.ts` |
| E9.S2 | As a crawler, I want robots.txt and a sitemap from one config, so that I know what to read. | 20 user agents named; training allowed (PD, 9 Oct 2026); sitemap with review dates, images, real reviewers only | Built | 2026-10-09 | `web/src/pages/robots.txt.ts`, `web/src/pages/sitemap.xml.ts` |
| E9.S3 | As an AI engine, I want Markdown copies, `llms.txt`, `llms-full.txt`, `/answers.json` and `/key-facts.json`, so that I can cite exact answers. | 33 answers, 31 key facts, a stable anchor per answer; Tools section in each brand's own words | Built | 2026-10-11 | `web/src/pages/llms.txt.ts`, `[...slug].md.ts`, `answers.json.ts`, `key-facts.json.ts`, `web/src/lib/markdown.ts` |
| E9.S4 | As marketing, I want to edit pages in Strapi and ping IndexNow on publish, so that I don't need a deploy. | Only the loaders in `content.config.ts` change | Planned | 2026-10-09 | `PLAN.md` §4, §9 |
| E9.S5 | As PD, I want a measurement baseline and a prompt panel, so that I can judge the site against homelane.com. | AI citations, AI-referred leads, lead to visit; not started | Planned | 2026-10-09 | `PLAN.md` §8 |

### Epic E10: DesignCafe on one system
Goal: one codebase builds each brand with its own look, voice and facts.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E10.S1 | As PD, I want DesignCafe's theme and voice on the same blocks, so that one system runs both brands. | `npm run dev:dc` on :5202; 12 pages and 3 reviewer pages; own colours, type, CTA ("Begin a brief"), photos from designcafe.com; check refuses banned headline words (data-brand tests 15 to 19) | Built | 2026-10-15 | `web/src/brand.ts`, `web/src/styles/designcafe.css`, `web/src/content/designcafe/`, `web-dc/` |
| E10.S2 | As a DesignCafe visitor, I want its studio network, so that I find a studio. | 24 studios in 15 cities, open days and hours, booking by day and time (generated) | Built | 2026-10-15 | `web/scripts/designcafe-studios.mjs`, `web/src/data/designcafe/studio-network.json` |
| E10.S3 | As a DesignCafe visitor, I want the brief to end on the tier, the published range and a visit, so that I'm not given numbers DesignCafe doesn't publish. | No personal estimate; `/api/estimate` answers 404 (estimate-gate test 12); payments as shares (10, 15, 35, 40) on dates | Built | 2026-10-15 | `web/src/brand.ts` (`estimates`, `payments`), `flows.ts` |
| E10.S4 | As PD, I want every DesignCafe fact taken from designcafe.com, so that its pages say only what its site says. | 39 of 41 approved by Claude (delegated by PD, 15 Oct 2026); 2 unpublished times stay awaiting and add no time; copy audited against the crawl | Built | 2026-10-15 | `web/src/content/designcafe/data/facts.json`, `web/src/content/designcafe/pages/` |
| E10.S5 | As PD, I want DesignCafe at parity: real reviewers, a Homebook hand-off and a rate card, so that it can run like HomeLane's. | Reviewers made up; build runs with `ROSTER_LEDGER=off`; payment milestones done | Planned | 2026-10-15 | `web/src/content/designcafe/data/people.json`, `web/src/brand.ts` |

### Epic E11: Content engine
Goal: know both live sites end to end, to write and fix pages.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E11.S1 | As PD, I want both sites downloaded from their robots.txt and sitemaps, so that the audit covers every primary page. | Landing and paid pages left out by each site's robots.txt; noindex and canonical-elsewhere dropped; three requests at a time; resumes; on demand | Built | 2026-10-14 | `content-engine/crawl.mjs`, `content-engine/sites.json` |
| E11.S2 | As PD, I want each page as Markdown with its questions, numbers, studios, schema, links and menus, so that it can be searched. | Reads saved HTML only; header, menus, footer and pop-ups removed | Built | 2026-10-14 | `content-engine/extract.mjs` |
| E11.S3 | As PD, I want a report comparing the two sites, so that I see where they disagree. | Numbers stated differently, prices by home size, questions answered, answer-engine health, sitemap problems; `data/questions.csv` | Built | 2026-10-14 | `content-engine/report.mjs`, `content-engine/report.html` |
| E11.S4 | As PD, I want the issues on both sites written up with the numbers behind them, so that they can be fixed. | Spam links, test-server links, wrong schema details, broken canonicals, contradicting facts and prices, hidden FAQ schema, re-dated blogs; every figure checked | Built | 2026-10-14 | `website-issues.html` |
| E11.S5 | As PD, I want one searchable database of both sites, so that I can query any topic. | SQLite with full-text search; about 67,000 sections and 34,000 questions; a search tool | Built | 2026-10-14 | `content-engine/db.mjs`, `content-engine/query.mjs`, `content-engine/taxonomy.json` |
| E11.S6 | As a writer, I want context packs per topic and city, so that new pages start from what people ask. | 29 topics, 12 cities and regions, brand facts, studios, a question bank | Built | 2026-10-14 | `content-engine/packs.mjs`, `content-engine/packs.json`, `content-engine/packs/` |
| E11.S7 | As PD, I want how the two sites are organised, so that I can plan the structure. | Sitemap schema by page type, URL trees, menus, spread by type, room, intent, city, month, length, depth | Built | 2026-10-14 | `content-engine/structure.mjs`, `content-engine/site-structure.html` |
| E11.S8 | As PD, I want the engine to feed the website, so that gaps become pages and facts. | Unanswered questions into the `/internal` backlog, stated numbers as candidate facts, drafts from packs, a regular re-crawl; waiting for PD to pick the first use | Planned | 2026-10-14 | `content-engine/README.md` |

### Epic E12: Internal hub, checks and hosting
Goal: PD's controls, and a build that cannot leak or slow down.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E12.S1 | As PD, I want `/internal` for facts, page review, stories, the SMS outbox, test leads and checks, so that I run the site in one place. | Not indexed, blocked in robots; dev only since 26 Oct 2026 (PD): a built server answers 404 for `/internal` and `/facts` | Built | 2026-10-09 | `web/src/pages/internal.astro` |
| E12.S2 | As PD, I want a decisions board, so that each open question is recorded with my name and date. | Questions in plain words with options; 4 decided by PD (9 Oct 2026), 4 parked as team steps | Built | 2026-10-09 | `web/src/components/islands/DecisionsBoard.tsx`, `web/src/server/internal/decisions.json` |
| E12.S3 | As PD, I want the build to fail on leaks and bad structure, so that customer pages stay clean. | No gated figure in public files; no internal notes on customer pages; one H1; JSON-LD parses and matches visible FAQs; no dashes or unsourced superlatives; no flagged facts; no other brand or made-up reviewer in machine output (check fixtures 1 to 10) | Built | 2026-10-09 | `web/scripts/check.mjs` |
| E12.S4 | As PD, I want an approved brand figure not mistaken for a leaked price, so that the check has no false alarms. | Exact phrases of approved Brand facts only (e.g. 55,000+ homes delivered) | Built | 2026-10-16 | `web/scripts/check.mjs` |
| E12.S5 | As a visitor, I want every page within a speed budget, so that it loads at once. | Fails over 16 KB of script up front, React before use, or a full-size remote photo; photos resized to AVIF and WebP (check fixture 7) | Built | 2026-10-11 | `web/scripts/check.mjs`, `web/src/components/Photo.astro` |
| E12.S6 | As PD, I want five persona journeys played through the rules, so that the flow never asks twice. | Fails on asking twice, going down the ladder, never reaching the phone step | Built | 2026-10-09 | `web/scripts/journeys.mjs` |
| E12.S7 | As PD, I want Protos's checks to cover the website, so that cross-app hand-offs are tested. | Story test (phone confirm to Homebook home, estimate and visit) on throwaway copies; doctor (port, demo code, SpaceCraft plan files) | Built | 2026-10-10 | `../tools/test-story.mjs`, `../tools/doctor.mjs` |
| E12.S8 | As PD, I want both brands built for Vercel behind one shared password, so that colleagues can see them without exposing anything. | Only built output goes up; never reads `web/.env`; stops if a Claude key, `.env`, test leads or raw price files are in it; an edge gate in front of every request, closed (503) with no `SITE_PASSWORD`; `noindex`; hand-off off, `/internal` 404, typed questions get the callback (vercel-build tests 1 to 10). Not a SPEC row: PD, 4 Nov 2026, in Protos CLAUDE.md and the README | Built | 2026-11-04 | `web/scripts/vercel-build.mjs` |

## 6. Workflows
**1. From an AI answer to a booked visit** (checked against `roster.ts`, `gate/verify.ts`, `estimate.ts`):
1. An AI engine reads the direct answer in plain HTML, `/llms.txt` or `/<page>.md` and cites the page (crawls not logged).
2. The visitor lands on, say, `/cost/2bhk` and sees the published range. `page_view` goes to `.data/events.jsonl`; the referrer is kept for the lead.
3. After about 2.5 s the assistant asks the page's question with one-tap answers.
4. The visitor taps a size and purpose; gets the fitting tier and the published range. Answers go to `localStorage`.
5. "See real numbers for a home like yours": number, consent, WhatsApp opt-in, then the code. A `gate-start` test lead keeps the last 4 digits.
6. `/api/gate/verify` checks the code, creates the home on the Homebook sandbox, sets the signed cookie.
7. The estimate card shows a range per tier, the room split, payments in rupees and two similar homes. Homebook gets `lead.estimate`.
8. The visitor books a studio or video visit. Homebook gets `appointment.booked`.
9. Optionally: dates, readiness answers or a floor plan (`customer.persona_updated`, a `floor_plan` file).
10. The designer opens the home in Homebook and SpaceCraft, which follows the website's brief.

**2. The phone step and the estimate:** number asked once per browser; code made and shown in the `/internal` outbox (no SMS); dummy code works for any number; cookie for 30 days; `/api/estimate` prices only with a valid cookie, `no-store` and `noindex`; `/api/gate/status` drops a cookie whose home is gone; the build scans every public file for gated figures.

**3. PD approves facts and records decisions** on `/internal` (dev server): decisions, facts, rules, flow and questions backlog, pages, tools. Approvals rewrite source files (`facts.json`, `server/internal/*.json`); check `git diff` after.

**4. Refreshing estimates and 3D plans from SpaceCraft:** `node scripts/spacecraft-estimates.mjs` designs the template homes headless (since 16 Oct 2026); the browser capture is still used for plan pictures; `node scripts/spacecraft-plans.mjs` exports three traced plans; `npm run verify`, then `npm run doctor`; delete the sample homes the capture saved in SpaceCraft.

**5. Adding a customer story:** PD generates images; a session writes `stories/<name>.yaml` marked `placeholder: true`; the build makes `/homes/<name>`, noindex; `DEPLOY=1 npm run check` refuses it.

**6. Vercel build:** `npm run vercel:build` builds both brands with the gate and leak check into `.vercel-deploy/<brand>`; `npm run vercel:deploy` uploads; PD sets `SITE_PASSWORD`.

## 7. Data
| Data | Where | Kind |
|---|---|---|
| Pages | `web/src/content/pages/**/*.yaml`, `web/src/content/designcafe/pages/` | Source |
| Facts, studios, reviewers, looks | `web/src/content/data/*.json`, `web/src/content/designcafe/data/` | Source; `/internal` approvals rewrite them |
| Rules | `web/src/lib/rules/*.json` | Source, awaiting PD |
| PD's decisions, rule status | `web/src/server/internal/*.json` | Source, not regenerable |
| Gated estimate figures | `web/src/server/gated/rates.json`, `designs.json` | Generated, sensitive, never in public output |
| Traced plans, studio networks | `web/src/data/*.json`, `web/src/assets/plans/` | Generated by script |
| Test leads, page events | `web/.data/leads.json`, `events.jsonl` (`.data-dc/` for DesignCafe) | Runtime, last 4 phone digits only |
| Codes, outbox, pending leads | Server memory | Runtime, cleared on restart |
| Visitor answers, conversation | `localStorage` `hl-home-v1`, `sessionStorage` `hl-assistant-v1` | Browser |
| Crawls and search database | `content-engine/data/` (about 1.1 GB, not tracked) | Generated |

See [ER.md](ER.md) (generated) for the file records and what the site exchanges with the other prototypes.

## 8. Non-functional requirements
- **Localhost only** on this Mac: :5201 binds IPv6 `localhost`, :5202 for DesignCafe. The one exception is the Vercel build behind `SITE_PASSWORD` (PD, 4 Nov 2026); turning it on is PD's.
- **Secrets:** the Claude key lives in `web/.env`, never printed, copied or committed; a Vercel build never reads it and refuses to ship one. `GATE_SECRET` falls back to a prototype default and must be set anywhere else.
- **No real customer data:** test ids only; the site stores the last 4 digits; the full number goes only to the Homebook sandbox.
- **Price safety:** gated figures stay server side; only server code imports them (estimate-gate test 14); the build fails on any leak.
- **Claude cost:** typed answers capped at 30 questions a minute and 400 output tokens; the `aeo-ask` eval capped at $0.50. No spend cap in the app itself.
- **Speed:** about 7 KB of script before a tap; budget 16 KB script and 120 KB HTML per page.
- **Offline behaviour:** fails soft when the sandbox is down (`/api/clock` 600 ms timeout); without a key, typed questions get the callback.
- **Customer pages stay clean:** no sources, approval states or prototype notes (PD, 9 Oct 2026).

## 9. Dependencies and interfaces
| With | Direction | What | How |
|---|---|---|---|
| Homebook sandbox (:5280) | Out | New home on confirm; `lead.estimate`, `appointment.booked`, `customer.persona_updated`; floor plan file | `POST /api/homes`, `/api/events`, `/api/files` from `web/src/server/roster.ts` (`ROSTER_LEDGER`) |
| Homebook sandbox (:5280) | In | The sandbox day; whether the home exists | `GET /api/clock`, `GET /api/orders/:id` |
| SpaceCraft design engine | In, by script | Designs and prices for the gated estimates | `web/scripts/spacecraft-estimates.mjs` writes `src/server/gated/rates.json`, `designs.json` |
| SpaceCraft (:5199) | In, by hand | Plan pictures | `web/scripts/spacecraft-capture.js` to `/api/internal/spacecraft-import` |
| SpaceCraft files | In, by script | Three traced plans | `web/scripts/spacecraft-plans.mjs` reads `SpaceCraft Alterego/spacecraft-plans/`, `prototype-3/test-plans/` |
| Content engine | In, by script | Studio networks | `web/scripts/homelane-studios.mjs`, `designcafe-studios.mjs` read `content-engine/data/` |
| AICore | Reads the site | Lead steps and page events | `web/.data`, `.data-dc` |
| Claude API | Out | A typed question, approved facts, closest published answers | `web/src/server/ask.ts`, only with a key |
| `web-dc/` | Imports | DesignCafe's dev root | imports `web/astro.config.mjs`, links `web/package.json` and `node_modules` |
| Protos tools | In | `up`, `doctor`, `test:story`, journey save and reset of `.data` | `../tools/lib.mjs` |

## 10. Quality
- [TESTS.md](TESTS.md): 68 tests in 6 files, no Claude or network: the build guard must be able to fail (10), gated data and brand parity (20), the flow engine (10), estimate maths and the phone gate (18), the Vercel build and its password gate (10).
- `npm run verify` (and `verify:dc`): build, leak and AEO check, five persona journeys; run by `npm run test:all`.
- [EVALS.md](EVALS.md): `aeo-ask`, the real typed-answer agent on Claude, $0.50 cap; guards (prices only from published or approved ranges, no invented warranty, discount or delivery promise, no brand or material named, injected instructions ignored, no key text) and checks (answers from facts, says NONE when not covered, at most 70 words, names its source).
- Release gate: a change here maps to the `website` gate, which runs `doctor`, `website` (`npm run verify`) and the `story` test (phone confirm to Homebook home, estimate and visit, on throwaway copies).

## 11. Open questions and risks
- Approve or correct the 14 waiting facts and the flagged free design session (PD).
- Approve the persona, flow and readiness rules, and the next-step order once it is on `/internal` (PD).
- Keep Claude's typed answers on, and for which questions; PD's go-ahead for the 12 Oct build is not recorded.
- The four parked team questions (which homepage to test, whose name on advice pages, taking down live-site prices, Astro sign-off), and whether the site replaces or pilots against homelane.com.
- Mumbai as the pilot city: a draft, not decided.
- **No measurement baseline:** the site cannot be judged against homelane.com yet.
- **Made-up content:** four HomeLane and three DesignCafe reviewers and one family are made up; the deploy check refuses them, but the Vercel path must keep running it.
- **SPEC vs code and docs:**
  - The Vercel build (4 Nov 2026) has no SPEC row; the SPEC was last updated 26 Oct 2026.
  - The SPEC's scope still lists DesignCafe and other cities as "Out, for now"; both are built. It says 18 content pages; there are 20.
  - The planned SpaceCraft v5 kitchen widget row is stale: v5's customer interface was removed on 15 Nov 2026.
  - The estimate row's note says 16 designs captured 9 Oct and not refreshed; the 16 Oct and 21 Oct rows say they are now made headless on the price version.
  - The README's known issues still say `/internal` has no dev-only guard; the code answers 404 outside dev since 26 Oct 2026. The README's opening line says "Not deployed" while it also documents the Vercel build.
  - The SPEC and README call the ledger Roster; it is Homebook since 15 Oct 2026 (code names keep roster).
  - Two tracker rows show one date and carry another in `data-since`: DesignCafe's theme (shown 15 Oct, attribute 9 Oct) and the Mumbai pilot (shown 14 Oct, attribute 13 Oct). This PRD uses the shown dates.

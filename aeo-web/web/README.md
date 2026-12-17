# HomeLane AEO + GEO prototype (Astro)

Clickable HomeLane prototype for the plan in `../PLAN.md`: pages that AI answer engines can read and cite, built from typed blocks over one facts layer, with real prices shown only after a phone number. Built 9 Oct 2026.

## Run it

```bash
npm install
npm run dev
```

Customer site: http://localhost:5201. Internal page: http://localhost:5201/internal (homepage options, decisions waiting for PD, facts and sources, page review, SMS outbox, recent leads, latest checks). Customer pages never show sources, approval status or prototype notes; all of that lives on `/internal`.

```bash
npm run verify
```

Builds the site and runs the AEO and gate checks; the report lands in `reports/aeo-check.md`. It fails if a gated price reaches public output, internal notes (sources, approval status, prototype wording) appear on a customer page, a page lacks exactly one H1, JSON-LD breaks, an FAQ answer in JSON-LD is not visible on the page, or copy uses an em dash or an unsourced superlative.

## Pages

| Path | What it is |
|---|---|
| `/` | Home, option A: classic, cleaned up |
| `/option-b` | Home, option B: answer first (plan from your keys date) |
| `/option-c` | Home, option C: show me (yes or no to real HomeLane photos) |
| `/cost/home-interiors` | Cost guide hub, plus `/cost/modular-kitchen`, `/cost/wardrobe`, `/cost/2bhk`, `/cost/3bhk` |
| `/modular-kitchen` | Kitchen page, rebuilt answer-first |
| `/estimate` | Two-stage estimator |
| `/is-my-home-ready` | Home readiness check (nine questions, deadlines from the plan) |
| `/what-do-i-pay-and-when` | Payment calendar: payment dates on the plan, rupees after the phone step |
| `/studio-visit` | Studio visit prep and booking |
| `/plan-your-move-in` | Move-in planner: works back from the move-in and keys dates to when to visit a studio and when to book; calendar file, shareable link, WhatsApp reminders (phone step) |
| `/studios/bengaluru-hsr-layout` | Studio page template (HSR Layout) |
| `/how-it-works` | Steps, payments, timeline |
| `/guides/modular-vs-carpenter-kitchen` | Comparison guide |
| `/see-your-home-in-3d` | See your home in 3D: our traced plans, or an upload that matches one, as a 3D dollhouse in the assistant |
| `/reviewers/<id>` | Reviewer profile pages (placeholders until real reviewers are named) |
| `/<page>.md`, `/llms.txt`, `/llms-full.txt`, `/answers.json`, `/key-facts.json` | AI-facing copies: every page as markdown, the guide for AI readers, every answer with its link and date, approved facts |
| `/internal` | Internal only: decisions, facts and sources, page review, test tools, checks (rendered on request, never prerendered, blocked in robots.txt) |
| `/robots.txt`, `/sitemap.xml`, `/llms.txt` | Generated from config and content |

## Personas and flow

- `src/lib/engine.ts` holds the home profile, the persona blend (SpaceCraft's Saver, Analyst, Visionary, Sprinter), the ladder and the next step. Rules are data in `src/lib/rules/`.
- Answers stay on the customer's device (`localStorage`, key `hl-home-v1`) and carry across pages; "Clear my answers" in the assistant's header wipes them and the shared number.
- **The assistant** (`src/components/assistant/`, `islands/Assistant.tsx`) runs every tool as one conversation: estimate, photos, move-in plan, WhatsApp dates, readiness, payments, studio visit, designer callback. It asks one thing at a time, skips anything already answered, asks for the number once and only when a result needs it, and offers the next step (persona engine first). Typed questions get our own published answers (`/assistant-data.json`), start the right tool, or offer a designer callback.
- Pages keep their content and show the tool's first question; tapping an option opens the assistant with that answer (`data-assistant`, `data-slot`, `data-answer`). Tool pages open the assistant beside the page on wide screens; phones get a launcher.
- `/internal#flow`: persona simulator, the five journeys, and a funnel from `.data/events.jsonl`.
- `npm run journeys` plays the five journeys through the rules.

## How the price gate works

1. Stage 1 is public: timing from the keys date, home size, rooms, what the home is for, the tier that fits, what is not included.
2. "See real numbers for a home like yours" asks for a mobile number and consent, then a code. Dummy codes for now (PD's decision): **1234** works for any number after "Send code"; each number's generated code also shows on `/internal`.
3. The server sets a signed cookie (`src/server/gate.ts`). Only then does `/api/estimate` return numbers: a range for each tier, a room-by-room split, the payment schedule in rupees, and two homes like theirs that SpaceCraft designed, with floor plans and estimates.
4. Price data lives only in `src/server/gated/` and is imported only by server endpoints. `npm run verify` scans every public file for those values.

"Forget my number on this browser" on `/internal` clears the cookie so the flow can be tried again.

## Where the estimates come from

Estimates, not quotes (PD's decision). Every number comes from designs SpaceCraft generated:

- 4 template homes in SpaceCraft prototype-3 (Lakeside 3BHK, Type B3, Open-kitchen 3BHK, Compact 2BHK), each designed for SpaceCraft's customer briefs: Pre-lam grade becomes **Essential**, Standard and Premium become **Comfort**, and one brief redone at Signature becomes **Luxury**. 16 designs in all.
- Estimate = SpaceCraft list price of the made-to-measure units, less the standard discount, plus the design fee; GST included.
- A customer's rooms are priced against each design of the same size (up to 2BHK, or 3BHK and up) and tier; the range runs from the leanest design to the fullest.
- Floor plans of the designs are in `public/spacecraft/`.

To refresh after SpaceCraft changes: run SpaceCraft (`python3 ../serve-spacecraft.py`) and this site, open `http://localhost:5199/editor.html?start=sample`, paste `scripts/spacecraft-capture.js` into its console, then run `node scripts/spacecraft-estimates.mjs` and `npm run verify`.

## Facts

- Every number on a page is a `{fact:id}` token in the content, resolved from `src/content/data/facts.json`. Nobody types a number into copy; the check script warns if they do.
- Each fact has a source, a checked date and a status. Customer pages show the value as plain text. Until PD approves it, it is left out of JSON-LD and `llms.txt`.
- Approve on `/internal#facts` (dev server only). It writes `status`, `approvedBy: PD` and the date into the data file, and the pages update. Where sources disagree (homes delivered, studios, phone), pick the right value first.

## Where things live

```
src/
  content.config.ts        content model: facts, studios, people, looks, pages (+ block schema)
  content/data/*.json      facts, studio, reviewer, look-picker photos
  content/pages/**/*.yaml  every page as an ordered list of blocks
  components/Blocks.astro  block dispatcher; one component per block in components/blocks/
  components/assistant/    the assistant: flows.ts (conversations), Cards.tsx, Asks.tsx
  components/islands/      Assistant (customer); FactsReview, DecisionsBoard, Outbox, PersonaSimulator (internal); retired widget islands kept for reference
  lib/                     facts resolution, JSON-LD builders, timeline maths, rupee formatting
  server/                  gate, estimate maths, mock lead store, gated data
  pages/                   [...slug].astro (all content pages), internal.astro, api/*, robots/sitemap/llms
  styles/hl.css            HomeLane theme tokens and components (customer pages)
  styles/internal.css      status pills, internal page only
scripts/check.mjs          AEO and gate checks on dist/
```

To move to a CMS (plan P1), swap the loaders in `content.config.ts` for a Strapi loader. Pages, blocks and islands do not change.

## Placeholders

- Estimates (`src/server/gated/rates.json`, `designs.json`): from SpaceCraft designs, so they inherit SpaceCraft's prices (HomeLane quoted prices where a module was quoted, otherwise SKU Creator estimates).
- What each tier includes: drafted for the prototype.
- Reviewer: "Name to be confirmed".
- Tier tags on the look-picker photos: a guess.
- Dummy phone codes.
- Lead API: writes to `.data/leads.json` (last 4 digits of the phone and the source only), tags AI referrals (ChatGPT, Perplexity, Gemini, Copilot, Claude).

All of these show as awaiting approval on `/internal`. Decisions waiting for PD are on `/internal#decisions` (stored in `src/server/internal/decisions.json`); the training-bots decision feeds `robots.txt` directly.
